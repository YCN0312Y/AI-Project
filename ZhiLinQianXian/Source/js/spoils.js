import {ALL_VILLAGES,mapBase,mapVillage} from './world-map.js'
import {HUNGER,hungerStatus,mealCost} from './logistics.js'
import {populationRule,villagePopulation} from './population.js'
import {villageControlled} from './villages.js'

const STOCK_LIMIT=10000000
export const CAPTURE_FOOD_IDS=['millet','rice','corn','salt','oil','eggs','pork']
export const VILLAGER_GIFT_FOOD_IDS=['millet','rice','corn','eggs']
export const HUNGER_GIFT_COOLDOWN=300

const FOOD_NAMES={millet:'谷子',rice:'大米',corn:'苞谷',salt:'食盐',oil:'油',eggs:'鸡蛋',pork:'猪肉'}

// 攻占敌占据点缴获分档表（严格按开战时该据点敌军总兵力线性插值）：
// [minTroops, maxTroops, millet[2], rice[2], corn[2], salt[2], oil[2], eggs[2], pork[2], coins[2]]
const CAPTURE_TIERS=[
  [10,    99,    2,    9,    2,    8,    2,    8,    1,   4,    0,   2,    0,   2,    0,   0,   60,    200],
  [100,   449,   10,   40,   10,   35,   10,   35,   5,   15,   3,   10,   2,   8,    1,   4,   220,   700],
  [450,   1499,  45,   130,  40,   120,  35,   110,  16,  45,   12,  35,   10,  30,   6,   20,  750,   2000],
  [1500,  7999,  140,  540,  125,  500,  115,  460,  50,  180,  40,  140,  35,  120,  25,  90,  2200,  7500],
  [8000,  23999, 580,  1500, 520,  1400, 500,  1300, 200, 500,  160, 400,  140, 360,  100, 260, 8000,  18000],
  [24000, 35000, 1600, 2350, 1500, 2150, 1400, 2000, 520, 800,  420, 650,  380, 580,  280, 420, 18000, 28000],
  [35001, 70000, 2500, 4300, 2300, 4000, 2200, 3700, 850, 1500, 700, 1200, 620, 1050, 450, 800, 30000, 55000],
]

const DEFENSE_GIFT_RANGES={
  small: {millet:[6,10], rice:[5,8],  corn:[5,8],  eggs:[2,4]},
  medium:{millet:[12,18],rice:[10,15],corn:[10,15],eggs:[4,7]},
  large: {millet:[18,26],rice:[15,22],corn:[15,22],eggs:[6,10]},
}
const HUNGER_GIFT_BASE={
  small: {millet:10,rice:8, corn:8, eggs:3},
  medium:{millet:18,rice:15,corn:15,eggs:6},
  large: {millet:28,rice:24,corn:24,eggs:9},
}

const unitRoll=random=>{
  const v=random()
  return Number.isFinite(v)?Math.max(0,Math.min(1,v)):.5
}
const jitter=(random)=>.9+unitRoll(random)*.2

export function totalFoodLoot(foods){
  if(!foods||typeof foods!=='object')return 0
  return Object.values(foods).reduce((sum,n)=>sum+(Number.isFinite(n)&&n>0?Math.floor(n):0),0)
}

export function formatFoodLoot(foods,compact=false){
  if(!foods||typeof foods!=='object')return ''
  const order=[...CAPTURE_FOOD_IDS]
  const parts=order.filter(id=>foods[id]>0).map(id=>compact?`${FOOD_NAMES[id]}+${foods[id].toLocaleString()}`:`${FOOD_NAMES[id]} +${foods[id].toLocaleString()}`)
  return parts.join(compact?' · ':'、')
}

export function sanitizeFoodMap(raw,allowed=VILLAGER_GIFT_FOOD_IDS){
  if(!raw||typeof raw!=='object')return null
  const out={}
  for(const id of allowed){
    const n=raw[id]
    if(Number.isFinite(n)&&n>0)out[id]=Math.min(STOCK_LIMIT,Math.floor(n))
  }
  return Object.keys(out).length?out:null
}

export function calcRegionCaptureLoot(enemyTroops,random=Math.random){
  const total=Math.floor(enemyTroops||0)
  if(!Number.isFinite(total)||total<=0)return {enemyTroops:0,coins:0,foods:{}}
  const foods={}
  let coins=0
  if(total<10){
    const ratio=total/10
    const row=CAPTURE_TIERS[0]
    CAPTURE_FOOD_IDS.forEach((id,i)=>{
      const minV=row[2+i*2]
      const amount=minV>0?Math.max(id==='millet'?1:0,Math.round(minV*ratio*jitter(random))):0
      if(amount>0)foods[id]=amount
    })
    coins=Math.max(20,Math.round(row[16]*ratio*jitter(random)))
    return {enemyTroops:total,coins,foods}
  }
  const top=CAPTURE_TIERS[CAPTURE_TIERS.length-1]
  if(total>top[1]){
    const ratio=total/top[1]
    CAPTURE_FOOD_IDS.forEach((id,i)=>{
      const maxV=top[3+i*2]
      const amount=Math.min(STOCK_LIMIT,Math.round(maxV*ratio*jitter(random)))
      if(amount>0)foods[id]=amount
    })
    coins=Math.min(STOCK_LIMIT,Math.round(top[17]*ratio*jitter(random)))
    return {enemyTroops:total,coins,foods}
  }
  const row=CAPTURE_TIERS.find(([lo,hi])=>total>=lo&&total<=hi)||top
  const t=row[1]>row[0]?(total-row[0])/(row[1]-row[0]):0
  CAPTURE_FOOD_IDS.forEach((id,i)=>{
    const lo=row[2+i*2],hi=row[3+i*2]
    if(hi<=0)return
    const base=lo+(hi-lo)*t
    const amount=Math.max(lo,Math.min(hi,Math.round(base*jitter(random))))
    if(amount>0)foods[id]=amount
  })
  const coinBase=row[16]+(row[17]-row[16])*t
  coins=Math.max(row[16],Math.min(row[17],Math.round(coinBase*jitter(random))))
  return {enemyTroops:total,coins,foods}
}

