import {normalizeGateDamage,recordGateDamage,gateRepairs,REPAIR_HP} from './city-gates.js'
import {startingSquadTroops,buildEnemyUnitsByMix,rebalanceEnemyUnits,isEnemyFormationListValid} from './formation-types.js'
import {OCCUPIABLE_SITES,CITY_GARRISON_RANGES,mapRegion} from './world-map.js'
import {FORMATION_TYPES,baseGarrisonSiteId,detachGarrison,formationRoots,garrisonSite,isBaseGarrison,recallToStandby,stationAtBase,syncIdleBranches} from './state.js'
import {formationActivity} from './base.js'
import {campaignDeployment,shareCounts} from './campaign.js'
import {weaponById} from './weapons.js'
import {RECRUITMENT} from './logistics.js'
import {villageUnits,villageLocalUnits,recallGarrison,evacuateVillage,armorySiteIds,destroyArmory} from './villages.js'
import {awardRegionCaptureLoot} from './spoils.js'

function initialEnemies(site,troops=site.enemyTroops){
  if(!troops)return []
  return buildEnemyUnitsByMix(troops)
}
export const freshRegions=()=>({mapRegions:Object.fromEntries(OCCUPIABLE_SITES.map(site=>[site.id,{enemies:initialEnemies(site),garrisonIds:[]}]))})
export function generateStartingRegions(random){
  const mapRegions=Object.fromEntries(OCCUPIABLE_SITES.map(site=>[site.id,{enemies:[],garrisonIds:[]}]))
  const roll=(min,max)=>min+Math.floor(random()*(max-min+1))
  const coreVillages=OCCUPIABLE_SITES.filter(site=>!site.strategic)
  const strategicSites=type=>OCCUPIABLE_SITES.filter(site=>site.strategic&&site.type===type)
  const groups=[
    [coreVillages,roll(2,3)],
    ...['village','mountain','forest','river','city'].map(type=>{
      const sites=strategicSites(type)
      const [min,max]=type==='city'?[.7,.9]:[.45,.65]
      return [sites,roll(Math.ceil(sites.length*min),Math.floor(sites.length*max))]
    })
  ]
  for(const [sites,count] of groups){
    for(let i=0;i<count;i++){
      const index=roll(i,sites.length-1)
      const site=sites[index]
      sites[index]=sites[i]
      if(site.type==='city'){
        const range=CITY_GARRISON_RANGES[site.size]
        const min=Math.max(range.startMin,Math.ceil(site.enemyTroops*.85))
        const max=Math.min(range.startMax,Math.floor(site.enemyTroops*1.15))
        mapRegions[site.id].enemies=initialEnemies(site,roll(min,max))
      }else{
        mapRegions[site.id].enemies=initialEnemies(site,startingSquadTroops(site.strategic?roll(12,96):roll(FORMATION_TYPES[0].min,30)))
      }
    }
  }
  return {mapRegions}
}
export const regionRecord=(s,id)=>s.mapRegions?.[id]
// 外围村庄的驻军就是该村的村庄驻军（s.garrisons），其余据点仍用地区驻防记录。
export function regionUnits(s,id){
  const villageId=mapRegion(id)?.villageId
  if(villageId)return villageUnits(s,villageId)
  const ids=regionRecord(s,id)?.garrisonIds
  if(!ids?.length)return []
  const stationed=new Set(ids)
  return formationRoots(s).filter(u=>stationed.has(u.id))
}
export function regionLocalUnits(s,id){
  const villageId=mapRegion(id)?.villageId
  if(villageId)return villageLocalUnits(s,villageId)
  const stationed=regionUnits(s,id),stationedIds=new Set(stationed.map(unit=>unit.id))
  return [...stationed,...formationRoots(s).filter(unit=>!stationedIds.has(unit.id)&&unit.splitOrigin===id&&!['march','battle'].includes(formationActivity(s,unit.id,true)))]
}
export const regionEnemyTroops=(s,id)=>(regionRecord(s,id)?.enemies||[]).reduce((sum,u)=>sum+u.troops,0)
export const regionOwner=(s,id)=>regionEnemyTroops(s,id)>0?'enemy':(s.baseVillageId!=null&&(id===s.baseVillageId||mapRegion(id)?.villageId===s.baseVillageId))||regionUnits(s,id).length?'player':'neutral'
export function normalizeEnemyUnits(units){
  if(!Array.isArray(units))return []
  const types=FORMATION_TYPES.map(kind=>kind.id)
  const clean=units.slice(0,32).filter(unit=>unit&&Number.isSafeInteger(unit.troops)&&unit.troops>0&&unit.troops<=RECRUITMENT.troopLimit&&types.includes(unit.type)&&weaponById(unit.weapon).id===unit.weapon)
    .map((unit,index)=>({name:typeof unit.name==='string'?Array.from(unit.name).slice(0,16).join(''):`敌${index+1}部队`,type:unit.type,weapon:unit.weapon,troops:unit.troops}))
  return isEnemyFormationListValid(clean)?clean:rebalanceEnemyUnits(clean)
}
const VALID_WALL_SIDES=new Set(['west','east','north','south'])
function normalizeDefensePlan(rawPlan,validUnitIds){
  if(!rawPlan||typeof rawPlan!=='object'||Array.isArray(rawPlan))return null
  const clean={}
  for(const [key,slot] of Object.entries(rawPlan)){
    const id=Number(key)
    if(!Number.isSafeInteger(id)||!validUnitIds.has(id)||!slot||typeof slot!=='object')continue
    if(!Number.isFinite(slot.x)||!Number.isFinite(slot.y))continue
    const onWall=slot.onWall===true
    const wallSide=onWall&&VALID_WALL_SIDES.has(slot.wallSide)?slot.wallSide:null
    if(onWall&&!wallSide)continue
    clean[id]={x:Math.round(slot.x),y:Math.round(slot.y),onWall,...(wallSide?{wallSide}:{})}
  }
  return Object.keys(clean).length?clean:null
}
export function normalizeRegions(s,raw){
  Object.assign(s,freshRegions())
  const roots=formationRoots(s),rootIds=new Set(roots.map(u=>u.id)),taken=new Set(Object.values(s.garrisons||{}).flat())
  for(const site of OCCUPIABLE_SITES){
    const old=raw?.mapRegions?.[site.id],record=s.mapRegions[site.id]
    if(!old||typeof old!=='object')continue
    if(site.type==='city'){
      const damage=normalizeGateDamage(old.gateDamage)
      if(damage)record.gateDamage=damage
    }
    if(Array.isArray(old.enemies))record.enemies=normalizeEnemyUnits(old.enemies)
    if(record.enemies.length){
      const villageId=site.villageId
      if(villageId&&(s.garrisons[villageId]?.length||armorySiteIds(s).includes(villageId)))evacuateVillage(s,villageId)
      if(site.type==='city')destroyArmory(s,site.id)
      continue
    }
    if(Array.isArray(old.garrisonIds)){
      for(const id of old.garrisonIds){
        if(!taken.has(id)&&roots.some(u=>u.id===id)&&!formationActivity(s,id)){
          // 旧存档中外围村庄的地区驻军迁入对应的村庄驻军。
          if(site.villageId)(s.garrisons[site.villageId]||=[]).push(id);else record.garrisonIds.push(id)
          taken.add(id)
        }
      }
    }
    if(site.type==='city'){
      const plan=normalizeDefensePlan(old.defensePlan,rootIds)
      if(plan)record.defensePlan=plan
    }
  }
}
export function repairCityGates(s,id,side='all'){
  const record=regionRecord(s,id)
  if(!record||mapRegion(id)?.type!=='city'||regionOwner(s,id)!=='player')return {ok:false,message:'只能修复我方控制的城池'}
  const raid=s.raidAlerts.find(alert=>!alert.encounterId&&alert.siteId===id)
  if(raid){
    const fighting=!raid.originId||!Number.isFinite(raid.responseSeconds)||raid.responseSeconds<=45+1e-8
    return {ok:false,message:fighting?'正在自动应战中，战后才能修复城门':'敌军来袭，请在战后修复城门'}
  }
  const gates=gateRepairs(record).filter(g=>g.cost&&(side==='all'||side===g.side))
  const cost=gates.reduce((n,g)=>n+g.cost,0)
  if(!cost)return {ok:false,message:'城门无需修复'}
  const {ore,wood}=s.materials
  const spent=Math.min(cost,ore,wood)
  if(!spent||side==='all'&&spent<cost)return {ok:false,message:`木头和矿石各需 ${cost} 份`+(spent?'，可选择单扇城门分次修复':'，请先采集材料')}
  const damage=record.gateDamage
  let restored=0
  for(const g of gates){
    const points=Math.min(g.maxHp-g.hp,Math.min(g.cost,spent)*REPAIR_HP)
    damage[g.side]=g.hp+points
    restored+=points
  }
  s.materials.ore-=spent;s.materials.wood-=spent
  record.gateDamage=normalizeGateDamage(damage)
  return {ok:true,spent,restored,message:`${side==='all'?'城门':gates[0].name}恢复 ${restored} 点耐久 · 木头、矿石各消耗 ${spent} 份`}
}
export function regionDispatch(s,id,ids,fromGarrison=false){
  if(!mapRegion(id))return {ok:false,message:'请选择有效的地图地区'}
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return {ok:false,message:'请至少选择一支不同的独立部队'}
  const roots=formationRoots(s)
  if(ids.some(uid=>!roots.some(u=>u.id===uid)||formationActivity(s,uid,fromGarrison||isBaseGarrison(s,uid))))return {ok:false,message:'所选部队无法出发，请检查当前任务和驻防状态'}
  const units=roots.filter(u=>ids.includes(u.id))
  if(regionEnemyTroops(s,id)>0)return campaignDeployment(s,ids,fromGarrison)
  return {ok:true,units,troops:units.reduce((sum,u)=>sum+u.troops,0)}
}
export function occupyRegion(s,id,ids){
  const result=regionDispatch(s,id,ids)
  if(!result.ok)return result
  if(regionEnemyTroops(s,id)>0)return {ok:false,message:'该地区有敌军，必须战胜守军才能占领'}
  const site=mapRegion(id),record=regionRecord(s,id),baseId=baseGarrisonSiteId(s)
  for(const uid of ids){
    const u=s.formations.find(x=>x.id===uid);if(u)delete u.splitOrigin
    if(baseId!==null&&garrisonSite(s,uid)===baseId&&baseId!==id)detachGarrison(s,baseId,uid)
  }
  const list=site.villageId?(s.garrisons[site.villageId]||=[]):record.garrisonIds
  for(const uid of ids)if(!list.includes(uid))list.push(uid)
  syncIdleBranches(s)
  return {...result,message:'部队已进驻'+mapRegion(id).name}
}
export function recallRegion(s,id,unitId){
  const villageId=mapRegion(id)?.villageId;if(villageId)return recallGarrison(s,villageId,unitId)
  const record=regionRecord(s,id)
  if(!record?.garrisonIds.includes(unitId))return {ok:false,message:'该部队不在此处驻防'}
  if(formationActivity(s,unitId,true))return {ok:false,message:'请先结束该部队正在执行的任务'}
  const baseId=baseGarrisonSiteId(s)
  const result=recallToStandby(s,unitId)
  if(!result.ok)return result
  const unit=s.formations.find(u=>u.id===unitId)
  const hasLivingParent=unit?.splitParent!==undefined&&s.formations.some(p=>p.id===unit.splitParent&&p.id!==unit.id)
  if(result.destination==='base'&&id===baseId&&!hasLivingParent){
    return {ok:true,destination:'base',message:'该部队已在总部驻守'}
  }
  detachGarrison(s,id,unitId)
  if(result.destination==='base'&&!result.waitingForParent){
    if(hasLivingParent){if(baseId!==null&&unit)unit.splitOrigin=baseId}
    else stationAtBase(s,unitId)
  }
  syncIdleBranches(s)
  return result
}
export function survivingEnemyUnits(battle){
  const active=battle.enemies.filter(unit=>unit.hp>0)
  if(battle.siege?.originalGarrison?.length){
    const total=active.reduce((sum,u)=>sum+Math.ceil(u.hp),0)
    if(total<=0)return []
    const orig=battle.siege.originalGarrison
    const counts=shareCounts(orig.map(u=>Math.max(1,u.troops||1)),total)
    return rebalanceEnemyUnits(orig.map((u,i)=>({...u,troops:counts[i]})).filter(u=>u.troops>0))
  }
  const raw=[...active.map(unit=>({name:unit.name,type:unit.type,weapon:unit.weapon,troops:Math.ceil(unit.hp)})),...(battle.regionEnemyQueue||[]).map(unit=>({...unit}))]
  return rebalanceEnemyUnits(raw)
}
export function resolveRegionBattle(s,battle,random=Math.random){
  const record=regionRecord(s,battle.regionId)
  if(!record||battle.regionResolved)return null
  battle.regionResolved=true
  recordGateDamage(record,battle.siege)
  const openingEnemies=Math.max(Math.floor(battle.enemyTroops||0),record.enemies.reduce((sum,u)=>sum+u.troops,0))
  record.enemies=battle.won?[]:survivingEnemyUnits(battle)
  let loot=null
  if(battle.won){
    const surviving=new Set(formationRoots(s).map(u=>u.id))
    const winners=battle.regionDeployedIds.filter(id=>surviving.has(id)),villageId=mapRegion(battle.regionId)?.villageId
    for(const uid of winners){const u=s.formations.find(x=>x.id===uid);if(u)delete u.splitOrigin}
    if(villageId)s.garrisons[villageId]=[...new Set([...(s.garrisons[villageId]||[]),...winners])];else record.garrisonIds=[...new Set([...record.garrisonIds,...winners])]
    if(!battle.raidId&&!battle.encounterId&&openingEnemies>0){
      loot=awardRegionCaptureLoot(s,openingEnemies,random)
    }
  }
  syncIdleBranches(s)
  return {regionId:battle.regionId,occupied:regionOwner(s,battle.regionId)==='player',...(loot?{loot}:{})}
}
