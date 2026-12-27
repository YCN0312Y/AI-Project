import { CampaignBattle, combatGroups } from './campaign.js'
import { formationRoots, formationName, garrisonSite, detachGarrison, settle } from './state.js'
import { formationActivity } from './base.js'
import { hungerStatus } from './logistics.js'
import { OCCUPIABLE_SITES, mapBase, mapLocation, mapRegion } from './world-map.js'
import { regionOwner, survivingEnemyUnits } from './regions.js'
import { MARCH_COLUMN_SPACING, playerTravel, recordMarchFood, RETREAT_PRIORITY, queueMarch, marchPositionAt, marchRouteFromPoint, marchTarget, nearestRoadEndpoints, routeLength } from './marching.js'
import {timeAt} from './march-time.js'
import { planEnemyMarch, raidOrigins, raidMarches, raidColumnInterception, raidSite, returnRaidTroops, RAID_TRAVEL_SECONDS, RAID_REPORT_LIMIT } from './raids.js'
import { weaponById } from './weapons.js'
import { awardDefenseCaptureLoot } from './spoils.js'

const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
const sum=units=>units.reduce((n,u)=>n+u.troops,0)
const enemyOrders=s=>[...s.raidAlerts,s.enemyOccupation,s.enemyReinforcement].filter(Boolean)
const live=new WeakMap()

export const encounterLabels={head:'正面遭遇',flank:'侧翼截击',pursuit:'尾随追击',pursued:'后队遇袭'}
export const encounterEnvironments={
  plains:{mapLabel:'平原遭遇战',envName:'平原乡道',suffix:'途经乡道'},
  village:{mapLabel:'村外遭遇战',envName:'村外道路',suffix:'村外'},
  mountain:{mapLabel:'山道遭遇战',envName:'山间道路',suffix:'山道'},
  forest:{mapLabel:'林间遭遇战',envName:'林间小道',suffix:'林道'},
  river:{mapLabel:'渡口遭遇战',envName:'渡口河岸',suffix:'渡口'},
  suburb:{mapLabel:'城郊遭遇战',envName:'城郊官道',suffix:'城郊'},
}
const closest=(point,sites)=>sites.reduce((a,b)=>!a||dist(point,b)<dist(point,a)?b:a,null)

export function encounterTerrainFor(point){
  const near=closest(point,OCCUPIABLE_SITES)
  if(!near)return {terrain:'plains',near:null,...encounterEnvironments.plains}
  const threshold=near.type==='city'?420:340
  if(dist(point,near)>threshold)return {terrain:'plains',near,...encounterEnvironments.plains}
  const terrain=near.type==='city'?'suburb':near.type
  return {terrain,near,...(encounterEnvironments[terrain]||encounterEnvironments.plains)}
}

function encounterLocationInfo(point,enemy){
  const env=encounterTerrainFor(point)
  const road=nearestRoadEndpoints(point,75)
  const fromName=road?mapLocation(road.from)?.name:mapLocation(enemy.originId)?.name
  const toName=road?mapLocation(road.to)?.name:raidSite(enemy.siteId)?.name
  const roadPlace=fromName&&toName?`${fromName}至${toName}途中`:(env.near?`${env.near.name}${env.suffix}`:'行军途中')
  const place=env.terrain==='plains'?roadPlace:`${env.near.name}${env.suffix}`
  return {...env,roadPlace,place}
}

// 按道路折点切分时间区间，长帧或加速时也检查完整轨迹。
function segments(route,start,v,seconds){
  const pieces=[]
  let d=0
  for(let i=1;i<route.length&&d<start+v*seconds;i++){
    const a=route[i-1],b=route[i],len=dist(a,b),from=(d-start)/v
    d+=len
    if(len<1e-7||d<=start)continue
    pieces.push({a,b,len,from,to:(d-start)/v,vx:(b.x-a.x)*v/len,vy:(b.y-a.y)*v/len})
  }
  return pieces
}
function at(p,t){return {x:p.a.x+p.vx*(t-p.from),y:p.a.y+p.vy*(t-p.from)}}
function cross(ax,ay,bx,by){return ax*by-ay*bx}
function pointLineDist(pt,a,b,len){return Math.abs(cross(pt.x-a.x,pt.y-a.y,b.x-a.x,b.y-a.y))/len}

