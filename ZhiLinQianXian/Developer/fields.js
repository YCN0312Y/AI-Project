import { formation, FORMATION_TYPES, GOODS, BASE_RESERVE_ACTOR_ID } from '../Source/js/state.js'
import { buildEnemyUnitsByMix } from '../Source/js/formation-types.js'
import { GRENADE, WEAPONS } from '../Source/js/weapons.js'
import { FISH, DISHES } from '../Source/js/logistics.js'
import { MATERIALS } from '../Source/js/gathering.js'
import { SHOP_LIMITS, SHOP_INTERVAL } from '../Source/js/shop.js'
import { OCCUPIABLE_SITES, REGION_KINDS } from '../Source/js/world-map.js'
import { populationRule } from '../Source/js/population.js'
import { regionEnemyTroops, regionLocalUnits, regionOwner } from '../Source/js/regions.js'
import { armorySiteIds } from '../Source/js/villages.js'
import { marchRegionId } from '../Source/js/marching.js'
import { CampaignBattle, shareCounts, BATTLE_WEATHERS, pickBattleWeather } from '../Source/js/campaign.js'
import { launchRaid, raidSite, raidOrigins } from '../Source/js/raids.js'

const limit = 10000000
const quantity = {min:0,max:limit,step:1}
function field(target,key,label,unit,options={}) {
  return {...quantity,target,key,label,unit,value:target[key],...options}
}

// Only these properties may be overridden. Preserve shared weapon object identity during battle.
const parameters = []
const grenadeItem=GOODS.find(item=>item.id==='grenades')
for (const [key,label,unit,min,max,step=1] of [
  ['range','投掷距离','距离',1,10000],
  ['splash','爆炸半径','距离',0,10000],
  ['interval','投掷间隔','秒',.01,120,.01],
  ['minDamage','最低伤害','点',1,10000],
  ['maxDamage','最高伤害','点',1,10000],
  ['troopsPerThrow','每枚所需人数','人',1,limit],
  ['price','购买价格','金币',0,limit]
]) {
  const target=key==='price'?grenadeItem:GRENADE
  parameters.push(field(target,key,label,unit,{
    id:'grenades.'+key,group:'手榴弹',min,max,step,defaultValue:target[key]
  }))
}
for (const w of WEAPONS) {
  const param = (key,label,unit,min,max,step=1) => parameters.push(field(w,key,label,unit,{
    id:w.id+'.'+key,group:w.name,min,max,step,defaultValue:w[key]
  }))
  param('range','攻击范围','距离',1,10000)
  param('interval','攻击间隔','秒',.01,120,.01)
  if (w.damagePerRound) param('damagePerRound','单发伤害','点',.01,10000,.01)
  else param('damage','伤害系数','倍',.01,10000,.01)
  if (w.id==='mortar') param('splash','爆炸半径','距离',0,10000)
  param('price','购买价格','金币',0,limit)
}
const items = [...WEAPONS,...GOODS]
const caps = items.map(item=>field(SHOP_LIMITS,item.id,'补货上限',item.unit||'把',{
  id:'limit.'+item.id,defaultValue:SHOP_LIMITS[item.id]
}))
const tuning = [...parameters,...caps]
function valid(f,n) {
  return Number.isFinite(n)&&n>=f.min&&n<=f.max&&Math.abs(n/f.step-Math.round(n/f.step))<1e-6
}
export function restoreTuning(saved) {
  for (const f of tuning) f.target[f.key]=valid(f,saved?.[f.id])?saved[f.id]:f.defaultValue
  if (GRENADE.minDamage>GRENADE.maxDamage) {
    for (const f of parameters) if (f.target===GRENADE&&f.key.endsWith('Damage')) GRENADE[f.key]=f.defaultValue
  }
}
export function readTuning() {
  return Object.fromEntries(tuning.filter(f=>f.target[f.key]!==f.defaultValue).map(f=>[f.id,f.target[f.key]]))
}

function resizeEnemies(site,units,count) {
  if (!count) return []
  return buildEnemyUnitsByMix(count)
}

