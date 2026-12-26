// 火力基准人数沿用既有平衡值，调整编制区间不改变同兵力同装备的伤害。
export const FORMATION_TYPES = [
  {id:'squad',name:'班',min:10,max:14,referenceTroops:9.5,attackDamage:.38,frontage:12},
  {id:'platoon',name:'排',min:35,max:45,referenceTroops:32.5,attackDamage:1.15,frontage:40},
  {id:'company',name:'连',min:120,max:150,referenceTroops:125,attackDamage:4,frontage:100},
  {id:'battalion',name:'营',min:450,max:600,referenceTroops:700,attackDamage:20,frontage:220},
  {id:'regiment',name:'团',min:1500,max:3000,referenceTroops:2000,attackDamage:54,frontage:420},
  {id:'brigade',name:'旅',min:4000,max:6000,referenceTroops:4500,attackDamage:112,frontage:650},
  {id:'division',name:'师',min:8000,max:14000,referenceTroops:11500,attackDamage:260,frontage:950},
  {id:'army',name:'军',min:15000,max:35000,referenceTroops:55000,attackDamage:800,frontage:1400},
]

// 仅用于开局布兵，使指定兵力能平均拆成符合人数要求的班。
export function startingSquadTroops(troops){
  const squad=FORMATION_TYPES[0]
  return Math.max(troops,Math.ceil(troops/squad.max)*squad.min)
}

// 只用于恢复旧存档。超编部队可保留人数，不能利用旧上限补员。
const previousRanges={squad:[7,12],platoon:[25,40],company:[100,150],battalion:[400,1000],
  regiment:[1000,3000],brigade:[3000,6000],division:[8000,15000],army:[30000,80000]}
export function savedRange(kind){
  const [min,max]=previousRanges[kind.id]
  return {min:Math.min(kind.min,min),max:Math.max(kind.max,max)}
}

export const ENEMY_WEAPON_LABELS={rifle:'',machinegun:'机枪',sniper:'狙击',mortar:'迫击炮',pistol:'手枪'}
const WEAPON_ORDER=['rifle','pistol','machinegun','mortar','sniper']
const FORMATION_RANK_CHARS=new Set(FORMATION_TYPES.map(kind=>kind.name))
const formationById=new Map(FORMATION_TYPES.map(kind=>[kind.id,kind]))
const TIER_MIN=Object.fromEntries(FORMATION_TYPES.map(kind=>[kind.id,kind.min]))

export function formationScaleLabel(troops){
  if(!Number.isFinite(troops)||troops<=0)return ''
  const kind=[...FORMATION_TYPES].reverse().find(k=>troops>=k.min)||FORMATION_TYPES[0]
  return kind.name+'级'
}

// 按武器稀有度（普通：步枪/手枪；精良：轻机枪；稀有：迫击炮；极稀有：狙击枪）与实际编制规模配装：
// 班/排为常规步枪，连级解锁轻机枪，营级解锁迫击炮，团级以上才解锁最稀有的狙击枪，且狙击枪占比始终明显低于迫击炮。
export function enemyWeaponTierMix(force){
  if(force>=TIER_MIN.army)return [['rifle',.66],['pistol',.04],['machinegun',.15],['mortar',.10],['sniper',.05]]
  if(force>=TIER_MIN.division)return [['rifle',.68],['pistol',.04],['machinegun',.15],['mortar',.09],['sniper',.04]]
  if(force>=TIER_MIN.brigade)return [['rifle',.71],['pistol',.05],['machinegun',.14],['mortar',.07],['sniper',.03]]
  if(force>=TIER_MIN.regiment)return [['rifle',.74],['pistol',.06],['machinegun',.13],['mortar',.05],['sniper',.02]]
  if(force>=TIER_MIN.battalion)return [['rifle',.76],['pistol',.08],['machinegun',.12],['mortar',.04]]
  if(force>=TIER_MIN.company)return [['rifle',.82],['pistol',.08],['machinegun',.10]]
  return [['rifle',1]]
}

// 预计算 1—4 支班至师级编制组合的区间 [sumMin, sumMax]（共 461 组）：
// 除 1–9、15–19、29 这 15 个在数学上无法精确拼出的数外，10—14999 之间任意人数均能以最少支数严格落入各编制 [min, max]。
const DECOMPOSE_COMBOS=[]
{
  const build=(size,start,tiers,sumMin,sumMax)=>{
    if(tiers.length===size){DECOMPOSE_COMBOS.push({tiers,sumMin,sumMax});return}
    for(let i=start;i>=0;i--){
      const kind=FORMATION_TYPES[i]
      build(size,i,[...tiers,kind],sumMin+kind.min,sumMax+kind.max)
    }
  }
  for(let size=1;size<=4;size++)build(size,FORMATION_TYPES.length-2,[],0,0)
}

function distributeByWeight(weights,total){
  const sum=weights.reduce((a,b)=>a+b,0)
  const exact=weights.map(w=>sum?w*total/sum:total/weights.length)
  const counts=exact.map(Math.floor)
  const order=exact.map((v,i)=>({i,r:v-counts[i]})).sort((a,b)=>b.r-a.r||a.i-b.i)
  for(let i=0,left=total-counts.reduce((a,b)=>a+b,0);i<left;i++)counts[order[i].i]++
  return counts
}