// 仅在双方位于同一条道路或实际道路交叉口同时出现时触发遭遇战；隔河、隔山的平行道路不触发。
function overlap(p,q){
  const t0=Math.max(0,p.from,q.from),t1=Math.min(p.to,q.to,p.end,q.end)
  if(t1<t0)return null
  const ux=p.b.x-p.a.x,uy=p.b.y-p.a.y,wx=q.b.x-q.a.x,wy=q.b.y-q.a.y
  const detGeo=cross(ux,uy,wx,wy)
  const sinTheta=Math.abs(detGeo)/(p.len*q.len)
  if(sinTheta<0.08){
    // 近平行路段：必须真正共线在同一条道路上（垂距 <= 6px），隔河/隔山的平行道直接排除。
    const midP={x:(p.a.x+p.b.x)/2,y:(p.a.y+p.b.y)/2}
    const midQ={x:(q.a.x+q.b.x)/2,y:(q.a.y+q.b.y)/2}
    if(pointLineDist(midP,q.a,q.b,q.len)>6||pointLineDist(midQ,p.a,p.b,p.len)>6)return null
  }else{
    // 非平行路段：两条道路线段必须真正相交（含路口折点极小容差）。
    const dx=q.a.x-p.a.x,dy=q.a.y-p.a.y
    const u=cross(dx,dy,wx,wy)/detGeo,w=cross(dx,dy,ux,uy)/detGeo
    const epsP=3/p.len,epsQ=3/q.len
    if(u<-epsP||u>1+epsP||w<-epsQ||w>1+epsQ)return null
  }
  const a=at(p,t0),b=at(q,t0),rvx=p.vx-q.vx,rvy=p.vy-q.vy,rv2=rvx*rvx+rvy*rvy
  const t=rv2>1e-9?Math.max(t0,Math.min(t1,t0+((b.x-a.x)*rvx+(b.y-a.y)*rvy)/rv2)):t0
  const posP=at(p,t),posQ=at(q,t)
  return dist(posP,posQ)<=18?{t,point:{x:(posP.x+posQ.x)/2,y:(posP.y+posQ.y)/2}}:null
}
export function roadContact(player,enemy,seconds){
  if(!(seconds>0&&player.speed>0&&enemy.speed>0))return null
  const a=segments(player.route,player.travelled,player.speed,seconds)
  const b=segments(enemy.route,enemy.travelled,enemy.speed,seconds)
  let best=null
  for(const p of a)for(const q of b){
    p.end=q.end=seconds
    const hit=overlap(p,q)
    if(!hit)continue
    if(best&&hit.t>=best.t)continue
    const dot=(p.vx*q.vx+p.vy*q.vy)/(player.speed*enemy.speed)
    best={...hit,direction:dot<-.65?'head':dot<.65?'flank':player.speed>enemy.speed?'pursuit':'pursued'}
  }
  return best
}

