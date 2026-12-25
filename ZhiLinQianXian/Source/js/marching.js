import {MAP_BASE,MAP_ROADS,MAP_REGION_ROADS,ALL_VILLAGES,OCCUPIABLE_SITES,mapBase,mapRegion,mapLocation} from './world-map.js'
import {detachGarrison,formationRoots,garrisonSite,recallToStandby,syncIdleBranches} from './state.js'
import {activityLabel,formationActivity} from './base.js'
import {regionDispatch,regionUnits,regionEnemyTroops,occupyRegion} from './regions.js'
import {stationTroops} from './villages.js'
import {hungerStatus} from './logistics.js'

export const MARCH_SPEED=160
export const MARCH_COLUMN_SPACING=96
export const freshMarches=()=>({marchingOrders:[]})
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
export const routeLength=route=>route.slice(1).reduce((n,p,i)=>n+distance(route[i],p),0)
export const marchTarget=(order,s)=>order.kind==='base'?mapBase(s):order.kind==='recall'?mapLocation(order.targetId,s):order.kind==='region'?mapRegion(order.targetId):ALL_VILLAGES.find(v=>v.id===order.targetId)
export const marchRegionId=order=>order.kind==='base'||order.kind==='recall'?null:order.kind==='region'?order.targetId:marchTarget(order)?.regionId??order.targetId

export function roadMarch(target,origin='base'){
  if(origin==='base')origin=MAP_BASE.roadId
  const destination=target.roadId??target.regionId??target.id,roads=[...MAP_ROADS,...MAP_REGION_ROADS],cost=new Map([[origin,0]]),previous=new Map(),done=new Set()
  while(true){
    const next=[...cost].filter(([id])=>!done.has(id)).sort((a,b)=>a[1]-b[1])[0]
    if(!next)break
    const [id,score]=next;if(id===destination)break;done.add(id)
    for(const road of roads){
      const to=road.from===id?road.to:road.to===id?road.from:null;if(to===null)continue
      const weight=distance(mapLocation(id),mapLocation(to)),candidate=score+weight
      if(candidate<(cost.get(to)??Infinity)){cost.set(to,candidate);previous.set(to,{from:id,road,reverse:road.to===id})}
    }
  }
  const steps=[];let id=destination
  while(previous.has(id)){const step=previous.get(id);steps.unshift(step);id=step.from}
  const from=mapLocation(origin)
  if(id!==origin||!steps.length)return {route:[{x:from.x,y:from.y},{x:target.x,y:target.y}],stops:[]}
  const route=[],stops=[]
  for(const {road,reverse} of steps){
    const a=mapLocation(road.from),b=mapLocation(road.to),[x1,y1,x2,y2]=road.controls
    const points=Array.from({length:25},(_,i)=>{const t=i/24,u=1-t;return {x:u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*b.y}})
    if(reverse)points.reverse();route.push(...(route.length?points.slice(1):points))
    const siteId=reverse?road.from:road.to
    if(siteId!==destination)stops.push({siteId,pointIndex:route.length-1})
  }
  return {route,stops}
}
export const marchRoute=(target,origin)=>roadMarch(target,origin).route

export function marchPositionAt(route,travelled){
  if(!route?.length)return {x:0,y:0}
  let left=Math.max(0,travelled)
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],length=distance(a,b)
    if(left<=length){const t=length?left/length:0;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}}
    left-=length
  }
  return {...route[route.length-1]}
}
export const marchPosition=order=>marchPositionAt(order.route,order.travelled)
// 多支部队沿同一道路按玩家选择顺序排成单列纵队依次跟随行军。
export function marchUnitPositions(order,spacing=MARCH_COLUMN_SPACING){
  return order.unitIds.map((unitId,index)=>({
    unitId,
    ...marchPositionAt(order.route,Math.max(0,order.travelled-index*spacing))
  }))
}