export function editorFields(game) {
  const s=game.save, army=formation(s), groups=[]
  const defending=game.scene==='battle'&&!game.battle?.done&&game.battle?.units?.some(u=>u.id===BASE_RESERVE_ACTOR_ID)
  function group(tab,name,fields,note='',tag='') {
    groups.push({tab,name,fields,note,tag})
  }
  group('stock','指挥部',[
    field(s,'coins','金币','枚'),
    field(s,'troops','总兵力','人',{min:defending?s.troops:s.troops-army.unassignedTroops,
      hint:defending?'未编人员正在参战，只可增加':'未编 '+army.unassignedTroops+' 人，增减计入未编'})
  ])
  group('stock','弹药',GOODS.filter(x=>x.category==='ammo').map(x=>field(s,x.id,x.name,x.unit)))
  group('stock','枪械',WEAPONS.map(w=>field(s.weaponCounts,w.id,w.name,'把',{
    min:army.assignedWeapons[w.id]||0,hint:'已配备 '+(army.assignedWeapons[w.id]||0)+' 把'
  })))
  group('stock','材料',MATERIALS.map(x=>field(s.materials,x.id,x.name,'份')))
  group('stock','后勤',[...GOODS.filter(x=>x.category==='logistics'),FISH].map(x=>field(s,x.id,x.name,'份')))
  group('stock','熟食',DISHES.map(x=>field(s,x.id,x.name,'份')))
  for (const [i,item] of items.entries()) {
    group('shop',item.name,[
      field(s.shopStock,item.id,'在售数量',item.unit||'把',{stock:true}),
      {...caps[i],value:SHOP_LIMITS[item.id]}
    ])
  }
  for (const w of [{name:'手榴弹',role:'按存活人数向下取整，至少 1 枚'},...WEAPONS]) {
    group('weapon',w.name,parameters.filter(p=>p.group===w.name).map(p=>({...p,value:p.target[p.key]})),w.role)
  }
  const blocked=new Set(s.marchingOrders.map(marchRegionId))
  for (const order of [...s.raidAlerts,s.enemyOccupation,s.enemyReinforcement].filter(Boolean)) {
    blocked.add(order.originId)
    for (const item of order.origins||[]) blocked.add(item.originId)
    blocked.add(order.siteId)
  }
  if (game.scene==='battle'&&!game.battle?.done) {
    blocked.add(game.battle?.regionId)
    blocked.add(game.battle?.raidSiteId)
  }
  const selected=game.mapSelected==='base'?s.baseVillageId:game.mapSelected
  const factories=armorySiteIds(s)
  for (const site of OCCUPIABLE_SITES) {
    const id=site.villageId??site.id,rule=populationRule(id),fields=[]
    const owner=regionOwner(s,site.id)
    const locked=owner==='player'||factories.includes(id)||regionLocalUnits(s,site.id).length
    const reason=locked?'我方驻地':blocked.has(site.id)||blocked.has(id)?'行军或交战中':''
    if (rule) fields.push(field(s.villagePopulation,id,'人口','人',{max:rule.cap,hint:'上限 '+rule.cap+' 人'}))
    const record=s.mapRegions[site.id]
    fields.push(field(record,'enemies','敌军','人',{
      value:regionEnemyTroops(s,site.id),disabled:reason,
      encode:n=>resizeEnemies(site,record.enemies,n)
    }))
    const current=site.id===selected||id===selected
    const status=owner==='player'?'我方':owner==='enemy'?'敌占':'中立'
    groups.push({tab:'sites',name:site.name,fields,note:(current?'当前 · ':'')+(rule?.name||REGION_KINDS[site.type])+' · '+status,
      tag:current?'current':status,siteId:id,canTriggerRaid:owner==='player'&&!blocked.has(site.id)&&!blocked.has(id)})
  }
  return groups.sort((a,b)=>Number(b.tag==='current')-Number(a.tag==='current'))
}

// Stage the entire edit before touching the running game. Roll back on a failed storage write.
export function applyEdits(game,groups,draft,persist) {
  const s=game.save,changes=[]
  let shopChanged=false
  for (const g of groups) {
    for (const f of g.fields) {
      if (!draft.has(f)) continue
      const raw=String(draft.get(f)).trim(), n=Number(raw)
      const error=message=>({field:f,message:g.name+' · '+f.label+'，'+message})
      if (f.disabled) return error(f.disabled)
      if (!raw||!valid(f,n)) return error('请输入 '+f.min+' 至 '+f.max+(f.step===1?' 的整数':'，最多两位小数'))
      changes.push([f.target,f.key,f.encode?f.encode(n):n])
      if (g.tab==='shop') shopChanged=true
    }
    if (g.tab==='shop'&&g.fields.some(f=>draft.has(f))) {
      const [stock,cap]=g.fields
      if (Number(draft.get(stock)??stock.value)>Number(draft.get(cap)??cap.value)) {
        return {field:stock,message:g.name+'在售数量超过补货上限，请同步调整。'}
      }
    }
    if (g.tab==='weapon'&&g.name==='手榴弹') {
      const low=g.fields.find(f=>f.key==='minDamage'),high=g.fields.find(f=>f.key==='maxDamage')
      if (Number(draft.get(low)??low.value)>Number(draft.get(high)??high.value)) {
        return {field:low,message:'手榴弹的最低伤害不能超过最高伤害。'}
      }
    }
  }
  if (shopChanged&&s.shopNextRestockAt<=Date.now()) changes.push([s,'shopNextRestockAt',Date.now()+SHOP_INTERVAL])
  const previous=changes.map(([target,key])=>target[key])
  try {
    for (const [target,key,value] of changes) target[key]=value
    persist()
  } catch {
    changes.forEach(([target,key],i)=>{target[key]=previous[i]})
    return {message:'开发存档写入失败，本次修改已撤销。请检查浏览器存储空间。'}
  }
  return null
}