// 联军只有碰到的那一路被拦下。出发时已经扣过兵，不再从出发据点扣第二次。
function isolateColumn(s,alert,originId){
  if(!alert.origins?.length||alert.origins.length===1)return alert
  const idx=alert.origins.findIndex(c=>c.originId===originId)
  if(idx<0)return alert
  const [column]=alert.origins.splice(idx,1)
  alert.force-=column.force;alert.sentUnits=alert.origins.flatMap(c=>c.sentUnits)
  alert.originId=alert.origins[0].originId;alert.roadColumn=true
  if(alert.origins.length===1)delete alert.origins
  const separate={id:++s.raidSerial,siteId:alert.siteId,responseSeconds:alert.responseSeconds,...column,roadColumn:true}
  if(alert.march){
    const offsets=Object.fromEntries(raidMarches({...alert,origins:[column,...raidOrigins(alert)]}).map(c=>[c.originId,c.travelled]))
    planEnemyMarch(s,separate,alert.march.mode,offsets)
    planEnemyMarch(s,alert,alert.march.mode,offsets)
  }
  s.raidAlerts.push(separate)
  return separate
}
function roster(s,ids){
  return ids.map(id=>s.formations.find(u=>u.id===id)).filter(Boolean).map(u=>({
    id:u.id,type:u.type,name:formationName(u),troops:u.troops,groups:combatGroups(u.weapons,u.troops)
  }))
}
function bindOrder(e,order,index=0){
  order.encounterId=e.id
  delete order.supportId;delete order.supportDistance
  e.orders.push(order.id)
  order.unitIds.forEach((id,i)=>{
    if(i!==index)e.column.push({id,distance:Math.abs(i-index)*MARCH_COLUMN_SPACING})
  })
  return order.unitIds[index]
}
function begin(s,hit){
  const {order,alert,originId,t,point,direction,index}=hit
  const enemy=isolateColumn(s,alert,originId)
  enemy.responseSeconds-=t
  enemy.encounterId=enemy.id
  const movement=playerTravel(s,order,t)
  order.travelled=movement.distance
  recordMarchFood(s,order,movement.seconds)
  const info=encounterLocationInfo(point,enemy)
  const seed='raid:road:'+s.villageMapSeed+':'+enemy.id+':'+(info.near?.id??'plains')
  const e={id:enemy.id,x:point.x,y:point.y,place:info.place,roadPlace:info.roadPlace,
    envName:info.envName,mapLabel:info.mapLabel,direction,terrain:info.terrain,seed,
    originId,siteId:enemy.siteId,force:enemy.force,
    enemyOrders:[enemy.id],orders:[],column:[],support:[],startedBy:order.id}
  const first=bindOrder(e,order,index)
  const taggedEnemies=enemy.sentUnits.map(u=>({...u,sourceAlertId:enemy.id}))
  const battle=new CampaignBattle(1,roster(s,[first]),taggedEnemies,s,seed,e.terrain)
  battle.encounterId=e.id;battle.regionName=e.place
  battle.deployEncounter(direction)
  battle.enemyGrenades=Math.ceil(enemy.force/10);battle.enemyGrenadesSpent=0
  live.set(e,battle);s.encounters.push(e)
  snapshot(e,battle)
  return e
}
function contacts(s,seconds,manualRaidId){
  const manualSiteId=s.raidAlerts.find(a=>a.id===manualRaidId)?.siteId
  const orders=s.marchingOrders.filter(o=>o.status==='moving'&&!o.encounterId&&!o.supportId)
  if(!orders.length)return []
  const hits=[],plans=new Map(orders.map(o=>[o,playerTravel(s,o,seconds)]))
  for(const alert of enemyOrders(s)){
    if(alert.id===manualRaidId||alert.encounterId||!alert.sentUnits?.length)continue
    for(const col of raidMarches(alert)){
      const originId=col.originId
      // 先经过的驻军检查点仍然有优先权。
      const checkpoint=alert!==s.enemyOccupation&&raidColumnInterception(s,{...alert,origins:null,originId},alert.responseSeconds-seconds,manualSiteId)
      const duration=checkpoint?alert.responseSeconds-checkpoint.responseSeconds:seconds
      const enemySpans=col.plan?.spans??[{time:0,until:RAID_TRAVEL_SECONDS,speed:routeLength(col.route)/RAID_TRAVEL_SECONDS,from:0}]
      for(const order of orders){
        // 刚脱离战场的纵队仍与敌方标记重叠，不能被同一批残兵立即拉回原战斗。
        if(order.retreat&&order.escapedAlerts?.includes(alert.id))continue
        // 在路况或天气切换的位置分段，两方第一次同时到达同一地点才交战。
        for(const ally of plans.get(order).spans)for(const foe of enemySpans){
          const start=Math.max(ally.time,foe.time-col.elapsed),end=Math.min(duration,ally.until,foe.until-col.elapsed)
          if(end<=start)continue
          const enemy={route:col.route,travelled:foe.from+(col.elapsed+start-foe.time)*foe.speed,speed:foe.speed}
          for(let index=0;index<order.unitIds.length;index++){
            const player={route:order.route,travelled:ally.from+(start-ally.time)*ally.speed-index*MARCH_COLUMN_SPACING,speed:ally.speed}
            const hit=roadContact(player,enemy,end-start)
            if(!hit||checkpoint&&start+hit.t>=duration-1e-6)continue
            if(dist(hit.point,col.route.at(-1))<20||dist(hit.point,order.route.at(-1))<20)continue
            hits.push({...hit,t:start+hit.t,order,alert,originId,index})
          }
        }
      }
    }
  }
  const started=[],used=new Set()
  for(const h of hits.sort((a,b)=>a.t-b.t)){
    const key=h.alert.id+':'+h.originId
    if(!h.order.encounterId&&!h.alert.encounterId&&!used.has(key)){
      used.add(key);started.push(begin(s,h))
    }
  }
  return started
}

// 只保存战斗中的可变数据。地形、寻路网格和共享仓库引用在读档时重建。
const savedKeys=['time','maxHp','kills','selectedUnitId','breather','contactMade','armedTroops','enemyUnitsDestroyed',
  'detachmentSequence','enemyDetachmentSequence','casualties','defeatedWeapons','ammoSpent','grenadesSpent','enemyGrenades','enemyGrenadesSpent',
  'inContact','alarm']
