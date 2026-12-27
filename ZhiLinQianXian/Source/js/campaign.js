import {gateMaxHp as cityGateMaxHp} from './city-gates.js'
import { Battle } from './battle.js'
import {battleWeather,worldClock} from './world-time.js'
import { formationRoots, formationName, FORMATION_TYPES, isBaseGarrison } from './state.js'
import { mapBaseSite } from './world-map.js'
import { GRENADE,WEAPONS,FIREARM_WEAPONS,weaponById } from './weapons.js'
import { formationActivity,activityLabel } from './base.js'
import { makeCovers,makeSiegeCovers,makeSiegeBuildings,coverAt,coverReduction,COVER_ZONE,RIVER_BRIDGES,FIELD_STRUCTURES,fieldVariant,transformFieldPoint,fieldStructuresFor,riverBridgesFor } from './covers.js'

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
export const MELEE_ORDERS=[
  {id:'hold',name:'原地还击',hint:'保持位置，敌人贴身时才近战'},
  {id:'charge',name:'主动近战',hint:'没有远程火力时主动接近敌人'},
  {id:'off',name:'原地待命',hint:'不追敌、不近战，仍可手动移动和远程开火'}
]
const MELEE={id:'melee',range:34,interval:.65,damage:.42}
export const BATTLE_STANCES=[
  {id:'standard',name:'稳步推进',short:'稳步',speedMult:1,fireIntervalMult:1,damageMult:1,ammoMult:1,takenMult:1,suppressBonus:0,desc:'均衡攻防移速，标准耗弹'},
  {id:'suppress',name:'火力压制',short:'压制',speedMult:.85,fireIntervalMult:.8,damageMult:.9,ammoMult:1.35,takenMult:1,suppressBonus:.34,desc:'射速+25% 压低敌军射速与移速'},
  {id:'rush',name:'急行穿插',short:'穿插',speedMult:1.45,fireIntervalMult:1,damageMult:.85,ammoMult:1,takenMult:1.18,suppressBonus:0,desc:'移速+45% 抢点包抄（受击+18%）'},
]
export {BATTLE_WEATHERS,battleWeather} from './world-time.js'
export const battleStance=id=>BATTLE_STANCES.find(s=>s.id===id)||BATTLE_STANCES[0]
// 仅供独立演练抽取固定天气，正式战斗始终跟随战局时钟。
export function pickBattleWeather(seed='battle'){
  let h=2166136261
  for(const ch of String(seed)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)>>>0}
  const roll=(h%100)/100
  if(roll<.5)return 'clear'
  if(roll<.68)return 'rain'
  if(roll<.84)return 'fog'
  return 'night'
}
export function formationKindFor(unit){
  if(unit?.type){
    const found=FORMATION_TYPES.find(k=>k.id===unit.type)
    if(found)return found
  }
  const size=Math.max(1,unit?.maxHp||unit?.troops||10)
  return FORMATION_TYPES.find(k=>size<=k.max)||FORMATION_TYPES[FORMATION_TYPES.length-1]
}
function weaponPower(weapon){
  if(weapon===MELEE)return .55
  if(weapon.id==='machinegun')return (weapon.damagePerRound||.5)*1.4
  if(weapon.damagePerRound)return weapon.damagePerRound
  if(weapon.id==='sniper')return (weapon.damage||4)*.62
  return (weapon.damage||3)*.5
}
function distanceFactor(distance,weapon){
  if(weapon===MELEE||weapon.id==='sniper'||weapon.id==='mortar')return 1
  const ratio=clamp(distance/Math.max(1,weapon.range),0,1)
  return ratio<=.45?1.15:1.15-((ratio-.45)/.55)*.6
}
function formationVolleyDamage(unit,groupTroops,weapon,hp,distance){
  const kind=formationKindFor(unit),refTroops=kind.referenceTroops
  const activeTroops=Math.max(0,groupTroops*(hp/Math.max(1,unit.maxHp)))
  const base=kind.attackDamage*Math.min(1.4,activeTroops/refTroops)
  const frontage=Math.max(1,Math.min(Math.ceil(activeTroops),Math.ceil((kind.frontage||12)*(groupTroops/Math.max(1,unit.maxHp)))))
  return {base,activeTroops,frontage,damage:base*weaponPower(weapon)*distanceFactor(distance,weapon)}
}
function isFlankedBy(target,attackers){
  const nearby=[]
  for(const a of attackers){
    if(a.hp<=0)continue
    if(Math.hypot(a.x-target.x,a.y-target.y)<=560)nearby.push(Math.atan2(a.y-target.y,a.x-target.x))
  }
  if(nearby.length<2)return false
  for(let i=0;i<nearby.length;i++)for(let j=i+1;j<nearby.length;j++){
    let diff=Math.abs(nearby[i]-nearby[j])
    if(diff>Math.PI)diff=2*Math.PI-diff
    if(diff>=.96)return true
  }
  return false
}
function nearestEnemy(unit,enemies,range=Infinity,visible=null){
  let target=null,best=range
  for(const enemy of enemies){
    if(enemy.hp<=0)continue
    const distance=Math.hypot(enemy.x-unit.x,enemy.y-unit.y)
    if(distance<best&&(!visible||visible(enemy))){target=enemy;best=distance}
  }
  return target
}
export const shareCounts=(weights,total)=>{
  const sum=weights.reduce((a,b)=>a+b,0),shares=weights.map(n=>sum?n*total/sum:0),counts=shares.map(Math.floor)
  const order=shares.map((n,i)=>({i,r:n-counts[i]})).sort((a,b)=>b.r-a.r||a.i-b.i)
  for(let i=0,left=total-counts.reduce((a,b)=>a+b,0);i<left;i++)counts[order[i].i]++
  return counts
}

export function enemyUnitSpec(level,wave,index){
  const kind=FORMATION_TYPES[Math.min(3,Math.floor((level-1)/3))]
  const troops=kind.min+((level-1)*3+(wave-1)*2+index)%(kind.max-kind.min+1)
  const weapon=level>=7&&index%3===2?'mortar':level>=4&&index%3===1?'machinegun':'rifle'
  return {type:kind.id,name:`敌${index+1}${kind.name}`,troops,weapon}
}

function enemyWaveTroops(level,wave,first,count){
  let troops=0
  for(let i=0;i<count;i++)troops+=enemyUnitSpec(level,wave,first+i).troops
  return troops
}

// 每个独立编制对应一个战斗单位，合编部队的下属只汇总一次。
export function campaignDeployment(save, ids, ignoreGarrison=false) {
  if (!Array.isArray(ids) || !ids.length) return {ok:false,message:'请至少选择一支出战部队'}
  if (new Set(ids).size !== ids.length) return {ok:false,message:'同一支部队不能重复派遣'}
  const roots = formationRoots(save), units = []
  for (const id of ids) {
    const unit = roots.find(unit => unit.id === id)
    if (!unit) return {ok:false,message:'只能派遣独立部队，请重新选择'}
    const activity=formationActivity(save,id,ignoreGarrison||isBaseGarrison(save,id))
    if(activity)return {ok:false,message:`${formationName(unit)}${activityLabel(activity)}，归队后才能出战`}
    const groups=combatGroups(unit.weapons,unit.troops)
    units.push({id,type:unit.type,name:formationName(unit),troops:unit.troops,groups})
  }
  return {ok:true,units,troops:units.reduce((sum, unit) => sum + unit.troops, 0)}
}

export function combatGroups(weapons,troops=0){
  const mortar=weapons.mortar||0
  const guns=FIREARM_WEAPONS.map(w=>({id:w.id,count:weapons[w.id]||0}))
  const totalGuns=guns.reduce((sum,g)=>sum+g.count,0)
  const effectiveTroops=Math.max(troops,totalGuns,mortar)
  let dual=Math.min(mortar,Math.max(0,totalGuns+mortar-effectiveTroops))
  const mortarOnly=mortar-dual
  // 兼配自卫枪械的迫击炮手优先领用轻便武器：手枪 -> 步枪 -> 轻机枪 -> 狙击枪。
  const sidearmOrder=['pistol','rifle','machinegun','sniper']
  const remainingGuns=Object.fromEntries(guns.map(g=>[g.id,g.count]))
  const dualGroups=[]
  for(const id of sidearmOrder){
    if(dual<=0)break
    const take=Math.min(dual,remainingGuns[id]||0)
    if(!take)continue
    remainingGuns[id]-=take
    dual-=take
    dualGroups.push({weapon:'mortar',sidearm:id,troops:take})
  }
  const groups=[]
  for(const w of FIREARM_WEAPONS){
    if(remainingGuns[w.id]>0)groups.push({weapon:w.id,troops:remainingGuns[w.id]})
  }
  for(const g of dualGroups)groups.push(g)
  if(mortarOnly>0)groups.push({weapon:'mortar',troops:mortarOnly})
  const unarmed=troops-groups.reduce((sum,group)=>sum+group.troops,0)
  if(unarmed>0)groups.push({weapon:null,troops:unarmed})
  return groups
}

