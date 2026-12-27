import {columnSpeed,marchMode,travelPlan,timeAt,positionAt} from './march-time.js'
import {worldClock} from './world-time.js'
import {recordGateDamage,gateRepairs} from './city-gates.js'
import {ALL_VILLAGES,CITY_GARRISON_RANGES,MAP_CITIES,MAP_REGIONS,OCCUPIABLE_SITES,mapRegion} from './world-map.js'
import {CampaignBattle,combatGroups,shareCounts,MELEE_ORDERS,defaultCityDefensePositions} from './campaign.js'
import {FORMATION_TYPES,formationRoots,formationName,settle,syncIdleBranches,baseReserveTroops,BASE_RESERVE_ACTOR_ID} from './state.js'
import {buildEnemyUnitsByMix,buildEnemyUnitsByWeapons,enemyWeaponTierMix,rebalanceEnemyUnits} from './formation-types.js'
export {enemyWeaponTierMix}
import {hungerStatus,RECRUITMENT} from './logistics.js'
import {WEAPONS,weaponById} from './weapons.js'
import {activeFormationIds,assignFormations,formationActivity} from './base.js'
import {armoryUnitSite,unitVillage,villageLocalUnits,evacuateVillage,destroyArmory} from './villages.js'
import {populationRule} from './population.js'
import {availableWorkforce,taskWorkersFrom} from './workforce.js'
import {advanceMarches,roadMarch,marchPosition,routeLength,marchOrigin} from './marching.js'
import {normalizeEnemyUnits,regionEnemyTroops,regionLocalUnits,regionOwner,regionRecord,survivingEnemyUnits} from './regions.js'
import {CAPTURE_FOOD_IDS,awardDefenseCaptureLoot,grantVillageDefenseGift,sanitizeFoodMap} from './spoils.js'
import {reconcileGathering} from './gathering.js'