function snapshot(e,b){
  const snap=e.snapshot??={}
  for(const key of savedKeys){
    const val=b[key]
    if(val===undefined)delete snap[key]
    else snap[key]=val&&typeof val==='object'?{...val}:val
  }
  snap.units=b.units.map(({path,focusTarget,groups,...u})=>({...u,focus:b.enemies.indexOf(focusTarget),
    groups:groups.map(g=>({...g,weapon:g.weapon?.id??null,...(g.sidearm?{sidearm:g.sidearm.id}:{})}))}))
  snap.enemies=b.enemies.map(({path,patrol,...u})=>({...u,...(patrol?{patrol:{...patrol,points:patrol.points.map(p=>({...p})),lastSeen:patrol.lastSeen?{...patrol.lastSeen}:null}}:{})}))
}
export function encounterBattle(s,e){
  if(live.has(e))return live.get(e)
  const snap=e.snapshot
  const b=new CampaignBattle(1,[],[],s,e.seed,e.terrain)
  b.encounterId=e.id;b.regionName=e.place;b.enemyTroops=e.force
  b.garrison=true;b.encounterDirection=e.direction
  for(const key of savedKeys)if(snap[key]!==undefined)b[key]=snap[key]&&typeof snap[key]==='object'?{...snap[key]}:snap[key]
  b.enemies=snap.enemies.map(({patrol,...u})=>({...u,...(patrol?{patrol:{...patrol,points:patrol.points.map(p=>({...p})),lastSeen:patrol.lastSeen?{...patrol.lastSeen}:null}}:{})}))
  b.units=snap.units.map(({focus,groups,...u})=>({...u,focusTarget:b.enemies[focus]||null,
    groups:groups.map(g=>({...g,weapon:g.weapon==null?null:weaponById(g.weapon),...(g.sidearm?{sidearm:weaponById(g.sidearm)}:{})}))}))
  b.syncHealth()
  live.set(e,b)
  return b
}
export function normalizeEncounters(s,raw){
  s.encounters=[]
  s.encounterReports=[]
  const validPoint=u=>u&&Number.isFinite(u.x)&&Number.isFinite(u.y)
  for(const item of Array.isArray(raw?.encounters)?raw.encounters:[]){
    const terrain=item?.terrain==='city'?'suburb':item?.terrain
    const alert=enemyOrders(s).find(a=>a.id===item?.id&&!a.encounterId)
    if(!alert||!validPoint(item)||!Object.hasOwn(encounterLabels,item.direction)||!Object.hasOwn(encounterEnvironments,terrain))continue
    const snap=item.snapshot
    if(!Array.isArray(item.orders)||!Array.isArray(item.column)||!Array.isArray(item.support)||!Array.isArray(snap?.units)||!snap.units.length||!Array.isArray(snap.enemies))continue
    const orders=s.marchingOrders.filter(o=>item.orders.includes(o.id)&&!o.encounterId&&!o.supportId)
    const ids=new Set(orders.flatMap(o=>o.unitIds))
    if(!orders.length||snap.units.some(u=>!validPoint(u)||!ids.has(u.rootId)||!validPoint(u.target)||!u.fire||!Array.isArray(u.groups))||snap.enemies.some(u=>!validPoint(u)))continue
    const e=JSON.parse(JSON.stringify(item))
    const env=encounterEnvironments[terrain]
    e.terrain=terrain
    e.envName=typeof e.envName==='string'&&e.envName?e.envName:env.envName
    e.mapLabel=typeof e.mapLabel==='string'&&e.mapLabel?e.mapLabel:env.mapLabel
    e.roadPlace=typeof e.roadPlace==='string'&&e.roadPlace?e.roadPlace:e.place
    e.orders=orders.map(o=>o.id)
    e.column=e.column.filter(c=>ids.has(c?.id)&&Number.isFinite(c.distance))
    for(const order of orders)order.encounterId=e.id
    e.support=e.support.filter(op=>{
      const order=s.marchingOrders.find(o=>o.id===op?.id&&!o.encounterId&&!o.supportId)
      if(!order||!Number.isFinite(op.distance)||op.distance>routeLength(order.route)+.01)return false
      order.mode=mode
  order.supportId=e.id;order.supportDistance=op.distance
      return true
    })
    const boundIds=Array.isArray(item.enemyOrders)&&item.enemyOrders.length?item.enemyOrders:[alert.id]
    const boundAlerts=enemyOrders(s).filter(a=>boundIds.includes(a.id)&&!a.encounterId)
    if(!boundAlerts.includes(alert))boundAlerts.unshift(alert)
    e.enemyOrders=boundAlerts.map(a=>a.id)
    for(const a of boundAlerts)a.encounterId=e.id
    s.encounters.push(e)
  }
  const validOutcomes=new Set(['我方获胜','我方战败','我方撤退','敌军撤退','双方全军覆没'])
  const seenReports=new Set()
  for(const r of Array.isArray(raw?.encounterReports)?raw.encounterReports:[]){
    if(s.encounterReports.length>=RAID_REPORT_LIMIT)break
    if(!r||!Number.isSafeInteger(r.id)||seenReports.has(r.id)||typeof r.place!=='string'||!validOutcomes.has(r.outcome))continue
    seenReports.add(r.id)
    s.encounterReports.push(JSON.parse(JSON.stringify(r)))
  }
}

