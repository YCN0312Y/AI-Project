import {MAP_BASE,MAP_ROADS,MAP_REGION_ROADS,ALL_VILLAGES,OCCUPIABLE_SITES,mapBase,mapRegion,mapLocation} from './world-map.js'
import {baseForces,baseGarrisonSiteId,detachGarrison,formationRoots,garrisonSite,isBaseGarrison,recallToStandby,stationAtBase,syncIdleBranches} from './state.js'
import {activityLabel,formationActivity} from './base.js'
import {regionDispatch,regionLocalUnits,regionUnits,regionEnemyTroops,occupyRegion} from './regions.js'
import {stationTroops} from './villages.js'
import {DAY_SECONDS} from './world-time.js'
import {hungerStatus,RATIONS} from './logistics.js'
import {registerRoad,travelPlan,columnSpeed,marchMode} from './march-time.js'
export {MARCH_SPEED} from './march-time.js'

export const MARCH_COLUMN_SPACING=96
export const freshMarches=()=>({marchingOrders:[],encounters:[],encounterReports:[]})
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
export const routeLength=route=>route.slice(1).reduce((n,p,i)=>n+distance(route[i],p),0)
export const marchTarget=(order,s)=>order.kind==='base'?mapBase(s):order.kind==='recall'?mapLocation(order.targetId,s):order.kind==='region'?mapRegion(order.targetId):ALL_VILLAGES.find(v=>v.id===order.targetId)
export const marchRegionId=order=>order.kind==='base'||order.kind==='recall'?null:order.kind==='region'?order.targetId:marchTarget(order)?.regionId??order.targetId

const ALL_ROADS=[...MAP_ROADS,...MAP_REGION_ROADS]
const roadPointsCache=new Map()
function roadCurvePoints(road){
  let cached=roadPointsCache.get(road)
  if(cached)return cached
  const a=mapLocation(road.from),b=mapLocation(road.to),[x1,y1,x2,y2]=road.controls
  cached=Array.from({length:25},(_,i)=>{const t=i/24,u=1-t;return {x:u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*b.y}})
  registerRoad(cached,a.type,b.type)
  roadPointsCache.set(road,cached)
  return cached
}
function registerMapRoads(){
  if(roadPointsCache.size!==ALL_ROADS.length)for(const road of ALL_ROADS)roadCurvePoints(road)
}
function dedupeRoute(points){
  const out=[]
  for(const p of points){
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue
    if(!out.length||distance(out[out.length-1],p)>1e-4)out.push({x:p.x,y:p.y})
  }
  return out
}
function ensureTwoPoints(points,start,end){
  const clean=dedupeRoute(points)
  if(clean.length>=2)return clean
  return [{x:start.x,y:start.y},{x:end.x,y:end.y}]
}
function pointToSegmentDist(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,lenSq=dx*dx+dy*dy
  if(lenSq<=1e-9)return distance(p,a)
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/lenSq))
  return Math.hypot(p.x-(a.x+dx*t),p.y-(a.y+dy*t))
}
function routePrefix(route,travelled){
  if(!route?.length)return []
  const out=[{x:route[0].x,y:route[0].y}]
  let left=Math.max(0,travelled)
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],len=distance(a,b)
    if(left<=len){
      const t=len?left/len:0
      const end={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
      if(distance(out[out.length-1],end)>1e-4)out.push(end)
      return out
    }
    if(distance(out[out.length-1],b)>1e-4)out.push({x:b.x,y:b.y})
    left-=len
  }
  return out
}

export function roadMarch(target,origin='base'){
  if(origin==='base')origin=MAP_BASE.roadId
  const destination=target.roadId??target.regionId??target.id,roads=ALL_ROADS,cost=new Map([[origin,0]]),previous=new Map(),done=new Set()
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
    const points=roadCurvePoints(road).map(p=>({x:p.x,y:p.y}))
    if(reverse)points.reverse();route.push(...(route.length?points.slice(1):points))
    const siteId=reverse?road.from:road.to
    if(siteId!==destination)stops.push({siteId,pointIndex:route.length-1})
  }
  return {route,stops}
}
export const marchRoute=(target,origin)=>roadMarch(target,origin).route