export const RAID_INTERVAL=300
// 仅用于识别未附行军计划的旧警报。新行军由 planEnemyMarch 计算全程耗时。
export const RAID_TRAVEL_SECONDS=12
export const RAID_COMBAT_SECONDS=45
export const RAID_RESPONSE_WINDOW=RAID_TRAVEL_SECONDS+RAID_COMBAT_SECONDS
export const RAID_ALERT_LIMIT=3
export const RAID_REPORT_LIMIT=20
export const ENEMY_OCCUPATION_INTERVAL=300
export const ENEMY_RECRUIT_INTERVAL=180
export const ENEMY_REINFORCE_INTERVAL=240
const ENEMY_REINFORCE_RADIUS=3600
const ENEMY_CITY_MIN_GARRISON=1200
const MIN_RAID_INTERVAL=60
const RAID_ENEMY_INTERVAL=.80
const AUTO_RAID_ENEMY_INTERVAL=.46
export const RAID_MIN_STRENGTH_RATIO=.8
export const RAID_COALITION_RADIUS=3600
export const RAID_COALITION_LIMIT=6
const cityFormations=()=>FORMATION_TYPES.slice(FORMATION_TYPES.findIndex(kind=>kind.id==='regiment'))
const minimumForce=site=>site.type==='city'?cityFormations()[0].min:1
const villageDefenseDuties=['farm','armory']
const regionDefenseDuties=['gathering']
const cityDefenseDuties=['armory']
const defenseDuties=site=>site.type==='village'?villageDefenseDuties:site.type==='city'?cityDefenseDuties:regionDefenseDuties
export const freshRaids=()=>({raidCombatSeconds:RAID_COMBAT_SECONDS,raidElapsed:0,raidSerial:0,raidAlerts:[],raidReports:[],enemyOccupationElapsed:0,enemyOccupation:null,enemyRecruitElapsed:0,enemyReinforceElapsed:0,enemyReinforcement:null})
export function enemyAlertStatus(s){
  const enemyCities=MAP_CITIES.filter(city=>regionEnemyTroops(s,city.id)>0).length
  const playerCities=MAP_CITIES.filter(city=>regionOwner(s,city.id)==='player').length
  const troops=s?.troops||0
  if(!enemyCities)return {level:0,label:'兵源断绝',collapsed:true,enemyCities:0,playerCities,rateMultiplier:0,capMultiplier:1}
  if(playerCities>=6||troops>=15000)return {level:4,label:'决战反扑',collapsed:false,enemyCities,playerCities,rateMultiplier:2.2,capMultiplier:1.75}
  if(playerCities>=3||troops>=5000)return {level:3,label:'总动员',collapsed:false,enemyCities,playerCities,rateMultiplier:1.75,capMultiplier:1.45}
  if(playerCities>=1||troops>=1500)return {level:2,label:'戒严备战',collapsed:false,enemyCities,playerCities,rateMultiplier:1.35,capMultiplier:1.2}
  return {level:1,label:'常态防备',collapsed:false,enemyCities,playerCities,rateMultiplier:1,capMultiplier:1}
}
const raidSites=[...ALL_VILLAGES,...MAP_REGIONS.filter(site=>!site.villageId)]
const sitesById=new Map(raidSites.map(site=>[site.id,site]))
export const raidSite=id=>sitesById.get(id)
export const raidOrigin=alert=>mapRegion(alert?.originId)
export function raidOrigins(entry){
  if(Array.isArray(entry?.origins)&&entry.origins.length){
    return entry.origins.map(item=>({originId:item.originId,origin:mapRegion(item.originId),force:item.force,sentUnits:item.sentUnits})).filter(item=>item.origin)
  }
  if(Array.isArray(entry?.originIds)&&entry.originIds.length){
    return entry.originIds.map(id=>({originId:id,origin:mapRegion(id)})).filter(item=>item.origin)
  }
  const origin=raidOrigin(entry)
  return origin?[{originId:origin.id,origin,force:entry.force,sentUnits:entry.sentUnits}]:[]
}
const raidPathCache=new Map()
function dispatchRaidTroops(s,originId,force){
  const record=regionRecord(s,originId)
  const total=record.enemies.reduce((sum,unit)=>sum+unit.troops,0)
  const sent=Math.max(0,Math.min(total,Math.floor(force)))
  const remain=total-sent
  record.enemies=remain>0?buildEnemyUnitsByMix(remain):[]
  return sent>0?buildEnemyUnitsByMix(sent):[]
}
export function returnRaidTroops(s,originId,sentUnits){
  if(!originId||regionOwner(s,originId)==='player')return
  const record=regionRecord(s,originId)
  mergeEnemyUnits(record.enemies,sentUnits)
}
function returnAlertTroops(s,alert){
  if(Array.isArray(alert?.origins)&&alert.origins.length){
    for(const item of alert.origins)returnRaidTroops(s,item.originId,item.sentUnits)
    return
  }
  returnRaidTroops(s,alert?.originId,alert?.sentUnits)
}
const resolveRaidOrigin=(s,target,engagedRegionId,leaveBehind=0)=>{
  const minimum=minimumForce(target)+leaveBehind
  let nearest=null,best=Infinity
  for(const site of OCCUPIABLE_SITES){
    if(site.id===engagedRegionId||site.id===(target.regionId||target.id)||regionEnemyTroops(s,site.id)<minimum)continue
    const distance=Math.hypot(site.x-target.x,site.y-target.y)
    if(distance<best){nearest=site;best=distance}
  }
  return nearest
}
function resolveRaidCoalition(s,target,desired,minRequired,engagedRegionId=null){
  const targetRegionId=target.regionId||target.id
  const candidates=[]
  for(const site of OCCUPIABLE_SITES){
    if(site.id===engagedRegionId||site.id===targetRegionId)continue
    const troops=regionEnemyTroops(s,site.id)
    if(troops<=0)continue
    candidates.push({site,troops,distance:Math.hypot(site.x-target.x,site.y-target.y)})
  }
  if(!candidates.length)return null
  candidates.sort((a,b)=>a.distance-b.distance)
  const radius=Math.max(RAID_COALITION_RADIUS,candidates[0].distance+1800)
  const nearby=candidates.filter(entry=>entry.distance<=radius)
  if(nearby[0].troops>=desired)return [{origin:nearby[0].site,force:desired,distance:nearby[0].distance}]
  const remaining=[...nearby],picked=[]
  let total=0
  while(total<desired&&picked.length<RAID_COALITION_LIMIT&&remaining.length){
    const slotsLeft=RAID_COALITION_LIMIT-picked.length
    const needed=desired-total
    const minNeeded=Math.max(0,minRequired-total)
    const nearestCap=remaining.slice(0,slotsLeft).reduce((sum,entry)=>sum+entry.troops,0)
    let chosenIndex=0
    if(nearestCap<minNeeded){
      const singleCover=remaining.findIndex(entry=>entry.troops>=needed)
      if(singleCover>=0)chosenIndex=singleCover
      else{
        for(let i=1;i<remaining.length;i++){
          if(remaining[i].troops>remaining[chosenIndex].troops)chosenIndex=i
        }
      }
    }
    const [entry]=remaining.splice(chosenIndex,1)
    picked.push(entry)
    total+=entry.troops
  }
  if(total<minRequired){
    if(target.type==='city'){
      const fallback=candidates.find(entry=>entry.troops>=minRequired)
      if(fallback)return [{origin:fallback.site,force:Math.min(desired,fallback.troops),distance:fallback.distance}]
    }
    return null
  }
  const commit=Math.min(desired,total)
  const shares=shareCounts(picked.map(entry=>entry.troops),commit)
  return picked
    .map((entry,index)=>({origin:entry.site,force:shares[index],distance:entry.distance}))
    .filter(entry=>entry.force>0)
    .sort((a,b)=>b.force-a.force||a.distance-b.distance)
}
const chooseSite=(sites,random)=>sites.length?sites[Math.min(sites.length-1,Math.floor(random()*sites.length))]:null
function chooseCityExpedition(s,targets,random,engagedRegionId,leaveBehind=0){
  const cities=targets.filter(site=>site.type==='city')
  if(!cities.length)return null
  const target=chooseSite(cities,random),origin=resolveRaidOrigin(s,target,engagedRegionId,leaveBehind)
  return origin?{target,origin}:null
}
export const raidApproaching=alert=>!!raidOrigin(alert)&&alert.responseSeconds>RAID_COMBAT_SECONDS+1e-8
export function raidAtSite(s,siteId){
  if(siteId==null||!Array.isArray(s?.raidAlerts))return null
  return s.raidAlerts.find(alert=>!alert.encounterId&&(alert.siteId===siteId||raidSite(alert.siteId)?.regionId===siteId))||null
}
export function raidInCombatAt(s,siteId){
  const alert=raidAtSite(s,siteId)
  return alert&&!raidApproaching(alert)?alert:null
}
function raidPathFor(targetId,originId){
  const key=`${targetId}:${originId}`
  let path=raidPathCache.get(key)
  if(!path){
    const {route,stops}=roadMarch(raidSite(targetId),originId),length=routeLength(route)
    const checkpoints=stops.map(({siteId,pointIndex})=>({
      site:raidSite(mapRegion(siteId)?.villageId??siteId),
      distance:routeLength(route.slice(0,pointIndex+1))
    }))
    path={route,length,checkpoints};raidPathCache.set(key,path)
  }
  return path
}
// 同一次来袭可能从不同据点出发，分路计算，先到的纵队等待最后一路到齐。
const raidPlans=new WeakMap()
function columnPlan(march,targetId,entry){
  let cache=raidPlans.get(march)
  if(!cache){cache=new Map();raidPlans.set(march,cache)}
  if(cache.has(entry.originId))return cache.get(entry.originId)
  const path=raidPathFor(targetId,entry.originId)
  const start=Math.min(path.length,Math.max(0,Number(march.offsets?.[entry.originId])||0))
  const plan=travelPlan(march,path.route,columnSpeed(entry.sentUnits||[],march.mode),start)
  cache.set(entry.originId,plan)
  return plan
}
export function planEnemyMarch(s,alert,mode='normal',offsets={}){
  const march={worldSeconds:s.worldSeconds||0,villageMapSeed:s.villageMapSeed||0,mode:marchMode(mode).id,offsets}
  const columns=raidOrigins(alert)
  march.duration=Math.max(0,...columns.map(entry=>columnPlan(march,alert.siteId,entry).seconds))
  alert.march=march
  alert.responseSeconds=RAID_COMBAT_SECONDS+march.duration
  return alert
}
function restoreEnemyMarch(s,alert,raw){
  if(!raidApproaching(alert))return
  const old=raw.march
  if(old&&Number.isFinite(old.worldSeconds)&&old.worldSeconds>=0&&old.worldSeconds<=Number.MAX_SAFE_INTEGER-1440&&Number.isFinite(old.duration)&&old.duration>0){
    const savedResponse=alert.responseSeconds
    planEnemyMarch({worldSeconds:old.worldSeconds,villageMapSeed:s.villageMapSeed},alert,old.mode,old.offsets)
    alert.responseSeconds=Math.min(alert.responseSeconds,savedResponse)
  }else{
    // 老档原有的倒计时仅用于推回路上位置，余下距离按新规则计算。
    const offsets=Object.fromEntries(raidMarches(alert).map(col=>[col.originId,col.travelled]))
    planEnemyMarch(s,alert,'normal',offsets)
  }
}
const elapsedTravel=alert=>alert.march.duration+RAID_COMBAT_SECONDS-alert.responseSeconds
export function raidMarches(alert){
  if(!raidApproaching(alert))return []
  return raidOrigins(alert).map(entry=>{
    const path=raidPathFor(alert.siteId,entry.originId)
    const plan=alert.march?columnPlan(alert.march,alert.siteId,entry):null
    const elapsed=plan?elapsedTravel(alert):RAID_RESPONSE_WINDOW-alert.responseSeconds
    const travelled=plan?positionAt(plan,elapsed):Math.max(0,path.length*elapsed/RAID_TRAVEL_SECONDS)
    return {originId:entry.originId,origin:entry.origin,force:entry.force,route:path.route,travelled,plan,elapsed,position:marchPosition({route:path.route,travelled})}
  })
}
export function raidMarch(alert){
  const first=raidMarches(alert)[0]
  return first?{route:first.route,position:first.position}:null
}
export function raidColumnInterception(s,alert,untilResponseSeconds=RAID_COMBAT_SECONDS,manualSiteId){
  if(!raidApproaching(alert))return null
  const origins=raidOrigins(alert)
  let best=null
  origins.forEach((entry,columnIndex)=>{
    const path=raidPathFor(alert.siteId,entry.originId)
    const plan=alert.march?columnPlan(alert.march,alert.siteId,entry):null
    for(const {site,distance} of path.checkpoints){
      if(plan&&distance<=plan.start)continue
      const responseSeconds=plan?RAID_COMBAT_SECONDS+alert.march.duration-timeAt(plan,distance):RAID_RESPONSE_WINDOW-RAID_TRAVEL_SECONDS*distance/path.length
      if(!site||responseSeconds>=alert.responseSeconds||responseSeconds+1e-8<untilResponseSeconds)continue
      if(raidDefenders(s,site).length||site.id===manualSiteId&&raidHasPresence(s,site)){
        if(!best||responseSeconds>best.responseSeconds)best={site,columnIndex,responseSeconds}
        break
      }
    }
  })
  return best
}
export function raidInterception(s,alert,untilResponseSeconds=RAID_COMBAT_SECONDS,manualSiteId){
  return raidColumnInterception(s,alert,untilResponseSeconds,manualSiteId)?.site||null
}
export const raidOutcomeLabel={won:'已击退敌袭',lost:'防守失败',undefended:'无可应敌驻军'}
export const raidReportStatus=report=>report.occupied?'失守 · 敌军占领':raidOutcomeLabel[report.outcome]
const validRaid=raid=>raid&&Number.isSafeInteger(raid.id)&&raid.id>=1&&raidSite(raid.siteId)&&Number.isInteger(raid.force)&&raid.force>=1&&raid.force<=RECRUITMENT.troopLimit
const reportCount=value=>Number.isSafeInteger(value)&&value>0?value:0
const interceptedTarget=alert=>raidSite(alert.interceptedTargetId)
const isRaidBase=(s,site)=>site.id===s.baseVillageId
function raidCanOccupy(s,alert,site){
  const owner=regionOwner(s,site.regionId||site.id)
  if(isRaidBase(s,site))return owner==='player'
  return !!(alert.occupation||site.type==='city'||interceptedTarget(alert))&&owner==='neutral'
}
function raidReport(alert,outcome,result={}){
  const {id,siteId,force}=alert
  const counts=['kills','lostTroops','coins','capturedBullets']
  const capturedWeapons=Object.fromEntries(WEAPONS.map(weapon=>[weapon.id,reportCount(result.capturedWeapons?.[weapon.id])]))
  const recoveredWeapons=Object.fromEntries(WEAPONS.map(weapon=>[weapon.id,reportCount(result.recoveredWeapons?.[weapon.id])]))
  const deploymentCounts=Number.isSafeInteger(result.deployedTroops)?{deployedTroops:reportCount(result.deployedTroops),unarmedTroops:reportCount(result.unarmedTroops)}:{}
  const origin=raidOrigin(alert)
  const origins=raidOrigins(alert)
  const originIds=origins.length>1?origins.map(item=>item.originId):null
  const intercepted=interceptedTarget(alert)
  const occupation=outcome!=='won'&&result.occupied===true?{occupied:true,enemyTroops:reportCount(result.enemyTroops),...(result.baseLost===true?{baseLost:true}:{})}:{}
  const capturedFoods=outcome==='won'?sanitizeFoodMap(result.capturedFoods,CAPTURE_FOOD_IDS):null
  const villagerGift=outcome==='won'?sanitizeFoodMap(result.villagerGift):null
  return {id,siteId,force,outcome,...(origin?{originId:origin.id}:{}),...(originIds?{originIds}:{}),...(intercepted?{interceptedTargetId:intercepted.id}:{}),...deploymentCounts,...occupation,...(capturedFoods?{capturedFoods}:{}),...(villagerGift?{villagerGift}:{}),...Object.fromEntries(counts.map(key=>[key,reportCount(result[key])])),capturedWeapons,recoveredWeapons}
}
export function clearRaidReports(s){
  if(!s.raidReports?.length)return false
  s.raidReports=[]
  return true
}
export function removeRaidReport(s,id){
  const before=s.raidReports?.length||0
  if(!before)return false
  s.raidReports=s.raidReports.filter(report=>report.id!==id)
  return s.raidReports.length!==before
}
const factoryWorkersAt=(s,villageId)=>Object.values(s.armoryTasks).filter(task=>task.villageId===villageId)
// 只在当前这次统计中复用驻军索引。驻军记录存的是根编制 ID，分队另查原驻地。
function baseStandbyIds(s){
  const stationed=new Set()
  for(const ids of Object.values(s.garrisons))for(const id of ids)stationed.add(id)
  for(const record of Object.values(s.mapRegions))for(const id of record.garrisonIds||[])stationed.add(id)
  return new Set(formationRoots(s).filter(unit=>!stationed.has(unit.id)&&
    (unit.splitOrigin===undefined||marchOrigin(s,unit.id)==='base')).map(unit=>unit.id))
}
const raidLocalUnits=(s,site,standby=isRaidBase(s,site)?baseStandbyIds(s):null)=>{
  const factoryIds=new Set(factoryWorkersAt(s,site.id).flatMap(task=>task.unitIds))
  if(site.type==='village'){
    if(s.mapRegions[site.regionId||site.id]?.enemies.length)return []
    const base=isRaidBase(s,site)
    if(!base&&!s.garrisons[site.id]?.length&&!factoryIds.size)return []
    const local=villageLocalUnits(s,site.id)
    const localIds=new Set(local.map(unit=>unit.id))
    return [...local,...formationRoots(s).filter(unit=>!localIds.has(unit.id)&&(factoryIds.has(unit.id)||standby?.has(unit.id)))]
  }
  const record=s.mapRegions[site.id]
  if(!record||record.enemies.length)return []
  const local=regionLocalUnits(s,site.id)
  const localIds=new Set(local.map(unit=>unit.id))
  return [...local,...formationRoots(s).filter(unit=>!localIds.has(unit.id)&&(factoryIds.has(unit.id)||standby?.has(unit.id)))]
}
const raidHasPresence=(s,site)=>raidLocalUnits(s,site).length>0||isRaidBase(s,site)&&baseReserveTroops(s)>0
export function normalizeRaids(s,raw){
  Object.assign(s,freshRaids())
  // 旧存档抵达后只剩 8 秒。只延长交战阶段，行军中的敌人保持路上位置。
  const previous=Number.isFinite(raw?.raidCombatSeconds)?raw.raidCombatSeconds:8
  const restoreTime=(order,min=0)=>Number.isFinite(order.responseSeconds)
    ?Math.max(min,Math.min(order.march?Infinity:RAID_RESPONSE_WINDOW,order.responseSeconds+(RAID_COMBAT_SECONDS-previous)))
    :RAID_RESPONSE_WINDOW
  if(Number.isFinite(raw?.raidElapsed))s.raidElapsed=Math.max(0,Math.min(RAID_INTERVAL,raw.raidElapsed))
  if(Number.isFinite(raw?.enemyOccupationElapsed))s.enemyOccupationElapsed=Math.max(0,Math.min(ENEMY_OCCUPATION_INTERVAL,raw.enemyOccupationElapsed))
  if(Number.isFinite(raw?.enemyRecruitElapsed))s.enemyRecruitElapsed=Math.max(0,Math.min(ENEMY_RECRUIT_INTERVAL,raw.enemyRecruitElapsed))
  if(Number.isFinite(raw?.enemyReinforceElapsed))s.enemyReinforceElapsed=Math.max(0,Math.min(ENEMY_REINFORCE_INTERVAL,raw.enemyReinforceElapsed))
  if(Number.isSafeInteger(raw?.raidSerial)&&raw.raidSerial>=0)s.raidSerial=raw.raidSerial
  const ids=new Set(),locations=new Set(),directTargets=new Set()
  for(const alert of Array.isArray(raw?.raidAlerts)?raw.raidAlerts:[]){
    if(s.raidAlerts.length>=RAID_ALERT_LIMIT&&!alert?.roadColumn&&!alert?.encounterId)continue
    if(!validRaid(alert)||ids.has(alert.id))continue
    ids.add(alert.id)
    s.raidSerial=Math.max(s.raidSerial,alert.id)
    const responseSeconds=restoreTime(alert)
    const target=raidSite(alert.siteId),targetRegionId=target.regionId||target.id,savedOrigin=raidOrigin(alert)
    let normalizedOrigins=null
    if(Array.isArray(alert.origins)&&alert.origins.length>1){
      const seenOrigins=new Set(),validOrigins=[]
      let sumForce=0,allValid=true
      for(const item of alert.origins){
        const o=mapRegion(item?.originId)
        if(!o||o.id===targetRegionId||seenOrigins.has(o.id)||!Number.isInteger(item?.force)||item.force<1){allValid=false;break}
        const units=normalizeEnemyUnits(item.sentUnits)
        if(units.reduce((sum,unit)=>sum+unit.troops,0)!==item.force){allValid=false;break}
        seenOrigins.add(o.id);sumForce+=item.force
        validOrigins.push({originId:o.id,force:item.force,sentUnits:units})
      }
      if(allValid&&sumForce===alert.force)normalizedOrigins=validOrigins
    }
    const origin=normalizedOrigins?mapRegion(normalizedOrigins[0].originId):savedOrigin&&savedOrigin.id!==targetRegionId?savedOrigin:resolveRaidOrigin(s,target)
    const sentUnits=normalizedOrigins?normalizedOrigins.flatMap(item=>item.sentUnits):normalizeEnemyUnits(alert.sentUnits)
    const dispatched=!!normalizedOrigins||(!!savedOrigin&&savedOrigin===origin&&sentUnits.reduce((sum,unit)=>sum+unit.troops,0)===alert.force)
    const occupation=alert.occupation===true&&dispatched
    const originalTarget=dispatched?interceptedTarget(alert):null
    const roadColumn=alert.roadColumn===true&&dispatched
    const held=dispatched&&Number.isSafeInteger(alert.encounterId)&&Array.isArray(raw.encounters)&&raw.encounters.some(e=>e?.id===alert.encounterId)
    const minimum=originalTarget||roadColumn?1:minimumForce(target)
    const canOccupy=dispatched&&raidCanOccupy(s,alert,target)
    if(!held&&(!originalTarget&&!roadColumn&&directTargets.has(target.id)||alert.force<minimum||!raidHasPresence(s,target)&&!canOccupy)){
      if(dispatched)returnAlertTroops(s,normalizedOrigins?{origins:normalizedOrigins}:{originId:origin.id,sentUnits})
      continue
    }
    if(!origin)continue
    const force=dispatched?alert.force:Math.min(alert.force,regionEnemyTroops(s,origin.id))
    if(force<minimum)continue
    locations.add(alert.siteId)
    if(!originalTarget)directTargets.add(alert.siteId)
    const meleeOrder=MELEE_ORDERS.some(o=>o.id===alert.meleeOrder)?{meleeOrder:alert.meleeOrder}:{}
    const finalResponse=originalTarget?Math.min(RAID_COMBAT_SECONDS,responseSeconds):responseSeconds
    const liveSnap=finalResponse<=RAID_COMBAT_SECONDS+1e-8&&isValidRaidLive(alert.live)?{live:JSON.parse(JSON.stringify(alert.live))}:{}
    s.raidAlerts.push({id:alert.id,siteId:alert.siteId,force,...meleeOrder,...(roadColumn?{roadColumn:true}:{}),responseSeconds:finalResponse,originId:origin.id,sentUnits:dispatched?sentUnits:dispatchRaidTroops(s,origin.id,force),...(normalizedOrigins?{origins:normalizedOrigins}:{}),...(occupation?{occupation:true}:{}),...(originalTarget?{interceptedTargetId:originalTarget.id}:{}),...liveSnap})
    restoreEnemyMarch(s,s.raidAlerts.at(-1),alert)
  }
  const order=raw?.enemyOccupation,origin=raidOrigin(order)
  if(origin&&validRaid(order)&&!ids.has(order.id)&&!locations.has(order.siteId)){
    const target=raidSite(order.siteId),sentUnits=normalizeEnemyUnits(order.sentUnits)
    if(origin.id!==(target.regionId||target.id)&&sentUnits.reduce((sum,unit)=>sum+unit.troops,0)===order.force){
      ids.add(order.id);s.raidSerial=Math.max(s.raidSerial,order.id)
      if(!order.roadColumn&&order.force<minimumForce(target))returnRaidTroops(s,origin.id,sentUnits)
      else{
        const responseSeconds=restoreTime(order,RAID_COMBAT_SECONDS)
        s.enemyOccupation={id:order.id,siteId:order.siteId,originId:origin.id,force:order.force,responseSeconds,sentUnits,...(order.roadColumn?{roadColumn:true}:{})}
        restoreEnemyMarch(s,s.enemyOccupation,order)
      }
    }
  }
  const reinforce=raw?.enemyReinforcement,reinforceOrigin=raidOrigin(reinforce)
  if(reinforceOrigin&&validRaid(reinforce)&&!ids.has(reinforce.id)){
    const target=raidSite(reinforce.siteId),sentUnits=normalizeEnemyUnits(reinforce.sentUnits)
    if(reinforceOrigin.id!==(target.regionId||target.id)&&sentUnits.reduce((sum,unit)=>sum+unit.troops,0)===reinforce.force){
      ids.add(reinforce.id);s.raidSerial=Math.max(s.raidSerial,reinforce.id)
      const responseSeconds=restoreTime(reinforce,RAID_COMBAT_SECONDS)
      s.enemyReinforcement={id:reinforce.id,siteId:reinforce.siteId,originId:reinforceOrigin.id,force:reinforce.force,responseSeconds,sentUnits,reinforcement:true}
      restoreEnemyMarch(s,s.enemyReinforcement,reinforce)
    }
  }
  for(const report of Array.isArray(raw?.raidReports)?raw.raidReports:[]){
    if(s.raidReports.length>=RAID_REPORT_LIMIT)break
    if(!validRaid(report)||ids.has(report.id)||!Object.hasOwn(raidOutcomeLabel,report.outcome))continue
    ids.add(report.id);s.raidSerial=Math.max(s.raidSerial,report.id)
    s.raidReports.push(raidReport(report,report.outcome,report))
  }
}
function garrisonedRaidSites(s){
  const splitLocations=new Set(s.formations.map(unit=>unit.splitOrigin))
  return raidSites.filter(site=>{
    const record=s.mapRegions[site.regionId||site.id]
    if(record?.enemies.length)return false
    if(isRaidBase(s,site))return raidDefenders(s,site).length>0
    return site.type==='village'?s.garrisons[site.id]?.length||factoryWorkersAt(s,site.id).length:record?.garrisonIds.length||splitLocations.has(site.id)
  })
}
export function launchRaid(s,{random=Math.random,engagedRegionId=null,targetId=null}={}){
  if(s.raidAlerts.length>=RAID_ALERT_LIMIT)return {ok:false,reason:'limit',alert:null}
  const garrisonedSites=garrisonedRaidSites(s)
  if(!garrisonedSites.length)return {ok:false,reason:'no-garrison',alert:null}
  const occupied=new Set(s.raidAlerts.map(alert=>alert.siteId))
  if(s.enemyOccupation)occupied.add(s.enemyOccupation.siteId)
  let targets=garrisonedSites.filter(site=>!occupied.has(site.id))
  if(targetId!=null){
    const picked=targets.find(site=>site.id===targetId||(site.regionId||site.id)===targetId)
    if(!picked){
      const hasSite=garrisonedSites.some(site=>site.id===targetId||(site.regionId||site.id)===targetId)
      return {ok:false,reason:hasSite?'busy':'no-garrison',alert:null}
    }
    targets=[picked]
  }
  if(!targets.length)return {ok:false,reason:'busy',alert:null}
  const pools=[targets.filter(site=>site.type==='city'),targets.filter(site=>site.type!=='city')]
  let chosenTarget=null,chosenPlan=null
  for(const pool of pools){
    if(!pool.length)continue
    const start=Math.min(pool.length-1,Math.floor(random()*pool.length))
    for(let offset=0;offset<pool.length;offset++){
      const candidate=pool[(start+offset)%pool.length]
      const defenders=raidDefenders(s,candidate).reduce((total,unit)=>total+unit.troops,0)||raidLocalUnits(s,candidate).reduce((total,unit)=>total+unit.troops,0)
      if(!defenders)continue
      const desired=Math.min(RECRUITMENT.troopLimit,Math.max(minimumForce(candidate),Math.round(defenders*(.9+.2*random()))))
      const minRequired=Math.min(desired,Math.max(minimumForce(candidate),Math.ceil(defenders*RAID_MIN_STRENGTH_RATIO)))
      const plan=resolveRaidCoalition(s,candidate,desired,minRequired,engagedRegionId)
      if(plan){chosenTarget=candidate;chosenPlan=plan;break}
    }
    if(chosenPlan)break
  }
  if(!chosenTarget||!chosenPlan)return {ok:false,reason:'insufficient-enemy',alert:null}
  const dispatchedOrigins=chosenPlan.map(item=>({originId:item.origin.id,force:item.force,sentUnits:dispatchRaidTroops(s,item.origin.id,item.force)}))
  const force=dispatchedOrigins.reduce((sum,item)=>sum+item.force,0)
  const sentUnits=dispatchedOrigins.flatMap(item=>item.sentUnits)
  const alert={id:++s.raidSerial,siteId:chosenTarget.id,originId:dispatchedOrigins[0].originId,force,sentUnits,...(dispatchedOrigins.length>1?{origins:dispatchedOrigins}:{})}
  planEnemyMarch(s,alert,random()<.35?'quick':'normal')
  s.raidElapsed=0;s.raidAlerts.push(alert)
  return {ok:true,reason:null,alert}
}
export function advanceRaids(s,seconds,random=Math.random,manualRaidId=null,engagedRegionId=null){
  const result={alert:null,intercepted:[],changed:false,due:[]}
  if(!Number.isFinite(seconds)||seconds<=0)return result
  const fighting=manualRaidId?activeFormationIds(s,'battle'):[]
  const manualSiteId=s.raidAlerts.find(alert=>alert.id===manualRaidId)?.siteId
  for(const alert of [...s.raidAlerts]){
    if(alert.id===manualRaidId||alert.encounterId)continue
    const site=raidSite(alert.siteId)
    let nextResponse=Math.max(0,alert.responseSeconds-seconds)
    let interceptedWhole=false
    const splitBySite=new Map()
    for(;;){
      const hit=raidColumnInterception(s,alert,nextResponse,manualSiteId)
      if(!hit)break
      if(!alert.origins||alert.origins.length<=1){
        delete alert.march
        alert.interceptedTargetId=site.id
        alert.siteId=hit.site.id
        alert.responseSeconds=RAID_COMBAT_SECONDS
        result.intercepted.push(alert);result.changed=true
        interceptedWhole=true
        break
      }
      const [col]=alert.origins.splice(hit.columnIndex,1)
      alert.force-=col.force
      alert.sentUnits=alert.origins.flatMap(item=>item.sentUnits)
      alert.originId=alert.origins[0].originId
      if(alert.origins.length===1)delete alert.origins
      const existingSplit=splitBySite.get(hit.site.id)
      if(existingSplit){
        if(!existingSplit.origins)existingSplit.origins=[{originId:existingSplit.originId,force:existingSplit.force,sentUnits:[...existingSplit.sentUnits]}]
        existingSplit.origins.push(col)
        existingSplit.force+=col.force
        existingSplit.sentUnits=[...existingSplit.sentUnits,...col.sentUnits]
      }else if(s.raidAlerts.length<RAID_ALERT_LIMIT){
        const subAlert={id:++s.raidSerial,siteId:hit.site.id,originId:col.originId,force:col.force,responseSeconds:RAID_COMBAT_SECONDS,sentUnits:col.sentUnits,interceptedTargetId:site.id}
        s.raidAlerts.push(subAlert)
        result.intercepted.push(subAlert)
        splitBySite.set(hit.site.id,subAlert)
      }else{
        returnRaidTroops(s,col.originId,col.sentUnits)
      }
      result.changed=true
    }
    if(interceptedWhole)continue
    if(alert.march&&splitBySite.size){
      planEnemyMarch(s,alert,alert.march.mode,Object.fromEntries(raidMarches(alert).map(c=>[c.originId,c.travelled])))
      nextResponse=Math.max(0,alert.responseSeconds-seconds)
    }
    if(site.id===manualSiteId)continue
    if(nextResponse<=RAID_COMBAT_SECONDS+1e-8)delete alert.march
    if(!raidHasPresence(s,site)){
      if(raidCanOccupy(s,alert,site)){
        alert.responseSeconds=nextResponse
        if(!raidApproaching(alert))result.due.push(alert.id)
        continue
      }
      if(engagedRegionId!=null&&raidOrigins(alert).some(item=>item.originId===engagedRegionId))continue
      returnAlertTroops(s,alert)
      s.raidAlerts=s.raidAlerts.filter(entry=>entry.id!==alert.id);result.changed=true;continue
    }
    const shared=site.type==='village'&&fighting.some(id=>unitVillage(s,id)===site.id||factoryWorkersAt(s,site.id).some(task=>task.unitIds.includes(id)))
    if(nextResponse<=1e-8&&!shared){
      if(s.marchingOrders.length)advanceMarches(s,alert.responseSeconds,site.regionId??site.id)
      result.due.push(alert.id)
    }
    alert.responseSeconds=nextResponse
  }
  if(s.raidAlerts.length>=RAID_ALERT_LIMIT)return result
  const garrisonedSites=garrisonedRaidSites(s)
  if(!garrisonedSites.length){s.raidElapsed=0;return result}
  const interval=Math.max(MIN_RAID_INTERVAL,Math.round(RAID_INTERVAL/(1+(garrisonedSites.length-1)*.25)))
  s.raidElapsed=Math.min(interval,s.raidElapsed+seconds)
  if(s.raidElapsed<interval)return result
  const launched=launchRaid(s,{random,engagedRegionId})
  if(!launched.ok){s.raidElapsed=0;return result}
  result.alert=launched.alert;result.changed=true
  return result
}
export function advanceEnemyOccupation(s,seconds,random=Math.random,engagedRegionId=null){
  if(!Number.isFinite(seconds)||seconds<=0)return null
  s.enemyOccupationElapsed=Math.min(ENEMY_OCCUPATION_INTERVAL,s.enemyOccupationElapsed+seconds)
  const order=s.enemyOccupation
  if(order?.encounterId)return null
  if(order){
    order.responseSeconds=Math.max(RAID_COMBAT_SECONDS,order.responseSeconds-seconds)
    if(raidApproaching(order))return null
    delete order.march
    const site=raidSite(order.siteId),regionId=site.regionId||site.id
    if(regionId===engagedRegionId)return null
    const owner=regionOwner(s,regionId)
    if(owner==='enemy'||isRaidBase(s,site)){
      if(order.originId===engagedRegionId)return null
      returnRaidTroops(s,order.originId,order.sentUnits)
      s.enemyOccupation=null
      return {canceled:true}
    }
    if(owner==='player'||raidLocalUnits(s,site).length){
      if(s.raidAlerts.length>=RAID_ALERT_LIMIT)return null
      order.occupation=true
      s.raidAlerts.push(order)
      s.enemyOccupation=null
      return {alert:order}
    }
    captureRaidSite(s,site,occupationUnits(order))
    s.enemyOccupation=null
    return {occupied:order}
  }

  if(s.enemyOccupationElapsed<ENEMY_OCCUPATION_INTERVAL)return null
  s.enemyOccupationElapsed=0
  const occupied=new Set(s.raidAlerts.map(alert=>alert.siteId))
  const targets=raidSites.filter(site=>!occupied.has(site.id)&&regionOwner(s,site.regionId||site.id)==='neutral'&&!raidLocalUnits(s,site).length)
  if(!targets.length)return null
  const city=chooseCityExpedition(s,targets,random,engagedRegionId,1)
  if(city)return dispatchOccupation(s,city.origin,city.target)
  const ordinary=targets.filter(site=>site.type!=='city')
  if(!ordinary.length)return null
  const origins=OCCUPIABLE_SITES.filter(site=>site.id!==engagedRegionId&&regionEnemyTroops(s,site.id)>1)
  if(!origins.length)return null
  const origin=chooseSite(origins,random)
  const target=ordinary.reduce((nearest,site)=>Math.hypot(site.x-origin.x,site.y-origin.y)<Math.hypot(nearest.x-origin.x,nearest.y-origin.y)?site:nearest)
  return dispatchOccupation(s,origin,target)
}
function dispatchOccupation(s,origin,target){
  const quarter=Math.floor(regionEnemyTroops(s,origin.id)/4)
  const limit=target.type==='city'
    ?(CITY_GARRISON_RANGES[target.size]?.max??RECRUITMENT.troopLimit)
    :origin.type==='city'?Math.max(150,(target.enemyTroops||60)*3):RECRUITMENT.troopLimit
  const force=Math.min(RECRUITMENT.troopLimit,Math.max(minimumForce(target),Math.min(limit,quarter)))
  const sentUnits=dispatchRaidTroops(s,origin.id,force)
  s.enemyOccupation={id:++s.raidSerial,siteId:target.id,originId:origin.id,force,sentUnits}
  planEnemyMarch(s,s.enemyOccupation)
  return {dispatched:s.enemyOccupation}
}
const tierMin=id=>FORMATION_TYPES.find(kind=>kind.id===id).min
function mergeEnemyUnits(targetList,incoming){
  const total=[...(targetList||[]),...(incoming||[])].reduce((sum,unit)=>sum+Math.max(0,Math.floor(unit?.troops||0)),0)
  const rebuilt=total>0?buildEnemyUnitsByMix(total):[]
  targetList.splice(0,targetList.length,...rebuilt)
}
function buildWeaponMixUnits(force){
  // 严格按该路敌军的实际总兵力编制配装，不再借高警戒越级刷出稀有武器。
  return buildEnemyUnitsByMix(force)
}
function addEnemyRecruits(record,site,gain){
  const current=record.enemies.reduce((sum,unit)=>sum+unit.troops,0)
  const nextTotal=current+gain
  if(nextTotal<=0)return
  const rebuilt=buildEnemyUnitsByMix(nextTotal)
  record.enemies.splice(0,record.enemies.length,...rebuilt)
}
export function advanceEnemyGrowth(s,seconds,random=Math.random,manualRaidId=null,engagedRegionId=null){
  const out={recruited:0,reinforced:null,arrived:null,intercepted:null,alert:null,changed:false}
  if(!Number.isFinite(seconds)||seconds<=0)return out
  const manualSiteId=s.raidAlerts.find(alert=>alert.id===manualRaidId)?.siteId
  const order=s.enemyReinforcement
  if(order&&!order.encounterId){
    const nextResponse=Math.max(RAID_COMBAT_SECONDS,order.responseSeconds-seconds)
    const hit=raidColumnInterception(s,order,nextResponse,manualSiteId)
    if(hit){
      s.enemyReinforcement=null
      if(s.raidAlerts.length<RAID_ALERT_LIMIT){
        const intercepted={id:order.id,siteId:hit.site.id,originId:order.originId,force:order.force,responseSeconds:RAID_COMBAT_SECONDS,sentUnits:order.sentUnits,interceptedTargetId:order.siteId}
        s.raidAlerts.push(intercepted)
        out.intercepted=intercepted
      }else if(order.originId!==engagedRegionId){
        returnRaidTroops(s,order.originId,order.sentUnits)
      }
      out.changed=true
    }else{
      order.responseSeconds=nextResponse
      if(!raidApproaching(order)){
        delete order.march
        const site=raidSite(order.siteId),regionId=site.regionId||site.id
        if(regionId!==engagedRegionId){
          const owner=regionOwner(s,regionId)
          if(owner==='enemy'){
            mergeEnemyUnits(regionRecord(s,regionId).enemies,order.sentUnits)
            s.enemyReinforcement=null;out.arrived=order;out.changed=true
          }else if(owner==='player'||raidLocalUnits(s,site).length){
            if(s.raidAlerts.length<RAID_ALERT_LIMIT){
              const converted={id:order.id,siteId:order.siteId,originId:order.originId,force:order.force,responseSeconds:RAID_COMBAT_SECONDS,sentUnits:order.sentUnits,occupation:true}
              s.raidAlerts.push(converted)
              s.enemyReinforcement=null;out.alert=converted;out.changed=true
            }else if(order.originId!==engagedRegionId){
              returnRaidTroops(s,order.originId,order.sentUnits)
              s.enemyReinforcement=null;out.changed=true
            }
          }else{
            captureRaidSite(s,site,occupationUnits(order))
            s.enemyReinforcement=null;out.arrived=order;out.changed=true
          }
        }
      }
    }
  }
  const status=enemyAlertStatus(s)
  if(status.collapsed){
    s.enemyRecruitElapsed=0;s.enemyReinforceElapsed=0
    return out
  }
  const busySites=new Set([engagedRegionId,s.enemyOccupation?.siteId,s.enemyOccupation?.originId,s.enemyReinforcement?.siteId,s.enemyReinforcement?.originId].filter(Boolean))
  for(const alert of s.raidAlerts){
    busySites.add(alert.siteId);busySites.add(raidSite(alert.siteId)?.regionId||alert.siteId)
    for(const item of raidOrigins(alert))busySites.add(item.originId)
  }
  const recruitInterval=Math.max(60,Math.round(ENEMY_RECRUIT_INTERVAL/status.rateMultiplier))
  s.enemyRecruitElapsed=Math.min(recruitInterval,s.enemyRecruitElapsed+seconds)
  if(s.enemyRecruitElapsed>=recruitInterval){
    s.enemyRecruitElapsed=0
    for(const site of OCCUPIABLE_SITES){
      if(site.type!=='city'&&site.type!=='village')continue
      if(busySites.has(site.id)||site.villageId&&busySites.has(site.villageId))continue
      const current=regionEnemyTroops(s,site.id)
      if(current<=0)continue
      let cap,gain
      if(site.type==='city'){
        const range=CITY_GARRISON_RANGES[site.size]
        const tierMax=range?range.max:RECRUITMENT.troopLimit
        const baseCap=range?Math.max(site.enemyTroops*1.15,range.startMax):Math.max(site.enemyTroops||2000,3000)
        cap=Math.min(RECRUITMENT.troopLimit,tierMax,Math.round(baseCap*status.capMultiplier))
        gain=Math.max(120,Math.round((site.enemyTroops||2000)*.04*status.rateMultiplier))
      }else{
        const rule=populationRule(site.villageId)
        cap=Math.min(RECRUITMENT.troopLimit,Math.round(Math.max(120,(site.enemyTroops||60)*2.5)*status.capMultiplier))
        gain=Math.max(12,Math.round((12+(rule?.cap||200)*.03)*status.rateMultiplier))
      }
      const add=Math.min(gain,Math.max(0,cap-current))
      if(add>0){
        addEnemyRecruits(regionRecord(s,site.id),site,add)
        out.recruited+=add;out.changed=true
      }
    }
  }
  if(!s.enemyReinforcement){
    const reinforceInterval=Math.max(90,Math.round(ENEMY_REINFORCE_INTERVAL/status.rateMultiplier))
    s.enemyReinforceElapsed=Math.min(reinforceInterval,s.enemyReinforceElapsed+seconds)
    if(s.enemyReinforceElapsed>=reinforceInterval){
      s.enemyReinforceElapsed=0
      const donors=MAP_CITIES.filter(city=>!busySites.has(city.id)&&regionEnemyTroops(s,city.id)>=ENEMY_CITY_MIN_GARRISON+80)
      if(donors.length){
        const playerSites=raidSites.filter(site=>regionOwner(s,site.regionId||site.id)==='player')
        const distToPlayer=site=>playerSites.length?Math.min(...playerSites.map(p=>Math.hypot(site.x-p.x,site.y-p.y))):0
        let best=null
        for(const city of donors){
          const surplus=regionEnemyTroops(s,city.id)-ENEMY_CITY_MIN_GARRISON
          for(const site of OCCUPIABLE_SITES){
            if(site.type==='city'||busySites.has(site.id)||site.villageId&&busySites.has(site.villageId))continue
            const current=regionEnemyTroops(s,site.id)
            if(current<=0)continue
            const dist=Math.hypot(site.x-city.x,site.y-city.y)
            if(dist>ENEMY_REINFORCE_RADIUS)continue
            const cap=Math.round(Math.max(120,(site.enemyTroops||60)*3)*status.capMultiplier)
            const deficit=cap-current
            if(deficit<40)continue
            const frontDist=distToPlayer(site)
            const score=deficit*3-frontDist*.12-dist*.05+surplus*.01
            if(!best||score>best.score)best={city,site,deficit,surplus,score}
          }
        }
        if(best){
          const force=Math.min(best.deficit,best.surplus,Math.max(80,Math.round(140*status.rateMultiplier)))
          dispatchRaidTroops(s,best.city.id,force)
          const sentUnits=buildWeaponMixUnits(force)
          const targetId=best.site.villageId??best.site.id
          s.enemyReinforcement={id:++s.raidSerial,siteId:targetId,originId:best.city.id,force,sentUnits,reinforcement:true}
          planEnemyMarch(s,s.enemyReinforcement,'quick')
          out.reinforced=s.enemyReinforcement;out.changed=true
        }
      }
    }
  }
  return out
}
export function raidDeployment(s,id){
  const alert=s.raidAlerts.find(alert=>alert.id===id),site=raidSite(alert?.siteId)
  if(alert?.encounterId)return {ok:false,message:'敌军已在途中被拦截'}
  if(!site)return {ok:false,message:'这条驻地警报已处理'}
  const units=raidDefenders(s,site)
  const troops=units.reduce((total,unit)=>total+unit.troops,0)
  const unarmedTroops=units.reduce((total,unit)=>total+unit.groups.reduce((sum,group)=>sum+(group.weapon===null?group.troops:0),0),0)
  return {ok:!!units.length,site,alert,units,troops,unarmedTroops,message:'驻地暂无可出战人员'}
}
export function raidDefenders(s,site){
  const units=[]
  const allowed=defenseDuties(site)
  const base=isRaidBase(s,site)&&regionOwner(s,site.regionId||site.id)==='player'
  const standby=isRaidBase(s,site)?baseStandbyIds(s):null
  for(const unit of raidLocalUnits(s,site,standby)){
    const activity=formationActivity(s,unit.id,true)
    if(activity&&!allowed.includes(activity))continue
    const local=base&&standby.has(unit.id)||armoryUnitSite(s,unit.id)===site.id
    const standing=local?availableWorkforce(s,unit.id):0
    const inventory=combatGroups(unit.weapons,unit.troops)
    const groups=[]
    let unassigned=unit.troops
    for(const [key,task] of Object.entries(s.armoryTasks)){
      const workers=Math.min(unassigned,taskWorkersFrom(task,unit.id,unit))
      if(!workers)continue
      const shares=shareCounts(inventory.map(group=>group.troops),workers)
      unassigned-=workers
      inventory.forEach((group,i)=>{
        if(shares[i]&&task.villageId===site.id)groups.push({...group,troops:shares[i],production:key})
        group.troops-=shares[i]
      })
    }
    if(standing){
      const shares=shareCounts(inventory.map(group=>group.troops),Math.min(unassigned,standing))
      inventory.forEach((group,i)=>{if(shares[i])groups.push({...group,troops:shares[i]})})
    }
    const troops=groups.reduce((sum,group)=>sum+group.troops,0)
    if(!troops)continue
    units.push({id:unit.id,type:unit.type,name:formationName(unit),troops,groups})
  }
  const reserve=base?baseReserveTroops(s):0
  if(reserve>0)units.push({id:BASE_RESERVE_ACTOR_ID,type:'squad',name:'未编留守人员',troops:reserve,groups:[{weapon:null,troops:reserve}]})
  return units
}
export function assignRaidDefenders(s,deployment){
  const ids=deployment.units.filter(unit=>unit.id!==BASE_RESERVE_ACTOR_ID).map(unit=>unit.id)
  return ids.length?assignFormations(s,ids,'battle',true,defenseDuties(deployment.site)):deployment.ok
}
function raidWeaponWeights(alert){
  const tierMix=enemyWeaponTierMix(alert.force)
  if(alert.force>=tierMin('company'))return tierMix
  const totals=new Map()
  for(const unit of alert?.sentUnits||[]){
    if(!unit?.troops)continue
    const id=unit.weapon||'rifle'
    totals.set(id,(totals.get(id)||0)+unit.troops)
  }
  if(!totals.size)return [['rifle',alert.force]]
  return [...totals.entries()].sort((a,b)=>b[1]-a[1])
}
export function raidEquipmentNames(alert){
  const weaponNames=raidWeaponWeights(alert).map(([id])=>WEAPONS.find(w=>w.id===id)?.name||'步枪')
  return [...new Set(weaponNames),'手榴弹']
}
function raidEnemyUnits(alert){
  const weights=raidWeaponWeights(alert)
  const shares=shareCounts(weights.map(([,count])=>count),alert.force)
  return buildEnemyUnitsByWeapons(weights.map(([weapon],index)=>[weapon,shares[index]]))
}
const occupationUnits=order=>raidSite(order.siteId).type==='city'?raidEnemyUnits(order):order.sentUnits
function raidAttackSides(alert,site){
  const list=raidOrigins(alert)
  if(!list.length)return ['east']
  return list.map(({origin})=>{
    const dx=origin.x-site.x,dy=origin.y-site.y
    if(Math.abs(dx)>=Math.abs(dy))return dx>=0?'east':'west'
    return dy>=0?'south':'north'
  })
}
export function makeRaidBattle(deployment,ammoStock=null,weather=null){
  const {alert,site,units}=deployment
  const cityDefense=site?.type==='city'?{
    siteId:site.id,
    defensePlan:regionRecord(ammoStock,site.id)?.defensePlan||null,
    attackSides:raidAttackSides(alert,site),
  }:null
  const battle=new CampaignBattle(1,units,raidEnemyUnits(alert),ammoStock,'raid:'+site.id,site?.type||null,weather,cityDefense)
  // 来袭敌军成建制协同入场，保持正常射速，不再因兵力略少就被大幅削弱射速或逐个送死；每次来袭均携带手榴弹。
  battle.defenseOrder=alert.meleeOrder??'hold'
  battle.spawn=0
  battle.spawnInterval=.05
  battle.enemyIntervalMultiplier=RAID_ENEMY_INTERVAL
  battle.enemyGrenades=Math.max(2,Math.ceil(alert.force/10))
  battle.enemyGrenadesSpent=0
  battle.raidId=alert.id;battle.raidSiteId=site.id;battle.regionName=site.name
  return battle
}
const liveRaidBattles=new WeakMap()
const RAID_LIVE_KEYS=['time','maxHp','kills','selectedUnitId','breather','contactMade','armedTroops','enemyUnitsDestroyed',
  'detachmentSequence','enemyDetachmentSequence','enemySequence','raidSpawnIndex','pending','spawn','enemyTroops',
  'lostTroops','lostUnits','ammoSpent','grenadesSpent','enemyGrenades','enemyGrenadesSpent','inContact','alarm','done','won',
  'deployedTroops','unarmedTroops']