export function removeEncounterReport(s,id){
  const before=s.encounterReports?.length||0
  if(!before)return false
  s.encounterReports=s.encounterReports.filter(r=>r.id!==id)
  return s.encounterReports.length!==before
}
export function clearEncounterReports(s){
  if(!s.encounterReports?.length)return false
  s.encounterReports=[]
  return true
}

export function encounterStrength(s,e){
  const b=encounterBattle(s,e)
  const livingUnits=b.units.filter(u=>u.hp>0)
  const livingEnemies=b.enemies.filter(u=>u.hp>0)
  const friendly=livingUnits.reduce((n,u)=>n+Math.ceil(u.hp),0)
  const hostile=livingEnemies.reduce((n,u)=>n+Math.ceil(u.hp),0)
  const friendlyArmed=livingUnits.reduce((n,u)=>n+Math.min(Math.ceil(u.hp),(u.groups||[]).reduce((g,item)=>g+(item.weapon||item.sidearm?item.troops:0),0)),0)
  const hostileArmed=hostile
  const friendlyNames=livingUnits.map(u=>u.name)
  const hostileNames=livingEnemies.map(u=>u.name)
  return {friendly,hostile,friendlyArmed,hostileArmed,friendlyNames,hostileNames,pending:e.column.length+e.support.length}
}
function guide(b){
  for(const u of b.units){
    if(u.hp<=0||b.mortarDeployed(u))continue
    if(!b.allowAutoAdvance(u)){u.target={x:u.x,y:u.y};continue}
    const target=closest(u,b.enemies.filter(e=>e.hp>0))
    if(!target)continue
    const approach=dist(u,target)>b.attackRange(u)*.82||b.shotBlocked(u,target,'rifle')
    const goal=approach?target:u
    u.target={x:goal.x,y:goal.y}
  }
}
function arrive(s,e,b,order,index=0){
  const first=bindOrder(e,order,index)
  b.reinforce(roster(s,[first]))
}
function moveColumn(s,e,b,dt){
  const ready=[]
  e.column=e.column.filter(c=>{
    const order=s.marchingOrders.find(o=>o.unitIds.includes(c.id))
    if(!order)return false
    const start=Math.max(0,order.travelled-c.distance)
    const moved=playerTravel(s,{...order,travelled:start},dt,start+c.distance)
    // 纵队尾部可能尚未离开出发点，按所在路段的速度补齐入场间隔。
    c.distance-=moved.distance-start+Math.max(0,dt-moved.seconds)*(moved.spans.at(-1)?.speed||0)
    if(c.distance>0)return true
    ready.push(c.id);return false
  })
  if(ready.length)b.reinforce(roster(s,ready))
  b.waitingColumn=e.column.length>0
}
function escapeXFor(e){return e.direction==='pursued'?60:3340}
function checkEnemyRout(s,e,b){
  const living=b.enemies.filter(u=>u.hp>0)
  if(!living.length)return false
  if(living.every(u=>u.routing)){
    const esc=escapeXFor(e)
    return living.every(u=>esc<500?u.x<=165:u.x>=3235)
  }
  const hostile=living.reduce((n,u)=>n+Math.ceil(u.hp),0)
  const friendly=b.units.reduce((n,u)=>n+Math.ceil(Math.max(0,u.hp)),0)
  if(e.force>=40&&b.time>=6&&hostile<=Math.max(8,Math.floor(e.force*.2))&&friendly>=hostile*3&&regionOwner(s,e.originId)!=='player'){
    const esc=escapeXFor(e)
    for(const u of living){
      u.routing=true
      u.patrol={points:[{x:esc,y:u.y}],next:0,mode:'patrol',lastSeen:null}
      u.path=null
    }
  }
  return false
}
export function stepEncounter(s,e,seconds,manual=false){
  const b=encounterBattle(s,e)
  const status=hungerStatus(s)
  for(const k of ['damageMultiplier','intervalMultiplier','speedMultiplier'])b[k]=status[k]
  let enemyRetreated=false
  for(let remaining=seconds;remaining>1e-8&&!b.done;){
    const dt=Math.min(.05,remaining);remaining-=dt
    moveColumn(s,e,b,dt)
    if(!manual&&b.time>.6){
      b.guideIn=(b.guideIn||0)-dt
      if(b.guideIn<=0){guide(b);b.guideIn=.45}
    }
    b.update(dt)
    if(!b.done&&checkEnemyRout(s,e,b)){enemyRetreated=true;break}
  }
  snapshot(e,b)
  if(enemyRetreated)return finishEncounter(s,e,false,true)
  return b.done?finishEncounter(s,e):null
}