// 出发地：已驻防则从驻地出发；刚从驻军分出的待命部队从原上级所在地出发；其余才从根据地出发。
export function marchOrigin(s,id){
  const site=garrisonSite(s,id);if(site!==null)return site
  const unit=s.formations.find(u=>u.id===id),origin=unit?.splitOrigin
  return origin!==undefined&&(ALL_VILLAGES.some(v=>(v.regionId||v.id)===origin)||mapRegion(origin))?origin:'base'
}
function queueMarch(s,kind,target,unitIds,origin,extra=null){
  s.marchingOrders||=[]
  const order={id:s.marchingOrders.reduce((n,o)=>Math.max(n,o.id),0)+1,kind,targetId:target.id,unitIds,route:marchRoute(target,origin==='base'?mapBase(s).roadId:origin),travelled:0,status:'moving',...(extra||{})}
  s.marchingOrders.push(order)
  return order
}
export function startMarch(s,kind,targetId,unitIds){
  const target=kind==='region'?mapRegion(targetId):kind==='village'?ALL_VILLAGES.find(v=>v.id===targetId):null
  if(!target)return {ok:false,message:'请选择有效的行军目标'}
  const regionId=kind==='region'?targetId:target.regionId??target.id
  const attacking=kind==='region'&&regionEnemyTroops(s,regionId)>0
  const check=regionDispatch(s,regionId,unitIds,attacking);if(!check.ok)return check
  // 不同出发地的部队分别成队，各走各的路。
  const groups=new Map();for(const id of unitIds){const key=marchOrigin(s,id);groups.set(key,[...(groups.get(key)||[]),id])}
  const orders=[...groups].map(([origin,ids])=>queueMarch(s,kind,target,ids,origin))
  if(attacking){
    for(const [origin,ids] of groups)if(origin!=='base')for(const id of ids)detachGarrison(s,origin,id)
  }
  const names=[...groups.keys()].map(origin=>mapLocation(origin,s).name).join('、')
  return {ok:true,order:orders[0],orders,message:`部队已从${names}出发，正在前往${target.name}`}
}

export function startGarrisonTransfer(s,unitId,originId,targetId){
  const origin=mapRegion(originId),target=mapRegion(targetId)
  if(!origin||regionEnemyTroops(s,originId)>0||!regionUnits(s,originId).some(unit=>unit.id===unitId))return {ok:false,message:'该部队已离开原驻地，请重新选择'}
  const activity=formationActivity(s,unitId,true)
  if(activity)return {ok:false,message:`部队${activityLabel(activity)}，请先结束当前任务`}
  if(!target||originId===targetId)return {ok:false,message:'请选择另一处村庄或据点'}
  const order=queueMarch(s,'region',target,[unitId],origin.id)
  detachGarrison(s,origin.id,unitId)
  return {ok:true,order,message:`部队已从${origin.name}出发，前往${target.name}${regionEnemyTroops(s,targetId)>0?'交战':'驻防'}`}
}

export const RETREAT_PRIORITY=['village','forest','river','mountain','city']

function pickRetreatByPriority(candidates,origin){
  for(const type of RETREAT_PRIORITY){
    const matches=candidates.filter(site=>site.type===type)
    if(matches.length)return matches.sort((a,b)=>distance(origin,a)-distance(origin,b))[0]
  }
  return candidates.sort((a,b)=>distance(origin,a)-distance(origin,b))[0]||null
}

// 进攻据点撤退时，按「1村庄 > 2树林 > 3河流 > 4山地 > 5城池」优先级选择周围无敌军据点（优先直连邻点，其次近邻，最终兜底回总部）。
export function findRetreatSite(s,originRegionId){
  const origin=mapRegion(originRegionId)||mapLocation(originRegionId,s)
  const roads=[...MAP_ROADS,...MAP_REGION_ROADS]
  const neighborIds=new Set()
  for(const road of roads){
    if(road.from===originRegionId)neighborIds.add(road.to)
    else if(road.to===originRegionId)neighborIds.add(road.from)
  }
  const directSafe=[...neighborIds]
    .filter(id=>id!==originRegionId)
    .map(id=>mapRegion(id))
    .filter(site=>site&&regionEnemyTroops(s,site.id)===0)
  if(directSafe.length)return pickRetreatByPriority(directSafe,origin)
  const nearbySafe=OCCUPIABLE_SITES
    .filter(site=>site.id!==originRegionId&&regionEnemyTroops(s,site.id)===0)
    .sort((a,b)=>distance(origin,a)-distance(origin,b))
    .slice(0,6)
  if(nearbySafe.length)return pickRetreatByPriority(nearbySafe,origin)
  return mapBase(s)
}

export function startRetreatMarch(s,originRegionId,unitIds){
  const roots=formationRoots(s)
  const validIds=[...new Set(unitIds)].filter(id=>roots.some(u=>u.id===id)&&!formationActivity(s,id))
  if(!validIds.length)return {ok:false,message:'没有可撤退的存活部队'}
  const target=findRetreatSite(s,originRegionId)
  const base=mapBase(s)
  const isBase=target.id==='base'||(s.baseVillageId!=null&&(target.id===s.baseVillageId||target.villageId===s.baseVillageId||target.roadId===base.roadId))
  const kind=isBase?'base':target.villageId?'village':'region'
  const marchDest=isBase?base:target.villageId?ALL_VILLAGES.find(v=>v.id===target.villageId)||target:target
  const order=queueMarch(s,kind,marchDest,validIds,originRegionId,{retreat:true})
  return {ok:true,order,target:marchDest,message:`幸存部队正撤往${marchDest.name}`}
}