export const DEFENSE_LOOT_RATIO=.4

export function awardRegionCaptureLoot(s,enemyTroops,random=Math.random,ratio=1){
  const plan=calcRegionCaptureLoot(enemyTroops,random)
  if(!plan.enemyTroops)return null
  const scale=Number.isFinite(ratio)&&ratio>0?ratio:1
  const wantCoins=Math.max(scale<1?10:0,Math.round(plan.coins*scale))
  const addedCoins=Math.max(0,Math.min(wantCoins,STOCK_LIMIT-(s.coins||0)))
  s.coins=(s.coins||0)+addedCoins
  const foods={}
  for(const id of CAPTURE_FOOD_IDS){
    const raw=plan.foods[id]||0
    if(raw<=0)continue
    const want=Math.max(id==='millet'||id==='rice'||id==='corn'?1:0,Math.round(raw*scale))
    if(want<=0)continue
    const added=Math.max(0,Math.min(want,STOCK_LIMIT-(s[id]||0)))
    if(added>0){s[id]=(s[id]||0)+added;foods[id]=added}
  }
  return {enemyTroops:plan.enemyTroops,coins:addedCoins,foods}
}

// 击溃主动来犯的敌军（驻地防守胜利 / 行军遭遇战胜利）时，按敌军随军行军辎重比例缴获粮食与金币。
export function awardDefenseCaptureLoot(s,defeatedTroops,random=Math.random){
  return awardRegionCaptureLoot(s,defeatedTroops,random,DEFENSE_LOOT_RATIO)
}

function addVillagerFoods(s,amounts){
  const added={}
  for(const id of VILLAGER_GIFT_FOOD_IDS){
    const want=Math.floor(amounts[id]||0)
    if(want<=0)continue
    const gain=Math.max(0,Math.min(want,STOCK_LIMIT-(s[id]||0)))
    if(gain>0){s[id]=(s[id]||0)+gain;added[id]=gain}
  }
  return Object.keys(added).length?added:null
}

// 场景一：村庄被敌军攻打并成功守住时，本村老乡送来谷子、大米、苞谷、鸡蛋。
export function grantVillageDefenseGift(s,villageId,random=Math.random){
  const village=mapVillage(villageId)
  if(!village||!villageControlled(s,village.id))return null
  const rule=populationRule(village.id),pop=villagePopulation(s,village.id)
  if(!rule||pop<=0)return null
  const ranges=DEFENSE_GIFT_RANGES[village.size]||DEFENSE_GIFT_RANGES.small
  const popScale=Math.max(.4,Math.min(1,pop/Math.max(1,rule.cap)))
  const amounts={}
  for(const id of VILLAGER_GIFT_FOOD_IDS){
    const [lo,hi]=ranges[id]
    const raw=lo+unitRoll(random)*(hi-lo)
    amounts[id]=Math.max(1,Math.round(raw*popScale))
  }
  const foods=addVillagerFoods(s,amounts)
  if(!foods)return null
  return {villageId:village.id,villageName:village.name,foods}
}

// 场景二：部队陷入严重/极度饥饿时，我方安全村庄的老乡送来谷子、大米、苞谷、鸡蛋救济。
export function advanceHungerVillagerGift(s,seconds,random=Math.random){
  if(!Number.isFinite(seconds)||seconds<0)return null
  if(s.hungerGiftCooldown>0){
    s.hungerGiftCooldown=Math.max(0,s.hungerGiftCooldown-seconds)
  }
  if(s.hungerGiftCooldown>0)return null
  if(hungerStatus(s).debt<HUNGER.severeAt)return null
  const safe=ALL_VILLAGES.filter(v=>
    villageControlled(s,v.id)&&
    villagePopulation(s,v.id)>0&&
    !(s.raidAlerts||[]).some(a=>!a.encounterId&&(a.siteId===v.id||(v.regionId&&a.siteId===v.regionId)))
  )
  if(!safe.length)return null
  const home=mapBase(s)
  safe.sort((a,b)=>villagePopulation(s,b.id)-villagePopulation(s,a.id)||Math.hypot(a.x-home.x,a.y-home.y)-Math.hypot(b.x-home.x,b.y-home.y))
  const lead=safe[0]
  const base=HUNGER_GIFT_BASE[lead.size]||HUNGER_GIFT_BASE.small
  const villageMult=Math.min(2.5,1+(safe.length-1)*.25)
  const demand=mealCost(s)
  const baseStaples=base.millet+base.rice+base.corn
  const needMult=demand>baseStaples*villageMult?Math.min(2,demand/(baseStaples*villageMult)):1
  const mult=villageMult*needMult
  const amounts={}
  for(const id of VILLAGER_GIFT_FOOD_IDS){
    amounts[id]=Math.max(1,Math.round(base[id]*mult*jitter(random)))
  }
  const foods=addVillagerFoods(s,amounts)
  s.hungerGiftCooldown=HUNGER_GIFT_COOLDOWN
  if(!foods)return null
  return {villageId:lead.id,villageName:lead.name,villageCount:safe.length,foods}
}
