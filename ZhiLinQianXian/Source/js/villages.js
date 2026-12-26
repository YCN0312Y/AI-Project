import {ALL_VILLAGES,mapField,mapLocation,mapRegion} from './world-map.js'
import {clearFarmTask,farmTasks,formationActivity} from './base.js'
import {freshPopulation,normalizePopulation} from './population.js'
import {formationRoots as roots,baseGarrisonSiteId,detachGarrison,garrisonSite,isBaseGarrison,recallToStandby,stationAtBase,syncIdleBranches} from './state.js'
import {recallFacility} from './facilities.js'
import {taskWorkersFrom} from './workforce.js'
import {MATERIAL_LIMIT,gatheringName} from './gathering.js'
import {regionOwner,regionLocalUnits,regionRecord,regionEnemyTroops} from './regions.js'

const ARMORY_SLOTS=['armory','secondArmory']
export const ARMORY_LIMIT=ARMORY_SLOTS.length
export const ARMORY_BUILD_COST={ore:100,wood:100}
export const ARMORY_DISMANTLE_REFUND={ore:30,wood:30}
export const freshVillages=()=>({...freshPopulation(),garrisons:{},facilityVillages:{armory:null}})
export const isVillage=id=>ALL_VILLAGES.some(v=>v.id===id)
export const villageRegionId=id=>{const site=ALL_VILLAGES.find(v=>v.id===id);return site?.regionId??site?.id}
export const villageEnemyTroops=(s,id)=>(s.mapRegions?.[villageRegionId(id)]?.enemies||[]).reduce((sum,unit)=>sum+unit.troops,0)
function contains(s,root,id){const unit=s.formations.find(u=>u.id===root);return root===id||!!unit?.children?.some(child=>contains(s,child,id))}
export function villageOfFormation(s,id){
  for(const village of ALL_VILLAGES)if((s.garrisons?.[village.id]||[]).some(root=>contains(s,root,id)))return village.id
  return null
}
// 从本村驻军分出、尚未派往他处的部队仍留在本村（可进驻本村兵工厂、医院、田地或参训）。
export function localSplitVillage(s,id){
  const unit=s.formations.find(u=>u.id===id)
  if(!unit||unit.splitOrigin===undefined)return null
  if(isVillage(unit.splitOrigin))return unit.splitOrigin
  return ALL_VILLAGES.find(v=>v.regionId===unit.splitOrigin)?.id??null
}
export const unitVillage=(s,id)=>villageOfFormation(s,id)??localSplitVillage(s,id)
export const villageUnits=(s,id)=>{
  const ids=s.garrisons?.[id]
  if(!ids?.length)return []
  const stationed=new Set(ids)
  return roots(s).filter(u=>stationed.has(u.id))
}
export function villageLocalUnits(s,id){
  const stationed=villageUnits(s,id),seen=new Set(stationed.map(u=>u.id))
  const splits=roots(s).filter(u=>!seen.has(u.id)&&localSplitVillage(s,u.id)===id&&!['march','battle'].includes(formationActivity(s,u.id,true)))
  return [...stationed,...splits]
}
// 所有村庄（含原六村与外围村庄）均须无敌军且有我方驻军，才进入村庄管理与耕作。
export function villageControlled(s,id){
  return isVillage(id)&&villageEnemyTroops(s,id)===0&&(s.baseVillageId===id||villageUnits(s,id).length>0)
}
export const controlledVillages=s=>ALL_VILLAGES.filter(v=>villageControlled(s,v.id))
// 根据地中心所在的村庄或有我方驻军的村庄均可参与发动群众。
export const garrisonedVillages=controlledVillages
export function normalizeVillages(s,raw){
  Object.assign(s,freshVillages())
  normalizePopulation(s,raw)
  for(const slot of ARMORY_SLOTS){
    const id=raw?.facilityVillages?.[slot]
    if(isArmorySite(id)&&!armorySiteIds(s).includes(id))s.facilityVillages[slot]=id
  }
  const taken=new Set(),available=new Set(roots(s).map(u=>u.id))
  for(const village of ALL_VILLAGES){
    const ids=raw?.garrisons?.[village.id]
    if(!Array.isArray(ids))continue
    const valid=ids.filter(id=>{if(!available.has(id)||taken.has(id)||formationActivity(s,id,true))return false;taken.add(id);return true})
    if(valid.length)s.garrisons[village.id]=valid
  }
}
export function reconcileVillageGarrisons(s){
  const tasks=farmTasks(s)
  for(const v of ALL_VILLAGES){
    if(!s.garrisons[v.id])continue
    s.garrisons[v.id]=s.garrisons[v.id].filter(id=>!tasks.some(task=>task.unitIds?.includes(id)&&(task.villageId!=null?task.villageId!==v.id:v.id!==s.baseVillageId)))
    if(!s.garrisons[v.id].length)delete s.garrisons[v.id]
  }
}
export function stationTroops(s,villageId,ids){
  if(!isVillage(villageId))return {ok:false,message:'请选择有效的村庄'}
  if(villageEnemyTroops(s,villageId)>0)return {ok:false,message:'该村已被敌军占领，请先击败守军'}
  const available=roots(s)
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!available.some(u=>u.id===id)))return {ok:false,message:'请选择不同的独立部队，上级会包含全部下属'}
  if(ids.some(id=>formationActivity(s,id,isBaseGarrison(s,id))))return {ok:false,message:'所选部队已有驻地或正在执行任务，请先召回'}
  const baseId=baseGarrisonSiteId(s),targetRegion=villageRegionId(villageId)
  for(const id of ids){
    const u=s.formations.find(x=>x.id===id);if(u)delete u.splitOrigin
    if(baseId!==null&&garrisonSite(s,id)===baseId&&baseId!==targetRegion)detachGarrison(s,baseId,id)
  }
  const list=s.garrisons[villageId]||=[]
  for(const id of ids)if(!list.includes(id))list.push(id)
  syncIdleBranches(s);return {ok:true}
}
export function recallGarrison(s,villageId,id){
  if(!(s.garrisons?.[villageId]||[]).includes(id))return {ok:false,message:'该部队不在本村驻防'}
  if(formationActivity(s,id,true))return {ok:false,message:'请先结束部队的当前任务，再撤回驻军'}
  const originRegion=villageRegionId(villageId),baseId=baseGarrisonSiteId(s)
  const result=recallToStandby(s,id)
  if(!result.ok)return result
  const unit=s.formations.find(u=>u.id===id)
  const hasLivingParent=unit?.splitParent!==undefined&&s.formations.some(p=>p.id===unit.splitParent&&p.id!==unit.id)
  if(result.destination==='base'&&originRegion===baseId&&!hasLivingParent){
    return {ok:true,destination:'base',message:'该部队已在总部驻守'}
  }
  detachGarrison(s,originRegion,id)
  if(result.destination==='base'&&!result.waitingForParent){
    if(hasLivingParent){if(baseId!==null&&unit)unit.splitOrigin=baseId}
    else if(stationAtBase(s,id))result.message=`部队已撤回${mapLocation('base',s).name}驻守`
  }
  syncIdleBranches(s)
  return result
}
export function missingArmoryMaterials(s){
  return Object.entries(ARMORY_BUILD_COST).filter(([material,amount])=>s.materials[material]<amount)
    .map(([material,amount])=>[material,amount-s.materials[material]])
}
export const isArmorySite=id=>isVillage(id)||mapRegion(id)?.type==='city'
export const armorySiteIds=s=>ARMORY_SLOTS.map(slot=>s.facilityVillages[slot]).filter(id=>id!=null)
const armorySlot=(s,id)=>ARMORY_SLOTS.find(slot=>s.facilityVillages[slot]===id)
export const armoryLocalUnits=(s,id)=>isVillage(id)?villageLocalUnits(s,id):regionLocalUnits(s,id)
export const armoryUnitSite=(s,id)=>unitVillage(s,id)??garrisonSite(s,id)??s.formations.find(unit=>unit.id===id)?.splitOrigin??null
const armoryEnemies=(s,id)=>isVillage(id)?villageEnemyTroops(s,id):regionEnemyTroops(s,id)
const armorySiteControlled=(s,id)=>isVillage(id)?villageControlled(s,id):mapRegion(id)?.type==='city'&&regionOwner(s,id)==='player'
function addArmoryGarrison(s,id,ids){
  const stationed=isVillage(id)?(s.garrisons[id]||=[]):regionRecord(s,id).garrisonIds
  for(const uid of ids)if(!stationed.includes(uid))stationed.push(uid)
}
export function placeVillageFacility(s,kind,id){
  if(kind!=='armory'||!isArmorySite(id))return {ok:false,message:'请选择村庄或城池设置兵工厂'}
  if(armoryEnemies(s,id)>0)return {ok:false,message:'请先夺回据点，再设置兵工厂'}
  if(armorySiteIds(s).includes(id))return {ok:true}
  if(mapRegion(id)?.type==='city'&&!armorySiteControlled(s,id))return {ok:false,message:'请先派部队驻防本城，再设置兵工厂'}
  const slot=ARMORY_SLOTS.find(slot=>s.facilityVillages[slot]==null)
  if(!slot)return {ok:false,message:`全地图最多建立 ${ARMORY_LIMIT} 座兵工厂`}
  const tasks=Object.values(s.armoryTasks).filter(task=>task.villageId==null)
  // 旧存档中尚无选址的任务，首次选址时一并带入原工作人员和进度。
  const ids=[...new Set(tasks.filter(Boolean).flatMap(t=>t.unitIds))]
  if(ids.some(root=>armoryUnitSite(s,root)!==null&&armoryUnitSite(s,root)!==id))return {ok:false,message:'原工作人员已在其他据点驻防，请先撤回'}
  const missing=missingArmoryMaterials(s)
  if(missing.length)return {ok:false,message:'建造材料不足 · 还缺 '+missing.map(([material,amount])=>`${gatheringName(material)} ${amount}`).join('、')}
  for(const [material,amount] of Object.entries(ARMORY_BUILD_COST))s.materials[material]-=amount
  s.facilityVillages[slot]=id
  if(ids.length){addArmoryGarrison(s,id,ids);for(const task of tasks)task.villageId=id}
  return {ok:true}
}
export function armoryTransferError(s,id,origin=armorySiteIds(s)[0]){
  if(origin==null||!armorySlot(s,origin))return '请先设置兵工厂'
  if(armoryEnemies(s,origin)>0)return '请先夺回兵工厂所在据点'
  if(id===origin)return '请选择其他据点'
  if(!armorySiteControlled(s,id))return '请选择我方控制的村庄或城池'
  if(armorySlot(s,id))return '目标据点已有兵工厂'
  return ''
}
export function transferArmory(s,id,origin=armorySiteIds(s)[0]){
  const message=armoryTransferError(s,id,origin)
  if(message)return {ok:false,message}
  const tasks=Object.values(s.armoryTasks).filter(task=>task.villageId===origin),workersByUnit=new Map()
  const units=new Map(s.formations.map(unit=>[unit.id,unit]))
  for(const task of tasks){
    for(const unitId of task.unitIds){
      const workers=taskWorkersFrom(task,unitId,units.get(unitId))
      workersByUnit.set(unitId,(workersByUnit.get(unitId)||0)+workers)
    }
  }
  for(const [unitId,workers] of workersByUnit){
    const unit=units.get(unitId)
    if(workers!==unit?.troops||armoryUnitSite(s,unitId)===id)continue
    const station=garrisonSite(s,unitId)
    if(station!==null)detachGarrison(s,station,unitId)
    delete unit.splitOrigin
    addArmoryGarrison(s,id,[unitId])
  }
  for(const task of tasks){
    task.villageId=id
    for(const allocation of task.allocations||[]){
      if(armoryUnitSite(s,allocation.unitId)===id)delete allocation.remote
      else allocation.remote=true
    }
  }
  s.facilityVillages[armorySlot(s,origin)]=id
  syncIdleBranches(s)
  return {ok:true}
}
export function destroyArmory(s,id){
  const slot=armorySlot(s,id)
  if(!slot)return
  for(const [key,task] of Object.entries(s.armoryTasks))if(task.villageId===id)recallFacility(s,key)
  if(slot==='armory')s.facilityVillages.armory=null
  else delete s.facilityVillages[slot]
}
export function removeVillageFacility(s,kind,id){
  if(kind!=='armory'||!isArmorySite(id)||!armorySlot(s,id))return {ok:false,message:'本据点没有兵工厂'}
  if(armoryEnemies(s,id)>0)return {ok:false,message:'请先夺回据点，再拆除兵工厂'}
  destroyArmory(s,id)
  syncIdleBranches(s)
  const refunded={}
  for(const [material,amount] of Object.entries(ARMORY_DISMANTLE_REFUND)){
    refunded[material]=Math.min(amount,MATERIAL_LIMIT-s.materials[material])
    s.materials[material]+=refunded[material]
  }
  return {ok:true,refunded}
}
export function evacuateVillage(s,id){
  for(const task of farmTasks(s))if(task.villageId===id||mapField(task.fieldId)?.villageId===id)clearFarmTask(s,task.fieldId)
  destroyArmory(s,id)
  const stationed=new Set(s.garrisons[id]||[])
  for(const unit of s.formations)if(stationed.has(unit.id)||localSplitVillage(s,unit.id)===id)delete unit.splitOrigin
  delete s.garrisons[id]
}
export const villageName=id=>isVillage(id)?mapLocation(id).name:'未选址'