export function nearestRoadEndpoints(point,maxDist=70){
  let best=null,bestDist=maxDist
  for(const road of ALL_ROADS){
    const pts=roadCurvePoints(road)
    for(let i=0;i<pts.length-1;i++){
      const d=pointToSegmentDist(point,pts[i],pts[i+1])
      if(d<bestDist){bestDist=d;best=road}
    }
  }
  return best?{from:best.from,to:best.to,tier:best.tier,distance:bestDist}:null
}

// 从大地图任意行军中途坐标平滑接回最近道路并规划前往新目的地的最短路网路线。
export function marchRouteFromPoint(pos,target){
  if(distance(pos,target)<=2)return [{x:pos.x,y:pos.y},{x:target.x,y:target.y}]
  const destId=target.roadId??target.regionId??target.id
  const roadNodes=new Set()
  for(const r of ALL_ROADS){roadNodes.add(r.from);roadNodes.add(r.to)}
  for(const nodeId of roadNodes){
    const loc=mapLocation(nodeId)
    if(distance(pos,loc)<=3){
      const r=nodeId===destId?[{x:pos.x,y:pos.y},{x:target.x,y:target.y}]:roadMarch(target,nodeId).route
      return ensureTwoPoints([{x:pos.x,y:pos.y},...r,{x:target.x,y:target.y}],pos,target)
    }
  }
  let bestRoad=null,bestSeg=0,bestDist=Infinity
  for(const road of ALL_ROADS){
    const pts=roadCurvePoints(road)
    for(let i=0;i<pts.length-1;i++){
      const d=pointToSegmentDist(pos,pts[i],pts[i+1])
      if(d<bestDist){bestDist=d;bestRoad=road;bestSeg=i}
    }
  }
  if(bestRoad&&bestDist<=60){
    const pts=roadCurvePoints(bestRoad)
    const build=(segPts,anchorId)=>{
      const tail=anchorId===destId?[]:roadMarch(target,anchorId).route
      return ensureTwoPoints([{x:pos.x,y:pos.y},...segPts,...tail,{x:target.x,y:target.y}],pos,target)
    }
    const candFrom=build(pts.slice(0,bestSeg+1).reverse(),bestRoad.from)
    const candTo=build(pts.slice(bestSeg+1),bestRoad.to)
    return routeLength(candFrom)<=routeLength(candTo)?candFrom:candTo
  }
  let bestRoute=[{x:pos.x,y:pos.y},{x:target.x,y:target.y}],bestScore=distance(pos,target)
  for(const nodeId of roadNodes){
    const loc=mapLocation(nodeId),d=distance(pos,loc)
    if(d>=bestScore)continue
    const tail=nodeId===destId?[]:roadMarch(target,nodeId).route
    const cand=ensureTwoPoints([{x:pos.x,y:pos.y},...tail,{x:target.x,y:target.y}],pos,target)
    const score=routeLength(cand)
    if(score<bestScore){bestScore=score;bestRoute=cand}
  }
  return bestRoute
}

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
const isValidOriginId=id=>id==='base'||!!mapRegion(id)||ALL_VILLAGES.some(v=>v.id===id)
export function playerTravel(s,order,seconds=Infinity,end=order.supportDistance??Infinity){
  const units=order.unitIds.map(id=>s.formations.find(u=>u.id===id))
  const v=columnSpeed(units,order.mode)*hungerStatus(s).speedMultiplier
  return travelPlan(s,order.route,v,order.travelled,end,seconds)
}
export function recordMarchFood(s,order,seconds){
  const extra=marchMode(order.mode).food-1
  if(extra<=0||seconds<=0)return
  const troops=order.unitIds.reduce((n,id)=>n+(s.formations.find(u=>u.id===id)?.troops||0),0)
  s.marchRations=(s.marchRations||0)+troops*extra*seconds/(RATIONS.soldiersPerPortion*DAY_SECONDS)
}
function groupByOrigin(s,ids){
  const groups=new Map()
  for(const id of ids){
    const key=marchOrigin(s,id)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(id)
  }
  return groups
}
const previewRoutes=new Map()
export function previewDispatch(s,target,ids,mode,from=null){
  const groups=from===null?groupByOrigin(s,ids):new Map([[from,ids]])
  return [...groups].map(([origin,unitIds])=>{
    const start=origin==='base'?mapBase(s).roadId:origin
    const key=start+'|'+(target.roadId??target.regionId??target.id)
    if(!previewRoutes.has(key)){
      if(previewRoutes.size>=256)previewRoutes.clear()
      previewRoutes.set(key,marchRoute(target,start))
    }
    const route=previewRoutes.get(key)
    return {...playerTravel(s,{route,unitIds,mode,travelled:0}),origin}
  })
}
export function queueMarch(s,kind,target,unitIds,origin,extra=null){
  s.marchingOrders||=[]
  const order={
    id:s.marchingOrders.reduce((n,o)=>Math.max(n,o.id),0)+1,
    kind,targetId:target.id,unitIds,mode:marchMode(extra?.mode).id,
    originId:origin,
    originStationed:Boolean(extra?.originStationed),
    route:marchRoute(target,origin==='base'?mapBase(s).roadId:origin),
    travelled:0,status:'moving'
  }
  if(extra?.retreat)order.retreat=true
  s.marchingOrders.push(order)
  return order
}
export function startMarch(s,kind,targetId,unitIds,mode='normal'){
  const target=kind==='region'?mapRegion(targetId):kind==='village'?ALL_VILLAGES.find(v=>v.id===targetId):null
  if(!target)return {ok:false,message:'请选择有效的行军目标'}
  const regionId=kind==='region'?targetId:target.regionId??target.id
  if(Array.isArray(unitIds)&&unitIds.some(id=>garrisonSite(s,id)===regionId))return {ok:false,message:'所选部队已驻防在该地点'}
  const check=regionDispatch(s,regionId,unitIds,true);if(!check.ok)return check
  // 不同出发地的部队分别成队，各走各的路；无论目标有无敌军，均可直接从原驻地整支调派。
  const groups=groupByOrigin(s,unitIds)
  const orders=[...groups].map(([origin,ids])=>queueMarch(s,kind,target,ids,origin,{mode,originStationed:origin!=='base'&&ids.some(id=>garrisonSite(s,id)!==null)}))
  for(const [origin,ids] of groups)if(origin!=='base')for(const id of ids)detachGarrison(s,origin,id)
  const names=[...groups.keys()].map(origin=>mapLocation(origin,s).name).join('、')
  return {ok:true,order:orders[0],orders,message:`部队已从${names}出发，正在前往${target.name}`}
}

