import {isArmorySite,armoryUnitSite,armoryLocalUnits} from './villages.js'
import {farmTasks,formationActivity} from './base.js'
import {formationRoots} from './state.js'
import {FORMATION_TYPES,savedRange} from './formation-types.js'
export const PROJECT_UNIT_LIMIT=5
export const DUTY_TYPES=[{id:'group',name:'临时分队',min:1,max:10000000},...FORMATION_TYPES]
const tasks=s=>[...farmTasks(s),...Object.values(s.armoryTasks||{})]
export const taskWorkersFrom=(task,id,unit)=>task?.allocations?task.allocations.find(a=>a.unitId===id)?.troops||0:(task?.unitIds||[]).includes(id)?unit?.troops||0:0
export function removeTaskUnit(s,task,id){
  return reduceTaskWorkers(s,task,id,Infinity)
}
export function reduceTaskWorkers(s,task,id,count){
  const index=task.unitIds.indexOf(id)
  if(index<0)return false
  const workersFor=unitId=>taskWorkersFrom(task,unitId,s.formations.find(unit=>unit.id===unitId))
  const workers=workersFor(id),removed=Math.min(count,workers)
  if(task.cycleWorkers!==undefined){
    const earlier=task.unitIds.slice(0,index).reduce((n,unitId)=>n+workersFor(unitId),0)
    task.cycleWorkers-=Math.min(removed,Math.max(0,task.cycleWorkers-earlier))
  }
  if(removed===workers)task.unitIds.splice(index,1)
  task.workers-=removed
  const assignment=task.allocations?.find(a=>a.unitId===id)
  if(assignment){
    assignment.troops-=removed
    if(!assignment.troops)task.allocations=task.allocations.filter(a=>a!==assignment)
    else if(assignment.troops<DUTY_TYPES.find(type=>type.id===assignment.type).min)assignment.type='group'
  }
  if(task.cycleWorkers===0)task.elapsed=0
  if(task.elapsed===0||task.cycleWorkers>=task.workers)delete task.cycleWorkers
  return true
}
export function availableWorkforce(s,id){
  const unit=s.formations.find(u=>u.id===id);if(!unit)return 0
  if(formationActivity(s,id,true)==='battle')return 0
  return Math.max(0,unit.troops-tasks(s).reduce((n,t)=>n+taskWorkersFrom(t,id,unit),0))
}
export const dutyTypes=unit=>DUTY_TYPES.filter(t=>t.id==='group'||FORMATION_TYPES.findIndex(v=>v.id===t.id)<=FORMATION_TYPES.findIndex(v=>v.id===unit.type))
export function validateAllocations(s,villageId,allocations,ids,allowRemoteArmory=false,restoring=false){
  if(!isArmorySite(villageId)||!Array.isArray(allocations)||!allocations.length)return {ok:false,message:'请选择本地部队和派遣编制'}
  const local=armoryLocalUnits(s,villageId),seen=new Set(),clean=[]
  for(const a of allocations){
    const remote=allowRemoteArmory&&a?.remote===true
    const unit=(remote?formationRoots(s):local).find(u=>u.id===a?.unitId),type=unit&&dutyTypes(unit).find(t=>t.id===(restoring&&a.type==='corps'?'army':a.type))
    const range=type&&restoring&&type.id!=='group'?savedRange(type):type
    if(!unit||seen.has(a.unitId)||!remote&&armoryUnitSite(s,a.unitId)!==villageId||!type||!Number.isInteger(a.troops)||a.troops<range.min||a.troops>range.max)return {ok:false,message:'派遣编制或人数无效，请检查人数区间'}
    if(a.troops>availableWorkforce(s,a.unitId))return {ok:false,message:'原部队可派人数不足，不能重复派出已在工作的人员'}
    seen.add(a.unitId);clean.push({unitId:a.unitId,troops:a.troops,type:type.id,...(remote?{remote:true}:{})})
  }
  if(!Array.isArray(ids)||ids.length!==clean.length||ids.some((id,i)=>id!==clean[i].unitId))return {ok:false,message:'派遣名单与原部队不一致'}
  return {ok:true,workers:clean.reduce((n,a)=>n+a.troops,0),allocations:clean,unitIds:clean.map(a=>a.unitId)}
}