// 支援行军先到交战点，再按原路返回原驻地或原行军路线，绝不瞬移。
function splitRoute(route,d){
  let i=1,left=d
  while(i<route.length-1&&left>dist(route[i-1],route[i])){left-=dist(route[i-1],route[i]);i++}
  const p=marchPositionAt(route,d)
  return [[...route.slice(0,i),p],[p,...route.slice(i)]]
}
function routePoint(route,point,start=0,tol=8){
  let walked=0
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],len=dist(a,b)
    if(len<1e-7)continue
    const t=Math.max(0,Math.min(1,((point.x-a.x)*(b.x-a.x)+(point.y-a.y)*(b.y-a.y))/(len*len)))
    const proj={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
    const dAt=walked+t*len
    if(dAt>=start-1e-5&&dist(proj,point)<=tol)return dAt
    walked+=len
  }
  return null
}
function aidRoute(s,e,order){
  const direct=routePoint(order.route,e,order.travelled)
  if(direct!=null)return {route:order.route,distance:direct,through:true}
  const [back,ahead]=splitRoute(order.route,order.travelled)
  const start=mapLocation(order.originId,s),end=marchTarget(order,s)
  const options=[back.reverse().concat(marchRouteFromPoint(e,start).reverse().slice(1)),
    ahead.concat(marchRouteFromPoint(e,end).reverse().slice(1))]
  const path=routeLength(options[0])<routeLength(options[1])?options[0]:options[1]
  return {route:path.concat([...path].reverse().slice(1),ahead.slice(1)),distance:routeLength(path)}
}
export function supportOptions(s,e,mode='quick'){
  const choices=[]
  for(const order of s.marchingOrders){
    if(order.status!=='moving'||order.encounterId||order.supportId||order.retreat)continue
    const units=roster(s,order.unitIds),path=aidRoute(s,e,order)
    choices.push({key:'order-'+order.id,order,path,name:units.map(u=>u.name).join('、'),troops:sum(units),
      source:'行军中 · 前往'+marchTarget(order,s).name,distance:path.distance-(path.through?order.travelled:0),seconds:playerTravel(s,{...order,mode,route:path.route,travelled:path.through?order.travelled:0},Infinity,path.distance).seconds})
  }
  const routes=new Map()
  for(const unit of formationRoots(s)){
    if(formationActivity(s,unit.id,true))continue
    const origin=garrisonSite(s,unit.id)??unit.splitOrigin??'base'
    const site=mapLocation(origin,s)
    if(!routes.has(origin))routes.set(origin,marchRouteFromPoint(e,site).reverse())
    const route=routes.get(origin)
    choices.push({key:'unit-'+unit.id,id:unit.id,origin,site,route,name:formationName(unit),troops:unit.troops,source:site.name,distance:routeLength(route),
      seconds:playerTravel(s,{route,unitIds:[unit.id],travelled:0,mode}).seconds})
  }
  return choices.sort((a,b)=>a.seconds-b.seconds)
}
export function sendSupport(s,e,key,mode='quick'){
  if(!s.encounters.includes(e))return false
  const choice=supportOptions(s,e,mode).find(c=>c.key===key)
  if(!choice)return false
  let order=choice.order,path=choice.path
  if(!order){
    const {id,origin,site,route}=choice
    const stationed=garrisonSite(s,id)!=null
    const kind=stationed?'region':origin==='base'?'base':'recall'
    order=queueMarch(s,kind,site,[id],origin,{originStationed:stationed})
    if(stationed)detachGarrison(s,origin,id)
    path={route:route.concat([...route].reverse().slice(1)),distance:routeLength(route)}
  }
  if(!path.through){order.route=path.route;order.travelled=0}
  order.supportId=e.id;order.supportDistance=path.distance
  e.support.push({id:order.id,distance:path.distance,through:!!path.through})
  return true
}