// 驻地名单包括在本地待命的分队，以及总部尚未派出的编制，不含未编人员。
export function transferUnitsAt(s,originId){
  if(!mapRegion(originId)||regionEnemyTroops(s,originId))return []
  const local=regionLocalUnits(s,originId)
  if(s.baseVillageId==null||mapBase(s).roadId!==originId)return local
  return [...new Set([...local,...baseForces(s).units])]
}
export function startGarrisonTransfer(s,selection,originId,targetId,mode='normal'){
  const ids=Array.isArray(selection)?[...selection]:[selection]
  const origin=mapRegion(originId),target=mapRegion(targetId)
  if(!ids.length||new Set(ids).size!==ids.length)return {ok:false,message:'请选择要转移的部队，不能重复选择'}
  const local=transferUnitsAt(s,originId),selected=new Set(ids)
  if(!origin||ids.some(id=>!local.some(u=>u.id===id)))return {ok:false,message:'所选部队已离开原驻地，请重新选择'}
  if(!target||originId===targetId)return {ok:false,message:'请选择另一处村庄或据点'}
  // 全部检查通过才变更驻军，避免其中一支刚刚开始工作时其余部队先行出发。
  for(const id of ids){
    const activity=formationActivity(s,id,true)
    if(activity)return {ok:false,message:`部队${activityLabel(activity)}，请先结束当前任务`}
  }
  const stationed=ids.some(id=>garrisonSite(s,id)===originId)
  // 上级离开时，未勾选的本地待命分队转为原地驻守，避免下次同步时跟到新驻地。
  const stay=local.filter(u=>!selected.has(u.id)&&selected.has(u.splitParent)&&!formationActivity(s,u.id))
  if(stay.length){
    const retained=occupyRegion(s,originId,stay.map(u=>u.id))
    if(!retained.ok)return retained
  }
  const order=queueMarch(s,'region',target,ids,origin.id,{mode,originStationed:stationed})
  for(const id of ids)detachGarrison(s,origin.id,id)
  return {ok:true,order,message:`${ids.length} 支部队已从${origin.name}出发，前往${target.name}${regionEnemyTroops(s,targetId)>0?'交战':'驻防'}`}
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

export function startRetreatMarch(s,originRegionId,unitIds,mode='quick'){
  const roots=formationRoots(s)
  const validIds=[...new Set(unitIds)].filter(id=>roots.some(u=>u.id===id)&&!formationActivity(s,id,isBaseGarrison(s,id)))
  if(!validIds.length)return {ok:false,message:'没有可撤退的存活部队'}
  const target=findRetreatSite(s,originRegionId)
  const base=mapBase(s)
  const isBase=target.id==='base'||(s.baseVillageId!=null&&(target.id===s.baseVillageId||target.villageId===s.baseVillageId||target.roadId===base.roadId))
  const kind=isBase?'base':target.villageId?'village':'region'
  const marchDest=isBase?base:target.villageId?ALL_VILLAGES.find(v=>v.id===target.villageId)||target:target
  const order=queueMarch(s,kind,marchDest,validIds,originRegionId,{mode,retreat:true,originStationed:false})
  return {ok:true,order,target:marchDest,message:`幸存部队正撤往${marchDest.name}`}
}

// 驻军撤回总部（或分队撤回原上级所在地点）：非原地则走大地图行军动画返回，抵达总部后直接驻守总部。
export function startRecallMarch(s,originId,unitId){
  const origin=mapRegion(originId)
  if(!origin||!regionUnits(s,origin.id).some(unit=>unit.id===unitId))return {ok:false,message:'该部队不在此处驻防'}
  if(formationActivity(s,unitId,true))return {ok:false,message:'请先结束该部队正在执行的任务'}
  const result=recallToStandby(s,unitId)
  if(!result.ok)return result
  const base=mapBase(s)
  const originIsBase=origin.id===base.roadId||(s.baseVillageId!=null&&(origin.id===s.baseVillageId||origin.villageId===s.baseVillageId))
  const unit=s.formations.find(u=>u.id===unitId)
  const hasLivingParent=unit?.splitParent!==undefined&&s.formations.some(p=>p.id===unit.splitParent&&p.id!==unit.id)
  if(originIsBase&&result.destination==='base'&&!hasLivingParent){
    return {ok:true,immediate:true,destination:'base',message:'该部队已在总部驻守'}
  }
  detachGarrison(s,origin.id,unitId)
  const samePlace=result.waitingForParent||result.destination===origin.id||(result.destination==='base'&&originIsBase)
  if(samePlace){
    syncIdleBranches(s)
    return {...result,immediate:true}
  }
  const destId=result.destination
  const target=destId==='base'?base:mapLocation(destId,s)
  const kind=destId==='base'?'base':'recall'
  if(unit&&unit.splitParent!==undefined)unit.splitOrigin=origin.id
  const order=queueMarch(s,kind,{...target,id:destId},[unitId],origin.id,{originStationed:true})
  syncIdleBranches(s)
  return {ok:true,order,destination:destId,target,message:`部队正从${origin.name}撤回${target.name}`}
}

function inferLegacyOriginId(s,order){
  const start=order?.route?.[0]
  if(!start)return 'base'
  const base=mapBase(s)
  if(distance(start,base)<=5)return 'base'
  const site=OCCUPIABLE_SITES.find(item=>distance(start,item)<=5)
  return site?site.id:'base'
}

export function marchOriginInfo(s,order){
  const rawOriginId=order?.originId!==undefined&&isValidOriginId(order.originId)?order.originId:inferLegacyOriginId(s,order)
  const base=mapBase(s)
  const originSite=rawOriginId==='base'?base:(mapRegion(rawOriginId)||ALL_VILLAGES.find(v=>v.id===rawOriginId)||base)
  const originRegionId=rawOriginId==='base'?null:(originSite.regionId??originSite.id)
  const enemyOccupied=originRegionId!=null&&regionEnemyTroops(s,originRegionId)>0
  let returnKind='base',returnTargetId='base',returnTarget=base,fallbackToBase=false
  if(rawOriginId==='base'){
    returnKind='base';returnTargetId='base';returnTarget=base
  }else if(enemyOccupied){
    returnKind='base';returnTargetId='base';returnTarget=base;fallbackToBase=true
  }else if(order?.originStationed===false){
    const isBase=originSite.id===base.roadId||(s.baseVillageId!=null&&(originSite.id===s.baseVillageId||originSite.villageId===s.baseVillageId))
    if(isBase){returnKind='base';returnTargetId='base';returnTarget=base}
    else{returnKind='recall';returnTargetId=originSite.id;returnTarget=mapLocation(originSite.id,s)}
  }else{
    if(originSite.villageId!=null||ALL_VILLAGES.some(v=>v.id===rawOriginId)){
      const villageId=originSite.villageId??originSite.id
      returnKind='village';returnTargetId=villageId;returnTarget=ALL_VILLAGES.find(v=>v.id===villageId)||originSite
    }else{
      returnKind='region';returnTargetId=originSite.id;returnTarget=originSite
    }
  }
  const alreadyReturning=order?.status==='moving'&&order.kind===returnKind&&order.targetId===returnTargetId
  return {originId:rawOriginId,originName:originSite.name,originStationed:order?.originStationed!==false&&rawOriginId!=='base',enemyOccupied,fallbackToBase,returnKind,returnTargetId,returnTarget,alreadyReturning}
}

function resolveRerouteTarget(s,kind,targetId){
  if(kind==='base'){
    const base=mapBase(s)
    return {ok:true,destKind:'base',destId:'base',target:base,regionId:null,enemies:0}
  }
  if(kind==='village'){
    const village=ALL_VILLAGES.find(item=>item.id===targetId)
    if(!village)return {ok:false,message:'请选择有效的行军目标'}
    const regionId=village.regionId??village.id,enemies=regionEnemyTroops(s,regionId)
    if(enemies>0)return {ok:true,destKind:'region',destId:regionId,target:mapRegion(regionId)||village,regionId,enemies}
    return {ok:true,destKind:'village',destId:village.id,target:village,regionId,enemies:0}
  }
  if(kind==='region'){
    const site=mapRegion(targetId)
    if(!site)return {ok:false,message:'请选择有效的行军目标'}
    const enemies=regionEnemyTroops(s,site.id)
    if(site.villageId&&enemies===0){
      const village=ALL_VILLAGES.find(item=>item.id===site.villageId)||site
      return {ok:true,destKind:'village',destId:village.id,target:village,regionId:site.id,enemies:0}
    }
    return {ok:true,destKind:'region',destId:site.id,target:site,regionId:site.id,enemies}
  }
  return {ok:false,message:'请选择有效的行军目标'}
}

export function previewMarchReroute(s,orderId,kind,targetId,mode){
  const order=(s.marchingOrders||[]).find(o=>o.id===orderId)
  if(!order)return {ok:false,message:'该行军部队已抵达或不存在'}
  if(order.encounterId||order.supportId)return {ok:false,message:'部队正在参与遭遇战，请前往战况播报查看'}
  const resolved=resolveRerouteTarget(s,kind,targetId)
  if(!resolved.ok)return resolved
  const pos=marchPosition(order)
  const route=marchRouteFromPoint(pos,resolved.target)
  const eta=playerTravel(s,{...order,route,travelled:0,mode:mode??order.mode}).seconds
  const sameDest=order.status==='moving'&&(
    (resolved.destKind==='base'&&order.kind==='base')||
    (resolved.destKind!=='base'&&order.kind===resolved.destKind&&order.targetId===resolved.destId)||
    (resolved.destKind!=='base'&&resolved.regionId!=null&&marchRegionId(order)===resolved.regionId&&order.kind!=='base'&&order.kind!=='recall')
  )
  return {ok:true,order,...resolved,route,eta,sameDest}
}

export function rerouteMarch(s,orderId,kind,targetId,mode){
  const preview=previewMarchReroute(s,orderId,kind,targetId)
  if(!preview.ok)return preview
  if(preview.sameDest)return {ok:false,message:'部队当前已前往该目的地'}
  const {order,destKind,destId,target,route,enemies}=preview
  order.mode=marchMode(mode??order.mode).id
  order.kind=destKind
  order.targetId=destId
  order.route=route
  order.travelled=0
  order.status='moving'
  delete order.retreat
  delete order.waitForAll
  const message=destKind==='base'?`部队已改道返回${target.name}`:enemies>0?`部队已改道前往${target.name}准备交战`:`部队已改道前往${target.name}驻防`
  return {ok:true,order,target,message}
}

export function returnMarchToOrigin(s,orderId){
  const order=(s.marchingOrders||[]).find(o=>o.id===orderId)
  if(!order)return {ok:false,message:'该行军部队已抵达或不存在'}
  if(order.encounterId||order.supportId)return {ok:false,message:'部队正在参与遭遇战，请前往战况播报查看'}
  const info=marchOriginInfo(s,order)
  if(info.alreadyReturning)return {ok:false,message:'部队已在返回原本驻地的途中'}
  const pos=marchPosition(order)
  let newRoute
  if(!info.fallbackToBase&&distance(order.route[0],info.returnTarget)<=2){
    const back=routePrefix(order.route,order.travelled).reverse()
    if(back.length)back[back.length-1]={x:info.returnTarget.x,y:info.returnTarget.y}
    newRoute=ensureTwoPoints(back,pos,info.returnTarget)
  }else{
    newRoute=marchRouteFromPoint(pos,info.returnTarget)
  }
  order.kind=info.returnKind
  order.targetId=info.returnTargetId
  order.route=newRoute
  order.travelled=0
  order.status='moving'
  delete order.retreat
  delete order.waitForAll
  const message=info.fallbackToBase
    ?`原驻地${info.originName}已有敌军，部队已改道返回${info.returnTarget.name}`
    :info.returnKind==='base'
      ?`部队已折返，正返回${info.returnTarget.name}`
      :`部队已折返，正返回原驻地${info.returnTarget.name}`
  return {ok:true,order,target:info.returnTarget,fallbackToBase:info.fallbackToBase,message}
}

export function normalizeMarches(s,raw){
  s.marchingOrders=[]
  if(!Array.isArray(raw?.marchingOrders)||!raw.marchingOrders.length)return
  registerMapRoads()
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
    const restored={id:order.id,kind:order.kind,mode:marchMode(order.mode).id,targetId:order.targetId,unitIds:[...ids],route:restoredRoute,travelled,status:order.status}
    if(order.originId!==undefined&&isValidOriginId(order.originId))restored.originId=order.originId
    if(typeof order.originStationed==='boolean')restored.originStationed=order.originStationed
    if(order.status==='awaiting-battle'&&order.waitForAll===true)restored.waitForAll=true
    if(order.retreat===true)restored.retreat=true
    if(order.retreat&&Array.isArray(order.escapedAlerts))restored.escapedAlerts=order.escapedAlerts.filter(Number.isSafeInteger)
    used.add(order.id);s.marchingOrders.push(restored)
  }
}