export const SANDBOX_TERRAINS=[
  {id:'city',name:'城池（攻城战：破城门 + 巷战）',label:'城池演练场'},
  {id:'village',name:'村庄（土屋 / 残墙 / 草垛 / 篱笆）',label:'村庄演练场'},
  {id:'forest',name:'树林（树干 / 倒木 / 树桩 / 灌丛）',label:'树林演练场'},
  {id:'mountain',name:'山地（巨岩 / 石堆 / 土坎 / 灌丛）',label:'山地演练场'},
  {id:'river',name:'河流（河道渡桥 / 木船 / 沙袋 / 芦苇）',label:'河流演练场'},
  {id:'default',name:'普通野外（通用掩体）',label:'野外演练场'},
]

function splitForce(total,groups) {
  const count=Math.max(1,Math.min(8,Math.floor(groups)||1,total))
  return Array.from({length:count},(_,i)=>Math.floor(total/count)+(i<total%count?1:0))
}
function typeForTroops(troops) {
  return FORMATION_TYPES.find(kind=>troops<=kind.max)?.id||'army'
}
export const SANDBOX_WEATHERS=[
  {id:'auto',name:'随机天时（按战场种子）'},
  ...BATTLE_WEATHERS.map(w=>({id:w.id,name:`${w.icon} ${w.name}（${w.desc}）`}))
]
export function createSandboxBattle(config={}) {
  const terrainEntry=SANDBOX_TERRAINS.find(t=>t.id===config.terrain)||SANDBOX_TERRAINS[0]
  const terrain=terrainEntry.id==='default'?null:terrainEntry.id
  const friendlyTroops=Math.max(1,Math.min(80000,Math.floor(Number(config.friendlyTroops)||500)))
  const enemyTroops=Math.max(1,Math.min(80000,Math.floor(Number(config.enemyTroops)||500)))
  const friendlyWeapon=config.friendlyWeapon==='unarmed'?null:(WEAPONS.find(w=>w.id===config.friendlyWeapon)?.id||'rifle')
  const enemyWeapon=WEAPONS.find(w=>w.id===config.enemyWeapon)?.id||'rifle'
  const seed=String(config.seed||'sandbox-1').trim()||'sandbox-1'
  const weatherMode=SANDBOX_WEATHERS.some(w=>w.id===config.weather)?config.weather:'auto'
  const weather=weatherMode==='auto'?pickBattleWeather('sandbox:'+seed):weatherMode
  const roster=splitForce(friendlyTroops,config.friendlyUnits||1).map((troops,i)=>{
    const type=typeForTroops(troops),kind=FORMATION_TYPES.find(k=>k.id===type)
    return {id:1001+i,type,name:`演练${i+1}${kind?.name||'队'}`,troops,groups:[{weapon:friendlyWeapon,troops}]}
  })
  const enemies=splitForce(enemyTroops,config.enemyUnits||2).map((troops,i)=>{
    const type=typeForTroops(troops),kind=FORMATION_TYPES.find(k=>k.id===type)
    return {name:`敌演练${i+1}${kind?.name||'队'}`,type,weapon:enemyWeapon,troops}
  })
  const ammoStock={bullets:9999999,mortarAmmo:99999,grenades:99999}
  const battle=new CampaignBattle(1,roster,enemies,ammoStock,'sandbox:'+seed,terrain,weather)
  battle.sandbox=true
  battle.sandboxConfig={terrain:terrainEntry.id,weather:weatherMode,friendlyTroops,friendlyUnits:roster.length,friendlyWeapon:friendlyWeapon||'unarmed',enemyTroops,enemyUnits:enemies.length,enemyWeapon,seed}
  battle.regionName=terrainEntry.label
  return battle
}

export function triggerDeveloperRaid(game,targetId=null,random=Math.random) {
  if (game.choosingBase) return {ok:false,alert:null,message:'请先选定根据地中心后再触发敌袭'}
  const engagedRegionId=game.scene==='battle'&&!game.battle?.done?game.battle?.regionId:null
  const res=launchRaid(game.save,{random,engagedRegionId,targetId})
  if (!res.ok) {
    const messages={
      limit:'当前驻地警报已满（3 条），请先处理现有敌袭',
      'no-garrison':targetId!=null?'该据点暂无可应战的我方守军':'我方暂无可被进攻的驻防据点',
      busy:targetId!=null?'该据点当前已有敌军行动':'当前所有我方驻防据点均已有敌军行动',
      'insufficient-enemy':'周边敌军兵力不足，不敢贸然进攻（可在「地图据点」增加周边敌军兵力）'
    }
    return {ok:false,alert:null,message:messages[res.reason]||'当前无法触发敌袭'}
  }
  const alert=res.alert,site=raidSite(alert.siteId),origins=raidOrigins(alert)
  const source=origins.length>1?`${origins[0].origin.name}等${origins.length}处联军合兵`:`${origins[0]?.origin.name||'敌军'}出兵`
  return {ok:true,alert,message:`已触发敌袭：${site.name}遭到${source} ${alert.force} 人进攻`}
}
