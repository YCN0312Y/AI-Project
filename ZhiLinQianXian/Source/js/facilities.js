import {formationActivity} from './base.js'
import {hungerStatus} from './logistics.js'
import {isArmorySite,armorySiteIds,armoryUnitSite,villageRegionId} from './villages.js'
import {detachGarrison,garrisonSite,isBaseGarrison,lineageRows,recallToStandby} from './state.js'
import {reduceTaskWorkers,removeTaskUnit,validateAllocations} from './workforce.js'
import {MATERIAL_LIMIT} from './gathering.js'
import {LEGACY_BULLET_IDS,restoreBulletCount} from './weapons.js'

export const FACILITY_INTERVAL=60
const LEGACY_ARMORY_INTERVAL=300
const ARMORY_CLOCK_VERSION=2
const SECOND_ARMORY_PREFIX='second:'
const BULLETS_PER_ORE=10
export const PRODUCTS=[
  {id:'rifle',name:'步枪',unit:'把',workers:10,recipe:{ore:10,wood:5}},
  {id:'pistol',name:'手枪',unit:'把',workers:5,recipe:{ore:5,wood:2}},
  {id:'grenades',name:'手榴弹',unit:'枚',workers:3,recipe:{ore:5}},
  {id:'bullets',name:'子弹',unit:'发',workers:2,recipe:{ore:1},recipeQuantity:BULLETS_PER_ORE},
]
const bounded=value=>Number.isFinite(value)?Math.max(0,Math.min(MATERIAL_LIMIT,Math.floor(value))):0
export const freshFacilities=()=>({armoryTasks:{},armoryClockVersion:ARMORY_CLOCK_VERSION,bulletOreCredit:0,productionTotals:Object.fromEntries(PRODUCTS.map(product=>[product.id,0]))})
const armoryProducts=new Map(PRODUCTS.map(product=>[product.id,product]))
const productionKeys=PRODUCTS.flatMap(({id})=>[id,SECOND_ARMORY_PREFIX+id])
// 存档沿用原兵工厂产线编号，第二座用独立编号，迁址时两座工厂的进度都可保留。
export const armoryTaskKey=(s,product,siteId)=>siteId!=null&&s.facilityVillages.secondArmory===siteId?SECOND_ARMORY_PREFIX+product:product
const productionStock=(s,product)=>product.unit==='把'?s.weaponCounts:s
export const productionInventory=(s,product)=>productionStock(s,product)[product.id]
export function productionMaterialLimit(s,product){
  if(product.id==='bullets')return s.materials.ore*BULLETS_PER_ORE+s.bulletOreCredit
  return Math.min(...Object.entries(product.recipe).map(([id,cost])=>Math.floor(s.materials[id]/cost)))
}
export function productionCapacity(s,product,workers){
  return Math.max(0,Math.min(Math.floor(workers/product.workers),productionMaterialLimit(s,product),MATERIAL_LIMIT-productionInventory(s,product)))
}
function consumeProductionMaterials(s,product,amount){
  if(product.id==='bullets'){
    // 每份矿石可制作十发，余量跨生产轮次保存。
    const ore=Math.max(0,Math.ceil((amount-s.bulletOreCredit)/BULLETS_PER_ORE))
    s.materials.ore-=ore
    s.bulletOreCredit+=ore*BULLETS_PER_ORE-amount
    return
  }
  for(const [id,cost] of Object.entries(product.recipe))s.materials[id]-=cost*amount
}
function validateWorkers(s,ids,villageId=null){
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return {ok:false,message:'请至少选择一支不同的独立部队'}
  const children=new Set(s.formations.flatMap(unit=>unit.children||[]))
  if(ids.some(id=>!s.formations.some(unit=>unit.id===id)||children.has(id)))return {ok:false,message:'请选择独立编制，上级会带领全部下属'}
  if(villageId!==null&&(!isArmorySite(villageId)||ids.some(id=>armoryUnitSite(s,id)!==villageId)))return {ok:false,message:'只能安排兵工厂所在据点的驻军工作'}
  if(ids.some(id=>formationActivity(s,id,villageId!==null||isBaseGarrison(s,id))))return {ok:false,message:'所选部队正在执行其他任务，请先召回归队'}
  return {ok:true,workers:ids.reduce((sum,id)=>sum+s.formations.find(unit=>unit.id===id).troops,0)}
}
const wholeUnitAllocations=(s,ids)=>ids.map(unitId=>({unitId,troops:s.formations.find(unit=>unit.id===unitId).troops,type:'group'}))
function mergeBulletWork(s,current,task){
  if(current.allocations||task.allocations){
    const allocations=new Map()
    for(const assignment of [...(current.allocations??wholeUnitAllocations(s,current.unitIds)),...(task.allocations??wholeUnitAllocations(s,task.unitIds))]){
      const previous=allocations.get(assignment.unitId)
      allocations.set(assignment.unitId,previous?{unitId:assignment.unitId,troops:previous.troops+assignment.troops,type:'group'}:assignment)
    }
    current.allocations=[...allocations.values()]
  }
  current.unitIds=[...new Set([...current.unitIds,...task.unitIds])]
  current.workers+=task.workers
  current.elapsed=Math.max(current.elapsed,task.elapsed)
  delete current.cycleWorkers
}
export function normalizeFacilities(s,raw){
  const clean=freshFacilities()
  Object.assign(s,clean)
  clean.bulletOreCredit=Math.min(BULLETS_PER_ORE-1,bounded(raw?.bulletOreCredit))
  for(const product of PRODUCTS)clean.productionTotals[product.id]=bounded(raw?.productionTotals?.[product.id])
  clean.productionTotals.bullets=restoreBulletCount(raw?.productionTotals)
  const restore=(task,product,savedInterval,villageId)=>{
    if(!task||!Number.isFinite(task.elapsed)||task.elapsed<0||task.elapsed>=savedInterval)return null
    if(task.villageId!==undefined&&task.villageId!==villageId)return null
    const check=task.allocations!==undefined?validateAllocations(s,villageId,task.allocations,task.unitIds,true,true):validateWorkers(s,task.unitIds,villageId)
    if(!check.ok||task.workers!==check.workers)return null
    const elapsed=savedInterval===FACILITY_INTERVAL?task.elapsed:task.elapsed*FACILITY_INTERVAL/savedInterval
    return {unitIds:[...task.unitIds],workers:check.workers,elapsed,product,...(villageId?{villageId}:{}),...(check.allocations?{allocations:check.allocations}:{})}
  }
  const restoreLines=(siteId,second)=>{
    const savedWork=id=>raw?.armoryTasks?.[second?SECOND_ARMORY_PREFIX+id:id]??(!second&&raw?.armoryTask?.product===id?raw.armoryTask:null)
    for(const product of PRODUCTS){
      const id=product.id,key=armoryTaskKey(s,id,siteId),sources=id==='bullets'&&!savedWork(id)?LEGACY_BULLET_IDS:[id]
      const oneMinute=raw?.armoryClockVersion===ARMORY_CLOCK_VERSION||(raw?.armoryClockVersion===1&&product.unit==='发')
      for(const source of sources){
        const saved=savedWork(source)
        const task=saved?.product===source?restore(saved,id,oneMinute?FACILITY_INTERVAL:LEGACY_ARMORY_INTERVAL,siteId):null
        if(!task)continue
        if(task.elapsed>0&&Number.isInteger(saved.cycleWorkers)&&saved.cycleWorkers>=product.workers&&saved.cycleWorkers<task.workers)task.cycleWorkers=saved.cycleWorkers
        if(clean.armoryTasks[key])mergeBulletWork(s,clean.armoryTasks[key],task)
        else clean.armoryTasks[key]=task
      }
    }
  }
  restoreLines(s.facilityVillages.armory,false)
  if(s.facilityVillages.secondArmory!=null)restoreLines(s.facilityVillages.secondArmory,true)
  Object.assign(s,clean);return clean
}
export function startProduction(s,ids,productId,villageId=armorySiteIds(s)[0]??null,allocations=null){
  const product=armoryProducts.get(productId)
  if(!product)return {ok:false,message:'请选择有效的生产项目'}
  const sites=armorySiteIds(s),id=product.id,key=armoryTaskKey(s,id,villageId),current=s.armoryTasks[key]
  if(villageId===null?sites.length:!sites.includes(villageId))return {ok:false,message:'请在已建立兵工厂的据点安排生产'}
  if(current&&Array.isArray(ids)&&ids.some(id=>current.unitIds.includes(id)))return {ok:false,message:'这支部队已在本产线工作'}
  const check=allocations!==null?validateAllocations(s,villageId,allocations,ids):validateWorkers(s,ids,villageId)
  if(!check.ok)return check
  if(!current&&check.workers<product.workers)return {ok:false,message:`生产${product.name}至少需要${product.workers}人`}
  if(hungerStatus(s).disabled)return {ok:false,message:'部队极度饥饿，请先供餐再安排生产'}
  if(current){
    if(current.workers<product.workers)current.elapsed=0
    else if(current.elapsed>0)current.cycleWorkers??=current.workers
    if(current.allocations||check.allocations){
      current.allocations=[...(current.allocations??wholeUnitAllocations(s,current.unitIds)),...(check.allocations??wholeUnitAllocations(s,ids))]
    }
    current.unitIds.push(...ids)
    current.workers+=check.workers
    return {ok:true}
  }
  s.armoryTasks[key]={unitIds:[...ids],workers:check.workers,product:id,elapsed:0,...(villageId?{villageId}:{}),...(check.allocations?{allocations:check.allocations}:{})}
  return {ok:true}
}
export function recallFacility(s,kind,unitId=null){
  const task=s.armoryTasks[kind]
  if(!task)return false
  const recalled=unitId===null?[...task.unitIds]:[unitId]
  if(unitId!==null&&!removeTaskUnit(s,task,unitId))return false
  if(unitId===null||!task.unitIds.length)delete s.armoryTasks[kind]
  else if(task.cycleWorkers!==undefined&&task.cycleWorkers<armoryProducts.get(task.product).workers){
    task.elapsed=0;delete task.cycleWorkers
  }
  for(const {unit} of lineageRows(s.formations)){
    if(!recalled.includes(unit.id)||unit.splitParent===undefined||formationActivity(s,unit.id,true))continue
    if(!s.formations.some(parent=>parent.id===unit.splitParent&&parent.id!==unit.id))continue
    const station=garrisonSite(s,unit.id)
    if(station===null&&unit.splitOrigin===undefined&&task.villageId)unit.splitOrigin=villageRegionId(task.villageId)??task.villageId
    const {destination,waitingForParent}=recallToStandby(s,unit.id)
    if(station===destination&&!waitingForParent)delete unit.splitOrigin
    else if(station!==null)detachGarrison(s,station,unit.id)
  }
  return true
}
export function applyProductionLosses(s,losses){
  const totals=new Map()
  for(const {product,unitId,count} of losses){
    const key=`${product}:${unitId}`,entry=totals.get(key)
    if(entry)entry.count+=count
    else totals.set(key,{product,unitId,count})
  }
  for(const {product,unitId,count} of totals.values()){
    const task=s.armoryTasks[product]
    if(!task||!reduceTaskWorkers(s,task,unitId,count))continue
    if(!task.unitIds.length)delete s.armoryTasks[product]
    else if(task.cycleWorkers!==undefined&&task.cycleWorkers<armoryProducts.get(task.product).workers){
      task.elapsed=0;delete task.cycleWorkers
    }
  }
}
export function facilityRunning(s,key){
  const task=s.armoryTasks[key],product=armoryProducts.get(task?.product)
  return !!task&&!!product&&productionCapacity(s,product,task.cycleWorkers??task.workers)>0
}
export function nextFacilityEvent(s,pausedSite=null){
  return Math.min(...activeProduction(s,pausedSite).map(task=>FACILITY_INTERVAL-task.elapsed),Infinity)
}
function activeProduction(s,pausedSite){
  return productionKeys.filter(key=>s.armoryTasks[key]?.villageId!==pausedSite&&facilityRunning(s,key)).map(key=>s.armoryTasks[key])
}
export function advanceFacilities(s,seconds,canWork=!hungerStatus(s).disabled,pausedSite=null){
  const result={produced:[]}
  if(!canWork||!Number.isFinite(seconds)||seconds<=0)return result
  let remaining=seconds
  while(remaining>0){
    const active=activeProduction(s,pausedSite)
    if(!active.length)break
    const step=Math.min(remaining,...active.map(task=>FACILITY_INTERVAL-task.elapsed))
    for(const task of active)task.elapsed+=step
    for(const task of active){
      if(task.elapsed<FACILITY_INTERVAL-1e-8)continue
      const product=armoryProducts.get(task.product)
      task.elapsed=Math.max(0,task.elapsed-FACILITY_INTERVAL)
      const amount=productionCapacity(s,product,task.cycleWorkers??task.workers)
      delete task.cycleWorkers
      if(!amount)continue
      const stock=productionStock(s,product)
      consumeProductionMaterials(s,product,amount)
      stock[product.id]+=amount
      s.productionTotals[product.id]=Math.min(MATERIAL_LIMIT,s.productionTotals[product.id]+amount)
      result.produced.push({product:product.id,amount})
    }
    remaining-=step
  }
  return result
}