export function enemyFormationName(weapon,typeId,index=1,sameGroupCount=1){
  const kind=formationById.get(typeId)||FORMATION_TYPES[0]
  const label=ENEMY_WEAPON_LABELS[weapon]??''
  if(!label)return `敌${index}${kind.name}`
  return sameGroupCount>1?`敌${label}${index}${kind.name}`:`敌${label}${kind.name}`
}

// 按与我方完全一致的 FORMATION_TYPES 上下限将任意兵力拆分为合法编制。
export function decomposeTroopsToFormations(total){
  const count=Math.floor(total)
  if(!Number.isFinite(count)||count<=0)return []
  const squad=FORMATION_TYPES[0],army=FORMATION_TYPES[FORMATION_TYPES.length-1]
  if(count>=army.min){
    const groups=Math.ceil(count/army.max)
    return Array.from({length:groups},(_,i)=>({
      type:army.id,
      troops:Math.floor(count/groups)+(i<count%groups?1:0),
    }))
  }
  const hit=DECOMPOSE_COMBOS.find(combo=>count>=combo.sumMin&&count<=combo.sumMax)
  if(hit){
    const extra=count-hit.sumMin
    const spans=hit.tiers.map(kind=>kind.max-kind.min)
    const adds=extra>0?distributeByWeight(spans,extra):hit.tiers.map(()=>0)
    return hit.tiers.map((kind,i)=>({type:kind.id,troops:kind.min+adds[i]}))
  }
  // 1–9、15–19、29 无法全部满足班下限 10，按满编班（10人）+ 1 支欠编班拆分，绝不超出班上限 14 人。
  if(count<squad.min)return [{type:squad.id,troops:count}]
  const full=Math.floor(count/squad.min),rem=count-full*squad.min
  const parts=Array.from({length:full},()=>({type:squad.id,troops:squad.min}))
  if(rem>0)parts.push({type:squad.id,troops:rem})
  return parts
}

export function buildEnemyUnitsByWeapons(entries){
  const totals=new Map()
  for(const [weapon,troops] of entries||[]){
    const n=Math.floor(troops||0)
    if(!weapon||!Number.isFinite(n)||n<=0)continue
    totals.set(weapon,(totals.get(weapon)||0)+n)
  }
  const ordered=[
    ...WEAPON_ORDER.filter(w=>totals.has(w)),
    ...[...totals.keys()].filter(w=>!WEAPON_ORDER.includes(w)),
  ]
  const result=[]
  for(const weapon of ordered){
    const parts=decomposeTroopsToFormations(totals.get(weapon))
    const countsByType=new Map()
    for(const part of parts)countsByType.set(part.type,(countsByType.get(part.type)||0)+1)
    const seenByType=new Map()
    for(const part of parts){
      const idx=(seenByType.get(part.type)||0)+1
      seenByType.set(part.type,idx)
      result.push({
        name:enemyFormationName(weapon,part.type,idx,countsByType.get(part.type)),
        type:part.type,
        weapon,
        troops:part.troops,
      })
    }
  }
  return result
}

export function buildEnemyUnitsByMix(force){
  const total=Math.floor(force)
  if(!Number.isFinite(total)||total<=0)return []
  const mix=enemyWeaponTierMix(total)
  const shares=distributeByWeight(mix.map(([,ratio])=>ratio),total)
  return buildEnemyUnitsByWeapons(mix.map(([weapon],index)=>[weapon,shares[index]]))
}

export function rebalanceEnemyUnits(units){
  if(!Array.isArray(units)||!units.length)return []
  return buildEnemyUnitsByWeapons(units.map(u=>[u?.weapon||'rifle',u?.troops||0]))
}

export function isEnemyFormationListValid(units){
  if(!Array.isArray(units))return false
  const squad=FORMATION_TYPES[0]
  const underByWeapon=new Map(),totalsByWeapon=new Map()
  for(const unit of units){
    const kind=formationById.get(unit?.type)
    if(!kind||!Number.isSafeInteger(unit.troops)||unit.troops<=0||unit.troops>kind.max)return false
    const lastChar=typeof unit.name==='string'&&unit.name.length?Array.from(unit.name).at(-1):''
    if(FORMATION_RANK_CHARS.has(lastChar)&&lastChar!==kind.name)return false
    const weapon=unit.weapon||'rifle'
    totalsByWeapon.set(weapon,(totalsByWeapon.get(weapon)||0)+unit.troops)
    if(unit.troops<kind.min){
      if(kind.id!==squad.id)return false
      underByWeapon.set(weapon,(underByWeapon.get(weapon)||0)+1)
    }
  }
  for(const [weapon,underCount] of underByWeapon){
    const total=totalsByWeapon.get(weapon)||0
    const allowed=total<squad.min||(total>squad.max&&total<squad.min*2)||total===squad.max*2+1
    if(underCount>1||!allowed)return false
  }
  return true
}