export function advanceMarches(s,seconds,onlyArrivalsAt=null){
  const arrived=[]
  if(!Number.isFinite(seconds)||seconds<0)return arrived
  for(const order of [...(s.marchingOrders||[])]){
    if(order.encounterId)continue
    const regionId=marchRegionId(order)
    if(onlyArrivalsAt!==null&&(regionId!==onlyArrivalsAt||order.status!=='moving'||order.retreat||order.supportId))continue
    const length=routeLength(order.route)
    if(order.status==='moving'){
      const progress=playerTravel(s,order,seconds),next=progress.distance
      // 同帧到达与守城结算时，只提前处理赶得上的援军，其余部队仍由常规行军更新一次。
      if(onlyArrivalsAt!==null&&next<length-1e-7)continue
      recordMarchFood(s,order,progress.seconds)
      order.travelled=next
    }
    if(order.supportId){order.travelled=Math.min(order.travelled,order.supportDistance);continue}
    if(order.travelled<length-1e-7)continue
    if(order.kind==='base'||order.kind==='recall'){
      s.marchingOrders=s.marchingOrders.filter(o=>o!==order)
      const baseId=baseGarrisonSiteId(s)
      for(const id of order.unitIds){
        const unit=s.formations.find(u=>u.id===id)
        if(!unit)continue
        if(order.kind==='base'||order.targetId==='base'){
          delete unit.splitOrigin
          const hasLivingParent=unit.splitParent!==undefined&&s.formations.some(p=>p.id===unit.splitParent&&p.id!==unit.id)
          if(hasLivingParent){if(baseId!==null)unit.splitOrigin=baseId}
          else stationAtBase(s,id)
        }else unit.splitOrigin=order.targetId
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