const defaultFire=()=>({bullets:true,grenades:false,mortarAmmo:false})
function battleActor(unit,x,y){
  return {id:unit.id,rootId:unit.id,type:unit.type||formationKindFor({maxHp:unit.troops}).id,name:unit.name,maxHp:unit.troops,hp:unit.troops,x,y,target:{x,y},
    stance:'standard',focusTarget:null,
    fire:defaultFire(),
    groups:unit.groups.map(group=>({...group,weapon:group.weapon===null?null:weaponById(group.weapon),...(group.sidearm?{sidearm:weaponById(group.sidearm)}:{}),cool:.2}))}
}
const armedCount=roster=>roster.reduce((total,unit)=>total+unit.groups.reduce((sum,group)=>sum+(group.weapon===null?0:group.troops),0),0)
export const LEGACY_ARENA={x:0,y:116,w:1440,h:551,minX:75,maxX:1310,minY:175,maxY:600,expanded:false}
export const EXPANDED_ARENA={x:0,y:0,w:3400,h:1700,minX:80,maxX:3320,minY:80,maxY:1620,expanded:true}
const WALL_RANGE_BONUS=120
// 守军按地形巡查不同路段。巡逻点取自据点本身，与玩家的部署位置无关。
const PATROL_ROUTES={
  village:[
    [[1850,850],[2150,744],[2400,850],[2130,995]],
    [[1970,530],[1930,205],[2450,290],[2500,540]],
    [[1850,1230],[1850,1440],[2370,1410],[2350,1070]],
    [[2770,540],[2740,860],[2760,1210],[2940,810]]
  ],
  forest:[
    [[2020,865],[1910,755],[1600,905],[1410,831]],
    [[2020,550],[2250,400],[2540,655],[2120,716]],
    [[1930,1110],[2140,1010],[2250,1240],[1930,1350]],
    [[2760,1110],[2780,835],[2530,710],[2490,968]]
  ],
  mountain:[
    [[1930,815],[1840,688],[1510,663],[1500,880]],
    [[2140,550],[2060,345],[2420,420],[2320,705]],
    [[1850,1040],[2040,1160],[2000,1340],[1740,1280]],
    [[2790,580],[2680,871],[2850,1160],[3020,845]]
  ],
  river:[
    [[2090,901],[1820,873],[1830,722],[2110,770]],
    [[2110,385],[1970,266],[1830,395],[2110,467]],
    [[2200,1310],[2050,1450],[1830,1340],[1920,1250]],
    [[2650,825],[2510,635],[2220,715],[2430,1030]]
  ],
  plains:[
    [[2150,840],[1820,860],[2150,620],[2480,860]],
    [[2050,520],[2380,460],[2460,720],[2120,760]],
    [[2020,1140],[2360,1220],[2460,960],[2100,980]]
  ],
  suburb:[
    [[2160,850],[1860,850],[2160,640],[2500,850]],
    [[2040,540],[2400,480],[2500,720],[2140,740]],
    [[2040,1160],[2400,1220],[2500,980],[2140,980]]
  ]
}
const GUARD_SIGHT=520,SEARCH_SECONDS=8
const WALL_OUT_ANGLE={west:Math.PI,east:0,north:-Math.PI/2,south:Math.PI/2}
const WALL_SIDE_LABEL={west:'西',east:'东',north:'北',south:'南'}
const angleDiff=(a,b)=>((a-b+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI
const turnAngle=(cur,target,maxStep)=>{
  const d=angleDiff(target,cur)
  return Math.abs(d)<=maxStep?target:cur+Math.sign(d)*maxStep
}

// 将四面的马道连成一圈，增援可以沿较短的一侧绕过角楼，不能横穿城内。
function wallRoute(siege){
  const half=siege.wallThick/2,l=siege.left+half,r=siege.right-half,t=siege.top+half,b=siege.bottom-half
  const w=r-l,h=b-t,length=2*(w+h)
  const project=p=>{
    const x=clamp(p.x,l,r),y=clamp(p.y,t,b)
    const d=Math.min(y-t,r-x,b-y,x-l)
    return d===y-t?x-l:d===r-x?w+y-t:d===b-y?w+h+r-x:length-(y-t)
  }
  const at=value=>{
    const s=(value%length+length)%length
    if(s<w)return {x:l+s,y:t,wallSide:'north'}
    if(s<w+h)return {x:r,y:t+s-w,wallSide:'east'}
    if(s<2*w+h)return {x:r-(s-w-h),y:b,wallSide:'south'}
    return {x:l,y:t+length-s,wallSide:'west'}
  }
  const distance=(from,to)=>(to-from+1.5*length)%length-length/2
  return {project,at,distance}
}
function cityPatrol(e,siege){
  if(e.onWall){
    const vertical=e.wallSide==='west'||e.wallSide==='east'
    return [-115,115].map(delta=>{
      const pos=clamp((vertical?e.y:e.x)+delta,e.wallMin,e.wallMax)
      return vertical?{x:e.x,y:pos}:{x:pos,y:e.y}
    })
  }
  // 从各自原驻城门内街出发，沿十字大街或副街往返，保持四门有人看守。
  const home=e.homeStreetPos||{x:e.x,y:e.y}
  const dx=siege.cx-home.x,dy=siege.cy-home.y
  const vertical=Math.abs(dy)>40
  return [{x:home.x,y:home.y},{x:vertical?home.x:home.x+clamp(dx,-205,205),y:vertical?home.y+clamp(dy,-190,190):home.y}]
}
function buildSortieRoute(gate,siege,slot=0){
  const lane=[0,-88,88,-160,160][slot%5]
  const sweep=lane||(slot%2?-70:70)
  if(gate.side==='west')return [
    {x:gate.outerX-70,y:gate.y},
    {x:870,y:clamp(gate.y+lane,460,1240)},
    {x:770,y:clamp(gate.y+sweep,460,1240)},
    {x:gate.outerX-70,y:gate.y},
    {x:gate.innerX+28,y:gate.y},
  ]
  if(gate.side==='east')return [
    {x:gate.outerX+70,y:gate.y},
    {x:2810,y:clamp(gate.y+lane,460,1240)},
    {x:2910,y:clamp(gate.y+sweep,460,1240)},
    {x:gate.outerX+70,y:gate.y},
    {x:gate.innerX-28,y:gate.y},
  ]
  if(gate.side==='north')return [
    {x:gate.x,y:gate.outerY-70},
    {x:clamp(gate.x+lane,1260,2420),y:245},
    {x:clamp(gate.x+sweep,1260,2420),y:180},
    {x:gate.x,y:gate.outerY-70},
    {x:gate.x,y:gate.innerY+28},
  ]
  return [
    {x:gate.x,y:gate.outerY+70},
    {x:clamp(gate.x+lane,1260,2420),y:1455},
    {x:clamp(gate.x+sweep,1260,2420),y:1520},
    {x:gate.x,y:gate.outerY+70},
    {x:gate.x,y:gate.innerY-28},
  ]
}
// 临河/沿海/水网平原城池自带护城河，山关/高原/内陆城池则无护城河而以城外干壕土坡设防。
const MOAT_CITY_SEEDS=new Set(['region:region-city-se','region:region-outer-c02','region:region-outer-c03','region:region-outer-c04','region:region-outer-c06'])
const DRY_CITY_SEEDS=new Set(['region:region-city-nw','region:region-city-ne','region:region-city-sw','region:region-outer-c01','region:region-outer-c05'])
function cityHasMoat(seed='city'){
  const key=String(seed)
  if(MOAT_CITY_SEEDS.has(key))return true
  if(DRY_CITY_SEEDS.has(key))return false
  let hash=2166136261
  for(const ch of key){hash^=ch.codePointAt(0);hash=Math.imul(hash,16777619)>>>0}
  return (hash&1)===0
}
// 近代史中国四面城墙县城布局（城墙围合 1140..2540 × 420..1280，上下各有 420px 宽阔城外阵地）。
const SIEGE_BUILDINGS=[
  {id:'b-nw1',kind:'courtyard',name:'西关四合院',x:1386,y:673,w:196,h:200,reduction:.4,pad:24},
  {id:'b-nw2',kind:'hall',name:'城防县府',x:1668,y:673,w:188,h:200,reduction:.45,pad:24},
  {id:'b-ne1',kind:'academy',name:'宗祠学堂',x:2012,y:673,w:188,h:200,reduction:.4,pad:24},
  {id:'b-ne2',kind:'barracks',name:'守军营房',x:2294,y:673,w:196,h:200,reduction:.45,pad:24},
  {id:'b-sw1',kind:'shops',name:'临街商铺',x:1386,y:1027,w:196,h:200,reduction:.4,pad:24},
  {id:'b-sw2',kind:'courtyard',name:'南街民居',x:1668,y:1027,w:188,h:200,reduction:.4,pad:24},
  {id:'b-se1',kind:'granary',name:'军械粮仓',x:2012,y:1027,w:188,h:200,reduction:.45,pad:24},
  {id:'b-se2',kind:'courtyard',name:'东关院落',x:2294,y:1027,w:196,h:200,reduction:.4,pad:24},
]
// 四面城墙 8 座敌台布防点（城门上方设有贯通马道通道，城墙守军可沿整面城墙直穿城门顶部机动迎敌）。
const SIEGE_WALL_STATIONS=[
  {x:1170,y:690,wall:'west',gate:'西',minPos:470,maxPos:1230},
  {x:1520,y:450,wall:'north',gate:'北',minPos:1210,maxPos:2470},
  {x:1520,y:1250,wall:'south',gate:'南',minPos:1210,maxPos:2470},
  {x:2510,y:690,wall:'east',gate:'东',minPos:470,maxPos:1230},
  {x:1170,y:1010,wall:'west',gate:'西',minPos:470,maxPos:1230},
  {x:2160,y:450,wall:'north',gate:'北',minPos:1210,maxPos:2470},
  {x:2160,y:1250,wall:'south',gate:'南',minPos:1210,maxPos:2470},
  {x:2510,y:1010,wall:'east',gate:'东',minPos:470,maxPos:1230},
]
// 四座城门内街 + 鼓楼广场 + 副街纵深布防点（西→北→南→东四门均有内街守军）。
const SIEGE_STREET_POINTS=[
  {x:1290,y:850,gate:'西',side:'west'},
  {x:1840,y:545,gate:'北',side:'north'},
  {x:1840,y:1155,gate:'南',side:'south'},
  {x:2390,y:850,gate:'东',side:'east'},
  {x:1840,y:850,gate:'中',side:null},
  {x:1528,y:670,gate:'西',side:'west'},
  {x:1528,y:1030,gate:'西',side:'west'},
  {x:2152,y:670,gate:'东',side:'east'},
]
function buildSiegeGarrison(queue){
  const total=queue.reduce((sum,u)=>sum+Math.max(0,Math.floor(u.troops||0)),0)
  // 若队列已有 8 支及以上，直接按四门均衡部署；若兵力充足但支数较少，自动编组为四门城墙+内街完整防线（严格守恒总兵力与武器）。
  if(queue.length>=8||total<32)return queue.map(u=>({...u}))
  const posts=total>=64
    ?[
      {weight:16,onWall:true,slot:0,label:'西墙守军'},
      {weight:11,onWall:true,slot:1,label:'北墙守军'},
      {weight:11,onWall:true,slot:2,label:'南墙守军'},
      {weight:10,onWall:true,slot:3,label:'东墙守军'},
      {weight:17,onWall:false,slot:0,label:'西门守军'},
      {weight:12,onWall:false,slot:1,label:'北门守军'},
      {weight:12,onWall:false,slot:2,label:'南门守军'},
      {weight:11,onWall:false,slot:3,label:'东门守军'},
    ]
    :[
      {weight:30,onWall:true,slot:0,label:'西墙守军'},
      {weight:24,onWall:true,slot:1,label:'北墙守军'},
      {weight:24,onWall:true,slot:2,label:'南墙守军'},
      {weight:22,onWall:true,slot:3,label:'东墙守军'},
    ]
  const counts=shareCounts(posts.map(p=>p.weight),total)
  // 按原守军武器构成顺次分配，保证武器种类与总数与原队列一致。
  const weaponPool=queue.map(u=>({weapon:u.weapon||'rifle',left:Math.max(0,Math.floor(u.troops||0))})).filter(p=>p.left>0)
  let wi=0
  return posts.map((post,idx)=>{
    const troops=counts[idx]
    while(wi<weaponPool.length&&weaponPool[wi].left<=0)wi++
    const weapon=weaponPool[wi]?.weapon||queue[0]?.weapon||'rifle'
    if(weaponPool[wi])weaponPool[wi].left-=troops
    const kind=formationKindFor({maxHp:troops})
    return {name:post.label,type:kind.id,troops,weapon,onWall:post.onWall,slot:post.slot}
  }).filter(u=>u.troops>0)
}
function makeSiegeLayout(enemyTroops,coverSeed='city',damage=null){
  const left=1140,right=2540,top=420,bottom=1280,wallThick=60
  const innerLeft=left+wallThick,innerRight=right-wallThick,innerTop=top+wallThick,innerBottom=bottom-wallThick
  const cx=(left+right)/2,cy=(top+bottom)/2
  const gateMaxHp=damage?.maxHp??cityGateMaxHp(enemyTroops)
  const gates=[
    {id:'gate-west',side:'west',name:'西门',x:left+wallThick/2,y:cy,half:62,outerX:left-34,outerY:cy,innerX:innerLeft+34,innerY:cy,hp:gateMaxHp,maxHp:gateMaxHp,isGate:true,breached:false,sortieOpen:false},
    {id:'gate-north',side:'north',name:'北门',x:cx,y:top+wallThick/2,half:62,outerX:cx,outerY:top-34,innerX:cx,innerY:innerTop+34,hp:gateMaxHp,maxHp:gateMaxHp,isGate:true,breached:false,sortieOpen:false},
    {id:'gate-south',side:'south',name:'南门',x:cx,y:bottom-wallThick/2,half:62,outerX:cx,outerY:bottom+34,innerX:cx,innerY:innerBottom-34,hp:gateMaxHp,maxHp:gateMaxHp,isGate:true,breached:false,sortieOpen:false},
    {id:'gate-east',side:'east',name:'东门',x:right-wallThick/2,y:cy,half:62,outerX:right+34,outerY:cy,innerX:innerRight-34,innerY:cy,hp:gateMaxHp,maxHp:gateMaxHp,isGate:true,breached:false,sortieOpen:false},
  ]
  const siege={
    seed:String(coverSeed),
    left,right,top,bottom,wallThick,wallHalf:wallThick/2,wallX:left+wallThick/2,gateY:cy,gateHalfH:62,
    innerLeft,innerRight,innerTop,innerBottom,cx,cy,hasMoat:cityHasMoat(coverSeed),
    gates,gate:gates[0],buildings:[],
    breached:false,breachedName:'',breachNotice:0,sortieNotice:0,sortieGateName:'',
  }
  if(damage)for(const gate of gates){
    gate.hp=damage[gate.side]??gate.maxHp
    gate.breached=gate.hp===0
    if(gate.breached){siege.breached=true;siege.breachedName=gate.name}
  }
  siege.buildings=makeSiegeBuildings(coverSeed,siege)
  return siege
}
export function snapToCityWall(x,y,siege,outerTol=26,innerTol=8){
  if(!siege)return null
  const {left,right,top,bottom,innerLeft,innerRight,innerTop,innerBottom,wallThick:wt}=siege,half=wt/2
  // 明显位于城内街区/院落内部时不吸附到城墙，避免玩家想让部队下墙进城时被吸回城墙。
  if(x>innerLeft+innerTol&&x<innerRight-innerTol&&y>innerTop+innerTol&&y<innerBottom-innerTol)return null
  const candidates=[]
  if(y>=top-outerTol&&y<=bottom+outerTol){
    if(x>=left-outerTol&&x<=innerLeft+innerTol)candidates.push({d:Math.abs(x-(left+half)),x:left+half,y:clamp(y,top+52,bottom-52),onWall:true,wallSide:'west'})
    if(x>=innerRight-innerTol&&x<=right+outerTol)candidates.push({d:Math.abs(x-(right-half)),x:right-half,y:clamp(y,top+52,bottom-52),onWall:true,wallSide:'east'})
  }
  if(x>=left-outerTol&&x<=right+outerTol){
    if(y>=top-outerTol&&y<=innerTop+innerTol)candidates.push({d:Math.abs(y-(top+half)),x:clamp(x,left+72,right-72),y:top+half,onWall:true,wallSide:'north'})
    if(y>=innerBottom-innerTol&&y<=bottom+outerTol)candidates.push({d:Math.abs(y-(bottom-half)),x:clamp(x,left+72,right-72),y:bottom-half,onWall:true,wallSide:'south'})
  }
  if(!candidates.length)return null
  candidates.sort((a,b)=>a.d-b.d)
  const {x:wx,y:wy,onWall,wallSide}=candidates[0]
  return {x:wx,y:wy,onWall,wallSide}
}
export function placeCityDefender(x,y,siege,obstacles=[]){
  if(!siege||!Number.isFinite(x)||!Number.isFinite(y))return {ok:false,message:'无效坐标'}
  const wall=snapToCityWall(x,y,siege,26,8)
  if(wall)return {ok:true,...wall}
  if(isInsideCity({x,y},siege)){
    const pt={x:clamp(x,siege.innerLeft+24,siege.innerRight-24),y:clamp(y,siege.innerTop+24,siege.innerBottom-24)}
    if(obstacles.length)pushOutOfRects(pt,obstacles,18)
    pt.x=clamp(pt.x,siege.innerLeft+24,siege.innerRight-24)
    pt.y=clamp(pt.y,siege.innerTop+24,siege.innerBottom-24)
    return {ok:true,x:pt.x,y:pt.y,onWall:false,wallSide:null}
  }
  return {ok:false,message:'请将部队部署在四面城墙上或城内街区'}
}
export function defaultCityDefensePositions(units,siege,obstacles=[],savedPlan=null,mode='balanced'){
  const {left,right,top,bottom,wallThick:wt,cx,cy,innerLeft,innerRight,innerTop,innerBottom}=siege
  const half=wt/2
  const innerPosts=[
    {x:cx,y:cy,onWall:false,wallSide:null},
    {x:innerRight-96,y:cy,onWall:false,wallSide:null},
    {x:innerLeft+96,y:cy,onWall:false,wallSide:null},
    {x:cx,y:innerTop+96,onWall:false,wallSide:null},
    {x:cx,y:innerBottom-96,onWall:false,wallSide:null},
    {x:cx-220,y:cy,onWall:false,wallSide:null},
    {x:cx+220,y:cy,onWall:false,wallSide:null},
  ]
  const balancedPosts=units.length===1?[innerPosts[0]]:[
    {x:right-half,y:cy-110,onWall:true,wallSide:'east'},
    {x:left+half,y:cy-110,onWall:true,wallSide:'west'},
    {x:cx-160,y:top+half,onWall:true,wallSide:'north'},
    {x:cx-160,y:bottom-half,onWall:true,wallSide:'south'},
    {x:right-half,y:cy+120,onWall:true,wallSide:'east'},
    {x:left+half,y:cy+120,onWall:true,wallSide:'west'},
    ...innerPosts,
  ]
  const posts=mode==='inner'?innerPosts:balancedPosts
  let fallbackIdx=0
  return units.map(unit=>{
    const saved=mode==='balanced'&&savedPlan?.[unit.id]
    if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)){
      if(saved.onWall){
        const wall=snapToCityWall(saved.x,saved.y,siege,80)
        if(wall)return wall
      }else{
        const placed=placeCityDefender(saved.x,saved.y,siege,obstacles)
        if(placed.ok&&!placed.onWall)return {x:placed.x,y:placed.y,onWall:false,wallSide:null}
      }
    }
    const post=posts[fallbackIdx%posts.length]
    const ring=Math.floor(fallbackIdx/posts.length)
    fallbackIdx++
    if(post.onWall){
      const shift=ring?ring*62:0
      const wall=snapToCityWall(post.x+(post.wallSide==='north'||post.wallSide==='south'?shift:0),post.y+(post.wallSide==='west'||post.wallSide==='east'?shift:0),siege,60)
      if(wall)return wall
    }
    const pt={x:post.x+(ring%2?38:-38)*ring,y:post.y+(ring?34:0)}
    const placed=placeCityDefender(pt.x,pt.y,siege,obstacles)
    return placed.ok?{x:placed.x,y:placed.y,onWall:placed.onWall,wallSide:placed.wallSide}:{x:cx,y:cy,onWall:false,wallSide:null}
  })
}
export function createCityDefensePreview(cityId,units,savedPlan=null,damage=null){
  const totalTroops=units.reduce((sum,u)=>sum+(u.troops||0),0)
  const citySeed='region:'+cityId
  const siege=makeSiegeLayout(Math.max(600,totalTroops),citySeed,damage)
  siege.defender='player'
  siege.preview=true
  const covers=makeSiegeCovers(citySeed,siege,siege.buildings)
  const obstacles=battleObstacles(EXPANDED_ARENA,siege,'city',[])
  const positions=defaultCityDefensePositions(units,siege,obstacles,savedPlan,'balanced')
  const actors=units.map((u,i)=>({
    id:u.id,name:u.name,type:u.type,troops:u.troops,hp:u.troops,maxHp:u.troops,
    x:positions[i].x,y:positions[i].y,onWall:positions[i].onWall,wallSide:positions[i].wallSide
  }))
  return {siege,covers,obstacles,wallRoute:wallRoute(siege),units:actors}
}
const isGateOpen=g=>!!(g&&(g.breached||g.sortieOpen))
function isInsideCity(p,siege){
  return p.x>siege.innerLeft-4&&p.x<siege.innerRight+4&&p.y>siege.innerTop-4&&p.y<siege.innerBottom+4
}
function nearBreachedGate(p,siege,radius){
  return siege.gates.some(g=>isGateOpen(g)&&Math.hypot(p.x-g.x,p.y-g.y)<=radius)
}
function siegeWallRects(siege){
  const {left,right,top,bottom,wallThick:t,cx,cy}=siege,rects=[]
  const [west,north,south,east]=siege.gates
  const addVert=(wx,gate)=>{
    if(!isGateOpen(gate)){rects.push({x:wx,y:cy,w:t,h:bottom-top,pad:16});return}
    const topH=gate.y-gate.half-top,botH=bottom-(gate.y+gate.half)
    if(topH>0)rects.push({x:wx,y:top+topH/2,w:t,h:topH,pad:16})
    if(botH>0)rects.push({x:wx,y:gate.y+gate.half+botH/2,w:t,h:botH,pad:16})
  }
  const addHoriz=(wy,gate)=>{
    if(!isGateOpen(gate)){rects.push({x:cx,y:wy,w:right-left,h:t,pad:16});return}
    const leftW=gate.x-gate.half-left,rightW=right-(gate.x+gate.half)
    if(leftW>0)rects.push({x:left+leftW/2,y:wy,w:leftW,h:t,pad:16})
    if(rightW>0)rects.push({x:gate.x+gate.half+rightW/2,y:wy,w:rightW,h:t,pad:16})
  }
  addVert(left+t/2,west);addVert(right-t/2,east)
  addHoriz(top+t/2,north);addHoriz(bottom-t/2,south)
  return rects
}
function siegeMoatRects(siege){
  if(!siege?.hasMoat)return []
  const {left:cl,right:cr,top:ct,bottom:cb,cx,cy}=siege,mg=14,mw=44,bh=54
  const oL=cl-mg-mw,oR=cr+mg+mw,oT=ct-mg-mw,oB=cb+mg+mw
  const make=(x1,y1,x2,y2)=>({x:(x1+x2)/2,y:(y1+y2)/2,w:x2-x1,h:y2-y1,pad:14})
  return [
    make(oL,oT,cl-mg,cy-bh),make(oL,cy+bh,cl-mg,oB),
    make(cr+mg,oT,oR,cy-bh),make(cr+mg,cy+bh,oR,oB),
    make(oL,oT,cx-bh,ct-mg),make(cx+bh,oT,oR,ct-mg),
    make(oL,cb+mg,cx-bh,oB),make(cx+bh,cb+mg,oR,oB),
  ]
}
function riverWaterRects(arena,bridges=RIVER_BRIDGES){
  // 河流扩大战场中央水体阻挡，仅保留北/中/南三座桥梁通行口。
  const midX=arena.x+arena.w/2,make=(y1,y2)=>({x:midX,y:(y1+y2)/2,w:116,h:y2-y1,pad:12})
  const bounds=[arena.y,...bridges.flat(),arena.y+arena.h]
  return bounds.filter((_,i)=>i%2===0).map((start,i)=>make(start,bounds[i*2+1]))
}
function battleObstacles(arena,siege,terrain,solids,bridges=RIVER_BRIDGES){
  if(siege)return [...siegeWallRects(siege),...siegeMoatRects(siege),...(siege.buildings||[]).map(b=>({x:b.x,y:b.y,w:b.w,h:b.h,pad:16}))]
  if(arena?.expanded&&terrain==='river')return [...riverWaterRects(arena,bridges),...solids]
  return solids
}
// 点到实体时停在保护区内侧。点中心标记优先贴近来路，点击边缘可指定另一面。
function fieldDestination(nav,sx,sy,x,y){
  const targets=nav.solids?.length?nav.obstacles:nav.buildingObstacles
  if(!targets?.length||!pointBlocked(x,y,targets))return {x,y}
  const choices=[]
  for(const b of targets){
    const dx=x-b.x,dy=y-b.y
    if(Math.abs(dx)>b.w/2+b.pad||Math.abs(dy)>b.h/2+b.pad)continue
    const center=Math.abs(dx)<=Math.min(70,b.w*.4)&&Math.abs(dy)<=Math.min(20,b.h*.35)
    const add=(u,v)=>{
      if(u<nav.arena.minX||u>nav.arena.maxX||v<nav.arena.minY||v>nav.arena.maxY||pointBlocked(u,v,nav.obstacles))return
      const distance=Math.hypot(u-sx,v-sy)
      choices.push({x:u,y:v,cost:center?distance:Math.hypot(u-x,v-y)+distance*.05})
    }
    for(const side of [-1,1]){
      add(b.x+side*(b.w/2+b.pad+4),y)
      add(x,b.y+side*(b.h/2+b.pad+4))
    }
  }
  const best=choices.sort((a,b)=>a.cost-b.cost)[0]
  return best?{x:best.x,y:best.y}:{x:sx,y:sy}
}
function pushOutOfRects(entity,rects,defaultPad=16){
  for(const b of rects){
    const pad=b.pad??defaultPad,hx=b.w/2+pad,hy=b.h/2+pad,dx=entity.x-b.x,dy=entity.y-b.y
    if(Math.abs(dx)<hx&&Math.abs(dy)<hy){
      const ox=hx-Math.abs(dx),oy=hy-Math.abs(dy)
      if(ox<oy)entity.x=b.x+(dx>=0?hx:-hx)
      else entity.y=b.y+(dy>=0?hy:-hy)
    }
  }
}
function pointBlocked(x,y,rects){
  for(const r of rects){
    const pad=r.pad??16
    if(Math.abs(x-r.x)<r.w/2+pad&&Math.abs(y-r.y)<r.h/2+pad)return true
  }
  return false
}
function segmentIntersectsRect(ax,ay,bx,by,r,padOverride){
  const pad=padOverride??r.pad??16,minX=r.x-r.w/2-pad,maxX=r.x+r.w/2+pad,minY=r.y-r.h/2-pad,maxY=r.y+r.h/2+pad
  const dx=bx-ax,dy=by-ay
  let t0=0,t1=1
  const clip=(p,q)=>{
    if(Math.abs(p)<1e-9)return q>=0
    const t=q/p
    if(p<0){if(t>t1)return false;if(t>t0)t0=t}
    else{if(t<t0)return false;if(t<t1)t1=t}
    return true
  }
  return clip(-dx,ax-minX)&&clip(dx,maxX-ax)&&clip(-dy,ay-minY)&&clip(dy,maxY-ay)&&t0<=t1
}
function segmentBlocked(ax,ay,bx,by,rects){
  // 允许从碰撞边界沿切线离开。
  for(const r of rects)if(segmentIntersectsRect(ax,ay,bx,by,r,(r.pad??16)-.001))return true
  return false
}
const NAV_DIRS=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]]
function buildNavGrid(arena,obstacles,cell=40){
  if(!obstacles.length)return {arena,obstacles,cell,cols:0,rows:0,blocked:null,nearWall:null}
  const cols=Math.ceil(arena.w/cell),rows=Math.ceil(arena.h/cell),n=cols*rows
  const blocked=new Uint8Array(n),nearWall=new Uint8Array(n)
  for(let r=0;r<rows;r++){
    const wy=arena.y+(r+.5)*cell
    for(let c=0;c<cols;c++){
      const wx=arena.x+(c+.5)*cell
      if(wx<arena.minX-12||wx>arena.maxX+12||wy<arena.minY-12||wy>arena.maxY+12||pointBlocked(wx,wy,obstacles))blocked[r*cols+c]=1
    }
  }
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    if(blocked[r*cols+c])continue
    for(const [dc,dr] of NAV_DIRS){
      const nc=c+dc,nr=r+dr
      if(nc>=0&&nc<cols&&nr>=0&&nr<rows&&blocked[nr*cols+nc]){nearWall[r*cols+c]=1;break}
    }
  }
  return {arena,obstacles,cell,cols,rows,blocked,nearWall}
}
function nearestWalkableCell(nav,col,row,x,y){
  const {cols,rows,blocked}=nav
  // 起终点可能紧贴石墙，最近的空格也必须与该点在墙的同侧。
  const reachable=(c,r)=>!blocked[r*cols+c]&&(!nav.solids?.length||
    !segmentBlocked(x,y,nav.arena.x+(c+.5)*nav.cell,nav.arena.y+(r+.5)*nav.cell,nav.obstacles))
  col=clamp(col,0,cols-1);row=clamp(row,0,rows-1)
  if(reachable(col,row))return row*cols+col
  for(let rad=1;rad<Math.max(cols,rows);rad++){
    let best=-1,bestD=Infinity
    for(let dr=-rad;dr<=rad;dr++)for(let dc=-rad;dc<=rad;dc++){
      if(Math.abs(dc)!==rad&&Math.abs(dr)!==rad)continue
      const nc=col+dc,nr=row+dr
      if(nc<0||nc>=cols||nr<0||nr>=rows)continue
      const idx=nr*cols+nc
      if(reachable(nc,nr)){const d=dc*dc+dr*dr;if(d<bestD){bestD=d;best=idx}}
    }
    if(best>=0)return best
  }
  return -1
}
function smoothPath(raw,obstacles){
  if(raw.length<=2)return raw.slice(1)
  const out=[]
  let i=0
  while(i<raw.length-1){
    let furthest=i+1
    for(let j=raw.length-1;j>i+1;j--){
      if(!segmentBlocked(raw[i].x,raw[i].y,raw[j].x,raw[j].y,obstacles)){furthest=j;break}
    }
    out.push(raw[furthest])
    i=furthest
  }
  return out
}
export function findBattlePath(nav,sx,sy,gx,gy,siege=null){
  const {arena,obstacles,cell,cols,rows,blocked,nearWall}=nav
  let tx=clamp(gx,arena.minX,arena.maxX),ty=clamp(gy,arena.minY,arena.maxY)
  if(!obstacles.length)return [{x:tx,y:ty}]
  const anyGateOpen=!!siege&&(siege.breached||siege.gates.some(isGateOpen))
  if(nav.solids?.length||(nav.buildingObstacles?.length&&(!siege||anyGateOpen||isInsideCity({x:sx,y:sy},siege)))){
    const goal=fieldDestination(nav,sx,sy,tx,ty)
    tx=goal.x;ty=goal.y
  }
  // 攻城战所有城门关闭时点击城内，智能自动寻路绕过护城河前往最近城门桥头破门；若有城门已破或已打开则可直接穿门进出。
  if(siege&&!anyGateOpen&&!isInsideCity({x:sx,y:sy},siege)&&isInsideCity({x:tx,y:ty},siege)){
    const gate=[...siege.gates].sort((a,b)=>(Math.hypot(sx-a.outerX,sy-a.outerY)+Math.hypot(tx-a.x,ty-a.y)*.5)-(Math.hypot(sx-b.outerX,sy-b.outerY)+Math.hypot(tx-b.x,ty-b.y)*.5))[0]
    tx=gate.outerX;ty=gate.outerY
  }
  if(siege&&!anyGateOpen&&isInsideCity({x:sx,y:sy},siege)&&!isInsideCity({x:tx,y:ty},siege)){
    const gate=[...siege.gates].sort((a,b)=>(Math.hypot(sx-a.innerX,sy-a.innerY)+Math.hypot(tx-a.x,ty-a.y)*.5)-(Math.hypot(sx-b.innerX,sy-b.innerY)+Math.hypot(tx-b.x,ty-b.y)*.5))[0]
    tx=gate.innerX;ty=gate.innerY
  }
  if(!pointBlocked(tx,ty,obstacles)&&!segmentBlocked(sx,sy,tx,ty,obstacles))return [{x:tx,y:ty}]
  const sc=Math.floor((sx-arena.x)/cell),sr=Math.floor((sy-arena.y)/cell)
  const gc=Math.floor((tx-arena.x)/cell),gr=Math.floor((ty-arena.y)/cell)
  const startIdx=nearestWalkableCell(nav,sc,sr,sx,sy),goalIdx=nearestWalkableCell(nav,gc,gr,tx,ty)
  if(startIdx<0||goalIdx<0)return [{x:sx,y:sy}]
  const goalCol=goalIdx%cols,goalRow=(goalIdx/cols)|0
  const n=cols*rows,gScore=new Float32Array(n).fill(Infinity),parent=new Int32Array(n).fill(-1),closed=new Uint8Array(n)
  const heapIdx=[],heapF=[]
  const push=(idx,f)=>{
    let i=heapIdx.length;heapIdx.push(idx);heapF.push(f)
    while(i>0){const p=(i-1)>>1;if(heapF[p]<=heapF[i])break;heapIdx[i]=heapIdx[p];heapF[i]=heapF[p];heapIdx[p]=idx;heapF[p]=f;i=p}
  }
  const pop=()=>{
    const top=heapIdx[0],lastIdx=heapIdx.pop(),lastF=heapF.pop()
    if(heapIdx.length){
      let i=0;heapIdx[0]=lastIdx;heapF[0]=lastF
      for(;;){
        const l=i*2+1,r=l+1;let s=i
        if(l<heapIdx.length&&heapF[l]<heapF[s])s=l
        if(r<heapIdx.length&&heapF[r]<heapF[s])s=r
        if(s===i)break
        const ti=heapIdx[i],tf=heapF[i];heapIdx[i]=heapIdx[s];heapF[i]=heapF[s];heapIdx[s]=ti;heapF[s]=tf;i=s
      }
    }
    return top
  }
  const octile=(c,r)=>{const dx=Math.abs(c-goalCol),dy=Math.abs(r-goalRow);return Math.max(dx,dy)+(Math.SQRT2-1)*Math.min(dx,dy)}
  gScore[startIdx]=0
  push(startIdx,octile(startIdx%cols,(startIdx/cols)|0))
  let bestIdx=startIdx,bestH=octile(startIdx%cols,(startIdx/cols)|0),reached=false
  while(heapIdx.length){
    const curr=pop()
    if(closed[curr])continue
    closed[curr]=1
    if(curr===goalIdx){reached=true;bestIdx=curr;break}
    const cc=curr%cols,cr=(curr/cols)|0
    const h=octile(cc,cr)
    if(h<bestH){bestH=h;bestIdx=curr}
    const baseG=gScore[curr]
    for(const [dc,dr,step] of NAV_DIRS){
      const nc=cc+dc,nr=cr+dr
      if(nc<0||nc>=cols||nr<0||nr>=rows)continue
      const ni=nr*cols+nc
      if(closed[ni]||blocked[ni])continue
      // 禁止斜向贴角穿墙
      if(dc&&dr&&(blocked[cr*cols+nc]||blocked[nr*cols+cc]))continue
      const ng=baseG+step+(nearWall[ni]?.4:0)
      if(ng<gScore[ni]){
        gScore[ni]=ng;parent[ni]=curr
        push(ni,ng+octile(nc,nr))
      }
    }
  }
  const chain=[]
  for(let cur=bestIdx;cur>=0;cur=parent[cur])chain.push(cur)
  chain.reverse()
  const raw=[{x:sx,y:sy}]
  for(let i=nav.solids?.length?0:1;i<chain.length;i++){
    const idx=chain[i]
    raw.push({x:arena.x+((idx%cols)+.5)*cell,y:arena.y+(((idx/cols)|0)+.5)*cell})
  }
  if(reached&&!pointBlocked(tx,ty,obstacles))raw.push({x:tx,y:ty})
  const smooth=smoothPath(raw,obstacles)
  return smooth.length?smooth:[{x:raw[raw.length-1].x,y:raw[raw.length-1].y}]
}