function isValidRaidLive(live){
  if(!live||typeof live!=='object'||!Number.isFinite(live.time)||live.time<0)return false
  if(!Array.isArray(live.units)||!Array.isArray(live.enemies))return false
  const validPt=u=>u&&Number.isFinite(u.x)&&Number.isFinite(u.y)&&Number.isFinite(u.hp)&&Number.isFinite(u.maxHp)
  if(live.units.some(u=>!validPt(u)||!Array.isArray(u.groups)||!u.fire))return false
  if(live.enemies.some(e=>!validPt(e)))return false
  return true
}
function snapshotRaidBattle(battle){
  const snap={}
  for(const key of RAID_LIVE_KEYS){
    const val=battle[key]
    if(val!==undefined)snap[key]=val
  }
  snap.casualties=Object.fromEntries(Object.entries(battle.casualties||{}).map(([k,v])=>[k,{...v}]))
  snap.defeatedWeapons={...(battle.defeatedWeapons||{})}
  if(battle.lostWeapons)snap.lostWeapons={...battle.lostWeapons}
  if(battle.productionLosses?.length)snap.productionLosses=battle.productionLosses.map(item=>({...item}))
  if(battle.deployedRootIds?.length)snap.deployedRootIds=[...battle.deployedRootIds]
  if(Array.isArray(battle.regionEnemyQueue))snap.regionEnemyQueue=battle.regionEnemyQueue.map(u=>({...u}))
  snap.units=battle.units.map(({path,pathGoal,pathNavVersion,focusTarget,climbGoal,descendGoal,groups,target,fire,wallTarget,...u})=>({
    ...u,
    target:target?{x:target.x,y:target.y}:{x:u.x,y:u.y},
    fire:fire?{...fire}:{bullets:true,grenades:false,mortarAmmo:false},
    ...(wallTarget?{wallTarget:{...wallTarget}}:{}),
    focus:battle.enemies.indexOf(focusTarget),
    groups:groups.map(g=>({...g,weapon:g.weapon?.id??null,...(g.sidearm?{sidearm:g.sidearm.id}:{})})),
  }))
  snap.enemies=battle.enemies.map(({path,pathGoal,pathNavVersion,patrol,flankGoal,homeStreetPos,...u})=>({
    ...u,
    ...(flankGoal?{flankGoal:{...flankGoal}}:{}),
    ...(homeStreetPos?{homeStreetPos:{...homeStreetPos}}:{}),
    ...(patrol?{patrol:{...patrol,points:patrol.points.map(p=>({...p})),lastSeen:patrol.lastSeen?{...patrol.lastSeen}:null}}:{}),
  }))
  if(battle.siege?.gates?.length){
    snap.siege={
      gates:battle.siege.gates.map(g=>({
        side:g.side,hp:g.hp,maxHp:g.maxHp,breached:!!g.breached,sortieOpen:!!g.sortieOpen,
        ...(g.hpBeforeOpening!==undefined?{hpBeforeOpening:g.hpBeforeOpening}:{}),
      })),
      breached:!!battle.siege.breached,
      breachedName:battle.siege.breachedName||'',
    }
  }
  return snap
}
function restoreLiveRaidBattle(s,alert,site){
  const snap=alert.live
  if(!isValidRaidLive(snap))return null
  const deployment={ok:true,alert,site,units:[],troops:snap.deployedTroops||snap.maxHp||0,unarmedTroops:snap.unarmedTroops||0}
  const battle=makeRaidBattle(deployment,s)
  battle.autoRaidExchange=true
  battle.enemyIntervalMultiplier=AUTO_RAID_ENEMY_INTERVAL
  for(const key of RAID_LIVE_KEYS){
    if(snap[key]!==undefined)battle[key]=snap[key]
  }
  battle.casualties=Object.fromEntries(Object.entries(snap.casualties||{}).map(([k,v])=>[k,{...v}]))
  battle.defeatedWeapons={...battle.defeatedWeapons,...(snap.defeatedWeapons||{})}
  if(snap.lostWeapons)battle.lostWeapons={...snap.lostWeapons}
  if(Array.isArray(snap.productionLosses))battle.productionLosses=snap.productionLosses.map(item=>({...item}))
  battle.deployedRootIds=Array.isArray(snap.deployedRootIds)?[...snap.deployedRootIds]:[...new Set(snap.units.map(u=>u.rootId))]
  if(Array.isArray(snap.regionEnemyQueue))battle.regionEnemyQueue=snap.regionEnemyQueue.map(u=>({...u}))
  battle.enemies=snap.enemies.map(({patrol,...u})=>({
    ...u,
    ...(patrol?{patrol:{...patrol,points:patrol.points.map(p=>({...p})),lastSeen:patrol.lastSeen?{...patrol.lastSeen}:null}}:{}),
  }))
  battle.units=snap.units.map(({focus,groups,...u})=>({
    ...u,
    focusTarget:battle.enemies[focus]||null,
    groups:groups.map(g=>({...g,weapon:g.weapon==null?null:weaponById(g.weapon),...(g.sidearm?{sidearm:weaponById(g.sidearm)}:{})})),
  }))
  if(battle.siege?.gates?.length&&snap.siege?.gates?.length){
    for(const saved of snap.siege.gates){
      const gate=battle.siege.gates.find(g=>g.side===saved.side)
      if(!gate)continue
      gate.hp=saved.hp;gate.maxHp=saved.maxHp;gate.breached=!!saved.breached;gate.sortieOpen=!!saved.sortieOpen
      if(saved.hpBeforeOpening!==undefined)gate.hpBeforeOpening=saved.hpBeforeOpening
    }
    battle.siege.breached=!!snap.siege.breached
    battle.siege.breachedName=snap.siege.breachedName||''
    battle.invalidateNav()
  }
  battle.defenseOrder=alert.meleeOrder??'hold'
  battle.syncHealth()
  liveRaidBattles.set(alert,battle)
  return battle
}
function reinforceLiveRaid(battle,freshUnits){
  if(!freshUnits.length)return
  const beforeLen=battle.units.length
  battle.reinforce(freshUnits)
  const added=battle.units.slice(beforeLen)
  if(battle.siege?.defender==='player'&&added.length){
    const positions=defaultCityDefensePositions(added,battle.siege,battle.getNav().obstacles,null,'inner')
    added.forEach((unit,i)=>{
      unit.x=positions[i].x;unit.y=positions[i].y
      unit.onWall=!!positions[i].onWall
      if(positions[i].wallSide)unit.wallSide=positions[i].wallSide
      unit.target={x:unit.x,y:unit.y}
    })
  }
  for(const unit of added){
    if(battle.autoRaidExchange)unit.fire.grenades=!!battle.ammoStock?.grenades
  }
  const roots=battle.deployedRootIds||battle.units.slice(0,beforeLen).map(u=>u.rootId)
  battle.deployedRootIds=[...new Set([...roots,...freshUnits.map(u=>u.id)])]
  battle.deployedTroops=(battle.deployedTroops??(battle.maxHp-freshUnits.reduce((n,u)=>n+u.troops,0)))+freshUnits.reduce((n,u)=>n+u.troops,0)
  const extraUnarmed=freshUnits.reduce((n,u)=>n+u.groups.reduce((gSum,g)=>gSum+(g.weapon===null?g.troops:0),0),0)
  battle.unarmedTroops=(battle.unarmedTroops||0)+extraUnarmed
}
function syncLiveRaidReinforcements(s,alert,battle){
  const dep=raidDeployment(s,alert.id)
  if(!dep.ok)return false
  const known=new Set(battle.deployedRootIds||battle.units.map(u=>u.rootId))
  const fresh=dep.units.filter(u=>!known.has(u.id))
  if(!fresh.length)return false
  reinforceLiveRaid(battle,fresh)
  return true
}
function getExistingLiveRaidBattle(s,alert){
  if(!alert)return null
  if(liveRaidBattles.has(alert))return liveRaidBattles.get(alert)
  const site=raidSite(alert.siteId)
  if(site&&isValidRaidLive(alert.live))return restoreLiveRaidBattle(s,alert,site)
  return null
}
function ensureLiveRaidBattle(s,alert){
  const existing=getExistingLiveRaidBattle(s,alert)
  if(existing)return existing
  const deployment=raidDeployment(s,alert.id)
  if(!deployment.ok)return null
  const battle=makeRaidBattle(deployment,s)
  battle.autoRaidExchange=true
  battle.enemyIntervalMultiplier=AUTO_RAID_ENEMY_INTERVAL
  for(const unit of battle.units)unit.fire.grenades=!!battle.ammoStock?.grenades
  battle.deployedRootIds=deployment.units.map(u=>u.id)
  battle.deployedTroops=deployment.troops
  battle.unarmedTroops=deployment.unarmedTroops
  liveRaidBattles.set(alert,battle)
  return battle
}
function stepAutoRaidAI(battle){
  battle.autoRaidExchange=true
  battle.enemyIntervalMultiplier=AUTO_RAID_ENEMY_INTERVAL
  const holdX=battle.arena.expanded?battle.arena.minX+battle.arena.w*.35:battle.arena.maxX
  const playerCity=battle.siege?.defender==='player'
  for(const unit of battle.units){
    if(unit.hp<=0)continue
    let target=null,distance=Infinity
    for(const enemy of battle.enemies){
      const gap=Math.hypot(enemy.x-unit.x,enemy.y-unit.y)
      if(enemy.hp>0&&gap<distance){target=enemy;distance=gap}
    }
    // 自动应敌时进入射程才架炮，下一波目标较远时收炮前进。
    unit.fire.mortarAmmo=unit.groups.some(g=>g.weapon?.id==='mortar'&&battle.canFireWeapon(g.weapon)&&distance<g.weapon.range)
    const order=battle.meleeOrder(unit)
    unit.fire.grenades=order==='off'?false:!!battle.ammoStock?.grenades
    // 自动指挥也遵守近战指令，避免无枪或缺弹的部队被导航逻辑拉去冲锋。
    if(!battle.allowAutoAdvance(unit)){
      if(order==='off')unit.fire.grenades=false
      unit.target={x:unit.x,y:unit.y}
      unit.wallTarget=null
      continue
    }
    const range=battle.attackRange(unit)
    if(playerCity&&unit.onWall){
      // 守城自动应敌时，城墙守军优先沿城墙机动至来敌一侧射程内迎击，不盲目跳出城墙。
      if(target&&distance>=range&&!unit.fire.mortarAmmo){
        const snap=battle.nearestWallPoint(target.x,target.y)
        unit.wallTarget={x:snap.x,y:snap.y,wallSide:snap.wallSide}
      }else unit.wallTarget=null
      continue
    }
    const holdLine=!playerCity&&battle.arena.expanded&&distance>850
    unit.target={x:unit.x,y:unit.y}
    if(target&&battle.getNav().solids.length&&!unit.fire.mortarAmmo&&battle.shotBlocked(unit,target,'rifle')){
      // 走向目标的可达一侧，避免在射程内隔着建筑一直等待。
      const tx=holdLine?Math.min(target.x,holdX):target.x
      unit.target={x:tx,y:target.y}
    }else if(target&&distance>=range){
      const approach=(distance-range+20)/distance
      const destX=unit.x+(target.x-unit.x)*approach
      const tx=holdLine?Math.min(destX,holdX):destX
      unit.target={x:tx,y:unit.y+(target.y-unit.y)*approach}
    }
  }
}
export function resolveRaidAutomatically(battle){
  battle.autoRaidExchange=true
  // 无人亲自指挥时缺少掩体依托与实时集火，敌军压制更强、我方战损明显高于亲自指挥。
  battle.enemyIntervalMultiplier=AUTO_RAID_ENEMY_INTERVAL
  for(const unit of battle.units)unit.fire.grenades=!!battle.ammoStock?.grenades
  const step=.05,limit=180/step
  for(let tick=0;tick<limit&&!battle.done;tick++){
    stepAutoRaidAI(battle)
    battle.update(step)
  }
  if(!battle.done){battle.won=raidRepelled(battle);battle.done=true}
}
export function stepLiveRaids(s,combatDts,manualRaidId=null,skipIds=new Set()){
  const out={stepped:false,reports:[]}
  if(!combatDts||!combatDts.size)return out
  const fighting=manualRaidId?activeFormationIds(s,'battle'):[]
  const manualSiteId=s.raidAlerts.find(a=>a.id===manualRaidId)?.siteId
  const hunger=hungerStatus(s)
  for(const alert of [...s.raidAlerts]){
    if(alert.id===manualRaidId||alert.encounterId||skipIds.has(alert.id)||raidApproaching(alert))continue
    const dtTotal=combatDts.get(alert.id)||0
    if(dtTotal<=1e-8)continue
    const site=raidSite(alert.siteId)
    if(!site||site.id===manualSiteId||regionOwner(s,site.regionId||site.id)==='enemy')continue
    const shared=site.type==='village'&&fighting.some(id=>unitVillage(s,id)===site.id||factoryWorkersAt(s,site.id).some(task=>task.unitIds.includes(id)))
    if(shared)continue
    const battle=ensureLiveRaidBattle(s,alert)
    if(!battle)continue
    syncLiveRaidReinforcements(s,alert,battle)
    battle.defenseOrder=alert.meleeOrder??'hold'
    for(const key of ['damageMultiplier','intervalMultiplier','speedMultiplier'])battle[key]=hunger[key]
    for(let left=dtTotal;left>1e-8&&!battle.done;){
      const dt=Math.min(.05,left);left-=dt
      stepAutoRaidAI(battle)
      battle.update(dt)
    }
    out.stepped=true
    if(battle.done){
      const report=autoDefendRaid(s,alert.id)
      if(report)out.reports.push(report)
    }else{
      alert.live=snapshotRaidBattle(battle)
    }
  }
  return out
}
export function takeOverRaidBattle(s,id){
  const alert=s.raidAlerts.find(a=>a.id===id)
  if(!alert||alert.encounterId)return null
  const battle=getExistingLiveRaidBattle(s,alert)
  if(!battle||battle.done)return null
  syncLiveRaidReinforcements(s,alert,battle)
  battle.autoRaidExchange=false
  battle.enemyIntervalMultiplier=RAID_ENEMY_INTERVAL
  battle.defenseOrder=alert.meleeOrder??'hold'
  for(const unit of battle.units){
    unit.wallTarget=null
    unit.target={x:unit.x,y:unit.y}
  }
  const alive=battle.units.filter(u=>u.hp>0)
  if(!alive.some(u=>u.id===battle.selectedUnitId))battle.selectedUnitId=alive.length===1?alive[0].id:null
  liveRaidBattles.delete(alert)
  delete alert.live
  return battle
}
export function raidLiveStatus(s,alert){
  if(!alert||alert.encounterId||raidApproaching(alert))return null
  const site=raidSite(alert.siteId)
  if(!site)return null
  const battle=liveRaidBattles.get(alert)||null
  const snap=!battle&&isValidRaidLive(alert.live)?alert.live:null
  const {weather}=worldClock(s)
  let friendly,friendlyMax,friendlyUnitsAlive,friendlyUnitsTotal,hostile,hostileMax,elapsed,ammoSpent,grenadesSpent,gates=null
  if(battle){
    const aliveUnits=battle.units.filter(u=>u.hp>0)
    const aliveEnemies=battle.enemies.filter(e=>e.hp>0)
    const queuedHostile=(battle.regionEnemyQueue||[]).reduce((sum,u)=>sum+(u.troops||0),0)
    friendly=aliveUnits.reduce((sum,u)=>sum+Math.ceil(u.hp),0)
    friendlyMax=Math.max(friendly,battle.deployedTroops||battle.maxHp||0)
    friendlyUnitsAlive=aliveUnits.length
    friendlyUnitsTotal=battle.units.length
    hostile=aliveEnemies.reduce((sum,e)=>sum+Math.ceil(e.hp),0)+queuedHostile
    hostileMax=Math.max(hostile,alert.force||battle.enemyTroops||0)
    elapsed=Math.floor(battle.time||0)
    ammoSpent=battle.ammoSpent||0
    grenadesSpent=battle.grenadesSpent||0
    if(battle.siege?.gates?.length){
      gates=battle.siege.gates.map(g=>({side:g.side,name:g.name,hp:Math.max(0,Math.ceil(g.hp)),maxHp:g.maxHp,breached:!!g.breached}))
    }
  }else if(snap){
    const aliveUnits=snap.units.filter(u=>u.hp>0)
    const aliveEnemies=snap.enemies.filter(e=>e.hp>0)
    const queuedHostile=(snap.regionEnemyQueue||[]).reduce((sum,u)=>sum+(u.troops||0),0)
    friendly=aliveUnits.reduce((sum,u)=>sum+Math.ceil(u.hp),0)
    friendlyMax=Math.max(friendly,snap.deployedTroops||snap.maxHp||0)
    friendlyUnitsAlive=aliveUnits.length
    friendlyUnitsTotal=snap.units.length
    hostile=aliveEnemies.reduce((sum,e)=>sum+Math.ceil(e.hp),0)+queuedHostile
    hostileMax=Math.max(hostile,alert.force||snap.enemyTroops||0)
    elapsed=Math.floor(snap.time||0)
    ammoSpent=snap.ammoSpent||0
    grenadesSpent=snap.grenadesSpent||0
    if(snap.siege?.gates?.length){
      const names={west:'西门',north:'北门',south:'南门',east:'东门'}
      gates=snap.siege.gates.map(g=>({side:g.side,name:names[g.side]||g.side,hp:Math.max(0,Math.ceil(g.hp)),maxHp:g.maxHp,breached:!!g.breached}))
    }
  }else{
    const dep=raidDeployment(s,alert.id)
    friendly=dep.ok?dep.troops:0
    friendlyMax=friendly
    friendlyUnitsAlive=dep.ok?dep.units.length:0
    friendlyUnitsTotal=friendlyUnitsAlive
    hostile=alert.force
    hostileMax=alert.force
    elapsed=0
    ammoSpent=0
    grenadesSpent=0
    if(site.type==='city'){
      gates=gateRepairs(regionRecord(s,site.id),Math.max(friendly,hostile)).map(g=>({side:g.side,name:g.name,hp:g.hp,maxHp:g.maxHp,breached:g.hp<=0}))
    }
  }
  const friendlyLost=Math.max(0,friendlyMax-friendly)
  const kills=Math.max(0,hostileMax-hostile)
  const breachedGates=(gates||[]).filter(g=>g.breached)
  const damagedGates=(gates||[]).filter(g=>!g.breached&&g.hp<g.maxHp)
  let phaseText='敌军抵达防线，正在接敌展开',phaseLevel='normal'
  if(friendly<=0){phaseText='防线濒临失守';phaseLevel='danger'}
  else if(hostile<=0){phaseText='敌军已溃灭，正在清扫战场';phaseLevel='good'}
  else if(breachedGates.length){phaseText=`${breachedGates.map(g=>g.name).join('、')}告破，转入城内巷战`;phaseLevel='danger'}
  else if(damagedGates.length&&kills===0&&friendlyLost===0){phaseText=`敌军正在猛攻${damagedGates[0].name}`;phaseLevel='warn'}
  else if(kills===0&&friendlyLost===0&&elapsed>0){phaseText='双方正在逼近射程，即将交火';phaseLevel='normal'}
  else if(friendly/Math.max(1,friendlyMax)<.45&&friendly<hostile){phaseText='防线吃紧，建议亲自指挥或火速增援';phaseLevel='danger'}
  else if(hostile/Math.max(1,hostileMax)<=.35&&friendly>=hostile){phaseText='我军占据上风，正在清剿残敌';phaseLevel='good'}
  else if(kills>0||friendlyLost>0){phaseText=damagedGates.length?`激烈交火中 · 敌军持续轰击${damagedGates[0].name}`:'双方激烈交火中';phaseLevel='warn'}
  return {
    active:true,elapsed,friendly,friendlyMax,friendlyLost,friendlyUnitsAlive,friendlyUnitsTotal,
    hostile,hostileMax,kills,ammoSpent,grenadesSpent,gates,breachedGates,damagedGates,
    weatherId:weather.id,weatherName:weather.name,phaseText,phaseLevel,
  }
}
export const raidRepelled=battle=>battle.pending===0&&!battle.enemies.some(unit=>unit.hp>0)
export function settleRaid(s,battle){
  if(!battle.settled&&!battle.won&&!raidRepelled(battle))battle.loseRemainingFactoryWorkers()
  const result=settle(s,battle)
  if(result&&result.win&&result.kills>0){
    const loot=awardDefenseCaptureLoot(s,result.kills)
    if(loot){
      result.coins+=loot.coins
      result.captureCoins=loot.coins
      result.capturedFoods=loot.foods
    }
  }
  return result
}
function captureRaidSite(s,site,enemies){
  const id=site.regionId||site.id,record=regionRecord(s,id)
  if(!enemies.length||!record)return {occupied:false}
  const enemyTroops=enemies.reduce((total,unit)=>total+unit.troops,0)
  const baseLost=isRaidBase(s,site)
  record.enemies=enemies
  record.garrisonIds=[]
  delete record.defensePlan
  if(baseLost)s.baseVillageId=null
  if(site.type==='village')evacuateVillage(s,site.id)
  else{
    if(site.type==='city')destroyArmory(s,id)
    delete s.gatheringTasks[id]
    for(const unit of s.formations)if(unit.splitOrigin===id)delete unit.splitOrigin
  }
  // 在途援军保留行军命令，由 advanceMarches 按抵达时的归属决定驻防或反攻。
  syncIdleBranches(s)
  return {occupied:true,enemyTroops,...(baseLost?{baseLost:true}:{})}
}
export function autoDefendRaid(s,id){
  const deployment=raidDeployment(s,id)
  if(!deployment.alert||!deployment.site)return null
  const {alert,site}=deployment
  if(regionOwner(s,site.regionId||site.id)==='enemy'){
    liveRaidBattles.delete(alert)
    delete alert.live
    s.raidAlerts=s.raidAlerts.filter(entry=>entry.id!==id)
    returnAlertTroops(s,alert)
    return null
  }
  const existingLive=getExistingLiveRaidBattle(s,alert)
  let report
  if(existingLive){
    syncLiveRaidReinforcements(s,alert,existingLive)
    existingLive.defenseOrder=alert.meleeOrder??'hold'
    const hunger=hungerStatus(s)
    for(const key of ['damageMultiplier','intervalMultiplier','speedMultiplier'])existingLive[key]=hunger[key]
    if(!existingLive.done)resolveRaidAutomatically(existingLive)
    liveRaidBattles.delete(alert)
    delete alert.live
    const deploymentCounts={deployedTroops:existingLive.deployedTroops??existingLive.maxHp,unarmedTroops:existingLive.unarmedTroops??0}
    const result=settleRaid(s,existingLive)
    const occupation=finishRaid(s,existingLive)
    const gift=existingLive.won&&site.type==='village'?grantVillageDefenseGift(s,site.id):null
    report=raidReport(alert,existingLive.won?'won':'lost',{...result,...deploymentCounts,...occupation,...(gift?{villagerGift:gift.foods}:{})})
  }else if(deployment.ok){
    const deploymentCounts={deployedTroops:deployment.troops,unarmedTroops:deployment.unarmedTroops}
    const battle=makeRaidBattle(deployment,s)
    const hunger=hungerStatus(s)
    for(const key of ['damageMultiplier','intervalMultiplier','speedMultiplier'])battle[key]=hunger[key]
    resolveRaidAutomatically(battle)
    const result=settleRaid(s,battle)
    const occupation=finishRaid(s,battle)
    const gift=battle.won&&site.type==='village'?grantVillageDefenseGift(s,site.id):null
    report=raidReport(deployment.alert,battle.won?'won':'lost',{...result,...deploymentCounts,...occupation,...(gift?{villagerGift:gift.foods}:{})})
  }else{
    const deploymentCounts={deployedTroops:deployment.troops,unarmedTroops:deployment.unarmedTroops}
    s.raidAlerts=s.raidAlerts.filter(entry=>entry.id!==id)
    const enemies=alert.occupation?occupationUnits(alert):raidEnemyUnits(alert)
    const occupation=captureRaidSite(s,site,enemies)
    report=raidReport(deployment.alert,'undefended',{...deploymentCounts,...occupation})
  }
  s.raidReports=[report,...s.raidReports].slice(0,RAID_REPORT_LIMIT)
  return report
}
export function finishRaid(s,battle){
  const site=raidSite(battle.raidSiteId)
  if(!site)return
  if(site.type==='city')recordGateDamage(regionRecord(s,site.id),battle.siege)
  s.raidAlerts=s.raidAlerts.filter(alert=>alert.id!==battle.raidId)
  if(!battle.won){
    const occupation=captureRaidSite(s,site,survivingEnemyUnits(battle))
    if(occupation.occupied)return occupation
  }
  const alive=new Set(formationRoots(s).map(unit=>unit.id))
  const fought=unit=>battle.units.some(actor=>actor.rootId===unit.id&&actor.hp>0)
  if(site.type==='village'){
    const survivors=(s.garrisons[site.id]||[]).filter(id=>alive.has(id))
    if(battle.won&&!survivors.length&&!isRaidBase(s,site)){
      const survivor=villageLocalUnits(s,site.id).find(fought)
      if(survivor){survivors.push(survivor.id);delete survivor.splitOrigin}
    }
    if(survivors.length)s.garrisons[site.id]=survivors
    else delete s.garrisons[site.id]
  }else{
    const record=s.mapRegions[site.id]
    record.garrisonIds=record.garrisonIds.filter(id=>alive.has(id))
    if(battle.won&&!record.garrisonIds.length){
      const survivor=regionLocalUnits(s,site.id).find(fought)
      if(survivor){record.garrisonIds.push(survivor.id);delete survivor.splitOrigin}
    }
    reconcileGathering(s,site.id)
  }
  syncIdleBranches(s)
  return {occupied:false}
}
