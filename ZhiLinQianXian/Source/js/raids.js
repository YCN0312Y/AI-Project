import {ALL_VILLAGES,MAP_CITIES,MAP_REGIONS,OCCUPIABLE_SITES,mapRegion} from './world-map.js'
import {CampaignBattle,combatGroups,shareCounts} from './campaign.js'
import {formationRoots,formationName,FORMATION_TYPES,settle,syncIdleBranches,baseReserveTroops,BASE_RESERVE_ACTOR_ID} from './state.js'
import {hungerStatus,RECRUITMENT} from './logistics.js'
import {WEAPONS} from './weapons.js'
import {activeFormationIds,assignFormations,formationActivity} from './base.js'
import {armoryUnitSite,unitVillage,villageLocalUnits,evacuateVillage,destroyArmory} from './villages.js'
import {populationRule} from './population.js'
import {availableWorkforce,taskWorkersFrom} from './workforce.js'
import {roadMarch,marchPosition,routeLength,marchOrigin} from './marching.js'
import {normalizeEnemyUnits,regionEnemyTroops,regionLocalUnits,regionOwner,regionRecord,survivingEnemyUnits} from './regions.js'
import {reconcileGathering} from './gathering.js'

export const RAID_INTERVAL=300
export const RAID_RESPONSE_WINDOW=20
export const RAID_TRAVEL_SECONDS=12
export const RAID_ALERT_LIMIT=3
export const RAID_REPORT_LIMIT=20
export const ENEMY_OCCUPATION_INTERVAL=300
export const ENEMY_RECRUIT_INTERVAL=180
export const ENEMY_REINFORCE_INTERVAL=240
const ENEMY_REINFORCE_RADIUS=3600
const ENEMY_CITY_MIN_GARRISON=1200
const RAID_ARRIVAL_SECONDS=RAID_RESPONSE_WINDOW-RAID_TRAVEL_SECONDS
const MIN_RAID_INTERVAL=60
const RAID_ENEMY_INTERVAL=.80
const AUTO_RAID_ENEMY_INTERVAL=.42
const RAID_ENEMY_GROUP_LIMIT=8
export const RAID_MIN_STRENGTH_RATIO=.8
export const RAID_COALITION_RADIUS=3600
export const RAID_COALITION_LIMIT=6
const cityFormations=()=>FORMATION_TYPES.slice(FORMATION_TYPES.findIndex(kind=>kind.id==='regiment'))
const minimumForce=site=>site.type==='city'?cityFormations()[0].min:1
const villageDefenseDuties=['farm','armory']
const regionDefenseDuties=['gathering']
const cityDefenseDuties=['armory']
const defenseDuties=site=>site.type==='village'?villageDefenseDuties:site.type==='city'?cityDefenseDuties:regionDefenseDuties
export const freshRaids=()=>({raidElapsed:0,raidSerial:0,raidAlerts:[],raidReports:[],enemyOccupationElapsed:0,enemyOccupation:null,enemyRecruitElapsed:0,enemyReinforceElapsed:0,enemyReinforcement:null})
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
  const record=regionRecord(s,originId),sentUnits=[]
  const shares=shareCounts(record.enemies.map(unit=>unit.troops),force)
  record.enemies.forEach((unit,index)=>{
    const troops=shares[index]
    if(!troops)return
    sentUnits.push({...unit,troops})
    unit.troops-=troops
  })
  record.enemies=record.enemies.filter(unit=>unit.troops>0)
  return sentUnits
}
function returnRaidTroops(s,originId,sentUnits){
  if(!originId||regionOwner(s,originId)==='player')return
  const record=regionRecord(s,originId)
  for(const sent of sentUnits||[]){
    const existing=record.enemies.find(unit=>unit.name===sent.name&&unit.type===sent.type&&unit.weapon===sent.weapon)
    if(existing)existing.troops+=sent.troops
    else record.enemies.push({...sent})
  }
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
export const raidApproaching=alert=>!!raidOrigin(alert)&&alert.responseSeconds>RAID_ARRIVAL_SECONDS+1e-8
function raidPathFor(targetId,originId){
  const key=`${targetId}:${originId}`
  let path=raidPathCache.get(key)
  if(!path){
    const {route,stops}=roadMarch(raidSite(targetId),originId),length=routeLength(route)
    const checkpoints=stops.map(({siteId,pointIndex})=>({
      site:raidSite(mapRegion(siteId)?.villageId??siteId),
      responseSeconds:RAID_RESPONSE_WINDOW-RAID_TRAVEL_SECONDS*routeLength(route.slice(0,pointIndex+1))/length
    }))
    path={route,length,checkpoints};raidPathCache.set(key,path)
  }
  return path
}
export function raidMarches(alert){
  if(!raidApproaching(alert))return []
  const progress=(RAID_RESPONSE_WINDOW-alert.responseSeconds)/RAID_TRAVEL_SECONDS
  return raidOrigins(alert).map(entry=>{
    const path=raidPathFor(alert.siteId,entry.originId)
    return {originId:entry.originId,origin:entry.origin,force:entry.force,route:path.route,position:marchPosition({route:path.route,travelled:path.length*progress})}
  })
}
export function raidMarch(alert){
  const first=raidMarches(alert)[0]
  return first?{route:first.route,position:first.position}:null
}
function raidColumnInterception(s,alert,untilResponseSeconds=RAID_ARRIVAL_SECONDS,manualSiteId){
  if(!raidApproaching(alert))return null
  const origins=raidOrigins(alert)
  let best=null
  origins.forEach((entry,columnIndex)=>{
    for(const checkpoint of raidPathFor(alert.siteId,entry.originId).checkpoints){
      const {site,responseSeconds}=checkpoint
      if(!site||responseSeconds>=alert.responseSeconds||responseSeconds+1e-8<untilResponseSeconds)continue
      if(raidDefenders(s,site).length||site.id===manualSiteId&&raidHasPresence(s,site)){
        if(!best||responseSeconds>best.responseSeconds)best={site,columnIndex,responseSeconds}
        break
      }
    }
  })
  return best
}
export function raidInterception(s,alert,untilResponseSeconds=RAID_ARRIVAL_SECONDS,manualSiteId){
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
  return {id,siteId,force,outcome,...(origin?{originId:origin.id}:{}),...(originIds?{originIds}:{}),...(intercepted?{interceptedTargetId:intercepted.id}:{}),...deploymentCounts,...occupation,...Object.fromEntries(counts.map(key=>[key,reportCount(result[key])])),capturedWeapons,recoveredWeapons}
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
const raidLocalUnits=(s,site)=>{
  const factoryIds=new Set(factoryWorkersAt(s,site.id).flatMap(task=>task.unitIds))
  if(site.type==='village'){
    if(s.mapRegions[site.regionId||site.id]?.enemies.length)return []
    const base=isRaidBase(s,site)
    if(!base&&!s.garrisons[site.id]?.length&&!factoryIds.size)return []
    const local=villageLocalUnits(s,site.id)
    const localIds=new Set(local.map(unit=>unit.id))
    return [...local,...formationRoots(s).filter(unit=>!localIds.has(unit.id)&&(factoryIds.has(unit.id)||base&&marchOrigin(s,unit.id)==='base'))]
  }
  const record=s.mapRegions[site.id]
  if(!record||record.enemies.length)return []
  const base=isRaidBase(s,site)
  const local=regionLocalUnits(s,site.id)
  const localIds=new Set(local.map(unit=>unit.id))
  return [...local,...formationRoots(s).filter(unit=>!localIds.has(unit.id)&&(factoryIds.has(unit.id)||base&&marchOrigin(s,unit.id)==='base'))]
}
const raidHasPresence=(s,site)=>raidLocalUnits(s,site).length>0||isRaidBase(s,site)&&baseReserveTroops(s)>0
export function normalizeRaids(s,raw){
  Object.assign(s,freshRaids())
  if(Number.isFinite(raw?.raidElapsed))s.raidElapsed=Math.max(0,Math.min(RAID_INTERVAL,raw.raidElapsed))
  if(Number.isFinite(raw?.enemyOccupationElapsed))s.enemyOccupationElapsed=Math.max(0,Math.min(ENEMY_OCCUPATION_INTERVAL,raw.enemyOccupationElapsed))
  if(Number.isFinite(raw?.enemyRecruitElapsed))s.enemyRecruitElapsed=Math.max(0,Math.min(ENEMY_RECRUIT_INTERVAL,raw.enemyRecruitElapsed))
  if(Number.isFinite(raw?.enemyReinforceElapsed))s.enemyReinforceElapsed=Math.max(0,Math.min(ENEMY_REINFORCE_INTERVAL,raw.enemyReinforceElapsed))
  if(Number.isSafeInteger(raw?.raidSerial)&&raw.raidSerial>=0)s.raidSerial=raw.raidSerial
  const ids=new Set(),locations=new Set(),directTargets=new Set()
  for(const alert of Array.isArray(raw?.raidAlerts)?raw.raidAlerts:[]){
    if(s.raidAlerts.length>=RAID_ALERT_LIMIT)break
    if(!validRaid(alert)||ids.has(alert.id))continue
    ids.add(alert.id)
    s.raidSerial=Math.max(s.raidSerial,alert.id)
    const responseSeconds=Number.isFinite(alert.responseSeconds)?Math.max(0,Math.min(RAID_RESPONSE_WINDOW,alert.responseSeconds)):RAID_RESPONSE_WINDOW
    const target=raidSite(alert.siteId),targetRegionId=target.regionId||target.id,savedOrigin=raidOrigin(alert)
    let normalizedOrigins=null
    if(Array.isArray(alert.origins)&&alert.origins.length>1){
      const seenOrigins=new Set(),validOrigins=[]
      let sumForce=0,allValid=true
      for(const item of alert.origins){
        const o=mapRegion(item?.originId)
        if(!o||o.id===targetRegionId||seenOrigins.has(o.id)||!Number.isInteger(item?.force)||item.force<1){allValid=false;break}
        const units=normalizeEnemyUnits(item.sentUnits,false)
        if(units.reduce((sum,unit)=>sum+unit.troops,0)!==item.force){allValid=false;break}
        seenOrigins.add(o.id);sumForce+=item.force
        validOrigins.push({originId:o.id,force:item.force,sentUnits:units})
      }
      if(allValid&&sumForce===alert.force)normalizedOrigins=validOrigins
    }
    const origin=normalizedOrigins?mapRegion(normalizedOrigins[0].originId):savedOrigin&&savedOrigin.id!==targetRegionId?savedOrigin:resolveRaidOrigin(s,target)
    const sentUnits=normalizedOrigins?normalizedOrigins.flatMap(item=>item.sentUnits):normalizeEnemyUnits(alert.sentUnits,false)
    const dispatched=!!normalizedOrigins||(!!savedOrigin&&savedOrigin===origin&&sentUnits.reduce((sum,unit)=>sum+unit.troops,0)===alert.force)
    const occupation=alert.occupation===true&&dispatched
    const originalTarget=dispatched?interceptedTarget(alert):null
    const minimum=originalTarget?1:minimumForce(target)
    const canOccupy=dispatched&&raidCanOccupy(s,alert,target)
    if(!originalTarget&&directTargets.has(target.id)||alert.force<minimum||!raidHasPresence(s,target)&&!canOccupy){
      if(dispatched)returnAlertTroops(s,normalizedOrigins?{origins:normalizedOrigins}:{originId:origin.id,sentUnits})
      continue
    }
    if(!origin)continue
    const force=dispatched?alert.force:Math.min(alert.force,regionEnemyTroops(s,origin.id))
    if(force<minimum)continue
    locations.add(alert.siteId)
    if(!originalTarget)directTargets.add(alert.siteId)
    s.raidAlerts.push({id:alert.id,siteId:alert.siteId,force,responseSeconds:originalTarget?Math.min(RAID_ARRIVAL_SECONDS,responseSeconds):responseSeconds,originId:origin.id,sentUnits:dispatched?sentUnits:dispatchRaidTroops(s,origin.id,force),...(normalizedOrigins?{origins:normalizedOrigins}:{}),...(occupation?{occupation:true}:{}),...(originalTarget?{interceptedTargetId:originalTarget.id}:{})})
  }
  const order=raw?.enemyOccupation,origin=raidOrigin(order)
  if(origin&&validRaid(order)&&!ids.has(order.id)&&!locations.has(order.siteId)){
    const target=raidSite(order.siteId),sentUnits=normalizeEnemyUnits(order.sentUnits,origin.type==='city')
    if(origin.id!==(target.regionId||target.id)&&sentUnits.reduce((sum,unit)=>sum+unit.troops,0)===order.force){
      ids.add(order.id);s.raidSerial=Math.max(s.raidSerial,order.id)
      if(order.force<minimumForce(target))returnRaidTroops(s,origin.id,sentUnits)
      else{
        const responseSeconds=Number.isFinite(order.responseSeconds)?Math.max(RAID_ARRIVAL_SECONDS,Math.min(RAID_RESPONSE_WINDOW,order.responseSeconds)):RAID_RESPONSE_WINDOW
        s.enemyOccupation={id:order.id,siteId:order.siteId,originId:origin.id,force:order.force,responseSeconds,sentUnits}
      }
    }
  }
  const reinforce=raw?.enemyReinforcement,reinforceOrigin=raidOrigin(reinforce)
  if(reinforceOrigin&&validRaid(reinforce)&&!ids.has(reinforce.id)){
    const target=raidSite(reinforce.siteId),sentUnits=normalizeEnemyUnits(reinforce.sentUnits,false)
    if(reinforceOrigin.id!==(target.regionId||target.id)&&sentUnits.reduce((sum,unit)=>sum+unit.troops,0)===reinforce.force){
      ids.add(reinforce.id);s.raidSerial=Math.max(s.raidSerial,reinforce.id)
      const responseSeconds=Number.isFinite(reinforce.responseSeconds)?Math.max(RAID_ARRIVAL_SECONDS,Math.min(RAID_RESPONSE_WINDOW,reinforce.responseSeconds)):RAID_RESPONSE_WINDOW
      s.enemyReinforcement={id:reinforce.id,siteId:reinforce.siteId,originId:reinforceOrigin.id,force:reinforce.force,responseSeconds,sentUnits,reinforcement:true}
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
  const alert={id:++s.raidSerial,siteId:chosenTarget.id,originId:dispatchedOrigins[0].originId,force,responseSeconds:RAID_RESPONSE_WINDOW,sentUnits,...(dispatchedOrigins.length>1?{origins:dispatchedOrigins}:{})}
  s.raidElapsed=0;s.raidAlerts.push(alert)
  return {ok:true,reason:null,alert}
}
export function advanceRaids(s,seconds,random=Math.random,manualRaidId=null,engagedRegionId=null){
  const result={alert:null,intercepted:[],changed:false,due:[]}
  if(!Number.isFinite(seconds)||seconds<=0)return result
  const fighting=manualRaidId?activeFormationIds(s,'battle'):[]
  const manualSiteId=s.raidAlerts.find(alert=>alert.id===manualRaidId)?.siteId
  for(const alert of [...s.raidAlerts]){
    if(alert.id===manualRaidId)continue
    const site=raidSite(alert.siteId)
    const nextResponse=Math.max(0,alert.responseSeconds-seconds)
    let interceptedWhole=false
    const splitBySite=new Map()
    for(;;){
      const hit=raidColumnInterception(s,alert,nextResponse,manualSiteId)
      if(!hit)break
      if(!alert.origins||alert.origins.length<=1){
        alert.interceptedTargetId=site.id
        alert.siteId=hit.site.id
        alert.responseSeconds=RAID_ARRIVAL_SECONDS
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
        const subAlert={id:++s.raidSerial,siteId:hit.site.id,originId:col.originId,force:col.force,responseSeconds:RAID_ARRIVAL_SECONDS,sentUnits:col.sentUnits,interceptedTargetId:site.id}
        s.raidAlerts.push(subAlert)
        result.intercepted.push(subAlert)
        splitBySite.set(hit.site.id,subAlert)
      }else{
        returnRaidTroops(s,col.originId,col.sentUnits)
      }
      result.changed=true
    }
    if(interceptedWhole)continue
    if(site.id===manualSiteId)continue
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
    alert.responseSeconds=nextResponse
    const shared=site.type==='village'&&fighting.some(id=>unitVillage(s,id)===site.id||factoryWorkersAt(s,site.id).some(task=>task.unitIds.includes(id)))
    if(alert.responseSeconds<=1e-8&&!shared)result.due.push(alert.id)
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
  if(order){
    order.responseSeconds=Math.max(RAID_ARRIVAL_SECONDS,order.responseSeconds-seconds)
    if(raidApproaching(order))return null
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
    captureRaidSite(s,site,occupationUnits(order),true)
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
  const force=Math.min(RECRUITMENT.troopLimit,Math.max(minimumForce(target),Math.floor(regionEnemyTroops(s,origin.id)/4)))
  const sentUnits=dispatchRaidTroops(s,origin.id,force)
  s.enemyOccupation={id:++s.raidSerial,siteId:target.id,originId:origin.id,force,responseSeconds:RAID_RESPONSE_WINDOW,sentUnits}
  return {dispatched:s.enemyOccupation}
}
const tierMin=id=>FORMATION_TYPES.find(kind=>kind.id===id).min
const WEAPON_UNIT_LABEL={rifle:'步兵',machinegun:'机枪',sniper:'狙击',mortar:'迫击炮',pistol:'手枪'}
export function enemyWeaponTierMix(force){
  if(force>=tierMin('regiment'))return [['rifle',.48],['machinegun',.24],['sniper',.16],['mortar',.12]]
  if(force>=tierMin('battalion'))return [['rifle',.56],['machinegun',.26],['sniper',.18]]
  if(force>=tierMin('company'))return [['rifle',.72],['machinegun',.28]]
  return [['rifle',1]]
}
function formationKindFor(troops,isCity){
  const list=isCity?cityFormations():FORMATION_TYPES
  return [...list].reverse().find(kind=>kind.min<=troops)||list[0]
}
function mergeEnemyUnits(targetList,incoming,isCity){
  for(const sent of incoming||[]){
    if(!sent?.troops)continue
    const existing=targetList.find(unit=>unit.weapon===sent.weapon)
    if(existing){
      existing.troops+=sent.troops
      const kind=formationKindFor(existing.troops,isCity)
      if(!isCity||cityFormations().some(item=>item.id===kind.id))existing.type=kind.id
    }else{
      const kind=formationKindFor(sent.troops,isCity)
      const label=WEAPON_UNIT_LABEL[sent.weapon]||''
      targetList.push({name:`敌${label}${kind.name}`,type:kind.id,weapon:sent.weapon,troops:sent.troops})
    }
  }
  if(targetList.length>8){
    const extras=targetList.splice(8)
    for(const unit of extras)targetList[0].troops+=unit.troops
  }
}
function buildWeaponMixUnits(force,alertLevel,isCity){
  // 按兵力规模配备对应武器：连级(>=100)带轻机枪，营级(>=400)带狙击枪，团级(>=1000)带迫击炮；高警戒下补兵也沿用此规则。
  const effectiveForce=alertLevel>=4?Math.max(force,tierMin('regiment')):alertLevel===3?Math.max(force,tierMin('battalion')):alertLevel===2?Math.max(force,tierMin('company')):force
  const mix=enemyWeaponTierMix(effectiveForce)
  const weights=mix.map(([,ratio])=>ratio)
  const shares=shareCounts(weights,force)
  const units=[]
  mix.forEach(([weapon],index)=>{
    const troops=shares[index]
    if(!troops)return
    const kind=formationKindFor(troops,isCity)
    const label=weapon==='rifle'?'1':WEAPON_UNIT_LABEL[weapon]
    units.push({name:`敌${label}${kind.name}`,type:kind.id,weapon,troops})
  })
  return units
}
function addEnemyRecruits(record,site,gain,alertLevel){
  const isCity=site.type==='city'
  const additions=buildWeaponMixUnits(gain,alertLevel,isCity)
  mergeEnemyUnits(record.enemies,additions,isCity)
}
export function advanceEnemyGrowth(s,seconds,random=Math.random,manualRaidId=null,engagedRegionId=null){
  const out={recruited:0,reinforced:null,arrived:null,intercepted:null,alert:null,changed:false}
  if(!Number.isFinite(seconds)||seconds<=0)return out
  const manualSiteId=s.raidAlerts.find(alert=>alert.id===manualRaidId)?.siteId
  const order=s.enemyReinforcement
  if(order){
    const nextResponse=Math.max(RAID_ARRIVAL_SECONDS,order.responseSeconds-seconds)
    const hit=raidColumnInterception(s,order,nextResponse,manualSiteId)
    if(hit){
      s.enemyReinforcement=null
      if(s.raidAlerts.length<RAID_ALERT_LIMIT){
        const intercepted={id:order.id,siteId:hit.site.id,originId:order.originId,force:order.force,responseSeconds:RAID_ARRIVAL_SECONDS,sentUnits:order.sentUnits,interceptedTargetId:order.siteId}
        s.raidAlerts.push(intercepted)
        out.intercepted=intercepted
      }else if(order.originId!==engagedRegionId){
        returnRaidTroops(s,order.originId,order.sentUnits)
      }
      out.changed=true
    }else{
      order.responseSeconds=nextResponse
      if(!raidApproaching(order)){
        const site=raidSite(order.siteId),regionId=site.regionId||site.id
        if(regionId!==engagedRegionId){
          const owner=regionOwner(s,regionId)
          if(owner==='enemy'){
            mergeEnemyUnits(regionRecord(s,regionId).enemies,order.sentUnits,site.type==='city')
            s.enemyReinforcement=null;out.arrived=order;out.changed=true
          }else if(owner==='player'||raidLocalUnits(s,site).length){
            if(s.raidAlerts.length<RAID_ALERT_LIMIT){
              const converted={id:order.id,siteId:order.siteId,originId:order.originId,force:order.force,responseSeconds:RAID_ARRIVAL_SECONDS,sentUnits:order.sentUnits,occupation:true}
              s.raidAlerts.push(converted)
              s.enemyReinforcement=null;out.alert=converted;out.changed=true
            }else if(order.originId!==engagedRegionId){
              returnRaidTroops(s,order.originId,order.sentUnits)
              s.enemyReinforcement=null;out.changed=true
            }
          }else{
            captureRaidSite(s,site,occupationUnits(order),true)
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
        cap=Math.min(RECRUITMENT.troopLimit,Math.round(Math.max(site.enemyTroops||2000,3000)*status.capMultiplier))
        gain=Math.max(120,Math.round((site.enemyTroops||2000)*.04*status.rateMultiplier))
      }else{
        const rule=populationRule(site.villageId)
        cap=Math.min(RECRUITMENT.troopLimit,Math.round(Math.max(120,(site.enemyTroops||60)*2.5)*status.capMultiplier))
        gain=Math.max(12,Math.round((12+(rule?.cap||200)*.03)*status.rateMultiplier))
      }
      const add=Math.min(gain,Math.max(0,cap-current))
      if(add>0){
        addEnemyRecruits(regionRecord(s,site.id),site,add,status.level)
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
          const sentUnits=buildWeaponMixUnits(force,status.level,false)
          const targetId=best.site.villageId??best.site.id
          s.enemyReinforcement={id:++s.raidSerial,siteId:targetId,originId:best.city.id,force,responseSeconds:RAID_RESPONSE_WINDOW,sentUnits,reinforcement:true}
          out.reinforced=s.enemyReinforcement;out.changed=true
        }
      }
    }
  }
  return out
}
export function raidDeployment(s,id){
  const alert=s.raidAlerts.find(alert=>alert.id===id),site=raidSite(alert?.siteId)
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
  for(const unit of raidLocalUnits(s,site)){
    const activity=formationActivity(s,unit.id,true)
    if(activity&&!allowed.includes(activity))continue
    const local=armoryUnitSite(s,unit.id)===site.id||base&&marchOrigin(s,unit.id)==='base'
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
  if(raidSite(alert.siteId).type==='city'){
    const formations=cityFormations(),regiment=formations[0]
    if(weights.length===1){
      const kind=[...formations].reverse().find(formation=>formation.min<=alert.force)||regiment
      return [{name:`敌1${kind.name}`,troops:alert.force,type:kind.id,weapon:weights[0][0]}]
    }
    const shares=shareCounts(weights.map(([,count])=>count),alert.force)
    return weights.map(([weapon],index)=>{
      const troops=shares[index]
      if(!troops)return null
      const kind=[...formations].reverse().find(formation=>formation.min<=troops)||regiment
      const label=weapon==='rifle'?'1':WEAPON_UNIT_LABEL[weapon]
      return {name:`敌${label}${kind.name}`,troops,type:kind.id,weapon}
    }).filter(Boolean)
  }
  const baseCount=alert.force<=40?1:alert.force<=120?Math.ceil(alert.force/60):alert.force<=600?Math.max(2,Math.ceil(alert.force/250)):Math.max(2,Math.ceil(alert.force/500))
  const count=Math.min(RAID_ENEMY_GROUP_LIMIT,alert.force>=tierMin('company')?Math.max(baseCount,weights.length):baseCount>1?Math.max(baseCount,weights.length):1)
  const totalWeight=weights.reduce((sum,[,value])=>sum+value,0)
  const shares=weights.length===1?Array.from({length:count},(_,i)=>Math.floor(alert.force/count)+(i<alert.force%count?1:0)):null
  if(weights.length>1&&count===weights.length){
    const wShares=shareCounts(weights.map(([,value])=>value/totalWeight),alert.force)
    return weights.map(([weapon],i)=>{
      const troops=wShares[i]
      if(!troops)return null
      const type=FORMATION_TYPES.find(kind=>troops<=kind.max)?.id||'army'
      return {name:`来袭敌${i+1}队`,troops,type,weapon}
    }).filter(Boolean)
  }
  const groupWeapons=[]
  if(weights.length===1){
    for(let i=0;i<count;i++)groupWeapons.push(weights[0][0])
  }else{
    const slots=shareCounts(weights.map(([,value])=>value/totalWeight),count)
    weights.forEach(([weapon],index)=>{for(let n=0;n<slots[index];n++)groupWeapons.push(weapon)})
    while(groupWeapons.length<count)groupWeapons.push(weights[0][0])
  }
  return Array.from({length:count},(_,i)=>{
    const troops=shares?shares[i]:Math.floor(alert.force/count)+(i<alert.force%count?1:0)
    const type=FORMATION_TYPES.find(kind=>troops<=kind.max)?.id||'army'
    return {name:`来袭敌${i+1}队`,troops,type,weapon:groupWeapons[i]||'rifle'}
  })
}
const occupationUnits=order=>raidSite(order.siteId).type==='city'?raidEnemyUnits(order):order.sentUnits
export function makeRaidBattle(deployment,ammoStock=null){
  const {alert,site,units}=deployment
  const battle=new CampaignBattle(1,units,raidEnemyUnits(alert),ammoStock,'raid:'+site.id,site?.type||null)
  // 来袭敌军成建制协同入场，保持正常射速，不再因兵力略少就被大幅削弱射速或逐个送死；每次来袭均携带手榴弹。
  battle.spawn=0
  battle.spawnInterval=.05
  battle.enemyIntervalMultiplier=RAID_ENEMY_INTERVAL
  battle.enemyGrenades=Math.max(2,Math.ceil(alert.force/10))
  battle.enemyGrenadesSpent=0
  battle.raidId=alert.id;battle.raidSiteId=site.id;battle.regionName=site.name
  return battle
}
export function resolveRaidAutomatically(battle){
  battle.autoRaidExchange=true
  // 无人亲自指挥时缺少掩体依托与实时集火，敌军压制更强、我方战损明显高于亲自指挥。
  battle.enemyIntervalMultiplier=AUTO_RAID_ENEMY_INTERVAL
  for(const unit of battle.units)unit.fire.grenades=!!battle.ammoStock?.grenades
  const step=.05,limit=180/step
  const holdX=battle.arena.expanded?battle.arena.minX+battle.arena.w*.35:battle.arena.maxX
  for(let tick=0;tick<limit&&!battle.done;tick++){
    for(const unit of battle.units){
      if(unit.hp<=0)continue
      let target=null,distance=Infinity
      for(const enemy of battle.enemies){
        const gap=Math.hypot(enemy.x-unit.x,enemy.y-unit.y)
        if(enemy.hp>0&&gap<distance){target=enemy;distance=gap}
      }
      // 自动应敌时进入射程才架炮，下一波目标较远时收炮前进。
      unit.fire.mortarAmmo=unit.groups.some(g=>g.weapon?.id==='mortar'&&battle.canFire(g)&&distance<g.weapon.range)
      const range=battle.attackRange(unit)
      const holdLine=battle.arena.expanded&&distance>850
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
    battle.update(step)
  }
  if(!battle.done){battle.won=raidRepelled(battle);battle.done=true}
}
export const raidRepelled=battle=>battle.pending===0&&!battle.enemies.some(unit=>unit.hp>0)
export function settleRaid(s,battle){
  if(!battle.settled&&!battle.won&&!raidRepelled(battle))battle.loseRemainingFactoryWorkers()
  return settle(s,battle)
}
function captureRaidSite(s,site,enemies,keepMarching=false){
  const id=site.regionId||site.id,record=regionRecord(s,id)
  if(!enemies.length||!record)return {occupied:false}
  const enemyTroops=enemies.reduce((total,unit)=>total+unit.troops,0)
  const baseLost=isRaidBase(s,site)
  record.enemies=enemies
  record.garrisonIds=[]
  if(baseLost)s.baseVillageId=null
  if(site.type==='village')evacuateVillage(s,site.id)
  else{
    if(site.type==='city')destroyArmory(s,id)
    delete s.gatheringTasks[id]
    for(const unit of s.formations)if(unit.splitOrigin===id)delete unit.splitOrigin
  }
  if(!keepMarching)s.marchingOrders=s.marchingOrders.filter(order=>order.kind==='village'?order.targetId!==site.id:order.targetId!==id)
  syncIdleBranches(s)
  return {occupied:true,enemyTroops,...(baseLost?{baseLost:true}:{})}
}
export function autoDefendRaid(s,id){
  const deployment=raidDeployment(s,id)
  if(!deployment.alert||!deployment.site)return null
  const {alert,site}=deployment
  if(regionOwner(s,site.regionId||site.id)==='enemy'){
    s.raidAlerts=s.raidAlerts.filter(entry=>entry.id!==id)
    returnAlertTroops(s,alert)
    return null
  }
  const deploymentCounts={deployedTroops:deployment.troops,unarmedTroops:deployment.unarmedTroops}
  let report
  if(deployment.ok){
    const battle=makeRaidBattle(deployment,s)
    const hunger=hungerStatus(s)
    for(const key of ['damageMultiplier','intervalMultiplier','speedMultiplier'])battle[key]=hunger[key]
    resolveRaidAutomatically(battle)
    const result=settleRaid(s,battle)
    const occupation=finishRaid(s,battle)
    report=raidReport(deployment.alert,battle.won?'won':'lost',{...result,...deploymentCounts,...occupation})
  }else{
    s.raidAlerts=s.raidAlerts.filter(alert=>alert.id!==id)
    const enemies=alert.occupation?occupationUnits(alert):raidEnemyUnits(alert)
    const occupation=captureRaidSite(s,site,enemies,alert.occupation===true||site.type==='city')
    report=raidReport(deployment.alert,'undefended',{...deploymentCounts,...occupation})
  }
  s.raidReports=[report,...s.raidReports].slice(0,RAID_REPORT_LIMIT)
  return report
}
export function finishRaid(s,battle){
  const site=raidSite(battle.raidSiteId)
  if(!site)return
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