export class CampaignBattle extends Battle {
  get weather(){
    return this.fixedWeather??worldClock(this.world).weather
  }
  constructor(level, roster, regionEnemies=null, ammoStock=null, coverSeed=`campaign:${level}`, terrain=null, weather=null, cityDefense=null, world=ammoStock) {
    const troops = roster.reduce((sum, unit) => sum + unit.troops, 0)
    super('campaign', level, troops)
    this.terrain=terrain
    this.world=world
    this.fixedWeather=weather==null&&Number.isFinite(world?.worldSeconds)?null:battleWeather(weather)
    // 保留原始战斗标识判断攻守，地形只认本局种子和村庄的统一编号。
    this.coverSeed=coverSeed
    if(terrain==='village'){
      const siteKey=String(coverSeed).match(/^(?:region|raid):(.+)$/)?.[1]
      const village=siteKey&&(mapBaseSite(siteKey)??mapBaseSite(Number(siteKey)))
      if(village?.type==='village')this.coverSeed=`village:${village.size}:${village.id}:${ammoStock?.villageMapSeed??0}`
    }
    this.arena=terrain?{...EXPANDED_ARENA}:{...LEGACY_ARENA}
    this.ammoStock=ammoStock;this.ammoSpent=0;this.grenadesSpent=0
    this.garrison=!!(PATROL_ROUTES[terrain]||terrain==='city')&&!String(coverSeed).startsWith('raid:')&&Array.isArray(regionEnemies)&&regionEnemies.length>0
    const isSiege=this.garrison&&terrain==='city'
    const isPlayerCityDefense=!isSiege&&terrain==='city'&&String(coverSeed).startsWith('raid:')
    this.coverZone=COVER_ZONE
    this.enemyIntervalMultiplier=1
    this.armedTroops=armedCount(roster)
    const columns = Math.max(1, Math.ceil(Math.sqrt(roster.length / 2)))
    const rows = Math.ceil(roster.length / columns)
    const a=this.arena
    this.units = roster.map((unit, i) => {
      let x,y
      if(a.expanded){
        // 多列攻城部队也从西墙守军的初始视野外出发。
        const baseX=isSiege?330:460,spanX=isSiege?170:320,spanY=isSiege?440:560,midY=a.y+a.h/2
        x=roster.length===1?baseX+110:columns===1?baseX+60:baseX+(i%columns)*spanX/(columns-1)
        y=rows===1?midY:midY-spanY/2+Math.floor(i/columns)*spanY/(rows-1)
      }else{
        x=roster.length===1?340:columns===1?280:150+(i%columns)*300/(columns-1)
        y=rows===1?405:215+Math.floor(i/columns)*360/(rows-1)
      }
      return battleActor(unit,x,y)
    })
    this.selectedUnitId = this.units.length===1?this.units[0].id:null
    this.enemySequence = 0
    this.enemyUnitsDestroyed = 0
    this.defeatedWeapons = Object.fromEntries(WEAPONS.map(weapon=>[weapon.id,0]))
    this.lostTroops = 0; this.lostUnits = 0
    this.combatReady = true
    this.detachmentSequence=0;this.enemyDetachmentSequence=0;this.casualties={}
    if(regionEnemies){this.regionEnemyQueue=regionEnemies.map(u=>({...u}));this.goal=1;this.pending=this.regionEnemyQueue.length}
    this.enemyTroops=regionEnemies?regionEnemies.reduce((sum,unit)=>sum+unit.troops,0):enemyWaveTroops(level,this.wave,0,this.pending)
    if(isSiege){
      const cityKey=String(coverSeed).match(/^region:(.+)$/)?.[1]
      this.siege=makeSiegeLayout(this.enemyTroops,coverSeed,ammoStock?.mapRegions?.[cityKey]?.gateDamage)
      this.wallRoute=wallRoute(this.siege)
      this.siege.originalGarrison=this.regionEnemyQueue.map(u=>({name:u.name,type:u.type,weapon:u.weapon||'rifle',troops:u.troops}))
      this.covers=makeSiegeCovers(coverSeed,this.siege,this.siege.buildings)
      // 攻城战守军四面布防：西、北、南、东四座城墙与四门内街均派兵值守，不留空门。
      const garrison=buildSiegeGarrison(this.regionEnemyQueue)
      let wallIdx=0,streetIdx=0
      garrison.forEach((spec,i)=>{
        const onWall=spec.onWall!==undefined?spec.onWall:(garrison.length===1||i%2===0)
        if(onWall){
          const idx=spec.slot!==undefined?spec.slot:wallIdx++
          const st=SIEGE_WALL_STATIONS[idx%SIEGE_WALL_STATIONS.length]
          const offset=idx>=SIEGE_WALL_STATIONS.length?24:0
          const ex=st.wall==='north'||st.wall==='south'?clamp(st.x+offset,st.minPos,st.maxPos):st.x
          const ey=st.wall==='west'||st.wall==='east'?clamp(st.y+offset,st.minPos,st.maxPos):st.y
          this.enemies.push({...spec,x:ex,y:ey,hp:spec.troops,maxHp:spec.troops,cool:.65+(i%4)*.12,onWall:true,wallSide:st.wall,homeWall:st.wall,wallMin:st.minPos,wallMax:st.maxPos})
        }else{
          const idx=spec.slot!==undefined?spec.slot:streetIdx++
          const pt=SIEGE_STREET_POINTS[idx%SIEGE_STREET_POINTS.length]
          const offset=idx>=SIEGE_STREET_POINTS.length?22:0
          this.enemies.push({...spec,x:pt.x+offset,y:pt.y,homeStreetPos:{x:pt.x+offset,y:pt.y},homeGateSide:pt.side||null,hp:spec.troops,maxHp:spec.troops,cool:.75+(i%4)*.15,onWall:false})
        }
      })
      this.regionEnemyQueue=[];this.pending=0
      for(const guard of this.enemies)this.startPatrol(guard)
    }else if(isPlayerCityDefense){
      // 我方守城战：复用该城池真实城墙、四门、护城河与街区，我方按「城防布防」部署在城墙/城内，来袭敌军从城外攻门。
      const cityKey=cityDefense?.siteId||String(coverSeed).replace(/^raid:/,'')
      const citySeed='region:'+cityKey
      this.coverSeed=citySeed
      this.siege=makeSiegeLayout(Math.max(troops,this.enemyTroops),citySeed,ammoStock?.mapRegions?.[cityKey]?.gateDamage)
      this.siege.defender='player'
      this.siege.attackSides=cityDefense?.attackSides?.length?[...cityDefense.attackSides]:['east']
      this.wallRoute=wallRoute(this.siege)
      this.covers=makeSiegeCovers(citySeed,this.siege,this.siege.buildings)
    }else{
      // 每场战斗按关卡（或地区/据点）种子与地形生成固定掩体布局。
      this.covers=makeCovers(this.coverSeed,terrain,this.arena)
    }
    this.navVersion=0;this.nav=null
    if(isPlayerCityDefense){
      const {obstacles}=this.getNav()
      const positions=defaultCityDefensePositions(this.units,this.siege,obstacles,cityDefense?.defensePlan||null,'balanced')
      this.units.forEach((unit,i)=>{
        unit.x=positions[i].x;unit.y=positions[i].y
        unit.onWall=positions[i].onWall
        if(positions[i].wallSide)unit.wallSide=positions[i].wallSide
        unit.target={x:unit.x,y:unit.y}
      })
    }else if(this.covers[0]?.field){
      const {obstacles}=this.getNav()
      for(const unit of this.units){
        pushOutOfRects(unit,obstacles)
        unit.target={x:unit.x,y:unit.y}
      }
    }
  }
  startPatrol(enemy,index=0,parent=null){
    let points
    if(this.siege)points=cityPatrol(enemy,this.siege)
    else if(parent)points=parent.patrol.points
    else{
      const routes=PATROL_ROUTES[this.terrain]
      const variant=this.covers[0]?.variant
      const patrolTransform=variant?{flipX:false,flipY:variant.flipY,shiftY:variant.shiftY}:null
      const route=routes[index%routes.length],offset=Math.floor(index/routes.length)%route.length
      points=route.map((_,i)=>{
        const [bx,by]=route[(i+offset)%route.length]
        const {x,y}=transformFieldPoint(bx,by,patrolTransform)
        return fieldDestination(this.getNav(),x,y,x,y)
      })
      Object.assign(enemy,points[0])
    }
    enemy.patrol={points,next:1,mode:'patrol',lastSeen:parent?.patrol.lastSeen||null}
    if(enemy.onWall)enemy.facing=WALL_OUT_ANGLE[enemy.homeWall||enemy.wallSide]??Math.PI
    else{
      const nextPt=points[enemy.patrol.next]||points[0]
      enemy.facing=nextPt&&Math.hypot(nextPt.x-enemy.x,nextPt.y-enemy.y)>1?Math.atan2(nextPt.y-enemy.y,nextPt.x-enemy.x):Math.PI
    }
  }
  rememberContact(guard,attacker){
    if(guard?.routing)return
    if(guard.patrol)guard.patrol.lastSeen={x:attacker.x,y:attacker.y,until:this.time+SEARCH_SECONDS}
    if(attacker&&guard)guard.facing=Math.atan2(attacker.y-guard.y,attacker.x-guard.x)
    if(this.siege&&guard.onWall){
      const gate=this.nearestSiegeGate(attacker)
      if(gate)this.markGateAttacked(gate,attacker)
    }
  }
  markGateAttacked(gate,attacker){
    if(!gate)return
    gate.lastHitAt=this.time
    gate.alertUntil=this.time+SEARCH_SECONDS
    gate.underAttack=true
    gate.everAttacked=true
    gate.threatPoint=attacker?{x:attacker.x,y:attacker.y}:{x:gate.outerX,y:gate.outerY}
  }
  nearestSiegeGate(point,gates=this.siege?.gates){
    if(!gates?.length)return null
    return gates.reduce((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)<Math.hypot(b.x-point.x,b.y-point.y)?a:b)
  }
  climbWallGuard(guard,gate){
    const s=this.siege
    if(!s||guard.onWall||!gate||gate.breached)return
    const half=s.wallThick/2,side=gate.side,vert=side==='west'||side==='east'
    const minPos=vert?s.top+50:s.left+70,maxPos=vert?s.bottom-50:s.right-70
    const wallCoord=side==='west'?s.left+half:side==='east'?s.right-half:side==='north'?s.top+half:s.bottom-half
    const center=vert?gate.y:gate.x
    const taken=this.enemies.filter(e=>e!==guard&&e.hp>0&&e.onWall&&e.wallSide===side).map(e=>vert?e.y:e.x)
    let chosen=center
    for(const delta of [0,-76,76,-152,152,-228,228,-304,304,-380,380]){
      const cand=clamp(center+delta,minPos,maxPos)
      if(taken.every(pos=>Math.abs(pos-cand)>=68)){chosen=cand;break}
    }
    guard.onWall=true
    guard.wallSide=side
    guard.homeWall=side
    guard.climbedFromStreet=true
    guard.climbedGateSide=side
    guard.wallMin=minPos
    guard.wallMax=maxPos
    guard.x=vert?wallCoord:chosen
    guard.y=vert?chosen:wallCoord
    guard.path=null
    delete guard.reinforceGate
  }
  descendWallGuard(guard,gate,forSortie=false){
    const s=this.siege
    if(!s||!guard.onWall)return
    const inset=34
    let nx=guard.x,ny=guard.y
    if(forSortie&&gate){nx=gate.innerX;ny=gate.innerY}
    else if(guard.wallSide==='west')nx=s.innerLeft+inset
    else if(guard.wallSide==='east')nx=s.innerRight-inset
    else if(guard.wallSide==='north')ny=s.innerTop+inset
    else if(guard.wallSide==='south')ny=s.innerBottom-inset
    else if(gate){nx=gate.innerX;ny=gate.innerY}
    guard.onWall=false
    delete guard.wallSide;delete guard.homeWall;delete guard.wallMin;delete guard.wallMax;delete guard.climbedFromStreet;delete guard.climbedGateSide;delete guard.reinforceGate;delete guard.supportWall;delete guard.reliefTargetWall
    guard.x=clamp(nx,s.innerLeft+24,s.innerRight-24)
    guard.y=clamp(ny,s.innerTop+24,s.innerBottom-24)
    pushOutOfRects(guard,this.getNav().obstacles,16)
    guard.x=clamp(guard.x,s.innerLeft+24,s.innerRight-24)
    guard.y=clamp(guard.y,s.innerTop+24,s.innerBottom-24)
    guard.path=null
    if(guard.patrol&&!forSortie){
      guard.patrol.points=cityPatrol(guard,s)
      guard.patrol.next=0
    }
  }
  updateSiegeDefense(alive,sightings){
    const s=this.siege
    if(!s)return
    const insidePlayers=alive.filter(u=>isInsideCity(u,s))
    const breachedGates=s.gates.filter(g=>g.breached)
    for(const g of s.gates)g.penetrated=false
    if(insidePlayers.length&&breachedGates.length){
      for(const u of insidePlayers){
        const closest=this.nearestSiegeGate(u,breachedGates)
        if(closest)closest.penetrated=true
        for(const g of breachedGates)if(Math.hypot(u.x-g.x,u.y-g.y)<=480)g.penetrated=true
      }
      // 我方部队攻入城内后，当前已破城门城墙上的守军（含此前登墙增援部队）全部撤入城内展开巷战。
      for(const guard of this.enemies){
        if(guard.hp<=0||!guard.onWall)continue
        const g=s.gates.find(gate=>gate.side===guard.wallSide)
        if(g?.penetrated)this.descendWallGuard(guard,g)
      }
    }
    for(const [,target] of sightings){
      const g=this.nearestSiegeGate(target)
      if(g)this.markGateAttacked(g,target)
    }
    for(const u of insidePlayers){
      const g=this.nearestSiegeGate(u,breachedGates.length?breachedGates:s.gates)
      if(g)this.markGateAttacked(g,u)
    }
    for(const g of s.gates){
      g.underAttack=!!(g.alertUntil&&g.alertUntil>this.time)
      if(!g.underAttack)g.threatPoint=null
    }
    // 城门未破时，已赶至该门城墙根的城内巡逻部队直接登上该门城墙增援；城门破后或我方已入城则不再登墙。
    if(!insidePlayers.length){
      for(const guard of this.enemies){
        if(guard.hp<=0||guard.onWall||!guard.patrol||!guard.reinforceGate||guard.sortie)continue
        const g=s.gates.find(gate=>gate.side===guard.reinforceGate)
        if(!g||!g.underAttack||g.breached){delete guard.reinforceGate;continue}
        const nearDoor=Math.hypot(guard.x-g.innerX,guard.y-g.innerY)<=72
        const nearWall=g.side==='west'?guard.x<=s.innerLeft+52&&Math.abs(guard.y-g.y)<=220
          :g.side==='east'?guard.x>=s.innerRight-52&&Math.abs(guard.y-g.y)<=220
          :g.side==='north'?guard.y<=s.innerTop+52&&Math.abs(guard.x-g.x)<=220
          :guard.y>=s.innerBottom-52&&Math.abs(guard.x-g.x)<=220
        if(nearDoor||nearWall)this.climbWallGuard(guard,g)
      }
    }
    // 战事平息、上墙增援的城内巡逻士兵回归巡逻时：
    // 1) 晴朗天气且城门完好：只派归属该城门的城内守军（如攻击西门只派西门守军）临时开门出城侦察，其余各门巡逻兵直接下墙回城继续巡逻；
    // 2) 非晴朗天气（阴雨/大雾/夜战）或城门已破：不开门，全部登墙巡逻兵直接下墙回到城内恢复各自巡逻路线。
    const anyGateUnderAttack=s.gates.some(g=>g.underAttack)
    if(!anyGateUnderAttack&&!insidePlayers.length){
      const calmByGate=new Map()
      for(const guard of this.enemies){
        if(guard.hp<=0||!guard.onWall||!guard.climbedFromStreet||!guard.patrol)continue
        if(sightings.has(guard))continue
        const last=guard.patrol.lastSeen
        if(last&&last.until>this.time&&Math.hypot(guard.x-last.x,guard.y-last.y)>=25)continue
        const side=guard.climbedGateSide||guard.wallSide
        const gate=s.gates.find(g=>g.side===side)
        if(!gate)continue
        if(!calmByGate.has(gate))calmByGate.set(gate,[])
        calmByGate.get(gate).push(guard)
      }
      const clearWeather=(this.weather?.id||'clear')==='clear'
      for(const [gate,list] of calmByGate){
        const hasGateTags=list.some(g=>g.homeGateSide)
        const scouts=clearWeather&&!gate.breached?(hasGateTags?list.filter(g=>g.homeGateSide===gate.side):list.slice(0,1)):[]
        const scoutSet=new Set(scouts)
        if(scouts.length&&!gate.sortieOpen){
          gate.sortieOpen=true
          gate.sortieChangedAt=this.time
          s.sortieNotice=4.5
          s.sortieGateName=gate.name
          this.invalidateNav()
        }
        let slot=0
        for(const guard of list){
          const isScout=scoutSet.has(guard)
          this.descendWallGuard(guard,gate,isScout)
          guard.patrol.lastSeen=null
          guard.path=null
          if(isScout){
            guard.sortie={gateSide:gate.side,points:buildSortieRoute(gate,s,slot++),next:0}
            guard.patrol.mode='sortie'
          }else{
            guard.patrol.mode='patrol'
          }
        }
      }
    }
    // 推进出城侦察的巡逻部队：走完城外侦察路线回到城内后恢复内街巡逻；遇敌交火失联后若仍在城外则自动沿原门返城。
    for(const guard of this.enemies){
      if(guard.hp<=0||guard.onWall||!guard.sortie||!guard.patrol)continue
      const gate=s.gates.find(g=>g.side===guard.sortie.gateSide)
      if(insidePlayers.length&&isInsideCity(guard,s)){
        delete guard.sortie
        guard.patrol.points=cityPatrol(guard,s)
        guard.patrol.next=0
        continue
      }
      if(sightings.has(guard))continue
      const last=guard.patrol.lastSeen
      if(last&&last.until>this.time&&Math.hypot(guard.x-last.x,guard.y-last.y)>=25)continue
      if(guard.patrol.mode==='search'||guard.patrol.mode==='engaged'){
        if(isInsideCity(guard,s)){
          delete guard.sortie
          guard.patrol.points=cityPatrol(guard,s)
          guard.patrol.next=0
          guard.patrol.mode='patrol'
          guard.path=null
          continue
        }else if(gate){
          guard.sortie.points=[{x:gate.outerX,y:gate.outerY},{x:gate.innerX+Math.sign(s.cx-gate.innerX)*24,y:gate.innerY+Math.sign(s.cy-gate.innerY)*24}]
          guard.sortie.next=0
          guard.path=null
        }
      }
      const pt=guard.sortie.points[guard.sortie.next]
      if(pt&&Math.hypot(guard.x-pt.x,guard.y-pt.y)<26){
        guard.sortie.next++
        guard.path=null
      }
      if(guard.sortie.next>=guard.sortie.points.length&&isInsideCity(guard,s)){
        delete guard.sortie
        guard.patrol.points=cityPatrol(guard,s)
        guard.patrol.next=0
        guard.patrol.mode='patrol'
        guard.path=null
      }
    }
    // 出城侦察的士兵全部返回城内（或阵亡）且门洞无我方部队阻挡时，重新关闭该城门。
    for(const g of s.gates){
      if(!g.sortieOpen||g.breached)continue
      const scoutsOutside=this.enemies.some(e=>e.hp>0&&!e.onWall&&(e.sortie?.gateSide===g.side||!isInsideCity(e,s)))
      const playerAtDoor=alive.some(u=>Math.hypot(u.x-g.x,u.y-g.y)<g.half+42)
      if(!scoutsOutside&&!playerAtDoor){
        g.sortieOpen=false
        g.sortieChangedAt=this.time
        this.invalidateNav()
      }
    }
    // 当某个城门守军全部被消灭（墙上已无存活守军、城内也无赶赴登墙部队）且我方尚未入城时：
    // 其他未遇袭城墙的主力继续留守本墙，仅各自就近分出一小队兵力沿城墙马道前去支援该空城门。
    if(!insidePlayers.length){
      for(const g of s.gates){
        if(!(g.underAttack||g.everAttacked||g.hp<g.maxHp)||g.penetrated)continue
        const hasWallGuard=this.enemies.some(e=>e.hp>0&&e.onWall&&((e.homeWall||e.wallSide)===g.side||e.reliefTargetWall===g.side))
        const hasStreetClimber=this.enemies.some(e=>e.hp>0&&!e.onWall&&e.reinforceGate===g.side)
        if(!hasWallGuard&&!hasStreetClimber)this.dispatchWallRelief(g)
      }
    }
    for(const g of s.gates)g.needsWallReinforce=false
    this.siegeInsidePlayers=insidePlayers
  }
  dispatchWallRelief(gate){
    const s=this.siege
    if(!s||!gate||this.enemies.length>=20)return []
    const wall=this.wallRoute,targetPos=wall.project(gate)
    const donors=this.enemies.filter(e=>{
      if(e.hp<=0||!e.onWall||e.isDetachment||e.climbedFromStreet||e.reliefTargetWall)return false
      const side=e.homeWall||e.wallSide
      if(!side||side===gate.side)return false
      const ownGate=s.gates.find(g=>g.side===side)
      if(ownGate?.underAttack||e.patrol?.mode==='engaged')return false
      if(e.reliefSentSides?.includes(gate.side))return false
      return Math.ceil(e.hp)>=16
    }).sort((a,b)=>Math.abs(wall.distance(wall.project(a),targetPos))-Math.abs(wall.distance(wall.project(b),targetPos)))
    const sent=[]
    for(const donor of donors.slice(0,2)){
      if(this.enemies.length>=20)break
      const aliveNow=Math.ceil(Math.max(0,donor.hp))
      const detTroops=clamp(Math.round(aliveNow*.3),6,Math.floor(aliveNow*.4))
      if(detTroops<6||aliveNow-detTroops<8)continue
      const preLosses=donor.maxHp-aliveNow
      this.kills+=preLosses-(donor.recordedTroopLosses||0)
      const origWeapons=donor.troops??donor.maxHp
      donor.hp=aliveNow-detTroops
      donor.maxHp=aliveNow-detTroops
      donor.troops=Math.max(donor.maxHp,origWeapons-detTroops)
      donor.recordedTroopLosses=0
      ;(donor.reliefSentSides??=[]).push(gate.side)
      const seq=++this.enemyDetachmentSequence
      const kind=formationKindFor({maxHp:detTroops})
      const fromSide=donor.homeWall||donor.wallSide
      const det={
        id:'edet-'+seq,
        name:`${WALL_SIDE_LABEL[fromSide]||''}援${gate.name.slice(0,1)}分队`,
        type:kind.id,weapon:donor.weapon||'rifle',
        troops:detTroops,hp:detTroops,maxHp:detTroops,recordedTroopLosses:0,cool:.65,
        isDetachment:true,onWall:true,
        x:donor.x,y:donor.y,wallSide:fromSide,homeWall:fromSide,
        wallMin:donor.wallMin,wallMax:donor.wallMax,
        reliefTargetWall:gate.side,facing:donor.facing??WALL_OUT_ANGLE[fromSide]??Math.PI,
      }
      det.patrol={points:cityPatrol(donor,s),next:0,mode:'support',lastSeen:null}
      this.enemies.push(det)
      sent.push(det)
    }
    if(sent.length){
      s.reliefNotice=4.2
      s.reliefGateName=gate.name
    }
    return sent
  }
  wallSectorMatches(guard,point){
    const s=this.siege
    if(!s||!guard.onWall)return true
    const side=guard.homeWall||guard.wallSide
    if(isInsideCity(point,s))return this.nearestSiegeGate(point)?.side===side
    if(side==='west')return point.x<=s.left+40&&point.y>=s.top-20&&point.y<=s.bottom+20||this.nearestSiegeGate(point)?.side==='west'
    if(side==='east')return point.x>=s.right-40&&point.y>=s.top-20&&point.y<=s.bottom+20||this.nearestSiegeGate(point)?.side==='east'
    if(side==='north')return point.y<=s.top+40&&point.x>=s.left-20&&point.x<=s.right+20||this.nearestSiegeGate(point)?.side==='north'
    if(side==='south')return point.y>=s.bottom-40&&point.x>=s.left-20&&point.x<=s.right+20||this.nearestSiegeGate(point)?.side==='south'
    return true
  }
  guardSight(rangeBonus=0){
    const mult=this.weather.sightMult
    return GUARD_SIGHT*mult+rangeBonus
  }
  enemyVision(guard){
    const side=guard.homeWall||guard.wallSide
    const facing=Number.isFinite(guard.facing)?guard.facing:(guard.onWall?(WALL_OUT_ANGLE[side]??Math.PI):Math.PI)
    const range=this.guardSight(guard.onWall?WALL_RANGE_BONUS:0)
    const halfAngle=guard.onWall?1.18:1.0
    const closeRadius=this.weather?.id==='night'||this.weather?.id==='fog'?45:68
    return {x:guard.x,y:guard.y,facing,range,halfAngle,closeRadius,mode:guard.patrol?.mode||'engaged'}
  }
  inVisionCone(guard,target){
    if(!guard||!target)return false
    const v=this.enemyVision(guard)
    const dist=Math.hypot(target.x-guard.x,target.y-guard.y)
    const allCovers=this.siege?.buildings?[...this.covers,...this.siege.buildings]:this.covers
    const cov=coverAt(allCovers,target.x,target.y)
    const stealthMult=!cov?1:(cov.type==='bush'||cov.type==='reeds'||cov.type==='tree')?.7:.85
    const closeR=Math.max(30,v.closeRadius*stealthMult)
    if(dist<=closeR)return true
    if(dist>v.range*stealthMult)return false
    const ang=Math.atan2(target.y-guard.y,target.x-guard.x)
    return Math.abs(angleDiff(ang,v.facing))<=v.halfAngle
  }
  effectiveRange(weapon,rangeBonus=0){
    if(!weapon||weapon===MELEE||weapon===GRENADE||weapon.id==='melee'||weapon.id==='grenade')return (weapon?.range||MELEE.range)+rangeBonus
    const weather=this.weather
    const mult=weapon.id==='mortar'?((weather.skyId??weather.id)==='rain'?.92:1):weather.rangeMult
    return weapon.range*mult+rangeBonus
  }
  spotTarget(guard,alive){
    const sight=this.guardSight(guard.onWall?WALL_RANGE_BONUS:0)
    // 观察受敌军视觉扇区、建筑/掩体遮挡与天气共同影响；绕到敌人视野盲区可实施偷袭。
    return nearestEnemy(guard,alive,sight,u=>!this.shotBlocked(guard,u,'rifle')&&this.wallSectorMatches(guard,u)&&this.inVisionCone(guard,u))
  }
  // 先汇总所有目击，再统一下令，避免排在前面的巡逻队漏掉本帧警报。
  guardContacts(alive){
    const sightings=new Map()
    let report=null
    for(const guard of this.enemies){
      if(!guard.patrol||guard.hp<=0||guard.routing)continue
      const target=this.spotTarget(guard,alive)
      if(!target)continue
      sightings.set(guard,target)
      if(!report)report={x:target.x,y:target.y,until:this.time+SEARCH_SECONDS}
    }
    if(this.siege)this.updateSiegeDefense(alive,sightings)
    this.inContact=!!report
    if(report)this.alarm=report
    else if(this.alarm?.until<=this.time)this.alarm=null
    return sightings
  }
  supportPoint(guard,slot,targetGate=null){
    const s=this.siege
    if(s){
      if(guard.onWall){
        const wall=this.wallRoute
        const anchor=targetGate?.threatPoint||targetGate||this.alarm
        return wall.at(wall.project(anchor))
      }
      // 城内已有我方部队时，城内巡逻队优先在城内迎击最近入城之敌（绝不登墙）。
      const inside=this.siegeInsidePlayers||[]
      if(inside.length){
        const near=nearestEnemy(guard,inside)
        if(near)return {x:near.x,y:near.y}
      }
      const gate=targetGate||this.nearestSiegeGate(this.alarm||guard)
      if(gate){
        // 城门未破时直奔该门内侧墙根登墙增援；城门已破后不再登墙，散开扼守城门内街。
        if(!gate.breached)return {x:gate.innerX,y:gate.innerY}
        const step=(slot%5)*70
        return {x:gate.innerX+Math.sign(s.cx-gate.innerX)*step,y:gate.innerY+Math.sign(s.cy-gate.innerY)*step}
      }
    }
    const {x,y}=this.alarm
    const angle=slot*2.4,r=64+24*(slot%3),a=this.arena
    return fieldDestination(this.getNav(),guard.x,guard.y,
      clamp(x+r*Math.cos(angle),a.minX,a.maxX),clamp(y+r*Math.sin(angle),a.minY,a.maxY))
  }
  guardOrders(guard,target,slot){
    const patrol=guard.patrol
    const previous=patrol.mode
    if(guard.routing){
      patrol.mode='patrol'
      patrol.lastSeen=null
      guard.flankGoal=null
      if(previous!==patrol.mode)guard.path=null
      return patrol.points[0]||{x:guard.x,y:guard.y}
    }
    const s=this.siege
    let supportGate=null
    if(target){
      this.rememberContact(guard,target)
      patrol.mode='engaged'
    }else if(s){
      if(guard.onWall){
        const ownSide=guard.homeWall||guard.wallSide
        const ownGate=s.gates.find(g=>g.side===ownSide)
        delete guard.supportWall
        if(guard.reliefTargetWall){
          const targetGate=s.gates.find(g=>g.side===guard.reliefTargetWall)
          if(targetGate&&!targetGate.penetrated&&!this.siegeInsidePlayers?.length){
            patrol.mode='support'
            supportGate=targetGate
            patrol.lastSeen=null
            guard.flankGoal=null
          }else{
            delete guard.reliefTargetWall
            patrol.mode='patrol'
          }
        }else if(ownGate?.underAttack){
          // 主力城墙守军仅响应本门战事，绝不整支离开本墙跨门支援。
          patrol.mode='support'
          supportGate=ownGate
          patrol.lastSeen=null
          guard.flankGoal=null
        }else{
          const last=patrol.lastSeen
          if(last&&(last.until<=this.time||Math.hypot(guard.x-last.x,guard.y-last.y)<25))patrol.lastSeen=null
          patrol.mode=patrol.lastSeen?'search':'patrol'
          guard.flankGoal=null
        }
      }else if(guard.sortie){
        const last=patrol.lastSeen
        if(last&&(last.until<=this.time||Math.hypot(guard.x-last.x,guard.y-last.y)<25))patrol.lastSeen=null
        patrol.mode=patrol.lastSeen?'search':'sortie'
        guard.flankGoal=null
      }else{
        // 城内所有巡逻部队（不论原属哪个城门）一律向开战城门集结：城门未破则登墙增援，城门已破则留守城内街区不登墙。
        const attacked=s.gates.filter(g=>g.underAttack)
        if(attacked.length||this.siegeInsidePlayers?.length){
          patrol.mode='support'
          supportGate=attacked.length?this.nearestSiegeGate(guard,attacked):null
          if(supportGate&&!supportGate.breached&&!this.siegeInsidePlayers?.length)guard.reinforceGate=supportGate.side
          else delete guard.reinforceGate
          patrol.lastSeen=null
          guard.flankGoal=null
        }else{
          delete guard.reinforceGate
          const last=patrol.lastSeen
          if(last&&(last.until<=this.time||Math.hypot(guard.x-last.x,guard.y-last.y)<25))patrol.lastSeen=null
          patrol.mode=patrol.lastSeen?'search':'patrol'
          guard.flankGoal=null
        }
      }
    }else if(this.inContact||(this.alarm&&previous==='support')){
      patrol.mode='support'
      patrol.lastSeen=null
      guard.flankGoal=null
    }else{
      const last=patrol.lastSeen
      if(last&&(last.until<=this.time||Math.hypot(guard.x-last.x,guard.y-last.y)<25))patrol.lastSeen=null
      patrol.mode=patrol.lastSeen?'search':'patrol'
      guard.flankGoal=null
    }
    if(previous!==patrol.mode)guard.path=null
    if(target)return target
    if(patrol.mode==='sortie'&&guard.sortie){
      const idx=Math.min(guard.sortie.next,guard.sortie.points.length-1)
      return guard.sortie.points[idx]
    }
    if(patrol.mode==='support')return this.supportPoint(guard,slot,supportGate)
    if(patrol.lastSeen)return patrol.lastSeen
    const point=patrol.points[patrol.next]
    if(Math.hypot(guard.x-point.x,guard.y-point.y)<12){
      patrol.next=(patrol.next+1)%patrol.points.length
      guard.path=null
    }
    return patrol.points[patrol.next]
  }
  moveWallGuard(enemy,target,dt,moveFactor){
    const s=this.siege,mode=enemy.patrol?.mode
    const speed=mode==='patrol'?32:mode==='support'?84:54
    // 分遣出的驰援小队沿城墙马道绕过角楼抵达空缺城门后，正式编入该门城墙防线；其余主力城墙守军严格锁定在各自本墙。
    if(enemy.reliefTargetWall){
      const wall=this.wallRoute,cur=wall.project(enemy)
      const targetGate=s.gates.find(g=>g.side===enemy.reliefTargetWall)
      const goalPt=targetGate||target
      let delta=wall.distance(cur,wall.project(goalPt))
      for(const other of this.enemies){
        if(other===enemy||other.hp<=0||!other.onWall)continue
        const gap=wall.distance(cur,wall.project(other))
        if(gap*delta>0&&Math.abs(gap)<Math.abs(delta)+62)delta=Math.sign(delta)*Math.max(0,Math.abs(gap)-62)
      }
      const prevX=enemy.x,prevY=enemy.y
      if(Math.abs(delta)>1)Object.assign(enemy,wall.at(cur+Math.sign(delta)*Math.min(Math.abs(delta),speed*moveFactor*dt)))
      if(Math.hypot(enemy.x-prevX,enemy.y-prevY)>.05)enemy.facing=Math.atan2(enemy.y-prevY,enemy.x-prevX)
      if(enemy.wallSide===enemy.reliefTargetWall&&targetGate&&Math.hypot(enemy.x-targetGate.x,enemy.y-targetGate.y)<=240){
        const side=enemy.reliefTargetWall,vert=side==='west'||side==='east'
        enemy.homeWall=side;enemy.wallSide=side
        enemy.wallMin=vert?s.top+50:s.left+70;enemy.wallMax=vert?s.bottom-50:s.right-70
        delete enemy.reliefTargetWall
        enemy.patrol.points=cityPatrol(enemy,s)
        enemy.patrol.next=0
        enemy.facing=WALL_OUT_ANGLE[side]??Math.PI
      }
      return
    }
    const side=enemy.homeWall||enemy.wallSide,vert=side==='west'||side==='east'
    const half=s.wallThick/2
    const wallCoord=side==='west'?s.left+half:side==='east'?s.right-half:side==='north'?s.top+half:s.bottom-half
    const minPos=enemy.wallMin??(vert?s.top+50:s.left+70),maxPos=enemy.wallMax??(vert?s.bottom-50:s.right-70)
    const cur=clamp(vert?enemy.y:enemy.x,minPos,maxPos)
    const goal=clamp(vert?target.y:target.x,minPos,maxPos)
    let delta=goal-cur
    for(const other of this.enemies){
      if(other===enemy||other.hp<=0||!other.onWall||(other.homeWall||other.wallSide)!==side)continue
      const gap=(vert?other.y:other.x)-cur
      if(gap*delta>0&&Math.abs(gap)<Math.abs(delta)+68)delta=Math.sign(delta)*Math.max(0,Math.abs(gap)-68)
    }
    const next=clamp(cur+(Math.abs(delta)>1?Math.sign(delta)*Math.min(Math.abs(delta),speed*moveFactor*dt):0),minPos,maxPos)
    enemy.wallSide=side
    if(vert){enemy.x=wallCoord;enemy.y=next}
    else{enemy.x=next;enemy.y=wallCoord}
  }
  getNav(){
    if(!this.nav){
      // 行军保留部队半径，射线只按实体本身计算，河面不挡弹。
      const structures=this.covers[0]?.field?fieldStructuresFor(this.terrain,this.coverSeed):[]
      const solids=this.covers[0]?.field?[...this.covers.filter(p=>p.solid),...structures]
        .map(({x,y,w,h})=>({x,y,w,h,pad:12})):[]
      const bridges=this.terrain==='river'?riverBridgesFor(this.coverSeed):RIVER_BRIDGES
      const obstacles=battleObstacles(this.arena,this.siege,this.terrain,solids,bridges)
      const losWalls=this.siege?siegeWallRects(this.siege):[]
      const buildingObstacles=this.siege?(this.siege.buildings||[]).map(b=>({x:b.x,y:b.y,w:b.w,h:b.h,pad:16})):[]
      this.nav={...buildNavGrid(this.arena,obstacles,solids.length?28:40),solids,losWalls,buildingObstacles}
    }
    return this.nav
  }
  shotBlocked(attacker,target,weapon){
    if(!attacker||!target||target.isGate)return false
    // 迫击炮曲射与手榴弹抛投可越过城墙和低矮建筑；城墙上的守军居高临下拥有对城内外的直接射界。
    const id=weapon?.id||weapon
    if(this.autoRaidExchange||id==='grenade'||id==='mortar'||weapon===GRENADE||attacker.onWall||target.onWall)return false
    if(!this.siege){
      return this.getNav().solids.some(r=>segmentIntersectsRect(attacker.x,attacker.y,target.x,target.y,r,0))
    }
    const {losWalls}=this.getNav()
    for(const w of losWalls){
      if(segmentIntersectsRect(attacker.x,attacker.y,target.x,target.y,w,0))return true
    }
    for(const b of this.siege.buildings||[]){
      if(segmentIntersectsRect(attacker.x,attacker.y,target.x,target.y,b,-2))return true
    }
    return false
  }
  invalidateNav(){this.navVersion++;this.nav=null}
  planUnitPath(unit,tx=unit.target.x,ty=unit.target.y){
    unit.path=findBattlePath(this.getNav(),unit.x,unit.y,tx,ty,this.siege)
    unit.pathGoal={x:tx,y:ty}
    unit.pathNavVersion=this.navVersion
    return unit.path
  }
  splitEnemyUnit(enemy,target){
    const aliveNow=Math.ceil(Math.max(0,enemy.hp))
    const parentKind=formationKindFor(enemy),level=FORMATION_TYPES.findIndex(k=>k.id===parentKind.id)
    if(level<1||enemy.isDetachment||(enemy.splitsDone||0)>=2||this.enemies.length>=16)return null
    // 选择不高于上级、且分出后主力与分遣都满足下限的最高下级编制。
    let childKind=null
    for(let i=level-1;i>=0;i--){
      if(aliveNow>=FORMATION_TYPES[i].min*2+4){childKind=FORMATION_TYPES[i];break}
    }
    if(!childKind)return null
    const detTroops=clamp(Math.round(aliveNow*.26),childKind.min,Math.min(childKind.max,aliveNow-childKind.min))
    if(detTroops<childKind.min||aliveNow-detTroops<1)return null
    // 结算母队当前已产生伤亡，保证击杀数与缴获武器严格守恒不重复、不凭空增减。
    const preLosses=enemy.maxHp-aliveNow
    this.kills+=preLosses-(enemy.recordedTroopLosses||0)
    const origWeapons=enemy.troops??enemy.maxHp
    enemy.hp=aliveNow-detTroops
    enemy.maxHp=aliveNow-detTroops
    enemy.troops=Math.max(enemy.maxHp,origWeapons-detTroops)
    enemy.recordedTroopLosses=0
    enemy.splitsDone=(enemy.splitsDone||0)+1
    enemy.splitCool=8.5
    const seq=++this.enemyDetachmentSequence,siege=this.siege,a=this.arena,obstacles=this.getNav().obstacles
    const flankSide=enemy.splitsDone%2===1?-1:1
    let det={
      id:'edet-'+seq,name:`敌分${seq}${childKind.name}`,type:childKind.id,weapon:enemy.weapon||'rifle',
      troops:detTroops,hp:detTroops,maxHp:detTroops,recordedTroopLosses:0,cool:.65,
      isDetachment:true,onWall:false,flankSide,flankDone:false
    }
    if(siege&&enemy.onWall){
      // 城墙守军分兵只在本面城墙就近展开，绝不跨墙调往其他城门；若本墙无空位则部署到城内对应城门内街。
      const side=enemy.homeWall||enemy.wallSide,vert=side==='west'||side==='east'
      const openStation=SIEGE_WALL_STATIONS.find(st=>st.wall===side&&!siege.gates.find(g=>g.side===st.wall)?.breached&&!this.enemies.some(e=>e.hp>0&&e.onWall&&Math.hypot(e.x-st.x,e.y-st.y)<110))
      const inherited=enemy.climbedFromStreet?{climbedFromStreet:true,climbedGateSide:enemy.climbedGateSide||side,homeStreetPos:enemy.homeStreetPos,homeGateSide:enemy.homeGateSide}:{}
      if(openStation){
        det={...det,x:openStation.x,y:openStation.y,onWall:true,wallSide:side,homeWall:side,wallMin:openStation.minPos,wallMax:openStation.maxPos,...inherited}
      }else if(!siege.gates.find(g=>g.side===side)?.breached){
        const pos=clamp((vert?enemy.y:enemy.x)+flankSide*76,enemy.wallMin??(vert?siege.top+50:siege.left+70),enemy.wallMax??(vert?siege.bottom-50:siege.right-70))
        det={...det,x:vert?enemy.x:pos,y:vert?pos:enemy.y,onWall:true,wallSide:side,homeWall:side,wallMin:enemy.wallMin,wallMax:enemy.wallMax,...inherited}
      }else{
        const g=siege.gates.find(gate=>gate.side===side)
        det={...det,x:g?g.innerX:siege.innerLeft+90,y:g?g.innerY:clamp(siege.cy+flankSide*90,siege.innerTop+40,siege.innerBottom-40),...(enemy.homeStreetPos?{homeStreetPos:enemy.homeStreetPos,homeGateSide:enemy.homeGateSide}:{})}
      }
    }else{
      if(enemy.homeStreetPos)det.homeStreetPos=enemy.homeStreetPos
      if(enemy.homeGateSide)det.homeGateSide=enemy.homeGateSide
      if(enemy.assaultGateSide)det.assaultGateSide=enemy.assaultGateSide
      const enemyInsideDef=!!(siege&&siege.defender!=='player')
      const dx=target?target.x-enemy.x:-1,dy=target?target.y-enemy.y:0,d=Math.hypot(dx,dy)||1
      const px=-dy/d*flankSide,py=dx/d*flankSide
      const minX=enemyInsideDef?siege.innerLeft+24:a.minX+20,maxX=enemyInsideDef?siege.innerRight-24:a.maxX-20
      const minY=enemyInsideDef?siege.innerTop+24:a.minY+20,maxY=enemyInsideDef?siege.innerBottom-24:a.maxY-20
      det.x=clamp(enemy.x+px*80,minX,maxX)
      det.y=clamp(enemy.y+py*80,minY,maxY)
      if(target&&!(siege?.defender==='player'&&!siege.breached&&!isInsideCity(enemy,siege))){
        det.flankGoal={x:clamp(target.x+px*270,minX,maxX),y:clamp(target.y+py*270,minY,maxY)}
      }
      if(!enemyInsideDef&&obstacles.length){
        this.placeDetachment(enemy,det)
        if(siege?.defender==='player'&&!siege.breached&&!isInsideCity(enemy,siege)&&isInsideCity(det,siege)){
          det.x=enemy.x;det.y=enemy.y
        }
      }else if(obstacles.length)pushOutOfRects(det,obstacles,16)
      if(det.flankGoal&&!enemyInsideDef)det.flankGoal=fieldDestination(this.getNav(),det.x,det.y,det.flankGoal.x,det.flankGoal.y)
    }
    if(enemy.patrol)this.startPatrol(det,seq,enemy)
    this.enemies.push(det)
    return det
  }
  maybeSplitEnemies(dt,alive,orders){
    if(!this.arena.expanded||!alive.length||this.enemies.length>=16||this.autoRaidExchange)return
    const maxSplits=this.raidId?1:2
    for(const enemy of [...this.enemies]){
      if(enemy.hp<=0||enemy.isDetachment||(enemy.splitsDone||0)>=maxSplits)continue
      if(enemy.patrol&&enemy.patrol.mode!=='engaged')continue
      const target=enemy.patrol?orders.get(enemy):nearestEnemy(enemy,alive)
      if(!target)continue
      const dist=Math.hypot(target.x-enemy.x,target.y-enemy.y)
      const engaged=dist<700||enemy.hp<enemy.maxHp||(this.siege&&this.siege.defender!=='player')
      if(!engaged)continue
      if(enemy.splitCool===undefined)enemy.splitCool=2.4+((this.enemies.indexOf(enemy)%3)*.9)
      enemy.splitCool-=dt
      if(enemy.splitCool<=0){
        if(!this.splitEnemyUnit(enemy,target))enemy.splitCool=6
      }
    }
  }
  // 遭遇战在野外按行军方向展开纵队；敌军以行军状态入场并启用视野扇区，发现我军后再展开战斗。
  encounterRoute(enemy,direction,y){
    const nav=this.getNav(),a=this.arena
    const clampPt=(x,py)=>fieldDestination(nav,enemy.x,enemy.y,clamp(x,a.minX+30,a.maxX-30),clamp(py,a.minY+30,a.maxY-30))
    if(direction==='head')return [clampPt(920,y),clampPt(580,y),clampPt(2350,y)]
    if(direction==='flank')return [clampPt(2850,y),clampPt(3100,y),clampPt(1500,y)]
    if(direction==='pursuit')return [clampPt(3020,y),clampPt(2720,y)]
    return [clampPt(2250,y),clampPt(2820,y)]
  }
  deployEncounter(direction){
    this.garrison=true
    this.encounterDirection=direction
    const side=direction==='flank',behind=direction==='pursued',pursuit=direction==='pursuit'
    const isRiver=this.terrain==='river'
    const midBridge=isRiver?riverBridgesFor(this.coverSeed)[1]:null
    const baseY=midBridge?Math.round((midBridge[0]+midBridge[1])/2):850
    const nav=this.getNav(),obstacles=nav.obstacles
    const place=(actor,i,enemy)=>{
      const offset=((i+1)>>1)*(i%2?1:-1)*115
      if(side){
        // 侧翼截击：敌军沿道路由西向东行军，我军从北侧岔路切入敌军侧翼（初始处于敌军视野外）。
        const centerX=isRiver?1160:1600
        actor.x=enemy?centerX+offset:centerX+offset
        actor.y=enemy?baseY+(i%2?42:-42):Math.max(190,baseY-540)
      }else if(pursuit){
        // 尾随追击：敌军在前继续向东行军（背对我军），我军在后方追上，可触发背后偷袭 +35%。
        actor.x=enemy?2080+Math.min(180,i*75):1120-Math.min(180,i*75)
        actor.y=baseY+offset
      }else if(behind){
        // 后队遇袭：我军在前向东行军，敌军从后方逼近。
        actor.x=enemy?1160-Math.min(160,i*75):2120+Math.min(160,i*75)
        actor.y=baseY+offset
      }else{
        // 正面遭遇：双方沿道路迎面相向而行。
        actor.x=enemy?2240+Math.min(160,i*70):1120-Math.min(160,i*70)
        actor.y=baseY+offset
      }
      actor.x=clamp(actor.x,160,3240);actor.y=clamp(actor.y,140,1560)
      pushOutOfRects(actor,obstacles,16)
      actor.marchFacing=enemy?(direction==='head'?Math.PI:0):(side?Math.PI/2:0)
      actor.facing=actor.marchFacing
      if(!enemy)actor.target={x:actor.x,y:actor.y}
    }
    this.units.forEach((unit,i)=>place(unit,i,false))
    this.enemies=this.regionEnemyQueue.map((spec,i)=>{
      const enemy={...spec,hp:spec.troops,maxHp:spec.troops,cool:.25,marching:true}
      place(enemy,i,true)
      enemy.patrol={points:this.encounterRoute(enemy,direction,enemy.y),next:0,mode:'patrol',lastSeen:null}
      return enemy
    })
    this.regionEnemyQueue=[];this.pending=0
  }
  openingAmbush(target,attacker){
    if(!this.encounterId||this.contactMade||!Number.isFinite(target.marchFacing))return false
    return Math.abs(angleDiff(Math.atan2(attacker.y-target.y,attacker.x-target.x),target.marchFacing))>1.05
  }
  reinforce(roster){
    const rows=Math.min(roster.length,7),a=this.arena,midY=a.y+a.h/2,spanY=a.expanded?560:360
    const dir=this.encounterDirection,obstacles=this.covers[0]?.field?this.getNav().obstacles:[]
    roster.forEach((unit,index)=>{
      let x,y
      if(this.encounterId&&dir==='flank'){
        const offset=((index+1)>>1)*(index%2?1:-1)*95
        x=clamp((this.terrain==='river'?1160:1600)+offset,220,3180)
        y=170+Math.floor(index/5)*60
      }else if(this.encounterId&&dir==='pursued'){
        x=a.maxX-140-Math.floor(index/7)*60
        y=rows===1?midY:midY-spanY/2+(index%7)*spanY/(rows-1)
      }else{
        x=Math.min(a.expanded?380:275,a.minX+15+Math.floor(index/7)*60)
        y=rows===1?midY:midY-spanY/2+(index%7)*spanY/(rows-1)
      }
      const actor=battleActor(unit,clamp(x,a.minX+20,a.maxX-20),clamp(y,a.minY+20,a.maxY-20))
      if(obstacles.length){pushOutOfRects(actor,obstacles,16);actor.target={x:actor.x,y:actor.y}}
      this.units.push(actor)
      this.maxHp+=unit.troops
    })
    this.armedTroops+=armedCount(roster)
    this.syncHealth()
  }
  reinforceEnemies(specs){
    if(!Array.isArray(specs)||!specs.length)return
    const a=this.arena,dir=this.encounterDirection,obstacles=this.covers[0]?.field?this.getNav().obstacles:[]
    const fromWest=dir==='flank'||dir==='pursued'
    const baseY=this.terrain==='river'?Math.round((riverBridgesFor(this.coverSeed)[1][0]+riverBridgesFor(this.coverSeed)[1][1])/2):850
    specs.forEach((spec,i)=>{
      const offset=((i+1)>>1)*(i%2?1:-1)*105
      const enemy={...spec,hp:spec.troops,maxHp:spec.troops,cool:.25,marching:true}
      enemy.x=clamp(fromWest?240+Math.floor(i/5)*65:a.maxX-240-Math.floor(i/5)*65,160,3240)
      enemy.y=clamp(baseY+offset,160,1540)
      if(obstacles.length)pushOutOfRects(enemy,obstacles,16)
      enemy.marchFacing=fromWest?0:Math.PI
      enemy.facing=enemy.marchFacing
      if(this.garrison){
        enemy.patrol={points:this.encounterRoute(enemy,dir||'head',enemy.y),next:0,mode:this.inContact||this.alarm?'support':'patrol',lastSeen:null}
      }
      this.enemies.push(enemy)
      this.enemyTroops+=spec.troops
    })
  }
  recordLosses(unit){
    const total=unit.groups.reduce((sum,group)=>sum+group.troops,0),survivors=Math.min(total,Math.max(0,Math.ceil(unit.hp)))
    if(survivors===total)return
    const counts=shareCounts(unit.groups.map(group=>group.troops),survivors)
    unit.groups.forEach((group,i)=>{
      this.recordGroupLoss(unit,group,group.troops-counts[i]);group.troops=counts[i]
    })
    unit.groups=unit.groups.filter(group=>group.troops>0)
    if(survivors>0)unit.maxHp=survivors
  }
  recordGroupLoss(unit,group,count){
    if(!count)return
    const losses=this.casualties[unit.rootId]??={...Object.fromEntries(WEAPONS.map(w=>[w.id,0])),unarmed:0,troops:0}
    losses.troops=(losses.troops||0)+count
    const key=group.weapon?.id||'unarmed'
    losses[key]=(losses[key]||0)+count
    if(group.sidearm){
      const sidearmKey=group.sidearm.id
      losses[sidearmKey]=(losses[sidearmKey]||0)+count
    }
    if(group.production)(this.productionLosses??=[]).push({product:group.production,unitId:unit.rootId,count})
  }
  loseRemainingFactoryWorkers(){
    for(const unit of this.units){
      this.recordLosses(unit)
      unit.groups=unit.groups.filter(group=>{
        if(!group.production)return true
        this.recordGroupLoss(unit,group,group.troops)
        unit.hp=Math.max(0,unit.hp-group.troops)
        return false
      })
    }
    this.syncHealth()
  }
  collectLosses(includeSurvivors=false){
    for(const unit of this.units)if(includeSurvivors||unit.hp<=0)this.recordLosses(unit)
    const result=this.casualties;this.casualties={};return result
  }
  splitOptions(unit=this.selectedUnit){
    if(!unit)return []
    const level=FORMATION_TYPES.findIndex(kind=>kind.id===unit.type),available=Math.ceil(unit.hp)-1
    return FORMATION_TYPES.slice(0,Math.max(0,level)).filter(kind=>kind.min<=available)
  }
  placeDetachment(parent,unit){
    const {obstacles,arena}=this.getNav()
    if(!obstacles.length||!segmentBlocked(parent.x,parent.y,unit.x,unit.y,obstacles))return
    // 贴墙分兵时选择同一侧的空位，不能直接在墙对面生成分队。
    for(const radius of [80,48,32])for(let i=0;i<16;i++){
      const x=parent.x+radius*Math.cos(i*Math.PI/8),y=parent.y+radius*Math.sin(i*Math.PI/8)
      if(x<arena.minX||x>arena.maxX||y<arena.minY||y>arena.maxY)continue
      if(!segmentBlocked(parent.x,parent.y,x,y,obstacles)){unit.x=x;unit.y=y;return}
    }
    unit.x=parent.x;unit.y=parent.y
  }
  splitSelected(type,troops){
    const parent=this.selectedUnit,kind=this.splitOptions(parent).find(kind=>kind.id===type)
    if(this.done||!kind||!Number.isInteger(troops)||troops<kind.min||troops>kind.max||troops>=Math.ceil(parent.hp))return {ok:false,message:'分遣人数须符合下级编制区间，并为主力保留至少1人'}
    if(this.units.filter(unit=>unit.hp>0).length>=32)return {ok:false,message:'战场最多同时指挥32支部队，请先召回分遣部队'}
    this.recordLosses(parent)
    parent.hp=Math.ceil(parent.hp);parent.maxHp=parent.hp
    const counts=shareCounts(parent.groups.map(group=>group.troops),troops),groups=[]
    parent.groups.forEach((group,i)=>{if(counts[i])groups.push({...group,troops:counts[i]});group.troops-=counts[i]})
    parent.groups=parent.groups.filter(group=>group.troops>0);parent.hp-=troops;parent.maxHp-=troops
    const a=this.arena,sequence=++this.detachmentSequence
    const x=clamp(parent.x+(parent.x>a.maxX-90?-70:70),a.minX,a.maxX),y=clamp(parent.y+(parent.y>a.maxY-55?-55:55),a.minY,a.maxY)
    const unit={id:'det-'+sequence,rootId:parent.rootId,parentActorId:parent.id,type,name:`分遣${sequence}${kind.name}`,maxHp:troops,hp:troops,x,y,target:{x,y},stance:'standard',focusTarget:null,groups}
    unit.meleeOrder=this.meleeOrder(parent)
    unit.lastThrow=parent.lastThrow
    if(this.siege?.defender==='player'&&parent.onWall&&this.wallRoute){
      const pos=this.wallRoute.at(this.wallRoute.project(parent)+64)
      unit.x=pos.x;unit.y=pos.y;unit.onWall=true;unit.wallSide=pos.wallSide;unit.target={x:pos.x,y:pos.y}
    }else if(this.siege?.defender==='player'){
      const placed=placeCityDefender(unit.x,unit.y,this.siege,this.getNav().obstacles)
      if(placed.ok&&!placed.onWall){unit.x=placed.x;unit.y=placed.y;unit.target={x:placed.x,y:placed.y}}
      else{unit.x=parent.x;unit.y=parent.y;unit.target={x:parent.x,y:parent.y}}
    }else if(!this.siege){this.placeDetachment(parent,unit);unit.target={x:unit.x,y:unit.y}}
    unit.fire=defaultFire()
    this.units.push(unit);this.selectedUnitId=unit.id;this.syncHealth()
    return {ok:true,unit}
  }
  recallUnit(id=this.selectedUnitId){
    const unit=this.units.find(unit=>unit.id===id&&unit.hp>0),parent=this.units.find(parent=>parent.id===unit?.parentActorId)
    if(this.done||!unit||!parent||this.mortarDeployed(unit))return false
    unit.returningTo=parent.id;return true
  }
  joinUnit(unit,parent){
    this.recordLosses(unit);this.recordLosses(parent)
    if(unit.lastThrow!=null)parent.lastThrow=Math.max(parent.lastThrow??0,unit.lastThrow)
    const total=unit.groups.reduce((sum,g)=>sum+g.troops,0)+parent.groups.reduce((sum,g)=>sum+g.troops,0)
    parent.hp=total;parent.maxHp=total
    for(const incoming of unit.groups){
      const group=parent.groups.find(group=>group.weapon?.id===incoming.weapon?.id&&group.sidearm?.id===incoming.sidearm?.id&&group.production===incoming.production)
      if(group)group.troops+=incoming.troops
      else parent.groups.push({...incoming})
    }
    for(const child of this.units)if(child.parentActorId===unit.id){child.parentActorId=parent.id;if(child.returningTo===unit.id)child.returningTo=parent.id}
    this.units=this.units.filter(actor=>actor!==unit)
    if(this.selectedUnitId===unit.id)this.selectedUnitId=parent.id
    this.syncHealth()
  }
  count() { return Math.min(8,3+Math.floor((this.level-1)/3)+Math.floor((this.wave-1)/2)) }
  get selectedUnit() { return this.units.find(unit => unit.id === this.selectedUnitId && unit.hp > 0) || null }
  selectUnit(id) {
    if (this.done || !this.units.some(unit => unit.id === id && unit.hp > 0)) return false
    this.selectedUnitId = id
    return true
  }
  setUnitStance(stanceId,unit=this.selectedUnit){
    if(this.done||!unit||unit.hp<=0)return {ok:false,message:'请先选中一支部队'}
    const spec=BATTLE_STANCES.find(s=>s.id===stanceId)
    if(!spec)return {ok:false,message:'未知战术姿态'}
    if(spec.id==='rush'&&this.mortarDeployed(unit))return {ok:false,message:'迫击炮架设中无法急行穿插，请先收炮'}
    unit.stance=spec.id
    return {ok:true,stance:spec}
  }
  validFocusTarget(unit=this.selectedUnit,pool=null){
    const t=unit?.focusTarget
    if(!t)return null
    const alive=t.isGate?(!t.breached&&t.hp>0&&this.siege?.gates?.includes(t)):(t.hp>0&&this.enemies.includes(t))
    if(!alive){unit.focusTarget=null;return null}
    if(pool&&!pool.includes(t))return null
    return t
  }
  setFocusTarget(target,unit=this.selectedUnit){
    if(this.done||!unit||unit.hp<=0||!target)return {ok:false,message:'目标无效'}
    const valid=target.isGate?(!target.breached&&target.hp>0&&this.siege?.gates?.includes(target)):(target.hp>0&&this.enemies.includes(target))
    if(!valid)return {ok:false,message:'目标已被消灭'}
    unit.focusTarget=target
    return {ok:true,target}
  }
  focusAllOn(target){
    if(this.done||!target)return {ok:false,count:0}
    const valid=target.isGate?(!target.breached&&target.hp>0&&this.siege?.gates?.includes(target)):(target.hp>0&&this.enemies.includes(target))
    if(!valid)return {ok:false,count:0}
    let count=0
    for(const unit of this.units)if(unit.hp>0){unit.focusTarget=target;count++}
    return {ok:count>0,count,target}
  }
  clearFocusTarget(unit=this.selectedUnit){
    if(!unit)return false
    const had=!!unit.focusTarget
    unit.focusTarget=null
    return had
  }
  focusStatus(unit=this.selectedUnit){
    const target=this.validFocusTarget(unit)
    if(!target||!unit||unit.hp<=0)return null
    const dist=Math.hypot(target.x-unit.x,target.y-unit.y)
    const range=this.attackRange(unit)
    const canMortar=this.mortarDeployed(unit)
    const canGrenade=unit.fire.grenades&&this.ammoStock?.grenades>0&&dist<=GRENADE.range+1e-8
    const blocked=!canMortar&&!canGrenade&&!target.isGate&&this.shotBlocked(unit,target,'rifle')
    return {target,name:target.name||(target.isGate?'城门':'敌军'),inRange:dist<=range+1e-8,blocked}
  }
  gatePlatePos(gate){
    const {x,y,side}=gate
    return {
      x:side==='west'?x-145:side==='east'?x+145:x,
      y:side==='north'?y-101:side==='south'?y+101:y-48,
    }
  }
  togglePlayerGate(gate){
    if(this.done||!this.siege||this.siege.defender!=='player'||!gate||gate.breached)return {ok:false,message:'该城门已损毁，无法开关'}
    const opening=!gate.sortieOpen
    gate.sortieOpen=opening
    gate.playerOpen=opening
    gate.sortieChangedAt=this.time
    this.invalidateNav()
    const obstacles=this.getNav().obstacles
    if(!opening){
      for(const ent of [...this.units,...this.enemies]){
        if(ent.hp<=0||ent.onWall)continue
        if(Math.hypot(ent.x-gate.x,ent.y-gate.y)<=gate.half+44){
          pushOutOfRects(ent,obstacles,16)
          ent.path=null
        }
      }
    }else{
      for(const u of this.units)if(u.hp>0&&!u.onWall)u.path=null
    }
    this.siege.playerGateNotice=3.2
    this.siege.playerGateText=opening?`${gate.name}已打开 · 城内部队可出城作战（再次点击可关闭）`:`${gate.name}已关闭 · 阻挡敌军入城`
    return {ok:true,open:opening,gate,message:this.siege.playerGateText}
  }
  bestDescendGate(unit,dest,openOnly=false){
    const gates=openOnly?this.siege.gates.filter(isGateOpen):this.siege.gates
    if(!gates.length)return this.nearestSiegeGate(unit)
    const cur=this.wallRoute.project(unit)
    return gates.reduce((best,g)=>{
      const wallD=Math.abs(this.wallRoute.distance(cur,this.wallRoute.project(g)))
      const groundD=openOnly?Math.hypot(g.outerX-dest.x,g.outerY-dest.y):Math.hypot(g.innerX-dest.x,g.innerY-dest.y)
      const score=wallD*1.35+groundD
      return !best||score<best.score?{g,score}:best
    },null).g
  }
  descendSelected(unit=this.selectedUnit){
    if(this.done||!unit||!unit.onWall||this.siege?.defender!=='player'||this.mortarDeployed(unit))return false
    const gate=this.bestDescendGate(unit,{x:this.siege.cx,y:this.siege.cy},false)
    const dest={x:gate.innerX,y:gate.innerY}
    unit.climbGoal=null
    unit.wallTarget={x:gate.x,y:gate.y,wallSide:gate.side}
    unit.descendGoal={gate,dest}
    unit.target=dest;unit.path=null
    return true
  }
  command(x, y, hitScale=1) {
    this.lastCommandFocus=null
    this.lastGateToggle=null
    this.lastMoveHint=null
    if (this.done || !Number.isFinite(x) || !Number.isFinite(y)) return false
    const r=30*hitScale,lx=34*hitScale,ly1=16*hitScale,ly2=41*hitScale
    const hit = this.units.filter(unit => unit.hp > 0 &&
      (Math.hypot(unit.x - x, unit.y - y) <= r || (Math.abs(unit.x - x) <= lx && y >= unit.y + ly1 && y <= unit.y + ly2)))
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]
    if(hit&&this.selectedUnit?.parentActorId===hit.id)return this.recallUnit()
    if (hit) return this.selectUnit(hit.id)
    // 我方守城战：点击城门名牌（或未选中部队时点击城门本体）即可开关对应城门，放城内部队出城或关门拒敌。
    if(this.siege?.defender==='player'){
      const plateHit=this.siege.gates.find(g=>{
        if(g.breached)return false
        const pt=this.gatePlatePos(g)
        return Math.abs(x-pt.x)<=86*hitScale&&Math.abs(y-pt.y)<=26*hitScale
      })
      if(plateHit){
        this.lastGateToggle=this.togglePlayerGate(plateHit)
        return true
      }
      if(!this.selectedUnit){
        const doorHit=this.siege.gates.find(g=>!g.breached&&Math.hypot(x-g.x,y-g.y)<=Math.max(40,34*hitScale))
        if(doorHit){
          this.lastGateToggle=this.togglePlayerGate(doorHit)
          return true
        }
      }
    }
    // 选中部队时，直接点击敌军或完好城门即可下达「指定集火」，不会误让部队冲进敌阵。
    if(this.selectedUnit){
      const enemyHit=this.enemies.filter(enemy=>enemy.hp>0&&
        (Math.hypot(enemy.x-x,enemy.y-y)<=r||(Math.abs(enemy.x-x)<=lx&&y>=enemy.y+ly1&&y<=enemy.y+ly2)))
        .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]
      if(enemyHit){
        this.setFocusTarget(enemyHit,this.selectedUnit)
        this.lastCommandFocus=enemyHit
        return true
      }
      if(this.siege&&this.siege.defender!=='player'){
        const gateHit=this.siege.gates.find(g=>!g.breached&&g.hp>0&&Math.hypot(g.x-x,g.y-y)<=Math.max(g.half*.75,32*hitScale))
        if(gateHit){
          this.setFocusTarget(gateHit,this.selectedUnit)
          this.lastCommandFocus=gateHit
          return true
        }
      }
    }
    return this.moveSelected(x, y)
  }
  nearestWallPoint(x,y){
    if(!this.siege||!this.wallRoute)return {x,y,wallSide:'east'}
    return this.wallRoute.at(this.wallRoute.project({x,y}))
  }
  moveSelected(x, y) {
    const unit = this.selectedUnit,a=this.arena
    if (this.done || !unit || this.mortarDeployed(unit) || !Number.isFinite(x) || !Number.isFinite(y)) return false
    const parent=this.units.find(parent=>parent.id===unit.parentActorId)
    unit.returningTo=parent&&Math.hypot(parent.x-x,parent.y-y)<=38?parent.id:null
    if(this.siege?.defender==='player'){
      const siege=this.siege,nav=this.getNav()
      const anyGateOpen=siege.breached||siege.gates.some(isGateOpen)
      const wall=snapToCityWall(x,y,siege,26,8)
      if(wall){
        unit.descendGoal=null
        if(unit.onWall){
          unit.wallTarget=wall;unit.climbGoal=null;unit.target={x:wall.x,y:wall.y};unit.path=null
        }else if(!isInsideCity(unit,siege)&&!anyGateOpen){
          const gate=this.nearestSiegeGate(unit)
          unit.climbGoal=null;unit.wallTarget=null
          unit.target={x:gate.outerX,y:gate.outerY}
          this.planUnitPath(unit,gate.outerX,gate.outerY)
          this.lastMoveHint='城门已关闭 · 请先打开城门让城外部队进城再登墙'
        }else{
          const sameSideGate=siege.gates.find(g=>g.side===wall.wallSide)||this.nearestSiegeGate(unit)
          const stairGate=isInsideCity(unit,siege)?sameSideGate:(siege.gates.find(isGateOpen)||sameSideGate)
          unit.climbGoal={wall,gate:stairGate}
          unit.wallTarget=null
          unit.target={x:stairGate.innerX,y:stairGate.innerY}
          this.planUnitPath(unit,stairGate.innerX,stairGate.innerY)
        }
        return true
      }
      const clampedX=clamp(x,a.minX,a.maxX),clampedY=clamp(y,a.minY,a.maxY)
      const wantInside=isInsideCity({x:clampedX,y:clampedY},siege)
      unit.climbGoal=null
      if(unit.onWall){
        const gate=this.bestDescendGate(unit,{x:clampedX,y:clampedY},!wantInside&&anyGateOpen)
        let dest=fieldDestination(nav,gate.innerX,gate.innerY,clampedX,clampedY)
        if(wantInside){
          if(!isInsideCity(dest,siege)||pointBlocked(dest.x,dest.y,nav.obstacles)){
            const pt={x:clamp(clampedX,siege.innerLeft+24,siege.innerRight-24),y:clamp(clampedY,siege.innerTop+24,siege.innerBottom-24)}
            pushOutOfRects(pt,nav.obstacles,16)
            dest=isInsideCity(pt,siege)?pt:{x:gate.innerX,y:gate.innerY}
          }
        }else if(!anyGateOpen){
          this.lastMoveHint='城门尚未开启 · 点击城门名牌或右下角门控按钮开门后即可出城'
        }
        unit.wallTarget={x:gate.x,y:gate.y,wallSide:gate.side}
        unit.descendGoal={gate,dest}
        unit.target={x:dest.x,y:dest.y};unit.path=null
        return true
      }
      const dest=fieldDestination(nav,unit.x,unit.y,clampedX,clampedY)
      const unitIn=isInsideCity(unit,siege)
      if(!anyGateOpen&&unitIn&&!wantInside)this.lastMoveHint='城门尚未开启 · 点击城门名牌或右下角门控按钮开门后即可出城'
      else if(!anyGateOpen&&!unitIn&&wantInside)this.lastMoveHint='城门已关闭 · 请先打开城门让城外部队进城'
      unit.wallTarget=null;unit.descendGoal=null
      unit.target=dest
      this.planUnitPath(unit)
      return true
    }
    unit.target=fieldDestination(this.getNav(),unit.x,unit.y,clamp(x,a.minX,a.maxX),clamp(y,a.minY,a.maxY))
    this.planUnitPath(unit)
    return true
  }
  syncHealth() {
    this.hp = this.units.reduce((sum, unit) => sum + Math.max(0, unit.hp), 0)
    if (!this.selectedUnit) this.selectedUnitId = null
    for(const unit of this.units){
      if(!this.mortarDeployed(unit))unit.fire.mortarAmmo=false
      if(!this.ammoStock?.grenades)unit.fire.grenades=false
    }
  }
  fireBlocked(unit,id){
    if(!unit||unit.hp<=0)return '未选中'
    if(id!=='grenades'&&!unit.groups.some(g=>g.troops>0&&(g.weapon?.ammo===id||g.sidearm?.ammo===id)))return id==='mortarAmmo'?'无炮':'无枪'
    if((this.ammoStock||id==='grenades')&&!(this.ammoStock?.[id]>0))return '已耗尽'
    return ''
  }
  mortarDeployed(unit){
    return !!unit?.fire.mortarAmmo&&!this.fireBlocked(unit,'mortarAmmo')
  }
  toggleFire(id){
    const unit=this.selectedUnit
    if(this.done||!unit||!Object.hasOwn(unit.fire,id)||this.fireBlocked(unit,id))return false
    unit.fire[id]=!unit.fire[id]
    if(id==='mortarAmmo'&&unit.fire.mortarAmmo){
      unit.target={x:unit.x,y:unit.y}
      unit.returningTo=null
      if(unit.stance==='rush')unit.stance='standard'
    }
    return true
  }
  canFireWeapon(weapon){
    return !!weapon&&(!this.ammoStock||this.ammoStock[weapon.ammo]>0)
  }
  canFire(group){
    return this.canFireWeapon(group.weapon)||this.canFireWeapon(group.sidearm)
  }
  meleeOrder(unit){
    return unit?.meleeOrder??this.defenseOrder??(this.raidId||this.encounterId?'hold':'charge')
  }
  allowAutoAdvance(unit){
    return this.meleeOrder(unit)==='charge'||unit.groups.some(group=>group.troops>0&&this.canFire(group))
  }
  setMeleeOrder(id){
    const unit=this.selectedUnit
    if(!unit||unit.hp<=0||this.done||!MELEE_ORDERS.some(order=>order.id===id))return false
    unit.meleeOrder=id
    return true
  }
  activeWeapon(unit,group){
    const melee=this.meleeOrder(unit)==='off'?null:MELEE
    if(group.weapon){
      if(group.weapon.id==='mortar'){
        // 迫击炮架设且有炮弹时优先开炮；未架炮或炮弹耗尽时，配有自卫枪械且开启子弹火力则改用枪械射击。
        if(unit.fire.mortarAmmo&&this.canFireWeapon(group.weapon))return group.weapon
        if(group.sidearm){
          if(this.canFireWeapon(group.sidearm))return unit.fire.bullets?group.sidearm:null
          return melee
        }
        return this.canFireWeapon(group.weapon)?null:melee
      }
      if(this.canFireWeapon(group.weapon))return unit.fire[group.weapon.ammo]?group.weapon:null
      return melee
    }
    return melee
  }
  attackRange(unit){
    const bonus=unit?.onWall?WALL_RANGE_BONUS:0
    return Math.max(0,unit.fire.grenades&&this.ammoStock?.grenades>0?GRENADE.range:0,
      ...unit.groups.map(group=>{
        const w=this.activeWeapon(unit,group)
        return w?this.effectiveRange(w,bonus):0
      }))
  }
  siegeTargets(unit){
    if(!this.siege)return this.enemies
    if(this.siege.defender==='player')return this.enemies
    const siege=this.siege,unitIn=unit?isInsideCity(unit,siege):false
    const intactGates=siege.gates.filter(g=>!g.breached&&g.hp>0)
    if(!unitIn&&!siege.breached){
      // 城门未破前，城外我军集中打击城墙上的守军与城门，不对着实心城墙盲射城内街区。
      const visible=[...intactGates,...this.enemies.filter(e=>e.onWall||!isInsideCity(e,siege))]
      return visible.length?visible:this.enemies
    }
    if(!unitIn&&siege.breached){
      // 即使某一城门已破，城外我军仍可攻击面前尚未攻破的其他城门（如北门/南门/东门）。
      const reachable=this.enemies.filter(e=>e.onWall||!isInsideCity(e,siege)||nearBreachedGate(e,siege,360)||(unit&&nearBreachedGate(unit,siege,280)))
      const combined=[...intactGates,...reachable]
      return combined.length?combined:this.enemies
    }
    return this.enemies
  }
  targetFactor(attacker,target,weapon){
    if(target.isGate)return weapon==='grenade'?3:weapon?.id==='mortar'?6:weapon?.damagePerRound?.65:1
    // 站在城墙垛口上的守军享有厚砖女墙掩护（狙击枪与迫击炮压制更有效；遭多面夹击时防御削弱）。
    if(target.onWall){
      const base=weapon?.id==='mortar'?.9:weapon==='grenade'?.8:weapon?.id==='sniper'?.75:.5
      return target.flanked?Math.min(1.25,base*1.4):base
    }
    const allCovers=this.siege?.buildings?[...this.covers,...this.siege.buildings]:this.covers
    let factor=coverReduction(allCovers,target.x,target.y)
    // 无人自动应敌按驻地正面交火估算：双方均不依赖随机地图掩体或侧翼秒杀，我方守军仅保微弱主场防线减伤(8%)。
    if(this.autoRaidExchange)return this.units.includes(target)?.92:1
    // 狙击枪擅长点杀掩体后目标，无视一半掩体减伤。
    if(weapon?.id==='sniper'&&factor<1)factor=1-(1-factor)*.5
    // 遭多方向夹击时掩体失效并受到 +40% 侧翼额外伤害。
    if(target.flanked)factor=1.4
    // 急行穿插姿态在高速移动包抄时更易暴露，承受额外 18% 伤害。
    if(target.stance==='rush')factor*=battleStance('rush').takenMult
    // 城墙上守军居高临下射击不受城墙遮挡；城内外地面单位隔着完整城墙对射时直射大幅受阻。
    if(this.siege&&!attacker?.onWall&&weapon?.id!=='mortar'){
      const aIn=isInsideCity(attacker,this.siege),tIn=isInsideCity(target,this.siege)
      if(aIn!==tIn){
        const anyOpen=this.siege.breached||this.siege.gates.some(isGateOpen)
        if(!anyOpen)factor*=.2
        else if(!nearBreachedGate(attacker,this.siege,280)&&!nearBreachedGate(target,this.siege,280))factor*=.35
      }
    }
    return factor
  }
  checkSiegeBreach(gate=null){
    if(!this.siege)return
    const gates=gate?[gate]:this.siege.gates
    for(const g of gates){
      if(g.breached||g.hp>0)continue
      g.hp=0;g.breached=true;g.sortieOpen=false
      this.siege.breached=true;this.siege.breachedName=g.name;this.siege.breachNotice=5;this.siege.breachReason=this.siege.defender==='player'?'enemy-breached':'breached'
      for(const e of this.enemies)if(e.hp>0&&!e.onWall&&Math.hypot(e.x-g.x,e.y-g.y)<=420)e.facing=Math.atan2(g.y-e.y,g.x-e.x)
      this.invalidateNav()
      for(const [dx,dy,r] of [[0,0,85],[-18,-26,56],[16,28,60]]){
        if(this.bursts.length<32)this.bursts.push({x:g.x+dx,y:g.y+dy,life:.4,radius:r})
      }
    }
  }
  openGateFromInside(gate){
    if(!this.siege||!gate||gate.breached)return false
    gate.hpBeforeOpening=gate.hp
    gate.hp=0;gate.breached=true;gate.openedInside=true;gate.sortieOpen=false
    this.siege.breached=true;this.siege.breachedName=gate.name;this.siege.breachNotice=5;this.siege.breachReason='opened'
    this.invalidateNav()
    return true
  }
  checkInsideGateOpen(){
    const s=this.siege
    if(!s||s.defender==='player')return
    for(const unit of this.units){
      if(unit.hp<=0||!isInsideCity(unit,s))continue
      for(const g of s.gates){
        if(g.breached)continue
        if(Math.hypot(unit.x-g.innerX,unit.y-g.innerY)<=80)this.openGateFromInside(g)
      }
    }
  }
  throwGrenades(unit){
    const stock=this.ammoStock
    if(!unit.fire.grenades||!(stock?.grenades>0)||unit.hp<=0||!this.combatReady)return
    if(unit.lastThrow!=null&&this.time-unit.lastThrow+1e-8<GRENADE.interval*this.intervalMultiplier)return
    // 每个战场单位只投一轮，按存活人数计算，避免混编时重复计入。
    const capacity=Math.max(1,Math.floor(Math.ceil(unit.hp)/GRENADE.troopsPerThrow))
    let remaining=Math.min(stock.grenades,capacity)
    const nightMult=this.weather.nightBonus
    while(remaining>0){
      const targets=this.siegeTargets(unit)
      const focused=this.validFocusTarget(unit,targets)
      const focusInRange=focused&&Math.hypot(focused.x-unit.x,focused.y-unit.y)<=GRENADE.range+1e-8
      const target=focusInRange?focused:nearestEnemy(unit,targets,GRENADE.range+1e-8)
      if(!target)break
      const focusBonus=focusInRange?1.12:1
      const isAmbush=this.openingAmbush(target,unit)||!this.autoRaidExchange&&!target.isGate&&!!target.patrol&&target.patrol.mode!=='engaged'&&!this.inVisionCone(target,unit)
      const ambushMult=isAmbush?1.35:1
      // 同一落点合并计算和绘制。目标倒下后再找下一支，避免浪费库存。
      const reduction=this.targetFactor(unit,target,'grenade')
      let count=0,damage=0
      do{
        damage+=(GRENADE.minDamage+Math.floor(Math.random()*(GRENADE.maxDamage-GRENADE.minDamage+1)))*this.damageMultiplier*focusBonus*nightMult*ambushMult
        count++
      }while(count<remaining&&damage*reduction<target.hp)
      remaining-=count
      stock.grenades-=count
      this.ammoSpent+=count
      this.grenadesSpent+=count
      unit.lastThrow=this.time
      if(target.isGate){
        this.markGateAttacked(target,unit)
        target.hp=Math.max(0,target.hp-damage*reduction)
        this.checkSiegeBreach(target)
      }else{
        for(const enemy of this.enemies){
          if(enemy.hp>0&&Math.hypot(enemy.x-target.x,enemy.y-target.y)<=GRENADE.splash){
            enemy.hp=Math.max(0,enemy.hp-damage*this.targetFactor(unit,enemy,'grenade'))
            this.rememberContact(enemy,unit)
            enemy.suppression=Math.min(1,(enemy.suppression||0)+(isAmbush?.45:.32))
          }
        }
        if(isAmbush&&this.bursts.length<32)this.bursts.push({kind:'ambush',x:target.x,y:target.y-34,life:1.1})
      }
      if(this.bursts.length<32)this.bursts.push({kind:'grenade',fromX:unit.x,fromY:unit.y,x:target.x,y:target.y,life:.64,radius:GRENADE.splash,count})
    }
  }
  throwEnemyGrenades(enemy,alive,gateTarget=null){
    if(!(this.enemyGrenades>0)||enemy.hp<=0||(!alive.length&&!gateTarget))return false
    const cooldown=GRENADE.interval*1.8
    if(enemy.lastThrow!=null&&this.time-enemy.lastThrow+1e-8<cooldown)return false
    const unitTarget=nearestEnemy(enemy,alive,GRENADE.range+1e-8,u=>!this.shotBlocked(enemy,u,'grenade'))
    const gateInRange=gateTarget&&!gateTarget.breached&&gateTarget.hp>0&&Math.hypot(gateTarget.x-enemy.x,gateTarget.y-enemy.y)<=GRENADE.range+26?gateTarget:null
    const target=unitTarget||gateInRange
    if(!target)return false
    const capacity=Math.max(1,Math.min(5,Math.floor(Math.ceil(enemy.hp)/(GRENADE.troopsPerThrow*3))))
    const count=Math.min(this.enemyGrenades,capacity)
    const nightMult=this.weather.nightBonus
    let damage=0
    for(let i=0;i<count;i++){
      damage+=(GRENADE.minDamage+Math.floor(Math.random()*(GRENADE.maxDamage-GRENADE.minDamage+1)))*nightMult
    }
    this.enemyGrenades-=count
    this.enemyGrenadesSpent=(this.enemyGrenadesSpent||0)+count
    enemy.lastThrow=this.time
    if(target.isGate){
      this.markGateAttacked(target,enemy)
      target.hp=Math.max(0,target.hp-damage*this.targetFactor(enemy,target,'grenade'))
      this.checkSiegeBreach(target)
    }else{
      for(const unit of alive){
        if(unit.hp>0&&Math.hypot(unit.x-target.x,unit.y-target.y)<=GRENADE.splash){
          unit.hp=Math.max(0,unit.hp-damage*this.targetFactor(enemy,unit,'grenade'))
          unit.suppression=Math.min(1,(unit.suppression||0)+.24)
        }
      }
    }
    if(this.bursts.length<32)this.bursts.push({kind:'grenade',hostile:true,fromX:enemy.x,fromY:enemy.y,x:target.x,y:target.y,life:.64,radius:GRENADE.splash,count})
    return true
  }
  meleeTroops(unit){
    return unit.groups.reduce((count,group)=>count+(this.canFire(group)?0:group.troops),0)
  }
  fireGroup(unit,group,weapon,opponents,hostile=false,hp=unit.hp,rangeBonus=0){
    const effectiveRange=this.effectiveRange(weapon,rangeBonus)
    const scanRange=unit.patrol?Math.min(effectiveRange,this.guardSight(rangeBonus)):effectiveRange
    const canHit=opp=>!this.shotBlocked(unit,opp,unit.patrol?'rifle':weapon)
    const aimAt=pool=>{
      if(!hostile){
        const focused=this.validFocusTarget(unit,pool)
        if(focused&&Math.hypot(focused.x-unit.x,focused.y-unit.y)<=scanRange&&canHit(focused))return {target:focused,focused:true}
      }
      const next=nearestEnemy(unit,pool,scanRange,canHit)
      return next?{target:next,focused:false}:null
    }
    let aim=aimAt(opponents)
    if(!aim)return false
    let target=aim.target,isFocused=aim.focused

    const stance=!hostile?battleStance(unit.stance):BATTLE_STANCES[0]
    const ammo=!hostile&&weapon!==MELEE?this.ammoStock:null
    const damageMultiplier=hostile?1:this.damageMultiplier
    const nightMult=weapon===MELEE?this.weather.nightBonus:1
    const distance=Math.hypot(target.x-unit.x,target.y-unit.y)
    const {base,damage:rawDamage}=formationVolleyDamage(unit,group.troops,weapon,hp,distance)
    const drawShot=dest=>this.shots.push({x:unit.x,y:unit.y,tx:dest.x,ty:dest.y,life:weapon.splash ? .25 : .12,hostile,kind:weapon.id,suppress:!hostile&&stance.id==='suppress'})
    const spend=rounds=>{
      if(!ammo||rounds<=0)return
      ammo[weapon.ammo]-=rounds
      this.ammoSpent+=rounds
    }
    const isAmbush=this.openingAmbush(target,unit)||!hostile&&!this.autoRaidExchange&&!target.isGate&&!!target.patrol&&target.patrol.mode!=='engaged'&&!this.inVisionCone(target,unit)
    const ambushMult=isAmbush?1.35:1
    const applySuppression=victim=>{
      if(!victim||victim.isGate)return
      if(!hostile)this.rememberContact(victim,unit)
      const baseAdd=weapon.id==='mortar'?.35:weapon.id==='machinegun'?.14:0
      const add=Math.max(baseAdd,stance.suppressBonus||0,isAmbush?.45:0)
      if(add)victim.suppression=Math.min(1,(victim.suppression||0)+add)
    }

    let firingShare=1
    if(ammo){
      // 每轮弹药消耗与本编制单次攻击基准伤害匹配，火力压制姿态略增耗弹换取高密度压制。
      const needed=Math.max(1,Math.ceil(base*stance.ammoMult))
      const used=Math.min(needed,ammo[weapon.ammo])
      if(used<=0)return false
      spend(used)
      firingShare=used/needed
    }
    const focusBonus=isFocused?1.12:1
    const volleyDamage=rawDamage*firingShare*damageMultiplier*stance.damageMult*focusBonus*nightMult*ambushMult
    if(isAmbush&&this.bursts.length<32)this.bursts.push({kind:'ambush',x:target.x,y:target.y-34,life:1.1})
    if(weapon.splash){
      if(target.isGate){
        this.markGateAttacked(target,unit)
        target.hp=Math.max(0,target.hp-volleyDamage*this.targetFactor(unit,target,weapon))
        this.checkSiegeBreach(target)
      }
      for(const opponent of opponents){
        if(opponent.isGate)continue
        if(opponent.hp>0&&Math.hypot(opponent.x-target.x,opponent.y-target.y)<=weapon.splash){
          opponent.hp=Math.max(0,opponent.hp-volleyDamage*this.targetFactor(unit,opponent,weapon))
          applySuppression(opponent)
        }
      }
      if(this.bursts.length<32)this.bursts.push({x:target.x,y:target.y,life:.4,radius:weapon.splash})
    }else{
      let remaining=volleyDamage
      while(remaining>1e-6&&target){
        const factor=this.targetFactor(unit,target,weapon)
        const dealt=remaining*factor
        if(dealt>=target.hp){
          remaining-=target.hp/Math.max(1e-6,factor)
          target.hp=0
          if(target.isGate){this.markGateAttacked(target,unit);this.checkSiegeBreach(target)}
          drawShot(target)
          if(remaining>1e-6){
            const pool=hostile?opponents:this.siegeTargets(unit)
            aim=aimAt(pool)
            target=aim?.target||null
          }
        }else{
          target.hp=Math.max(0,target.hp-dealt)
          applySuppression(target)
          if(target.isGate){this.markGateAttacked(target,unit);this.checkSiegeBreach(target)}
          drawShot(target)
          remaining=0
        }
      }
      return true
    }
    drawShot(target)
    return true
  }
  update(dt) {
    if (this.done || !Number.isFinite(dt) || dt <= 0) return
    this.time += dt
    this.artillery = Math.max(0, this.artillery - dt)
    if(this.siege?.breachNotice>0)this.siege.breachNotice=Math.max(0,this.siege.breachNotice-dt)
    if(this.siege?.sortieNotice>0)this.siege.sortieNotice=Math.max(0,this.siege.sortieNotice-dt)
    if(this.siege?.reliefNotice>0)this.siege.reliefNotice=Math.max(0,this.siege.reliefNotice-dt)
    if(this.siege?.playerGateNotice>0)this.siege.playerGateNotice=Math.max(0,this.siege.playerGateNotice-dt)
    const siege=this.siege,nav=this.getNav(),obstacles=nav.obstacles,a=this.arena
    const aliveFriendlies=this.units.filter(unit=>unit.hp>0)
    const aliveEnemies=this.enemies.filter(enemy=>enemy.hp>0)
    // 夹击角度与射线遮挡每隔 0.15 秒更新一次，避免 60fps 下重复做数千次射线检测拖慢手机帧率。
    this.flankElapsed=(this.flankElapsed??.15)+dt
    const checkFlank=this.flankElapsed>=.15
    if(checkFlank)this.flankElapsed=0
    for(const unit of aliveFriendlies){
      unit.suppression=Math.max(0,(unit.suppression||0)-.22*dt)
      if(checkFlank)unit.flanked=isFlankedBy(unit,this.garrison?aliveEnemies.filter(e=>!e.patrol||e.patrol.mode==='engaged'&&!this.shotBlocked(e,unit,'rifle')):aliveEnemies)
    }
    for(const enemy of aliveEnemies){
      enemy.suppression=Math.max(0,(enemy.suppression||0)-.22*dt)
      if(checkFlank)enemy.flanked=isFlankedBy(enemy,aliveFriendlies)
    }
    const weatherSpeed=this.weather.speedMult
    const playerCity=siege?.defender==='player'
    for (const unit of this.units) {
      if (unit.hp <= 0||this.mortarDeployed(unit)) continue
      const parent=this.units.find(parent=>parent.id===unit.returningTo)
      if(parent){
        if(playerCity&&unit.onWall){
          if(parent.onWall){unit.wallTarget={x:parent.x,y:parent.y,wallSide:parent.wallSide};unit.descendGoal=null}
          else if(!unit.descendGoal){
            const gate=this.bestDescendGate(unit,parent,!isInsideCity(parent,siege)&&siege.gates.some(isGateOpen))
            unit.wallTarget={x:gate.x,y:gate.y,wallSide:gate.side}
            unit.descendGoal={gate,dest:{x:parent.x,y:parent.y}}
          }else unit.descendGoal.dest={x:parent.x,y:parent.y}
        }else if(playerCity&&!unit.onWall&&parent.onWall){
          const gate=siege.gates.find(g=>g.side===parent.wallSide)||this.nearestSiegeGate(unit)
          unit.climbGoal={wall:{x:parent.x,y:parent.y,wallSide:parent.wallSide},gate}
          unit.target={x:gate.innerX,y:gate.innerY}
        }else unit.target={x:parent.x,y:parent.y}
      }
      if(playerCity&&unit.onWall&&this.wallRoute){
        const wt=unit.wallTarget
        if(wt){
          const stance=battleStance(unit.stance)
          const step=150*this.speedMultiplier*stance.speedMult*weatherSpeed*(1-(unit.suppression||0)*.25)*dt
          const cur=this.wallRoute.project(unit),goal=this.wallRoute.project(wt),delta=this.wallRoute.distance(cur,goal)
          const moved=this.wallRoute.at(cur+Math.sign(delta)*Math.min(Math.abs(delta),step))
          unit.x=moved.x;unit.y=moved.y;unit.wallSide=moved.wallSide
          if(Math.abs(delta)<=step+2){
            unit.wallTarget=null
            if(unit.descendGoal){
              const {gate,dest}=unit.descendGoal
              unit.onWall=false;delete unit.wallSide;unit.descendGoal=null
              unit.x=gate.innerX;unit.y=gate.innerY
              if(obstacles.length)pushOutOfRects(unit,obstacles,16)
              unit.target=dest;this.planUnitPath(unit,dest.x,dest.y)
            }else unit.target={x:unit.x,y:unit.y}
          }
        }
        continue
      }
      let tx=unit.target.x,ty=unit.target.y
      // 没有远程火力时先进入投掷/破门范围，耗尽后继续接近。移动命令和召回优先。
      const autoApproach=this.meleeOrder(unit)==='charge'&&!parent&&!unit.climbGoal&&Math.hypot(tx-unit.x,ty-unit.y)<=1&&!unit.groups.some(group=>{const weapon=this.activeWeapon(unit,group);return weapon&&weapon!==MELEE})
      if(autoApproach){
        // 未接敌时不因缺弹或关闭射击而自行冲向远处的巡逻队。
        const pool=this.siegeTargets(unit)
        const enemy=this.validFocusTarget(unit,pool)||nearestEnemy(unit,pool,this.garrison?this.guardSight():Infinity)
        const range=this.attackRange(unit)
        if(enemy&&(Math.hypot(enemy.x-unit.x,enemy.y-unit.y)>=range||
          range===MELEE.range&&this.shotBlocked(unit,enemy,MELEE))){tx=enemy.x;ty=enemy.y}
      }
      if(Math.hypot(tx-unit.x,ty-unit.y)>1){
        const stale=!unit.path?.length||unit.pathNavVersion!==this.navVersion||!unit.pathGoal||Math.hypot(unit.pathGoal.x-tx,unit.pathGoal.y-ty)>14
        if(stale)this.planUnitPath(unit,tx,ty)
        const stance=battleStance(unit.stance)
        let budget=160*this.speedMultiplier*stance.speedMult*weatherSpeed*(1-(unit.suppression||0)*.25)*dt
        while(budget>1e-4&&unit.path?.length){
          const wp=unit.path[0],dx=wp.x-unit.x,dy=wp.y-unit.y,d=Math.hypot(dx,dy)
          if(d<=budget){
            unit.x=wp.x;unit.y=wp.y;budget-=d;unit.path.shift()
          }else{
            unit.x+=dx/d*budget;unit.y+=dy/d*budget;budget=0
          }
        }
        if(obstacles.length)pushOutOfRects(unit,obstacles,16)
        unit.x=clamp(unit.x,a.minX,a.maxX);unit.y=clamp(unit.y,a.minY,a.maxY)
        if(autoApproach)unit.target={x:unit.x,y:unit.y}
      }else{
        unit.path=null
        if(obstacles.length)pushOutOfRects(unit,obstacles,16)
      }
      if(playerCity&&unit.climbGoal){
        const {gate,wall}=unit.climbGoal
        if(Math.hypot(unit.x-gate.innerX,unit.y-gate.innerY)<=44){
          unit.onWall=true;unit.wallSide=gate.side
          unit.x=gate.x;unit.y=gate.y;unit.path=null
          unit.wallTarget=wall;unit.climbGoal=null
          unit.target={x:wall.x,y:wall.y}
        }
      }
    }
    for(const unit of [...this.units]){
      const parent=this.units.find(parent=>parent.id===unit.parentActorId)
      if(unit.hp>0&&parent&&Math.hypot(unit.x-parent.x,unit.y-parent.y)<=28)this.joinUnit(unit,parent)
    }
    if(siege)this.checkInsideGateOpen()
    this.spawn -= dt
    if (this.pending > 0 && this.spawn <= 0 && this.enemies.length < 40) {
      const spec=this.regionEnemyQueue?this.regionEnemyQueue.shift():enemyUnitSpec(this.level,this.wave,this.enemySequence++)
      let sx=a.expanded?a.x+a.w-460:1340,sy,assaultGateSide=null
      if(playerCity){
        // 攻打我方城池的敌军从对应大地图来向的城外官道展开攻城队列。
        const slot=this.raidSpawnIndex=(this.raidSpawnIndex||0)+1
        const sides=siege.attackSides?.length?siege.attackSides:['east']
        assaultGateSide=sides[(slot-1)%sides.length]
        const offset=[0,-125,125,-250,250][Math.floor((slot-1)/sides.length)%5]
        if(assaultGateSide==='west'){sx=360;sy=clamp(siege.cy+offset,a.minY+160,a.maxY-160)}
        else if(assaultGateSide==='north'){sx=clamp(siege.cx+offset,siege.left+120,siege.right-120);sy=150}
        else if(assaultGateSide==='south'){sx=clamp(siege.cx+offset,siege.left+120,siege.right-120);sy=1550}
        else{sx=3040;sy=clamp(siege.cy+offset,a.minY+160,a.maxY-160)}
      }else if(this.raidId&&a.expanded){
        // 敌袭部队沿进攻正面以中轴对称紧凑编队协同推进，避免零散分批送死。
        const slot=this.raidSpawnIndex=(this.raidSpawnIndex||0)+1
        const offset=[0,-135,135,-270,270][(slot-1)%5]
        sy=clamp(a.y+a.h/2+offset,a.minY+160,a.maxY-160)
      }else{
        sy=a.expanded?a.y+300+Math.random()*(a.h-600):195+Math.random()*380
      }
      const enemy={...spec,x:sx,y:sy,hp:spec.troops,maxHp:spec.troops,cool:this.raidId?.25:.7 + Math.random(),...(assaultGateSide?{assaultGateSide}:{})}
      if(playerCity&&obstacles.length)pushOutOfRects(enemy,obstacles,16)
      if(this.garrison)this.startPatrol(enemy,this.enemySequence++)
      this.enemies.push(enemy)
      this.pending--; this.spawn = this.spawnInterval ?? Math.max(.45, 1.3 - this.wave * .045)
    }
    const contacts=this.garrison?this.guardContacts(this.units.filter(u=>u.hp>0)):null
    const openingExchange=this.autoRaidExchange?new Map(this.enemies.filter(enemy=>enemy.hp>0&&!enemy.hasFired).map(enemy=>[enemy,enemy.hp])):null
    for(const unit of this.units){
      if(unit.hp<=0)continue
      this.validFocusTarget(unit)
      this.throwGrenades(unit)
      const targets=this.siegeTargets(unit),fireRate=1-(unit.suppression||0)*.3,stance=battleStance(unit.stance)
      const rangeBonus=unit.onWall?WALL_RANGE_BONUS:0
      for(const group of unit.groups){
        if(this.combatReady===false)continue
        group.cool-=dt*fireRate
        if(group.cool>0)continue
        const weapon=this.activeWeapon(unit,group)
        if(!weapon)continue
        if(this.fireGroup(unit,group,weapon,targets,false,unit.hp,rangeBonus)){
          group.cool=weapon.interval*this.intervalMultiplier*stance.fireIntervalMult
        }
      }
    }
    const alive=this.units.filter(unit=>unit.hp>0)
    const orders=new Map()
    let slot=0
    for(const guard of this.enemies){
      if(!guard.patrol||guard.hp<=0)continue
      orders.set(guard,this.guardOrders(guard,contacts.get(guard),guard.onWall?0:slot++))
    }
    this.maybeSplitEnemies(dt,alive,orders)
    this.enemies.forEach((enemy,enemyIdx)=>{
      const returnFire=enemy.hp<=0&&openingExchange?.get(enemy)
      if(enemy.hp<=0&&!returnFire)return
      const weapon=weaponById(enemy.weapon||'rifle')
      const rangeBonus=enemy.onWall?WALL_RANGE_BONUS:0
      let target=enemy.patrol?(orders.get(enemy)||this.guardOrders(enemy,this.spotTarget(enemy,alive),slot++)):nearestEnemy(enemy,alive)
      let assaultGate=null,enemyFirePool=alive
      if(playerCity&&!isInsideCity(enemy,siege)){
        const anyGateOpen=siege.breached||siege.gates.some(isGateOpen)
        const closedGates=siege.gates.filter(g=>!isGateOpen(g)&&g.hp>0)
        if(!anyGateOpen&&closedGates.length){
          assaultGate=siege.gates.find(g=>g.side===enemy.assaultGateSide&&!isGateOpen(g))||this.nearestSiegeGate(enemy,closedGates)
          const shootable=alive.filter(u=>u.onWall||!isInsideCity(u,siege)||weapon.id==='mortar')
          const direct=nearestEnemy(enemy,shootable,this.effectiveRange(weapon,rangeBonus),u=>!this.shotBlocked(enemy,u,weapon))
          if(direct&&Math.hypot(direct.x-enemy.x,direct.y-enemy.y)<=Math.hypot(assaultGate.x-enemy.x,assaultGate.y-enemy.y)+80){
            target=direct
          }else{
            target=assaultGate
          }
          enemyFirePool=[...shootable,assaultGate]
        }else if(anyGateOpen){
          const shootable=alive.filter(u=>!this.shotBlocked(enemy,u,weapon))
          if(shootable.length)enemyFirePool=shootable
        }
      }
      if(!target)return
      const movingOnly=enemy.routing||(enemy.patrol&&enemy.patrol.mode!=='engaged')
      const patrolling=enemy.patrol?.mode==='patrol'&&!enemy.routing
      const dx=target.x-enemy.x,dy=target.y-enemy.y,distance=Math.hypot(dx,dy)
      const moveFactor=(1-(enemy.suppression||0)*.45)*weatherSpeed
      const prevX=enemy.x,prevY=enemy.y,wasOutside=playerCity&&!isInsideCity(enemy,siege)
      if(!returnFire){
        if(enemy.onWall){
          this.moveWallGuard(enemy,target,dt,moveFactor)
          if(!enemy.reliefTargetWall){
            const side=enemy.homeWall||enemy.wallSide,outAng=WALL_OUT_ANGLE[side]??Math.PI
            const curAng=Number.isFinite(enemy.facing)?enemy.facing:outAng
            const desired=enemy.patrol?.mode==='engaged'?Math.atan2(target.y-enemy.y,target.x-enemy.x):outAng+Math.sin(this.time*.85+enemyIdx*1.7)*.22
            enemy.facing=turnAngle(curAng,desired,5*dt)
          }
        }else{
          // 敌军分遣部队主动拉向侧翼包抄我军，母队保持正面推进；携带手榴弹的突击/分遣近战部队会逼近投弹；视线被挡则绕行找射界。
          let goalX=target.isGate?target.outerX:target.x,goalY=target.isGate?target.outerY:target.y
          if(playerCity&&target.onWall&&obstacles.length){
            const snapDest=fieldDestination(nav,enemy.x,enemy.y,target.x,target.y)
            goalX=snapDest.x;goalY=snapDest.y
          }
          const blockedLos=this.shotBlocked(enemy,target,weapon)
          const grenadeReady=this.enemyGrenades>0&&weapon.id!=='sniper'&&weapon.id!=='mortar'&&(enemy.lastThrow==null||this.time-enemy.lastThrow>=GRENADE.interval*1.8)&&(enemy.isDetachment||distance<=240||target.isGate)
          const desiredDist=grenadeReady?GRENADE.range-14:Math.min(330,weapon.range*.7)
          let shouldMove=movingOnly||distance>desiredDist||blockedLos
          if(enemy.flankGoal){
            if(Math.hypot(enemy.x-enemy.flankGoal.x,enemy.y-enemy.flankGoal.y)<45)enemy.flankGoal=null
            else{goalX=enemy.flankGoal.x;goalY=enemy.flankGoal.y;shouldMove=true}
          }
          const allowOutside=!siege||playerCity||siege.breached||!!enemy.sortie||!isInsideCity(enemy,siege)
          if(shouldMove&&(allowOutside||isInsideCity(target,siege))){
            const speed=(enemy.routing?76:patrolling?36:enemy.patrol?.mode==='sortie'?62:enemy.patrol?.mode==='support'?84:enemy.isDetachment?78:55)*moveFactor
            if(obstacles.length){
              enemy.pathAge=(enemy.pathAge||0)+dt
              if(!enemy.path?.length||(!patrolling&&enemy.pathAge>=.45)||enemy.pathNavVersion!==this.navVersion){
                enemy.pathAge=0;enemy.pathNavVersion=this.navVersion
                const gx=siege&&!allowOutside?clamp(goalX,siege.innerLeft+24,siege.innerRight-24):clamp(goalX,a.minX+20,a.maxX-20)
                const gy=siege&&!allowOutside?clamp(goalY,siege.innerTop+24,siege.innerBottom-24):clamp(goalY,a.minY+20,a.maxY-20)
                enemy.path=findBattlePath(nav,enemy.x,enemy.y,gx,gy,null)
              }
              const wp=enemy.path[0]||{x:goalX,y:goalY},wdx=wp.x-enemy.x,wdy=wp.y-enemy.y,wd=Math.hypot(wdx,wdy)||1
              const step=Math.min(wd,speed*dt)
              enemy.x+=wdx/wd*step;enemy.y+=wdy/wd*step
              if(wd<=step)enemy.path.shift()
              pushOutOfRects(enemy,obstacles,16)
            }else{
              const gdx=goalX-enemy.x,gdy=goalY-enemy.y,gd=Math.hypot(gdx,gdy)||1
              enemy.x+=gdx/gd*speed*dt
              enemy.y+=gdy/gd*(enemy.isDetachment?speed:42*moveFactor)*dt
            }
            if(siege&&!allowOutside){
              enemy.x=clamp(enemy.x,siege.innerLeft+20,siege.innerRight-20)
              enemy.y=clamp(enemy.y,siege.innerTop+20,siege.innerBottom-20)
            }else if(siege){
              enemy.x=clamp(enemy.x,a.minX+20,a.maxX-20)
              enemy.y=clamp(enemy.y,a.minY+20,a.maxY-20)
              // 城门关闭时严禁城外攻城敌军穿墙进入城内；仅允许从已打开或已攻破的城门门洞通过。
              if(playerCity&&wasOutside&&isInsideCity(enemy,siege)&&!nearBreachedGate(enemy,siege,140)){
                enemy.x=prevX;enemy.y=prevY;enemy.path=null
              }
            }
          }
          const moved=Math.hypot(enemy.x-prevX,enemy.y-prevY)
          const curAng=Number.isFinite(enemy.facing)?enemy.facing:Math.PI
          if(moved>.05)enemy.facing=turnAngle(curAng,Math.atan2(enemy.y-prevY,enemy.x-prevX),5.2*dt)
          else if(!movingOnly&&distance>1)enemy.facing=turnAngle(curAng,Math.atan2(dy,dx),6*dt)
        }
      }
      if(!movingOnly)this.throwEnemyGrenades(enemy,alive,assaultGate)
      enemy.cool-=dt*(1-(enemy.suppression||0)*.45)
      if(movingOnly||distance>=this.effectiveRange(weapon,rangeBonus)||enemy.cool>0&&!returnFire)return
      // 严格射线遮挡判定：即使城门已攻破，城内外或城内地面单位仍不能穿过残余实体城墙与建筑射击。
      if(siege&&this.shotBlocked(enemy,target,weapon))return
      if(this.fireGroup(enemy,{troops:enemy.maxHp},weapon,enemyFirePool,true,returnFire||enemy.hp,rangeBonus)){
        enemy.hasFired=true
        enemy.cool=Math.max(.38,weapon.interval*2.45)*this.enemyIntervalMultiplier
      }
    })
    if(this.encounterId&&(this.shots.length||this.bursts.length))this.contactMade=true
    this.enemies = this.enemies.filter(enemy => {
      const casualties=enemy.maxHp-Math.ceil(Math.max(0,enemy.hp))
      this.kills+=casualties-(enemy.recordedTroopLosses||0)
      enemy.recordedTroopLosses=casualties
      if (enemy.hp > 0) return true
      this.enemyUnitsDestroyed++
      // 只记实际被击溃的部队，每名敌兵携带一把；跨波累计，胜利结算时才入库。
      const count=enemy.troops??enemy.maxHp
      if(Number.isFinite(count)&&count>0)this.defeatedWeapons[weaponById(enemy.weapon).id]+=Math.floor(count)
      if (this.bursts.length < 32) this.bursts.push({x:enemy.x,y:enemy.y,life:.4})
      return false
    })
    this.shots = this.shots.filter(shot => (shot.life -= dt) > 0)
    this.bursts = this.bursts.filter(burst => (burst.life -= dt) > 0)
    this.syncHealth()
    if (this.hp <= 0) {this.done = !this.waitingColumn||(!this.pending&&!this.enemies.length); return}
    if (!this.pending && !this.enemies.length) {
      this.breather += dt
      if (this.breather > 1.5) {
        if (this.wave >= this.goal) {this.done = true; this.won = true}
        else {
          this.wave++; this.pending = this.count(); this.breather = 0; this.spawn = 1
          this.enemyTroops=enemyWaveTroops(this.level,this.wave,this.enemySequence,this.pending)
          this.syncHealth()
        }
      }
    }
  }
  strike(){return false}
}