// 驻军撤回总部（或分队撤回原上级所在地点）：非原地则走大地图行军动画返回。
export function startRecallMarch(s,originId,unitId){
  const origin=mapRegion(originId)
  if(!origin||!regionUnits(s,origin.id).some(unit=>unit.id===unitId))return {ok:false,message:'该部队不在此处驻防'}
  if(formationActivity(s,unitId,true))return {ok:false,message:'请先结束该部队正在执行的任务'}
  const result=recallToStandby(s,unitId)
  if(!result.ok)return result
  detachGarrison(s,origin.id,unitId)
  const base=mapBase(s)
  const originIsBase=origin.id===base.roadId||(s.baseVillageId!=null&&(origin.id===s.baseVillageId||origin.villageId===s.baseVillageId))
  const samePlace=result.waitingForParent||result.destination===origin.id||(result.destination==='base'&&originIsBase)
  if(samePlace){
    syncIdleBranches(s)
    return {...result,immediate:true}
  }
  const destId=result.destination
  const target=destId==='base'?base:mapLocation(destId,s)
  const kind=destId==='base'?'base':'recall'
  const unit=s.formations.find(u=>u.id===unitId)
  if(unit&&unit.splitParent!==undefined)unit.splitOrigin=origin.id
  const order=queueMarch(s,kind,{...target,id:destId},[unitId],origin.id)
  syncIdleBranches(s)
  return {ok:true,order,destination:destId,target,message:`部队正从${origin.name}撤回${target.name}`}
}

export function normalizeMarches(s,raw){
  s.marchingOrders=[]
  if(!Array.isArray(raw?.marchingOrders))return
  const roots=formationRoots(s),used=new Set()
  for(const order of raw.marchingOrders){
    if(!order||!['region','village','base','recall'].includes(order.kind)||!marchTarget(order,s)||!Number.isSafeInteger(order.id)||order.id<1||used.has(order.id)||!['moving','awaiting-battle'].includes(order.status))continue
    if(['base','recall'].includes(order.kind)&&order.status!=='moving')continue
    const ids=order.unitIds,route=order.route
    if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!roots.some(u=>u.id===id)||formationActivity(s,id)))continue
    if(!Array.isArray(route)||route.length<2||route.length>10000||!route.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))||!Number.isFinite(order.travelled)||order.travelled<0)continue
    const target=marchTarget(order,s),restoredRoute=route.map(p=>({x:p.x,y:p.y}))
    if(!['base','recall'].includes(order.kind)){
      const end=restoredRoute.at(-1)
      if(end.x!==target.x||end.y!==target.y)restoredRoute.push({x:target.x,y:target.y})
    }
    const travelled=order.status==='awaiting-battle'?routeLength(restoredRoute):Math.min(order.travelled,routeLength(route))
    const restored={id:order.id,kind:order.kind,targetId:order.targetId,unitIds:[...ids],route:restoredRoute,travelled,status:order.status}
    if(order.status==='awaiting-battle'&&order.waitForAll===true)restored.waitForAll=true
    if(order.retreat===true)restored.retreat=true
    used.add(order.id);s.marchingOrders.push(restored)
  }
}

export function advanceMarches(s,seconds){
  const arrived=[]
  if(!Number.isFinite(seconds)||seconds<0)return arrived
  for(const order of [...(s.marchingOrders||[])]){
    const length=routeLength(order.route),regionId=marchRegionId(order)
    if(order.status==='moving')order.travelled=Math.min(length,order.travelled+seconds*MARCH_SPEED*hungerStatus(s).speedMultiplier)
    if(order.travelled<length-1e-7)continue
    if(order.kind==='base'||order.kind==='recall'){
      s.marchingOrders=s.marchingOrders.filter(o=>o!==order)
      for(const id of order.unitIds){
        const unit=s.formations.find(u=>u.id===id)
        if(!unit)continue
        if(order.kind==='base'||order.targetId==='base')delete unit.splitOrigin
        else unit.splitOrigin=order.targetId
      }
      syncIdleBranches(s)
      arrived.push({order,target:marchTarget(order,s),returnedHome:true,retreated:!!order.retreat})
      continue
    }
    if(regionId&&regionEnemyTroops(s,regionId)>0){
      if(order.retreat){
        const base=mapBase(s)
        order.kind='base';order.targetId='base'
        order.route=marchRoute(base,regionId);order.travelled=0;order.status='moving'
        continue
      }
      order.status='awaiting-battle';continue
    }
    // 先释放行军占用，再原子地转为驻防；人员/枪械始终只属于原编制。
    s.marchingOrders=s.marchingOrders.filter(o=>o!==order)
    const result=order.kind==='village'?stationTroops(s,order.targetId,order.unitIds):occupyRegion(s,order.targetId,order.unitIds)
    if(result.ok){for(const id of order.unitIds){const unit=s.formations.find(u=>u.id===id);if(unit)delete unit.splitOrigin};arrived.push({order,target:marchTarget(order,s),retreated:!!order.retreat})}
    else s.marchingOrders.push(order)
  }
  return arrived
}