function gatherSupport(s,e,seconds){
  const b=encounterBattle(s,e)
  for(const order of s.marchingOrders){
    if(order.status!=='moving'||order.encounterId||order.supportId&&order.supportId!==e.id)continue
    const d=order.supportId?order.supportDistance:routePoint(order.route,e,order.travelled,18)
    if(d==null)continue
    const movement=playerTravel(s,order,seconds,d)
    if(d>movement.distance+1e-7)continue
    recordMarchFood(s,order,movement.seconds)
    order.travelled=d
    e.support=e.support.filter(op=>op.id!==order.id)
    arrive(s,e,b,order)
  }
}
// 敌方其他据点驰援/进军纵队若途经正在交战的遭遇点，按实际抵达时间自动加入敌军战列。
function gatherEnemySupport(s,e,seconds,manualRaidId){
  const b=encounterBattle(s,e)
  for(const alert of [...enemyOrders(s)]){
    if(alert.id===manualRaidId||alert.encounterId||!alert.sentUnits?.length)continue
    for(const col of raidMarches(alert)){
      const d=routePoint(col.route,e,col.travelled,18)
      if(d==null)continue
      const dt=col.plan?timeAt(col.plan,d)-col.elapsed:(d-col.travelled)*RAID_TRAVEL_SECONDS/routeLength(col.route)
      if(dt<0||dt>seconds)continue
      const extra=isolateColumn(s,alert,col.originId)
      extra.responseSeconds=Math.max(0,extra.responseSeconds-dt)
      extra.encounterId=e.id
      e.enemyOrders??=[e.id]
      if(!e.enemyOrders.includes(extra.id))e.enemyOrders.push(extra.id)
      e.force+=extra.force
      b.enemyGrenades=(b.enemyGrenades||0)+Math.ceil(extra.force/10)
      b.reinforceEnemies(extra.sentUnits.map(u=>({...u,sourceAlertId:extra.id})))
      snapshot(e,b)
      break
    }
  }
}

