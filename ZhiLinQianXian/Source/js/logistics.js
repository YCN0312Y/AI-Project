// 生食按补给「份」计量：商城采购 → 赠送乡亲，或送入灶房做成饭。
// 熟食是另一套库存：部队只吃灶房做好的饭，不能直接吃生食。
import {DAWN,MINUTES_PER_SECOND,advanceWorldTime} from './world-time.js'
import {ALL_VILLAGES,MAP_CITIES,mapRegion} from './world-map.js'
import {POPULATION_SITES,populationRule,villagePopulation,growDailyPopulation,takeVillageRecruits} from './population.js'
import {villageControlled,garrisonedVillages,villageUnits} from './villages.js'
import {regionRecord,regionOwner} from './regions.js'
export const FOODS = [
  {id:'millet',name:'谷子',price:12,icon:'grain'},
  {id:'rice',name:'大米',price:16,icon:'grain'},
  {id:'corn',name:'苞谷',price:12,icon:'corn'},
  {id:'pork',name:'猪肉',price:30,icon:'meat'},
  {id:'salt',name:'食盐',price:10,icon:'salt'},
  {id:'oil',name:'油',price:24,icon:'oil'},
  {id:'eggs',name:'鸡蛋',price:20,icon:'egg'},
].map(food=>({...food,category:'logistics',amount:10,unit:'份',desc:'送给乡亲 / 灶房食材 · 每份计 1 份补给'}))
export const FISH={id:'fish',name:'鲜鱼',category:'logistics',icon:'fish',unit:'份'}
const RAW_FOODS=[...FOODS,FISH]
// 每「批」按 input 消耗生食，产出 output 份熟食；组合菜不损耗份数。
export const DISHES = [
  {id:'cookedMillet',name:'饼',icon:'grain',input:{millet:1},output:1,recipe:'谷子 1 份',autoCook:true},
  {id:'cookedRice',name:'炒米',icon:'meal',input:{rice:1},output:1,recipe:'大米 1 份',autoCook:true},
  {id:'cookedCorn',name:'玉米',icon:'corn',input:{corn:1},output:1,recipe:'苞谷 1 份',autoCook:true},
  {id:'cookedPork',name:'熟猪肉',icon:'meat',input:{oil:1,salt:1,pork:1},output:3,recipe:'油 1 + 食盐 1 + 猪肉 1',autoCook:false},
  {id:'cookedEgg',name:'荷包蛋',icon:'egg',input:{oil:1,eggs:1,salt:1},output:3,recipe:'油 1 + 鸡蛋 1 + 食盐 1',autoCook:false},
  {id:'cookedFish',name:'熟鱼',icon:'fish',input:{fish:1},output:1,recipe:'鲜鱼 1 份',autoCook:false},
].map(dish=>({...dish,desc:`${dish.recipe} → ${dish.name} ${dish.output} 份`}))
export const RECRUITMENT={hour:8,batch:5,foodPerBatch:5,min:1,max:10000,maxBatches:10000,maxStreak:2,troopLimit:10000000}
export const RATIONS={soldiersPerPortion:10}
const MEALS=[['早餐',7],['午餐',12],['晚餐',18]].map(([name,hour])=>({
  name,time:String(hour).padStart(2,'0')+':00',minute:hour*60
}))
export const mealSchedule=MEALS.map(m=>m.name+' '+m.time).join('   ·   ')
// worldSeconds 是从开局清晨起的游戏分钟数。只结算本次跨过的饭点，读档不补扣。
export function nextMeal(clock){
  const now=(DAWN*60+(clock.worldSeconds||0))%1440
  const meal=MEALS.find(m=>m.minute>now+1e-7)||MEALS[0]
  const minutes=meal.minute-now+(meal.minute<=now+1e-7?1440:0)
  return {name:meal.name,time:meal.time,seconds:Math.round(minutes/MINUTES_PER_SECOND*1e9)/1e9}
}
export const VILLAGE_SUPPLY_IDS=['millet','rice','corn','eggs','pork']
export function grantVillageSupplies(s,count){
  // 乡亲赠送物资暂停；保留旧接口及历史存档字段，既有库存不回收。
  return {}
}
export const villageSupplyText=supplies=>Object.entries(supplies||{}).filter(([id,n])=>VILLAGE_SUPPLY_IDS.includes(id)&&n>0).map(([id,n])=>FOODS.find(food=>food.id===id).name+' +'+n).join('、')||'尚无回赠'
export const HUNGER={severeAt:2,disabledAt:3,recoveryPerMeal:1}
export function hungerStatus(s){
  const debt=Number.isFinite(s.hungerDebt)?Math.max(0,Math.min(HUNGER.disabledAt,s.hungerDebt)):0
  const disabled=debt>=HUNGER.disabledAt-1e-8
  return {debt,disabled,damageMultiplier:disabled ? .5 : 1,intervalMultiplier:disabled?1.5:1,speedMultiplier:disabled ? .7 : 1,label:disabled?'极度饥饿':debt>=HUNGER.severeAt?'严重饥饿':debt>0?'饥饿':'补给正常'}
}
export const freshLogistics=()=>({
  ...Object.fromEntries(RAW_FOODS.map(food=>[food.id,0])),
  ...Object.fromEntries(DISHES.map(dish=>[dish.id,0])),
  mobilizationFood:0,mobilizationGrass:0,mobilizationCoins:0,mobilizationActive:false,autoCooking:true,
  villageMobilization:{},villageMobilizationVersion:1,
  mobilizationScope:'village',allVillagesMobilizing:false,
  villageSupplyCursor:0,villageSuppliesReceived:0,lastVillageSupplies:{},
  lastMealShortage:0,lastMealServed:0,foodConsumed:0,dishesCooked:0,lastDonationFood:null,donationStreak:0,hungerDebt:0,
})
export const foodStock=s=>RAW_FOODS.reduce((sum,food)=>sum+(s[food.id]||0),0)
export const rationStock=s=>DISHES.reduce((sum,dish)=>sum+(s[dish.id]||0),0)
export const totalPersonnel=s=>s.troops
export const mealCost=s=>Math.ceil(totalPersonnel(s)/RATIONS.soldiersPerPortion)+Math.floor((s.marchRations||0)+1e-8)
function settleMarchRations(s){
  if(!s.lastMealShortage&&s.marchRations>0)s.marchRations=Math.max(0,s.marchRations-Math.floor(s.marchRations+1e-8))
}
function takeRations(s,needed){
  let used=0
  for(const dish of DISHES){const take=Math.min(s[dish.id]||0,needed-used);s[dish.id]-=take;used+=take}
  s.foodConsumed=Math.min(10000000,s.foodConsumed+used)
  return used
}
// 严重饥饿先吃现有熟食，按实际份量恢复；补餐不改变三餐时间。
export function feedHungryTroops(s){
  const result={meals:0,consumed:0,shortage:0},demand=mealCost(s)
  const debt=hungerStatus(s).debt,partial=s.lastMealServed>0&&s.lastMealShortage>0
  if(!demand||!rationStock(s)||!(debt>=HUNGER.severeAt||partial&&debt>0))return result
  const served=partial?Math.min(demand,s.lastMealServed):0,used=takeRations(s,demand-served)
  s.lastMealServed=served+used;s.lastMealShortage=demand-s.lastMealServed
  s.hungerDebt=s.lastMealShortage?Math.max(0,debt-used/demand*HUNGER.recoveryPerMeal):0
  settleMarchRations(s)
  if(used){result.meals=1;result.consumed=used}
  return result
}
export const recruitmentFoodCost=s=>(s.mobilizationDiscounts||0)>0?3:RECRUITMENT.foodPerBatch
export const freshMobilization=()=>({mobilizationFood:0,mobilizationGrass:0,mobilizationCoins:0,mobilizationActive:false,lastDonationFood:null,donationStreak:0,recruitedTroops:0,recruitmentCount:0})
function canMobilizeAt(s,id){
  if(mapRegion(id)?.type==='city')return regionOwner(s,id)==='player'&&(s.baseVillageId===id||!!regionRecord(s,id)?.garrisonIds?.length)
  return villageControlled(s,id)&&(s.baseVillageId===id||villageUnits(s,id).length>0)
}
export const mobilizationSites=s=>[...garrisonedVillages(s),...MAP_CITIES.filter(city=>canMobilizeAt(s,city.id))]
export function mobilizationRecord(s,villageId=null,create=false){
  if(villageId===null)return s
  if(!populationRule(villageId))return null
  if(create){s.villageMobilization||={};return s.villageMobilization[villageId]||=freshMobilization()}
  return s.villageMobilization?.[villageId]||freshMobilization()
}
export const recruitmentContexts=s=>s.mobilizationScope==='all'?mobilizationSites(s).map(site=>site.id):[null,...POPULATION_SITES.filter(site=>s.villageMobilization?.[site.id]).map(site=>site.id)]
const supportTotal=m=>(m?.mobilizationFood||0)+(m?.mobilizationGrass||0)+(m?.mobilizationCoins||0)
export const recruitmentSupport=(s,villageId=null)=>supportTotal(mobilizationRecord(s,villageId))+(s.mobilizationScope==='all'&&villageId!==null?supportTotal(s):0)
export const recruitmentTime=String(RECRUITMENT.hour).padStart(2,'0')+':00'
export function donationTaste(s,villageId=null){
  const m=mobilizationRecord(s,villageId),food=FOODS.find(item=>item.id===m?.lastDonationFood),streak=m?.donationStreak||0
  return {name:food?.name||null,streak,remaining:Math.max(0,RECRUITMENT.maxStreak-streak),blocked:!!food&&streak>=RECRUITMENT.maxStreak}
}
export const BATCHES_PER_GRASS=10
export const cookingFuel=batches=>Math.ceil(batches/BATCHES_PER_GRASS)
export function validateCooking(s,id,batches){
  const dish=DISHES.find(dish=>dish.id===id)
  if(!dish)return {ok:false,message:'请选择要做的饭'}
  if(!Number.isInteger(batches)||batches<1||batches>RECRUITMENT.maxBatches)return {ok:false,message:`每次做饭须为 1—${RECRUITMENT.maxBatches} 批`}
  for(const [raw,count] of Object.entries(dish.input)){
    const need=count*batches,name=RAW_FOODS.find(food=>food.id===raw)?.name||raw
    if((s[raw]||0)<need)return {ok:false,message:`${name}不足，需要 ${need} 份，仓库仅有 ${s[raw]||0} 份`}
  }
  if((s[dish.id]||0)+dish.output*batches>10000000)return {ok:false,message:'熟食库存已达上限'}
  const fuel=cookingFuel(batches)
  if((s.materials?.grass||0)<fuel)return {ok:false,message:`干草不足，需要 ${fuel} 份，请派驻军到树林采集`}
  return {ok:true,dish,batches,fuel}
}
export function cookDish(s,id,batches,{serve=true}={}){
  const result=validateCooking(s,id,batches)
  if(!result.ok)return result
  s.materials.grass-=result.fuel
  prepareBatches(s,result.dish,batches)
  result.feeding=serve?feedHungryTroops(s):{meals:0,consumed:0,shortage:0}
  return result
}
function prepareBatches(s,dish,batches){
  for(const [raw,count] of Object.entries(dish.input))s[raw]-=count*batches
  s[dish.id]+=dish.output*batches
  s.dishesCooked=Math.min(10000000,(s.dishesCooked||0)+batches)
}
// 同一餐的几种主食共用一炉火，合计批数后再扣干草。
export function autoCookMeal(s,random=Math.random,{force=false,target=mealCost(s)}={}){
  const cooked={}
  if(s.autoCooking===false&&!force)return cooked
  let needed=target-rationStock(s),total=0
  const capacity=(s.materials?.grass||0)*BATCHES_PER_GRASS
  while(needed>0&&total<capacity){
    const choices=DISHES.filter(dish=>dish.autoCook&&Object.entries(dish.input).every(([id,n])=>(s[id]||0)>=n))
    if(!choices.length)break
    const dish=choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))]
    const batches=Math.min(capacity-total,RECRUITMENT.maxBatches,Math.ceil(needed/dish.output),...Object.entries(dish.input).map(([id,n])=>Math.floor(s[id]/n)))
    if(batches<=0||s[dish.id]+dish.output*batches>10000000)break
    prepareBatches(s,dish,batches)
    total+=batches
    const amount=batches*dish.output;cooked[dish.id]=(cooked[dish.id]||0)+amount;needed-=amount
  }
  if(total)s.materials.grass-=cookingFuel(total)
  return cooked
}
export function serveMealNow(s,random=Math.random){
  const demand=mealCost(s),debt=hungerStatus(s).debt
  if(!demand)return {ok:false,message:'暂无需要供餐的士兵'}
  if(!debt&&!s.lastMealShortage&&s.lastMealServed>=demand)return {ok:false,message:'本餐已经吃饱，无需重复开饭'}
  const served=s.lastMealShortage>0||!debt?Math.min(demand,s.lastMealServed||0):0,needed=demand-served
  const cooked=autoCookMeal(s,random,{force:true,target:needed}),consumed=takeRations(s,needed)
  if(!consumed)return {ok:false,message:!s.materials?.grass?'没有熟食和干草，请到树林采集干草':'没有熟食或可用主食原料，请先补充粮食'}
  s.lastMealServed=served+consumed;s.lastMealShortage=demand-s.lastMealServed
  s.hungerDebt=s.lastMealShortage?Math.max(0,debt-consumed/demand):0
  settleMarchRations(s)
  return {ok:true,consumed,cooked,shortage:s.lastMealShortage}
}
export const GRASS_GIFT={id:'grass',name:'干草',unit:'份'}
export const donationStock=(s,id)=>id==='grass'?s.materials.grass:s[id]
export function validateDonation(s,id,count,villageId=null){
  const m=mobilizationRecord(s,villageId);if(!m)return {ok:false,message:'请选择有效的动员据点'}
  if(mapRegion(villageId)?.type==='city'&&!canMobilizeAt(s,villageId))return {ok:false,message:'请先派部队驻防该城池'}
  if(id==='coins'){
    if(!Number.isInteger(count)||count<RECRUITMENT.min||count>RECRUITMENT.max)return {ok:false,message:'每次赠送须为1—10000枚金币的整数'}
    if(s.coins<count)return {ok:false,message:'金币不足'}
    if((m.mobilizationCoins||0)+count>10000000)return {ok:false,message:'动员金币储备已达到上限'}
    return {ok:true,food:{id:'coins',name:'金币',unit:'枚'},count}
  }
  if(id==='grass'){
    if(!Number.isInteger(count)||count<RECRUITMENT.min||count>RECRUITMENT.max)return {ok:false,message:'每次赠送须为 1—10000 份干草的整数'}
    if(donationStock(s,id)<count)return {ok:false,message:'干草不足，请派驻军到树林采集'}
    if((m.mobilizationGrass||0)+count>10000000)return {ok:false,message:'动员干草储备已达到上限'}
    return {ok:true,food:GRASS_GIFT,count}
  }
  const food=FOODS.find(food=>food.id===id)
  if(!food)return {ok:false,message:'请选择要送给乡亲的食品'}
  if(!Number.isInteger(count)||count<RECRUITMENT.min||count>RECRUITMENT.max)return {ok:false,message:`每次投放须为 1—${RECRUITMENT.max} 份之间的整数`}
  if(m.lastDonationFood===id&&(m.donationStreak||0)>=RECRUITMENT.maxStreak)return {ok:false,message:`乡亲们连着吃了 ${m.donationStreak} 次${food.name}，换一样食品再送吧`}
  if((s[id]||0)<count)return {ok:false,message:`${food.name}不足，仓库仅有 ${s[id]||0} 份，请先去商城采购`}
  if(m.mobilizationFood+count>10000000)return {ok:false,message:'动员储备已达到上限'}
  return {ok:true,food,count}
}
export function donateFood(s,id,count,villageId=null){
  const result=validateDonation(s,id,count,villageId)
  if(!result.ok)return result
  const m=mobilizationRecord(s,villageId,true)
  if(id==='grass'){
    s.materials.grass-=count
    m.mobilizationGrass=(m.mobilizationGrass||0)+count
  }else{
    s[id]-=count
    if(id==='coins')m.mobilizationCoins=(m.mobilizationCoins||0)+count
    else m.mobilizationFood+=count
  }
  m.mobilizationActive=true
  if(id!=='coins'&&id!=='grass'){m.donationStreak=m.lastDonationFood===id?(m.donationStreak||0)+1:1;m.lastDonationFood=id}
  return result
}
export function mobilizationStatus(s,villageId=null){
  if(villageId!==null&&(s.mobilizationScope==='all'||mapRegion(villageId)?.type==='city')&&!canMobilizeAt(s,villageId))return '未驻军'
  if(!(s.mobilizationScope==='all'&&villageId!==null?s.allVillagesMobilizing:mobilizationRecord(s,villageId)?.mobilizationActive))return '动员已暂停'
  if(totalPersonnel(s)+(villageId===null?RECRUITMENT.batch:1)>RECRUITMENT.troopLimit)return '兵力已达上限'
  if(villageId!==null&&villagePopulation(s,villageId)<=0)return '村民不足'
  if(recruitmentSupport(s,villageId)>=recruitmentFoodCost(s))return '乡亲报名中'
  return '缺粮报名中'
}
export function setMobilizationActive(s,active,villageId=null){if(s.mobilizationScope==='all')return setAllVillagesMobilizing(s,active);const m=mobilizationRecord(s,villageId,true);if(!m)return false;m.mobilizationActive=!!active;return true}
export function enableAllVillageMobilization(s){
  if(s.mobilizationScope==='all')return false
  const active=s.mobilizationActive||Object.values(s.villageMobilization||{}).some(m=>m.mobilizationActive)
  s.mobilizationScope='all';s.allVillagesMobilizing=!!active;s.mobilizationActive=false
  for(const {id} of POPULATION_SITES)mobilizationRecord(s,id,true).mobilizationActive=!!active
  return true
}
export function setAllVillagesMobilizing(s,active){
  enableAllVillageMobilization(s);s.allVillagesMobilizing=!!active;s.mobilizationActive=false
  for(const {id} of POPULATION_SITES)mobilizationRecord(s,id,true).mobilizationActive=!!active
  return true
}
export function donateAllVillages(s,id,count){
  if(!mobilizationSites(s).length)return {ok:false,message:'请先派部队驻防至少一处村庄或城池'}
  const quote=validateDonation(s,id,count);if(!quote.ok)return quote
  enableAllVillageMobilization(s)
  const result=donateFood(s,id,count)
  setAllVillagesMobilizing(s,true)
  return result
}
export function normalizeVillageMobilization(s,raw){
  s.mobilizationScope=raw?.mobilizationScope==='all'?'all':'village';s.allVillagesMobilizing=raw?.allVillagesMobilizing===true
  s.villageMobilization={}
  for(const village of POPULATION_SITES){
    const value=raw?.villageMobilization?.[village.id];if(!value||typeof value!=='object'||Array.isArray(value))continue
    const m=freshMobilization()
    for(const key of ['mobilizationFood','mobilizationGrass','mobilizationCoins','recruitedTroops','recruitmentCount'])if(Number.isFinite(value[key]))m[key]=Math.max(0,Math.min(10000000,Math.floor(value[key])))
    m.mobilizationActive=s.mobilizationScope==='all'?s.allVillagesMobilizing:value.mobilizationActive===true
    if(FOODS.some(food=>food.id===value.lastDonationFood)){m.lastDonationFood=value.lastDonationFood;m.donationStreak=Math.max(0,Math.min(2,Math.floor(value.donationStreak)||0))}
    s.villageMobilization[village.id]=m
  }
  if(s.mobilizationScope==='all'){for(const {id} of POPULATION_SITES)mobilizationRecord(s,id,true).mobilizationActive=s.allVillagesMobilizing;s.mobilizationActive=false}
  const legacy=s.mobilizationFood||s.mobilizationGrass||s.mobilizationCoins||s.mobilizationActive||s.lastDonationFood
  s.villageMobilizationVersion=s.mobilizationScope==='all'||raw?.villageMobilizationVersion===1||!legacy?1:0
}
export function migrateVillageMobilization(s){
  if(s.villageMobilizationVersion===1)return false
  const id=ALL_VILLAGES[0].id,m=mobilizationRecord(s,id,true)
  m.mobilizationFood=Math.min(10000000,m.mobilizationFood+s.mobilizationFood)
  m.mobilizationGrass=Math.min(10000000,m.mobilizationGrass+(s.mobilizationGrass||0))
  m.mobilizationCoins=Math.min(10000000,m.mobilizationCoins+s.mobilizationCoins)
  m.mobilizationActive=m.mobilizationActive||s.mobilizationActive
  if(!m.lastDonationFood){m.lastDonationFood=s.lastDonationFood;m.donationStreak=s.donationStreak}
  Object.assign(s,{mobilizationFood:0,mobilizationGrass:0,mobilizationCoins:0,mobilizationActive:false,lastDonationFood:null,donationStreak:0,villageMobilizationVersion:1})
  return true
}
function recruitDaily(s,random){
  let recruited=0
  for(const id of recruitmentContexts(s)){
    const status=mobilizationStatus(s,id)
    if(status!=='乡亲报名中'&&status!=='缺粮报名中')continue
    const m=mobilizationRecord(s,id),room=RECRUITMENT.troopLimit-totalPersonnel(s)
    const supported=status==='乡亲报名中'
    const count=id===null?(room>=RECRUITMENT.batch?RECRUITMENT.batch:0):takeVillageRecruits(s,id,room,random,supported)
    if(!count)continue
    if(supported){
      let remaining=recruitmentFoodCost(s)
      const pools=s.mobilizationScope==='all'&&id!==null?[m,s]:[m]
      for(const pool of pools)for(const key of ['mobilizationFood','mobilizationGrass','mobilizationCoins']){
        const take=Math.min(pool[key]||0,remaining)
        pool[key]-=take;remaining-=take
      }
      if(s.mobilizationDiscounts>0)s.mobilizationDiscounts--
    }
    s.troops+=count
    for(const record of id===null?[s]:[s,m]){
      record.recruitedTroops=Math.min(RECRUITMENT.troopLimit,record.recruitedTroops+count)
      record.recruitmentCount=Math.min(RECRUITMENT.troopLimit,record.recruitmentCount+1)
    }
    recruited+=count
  }
  return recruited
}
// 仅结算全局时钟跨过的时刻。存档恰好在结算点时，下次从之后的事件继续。
export function advanceLogistics(s,seconds,random=Math.random,clock=s){
  const result={recruited:0,meals:0,consumed:0,shortage:0,supplies:{},populationGrown:0}
  if(!Number.isFinite(seconds)||seconds<0)return result
  Object.assign(result,feedHungryTroops(s))
  let remaining=seconds
  while(remaining>1e-8){
    const minute=(DAWN*60+(clock.worldSeconds||0))%1440
    const toMidnight=(1440-minute)/MINUTES_PER_SECOND
    const toRecruit=minute<RECRUITMENT.hour*60?(RECRUITMENT.hour*60-minute)/MINUTES_PER_SECOND:Infinity
    const toMeal=nextMeal(clock).seconds
    const step=Math.min(remaining,toMidnight,toRecruit,toMeal)
    advanceWorldTime(clock,step)
    remaining-=step
    if(step>=toMidnight-1e-8)result.populationGrown+=growDailyPopulation(s,random)
    if(step>=toRecruit-1e-8)result.recruited+=recruitDaily(s,random)
    if(step>=toMeal-1e-8){
      autoCookMeal(s)
      const demand=mealCost(s),used=takeRations(s,demand),needed=demand-used
      // 部队只吃灶房出锅的熟食；生食与已赠乡亲的动员储备都不作军粮。
      s.lastMealShortage=needed;s.lastMealServed=used
      settleMarchRations(s)
      // 吃够本餐即恢复正常；未吃够才按实际缺口累计饥饿。
      s.hungerDebt=!demand||!needed?0:Math.min(HUNGER.disabledAt,hungerStatus(s).debt+needed/demand)
      result.meals++;result.consumed+=used;result.shortage+=needed
      const extra=feedHungryTroops(s)
      result.meals+=extra.meals;result.consumed+=extra.consumed
    }
  }
  return result
}