function pickHavenByPriority(point,candidates){
  for(const type of RETREAT_PRIORITY){
    const matches=candidates.filter(site=>site.type===type)
    if(matches.length)return closest(point,matches)
  }
  return closest(point,candidates)
}
export function safeHaven(s,e){
  const playerSites=OCCUPIABLE_SITES.filter(p=>regionOwner(s,p.id)==='player')
  if(playerSites.length){
    const nearby=playerSites.filter(p=>dist(e,p)<=2400)
    return pickHavenByPriority(e,nearby.length?nearby:playerSites)
  }
  const neutralSites=OCCUPIABLE_SITES.filter(p=>regionOwner(s,p.id)==='neutral')
  if(neutralSites.length){
    const nearby=neutralSites.filter(p=>dist(e,p)<=2400)
    return pickHavenByPriority(e,nearby.length?nearby:neutralSites)
  }
  return mapBase(s)
}
function removeEnemyOrder(s,alert){
  if(s.enemyOccupation===alert)s.enemyOccupation=null
  else if(s.enemyReinforcement===alert)s.enemyReinforcement=null
  else s.raidAlerts=s.raidAlerts.filter(a=>a!==alert)
}
function mergeByWeapon(units){
  const groups=new Map()
  for(const u of units){
    const key=u.weapon||'rifle'
    if(groups.has(key))groups.get(key).troops+=u.troops
    else groups.set(key,{name:u.name,type:u.type,weapon:key,troops:u.troops})
  }
  return [...groups.values()]
}
function resumeEnemy(s,e,b,enemyRetreat=false){
  const bound=enemyOrders(s).filter(a=>a.encounterId===e.id)
  if(!bound.length)return
  const living=b.enemies.filter(u=>u.hp>0)
  const byAlert=new Map(bound.map(a=>[a.id,[]]))
  for(const u of living){
    const bucket=byAlert.get(u.sourceAlertId)||byAlert.get(e.id)||byAlert.get(bound[0].id)
    bucket.push({name:u.name,type:u.type,weapon:u.weapon,troops:Math.ceil(u.hp)})
  }
  for(const alert of bound){
    delete alert.encounterId
    const survivors=mergeByWeapon(byAlert.get(alert.id)||[])
    if(!survivors.length){
      removeEnemyOrder(s,alert)
      continue
    }
    if(enemyRetreat){
      returnRaidTroops(s,alert.originId,survivors)
      removeEnemyOrder(s,alert)
      continue
    }
    const position=raidMarches(alert)[0]?.travelled
    alert.force=sum(survivors);alert.sentUnits=survivors
    if(alert.march&&position!=null&&alert.responseSeconds>0)planEnemyMarch(s,alert,alert.march.mode,{[alert.originId]:position})
    alert.roadColumn=true
    delete alert.origins
  }
}
export function finishEncounter(s,e,retreat=false,enemyRetreat=false,mode='quick'){
  if(!s.encounters.includes(e))return null
  const b=encounterBattle(s,e)
  const haven=retreat?safeHaven(s,e):null
  if(retreat&&!haven)return null
  const remainingEnemies=survivingEnemyUnits(b)
  b.done=true
  b.won=enemyRetreat||(!b.enemies.length&&!b.pending&&b.hp>0)
  const result=settle(s,b)
  if(result&&result.win&&result.kills>0){
    const loot=awardDefenseCaptureLoot(s,result.kills)
    if(loot){
      result.coins+=loot.coins
      result.captureCoins=loot.coins
      result.capturedFoods=loot.foods
    }
  }
  resumeEnemy(s,e,b,enemyRetreat)
  const alive=new Set(formationRoots(s).map(u=>u.id))
  for(const order of s.marchingOrders){
    if(order.supportId===e.id){
      const op=e.support.find(o=>o.id===order.id)
      if(!op?.through){
        const [out]=splitRoute(order.route,order.travelled)
        const [,back]=splitRoute(order.route,2*order.supportDistance)
        order.route=out.reverse().concat(back.slice(1));order.travelled=0
      }
      delete order.supportId;delete order.supportDistance
    }
    if(order.encounterId!==e.id)continue
    delete order.encounterId
    order.unitIds=order.unitIds.filter(id=>alive.has(id))
    if(!order.unitIds.length)continue
    if(!result.win&&haven){
      const base=mapBase(s),home=haven.id==='base'||base.roadId===haven.id
      order.kind=home?'base':haven.villageId?'village':'region'
      order.targetId=home?'base':(haven.villageId??haven.id)
      order.retreat=true;order.travelled=0;order.mode=mode
      order.escapedAlerts=[...(e.enemyOrders||[e.id])]
      order.route=marchRouteFromPoint(e,haven)
    }
  }
  s.marchingOrders=s.marchingOrders.filter(o=>o.unitIds.length)
  const remainingCount=sum(remainingEnemies)
  const outcome=enemyRetreat?'敌军撤退':result.win?'我方获胜':!remainingCount?'双方全军覆没':retreat?'我方撤退':'我方战败'
  const enemyRetreatName=enemyRetreat?mapRegion(e.originId)?.name:null
  const report={id:e.id,place:e.place,roadPlace:e.roadPlace||e.place,envName:e.envName||encounterEnvironments[e.terrain]?.envName||'',
    mapLabel:e.mapLabel||encounterEnvironments[e.terrain]?.mapLabel||'行军遭遇战',
    x:e.x,y:e.y,direction:e.direction,outcome,force:e.force,
    deployed:b.maxHp,...(haven?{retreatTo:haven.name}:{}),...(enemyRetreatName?{enemyRetreatTo:enemyRetreatName}:{}),
    remaining:remainingCount,...result}
  s.encounters=s.encounters.filter(item=>item!==e)
  s.encounterReports.unshift(report)
  if(s.encounterReports.length>RAID_REPORT_LIMIT)s.encounterReports.length=RAID_REPORT_LIMIT
  live.delete(e)
  return report
}
export function advanceEncounters(s,seconds,manualId=null,manualRaidId=null){
  const finished=[],started=[]
  if(!(seconds>0&&Number.isFinite(seconds)))return {finished,started}
  for(const e of [...s.encounters]){
    gatherSupport(s,e,seconds)
    gatherEnemySupport(s,e,seconds,manualRaidId)
    if(e.id===manualId){snapshot(e,encounterBattle(s,e));continue}
    const report=stepEncounter(s,e,seconds)
    if(report)finished.push(report)
  }
  started.push(...contacts(s,seconds,manualRaidId))
  return {finished,started}
}
