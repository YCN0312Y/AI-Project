import { C,box,text,line,circle,icon,tank,poly,brackets,weaponArt,weaponPlate,coverArt,regionRoads } from './art.js'
import {supplyArt,supplyPlate} from './supply-art.js'
import { coverAt } from './covers.js'
import { battleAtmosphere,weatherBadge } from './weather-art.js'
import { VISION_MODES,drawGuardFields,guardHeading } from './vision-art.js'
import {baseRegionMap,villageFields,mapFlag,siteArt,overviewPin,plate,compass,atlasMargins,mapFrame,crest,title,buttonFace,modalFrame,battleGround,fieldLabels,siegeCovers,siegeLabels,tacticalMarker,UNIT_COLORS} from './atlas.js'
import { REGION_ZOOM,MAP_BOUNDS,MAP_VIEW,MAP_LOCAL_VILLAGES,MAP_REGIONS,MAP_REGION_ROADS,REGION_KINDS,MAP_TERRAIN_STYLES,MAP_FLAG_COLORS,mapBase,mapBaseSite,mapRegion,mapVillage,MAP_ROADS,MAP_TRAILS,MAP_FIELDS,mapField,mapLocation,mapMarkerScale,createCamera,mapToScreen,screenToMap,anchorCamera,zoomCamera,panCamera,fitCamera,focusCamera,constrainCamera } from './world-map.js'
import {regionRecord,regionUnits,regionLocalUnits,regionEnemyTroops,regionOwner,regionDispatch,occupyRegion,recallRegion,resolveRegionBattle} from './regions.js'
import {advanceEncounters,encounterBattle,encounterStrength,encounterLabels,encounterEnvironments,stepEncounter,finishEncounter,supportOptions,sendSupport,safeHaven,removeEncounterReport,clearEncounterReports} from './encounters.js'
import {startMarch,transferUnitsAt,startGarrisonTransfer,startRetreatMarch,startRecallMarch,marchOrigin,marchOriginInfo,previewMarchReroute,rerouteMarch,returnMarchToOrigin,advanceMarches,marchPosition,marchUnitPositions,marchTarget,marchRegionId,routeLength,MARCH_SPEED} from './marching.js'
import {farmTravelPosition,farmRouteLength,FARM_TRAVEL_SPEED} from './farm-travel.js'
import { SAVE_KEY,MODES,GOODS,MISSIONS,FORMATION_TYPES,normalizeSave,validateSavePassphrase,exportSaveCode,exportSaveJson,importSaveData,formation,baseForces,garrisonSite,isBaseGarrison,formationName as unitName,lineageRows,formationRoots,formationPool,formationParent,previewFormationMerge,mergeFormations,unmergeFormation,formationResources,autoFormationWeapons,formationMinimum,validateFormation,setFormation,removeFormation,garrisonSplitTypes,splitGarrisonUnit,purchase,purchaseWeapon,claim,settle,applyBattleLosses,applyWarehouseFoodAdjustment,applyRequestedRiceSupply } from './state.js'
import { WEAPONS,FIREARM_WEAPONS,firearmCount,weaponById } from './weapons.js'
import { formationScaleLabel } from './formation-types.js'
import { Battle } from './battle.js'
import { CampaignBattle,campaignDeployment,combatGroups,BATTLE_STANCES,battleStance,pickBattleWeather,EXPANDED_ARENA,createCityDefensePreview,placeCityDefender,defaultCityDefensePositions } from './campaign.js'
import { reinforcementCapacity,reinforcementWeapons,validateReinforcement,reinforceFormation,formationEditActivity,rejoinFormation,syncIdleBranches,formationOccupancy,BASE_RESERVE_ACTOR_ID } from './state.js'
import { createNewGameSave,chooseStartingBase,baseRelocationError,relocateBase,missionProgress } from './state.js'
import { FOODS,FISH,DISHES,RECRUITMENT,RATIONS,foodStock,rationStock,mealCost,recruitmentInterval,validateDonation,mobilizationStatus,donationTaste,validateCooking,cookDish,hungerStatus,recruitmentFoodCost,mobilizationRecord,mobilizationSites,migrateVillageMobilization,serveMealNow,enableAllVillageMobilization,setAllVillagesMobilizing,donateAllVillages } from './logistics.js'
import {stationTroops,recallGarrison,placeVillageFacility,removeVillageFacility,armoryTransferError,transferArmory,armorySiteIds,isArmorySite,armoryLocalUnits,villageUnits,villageLocalUnits,villageOfFormation,villageName,isVillage,villageControlled,villageEnemyTroops,villageRegionId,controlledVillages,ARMORY_LIMIT,ARMORY_BUILD_COST,ARMORY_DISMANTLE_REFUND,missingArmoryMaterials} from './villages.js'
import {availableWorkforce,dutyTypes,DUTY_TYPES,PROJECT_UNIT_LIMIT,taskWorkersFrom} from './workforce.js'
import {populationRule,villagePopulation} from './population.js'
import { syncShop,purchaseQuote,shopAvailable,shopSells } from './shop.js'
import { FARM,fieldCooldown,CROPS,helpHarvestYield,farmWorkers,farmTasks,farmTaskAt,farmLocalUnits,farmReserveAvailable,startFarming,cancelFarming,formationActivity,activityLabel,assignFormations,releaseFormations } from './base.js'
import { advanceEconomy } from './economy.js'
import {PRODUCTS,FACILITY_INTERVAL,armoryTaskKey,facilityRunning,productionInventory,productionCapacity,productionMaterialLimit,startProduction,recallFacility} from './facilities.js'
import {MATERIALS,MATERIAL_LIMIT,GATHER_INTERVAL,gatheringOptions,gatheringName,gatheringStock,gatheringEntries,availableGatheringUnits,startGathering,stopGathering} from './gathering.js'
import {RAID_ALERT_LIMIT,advanceRaids,advanceEnemyOccupation,advanceEnemyGrowth,enemyAlertStatus,clearRaidReports,removeRaidReport,raidSite,raidOrigin,raidOrigins,raidEquipmentNames,raidApproaching,raidMarches,raidInterception,raidReportStatus,raidRepelled,raidDeployment,raidDefenders,assignRaidDefenders,makeRaidBattle,autoDefendRaid,settleRaid,finishRaid} from './raids.js'
import { initMusic,setMusicEnabled,setMusicPaused,updateMusic,unlockMusic,pumpMusic } from './music.js'
const inside=(p,b)=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h
const number=value=>value.toLocaleString()
const battleAmmo=GOODS.filter(item=>item.category==='ammo')
const ALL_MAP_SITES=[...MAP_LOCAL_VILLAGES,...MAP_REGIONS]
const ALL_MAP_LANDMARKS=[...ALL_MAP_SITES,...MAP_FIELDS]
const ALL_MAP_ROADS=[...MAP_TRAILS,...MAP_ROADS,...MAP_REGION_ROADS]
function drawGrenadeBurst(c,f){
  c.save()
  const hostile=!!f.hostile
  if(f.life>.4){
    const t=(.64-f.life)/.24,dx=f.x-f.fromX,dy=f.y-f.fromY
    const arc=Math.min(65,22+Math.hypot(dx,dy)*.23)
    const x=f.fromX+dx*t,y=f.fromY+dy*t-4*arc*t*(1-t)
    c.beginPath();c.moveTo(f.fromX,f.fromY)
    c.quadraticCurveTo(f.fromX+dx*t/2,f.fromY+dy*t/2-2*arc*t,x,y)
    c.setLineDash([4,4]);c.strokeStyle=hostile?'#ff7a5c':'#ffe09b';c.lineWidth=2;c.stroke();c.setLineDash([])
    if(f.count>1)text(c,'×'+f.count,x+13,y-10,13,hostile?'#ff8d72':C.gold,700)
    c.translate(x,y);c.rotate(t*5);supplyArt(c,'grenades',0,0,24)
  }else{
    const t=1-f.life/.4,r=f.radius*(1-(1-t)**3)
    c.globalAlpha=1-t
    circle(c,f.x,f.y,r,hostile?'#ff4c3938':'#ffab3938')
    c.beginPath();c.arc(f.x,f.y,r,0,Math.PI*2);c.strokeStyle=hostile?'#ff7a5c':'#ffcc74';c.lineWidth=2;c.stroke()
    for(let i=0;i<10;i++){
      const a=i*2.4,dx=Math.cos(a)*r,dy=Math.sin(a)*r
      line(c,f.x+dx*.4,f.y+dy*.4,f.x+dx*.8,f.y+dy*.8,hostile?'#ff6d52':'#ffb448',2)
    }
    circle(c,f.x,f.y,15*(1-t),hostile?'#ffd7c5':'#fff4c5')
  }
  c.restore()
}
function drawLoadoutBadge(c,unit,x,y){
  const equipped=Object.values(unit.weapons).reduce((sum,count)=>sum+count,0)
  const [label,color,fill,width]=equipped===0?['无武器',C.red,'#3e2c25',59]:equipped>=unit.troops
    ?['满配',C.olive,'#35432c',47]
    :[`部分配发 ${equipped}/${unit.troops}`,C.gold,'#3e3524',128]
  box(c,x,y-9,width,18,fill,3)
  text(c,label,x+width/2,y,label.length>13?11:13,color,700,'center')
}
const weaponSupplyLabels=counts=>WEAPONS.filter(weapon=>counts?.[weapon.id]>0).map(weapon=>`${weapon.name} ×${number(counts[weapon.id])}`)
function capturedSuppliesLabel(result){
  const items=weaponSupplyLabels(result.capturedWeapons)
  if(result.capturedBullets>0)items.push(`子弹 ${number(result.capturedBullets)} 发`)
  return items.join(' · ')
}
const gatheringAction=id=>id===FISH.id?'捕鱼':`采集${gatheringName(id)}`
const materialAmountsLabel=amounts=>Object.entries(amounts).map(([id,amount])=>`${number(amount)} ${gatheringName(id)}`).join(' + ')
const rosterRowX=depth=>312+Math.min(depth,3)*28
const DISPATCH_VIEW={x:312,y:353,w:813,h:222}
const DISPATCH_ROW_HEIGHT=53,DISPATCH_CARD_HEIGHT=43
const FORMATION_LIST_VIEW={x:312,y:353,w:813,h:244}
const BATTLE_VIEW={x:0,y:116,w:1440,h:551},BATTLE_MIN_ZOOM=.65,BATTLE_MAX_ZOOM=2
const ORPHAN_ROSTER='orphan-branches'
const formationRosterParent=(s,unit)=>formationParent(s,unit.id)||s.formations.find(parent=>parent.id===unit.splitParent&&parent.id!==unit.id)
function splitParentState(s,unit){
  if(unit?.splitParent===undefined)return {hasParent:false,sameSite:false}
  const parent=s.formations.find(item=>item.id===unit.splitParent&&item.id!==unit.id)
  if(!parent)return {hasParent:false,sameSite:false}
  let host=parent,up=formationParent(s,host.id)
  while(up){host=up;up=formationParent(s,host.id)}
  return {hasParent:true,sameSite:marchOrigin(s,unit.id)===marchOrigin(s,host.id)}
}
const orphanBranches=s=>formationRoots(s).filter(unit=>unit.splitParent!==undefined&&!formationRosterParent(s,unit))
function formationRosterRows(s,units){
  const levelOf=unit=>FORMATION_TYPES.findIndex(kind=>kind.id===unit.type)
  const rootLevels=new Map(units.map(unit=>[unit.id,levelOf(unit)]))
  return lineageRows(s.formations).flatMap(row=>{
    const {unit,depth}=row,rootLevel=rootLevels.get(unit.id)??rootLevels.get(unit.splitParent)
    if(rootLevel===undefined)return []
    rootLevels.set(unit.id,rootLevel)
    // 缩进按编制级别显示，折叠仍沿实际分队关系处理。
    const step=Math.min(28,84/Math.max(1,rootLevel))
    return [{...row,indent:Math.min(84,Math.max(depth,rootLevel-levelOf(unit))*step)}]
  })
}
function deploymentTiers(s){
  const units=new Map(s.formations.map(unit=>[unit.id,unit]))
  const mergedParents=new Map(s.formations.flatMap(unit=>(unit.children||[]).map(id=>[id,unit])))
  const tiers=new Map()
  return unit=>{
    const path=new Set()
    let current=unit,tier
    while(!path.has(current.id)){
      if(tiers.has(current.id)){tier=tiers.get(current.id);break}
      path.add(current.id)
      const parent=mergedParents.get(current.id)||units.get(current.splitParent)
      if(!parent){
        const original=current.splitPrefix?.split('-')[0].replace(/^\d+/,'')
        tier=FORMATION_TYPES.find(kind=>kind.name===original)?.id||current.type
        break
      }
      current=parent
    }
    tier||=unit.type
    for(const id of path)tiers.set(id,tier)
    return tier
  }
}
const filterDispatchRows=(rows,tier)=>!tier||tier==='all'?rows:rows.filter(row=>row.tier===tier)
function visibleRosterRows(rows,collapsed){
  let hiddenBelow=null
  const visible=[]
  rows.forEach((row,i)=>{
    if(hiddenBelow!==null&&row.depth>hiddenBelow)return
    const hasChildren=(rows[i+1]?.depth??-1)>row.depth
    const folded=hasChildren&&collapsed.has(row.unit.id)
    hiddenBelow=folded?row.depth:null
    visible.push({...row,hasChildren,folded})
  })
  return visible
}
function dispatchRows(s,combat,fromGarrison=false,targetRegionId=null){
  const gatheringLabels=new Map(),tierOf=deploymentTiers(s)
  for(const [siteId,task] of gatheringEntries(s)){
    const location=mapRegion(siteId)?.name,label=`${location?location+' · ':''}${gatheringAction(task.material)}`
    for(const id of task.unitIds)gatheringLabels.set(id,label)
  }
  return lineageRows(formationRoots(s)).map(({unit,depth})=>{
    const activity=formationActivity(s,unit.id),atBase=isBaseGarrison(s,unit.id),busy=formationActivity(s,unit.id,atBase)
    const station=villageOfFormation(s,unit.id)
    const stationed=['garrison','region'].includes(activity)
    const alreadyHere=targetRegionId!=null&&garrisonSite(s,unit.id)===targetRegionId
    const canSplit=stationed&&!alreadyHere&&!formationActivity(s,unit.id,true)&&garrisonSplitTypes(s,unit).length>0
    const ready=!alreadyHere&&(!busy||(fromGarrison&&stationed))
    const activityStatus=activity==='gathering'?gatheringLabels.get(unit.id)||activityLabel(activity):activityLabel(activity)
    const ranged=combat&&Math.min(unit.troops,WEAPONS.reduce((sum,weapon)=>sum+(s[weapon.ammo]>0?unit.weapons[weapon.id]:0),0))
    const readyTag=atBase?'总部驻守':'待命'
    const status=alreadyHere?'已在本地驻防':busy?`${station?villageName(station)+' · ':''}${activityStatus}`:!combat?`${readyTag} · 可调入`:!ranged?(s.grenades?`${readyTag} · 手榴弹 / 近战`:`${readyTag} · 仅近战`):ranged<unit.troops?`${readyTag} · ${unit.troops-ranged} 人近战`:`${readyTag} · 可出战`
    return {unit,depth,canSplit,ready,status,tier:tierOf(unit)}
  })
}
function dispatchSelection(rows,ids){
  const ready=new Map(rows.filter(row=>row.ready).map(({unit})=>[unit.id,unit.troops])),selected=ids.filter(id=>ready.has(id))
  return {ids:selected,total:selected.reduce((sum,id)=>sum+ready.get(id),0)}
}
function mapGarrisonLines(units,localTroops=unit=>unit.troops){
  const rows=lineageRows(units)
  const lines=rows.slice(0,rows.length>3?2:3).map(({unit})=>{
    const present=localTroops(unit),away=unit.troops-present
    return unitName(unit)+' '+number(present)+'人'+(away>0?'(外'+number(away)+')':'')
  })
  if(rows.length>3)lines.push('另有 '+(rows.length-2)+' 支')
  return lines
}
function baseDisplayForces(s){
  const home=raidSite(s.baseVillageId)
  if(!home)return {...baseForces(s),garrisonCount:0}
  const defenders=raidDefenders(s,home),counts=new Map(defenders.map(unit=>[unit.id,unit.troops]))
  const garrison=home.type==='village'?villageUnits(s,home.id):regionUnits(s,home.id),garrisonIds=new Set(garrison.map(unit=>unit.id))
  const otherUnits=formationRoots(s).filter(unit=>counts.has(unit.id)&&!garrisonIds.has(unit.id))
  return {
    units:[...garrison,...otherUnits],garrisonCount:garrison.length,
    unassigned:counts.get(BASE_RESERVE_ACTOR_ID)||0,
    troops:defenders.reduce((total,unit)=>total+unit.troops,0),
    localTroops:unit=>counts.get(unit.id)||0
  }
}
// 在地图坐标中避开名牌下方的田地，平移或缩放时保持相对位置。
function mapPlateOffset(site,half,bottom){
  for(const field of MAP_FIELDS){
    const edge=(field.y-field.h/2-site.y)*REGION_ZOOM
    if(edge<0||edge>=bottom+5)continue
    const dx=(site.x-field.x)*REGION_ZOOM
    const overlap=half+field.w/2*REGION_ZOOM+5-Math.abs(dx)
    if(overlap>0)return dx<0?-overlap:overlap
  }
  return 0
}
export class Game {
  constructor(options={}){
    this.saveTransfer=options.saveTransfer===true
    this.startScreenEnabled=options.startScreen===true
    this.startScreenOpen=false
    this.canvas=wx.createCanvas();this.ctx=this.canvas.getContext('2d',{alpha:false})
    let stored=null
    try{stored=wx.getStorageSync(SAVE_KEY)}catch{}
    if(!stored||typeof stored!=='object'||Array.isArray(stored))stored=null
    this.save=normalizeSave(stored)
    const adjusted=!!stored&&applyWarehouseFoodAdjustment(this.save)
    const supplied=!!stored&&options.applyRequestedRiceSupply===true&&applyRequestedRiceSupply(this.save)
    const removedMedical=stored&&(
      ['medkits','bandages','wounded','medicalTasks','bandageTask','heavyTreatmentStages','pendingBattleCasualties'].some(key=>Object.hasOwn(stored,key))||
      ['medkits','bandages'].some(key=>Object.hasOwn(stored.shopStock??{},key))||Object.hasOwn(stored.facilityVillages??{},'medical')
    )
    const removedTraining=!!stored&&['trainingTask','villageTrainingTasks','trainingSessions','reserveTrainingXp'].some(key=>Object.hasOwn(stored,key))
    const migrated=!!stored&&migrateVillageMobilization(this.save)
    const renumbered=!!stored&&stored.formationNumberVersion!==this.save.formationNumberVersion
    const migratedEnemyLoadout=!!stored&&stored.enemyLoadoutVersion!==this.save.enemyLoadoutVersion
    const mergedBullets=!!stored&&!Number.isFinite(stored.bullets)
    const removedMerit=!!stored&&Object.hasOwn(stored,'xp')
    const globalized=enableAllVillageMobilization(this.save)
    this.choosingBase=this.save.baseVillageId===null
    this.scene='world-map';this.mapSelected=this.choosingBase?null:'base'
    this.mapCamera=this.choosingBase?fitCamera({}):createCamera(mapBase(this.save))
    this.modal=null;this.buttons=[];this.dirty=true;this.toast=null;this.pressed=false;this.last=0;this.acc=0
    if(!stored||adjusted||supplied||removedMedical||removedTraining||migrated||renumbered||migratedEnemyLoadout||mergedBullets||removedMerit||globalized||stored.baseVillageId!==this.save.baseVillageId)this.persist()
    this.resize();wx.onWindowResize?.(()=>this.resize())
    initMusic(this.save);updateMusic(this.scene,true)
    wx.onTouchStart(e=>this.touch(e));wx.onTouchMove(e=>this.touchMove(e))
    wx.onTouchEnd(e=>this.touchEnd(e));wx.onTouchCancel?.(()=>this.cancelTouch())
    wx.onMouseWheel?.(e=>this.mouseWheel(e))
    this.logisticsActive=true;this.logisticsSaveElapsed=0
    wx.onHide?.(()=>{this.logisticsActive=false;if(this.scene==='battle'&&!this.battle.done){this.modal='pause';this.dirty=true}this.cancelTouch();this.persist();updateMusic(this.scene,false)})
    wx.onShow?.(()=>{this.logisticsActive=true;this.last=0;updateMusic(this.scene,true)})
    this.tick=this.tick.bind(this);requestAnimationFrame(this.tick)
    if(this.startScreenEnabled)this.openStartScreen()
  }
  openStartScreen(){
    if(!this.startScreenEnabled||typeof wx==='undefined'||!wx.openStartScreen)return false
    this.startScreenOpen=true
    this.modal=null
    this.cancelTouch()
    setMusicPaused(true)
    const existingSave=this.save.baseVillageId!==null?{name:this.save.name,troops:this.save.troops,coins:this.save.coins}:null
    const resume=()=>{
      this.startScreenOpen=false
      this.last=0
      unlockMusic()
      setMusicPaused(this.paused)
      updateMusic(this.scene,true)
      this.dirty=true
    }
    wx.openStartScreen({
      existingSave,
      onContinue:()=>resume(),
      onNewGame:()=>{
        this.startScreenOpen=false
        this.paused=false
        if(this.save.baseVillageId!==null)this.restartGame()
        else this.openWorldMap()
        unlockMusic()
        setMusicPaused(false)
        updateMusic(this.scene,true)
      },
      onImport:(raw,pass)=>{
        const res=this.applyImportedSave(raw,pass)
        if(res.ok){
          this.startScreenOpen=false
          unlockMusic()
          setMusicPaused(false)
          updateMusic(this.scene,true)
        }
        return res
      },
    })
    return true
  }
  exitGame(){
    this.persist()
    if(this.startScreenEnabled&&typeof wx!=='undefined'&&wx.openStartScreen){
      this.openStartScreen()
      return
    }
    if(typeof wx!=='undefined'&&wx.exitMiniProgram){
      wx.exitMiniProgram()
      return
    }
    this.modal=null
    this.notify('当前进度已保存，可直接关闭页面')
  }
  persist(){try{wx.setStorageSync(SAVE_KEY,this.save)}catch{this.notify('存档空间不可用，本次进度暂存于内存')}}
  notify(message){this.toast={message,until:Date.now()+2500};this.dirty=true}
  resize(){
    const i=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync();this.vw=i.windowWidth;this.vh=i.windowHeight
    this.mobile=Math.min(this.vw,this.vh)<=520||(typeof window!=='undefined'&&!!window.matchMedia?.('(pointer: coarse)').matches)
    this.dpr=Math.min(i.pixelRatio||1,this.mobile?1.15:1.5);this.canvas.width=Math.round(this.vw*this.dpr);this.canvas.height=Math.round(this.vh*this.dpr)
    const a=i.safeArea||{left:0,top:0,right:this.vw,bottom:this.vh}
    this.scale=Math.min((a.right-a.left)/1440,(a.bottom-a.top)/810)
    this.ox=a.left+(a.right-a.left-1440*this.scale)/2
    this.oy=a.top+(a.bottom-a.top-810*this.scale)/2
    if(this.mapCamera&&this.scale>0){
      this.mapCamera.view={...MAP_VIEW,x:-this.ox/this.scale,w:this.vw/this.scale}
      constrainCamera(this.mapCamera)
    }
    this.cancelTouch();this.dirty=true
  }
  get mapView(){return this.mapCamera?.view||MAP_VIEW}
  get battleView(){const view=this.mapView;return {x:view.x,y:BATTLE_VIEW.y,w:view.w,h:BATTLE_VIEW.h}}
  battleArena(){
    if(this.scene==='city-defense')return EXPANDED_ARENA
    return this.battle?.arena||{x:0,y:BATTLE_VIEW.y,w:1440,h:BATTLE_VIEW.h,minX:75,maxX:1310,minY:175,maxY:600,expanded:false}
  }
  battleFitZoom(arena=this.battleArena()){
    return arena.expanded?Math.min(1440/arena.w,BATTLE_VIEW.h/arena.h):1
  }
  battleCanPan(cam=this.getBattleCamera()){
    const arena=this.battleArena()
    return arena.w*cam.zoom>1442||arena.h*cam.zoom>BATTLE_VIEW.h+2
  }
  getBattleCamera(){
    const owner=this.scene==='city-defense'?this.cityDefense:this.battle
    if(!this.battleCamera||this.battleCameraBattle!==owner){
      this.battleCameraBattle=owner
      const arena=this.battleArena(),fit=this.battleFitZoom(arena)
      this.battleCamera={x:arena.x+arena.w/2,y:arena.y+arena.h/2,zoom:fit}
    }
    return this.battleCamera
  }
  constrainBattleCamera(cam=this.getBattleCamera()){
    const arena=this.battleArena(),fit=this.battleFitZoom(arena)
    const minZ=arena.expanded?fit:BATTLE_MIN_ZOOM,maxZ=arena.expanded?1.8:BATTLE_MAX_ZOOM
    cam.zoom=Math.max(minZ,Math.min(maxZ,cam.zoom||fit))
    const halfW=720/cam.zoom,halfH=BATTLE_VIEW.h/(2*cam.zoom)
    const minX=arena.x+halfW,maxX=arena.x+arena.w-halfW
    const minY=arena.y+halfH,maxY=arena.y+arena.h-halfH
    cam.x=minX>=maxX?arena.x+arena.w/2:Math.max(minX,Math.min(maxX,cam.x))
    cam.y=minY>=maxY?arena.y+arena.h/2:Math.max(minY,Math.min(maxY,cam.y))
    return cam
  }
  screenToBattle(p){
    const cam=this.constrainBattleCamera(),cy=BATTLE_VIEW.y+BATTLE_VIEW.h/2
    return {x:cam.x+(p.x-720)/cam.zoom,y:cam.y+(p.y-cy)/cam.zoom}
  }
  anchorBattleCamera(zoom,anchor,screen){
    const cam=this.getBattleCamera(),arena=this.battleArena(),fit=this.battleFitZoom(arena)
    const minZ=arena.expanded?fit:BATTLE_MIN_ZOOM,maxZ=arena.expanded?1.8:BATTLE_MAX_ZOOM
    const cy=BATTLE_VIEW.y+BATTLE_VIEW.h/2
    cam.zoom=Math.max(minZ,Math.min(maxZ,zoom))
    cam.x=anchor.x-(screen.x-720)/cam.zoom
    cam.y=anchor.y-(screen.y-cy)/cam.zoom
    return this.constrainBattleCamera(cam)
  }
  zoomBattleCamera(factor,screen={x:720,y:BATTLE_VIEW.y+BATTLE_VIEW.h/2}){
    const cam=this.getBattleCamera(),anchor=this.screenToBattle(screen)
    return this.anchorBattleCamera(cam.zoom*factor,anchor,screen)
  }
  panBattleCamera(dx,dy){
    const cam=this.getBattleCamera()
    cam.x-=dx/cam.zoom;cam.y-=dy/cam.zoom
    return this.constrainBattleCamera(cam)
  }
  resetBattleCamera(){
    const cam=this.getBattleCamera(),arena=this.battleArena()
    cam.x=arena.x+arena.w/2;cam.y=arena.y+arena.h/2;cam.zoom=this.battleFitZoom(arena)
    return cam
  }
  point(e){const t=e?.touches?.[0]||e?.changedTouches?.[0];return t?this.inputPoint(t):null}
  inputPoint(t){return {x:(t.clientX-this.ox)/this.scale,y:(t.clientY-this.oy)/this.scale}}
  commandAt(p){
    if(!p||!inside(p,this.battleView))return
    const wp=this.screenToBattle(p),a=this.battleArena()
    const inBounds=a.expanded
      ?(wp.x>=a.x&&wp.x<=a.x+a.w&&wp.y>=a.y&&wp.y<=a.y+a.h)
      :(wp.x>=0&&wp.x<=1440&&wp.y>150&&wp.y<645)
    if(inBounds){
      const cam=this.getBattleCamera()
      const hitScale=cam.zoom<1?Math.min(1.8,1/Math.pow(cam.zoom,.6)):1
      if(this.scene==='city-defense'){this.commandCityDefense(wp,hitScale);return}
      const b=this.battle
      const handled=b.command(wp.x,wp.y,hitScale)
      if(b.lastGateToggle?.message){this.notify(b.lastGateToggle.message);b.lastGateToggle=null}
      else if(b.lastMoveHint){this.notify(b.lastMoveHint);b.lastMoveHint=null}
      else if(!handled&&b.units){
        if(!b.selectedUnit)this.notify('先点击一支部队，再点击地面下达移动命令')
        else if(b.mortarDeployed(b.selectedUnit))this.notify('迫击炮已架设，先点击迫击炮弹收炮再移动')
      }
    }
  }
  command(e){this.commandAt(this.point(e))}
  cancelTouch(){this.pressed=false;this.mapGesture=null;this.rosterGesture=null;this.raidScrollGesture=null;this.battleGesture=null}
  touchMove(e){
    if(this.paused)return
    if(this.raidScrollGesture){
      const g=this.raidScrollGesture,p=this.point(e)
      if(!p||e.touches.length!==1||g.cancelled)return
      if(Math.hypot(p.x-g.start.x,p.y-g.start.y)>8/(this.scale||1))g.moved=true
      if(g.moved&&this.raidListScroll){this.raidAlertScroll=Math.min(this.raidListScroll.max,Math.max(0,g.offset-(p.y-g.start.y)));this.dirty=true}
      return
    }
    const gesture=this.rosterGesture
    if(gesture){
      const p=this.point(e)
      if(!p||e.touches.length!==1||gesture.cancelled)return
      if(Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)>8/(this.scale||1))gesture.moved=true
      if(gesture.moved){
        const delta=gesture.axis==='x'?(p.x-gesture.start.x):(p.y-gesture.start.y)
        this.scrollRoster(gesture.offset+delta*gesture.direction)
      }
      return
    }
    if(this.scene==='world-map'&&!this.modal){this.moveMapGesture(e);return}
    if((this.scene==='battle'||this.scene==='city-defense')&&!this.modal&&this.battleGesture){this.moveBattleGesture(e);return}
    if(this.pressed&&this.scene==='battle'&&!this.modal&&!this.battle.units)this.command(e)
  }
  touchEnd(e){
    this.pressed=false
    if(this.paused)return
    if(this.raidScrollGesture){
      const g=this.raidScrollGesture,p=this.point(e)
      this.raidScrollGesture=null
      if(!g.cancelled&&!g.moved&&!e?.touches?.length&&p&&Math.hypot(p.x-g.start.x,p.y-g.start.y)<=8/(this.scale||1)){
        const b=[...this.buttons].reverse().find(btn=>btn.id.startsWith('raid-alert-')&&inside(p,btn))
        if(b){b.fn();this.dirty=true}
      }
      return
    }
    if(this.rosterGesture){
      const gesture=this.rosterGesture,p=this.point(e)
      this.rosterGesture=null
      if(!gesture.cancelled&&!gesture.moved&&!e?.touches?.length&&p&&inside(p,gesture.view)&&this.rosterScrollActive(gesture)&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)<=8/(this.scale||1)){
        const button=[...this.buttons].reverse().find(button=>inside(p,button))
        if(button){button.fn();this.dirty=true}
      }
      return
    }
    if((this.scene==='battle'||this.scene==='city-defense')&&!this.modal&&this.battleGesture){
      const gesture=this.battleGesture
      if(e?.touches?.length){this.beginBattleGesture(e,true);return}
      this.battleGesture=null
      const p=this.point(e)||gesture.last
      if(gesture.type==='pan'&&!gesture.moved&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)<=8/(this.scale||1))this.commandAt(p)
      this.dirty=true
      return
    }
    if(this.scene!=='world-map'||this.modal||!this.mapGesture)return
    const gesture=this.mapGesture
    if(e?.touches?.length){this.beginMapGesture(e,true);return}
    this.mapGesture=null
    const p=this.point(e)||gesture.last
    if(gesture.type==='pan'&&!gesture.moved&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)<=8/(this.scale||1)){
      const overAlerts=this.raidPanelBounds&&inside(p,this.raidPanelBounds)
      const b=[...this.buttons].reverse().find(b=>{
        if(b.id.startsWith('raid-alert-'))return inside(p,b)
        return !overAlerts&&/^(map-site-|map-field-|map-region-|map-raid-|map-march-)/.test(b.id)&&(inside(p,b)||b.flagHit&&inside(p,b.flagHit)||b.plateHit&&inside(p,b.plateHit))
      })
      if(b)b.fn()
    }
    this.dirty=true
  }
  beginBattleGesture(e,moved=false){
    const points=e.touches.map(t=>this.inputPoint(t)),a=points[0]
    if(!a)return
    if(points.length>1){
      const b=points[1],center={x:(a.x+b.x)/2,y:(a.y+b.y)/2},cam=this.getBattleCamera()
      this.battleGesture={type:'pinch',distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom:cam.zoom,anchor:this.screenToBattle(center)}
    }else this.battleGesture={type:'pan',start:a,last:a,moved}
  }
  moveBattleGesture(e){
    const g=this.battleGesture;if(!g)return
    const points=e.touches.map(t=>this.inputPoint(t)),a=points[0];if(!a)return
    if(points.length>1){
      if(g.type!=='pinch'){this.beginBattleGesture(e,true);return}
      const b=points[1],center={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
      this.anchorBattleCamera(g.zoom*Math.hypot(a.x-b.x,a.y-b.y)/g.distance,g.anchor,center)
    }else{
      if(g.type!=='pan'){this.beginBattleGesture(e,true);return}
      if(!g.moved&&Math.hypot(a.x-g.start.x,a.y-g.start.y)>8/(this.scale||1))g.moved=true
      if(g.moved){this.panBattleCamera(a.x-g.last.x,a.y-g.last.y);g.last=a}
    }
    this.dirty=true
  }
  beginMapGesture(e,moved=false){
    const points=e.touches.map(t=>this.inputPoint(t)),a=points[0]
    if(!a)return
    if(points.length>1){
      const b=points[1],center={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
      this.mapGesture={type:'pinch',distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom:this.mapCamera.zoom,anchor:screenToMap(this.mapCamera,center)}
    }else this.mapGesture={type:'pan',start:a,last:a,moved}
  }
  moveMapGesture(e){
    const g=this.mapGesture;if(!g)return
    const points=e.touches.map(t=>this.inputPoint(t)),a=points[0];if(!a)return
    if(points.length>1){
      if(g.type!=='pinch'){this.beginMapGesture(e,true);return}
      const b=points[1],center={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
      anchorCamera(this.mapCamera,g.zoom*Math.hypot(a.x-b.x,a.y-b.y)/g.distance,g.anchor,center)
    }else{
      if(g.type!=='pan'){this.beginMapGesture(e,true);return}
      if(!g.moved&&Math.hypot(a.x-g.start.x,a.y-g.start.y)>8/(this.scale||1))g.moved=true
      if(g.moved){panCamera(this.mapCamera,a.x-g.last.x,a.y-g.last.y);g.last=a}
    }
    this.dirty=true
  }
  rosterScrollActive(state=this.rosterScroll){
    if(!state)return false
    return state.scene?!this.modal&&this.scene===state.scene:this.modal===state.source
  }
  scrollRoster(offset){
    const state=this.rosterScroll
    if(!this.rosterScrollActive(state))return
    this[state.key]=Math.min(state.max,Math.max(0,offset));this.dirty=true
  }
  mouseWheel(e){
    if(this.paused)return true
    const p=this.inputPoint(e),list=this.rosterScroll
    if(this.rosterScrollActive(list)&&inside(p,list.view)){
      const raw=list.axis==='x'?(Math.abs(e.deltaX||0)>Math.abs(e.deltaY||0)?e.deltaX:e.deltaY):e.deltaY
      const span=list.axis==='x'?list.view.w:list.view.h
      const delta=raw*(e.deltaMode===1?16/(this.scale||1):e.deltaMode===2?span:1/(this.scale||1))
      if(!Number.isFinite(delta))return false
      this.rosterGesture=null;this.scrollRoster((this[list.key]||0)+delta);return true
    }
    if(this.scene==='world-map'&&!this.modal&&this.raidListScroll&&inside(p,this.raidListScroll.view)){
      const delta=e.deltaY*(e.deltaMode===1?16/(this.scale||1):e.deltaMode===2?this.raidListScroll.view.h:1/(this.scale||1))
      if(!Number.isFinite(delta))return false
      this.raidScrollGesture=null
      this.raidAlertScroll=Math.min(this.raidListScroll.max,Math.max(0,(this.raidAlertScroll||0)+delta))
      this.dirty=true;return true
    }
    if((this.scene==='battle'||this.scene==='city-defense')&&!this.modal&&inside(p,this.battleView)){
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?BATTLE_VIEW.h:1)
      if(!Number.isFinite(delta))return false
      this.battleGesture=null;this.zoomBattleCamera(Math.exp(-Math.max(-500,Math.min(500,delta))*.0015),p);this.dirty=true;return true
    }
    if(this.scene!=='world-map'||this.modal||!inside(p,this.mapView))return false
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?586:1)
    if(!Number.isFinite(delta))return false
    this.mapGesture=null;zoomCamera(this.mapCamera,Math.exp(-Math.max(-500,Math.min(500,delta))*.0015),p);this.dirty=true;return true
  }
  touch(e){
    unlockMusic()
    const p=this.point(e);if(!p)return
    if(this.paused){
      if(e.touches.length>1)return
      const b=[...this.buttons].reverse().find(b=>inside(p,b));if(b){b.fn();this.dirty=true}
      return
    }
    if(this.rosterGesture){if(e.touches.length>1)this.rosterGesture.cancelled=true;return}
    const list=this.rosterScroll
    if(this.rosterScrollActive(list)&&list.max>0&&inside(p,list.view)){
      if(e.touches.length!==1)return
      const {view,max,thumbHeight,thumbWidth,source,scene,key,axis='y'}=list
      const onBar=axis==='x'?p.y>=view.y+view.h-8:p.x>=view.x+view.w-8
      const direction=onBar?(axis==='x'?max/Math.max(1,view.w-thumbWidth):max/Math.max(1,view.h-thumbHeight)):-1
      this.rosterGesture={start:p,offset:this[key]||0,source,scene,view,axis,direction,moved:false}
      return
    }
    if(this.raidScrollGesture){if(e.touches.length>1)this.raidScrollGesture.cancelled=true;return}
    if(this.scene==='world-map'&&!this.modal&&this.raidListScroll&&inside(p,this.raidListScroll.view)){
      if(e.touches.length!==1)return
      this.raidScrollGesture={start:p,offset:this.raidAlertScroll||0,moved:false,cancelled:false}
      return
    }
    if(this.scene==='world-map'&&!this.modal&&(this.mapGesture||inside(p,this.mapView))){this.beginMapGesture(e,!!this.mapGesture);return}
    if((this.scene==='battle'||this.scene==='city-defense')&&!this.modal&&e.touches.length>1&&(this.battleGesture||inside(p,this.battleView))){this.beginBattleGesture(e,true);return}
    if(e.touches.length>1)return
    const b=[...this.buttons].reverse().find(b=>inside(p,b));if(b){b.fn();this.dirty=true;return}
    if((this.scene==='battle'||this.scene==='city-defense')&&!this.modal){
      if(this.battleCanPan()&&inside(p,this.battleView)){this.beginBattleGesture(e,false);return}
      this.pressed=this.scene==='battle'&&!this.battle.units;this.command(e);this.dirty=true
    }
  }
  button(id,x,y,w,h,label,fn,style='dark',symbol){
    const c=this.ctx,color=buttonFace(c,x,y,w,h,style)
    if(symbol)icon(c,symbol,x+27,y+h/2,22,color)
    text(c,label,x+w/2+(symbol?9:0),y+h/2,Math.min(21,Math.max(14,h*.52)),color,700,'center',w-(symbol?43:10))
    this.buttons.push({id,x,y,w,h,fn})
  }
  togglePause(){
    this.paused=!this.paused
    if(this.paused){this.cancelTouch();if(this.modal==='settings')this.modal=null}
    setMusicPaused(this.paused)
    this.dirty=true
    this.notify(this.paused?'游戏已暂停 · 所有操作已锁定':'游戏已继续')
  }
  tick(now){
    pumpMusic()
    const activeElapsed=this.last?Math.min(60,Math.max(0,(now-this.last)/1000)):0
    const elapsed=Math.min(.05,activeElapsed);this.last=now
    if(this.logisticsActive&&!this.choosingBase&&!this.paused&&!this.startScreenOpen){this.updateLogistics(activeElapsed);if(!(this.scene==='battle'&&this.battle?.done))this.updateMapMarches(activeElapsed)}
    if(this.toast&&Date.now()>this.toast.until){this.toast=null;this.dirty=true}
    if(this.scene==='battle'&&!this.modal&&!this.paused&&!this.startScreenOpen)this.updateBattle(elapsed)
    this.acc+=elapsed
    const frameInterval=this.scene==='battle'?(this.mobile?1/45:1/60):this.scene==='world-map'&&(this.save.marchingOrders?.length||this.save.encounters?.length||Object.keys(this.save.fieldFarmTasks).length||!this.modal&&(this.save.raidAlerts.length||this.save.enemyOccupation||this.save.enemyReinforcement))?(this.mobile?1/24:1/30):0
    if(this.dirty&&this.acc>=frameInterval-.002){this.render();this.acc=0;this.dirty=false}
    requestAnimationFrame(this.tick)
  }
  updateLogistics(seconds,random=Math.random){
    const previous=hungerStatus(this.save)
    const manualRaidId=this.scene==='battle'&&!this.battle?.done?this.battle?.raidId:null
    const result=advanceEconomy(this.save,seconds,random,manualRaidId?this.battle.raidSiteId:null)
    const engagedRegionId=this.scene==='battle'&&!this.battle?.done?this.battle?.regionId:null
    const roads=advanceEncounters(this.save,seconds,this.scene==='battle'?this.battle?.encounterId:null,manualRaidId)
    if(roads.started.length||roads.finished.length){
      this.dirty=true;this.persist()
      for(const e of roads.started){
        if(this.modal==='raid'&&this.raidAlertId===e.id||this.modal==='march-control'&&e.orders.includes(this.marchControlOrderId))this.openEncounter(e.id)
        if(e.orders.includes(this.marchReroute?.orderId)){this.marchReroute=null;this.modal=null}
      }
      if(roads.started.length)this.raidAlertScroll=0
    }
    if(this.modal==='road-support'||this.modal==='road-retreat'||this.modal==='encounter')this.dirty=true
    const raids=advanceRaids(this.save,seconds,random,manualRaidId,engagedRegionId)
    const raidReports=raids.due.map(id=>autoDefendRaid(this.save,id)).filter(Boolean)
    const lostBase=raidReports.find(report=>report.baseLost)
    const occupation=advanceEnemyOccupation(this.save,seconds,random,engagedRegionId)
    const enemyGrowth=advanceEnemyGrowth(this.save,seconds,random,manualRaidId,engagedRegionId)
    if(lostBase&&this.scene==='world-map')this.openWorldMap()
    if(raids.changed||raidReports.length||occupation||enemyGrowth.changed||this.scene==='world-map'&&!this.modal&&(this.save.raidAlerts.length||this.save.enemyOccupation||this.save.enemyReinforcement))this.dirty=true
    this.branchSyncElapsed=(this.branchSyncElapsed||0)+seconds
    let branchMoved=false
    if(this.branchSyncElapsed>=.25){this.branchSyncElapsed=0;branchMoved=syncIdleBranches(this.save)}
    if(branchMoved)this.dirty=true
    const returnedFarms=result.returnedFarms
    if(returnedFarms.length||this.scene==='world-map'&&!this.modal&&Object.keys(this.save.fieldFarmTasks).length)this.dirty=true
    const facilityEvent=result.produced.length||result.gathered.length
    const restocked=syncShop(this.save)
    const hunger=hungerStatus(this.save)
    this.syncBattleReadiness()
    this.logisticsSaveElapsed=(this.logisticsSaveElapsed||0)+seconds
    this.logisticsDrawElapsed=(this.logisticsDrawElapsed||0)+seconds
    const raidCountdown=this.scene==='world-map'&&this.save.raidAlerts.length&&(!this.modal||this.modal==='raid')&&this.logisticsDrawElapsed>=1
    if(raidCountdown||result.recruited||result.meals||result.populationGrown||result.harvests.length||facilityEvent||restocked||((['village','recruitment','farm','gathering','base-armory'].includes(this.modal)&&this.logisticsDrawElapsed>=.2||this.modal==='shop'&&this.logisticsDrawElapsed>=1||this.scene==='world-map'&&!this.modal&&Object.keys(this.save.fieldCooldowns||{}).length>0&&this.logisticsDrawElapsed>=1))){this.dirty=true;this.logisticsDrawElapsed=0}
    if(raids.changed||raidReports.length||occupation||enemyGrowth.changed||branchMoved||returnedFarms.length||result.recruited||result.meals||result.harvests.length||facilityEvent||restocked||this.logisticsSaveElapsed>=5){this.persist();this.logisticsSaveElapsed=0}
    const incoming=occupation?.alert||enemyGrowth.alert||raids.alert
    const allIntercepted=[...raids.intercepted,...(enemyGrowth.intercepted?[enemyGrowth.intercepted]:[])]
    if(lostBase)this.notify(`${raidSite(lostBase.siteId).name}失守 · 请选择新的根据地中心`)
    else if(roads.started.length)this.notify(roads.started.map(e=>e.place+' · 遭遇敌军 '+number(e.force)+' 人 · 自动应战中').join('、'))
    else if(roads.finished.length)this.notify(roads.finished.map(r=>r.place+' · '+r.outcome+' · 伤亡 '+number(r.lostTroops)+' 人').join('、'))
    else if(allIntercepted.length)this.notify(allIntercepted.map(alert=>`${raidSite(alert.siteId).name}拦下敌军 ${alert.force} 人`).join('、'))
    else if(incoming){
      const origins=raidOrigins(incoming)
      const source=origins.length>1?`${origins[0].origin.name}等${origins.length}处联军合兵`:`${raidOrigin(incoming).name}出兵`
      this.notify(`${raidSite(incoming.siteId).name}遭到敌袭 · ${source} ${incoming.force} 人`)
    }
    else if(raidReports.length)this.notify(raidReports.map(report=>raidSite(report.siteId).name+' · '+raidReportStatus(report)).join('、'))
    else if(occupation?.occupied)this.notify(`${raidSite(occupation.occupied.siteId).name}已被敌军占领 · 驻军 ${number(occupation.occupied.force)} 人`)
    else if(enemyGrowth.reinforced)this.notify(`敌军动向 · ${raidOrigin(enemyGrowth.reinforced).name}派兵 ${enemyGrowth.reinforced.force} 人驰援${raidSite(enemyGrowth.reinforced.siteId).name}`)
    else if(!previous.disabled&&hunger.disabled)this.notify('部队极度饥饿，火力和行动能力下降，请及时供餐')
    else if(previous.disabled&&!hunger.disabled)this.notify('部队已进食，恢复正常战斗效果')
    else if(result.harvests.length>1){
      const totals=result.harvests.reduce((sum,harvest)=>({grain:sum.grain+harvest.amount,recruits:sum.recruits+harvest.recruited}),{grain:0,recruits:0})
      this.notify(`${result.harvests.length} 项耕作完成 · 得粮 ${totals.grain} 份 · 招募 +${totals.recruits} 人`)
    }
    else if(result.harvests.length){
      const harvest=result.harvests[0]
      if(harvest.type==='help'){
        const grain=CROPS.filter(crop=>harvest.supplies[crop.id]).map(crop=>crop.name+' +'+number(harvest.supplies[crop.id])).join('、')
        const field=mapField(harvest.fieldId)
        this.notify((field?villageName(field.villageId)+' · ':'')+'代耕完成 · 招募 +'+harvest.recruited+' · '+(grain||'得粮 0 份')+
          (harvest.amount<helpHarvestYield(harvest.workers)?'（仓库空间不足）':'')+(farmTaskAt(this.save,harvest.fieldId)?.phase==='returning'?' · 分队返村中':''))
      }else this.notify('自耕完成 · '+CROPS.find(crop=>crop.id===harvest.crop).name+' +'+harvest.amount+' 份')
    }
    else if(returnedFarms.length)this.notify('代耕分队已返回'+[...new Set(returnedFarms.map(task=>villageName(task.villageId)))].join('、')+'归队')
    else if(result.produced.length)this.notify('生产入库 · '+result.produced.map(item=>PRODUCTS.find(p=>p.id===item.product).name+' +'+item.amount).join(' · '))
    else if(result.gathered.length){
      const label=result.gathered.every(item=>item.material===FISH.id)?'捕鱼入库':'采集入库'
      this.notify(label+' · '+result.gathered.map(item=>gatheringName(item.material)+' +'+item.amount).join(' · '))
    }
    else if(result.meals&&this.save.lastMealShortage>0)this.notify(`本餐还缺 ${this.save.lastMealShortage} 份熟食，请补充食材或到灶房做饭`)
  }
  open(name){
    if(name!=='garrison-transfer')this.garrisonTransfer=null
    if(name==='defense')name='recruitment'
    if(name==='campaign'){this.openWorldMap();return}
    if(name==='recruitment'&&enableAllVillageMobilization(this.save))this.persist()
    const prevModal=this.modal
    this.modal=name
    if(name==='settings'&&(prevModal!=='restart'||!this.settingsTab))this.settingsTab='av'
    if(name==='village'){this.villageScroll=0}
    if(name==='village-station'){this.stationSelected=[];this.stationScroll=0;this.stationCollapsed=new Set();this.stationTier='all'}
    if(name==='warehouse'||name==='shop'){this.inventoryTab='weapons';if(name==='shop'&&syncShop(this.save))this.persist()}
    if(name==='farm'){this.farmSelected=[];this.farmScroll=0;this.farmFieldId=null;this.farmReturnToMap=false}
    if(name==='base-armory'){this.setFacilityStaffing();this.factoryProduct=PRODUCTS.find(p=>this.save.armoryTasks[armoryTaskKey(this.save,p.id,this.localVillage)])?.id||'rifle'}
    if(name==='formation')this.formationListType=null
    if(name==='recruitment'){this.recruitScroll=0;this.recruitQuantity=20;this.recruitFoodId=FOODS.find(food=>this.save[food.id]>0)?.id||FOODS[0].id}
    if(name==='road-support'){this.supportScroll=0}
    if(name==='march-control'){this.marchControlScroll=0}
    if(name==='kitchen')this.kitchenBatch=10
    this.dirty=true
  }
  start(mode,level=1,unitIds){
    if(this.scene==='battle'&&this.battle&&!this.battle.done){this.notify('请先结束当前战斗，再开始新的行动');return}
    if(mode==='defense'||mode==='recruitment'){this.home();this.open('recruitment');return}
    if(mode==='campaign'){
      if(!Number.isInteger(level)||level<1||level>this.save.stage){this.notify('先完成前一关');return}
      if(unitIds===undefined){this.openCampaignDeployment(level);return}
      const deployment=campaignDeployment(this.save,unitIds)
      if(!deployment.ok){this.notify(deployment.message);return}
      if(!assignFormations(this.save,unitIds,'battle')){this.notify('部队正在执行其他任务，请等待归队');return}
      this.scene='battle';this.modal=null;this.result=null;this.pressed=false;this.battleRosterScroll=0
      this.battle=new CampaignBattle(level,deployment.units,null,this.save);this.syncBattleReadiness();updateMusic(this.scene);this.dirty=true;return
    }
    const f=formation(this.save)
    if(!f.armedTroops){this.notify('请先在「我的部队」中添加编制，再部署出战');return}
    const groups=combatGroups(f.assignedWeapons)
    this.scene='battle';this.modal=null;this.result=null;this.battle=new Battle(mode,level,f.armedTroops,groups[0].weapon,groups);this.syncBattleReadiness();updateMusic(this.scene);this.dirty=true
  }
  openCampaignDeployment(level){
    this.deploymentRegionId=null
    this.openWorldMap();this.modal='campaign-deploy';this.deploymentLevel=level;this.deploymentIds=[];this.deploymentScroll=0;this.deploymentCollapsed=new Set();this.deploymentTier='all';this.pressed=false;this.dirty=true
  }
  toggleDeployment(id){
    const region=mapRegion(this.deploymentRegionId),fromGarrison=!!region
    if(fromGarrison&&garrisonSite(this.save,id)===region.id){this.notify('该部队已驻防在本地');return}
    if(formationActivity(this.save,id,fromGarrison||isBaseGarrison(this.save,id))){this.notify('该部队正在执行任务，归队后才能派出');return}
    const index=this.deploymentIds.indexOf(id)
    if(index>=0)this.deploymentIds.splice(index,1)
    else this.deploymentIds.push(id)
    this.dirty=true
  }
  drawCampaignDeployment(){
    const c=this.ctx,s=this.save
    const region=mapRegion(this.deploymentRegionId),enemy=region&&regionEnemyTroops(s,region.id)
    const rows=dispatchRows(s,!region||enemy>0,!!region,region?.id??null),{ids,total}=dispatchSelection(rows,this.deploymentIds)
    const tier=this.deploymentTier||'all',visible=filterDispatchRows(rows,tier)
    const readyIds=visible.filter(row=>row.ready).map(({unit})=>unit.id),empty=!rows.length
    text(c,region?`${region.name} · ${enemy?'进攻':'派驻'}部队`:`第 ${this.deploymentLevel} 关 · 派出部队`,312,275,23,C.ink,700)
    if(readyIds.length)this.button('deployment-all',864,260,125,37,tier==='all'?'全选可派':'全选本级',()=>{this.deploymentIds=[...new Set([...this.deploymentIds,...readyIds])]},'light')
    this.button('deployment-clear',1001,260,124,37,'清空选择',()=>{this.deploymentIds=[]},'light')
    const ammoHint=s.grenades?'选中部队后可开启手榴弹，无枪也能投掷。':'缺弹或无枪时近战。'
    const combatHint=(hungerStatus(s).disabled?'极度饥饿削弱战力 · ':'战斗消耗仓库弹药。')+ammoHint
    const readyHint=enemy?'可整支出击或分兵。'+ammoHint:region?'可整支调派或分兵。确认后出发，到达后驻防。':combatHint
    this.drawDispatchList('deployment',rows,ids,total,'campaign-deploy',id=>this.toggleDeployment(id),readyHint)
    this.button('deployment-back',312,615,230,42,region?'返回地区':'返回大地图',()=>region?this.openRegion(region.id):this.open('campaign'),'light')
    this.button('deployment-confirm',565,615,560,42,ids.length?`确认${region&&!enemy?'派驻':'出战'} · ${ids.length} 支 / ${number(total)} 人`:empty?'前往我的部队':'请选择派遣部队',()=>{
      const current=dispatchSelection(rows,this.deploymentIds).ids
      if(empty)this.open('formation')
      else if(!current.length)this.notify('请先选择要派出的部队')
      else if(region)this.dispatchRegion(region.id,current)
      else this.start('campaign',this.deploymentLevel,current)
    },ids.length||empty?'accent':'light')
  }
  drawScrollableRoster({source,key,view,rows,rowHeight,cardHeight},drawRow){
    const c=this.ctx,contentHeight=rows.length?(rows.length-1)*rowHeight+cardHeight:0
    const max=Math.max(0,contentHeight-view.h),scroll=Math.min(max,this[key]||0)
    const thumbHeight=max?Math.max(26,view.h*view.h/contentHeight):view.h
    this[key]=scroll;this.rosterScroll={source,key,view,max,thumbHeight,axis:'y'}
    const first=Math.floor(scroll/rowHeight),last=Math.min(rows.length,Math.ceil((scroll+view.h)/rowHeight))
    const startButtons=this.buttons.length,right=view.x+view.w-10
    c.save();c.beginPath();c.rect(view.x,view.y,view.w,view.h);c.clip()
    for(let index=first;index<last;index++)drawRow(rows[index],view.y+index*rowHeight-scroll,right,index)
    c.restore()
    for(const button of this.buttons.splice(startButtons)){
      const top=Math.max(view.y,button.y),bottom=Math.min(view.y+view.h,button.y+button.h)
      if(bottom>top)this.buttons.push({...button,y:top,h:bottom-top})
    }
    if(max){
      const barX=view.x+view.w-6
      box(c,barX,view.y,5,view.h,C.line,2)
      box(c,barX,view.y+(view.h-thumbHeight)*scroll/max,5,thumbHeight,C.olive,2)
    }
    return max>0
  }
  drawHorizontalScrollRoster({source,scene,key,view,rows,colWidth,cardWidth,cardHeight},drawCard){
    const c=this.ctx,contentWidth=rows.length?(rows.length-1)*colWidth+cardWidth:0
    const max=Math.max(0,contentWidth-view.w),scroll=Math.min(max,this[key]||0)
    const thumbWidth=max?Math.max(36,view.w*view.w/contentWidth):view.w
    this[key]=scroll;this.rosterScroll={source,scene,key,view,max,thumbWidth,thumbHeight:view.h,axis:'x'}
    const first=Math.floor(scroll/colWidth),last=Math.min(rows.length,Math.ceil((scroll+view.w)/colWidth))
    const startButtons=this.buttons.length
    c.save();c.beginPath();c.rect(view.x,view.y,view.w,view.h);c.clip()
    for(let index=first;index<last;index++)drawCard(rows[index],view.x+index*colWidth-scroll,view.y,index)
    c.restore()
    for(const button of this.buttons.splice(startButtons)){
      const left=Math.max(view.x,button.x),right=Math.min(view.x+view.w,button.x+button.w)
      const top=Math.max(view.y,button.y),bottom=Math.min(view.y+view.h,button.y+button.h)
      if(right>left&&bottom>top)this.buttons.push({...button,x:left,y:top,w:right-left,h:bottom-top})
    }
    if(max){
      const barY=view.y+view.h-6
      box(c,view.x,barY,view.w,5,C.line,2)
      box(c,view.x+(view.w-thumbWidth)*scroll/max,barY,thumbWidth,5,C.olive,2)
    }
    return max>0
  }
  drawDispatchList(prefix,rows,ids,total,source,onSelect,readyHint=null){
    const c=this.ctx,key=prefix+'Scroll',tierKey=prefix+'Tier',tier=this[tierKey]||'all'
    const collapsed=this[prefix+'Collapsed']||=new Set(),visible=visibleRosterRows(filterDispatchRows(rows,tier),collapsed)
    for(const [i,kind] of [{id:'all',name:'全部'},...FORMATION_TYPES].entries()){
      this.button(prefix+'-tier-'+kind.id,312+i*91,299,83,29,kind.name,()=>{
        if(tier===kind.id)return
        this[tierKey]=kind.id;this[key]=0
      },tier===kind.id?'accent':'light')
    }
    text(c,'部队编制',327,341,14,C.muted)
    text(c,'人数',580,341,14,C.muted)
    text(c,'状态',728,341,14,C.muted)
    text(c,`已选 ${ids.length} 支 · ${number(total)} 人`,1125,341,16,C.olive,600,'right')
    const scrollable=this.drawScrollableRoster({source,key,view:DISPATCH_VIEW,rows:visible,rowHeight:DISPATCH_ROW_HEIGHT,cardHeight:DISPATCH_CARD_HEIGHT},({unit,status,depth,ready,canSplit,hasChildren,folded},y,right)=>{
      const x=rosterRowX(depth),chosen=ids.includes(unit.id)
      box(c,x,y,right-x,DISPATCH_CARD_HEIGHT,chosen?'#31432d':C.raised,2,chosen?C.olive:C.line)
      if(ready){
        box(c,x+14,y+12,18,18,chosen?C.olive:null,2,C.olive)
        if(chosen)text(c,'✓',x+23,y+21,16,C.paper,700,'center')
        this.buttons.push({id:prefix+'-unit-'+unit.id,x,y,w:right-x,h:DISPATCH_CARD_HEIGHT,fn:()=>onSelect(unit.id)})
      }
      const labelX=x+43
      if(hasChildren){
        text(c,folded?'▸':'▾',labelX,y+21,18,C.olive,700)
        const toggleX=ready?x+38:x
        this.buttons.push({id:prefix+'-collapse-'+unit.id,x:toggleX,y,w:565-toggleX,h:DISPATCH_CARD_HEIGHT,fn:()=>{
          if(folded)collapsed.delete(unit.id)
          else collapsed.add(unit.id)
        }})
      }
      const nameX=labelX+(hasChildren?20:0)
      text(c,unitName(unit),nameX,y+21,depth?17:20,C.ink,700,'left',570-nameX)
      text(c,`${number(unit.troops)} 人`,580,y+12,16,C.olive,600)
      drawLoadoutBadge(c,unit,580,y+31)
      text(c,status,728,y+21,14,ready?C.muted:C.gold,500)
      if(canSplit)this.button(prefix+'-split-'+unit.id,1004,y+5,110,32,'分出部分',()=>this.openGarrisonSplit(unit.id,source),'accent')
    })
    if(!visible.length){
      text(c,tier==='all'?'暂无部队':'暂无此级别的部队',720,432,23,C.ink,600,'center')
      text(c,tier==='all'?'请先到「我的部队」组建编制。':'可切到「全部」或选择其他级别。',720,470,16,C.muted,400,'center')
    }
    text(c,readyHint||'合编部队一并派出其下属。',312,592,14,C.muted)
    const listHint=[scrollable?'上下滑动':'',visible.some(row=>row.hasChildren)?'点击上级名称折叠':''].filter(Boolean).join(' · ')
    if(listHint)text(c,listHint,1125,592,13,C.muted,500,'right')
  }
  syncBattleReadiness(){
    if(!this.battle)return
    const status=hungerStatus(this.save)
    this.battle.combatReady=true
    for(const key of ['damageMultiplier','intervalMultiplier','speedMultiplier'])this.battle[key]=status[key]
  }
  updateBattle(dt){
    if(this.battle.encounterId){
      const e=this.save.encounters.find(e=>e.id===this.battle.encounterId)
      if(!e){this.leaveEncounter();return}
      const report=stepEncounter(this.save,e,dt,true)
      if(report)this.leaveEncounter(report)
      this.dirty=true;return
    }
    this.syncBattleReadiness()
    const ammoBefore=this.battle.ammoSpent
    this.battle.update(dt)
    const lost=applyBattleLosses(this.save,this.battle)
    if(lost||this.battle.ammoSpent!==ammoBefore)this.persist()
    if(lost)this.notify(`部队退出战斗 · 减员 ${lost} 人`)
    this.dirty=true;if(this.battle.done)this.finish()
  }
  finish(){
    if(this.battle.settled)return
    this.result=this.battle.raidId?settleRaid(this.save,this.battle):settle(this.save,this.battle)
    releaseFormations(this.save,'battle')
    if(this.battle.regionId){
      this.result.region=resolveRegionBattle(this.save,this.battle)
      if(!this.battle.won&&!this.battle.raidId){
        const surviving=new Set(formationRoots(this.save).map(u=>u.id))
        const retreating=(this.battle.regionDeployedIds||[]).filter(id=>surviving.has(id))
        if(retreating.length){
          const retreat=startRetreatMarch(this.save,this.battle.regionId,retreating)
          if(retreat.ok)this.result.retreat=retreat
        }
      }
    }
    if(this.battle.raidId)this.result.raid=finishRaid(this.save,this.battle)
    this.persist();this.modal='result';this.pressed=false;updateMusic(this.battle.won?'victory':'defeat');this.dirty=true
  }
  home(){
    const retreatOrigin=this.result?.retreat?this.battle?.regionId:null
    const retreatTarget=this.result?.retreat?.target||null
    releaseFormations(this.save,'battle')
    this.openWorldMap()
    if(retreatOrigin){
      const origin=mapLocation(retreatOrigin,this.save)
      focusCamera(this.mapCamera,origin)
      if(retreatTarget)this.notify(`部队正从${origin.name}撤往${retreatTarget.name}`)
    }
  }
  restartGame(){
    const next=createNewGameSave()
    next.settings={...this.save.settings}
    try{wx.setStorageSync(SAVE_KEY,next)}catch{this.notify('无法保存新游戏，请检查存档空间');return}
    this.save=next
    this.battle=null
    this.result=null
    this.toast=null
    this.buttons=[]
    this.last=0
    this.acc=0
    this.logisticsSaveElapsed=0
    this.logisticsDrawElapsed=0
    this.branchSyncElapsed=0
    this.choosingBase=true
    this.mapSelected=null
    this.mapCamera=fitCamera({view:this.mapView})
    this.openWorldMap()
  }
  saveExportFilename(){
    const d=new Date(),pad=n=>String(n).padStart(2,'0')
    return `指临前线-加密存档-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`
  }
  generateProtectedExport(passphrase){
    const check=validateSavePassphrase(passphrase)
    if(!check.ok)return check
    return {
      ok:true,
      code:exportSaveCode(this.save,check.value),
      json:exportSaveJson(this.save,check.value),
      filename:this.saveExportFilename(),
    }
  }
  exportSave(){
    if(!this.saveTransfer){this.notify('当前版本不支持跨设备存档导出');return}
    if(typeof wx!=='undefined'&&wx.openSaveExport){
      wx.openSaveExport({onGenerate:pass=>this.generateProtectedExport(pass)})
      return
    }
    this.notify('当前环境不支持导出弹窗')
  }
  openSaveImport(){
    if(!this.saveTransfer){this.notify('当前版本不支持跨设备存档导入');return}
    if(typeof wx!=='undefined'&&wx.openSaveImport){
      wx.openSaveImport({onImport:(raw,pass)=>this.applyImportedSave(raw,pass)})
      return
    }
    this.notify('当前环境不支持导入弹窗')
  }
  applyImportedSave(rawText,passphrase=''){
    const result=importSaveData(rawText,passphrase)
    if(!result.ok)return result
    const next=result.save
    enableAllVillageMobilization(next)
    try{wx.setStorageSync(SAVE_KEY,next)}catch{return {ok:false,message:'无法写入当前设备存档空间，请检查浏览器存储权限'}}
    this.save=next
    this.battle=null
    this.battleCamera=null
    this.battleCameraBattle=null
    this.result=null
    this.paused=false
    this.toast=null
    this.buttons=[]
    this.last=0
    this.acc=0
    this.logisticsSaveElapsed=0
    this.logisticsDrawElapsed=0
    this.branchSyncElapsed=0
    this.choosingBase=next.baseVillageId===null
    this.mapSelected=this.choosingBase?null:'base'
    this.mapCamera=this.choosingBase?fitCamera({view:this.mapView}):createCamera(mapBase(next))
    this.mapCamera.view=this.mapView
    constrainCamera(this.mapCamera)
    setMusicEnabled(next.settings.music)
    setMusicPaused(false)
    this.openWorldMap()
    this.notify(`存档已导入 · ${next.name}`)
    return {ok:true,save:next}
  }
  rename(){wx.showModal({title:'修改名称',editable:true,content:this.save.name,placeholderText:'输入名称，最多 12 个字',maxLength:12,success:r=>{
    if(!r.confirm)return
    const name=r.content?.trim()
    if(!name){this.notify('名称不能为空');return}
    if(Array.from(name).length>12){this.notify('名称最多 12 个字');return}
    this.save.name=name;this.persist();this.notify('指挥官名称已更新');this.dirty=true
  }})}
  render(){
    const c=this.ctx;c.setTransform(1,0,0,1,0,0);box(c,0,0,this.canvas.width,this.canvas.height,'#18231e');c.setTransform(this.dpr*this.scale,0,0,this.dpr*this.scale,this.ox*this.dpr,this.oy*this.dpr)
    const {x,w}=this.mapView
    c.save();c.beginPath();c.rect(x,0,w,810);c.clip()
    this.buttons=[];this.rosterScroll=null
    if(this.scene==='lobby')this.drawLobby();else if(this.scene==='world-map')this.drawWorldMap();else if(this.scene==='city-defense')this.drawCityDefense();else this.drawBattle()
    if(this.modal){this.buttons=[];this.rosterScroll=null;box(c,x,0,w,810,'rgba(5,16,16,.73)');this.drawModal()}
    if(this.paused){
      this.buttons=[]
      box(c,x,0,w,810,'rgba(12,20,16,.86)')
      box(c,460,260,520,290,C.panel,2,C.gold);brackets(c,460,260,520,290,C.gold)
      text(c,'游戏已暂停',720,332,32,C.ink,800,'center')
      text(c,'时间与所有操作已锁定，点击下方按钮恢复游戏',720,388,16,C.muted,500,'center')
      this.button('game-resume',550,446,340,58,'继续游戏',()=>this.togglePause(),'accent')
    }
    if(this.toast){box(c,430,30,580,48,C.panel,2,C.gold);text(c,this.toast.message,720,54,17,'#fff6d8',500,'center')}
    c.restore()
  }
  openWorldMap(){
    this.scene='world-map';this.modal=null;this.localVillage=null;this.garrisonTransfer=null;this.marchReroute=null;this.relocatingBase=false;this.relocatingArmory=false;this.cancelTouch()
    if(this.choosingBase===false&&this.save.baseVillageId===null){
      this.choosingBase=true;this.mapSelected=null;this.mapCamera=fitCamera({view:this.mapView})
    }
    if(!this.choosingBase)this.mapSelected=mapLocation(this.mapSelected,this.save).id
    this.mapCamera||=this.choosingBase?fitCamera({}):createCamera(mapBase(this.save))
    updateMusic(this.scene);this.dirty=true
  }
  confirmStartingBase(){
    if(!this.choosingBase||!chooseStartingBase(this.save,this.mapSelected))return
    const view=this.mapView
    this.choosingBase=false;this.mapSelected='base';this.mapCamera=createCamera(mapBase(this.save))
    this.mapCamera.view=view;constrainCamera(this.mapCamera)
    this.persist();this.notify('根据地已设在'+mapBase(this.save).name)
  }
  openBaseRelocation(villageId=null){
    this.openWorldMap()
    this.relocatingBase=true;this.mapSelected=villageId
  }
  confirmBaseRelocation(){
    if(!this.relocatingBase)return
    const result=relocateBase(this.save,this.mapSelected)
    if(!result.ok){this.notify(result.message);return}
    const home=mapBase(this.save)
    this.openWorldMap();this.mapSelected='base';focusCamera(this.mapCamera,home)
    this.persist();this.notify('根据地中心已迁至'+home.name)
  }
  openVillage(id){
    if(!isVillage(id))return
    if(!villageControlled(this.save,id)){this.openRegion(villageRegionId(id));return}
    this.mapSelected=id;this.villageId=id;this.localVillage=id;this.villageStationFromMap=false;this.open('village')
  }
  openVillageStation(id,fromMap=false){
    if(!isVillage(id))return
    if(villageEnemyTroops(this.save,id)>0){this.openRegion(villageRegionId(id));return}
    this.mapSelected=id;this.villageId=id;this.villageStationFromMap=fromMap;this.open('village-station')
  }
  returnToVillage(){if(this.localVillage)this.openVillage(this.localVillage);else this.openWorldMap()}
  openMapField(id){
    if(this.garrisonTransfer){this.notify('请选择目的地的村庄或据点图标');return}
    if(this.marchReroute){this.notify('请选择目的地的村庄、据点或根据地图标');return}
    const field=mapField(id);if(!field)return
    if(!farmTaskAt(this.save,id)&&!villageControlled(this.save,field.villageId)){this.notify('需要先占领并驻军「'+villageName(field.villageId)+'」，才能耕种它的田地');return}
    this.mapSelected=field.villageId;this.open('farm');this.farmReturnToMap=true
    this.farmFieldId=id
  }
  openRegion(id){
    const site=mapRegion(id);if(!site)return
    // 已占领的外围村庄直接进入完整的村庄管理。
    if(site.villageId&&regionOwner(this.save,id)==='player'){this.openWorldMap();this.openVillage(site.villageId);return}
    this.openWorldMap();this.mapSelected=id;this.regionId=id;this.regionScroll=0;this.modal='region';this.dirty=true
  }
  openRegionDeployment(id){
    if(!mapRegion(id))return
    this.regionId=id;this.mapSelected=id;this.openCampaignDeployment(1);this.deploymentRegionId=id
  }
  openRegionAction(id){
    this.openRegion(id)
  }
  dispatchRegion(id,ids){
    if(this.scene==='battle'&&this.battle&&!this.battle.done){this.notify('请先结束当前战斗，再派遣新的部队');return}
    const result=startMarch(this.save,'region',id,ids)
    if(!result.ok){this.notify(result.message);return}
    this.persist();this.openWorldMap();this.notify(result.message)
  }
  openTransferPicker(originId,selected=[]){
    if(!mapRegion(originId))return
    this.transferOriginId=originId;this.transferSelected=[...selected]
    this.transferScroll=0;this.transferCollapsed=new Set();this.transferTier='all'
    this.open('transfer-picker')
  }
  drawTransferPicker(){
    const c=this.ctx,s=this.save,id=this.transferOriginId,origin=mapRegion(id)
    const local=transferUnitsAt(s,id),tierOf=deploymentTiers(s)
    const rows=lineageRows(local).map(({unit,depth})=>{
      const activity=formationActivity(s,unit.id,true)
      const status=activity?activityLabel(activity)+' · 暂不可转移':garrisonSite(s,unit.id)===id?(isBaseGarrison(s,unit.id)?'总部驻守':'驻防中'):'本地待命'
      return {unit,depth,tier:tierOf(unit),status,ready:!activity}
    })
    const {ids,total}=dispatchSelection(rows,this.transferSelected)
    this.transferSelected=ids
    const available=filterDispatchRows(rows,this.transferTier).filter(r=>r.ready).map(r=>r.unit.id)
    text(c,origin.name+' · 选择转移部队',312,275,22,C.ink,700)
    if(available.length)this.button('transfer-all',851,258,138,38,this.transferTier==='all'?'全选可转移':'全选本级',()=>{
      this.transferSelected=[...new Set([...ids,...available])]
    },'active')
    this.button('transfer-clear',1001,258,124,38,'清空选择',()=>{this.transferSelected=[]},'light')
    this.drawDispatchList('transfer',rows,ids,total,'transfer-picker',unitId=>{
      this.transferSelected=ids.includes(unitId)?ids.filter(k=>k!==unitId):[...ids,unitId]
    },'可多选，分队单独勾选。执行任务中的部队留在原地。')
    this.button('transfer-back',312,615,230,42,'返回驻地',()=>this.cancelGarrisonTransfer(),'light')
    this.button('transfer-next',565,615,560,42,ids.length?'选择目的地 · '+ids.length+' 支 / '+number(total)+' 人':'请勾选要转移的部队',()=>{
      if(!ids.length){this.notify('请先选择要转移的部队');return}
      this.openGarrisonTransfer(ids,id)
    },ids.length?'accent':'light')
  }
  openGarrisonTransfer(selection,originId){
    this.openWorldMap()
    this.garrisonTransfer={unitIds:Array.isArray(selection)?[...selection]:[selection],originId}
    this.mapSelected=originId
  }
  selectGarrisonTransferTarget(id){
    id=mapVillage(id)?.regionId??id
    if(id===this.garrisonTransfer.originId||!mapRegion(id)){this.notify('请选择另一处村庄或据点');return}
    this.garrisonTransfer.targetId=id;this.mapSelected=id;this.transferReviewScroll=0;this.open('garrison-transfer')
  }
  cancelGarrisonTransfer(){
    const origin=mapRegion(this.garrisonTransfer?.originId??this.transferOriginId)
    this.openWorldMap()
    if(origin.villageId)this.openVillage(origin.villageId)
    else this.openRegion(origin.id)
  }
  drawGarrisonTransfer(){
    const c=this.ctx,s=this.save,{originId,targetId,unitIds}=this.garrisonTransfer
    const origin=mapRegion(originId),target=mapRegion(targetId),enemies=regionEnemyTroops(s,targetId)
    const local=transferUnitsAt(s,originId),units=unitIds.map(id=>local.find(u=>u.id===id))
    const valid=units.every(u=>u&&!formationActivity(s,u.id,true))
    const total=units.reduce((n,u)=>n+(u?.troops||0),0)
    title(c,origin.name+' → '+target.name,312,281,27)
    text(c,valid?'共 '+units.length+' 支 · '+number(total)+' 人':'名单已变化，请重选部队',1125,281,19,valid?C.olive:C.red,700,'right')
    text(c,enemies?'敌军驻防 '+number(enemies)+' 人 · 抵达后交战，胜利后驻防。':'所选部队沿道路一同出发，抵达后开始驻防。',312,325,17,enemies?C.gold:C.muted)
    this.drawScrollableRoster({source:'garrison-transfer',key:'transferReviewScroll',view:{x:312,y:355,w:813,h:235},rows:units,rowHeight:48,cardHeight:42},(unit,y,right,i)=>{
      const unavailable=!unit||formationActivity(s,unit.id,true)
      box(c,312,y,right-312,42,C.raised,2,C.line)
      text(c,(i+1)+'.  '+(unit?unitName(unit):'已离开原驻地'),327,y+21,18,C.ink,700,'left',300)
      if(unit){
        text(c,number(unit.troops)+' 人',645,y+21,17,C.olive,600)
        drawLoadoutBadge(c,unit,812,y+21)
      }
      text(c,unavailable?'不可转移':'可出发',right-15,y+21,15,unavailable?C.red:C.muted,600,'right')
    })
    this.button('transfer-edit',312,615,218,42,'重选部队',()=>this.openTransferPicker(originId,unitIds),'light')
    this.button('transfer-reselect',545,615,220,42,'重新选地点',()=>{this.modal=null},'light')
    this.button('transfer-confirm',780,615,345,42,'确认转移 · '+units.length+' 支',()=>{
      const result=startGarrisonTransfer(s,unitIds,originId,targetId)
      if(!result.ok){this.notify(result.message);return}
      this.persist();this.openWorldMap();this.notify(result.message)
    },valid?'accent':'light')
  }
  openMarchControl(orderId){
    const order=(this.save.marchingOrders||[]).find(item=>item.id===orderId)
    if(!order)return
    if(order.encounterId||order.supportId){this.openEncounter(order.encounterId||order.supportId);return}
    this.marchControlOrderId=orderId
    this.open('march-control')
  }
  openMarchReroute(orderId){
    const order=(this.save.marchingOrders||[]).find(item=>item.id===orderId)
    if(!order){this.notify('该行军部队已抵达');this.openWorldMap();return}
    this.openWorldMap()
    this.marchReroute={orderId}
    focusCamera(this.mapCamera,marchPosition(order))
  }
  selectMarchRerouteTarget(location,isBase=false){
    const order=(this.save.marchingOrders||[]).find(item=>item.id===this.marchReroute?.orderId)
    if(!order){this.notify('该行军部队已抵达');this.openWorldMap();return}
    const targetKind=isBase?'base':location.villageId&&regionEnemyTroops(this.save,location.id)===0?'village':mapRegion(location.id)?'region':'village'
    const targetId=isBase?'base':targetKind==='village'?(location.villageId??location.id):location.id
    const preview=previewMarchReroute(this.save,order.id,targetKind,targetId)
    if(!preview.ok){this.notify(preview.message);return}
    if(preview.sameDest){this.notify('部队当前已前往该目的地，请选择其他地点');return}
    this.marchReroute.targetKind=targetKind
    this.marchReroute.targetId=targetId
    this.mapSelected=isBase?'base':location.id
    this.open('march-reroute')
  }
  cancelMarchReroute(){
    const orderId=this.marchReroute?.orderId
    this.openWorldMap()
    if(orderId&&(this.save.marchingOrders||[]).some(item=>item.id===orderId))this.openMarchControl(orderId)
  }
  returnMarchOrderToOrigin(orderId){
    const result=returnMarchToOrigin(this.save,orderId)
    if(!result.ok){this.notify(result.message);return}
    this.persist();this.openWorldMap();this.notify(result.message)
  }
  drawMarchControl(){
    const c=this.ctx,s=this.save,order=(s.marchingOrders||[]).find(item=>item.id===this.marchControlOrderId)
    if(!order){
      text(c,'该行军部队已抵达目的地',312,330,24,C.ink,700)
      this.button('march-control-back',312,615,220,42,'返回大地图',()=>{this.modal=null},'light')
      return
    }
    const target=marchTarget(order,s),info=marchOriginInfo(s,order)
    const remaining=Math.max(0,routeLength(order.route)-order.travelled)
    const eta=Math.ceil(remaining/(MARCH_SPEED*hungerStatus(s).speedMultiplier))
    const units=order.unitIds.map(id=>s.formations.find(u=>u.id===id)).filter(Boolean)
    const totalTroops=units.reduce((sum,u)=>sum+u.troops,0)
    text(c,`${info.originName} → ${target.name}`,312,286,28,C.ink,700)
    const statusText=order.status==='awaiting-battle'
      ?`已抵达目标外围 · ${order.waitForAll?'等待其他部队集结':'准备交战'}`
      :order.retreat?`撤退行军中 · 预计 ${eta} 秒抵达`
      :order.kind==='base'||order.kind==='recall'?`撤回行军中 · 预计 ${eta} 秒抵达`
      :`行军中 · 预计 ${eta} 秒抵达`
    text(c,statusText,312,326,18,order.status==='awaiting-battle'||order.retreat?C.gold:C.olive,600)
    const originHint=info.fallbackToBase
      ?`原驻地：${info.originName}（已被敌军占领，返回将改道${info.returnTarget.name}）`
      :info.alreadyReturning?`原驻地：${info.originName} · 部队已在返程途中`
      :`原驻地：${info.originName}${info.originStationed?'（返回后恢复驻防）':'（返回后待命）'}`
    text(c,originHint,312,358,15,info.fallbackToBase?C.gold:C.muted)
    const scrollable=this.drawScrollableRoster({source:'march-control',key:'marchControlScroll',view:{x:312,y:386,w:813,h:146},rows:units,rowHeight:48,cardHeight:42},(unit,y,right,i)=>{
      box(c,312,y,right-312,42,C.raised,2,C.line)
      text(c,unitName(unit),328,y+21,19,C.ink,700)
      text(c,`${number(unit.troops)} 人`,548,y+21,16,C.olive,600)
      drawLoadoutBadge(c,unit,650,y+21)
      text(c,i===0?'先头部队':'纵队跟随',right-12,y+21,13,C.muted,500,'right')
    })
    text(c,`行军编队：共 ${units.length} 支 · 总兵力 ${number(totalTroops)} 人`,312,554,15,C.muted)
    if(scrollable&&order.status!=='awaiting-battle')text(c,'上下滑动查看全部纵队',1125,554,13,C.muted,500,'right')
    if(order.status==='awaiting-battle'){
      this.button('march-control-attack',905,536,220,36,'查看交战时机',()=>{
        this.marchAttackRegionId=marchRegionId(order);this.open('march-attack')
      },'gold')
    }
    this.button('march-control-back',312,615,210,42,'返回大地图',()=>{this.modal=null},'light')
    this.button('march-control-return',544,615,278,42,info.alreadyReturning?'已在返回原驻地':info.fallbackToBase?'折返根据地中心':'返回原本驻地',()=>this.returnMarchOrderToOrigin(order.id),info.alreadyReturning?'light':'gold')
    this.button('march-control-reroute',844,615,281,42,'修改目的地',()=>this.openMarchReroute(order.id),'accent')
  }
  drawMarchReroute(){
    const c=this.ctx,s=this.save
    const preview=this.marchReroute?previewMarchReroute(s,this.marchReroute.orderId,this.marchReroute.targetKind,this.marchReroute.targetId):null
    if(!preview?.ok){
      text(c,'该行军部队已抵达或目标无效',312,330,24,C.ink,700)
      this.button('march-reroute-cancel',312,615,220,42,'返回大地图',()=>this.openWorldMap(),'light')
      return
    }
    const {order,target,eta,enemies,destKind}=preview,currentTarget=marchTarget(order,s)
    const units=order.unitIds.map(id=>s.formations.find(u=>u.id===id)).filter(Boolean)
    const totalTroops=units.reduce((sum,u)=>sum+u.troops,0)
    text(c,`改道前往 · ${target.name}`,312,306,30,C.ink,700)
    text(c,`原目标：${currentTarget.name}   →   新目标：${target.name}`,312,354,18,C.muted)
    const names=units.slice(0,3).map(u=>unitName(u)).join('、')+(units.length>3?` 等 ${units.length} 支`:'')
    text(c,`${names} · 共 ${number(totalTroops)} 人`,312,394,20,C.olive,600)
    text(c,`将从当前行军位置沿道路改道 · 预计 ${eta} 秒后抵达`,312,434,17,C.gold,600)
    const tip=destKind==='base'
      ?'部队将沿最近道路返回根据地中心待命。'
      :enemies>0?`敌军驻防 ${number(enemies)} 人 · 抵达后准备交战，胜利后驻防。`
      :'部队将从当前位置沿道路前往新目的地，抵达后开始驻防。'
    text(c,tip,312,474,17,enemies?C.gold:C.muted)
    this.button('march-reroute-reselect',312,615,220,42,'重新选地点',()=>{this.modal=null},'light')
    this.button('march-reroute-confirm',827,615,298,42,'确认修改目的地',()=>{
      const result=rerouteMarch(s,order.id,this.marchReroute.targetKind,this.marchReroute.targetId)
      if(!result.ok){this.notify(result.message);return}
      this.persist();this.openWorldMap();this.notify(result.message)
    },'accent')
  }
  beginRegionBattle(id,ids){
    const result=regionDispatch(this.save,id,ids)
    if(!result.ok){this.notify(result.message);return false}
    if(!regionEnemyTroops(this.save,id)){
      const stationed=occupyRegion(this.save,id,ids)
      if(!stationed.ok){this.notify(stationed.message);return false}
      this.persist();this.openRegion(id);this.notify(stationed.message);return true
    }
    if(!assignFormations(this.save,ids,'battle')){this.notify('所选部队已被占用');return false}
    const site=mapRegion(id)||mapLocation(id)
    const weather=pickBattleWeather('region:'+id+':'+Math.floor((this.save.elapsed||0)/180))
    this.battle=new CampaignBattle(1,result.units,regionRecord(this.save,id).enemies,this.save,'region:'+id,site?.type||null,weather)
    this.battle.regionId=id;this.battle.regionName=site.name;this.battle.regionDeployedIds=[...ids]
    this.scene='battle';this.modal=null;this.result=null;this.battleRosterScroll=0;this.pressed=false;this.syncBattleReadiness();updateMusic(this.scene);this.dirty=true
    return true
  }
  openRaid(id){
    const entry=this.save.raidAlerts.find(alert=>alert.id===id)||this.save.raidReports.find(report=>report.id===id)
    const site=raidSite(entry?.siteId)
    if(!site)return
    this.openRaidReport=null
    this.raidAlertId=id;this.mapSelected=site.regionId||site.id;focusCamera(this.mapCamera,site);this.open('raid')
  }
  showRaidRoute(alert){
    const marches=raidMarches(alert)
    if(!marches.length)return
    const points=marches.flatMap(march=>march.route)
    const xs=points.map(point=>point.x),ys=points.map(point=>point.y)
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys)
    const view=this.mapView,zoom=Math.min(.75,(view.w-560)/Math.max(1,right-left),(view.h-164)/Math.max(1,bottom-top))
    anchorCamera(this.mapCamera,zoom,{x:(left+right)/2,y:(top+bottom)/2},{x:view.x+view.w/2+120,y:view.y+view.h/2})
    this.modal=null;this.dirty=true
  }
  beginRaid(id){
    if(this.scene==='battle'&&this.battle&&!this.battle.done){this.notify('请先结束当前战斗');return}
    const deployment=raidDeployment(this.save,id)
    if(!deployment.ok){this.notify(deployment.message);return}
    const checkpoint=raidInterception(this.save,deployment.alert)
    if(checkpoint){this.notify(`敌军将先经过${checkpoint.name}，抵达后可在那里接管战斗`);return}
    if(!assignRaidDefenders(this.save,deployment)){this.notify('驻军状态已变化，请重新查看警报');return}
    this.battle=makeRaidBattle(deployment,this.save,pickBattleWeather('raid:'+deployment.alert.id+':'+deployment.site.id))
    this.scene='battle';this.modal=null;this.result=null;this.battleRosterScroll=0;this.pressed=false;this.syncBattleReadiness()
    this.persist()
    updateMusic(this.scene)
    this.dirty=true
  }
  openEncounter(id,report=null){
    const entry=report||this.save.encounters.find(e=>e.id===id)||this.save.encounterReports.find(e=>e.id===id)
    if(!entry)return
    this.encounterId=id;this.encounterReport=entry.outcome?entry:null
    this.supportScroll=0;this.supportCache=null
    this.marchReroute=null
    focusCamera(this.mapCamera,entry)
    this.open('encounter')
    this.dirty=true
  }
  commandEncounter(e){
    if(!this.save.encounters.includes(e)||this.scene==='battle')return
    this.battle=encounterBattle(this.save,e)
    this.scene='battle';this.modal=null;this.result=null;this.battleRosterScroll=0;this.pressed=false
    this.syncBattleReadiness();this.persist();updateMusic('battle');this.dirty=true
  }
  leaveEncounter(report=null){
    const id=this.battle.encounterId
    this.battle=null;this.pressed=false;this.openWorldMap();this.persist()
    if(!this.choosingBase&&report)this.openEncounter(id,report)
    else if(!report)this.notify('部队已交由自动指挥')
  }
  drawEncounterMarkers(){
    const c=this.ctx,v=this.mapView
    for(const e of this.save.encounters){
      const {x,y}=mapToScreen(this.mapCamera,e)
      if(x<v.x-72||x>v.x+v.w+72||y<v.y-58||y>v.y+v.h+28)continue
      const {friendly,hostile}=encounterStrength(this.save,e)
      const pulse=encounterBattle(this.save,e).time%1
      c.save()
      c.globalAlpha=1-pulse;c.lineWidth=2;c.strokeStyle='#f3b959'
      c.beginPath();c.arc(x,y,20+pulse*20,0,Math.PI*2);c.stroke();c.restore()
      circle(c,x,y,20,C.gold);circle(c,x,y,18,'#1c2825')
      for(const sign of [-1,1]){
        const color=sign===1?'#ff8566':'#87c6ff'
        line(c,x-sign*10,y+10,x+sign*10,y-10,color,3)
        line(c,x-sign*10,y+2,x-sign*2,y+10,color,2)
      }
      box(c,x-70,y+21,140,26,'#101d1bf5',4,'#a88349')
      text(c,number(friendly),x-12,y+34,14,'#ff987c',700,'right',53)
      text(c,'对',x,y+34,12,C.gold,600,'center')
      text(c,number(hostile),x+12,y+34,14,'#92c8ff',700,'left',53)
      this.buttons.push({id:'map-raid-road-'+e.id,x:x-70,y:y-22,w:140,h:70,fn:()=>this.openEncounter(e.id)})
    }
  }
  drawEncounter(){
    const c=this.ctx,s=this.save,e=s.encounters.find(e=>e.id===this.encounterId)
    const r=this.encounterReport||s.encounterReports.find(r=>r.id===this.encounterId)
    if(!e||this.encounterReport){
      if(r){
        this.encounterReport=r
        title(c,r.place+' · '+r.outcome,312,286,27)
        text(c,(r.roadPlace||r.place)+'    ·    '+(r.mapLabel||'行军遭遇战')+(r.envName?`（${r.envName}）`:''),312,324,16,C.muted,500,'left',810)
        text(c,'我方出战 '+number(r.deployed)+' 人    伤亡 '+number(r.lostTroops)+' 人',312,366,21,C.ink,700)
        text(c,'来敌 '+number(r.force)+' 人    歼敌 '+number(r.kills)+' 人    余敌 '+number(r.remaining)+' 人',312,404,19,'#9dc7ff',600)
        text(c,'金币 +'+r.coins+'   '+(capturedSuppliesLabel(r)||'本次无缴获'),312,456,18,C.gold,600,'left',810)
        const recovered=weaponSupplyLabels(r.recoveredWeapons).join(' · ')
        if(recovered)text(c,'打扫战场 · 回收 '+recovered,312,490,17,C.olive,600,'left',810)
        const summary=r.outcome==='敌军撤退'
          ?`敌军残部已撤回${r.enemyRetreatTo||'原出发据点'}，我方幸存部队继续执行原行军命令。`
          :r.win?'幸存部队继续执行原行军命令，沿途遭遇战不改变周边据点归属。'
          :r.retreatTo?`幸存部队正撤往${r.retreatTo}，敌军残部继续前进。`
          :r.remaining?'敌军残部继续执行原行军任务。'
          :'双方均已全军覆没，遭遇战结束。'
        text(c,summary,312,544,17,C.muted,500,'left',810)
      }else text(c,'这场遭遇战已结束。',312,342,22,C.ink)
      this.button('road-back',312,602,240,48,'返回大地图',()=>{this.modal=null},'light')
      if(r&&s.encounterReports.some(item=>item.id===r.id)){
        this.button('road-report-delete',876,602,248,48,'清除此条战报',()=>{
          removeEncounterReport(s,r.id);this.encounterReport=null;this.modal=null;this.persist();this.notify('已清除该条战报')
        },'dark')
      }
      return
    }
    if(this.modal==='road-support'){this.drawSupport(e);return}
    const b=encounterBattle(s,e)
    const {friendly,hostile,friendlyArmed,hostileArmed,friendlyNames,hostileNames,pending}=encounterStrength(s,e)
    const haven=safeHaven(s,e)
    if(this.modal==='road-retreat'){
      title(c,'撤出'+e.place+'？',312,304,26)
      text(c,haven?'参战部队将撤往'+haven.name+'，在途援军恢复原任务。':'附近没有可供撤离的据点。',312,384,20,C.ink,600)
      text(c,'伤亡和弹药消耗保留，敌军残部将继续行军。',312,429,18,C.muted)
      this.button('road-cancel',312,582,384,55,'继续应战',()=>this.open('encounter'),'light')
      if(haven)this.button('road-withdraw',720,582,404,55,'确认撤退',()=>{
        const report=finishEncounter(s,e,true)
        if(report){this.persist();this.openEncounter(e.id,report)}
      },'accent')
      return
    }
    const mapLabel=e.mapLabel||encounterEnvironments[e.terrain]?.mapLabel||'行军遭遇战'
    const envName=e.envName||encounterEnvironments[e.terrain]?.envName||'野外道路'
    title(c,mapLabel+' · '+encounterLabels[e.direction],312,276,25)
    text(c,'自动应战中  ·  '+Math.floor(b.time)+' 秒',1125,276,16,C.gold,600,'right')
    box(c,312,304,813,42,C.raised,3,C.line)
    text(c,'交战位置  '+(e.roadPlace||e.place),326,325,15,C.ink,600,'left',356)
    text(c,'战场环境  '+envName,696,325,15,C.olive,600,'left',216)
    text(c,'当前天气  '+b.weather.name,1111,325,15,C.gold,600,'right',190)
    const forceCard=(x,label,names,n,total,armed,extra,color)=>{
      box(c,x,358,396,142,C.raised,3,C.line)
      text(c,label,x+18,380,15,color,700)
      text(c,names,x+18,408,16,C.ink,700,'left',360)
      text(c,number(n)+' 人',x+18,443,25,C.ink,700)
      text(c,'初始 '+number(total)+' 人',x+148,445,14,C.muted,500)
      text(c,'配枪 '+number(armed)+' 把'+(extra?'   ·   '+extra:''),x+18,478,15,C.muted,500,'left',360)
    }
    forceCard(312,'我方部队',friendlyNames.join('、')||'等待后队抵达',friendly,b.maxHp,friendlyArmed,pending?`${pending}支在途`:'','#ff987c')
    forceCard(730,'敌方部队',hostileNames.join('、')||'敌军纵队',hostile,e.force,hostileArmed,`${mapRegion(e.originId)?.name||''} → ${raidSite(e.siteId)?.name||''}`,'#92c8ff')
    text(c,'当前状态  自动应战中    ·    已耗子弹 '+number(b.ammoSpent)+' 发    ·    '+(pending?'后队及援军 '+pending+' 支在途':'暂无在途援军'),312,526,16,C.ink,600)
    text(c,'胜利后缴获物资并继续原行军任务，沿途交战不会改变周边据点归属。',312,556,15,C.muted)
    this.button('road-command',312,596,204,50,'亲自指挥',()=>this.commandEncounter(e),'accent')
    this.button('road-auto',528,596,196,50,'继续自动战斗',()=>{this.modal=null},'light')
    this.button('road-support',736,596,190,50,'请求增援',()=>{this.supportCache=null;this.open('road-support')},'active')
    this.button('road-retreat',938,596,187,50,'下令撤退',()=>this.open('road-retreat'),'light')
  }
  drawSupport(e){
    const s=this.save,c=this.ctx,now=Date.now()
    if(!this.supportCache||now-this.supportCache.at>1000)this.supportCache={at:now,choices:supportOptions(s,e)}
    const choices=this.supportCache.choices
    text(c,e.place+' · 选择一支部队增援',312,277,22,C.ink,700)
    text(c,'按到达时间排列 · 战后返回原驻地或继续原行军任务',312,314,16,C.muted)
    if(!choices.length)text(c,'暂无可调派的驻军或行军部队',312,388,20,C.gold)
    const scrollable=this.drawScrollableRoster({source:'road-support',key:'supportScroll',view:{x:312,y:341,w:813,h:248},rows:choices,rowHeight:49,cardHeight:43},(o,y,right)=>{
      box(c,312,y,right-312,43,C.raised,3,C.line)
      text(c,o.name,326,y+22,17,C.ink,700,'left',170)
      text(c,number(o.troops)+' 人',507,y+22,16,C.olive,700)
      text(c,o.source,634,y+22,15,C.muted,500,'left',220)
      text(c,'约 '+o.seconds+' 秒',right-238,y+22,16,C.gold,600)
      this.button('aid-'+o.key,right-122,y+4,116,35,'增援',()=>{
        if(sendSupport(s,e,o.key)){this.persist();this.notify(o.name+'正赶往'+e.place)}
        else this.notify('部队状态已变化，请重新选择')
        this.open('encounter');this.supportCache=null
      },'accent')
    })
    this.button('road-detail',312,605,210,42,'返回战况',()=>this.open('encounter'),'light')
    if(scrollable)text(c,'上下滑动查看更多可调部队',1125,626,14,C.muted,500,'right')
  }
  drawRaidAlerts(){
    const c=this.ctx,s=this.save,expanded=this.raidPanelOpen===true
    const liveItems=[
      ...s.encounters.map(entry=>({kind:'encounter',entry})),
      ...s.raidAlerts.filter(a=>!a.encounterId).map(entry=>({kind:'raid',entry})),
      ...[s.enemyReinforcement,s.enemyOccupation].filter(o=>o&&!o.encounterId&&raidApproaching(o)).map(entry=>({kind:'enemy-move',entry})),
      ...(s.marchingOrders||[]).filter(o=>!o.encounterId&&!o.supportId&&!o.retreat&&marchRegionId(o)&&regionEnemyTroops(s,marchRegionId(o))>0).map(entry=>({kind:'region-attack',entry})),
    ]
    const reports=[
      ...s.encounterReports.map(entry=>({kind:'encounter-report',entry})),
      ...s.raidReports.map(entry=>({kind:'raid-report',entry})),
    ]
    const entries=[...liveItems,...reports]
    const urgentCount=s.encounters.length+s.raidAlerts.filter(a=>!a.encounterId).length
    const alertsCount=liveItems.length
    const threat=enemyAlertStatus(s)
    const edgeX=this.mapView.x,top=266
    const border=urgentCount?C.red:alertsCount||reports.length?C.gold:C.line
    const countLabel=alertsCount&&reports.length?`${alertsCount} / 战报${reports.length}`:alertsCount?String(alertsCount):reports.length?`战报 ${reports.length}`:'0'
    if(!expanded){
      const tabW=44,tabH=alertsCount||reports.length?102:82
      this.raidPanelBounds={x:edgeX,y:top,w:tabW,h:tabH}
      this.raidListScroll=null
      box(c,edgeX-2,top,tabW+2,tabH,'#19251ef2',6,border)
      if(urgentCount)box(c,edgeX,top+5,3,tabH-10,C.red,1)
      else if(alertsCount||reports.length)box(c,edgeX,top+5,3,tabH-10,C.gold,1)
      const cx=edgeX+tabW/2
      text(c,'›',cx,top+16,18,urgentCount?C.red:C.gold,700,'center')
      text(c,'战',cx,top+39,15,C.ink,700,'center')
      text(c,'况',cx,top+58,15,C.ink,700,'center')
      if(alertsCount||reports.length){
        const badgeColor=urgentCount?C.red:'#9d7933'
        const badgeCount=alertsCount||reports.length
        box(c,cx-14,top+73,28,19,badgeColor,4)
        text(c,String(badgeCount),cx,top+83,12,'#fff7e2',700,'center')
      }
      this.buttons.push({id:'raid-alert-toggle',x:edgeX,y:top,w:tabW,h:tabH,fn:()=>{this.raidPanelOpen=true}})
      return
    }
    const left=edgeX+12,width=238,headerH=42
    const rowH=62,cardH=54,listTop=top+46
    const contentH=entries.length?entries.length*rowH-4:32
    const listH=entries.length?Math.min(248,contentH):32
    const maxScroll=Math.max(0,contentH-listH)
    const scroll=Math.min(maxScroll,Math.max(0,this.raidAlertScroll||0))
    this.raidAlertScroll=scroll
    const clearBarH=reports.length?38:0
    const footerH=26
    const totalH=headerH+4+listH+6+clearBarH+footerH
    this.raidPanelBounds={x:left,y:top,w:width,h:totalH}
    box(c,left,top,width,totalH,'#19251ef0',4,border)
    // 顶部栏：点击收起并隐藏到左侧边缘按钮
    text(c,'战况播报',left+14,top+21,17,C.ink,700)
    text(c,countLabel,left+width-56,top+21,13,urgentCount?C.red:alertsCount||reports.length?C.gold:C.muted,600,'right')
    box(c,left+width-48,top+9,40,24,'#22332b',4,C.line)
    text(c,'‹ 藏',left+width-28,top+21,12,C.gold,700,'center')
    this.buttons.push({id:'raid-alert-toggle',x:left,y:top,w:width,h:headerH,fn:()=>{this.raidPanelOpen=false}})
    line(c,left+9,top+headerH,left+width-9,top+headerH,C.line)
    if(!entries.length){
      this.raidListScroll=null
      text(c,'当前没有战况',left+15,listTop+16,14,C.muted)
    }else{
      const cardX=left+9,cardW=maxScroll>0?212:220
      const listView={x:left+6,y:listTop-2,w:width-12,h:listH+4}
      this.raidListScroll=maxScroll>0?{view:{x:left,y:listTop-2,w:width,h:listH+4},max:maxScroll}:null
      c.save();c.beginPath();c.rect(listView.x,listView.y,listView.w,listView.h);c.clip()
      entries.forEach((item,i)=>{
        const y=listTop+i*rowH-scroll
        if(y+cardH<listView.y||y>listView.y+listView.h)return
        const topY=Math.max(y,listView.y),botY=Math.min(y+cardH,listView.y+listView.h)
        const {kind,entry}=item
        if(kind==='encounter'){
          const n=encounterStrength(s,entry)
          const lead=n.friendlyNames[0]||'我方'
          box(c,cardX,y,cardW,cardH,'#332d20',2,C.gold)
          text(c,'⚔ 行军遭遇战',cardX+10,y+17,15,C.gold,700,'left',140)
          text(c,'指挥 ›',cardX+cardW-9,y+17,13,C.gold,700,'right')
          text(c,`${lead} ${number(n.friendly)}人 VS 敌${number(n.hostile)}人`,cardX+10,y+39,12,C.ink,600,'left',cardW-18)
          if(botY>topY)this.buttons.push({id:'raid-alert-road-'+entry.id,x:cardX,y:topY,w:cardW,h:botY-topY,fn:()=>this.openEncounter(entry.id)})
          return
        }
        if(kind==='encounter-report'){
          box(c,cardX,y,cardW,cardH,C.raised,2,C.line)
          text(c,entry.place,cardX+10,y+17,15,C.ink,700,'left',142)
          text(c,'战报 ›',cardX+cardW-9,y+17,13,C.gold,700,'right')
          text(c,entry.outcome+' · 伤亡 '+number(entry.lostTroops)+' 人',cardX+10,y+39,12,C.muted,600,'left',cardW-18)
          if(botY>topY)this.buttons.push({id:'raid-alert-road-'+entry.id,x:cardX,y:topY,w:cardW,h:botY-topY,fn:()=>this.openEncounter(entry.id,entry)})
          return
        }
        if(kind==='enemy-move'){
          const target=raidSite(entry.siteId)
          const titleText=entry.reinforcement?`➜ 敌军增援${target.name}`:`➜ 敌军进驻${target.name}`
          box(c,cardX,y,cardW,cardH,'#1a2b34',2,'#5e9fd6')
          text(c,titleText,cardX+10,y+17,14,'#a8d7ff',700,'left',150)
          text(c,'定位 ›',cardX+cardW-9,y+17,13,'#92c8ff',700,'right')
          text(c,`发现敌军 ${number(entry.force)} 人 · ${raidOrigin(entry)?.name||'敌据点'}出发`,cardX+10,y+39,12,C.muted,600,'left',cardW-18)
          if(botY>topY)this.buttons.push({id:'raid-alert-move-'+entry.id,x:cardX,y:topY,w:cardW,h:botY-topY,fn:()=>{
            const pos=raidMarches(entry)[0]?.position||target
            focusCamera(this.mapCamera,pos);this.dirty=true
            this.notify(`${raidOrigin(entry)?.name||'敌军'}正派兵 ${number(entry.force)} 人${entry.reinforcement?'增援':'进驻'}${target.name}`)
          }})
          return
        }
        if(kind==='region-attack'){
          const regionId=marchRegionId(entry),target=mapRegion(regionId)
          const names=entry.unitIds.map(id=>s.formations.find(u=>u.id===id)).filter(Boolean).map(unitName)
          const squad=names[0]?`${names[0]}${names.length>1?'等':''}`:'我方部队'
          box(c,cardX,y,cardW,cardH,'#213127',2,C.olive)
          text(c,`⚔ ${target.name}争夺战`,cardX+10,y+17,15,C.ink,700,'left',150)
          text(c,'查看 ›',cardX+cardW-9,y+17,13,C.olive,700,'right')
          text(c,`${squad}${entry.status==='awaiting-battle'?'已抵待战':'正在进攻'}`,cardX+10,y+39,12,C.muted,600,'left',cardW-18)
          if(botY>topY)this.buttons.push({id:'raid-alert-attack-'+entry.id,x:cardX,y:topY,w:cardW,h:botY-topY,fn:()=>{
            focusCamera(this.mapCamera,target);this.mapSelected=target.id
            if(entry.status==='awaiting-battle')this.openRegionAction(target.id)
            else this.openRegion(target.id)
          }})
          return
        }
        const site=raidSite(entry.siteId),outcome=kind==='raid-report'?raidReportStatus(entry):null,origin=raidOrigin(entry),origins=raidOrigins(entry)
        box(c,cardX,y,cardW,cardH,C.raised,2,outcome?C.line:C.red)
        text(c,outcome?site.name:`⚠ ${site.name}遭袭`,cardX+10,y+17,15,C.ink,700,'left',146)
        const defenders=!outcome?raidDefenders(s,site).reduce((n,u)=>n+u.troops,0):0
        const label=outcome||(raidSite(entry.interceptedTargetId)?`拦截来敌 ${entry.force} 人`:origins.length>1?`${origins.length}处联军 · 来敌 ${entry.force} 人`:defenders?`驻军 ${defenders}人 · 来敌 ${entry.force}人`:origin?`${origin.name} · 来敌 ${entry.force}人`:`来敌 ${entry.force} 人`)
        text(c,label,cardX+10,y+39,12,outcome?C.muted:C.red,600,'left',cardW-18)
        text(c,outcome?'战报 ›':raidApproaching(entry)?'行军中 ›':'指挥 ›',cardX+cardW-9,y+17,13,outcome?C.gold:C.olive,600,'right')
        if(botY>topY)this.buttons.push({id:'raid-alert-'+entry.id,x:cardX,y:topY,w:cardW,h:botY-topY,fn:()=>this.openRaid(entry.id)})
      })
      c.restore()
      if(maxScroll>0){
        const trackX=left+width-9,trackY=listTop,trackH=listH
        box(c,trackX,trackY,4,trackH,'#283a33',2)
        const thumbH=Math.max(24,Math.round(trackH*listH/contentH))
        const thumbY=trackY+Math.round((trackH-thumbH)*scroll/maxScroll)
        box(c,trackX,thumbY,4,thumbH,C.gold,2)
      }
    }
    let footerY=listTop+listH+6
    if(reports.length){
      this.button('raid-alert-clear',left+9,footerY,width-18,30,`清除全部战报 (${reports.length})`,()=>{
        const cleared=clearRaidReports(s)|clearEncounterReports(s)
        if(cleared){this.raidAlertScroll=0;this.persist();this.notify('已清除全部战报')}
      },'dark')
      footerY+=clearBarH
    }
    line(c,left+9,footerY,left+width-9,footerY,C.line)
    const threatColor=threat.collapsed?C.olive:threat.level>=3?C.red:threat.level===2?C.gold:C.muted
    const threatText=threat.collapsed?'敌城已清 · 兵源断绝':`敌军态势 · ${threat.label}（${threat.enemyCities}城）`
    text(c,threatText,left+15,footerY+14,12,threatColor,600)
  }
  drawRaidDetail(){
    const c=this.ctx,id=this.raidAlertId,info=raidDeployment(this.save,id)
    const report=this.save.raidReports.find(report=>report.id===id)||this.openRaidReport
    if(report){
      this.openRaidReport=report
      text(c,`${raidSite(report.siteId).name} · ${raidReportStatus(report)}`,312,303,25,C.ink,700)
      const deployed=report.deployedTroops===undefined?'':` · 我方出战 ${number(report.deployedTroops)} 人${report.unarmedTroops?`（${number(report.unarmedTroops)} 人无武器）`:''}`
      text(c,`自动应敌战报 · 来敌 ${report.force} 人${deployed}`,312,352,19,C.gold,600)
      const origin=raidOrigin(report),origins=raidOrigins(report)
      const originLabel=origins.length>1?`联军出发地 · ${origins.map(item=>item.origin.name).slice(0,4).join('、')}${origins.length>4?`等${origins.length}处`:''}`:origin?`敌军出发地 · ${origin.name}`:''
      const garrison=report.occupied?` · 敌军留驻 ${report.enemyTroops} 人`:''
      if(originLabel||garrison)text(c,(originLabel||'占领情况')+garrison,312,381,16,C.blue,600)
      if(report.outcome==='undefended')text(c,'本次没有可出战的驻地人员。',312,420,18,C.muted)
      else{
        text(c,`击败敌军 ${report.kills} 人 · 我方伤亡 ${report.lostTroops} 人`,312,410,18,C.ink)
        text(c,`金币 +${report.coins}`,312,452,18,C.gold)
        const captured=capturedSuppliesLabel(report)
        if(captured)text(c,'缴获入库 · '+captured,312,494,17,C.olive)
        const recovered=weaponSupplyLabels(report.recoveredWeapons).join(' · ')
        if(recovered)text(c,'打扫战场 · 回收己方武器 · '+recovered,312,captured?528:494,17,C.olive)
      }
      const originalTarget=raidSite(report.interceptedTargetId)
      if(originalTarget)text(c,`沿路拦截 · 敌军原目标 ${originalTarget.name}`,312,565,15,C.muted)
      this.button('raid-back',312,615,180,42,'返回大地图',()=>{this.modal=null},'light')
      if(this.save.raidReports.some(item=>item.id===report.id)){
        this.button('raid-report-delete',508,615,180,42,'清除此战报',()=>{
          removeRaidReport(this.save,report.id);this.openRaidReport=null;this.modal=null;this.persist();this.notify('已清除该条战报')
        },'gold')
      }
      return
    }
    if(!info.site){text(c,'这条驻地警报已解除。',720,410,24,C.muted,600,'center');return}
    box(c,312,269,813,160,C.raised,2,C.line)
    const origin=raidOrigin(info.alert),origins=raidOrigins(info.alert),approaching=raidApproaching(info.alert)
    text(c,`${info.site.name} · ${approaching?'敌军行军中':'交战中'}`,334,293,25,C.ink,700)
    if(origins.length>1){
      const breakdown=origins.slice(0,3).map(item=>`${item.origin.name}${item.force}人`).join(' + ')+(origins.length>3?` 等${origins.length}处`:'')
      text(c,`联军进攻（${origins.length}处）· 来敌 ${info.alert.force} 人（${breakdown}）`,334,325,17,C.blue,600)
    }else{
      text(c,`${origin?`来自 ${origin.name} · `:''}来敌 ${info.alert.force} 人`,334,325,19,C.blue,600)
    }
    const unarmed=info.unarmedTroops?`（${number(info.unarmedTroops)} 人无武器）`:''
    text(c,`我方可出战 ${info.units.length} 支 / ${number(info.troops)} 人${unarmed}`,334,356,19,C.gold,600)
    const baseDefense=info.site.id===this.save.baseVillageId
    text(c,`敌军装备 · ${raidEquipmentNames(info.alert).join(' / ')}`,334,384,15,C.muted)
    text(c,baseDefense?'根据地中心留守编制与未编人员全员出战 · 缺弹或无枪时可投掷手榴弹。':'驻地部队全员应敌 · 缺弹或无枪时可投掷手榴弹，耗尽后近战。',334,410,15,C.gold)
    text(c,`${Math.ceil(info.alert.responseSeconds)} 秒后自动结算 · 可在倒计时结束前接管`,312,455,18,C.ink)
    const originalTarget=raidSite(info.alert.interceptedTargetId),checkpoint=raidInterception(this.save,info.alert)
    if(!info.ok)text(c,info.message,312,491,16,C.gold)
    if(originalTarget||checkpoint)text(c,originalTarget?`沿路拦截 · 敌军原目标 ${originalTarget.name}`:`敌军将先经过${checkpoint.name}，抵达后可在那里接管战斗`,312,info.ok?491:522,16,C.gold)
    this.button('raid-back',312,615,180,42,'返回大地图',()=>{this.modal=null},'light')
    if(approaching)this.button('raid-route',508,615,280,42,'查看行军路线',()=>this.showRaidRoute(info.alert),'light')
    this.button('raid-manual',827,615,298,42,'亲自指挥',()=>this.beginRaid(id),info.ok&&!checkpoint?'accent':'light')
  }
  drawRaidRoutes(markers){
    const c=this.ctx
    c.save();c.strokeStyle='#72a9edb8';c.lineWidth=2;c.setLineDash([7,6])
    for(const {marches} of markers){
      for(const march of marches){
        c.beginPath()
        march.route.forEach((point,i)=>{const p=mapToScreen(this.mapCamera,point);if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y)})
        c.stroke()
      }
    }
    c.restore()
  }
  drawRaidMarkers(markers){
    const c=this.ctx,view=this.mapView,markerScale=mapMarkerScale(this.mapCamera)
    for(const {alert,marches,occupation,reinforcement} of markers){
      if(marches.length||occupation||reinforcement){
        const site=raidSite(alert.siteId),blue=reinforcement?'#8ee0ec':'#9dc7ff',joint=marches.length>1
        const columns=marches.length?marches:[{origin:raidOrigin(alert),force:alert.force,position:site}]
        columns.forEach((col,index)=>{
          const p=mapToScreen(this.mapCamera,col.position||site)
          if(p.x<view.x-130||p.x>view.x+view.w+130||p.y<view.y-60||p.y>view.y+view.h+60)return
          circle(c,p.x,p.y,19,reinforcement?'#14333d':'#183047');icon(c,'army',p.x,p.y,25,blue)
          box(c,p.x-58,p.y+20,116,42,reinforcement?'#132b34f5':'#182939f5',3,reinforcement?'#58b8c9':MAP_FLAG_COLORS.enemy)
          text(c,reinforcement?`敌援 ${col.force} 人`:`敌军 ${col.force} 人`,p.x,p.y+32,14,blue,700,'center')
          text(c,reinforcement?`驰援${site.name}`:occupation?`进驻${site.name}`:joint?`联军·${col.origin.name}`:`来自${col.origin.name}`,p.x,p.y+50,12,blue,500,'center')
          const buttonId=reinforcement?'map-raid-reinforce-'+alert.id:index?'map-raid-'+alert.id+'-'+index:'map-raid-'+alert.id
          this.buttons.push({id:buttonId,x:p.x-58,y:p.y-19,w:116,h:81,fn:()=>occupation||reinforcement?this.openRegion(site.regionId||site.id):this.openRaid(alert.id)})
        })
      }else{
        const p=mapToScreen(this.mapCamera,raidSite(alert.siteId))
        if(p.x<view.x-130||p.x>view.x+view.w+130||p.y<view.y-60||p.y>view.y+view.h+60)continue
        const pulse=1-alert.responseSeconds%1,radius=30*markerScale+8+14*pulse
        c.beginPath();c.arc(p.x,p.y,radius,0,Math.PI*2);c.strokeStyle=`rgba(255,163,91,${.7-.5*pulse})`;c.lineWidth=2;c.stroke()
        const x=p.x+26*markerScale,y=p.y-35
        box(c,x,y,96,32,'#492b21f2',4,C.gold)
        line(c,x+9,y+23,x+23,y+9,C.gold,2);line(c,x+9,y+9,x+23,y+23,C.gold,2)
        line(c,x+9,y+17,x+15,y+23,C.gold,2);line(c,x+17,y+23,x+23,y+17,C.gold,2)
        text(c,'交战中',x+31,y+16,14,C.gold,700)
        this.buttons.push({id:'map-raid-'+alert.id,x,y,w:96,h:32,fn:()=>this.openRaid(alert.id)})
      }
    }
  }
  updateMapMarches(seconds){
    if(!this.save.marchingOrders?.length){
      if(this.modal==='march-attack'){this.modal=null;this.dirty=true}
      return
    }
    const waitingBefore=this.save.marchingOrders.filter(order=>order.status==='awaiting-battle').length
    const arrived=advanceMarches(this.save,seconds)
    const orders=this.save.marchingOrders
    const waiting=orders.filter(order=>order.status==='awaiting-battle')
    this.dirty=true
    if(arrived.length||waiting.length!==waitingBefore)this.persist()
    if(arrived.length){
      const msg=arrived.map(r=>r.returnedHome?`部队已撤回${r.target.name}待命`:r.retreated?`撤退部队已抵达${r.target.name}`:`部队已抵达${r.target.name}并完成驻防`).join('；')
      this.notify(msg)
    }
    if(this.scene==='battle'&&this.battle?.regionId!=null&&!this.battle.done){
      const reinforcements=waiting.filter(order=>marchRegionId(order)===this.battle.regionId)
      if(reinforcements.length)this.commitMarchBattle(this.battle.regionId,reinforcements,true)
      return
    }
    if(this.modal==='march-attack'&&!waiting.some(order=>marchRegionId(order)===this.marchAttackRegionId))this.modal=null
    if(this.marchReroute&&!orders.some(order=>order.id===this.marchReroute.orderId)){
      this.marchReroute=null
      if(this.modal==='march-reroute')this.modal=null
    }
    if(this.modal==='march-control'&&!orders.some(order=>order.id===this.marchControlOrderId))this.modal=null
    if(this.scene!=='world-map'||this.modal||this.garrisonTransfer||this.marchReroute||this.relocatingBase||this.relocatingArmory)return
    for(const order of waiting){
      const regionId=marchRegionId(order),group=orders.filter(ally=>marchRegionId(ally)===regionId)
      if(group.every(ally=>ally.status==='awaiting-battle'))this.commitMarchBattle(regionId,group)
      else if(group.some(ally=>ally.waitForAll))continue
      else{
        this.marchAttackRegionId=regionId
        this.open('march-attack')
      }
      break
    }
  }
  commitMarchBattle(regionId,orders,reinforce=false){
    const s=this.save,previous=s.marchingOrders,ids=orders.flatMap(order=>order.unitIds)
    s.marchingOrders=previous.filter(order=>!orders.includes(order))
    if(reinforce){
      const result=campaignDeployment(s,ids)
      if(!result.ok||!assignFormations(s,ids,'battle')){
        s.marchingOrders=previous
        this.notify(result.ok?'援军暂时无法加入战斗':result.message)
        return
      }
      this.battle.reinforce(result.units)
      this.battle.regionDeployedIds.push(...ids)
      this.notify(`援军已抵达 · ${number(result.troops)} 人加入战斗`)
    }else if(!this.beginRegionBattle(regionId,ids)){
      s.marchingOrders=previous
      return
    }
    this.persist()
  }
  chooseMarchAttack(wait){
    const id=this.marchAttackRegionId,group=this.save.marchingOrders.filter(order=>marchRegionId(order)===id)
    const ready=group.filter(order=>order.status==='awaiting-battle')
    if(!ready.length){this.modal=null;return}
    if(wait&&ready.length<group.length){
      for(const order of ready)order.waitForAll=true
      this.modal=null;this.dirty=true;this.persist()
      this.notify(`部队在${mapRegion(id).name}等待集结，到齐后出击`)
      return
    }
    this.commitMarchBattle(id,ready)
  }
  drawMarchAttack(){
    const c=this.ctx,s=this.save,id=this.marchAttackRegionId
    const group=s.marchingOrders.filter(order=>marchRegionId(order)===id)
    const ready=group.filter(order=>order.status==='awaiting-battle')
    const moving=group.filter(order=>order.status==='moving')
    const troops=orders=>orders.flatMap(order=>order.unitIds).reduce((sum,unitId)=>sum+(s.formations.find(unit=>unit.id===unitId)?.troops||0),0)
    text(c,`${mapRegion(id).name} · 我方部队已抵达`,312,305,26,C.ink,700)
    text(c,`已到达 ${number(ready.flatMap(order=>order.unitIds).length)} 支 · ${number(troops(ready))} 人`,312,365,20,C.olive,600)
    if(moving.length){
      const remaining=Math.max(...moving.map(order=>routeLength(order.route)-order.travelled))
      const eta=Math.ceil(remaining/(MARCH_SPEED*hungerStatus(s).speedMultiplier))
      text(c,`途中 ${number(moving.flatMap(order=>order.unitIds).length)} 支 · ${number(troops(moving))} 人 · 预计 ${eta} 秒后到齐`,312,409,20,C.gold,600)
      text(c,'立即出击后，后续部队抵达时会自动加入战斗。',312,480,17,C.muted)
      this.button('march-attack-wait',312,573,393,58,'等待部队到齐',()=>this.chooseMarchAttack(true),'light')
    }else text(c,'部队已全部到齐。',312,409,20,C.olive,600)
    this.button('march-attack-now',732,573,393,58,'立即出击',()=>this.chooseMarchAttack(false),'accent')
  }
  drawMapMarches(){
    const c=this.ctx,view=this.mapView,picking=this.choosingBase||this.relocatingBase||this.relocatingArmory
    const interactive=!picking&&!this.garrisonTransfer&&!this.marchReroute
    for(const order of this.save.marchingOrders||[]){
      if(order.encounterId)continue
      const positions=marchUnitPositions(order),lead=positions[0]||marchPosition(order),target=marchTarget(order,this.save)
      const eta=Math.ceil(((order.supportDistance??routeLength(order.route))-order.travelled)/(MARCH_SPEED*hungerStatus(this.save).speedMultiplier))
      const scale=mapMarkerScale(this.mapCamera)
      const isSelectedReroute=this.marchReroute?.orderId===order.id
      if(isSelectedReroute&&order.route?.length>=2){
        c.save();c.beginPath()
        const startPt=mapToScreen(this.mapCamera,lead)
        c.moveTo(startPt.x,startPt.y)
        let walked=0
        for(let i=1;i<order.route.length;i++){
          const a=order.route[i-1],b=order.route[i]
          walked+=Math.hypot(b.x-a.x,b.y-a.y)
          if(walked>order.travelled){const sp=mapToScreen(this.mapCamera,b);c.lineTo(sp.x,sp.y)}
        }
        c.setLineDash([8,6]);c.strokeStyle='rgba(232,185,72,.82)';c.lineWidth=3;c.stroke();c.setLineDash([])
        c.restore()
      }
      // 按选择顺序沿道路纵队行军，从队尾往队首绘制确保先头部队压在最上方。
      for(let i=positions.length-1;i>=0;i--){
        const entry=positions[i],unit=this.save.formations.find(u=>u.id===entry.unitId)
        if(!unit)continue
        const p=mapToScreen(this.mapCamera,entry)
        if(p.x<view.x-100||p.x>view.x+view.w+100||p.y<view.y-80||p.y>view.y+view.h+80)continue
        c.save();c.translate(p.x,p.y);c.scale(scale,scale)
        if(isSelectedReroute&&i===0){
          c.beginPath();c.arc(0,0,34,0,Math.PI*2);c.strokeStyle=C.gold;c.lineWidth=2.5;c.stroke()
        }
        this.drawTacticalUnit({x:0,y:0,hp:unit.troops,maxHp:unit.troops,name:unitName(unit)},false,false)
        c.restore()
        if(interactive){
          const hw=Math.max(36*scale,26),hh=Math.max(36*scale,26)
          const hx=Math.max(view.x,p.x-hw),hy=Math.max(view.y,p.y-hh)
          const hwClamped=Math.min(view.x+view.w,p.x+hw)-hx,hhClamped=Math.min(view.y+view.h,p.y+hh)-hy
          if(hwClamped>0&&hhClamped>0)this.buttons.push({id:i===0?'map-march-'+order.id:'map-march-'+order.id+'-'+i,x:hx,y:hy,w:hwClamped,h:hhClamped,fn:()=>this.openMarchControl(order.id)})
        }
      }
      const trail=positions[1]
      const labelOffsetY=trail&&lead.y<trail.y-12?-44:47
      const label=mapToScreen(this.mapCamera,lead)
      c.save();c.translate(label.x,label.y);c.scale(scale,scale)
      const status=order.waitForAll?'抵达 · 等待集结':'抵达 · 等待交战'
      const moveLabel=order.supportId?'赶往遭遇战 · '+eta+'秒':order.retreat?`撤退 → ${target.name} · ${eta}秒`:order.kind==='base'||order.kind==='recall'?`撤回 → ${target.name} · ${eta}秒`:`→ ${target.name} · ${eta}秒`
      text(c,order.status==='awaiting-battle'?status:moveLabel,0,labelOffsetY,11,C.gold,600,'center');c.restore()
    }
    for(const task of farmTasks(this.save)){
      if(!task.phase)continue
      const point=farmTravelPosition(task)
      const groups=task.allocations||(task.unitIds?task.unitIds.map(unitId=>({unitId,troops:this.save.formations.find(u=>u.id===unitId)?.troops||0})):[{troops:task.workers}])
      groups.forEach((group,i)=>{
        const unit=this.save.formations.find(u=>u.id===group.unitId)
        if(task.unitIds&&!unit)return
        const p=mapToScreen(this.mapCamera,{x:point.x+(i-(groups.length-1)/2)*115,y:point.y})
        c.save();c.translate(p.x,p.y);c.scale(mapMarkerScale(this.mapCamera),mapMarkerScale(this.mapCamera))
        this.drawTacticalUnit({x:0,y:0,hp:group.troops,maxHp:group.troops,name:unit?unitName(unit)+'分队':'未编人员'},false,false);c.restore()
      })
      const p=mapToScreen(this.mapCamera,point)
      c.save();c.translate(p.x,p.y);c.scale(mapMarkerScale(this.mapCamera),mapMarkerScale(this.mapCamera))
      text(c,task.phase==='returning'?'返回'+villageName(task.villageId):task.phase==='outbound'?'前往田地代耕':`代耕中 · 剩余${Math.ceil(FARM.duration-task.elapsed)}秒`,0,48,11,C.gold,600,'center');c.restore()
    }
  }
  drawRegion(){
    const c=this.ctx,s=this.save,site=mapRegion(this.regionId),owner=regionOwner(s,site.id),enemy=regionEnemyTroops(s,site.id),units=regionUnits(s,site.id)
    const localUnits=enemy?[]:regionLocalUnits(s,site.id),standby=localUnits.length-units.length
    const occupation=s.enemyOccupation?.siteId===(site.villageId??site.id)?s.enemyOccupation:null
    const reinforcement=s.enemyReinforcement?.siteId===(site.villageId??site.id)?s.enemyReinforcement:null
    const options=gatheringOptions(site),tasks=Object.values(s.gatheringTasks[site.id]||{}),river=site.type==='river'
    icon(c,site.type,345,284,40,MAP_TERRAIN_STYLES[site.type].color)
    text(c,`${site.villageId?populationRule(site.villageId).name:REGION_KINDS[site.type]} · ${owner==='enemy'?'敌军控制':owner==='player'?'我方驻防':'暂无驻军'}`,385,277,23,owner==='enemy'?C.gold:C.olive,700)
    text(c,enemy?`${formationScaleLabel(enemy)}守军 · ${number(enemy)} 人 · ${regionRecord(s,site.id).enemies.length} 支部队`:`我方驻军 ${localUnits.length} 支 / ${localUnits.reduce((n,u)=>n+u.troops,0)} 人${standby?'（含待命 '+standby+' 支）':''}`,385,312,18,C.muted)
    if(!enemy&&(localUnits.length||s.baseVillageId===site.id))this.button('region-transfer',895,256,230,39,'转移驻地',()=>this.openTransferPicker(site.id),'accent')
    if(site.type==='city')text(c,`城内人口 ${number(villagePopulation(s,site.id))} 人`,1125,312,17,C.muted,600,'right')
    else if(site.villageId)text(c,`村民 ${number(villagePopulation(s,site.villageId))} 人`,1125,312,17,C.muted,600,'right')
    text(c,enemy?(reinforcement?`敌军 ${number(reinforcement.force)} 人正从${raidOrigin(reinforcement).name}驰援此地，可沿途截击或趁援兵未到抢先攻占。`:'选择部队进攻，击败全部守军后占领该地区。'):occupation?`敌军 ${number(occupation.force)} 人从${raidOrigin(occupation).name}出发，正前往本据点。`:river?'驻军可捕鱼，鲜鱼自动入库，可送灶房加工。':options.length>1?'可派不同驻军同时采集木头和干草，成果自动入库。':options.length?'驻军可采集矿石，成果自动入库。':'可派空闲编制进驻，占领后部队留在此处防守。',312,358,17,C.ink)
    if(!enemy&&options.length&&(localUnits.length||tasks.length))this.button('region-gather',895,337,230,39,river?(tasks.length?'查看捕鱼':'安排捕鱼'):tasks.length?`查看采集 · ${tasks.length} 项`:'安排采集',()=>{
      this.gatherMaterial=tasks[0]?.material||options[0].id;this.setFacilityStaffing();this.open('gathering')
    },'accent')
    if(!enemy&&site.type==='city'&&owner==='player'){
      const hasPlan=!!Object.keys(regionRecord(s,site.id)?.defensePlan||{}).length
      this.button('region-city-defense',895,337,230,39,hasPlan?'城防布防 · 已布防':'城防布防',()=>this.openCityDefense(site.id),'accent')
    }
    const isCurrentBase=s.baseVillageId!=null&&(s.baseVillageId===site.id||s.baseVillageId===site.villageId)
    const cityArmory=site.type==='city'&&!enemy&&(owner==='player'||armorySiteIds(s).includes(site.id))
    const regionView={x:312,y:390,w:813,h:cityArmory?174:204}
    let scrollable=false
    if(localUnits.length){
      const rows=lineageRows(localUnits)
      scrollable=this.drawScrollableRoster({source:'region',key:'regionScroll',view:regionView,rows,rowHeight:50,cardHeight:43},({unit,depth},y,right)=>{
        const x=rosterRowX(depth),stationed=units.includes(unit),busy=formationActivity(s,unit.id,true)
        const parentState=splitParentState(s,unit)
        const canSplit=stationed&&!busy&&garrisonSplitTypes(s,unit).length>0
        const canRejoin=!busy&&parentState.sameSite
        const canRecall=stationed&&!isCurrentBase&&(!parentState.hasParent||parentState.sameSite)
        const task=tasks.find(task=>task.unitIds.includes(unit.id))
        box(c,x,y,right-x,43,C.raised,2,C.line);text(c,unitName(unit),x+15,y+22,depth?17:20,C.ink,700,'left',550-x)
        text(c,`${number(unit.troops)} 人`,575,y+12,16,C.olive,600)
        drawLoadoutBadge(c,unit,575,y+31)
        const actions=[]
        if(stationed){
          if(!busy){
            if(canRejoin)actions.push({id:'region-rejoin-'+unit.id,label:'合回上级',fn:()=>this.combineBranch(unit),style:'accent'})
            if(canSplit)actions.push({id:'region-split-'+unit.id,label:'分出部队',fn:()=>this.openGarrisonSplit(unit.id,'region'),style:'light'})
          }
          if(canRecall)actions.push({id:'region-recall-'+unit.id,label:'撤回总部',fn:()=>{
            const r=startRecallMarch(s,site.id,unit.id)
            if(!r.ok){this.notify(r.message);return}
            this.persist()
            if(r.order&&!regionUnits(s,site.id).length){this.openWorldMap();focusCamera(this.mapCamera,site)}
            this.notify(r.message)
          },style:'light'})
        }else if(canRejoin){
          actions.push({id:'region-rejoin-'+unit.id,label:'合回上级',fn:()=>this.combineBranch(unit),style:'accent'})
        }
        text(c,task?gatheringAction(task.material)+'中':busy?activityLabel(busy):stationed?(isCurrentBase?'总部驻守':'驻防中'):'待命中',702,y+22,14,busy?C.gold:C.muted)
        const btnW=95,gap=7
        const startX=right-4-(actions.length*btnW+Math.max(0,actions.length-1)*gap)
        actions.forEach((act,idx)=>this.button(act.id,startX+idx*(btnW+gap),y+4,btnW,34,act.label,act.fn,act.style))
      })
    }else if(enemy){
      const enemies=regionRecord(s,site.id).enemies
      scrollable=this.drawScrollableRoster({source:'region',key:'regionScroll',view:regionView,rows:enemies,rowHeight:42,cardHeight:36},(u,y,right)=>{
        box(c,312,y,right-312,36,C.raised,2,C.line)
        text(c,`${u.name} · ${u.troops.toLocaleString()} 人 · ${weaponById(u.weapon).name}`,328,y+18,16,C.muted)
      })
    }else text(c,'尚未派驻我方部队',312,423,17,C.muted)
    if(scrollable&&!cityArmory)text(c,'上下滑动查看更多',1125,604,13,C.muted,500,'right')
    if(cityArmory)this.drawArmoryActions(site.id,'region',576,34)
    const canRelocateHere=!enemy&&s.baseVillageId!=null&&!isCurrentBase
    this.button('region-back',312,615,230,42,isCurrentBase?'返回根据地':'返回大地图',()=>isCurrentBase?this.open('base'):this.openWorldMap(),'light')
    this.button('region-dispatch',565,615,canRelocateHere?320:560,42,enemy?'选择部队 · 进攻占领':units.length?'增派驻防部队':'选择部队 · 进驻占领',()=>this.openRegionDeployment(site.id),'accent')
    if(canRelocateHere)this.button('region-relocate-base',905,615,220,42,'设为根据地中心',()=>this.openBaseRelocation(site.id),'accent')
  }
  drawGathering(){
    const c=this.ctx,s=this.save,id=this.regionId,tasks=s.gatheringTasks[id]||{},options=gatheringOptions(mapRegion(id)),material=this.gatherMaterial||options[0].id
    const task=tasks[material],name=gatheringName(material),action=gatheringAction(material),fishing=material===FISH.id,stock=gatheringStock(s,material)
    const deployed=task?.unitIds.length??0,slots=Math.max(0,PROJECT_UNIT_LIMIT-deployed),adding=task&&this.addingFacilityStaff&&slots>0
    options.forEach((option,i)=>this.button('gather-material-'+option.id,312+i*278,257,257,40,tasks[option.id]?`${option.name} · 已派 ${tasks[option.id].workers} 人`:option.name,()=>{
      if(this.gatherMaterial===option.id)return
      this.gatherMaterial=option.id;this.setFacilityStaffing()
    },material===option.id?'accent':'light'))
    if(fishing)this.button('gather-kitchen',895,257,230,40,'去灶房加工',()=>this.open('kitchen'),'light')
    supplyArt(c,material,340,326,45)
    text(c,`仓库 ${name} ${number(stock)} 份`,377,325,21,C.olive,700)
    text(c,fishing?'每人每分钟捕 1 份鲜鱼，自动入库。':'每人每分钟采集 1 份，自动入库；可以离开面板。',312,364,16,C.muted)
    if(options.length>1)text(c,'木头、干草可由不同部队同时采集。',1125,364,15,C.muted,400,'right')
    if(task&&!adding){
      const status=hungerStatus(s).disabled?`极度饥饿，${fishing?'捕鱼':'采集'}暂停`:stock>=MATERIAL_LIMIT?'仓库已满':`${action}中`
      text(c,`${task.workers} 人 · ${status}`,312,425,21,C.ink,700)
      text(c,`已派 ${deployed} / ${PROJECT_UNIT_LIMIT} 支`,1125,425,16,C.olive,600,'right')
      box(c,312,455,813,10,C.line,3);box(c,312,455,813*task.elapsed/GATHER_INTERVAL,10,C.olive,3)
      text(c,`本轮进度 ${Math.floor(task.elapsed)} / ${GATHER_INTERVAL} 秒`,312,484,15,C.muted)
      if(slots)this.button('gather-add',995,470,130,26,'加派部队',()=>this.setFacilityStaffing(true),'accent')
      this.drawActiveWorkerList(task,'gather-unit','gatherListScroll',uid=>{
        if(stopGathering(s,id,material,uid)){this.setFacilityStaffing();this.persist();this.notify(`已停止该部队${action}`)}
      },slots?985:1125)
      this.button('gather-stop',565,615,560,42,`结束${action}`,()=>{
        if(stopGathering(s,id,material)){this.setFacilityStaffing();this.persist();this.notify(`${action}已结束`)}
      },'light')
    }else{
      const available=availableGatheringUnits(s,id)
      text(c,adding?`已派 ${deployed} 支 · 可再派 ${slots} 支。本轮已开始时，新部队从下轮计入产量。`:`每种材料最多派 ${PROJECT_UNIT_LIMIT} 支部队。`,312,389,14,C.muted)
      if(!available.length)text(c,'本地暂无空闲部队，可返回地区增派部队或结束现有任务。',312,462,17,C.muted)
      const workers=available.length?this.drawFacilityPicker(available,slots):0
      this.button('gather-start',565,615,560,42,adding?`确认加派 · ${workers} 人`:`派部队${action} · 每分钟 ${workers} 份`,()=>{
        const result=startGathering(s,id,[...this.facilitySelected],material)
        if(!result.ok){this.notify(result.message);return}
        this.setFacilityStaffing();this.persist();this.notify(adding?`已加派 ${workers} 人${action}`:`部队开始${action}，成果将自动入库`)
      },workers?'accent':'light')
    }
    this.button('gather-back',312,615,230,42,adding?'取消加派':'返回地区',()=>adding?this.setFacilityStaffing():this.openRegion(id),'light')
  }
  returnFromFarm(){if(this.farmReturnToMap)this.openWorldMap();else this.open('base')}
  drawWorldMap(){
    const c=this.ctx,v=this.mapView,s=this.save,picking=this.choosingBase||this.relocatingBase||this.relocatingArmory,home=this.choosingBase?null:mapBase(s)
    this.mapCamera||=picking?fitCamera({}):createCamera(home)
    const selection=mapLocation(this.mapSelected,s)
    const selected=this.relocatingArmory?(isArmorySite(this.mapSelected)?selection:null):picking?mapBaseSite(this.mapSelected):[home.villageId,home.roadId].includes(selection.id)?home:selection
    if(!picking)this.mapSelected=selected.id
    const camera=this.mapCamera,sites=ALL_MAP_SITES
    const raids=s.raidAlerts.filter(a=>!a.encounterId).map(alert=>({alert,marches:raidMarches(alert)}))
    if(s.enemyOccupation&&!s.enemyOccupation.encounterId)raids.push({alert:s.enemyOccupation,marches:raidMarches(s.enemyOccupation),occupation:true})
    if(s.enemyReinforcement&&!s.enemyReinforcement.encounterId)raids.push({alert:s.enemyReinforcement,marches:raidMarches(s.enemyReinforcement),reinforcement:true})
    box(c,v.x,0,v.w,810,C.panel)
    box(c,v.x,v.y,v.w,v.h,'#1d362f')
    const overview=camera.zoom<.23,margin=(v.w-MAP_BOUNDS.w*camera.zoom)/2
    c.save();c.beginPath();c.rect(v.x,v.y,v.w,v.h);c.clip()
    const origin=mapToScreen(camera,{x:0,y:0})
    c.save();c.translate(origin.x,origin.y);c.scale(camera.zoom,camera.zoom)
    // 一帧内底色、旗帜和名牌共用据点归属，下一帧重新读取以响应占领和撤防。
    const owners=new Map(),territories=home?[home]:[]
    for(const site of sites){
      if(site.id===home?.roadId)continue
      const owner=regionOwner(s,site.id)
      owners.set(site.id,owner)
      if(owner==='player')territories.push(site)
    }
    const view={...screenToMap(camera,v),w:v.w/camera.zoom,h:v.h/camera.zoom}
    const fields=MAP_FIELDS.filter(field=>field.x+field.w/2>=view.x&&field.x-field.w/2<=view.x+view.w&&field.y+field.h/2>=view.y&&field.y-field.h/2<=view.y+view.h)
    baseRegionMap(c,MAP_BOUNDS,ALL_MAP_LANDMARKS,territories,view,camera.zoom)
    villageFields(c,fields,new Set(Object.keys(s.fieldFarmTasks)),camera.zoom)
    regionRoads(c,ALL_MAP_ROADS,mapLocation,view,camera.zoom)
    c.restore()
    atlasMargins(c,v,margin,picking)
    if(!picking&&raids.length)this.drawRaidRoutes(raids)
    for(const field of fields){
      const p=mapToScreen(camera,field),w=field.w*camera.zoom,h=field.h*camera.zoom
      const x=Math.max(v.x,p.x-w/2),y=Math.max(v.y,p.y-h/2),right=Math.min(v.x+v.w,p.x+w/2),end=Math.min(v.y+v.h,p.y+h/2)
      if(right<=x||end<=y)continue
      const task=farmTaskAt(s,field.id),onField=!!task,arrived=onField&&(!task.phase||task.phase==='working')
      const finished=onField&&task.phase==='returning'&&task.elapsed>=FARM.duration,rest=Math.ceil(fieldCooldown(s,field.id)),working=arrived,labelScale=mapMarkerScale(camera)
      const canDispatch=villageControlled(s,field.villageId)&&(s.baseVillageId===field.villageId||villageUnits(s,field.villageId).length>0)
      if(!overview||canDispatch||onField||rest>0){
        c.save();c.translate(p.x,p.y);c.scale(labelScale,labelScale)
        box(c,-36,canDispatch||onField||rest>0?-20:-14,72,canDispatch||onField||rest>0?40:28,'#182e20f0',4,'#d0c681')
        if(working){
          text(c,'代耕中',0,-6,15,C.gold,600,'center')
          text(c,task.workers+'人耕作',0,12,11,C.gold,500,'center')
        }else if(finished||rest>0){
          text(c,finished?'完成':'休耕中',0,-6,15,C.olive,600,'center')
          text(c,rest>0?'再耕 '+Math.floor(rest/60)+':'+String(rest%60).padStart(2,'0'):'队伍返村',0,12,11,C.muted,500,'center')
        }else if(onField){
          text(c,'田地',0,-6,16,C.ink,600,'center')
          text(c,task.phase==='returning'?'队伍返村':'队伍赶来',0,12,11,C.olive,500,'center')
        }else if(canDispatch){
          text(c,'田地',0,-6,16,C.ink,600,'center')
          text(c,'点击派兵',0,12,11,C.olive,500,'center')
        }else{
          text(c,'田地',0,0,16,'#f2e6ac',600,'center')
        }
        c.restore()
      }
      if(!picking)this.buttons.push({id:'map-field-'+field.id,x,y,w:right-x,h:end-y,fn:()=>this.openMapField(field.id)})
    }
    const base=home?baseDisplayForces(s):null,armorySites=armorySiteIds(s)
    for(const location of sites){
      const isBase=location.id===home?.roadId,site=isBase?home:location
      const position=mapToScreen(camera,site),markerScale=mapMarkerScale(camera)
      if(position.x<v.x-170*markerScale||position.x>v.x+v.w+170*markerScale||position.y<v.y-200*markerScale||position.y>v.y+v.h+125*markerScale)continue
      const owner=isBase?'player':owners.get(site.id),style=MAP_TERRAIN_STYLES[site.type],isCity=site.type==='city',isVillageSite=site.type==='village'
      const siteVillageId=site.villageId??site.id
      const hasFacility=owner!=='enemy'&&armorySites.includes(siteVillageId)
      const flagBottom=overview?-28:isBase?-43:isCity?-30:-24,flagHeight=overview?48:hasFacility?74:44
      const canChoose=this.relocatingArmory?(isBase||isVillageSite||isCity)&&!armoryTransferError(s,siteVillageId,this.armoryTransferFrom):picking&&(this.relocatingBase?!baseRelocationError(s,siteVillageId):owner!=='enemy')
      const rows=[],color=isBase?C.red:style.color
      // 全图只绘制图钉与旗帜，跳过隐藏的驻军统计、层级排序和名牌排版。
      if(!overview){
        const garrison=isBase?base.units:owner==='player'?(site.strategic?regionLocalUnits(s,site.id):villageLocalUnits(s,site.id)):[]
        const cityDefenders=isCity&&hasFacility?new Map(raidDefenders(s,site).map(unit=>[unit.id,unit.troops])):null
        const localTroops=unit=>cityDefenders?.get(unit.id)??availableWorkforce(s,unit.id)
        const add=(value,tint=C.ink)=>rows.push({value,tint})
        if(isBase){
          add('根据地中心',C.gold)
          add('兵力 '+number(base.troops)+'人')
        }else{
          add(isVillageSite?populationRule(siteVillageId).name:REGION_KINDS[site.type],C.muted)
          if(isVillageSite||isCity)add((isCity?'人口 ':'村民 ')+number(villagePopulation(s,siteVillageId))+'人')
          if(canChoose)add('可选',C.gold)
          else if(owner==='enemy'){
            const enemyTroops=regionEnemyTroops(s,site.id),enemyList=regionRecord(s,site.id)?.enemies||[]
            const scale=formationScaleLabel(enemyTroops)
            add('敌军 '+number(enemyTroops)+'人','#abd9ff')
            add(enemyList.length===1?`${scale} · ${enemyList[0].name}`:`${scale} · ${enemyList.length}支部队`,'#8ec2eb')
          }
          else if(owner==='player'){
            const troops=cityDefenders?[...cityDefenders.values()].reduce((total,count)=>total+count,0):garrison.reduce((total,unit)=>total+localTroops(unit),0)
            add('驻军 '+number(troops)+'人',C.olive)
          }else add('无驻军')
        }
        for(const value of mapGarrisonLines(garrison,isBase?base.localTroops:localTroops))add(value,C.olive)
      }
      const labelHalfWidth=rows.some(row=>row.value.length>9)?64:50
      const top=overview&&canChoose?60:isBase?58:isCity?55:hasFacility?54:owner!=='neutral'?52:33
      const plateHeight=31+rows.length*17,bottom=overview?70:30+plateHeight
      const offset=overview?0:mapPlateOffset(site,labelHalfWidth,bottom)
      const visualTop=Math.max(top,owner!=='neutral'?-flagBottom+flagHeight+4:0)
      if(position.y<v.y-bottom*markerScale||position.y>v.y+v.h+visualTop*markerScale)continue
      c.save();c.translate(position.x,position.y);c.scale(markerScale,markerScale)
      const active=picking?canChoose&&selected?.id===siteVillageId:site.id===selected.id
      if(overview){
        overviewPin(c,site,color,owner,active,canChoose,picking)
        if(owner!=='neutral')mapFlag(c,0,flagBottom,MAP_FLAG_COLORS[owner],flagHeight)
      }else{
        siteArt(c,site.type,color,active,canChoose,site.siteType||site.type)
        if(owner!=='neutral')mapFlag(c,0,flagBottom,MAP_FLAG_COLORS[owner],flagHeight)
        plate(c,offset,labelHalfWidth,plateHeight,isBase?'#4b2721':style.fill,color,active)
        text(c,site.name,offset,45,isBase?20:18,color,700,'center')
        rows.forEach(({value,tint},i)=>text(c,value,offset,66+i*17,13,tint,500,'center',labelHalfWidth*2-10))
        if(hasFacility){
          const y=isBase?-63:isCity?-55:-50
          box(c,-27,y,54,19,C.panel,2,C.gold);text(c,'兵工厂',0,y+10,10,C.gold,600,'center')
        }
      }
      c.restore()
      const hitBox=(left,up,right,down)=>{
        const x=Math.max(v.x,position.x+left*markerScale),y=Math.max(v.y,position.y+up*markerScale)
        const w=Math.min(v.x+v.w,position.x+right*markerScale)-x,h=Math.min(v.y+v.h,position.y+down*markerScale)-y
        return w>0&&h>0?{x,y,w,h}:null
      }
      const hitHalf=overview&&canChoose?60:50
      const plateHit=overview?null:hitBox(offset-labelHalfWidth,30,offset+labelHalfWidth,bottom)
      const flagHit=owner==='neutral'?null:hitBox(-17,flagBottom-flagHeight,22,flagBottom)
      const hit=hitBox(-hitHalf,-top,hitHalf,offset?43:70)||flagHit||plateHit
      if(hit&&(!picking||canChoose))this.buttons.push({id:(!isBase&&site.strategic?'map-region-':'map-site-')+site.id,...hit,flagHit,plateHit,fn:()=>{
        if(picking){this.mapSelected=siteVillageId;this.dirty=true;return}
        if(this.garrisonTransfer){this.selectGarrisonTransferTarget(location.id);return}
        if(this.marchReroute){this.selectMarchRerouteTarget(location,isBase);return}
        this.mapSelected=site.id
        if(isBase){this.dirty=true;this.open('base')}
        else if(site.strategic)this.openRegionAction(site.id)
        else this.openVillage(site.id)
      }})
    }
    this.drawMapMarches()
    if(!picking&&raids.length)this.drawRaidMarkers(raids)
    if(!picking&&s.encounters.length)this.drawEncounterMarkers()
    c.restore()
    mapFrame(c,v)
    if(picking){this.raidPanelBounds=null;this.raidListScroll=null}
    if(this.relocatingArmory){this.drawArmoryTransfer(selected);return}
    if(picking){this.drawBaseSelection(selected);return}
    this.drawRaidAlerts()
    crest(c,58,51);line(c,368,26,368,79,C.line)
    text(c,s.name,113,38,23,C.ink,700,'left',238);text(c,'总指挥 · 兵力 '+s.troops.toLocaleString(),113,70,16,C.muted,500)
    this.buttons.push({id:'profile',x:20,y:16,w:330,h:73,fn:()=>this.open('army')})
    const transfer=this.garrisonTransfer,reroute=this.marchReroute
    const rerouteOrder=reroute?(s.marchingOrders||[]).find(item=>item.id===reroute.orderId):null
    title(c,transfer?'转移驻地':reroute?'修改行军目的地':`未编人员 ${number(base.unassigned)} 人`,400,39,transfer||reroute?32:28)
    text(c,transfer?'点击目的地的村庄或据点图标':reroute?'点击地图上的村庄、据点或根据地':'拖动或缩放地图，点击据点或行军部队调度',401,73,16,C.muted,400,'left',282)
    icon(c,'coin',985,52,27,C.gold);text(c,s.coins.toLocaleString(),1011,52,23,C.gold,700)
    const mobilizing=!!s.allVillagesMobilizing&&mobilizationSites(s).length>0
    if(transfer)this.button('transfer-map-edit',784,28,168,50,'重选部队',()=>this.openTransferPicker(transfer.originId,transfer.unitIds),'light')
    else this.button('map-recruitment',784,28,168,50,mobilizing?'正在发动群众':'发动群众',()=>this.open('recruitment'),mobilizing?'accent':'active')
    this.button('map-base',1200,28,198,50,'根据地',()=>{if(transfer)this.selectGarrisonTransferTarget(home.roadId);else if(this.marchReroute)this.selectMarchRerouteTarget(home,true);else this.open('base')},'light')
    // 罗盘固定在视野边缘，始终指向地图北方。
    compass(c,730,56,32);text(c,'北',730,15,13,C.gold,700,'center')
    const isBase=selected.type==='base'
    const selectedEnemy=regionEnemyTroops(s,selected.id)
    circle(c,43,712,4,isBase?C.gold:C.olive)
    text(c,selected.name,60,712,22,C.ink,700)
    text(c,isBase?`根据地中心 · 兵力 ${base.troops.toLocaleString()} 人`:selected.strategic?`${selected.direction} · ${REGION_KINDS[selected.type]}`:selected.direction+' · 村庄',235,712,14,isBase?C.gold:C.olive,600)
    const baseSummary=isBase&&`${base.garrisonCount?`本村驻军 ${base.garrisonCount} 支 · 其他留守 ${base.units.length-base.garrisonCount} 支`:`未派出兵力留守：${base.units.length} 支编制`}`
    const rerouteSummary=rerouteOrder&&`正在为前往 ${marchTarget(rerouteOrder,s).name} 的 ${rerouteOrder.unitIds.length} 支部队重选目的地`
    text(c,transfer?`从 ${mapLocation(transfer.originId).name} 出发 · 已选 ${transfer.unitIds.length} 支 · 抵达敌占据点后交战`:rerouteSummary?rerouteSummary:selectedEnemy>0?`敌军占领（${formationScaleLabel(selectedEnemy)} · ${number(selectedEnemy)} 人）· 点击查看守军编制及进攻入口。`:selected.strategic?'点击查看守军，选择部队占领或进攻。':isBase?baseSummary:'周边田地可派兵帮助乡亲耕种。',40,736,13,C.muted)
    this.button('map-location-action',455,704,180,40,transfer?'取消转移':reroute?'取消改道':selectedEnemy>0||selected.strategic?'查看地区':isBase?'进入根据地':'村庄管理',()=>{
      if(transfer)this.cancelGarrisonTransfer()
      else if(reroute)this.cancelMarchReroute()
      else if(isBase)this.open('base')
      else if(selected.strategic)this.openRegionAction(selected.id)
      else this.openVillage(selected.id)
    },'accent')
    this.drawMapZoom(selected)
    text(c,'战备 · '+hungerStatus(s).label,1392,725,16,hungerStatus(s).disabled?C.red:C.muted,500,'right')
    this.drawMapNavigation()
  }
  drawMapZoom(selected,y=704){
    const c=this.ctx,camera=this.mapCamera
    this.button('map-zoom-out',658,y,44,40,'−',()=>zoomCamera(camera,1/1.25),'light')
    text(c,Math.round(camera.zoom*100)+'%',745,y+20,18,C.ink,600,'center')
    this.button('map-zoom-in',790,y,44,40,'＋',()=>zoomCamera(camera,1.25),'light')
    this.button('map-fit',850,y,80,40,'全图',()=>fitCamera(camera),'light')
    if(selected)this.button('map-focus',946,y,80,40,'定位',()=>focusCamera(camera,selected),'light')
  }
  drawBaseSelection(selected){
    const c=this.ctx,relocating=this.relocatingBase
    crest(c,67,51);title(c,relocating?'迁移根据地中心':'选择根据地中心',126,39,34)
    text(c,relocating?`当前根据地 ${mapBase(this.save).name} · 点击地图上任意无敌军据点选择新址。`:'点选任意无敌军据点，确认后建立你的根据地。',127,78,17,C.muted)
    if(!relocating){title(c,'指临前线',1190,45,38);text(c,'战  区  部  署',1194,79,14,C.gold,600)}
    if(relocating)this.button('map-base-cancel',1190,26,200,46,'取消迁移',()=>{this.openWorldMap();this.mapSelected='base';this.open('base')},'light')
    text(c,selected?selected.name:'请选择一个据点',44,729,25,C.ink,700)
    if(!selected)text(c,'可放大查看据点名称和周边地形',44,767,17,C.muted)
    if(selected){
      const detail=isVillage(selected.id)?`${populationRule(selected.id).name} · 村民 ${number(villagePopulation(this.save,selected.id))} 人`:selected.type==='city'?`城池 · 城内人口 ${number(villagePopulation(this.save,selected.id))} 人`:`${REGION_KINDS[selected.type]} · ${selected.direction}`
      text(c,detail,44,762,16,C.muted)
      const error=relocating?baseRelocationError(this.save,selected.id):''
      if(error)text(c,error,1090,729,16,C.gold)
      else this.button('map-base-confirm',1090,723,300,52,relocating?'确认迁移根据地':'确认根据地 · 开始游戏',()=>relocating?this.confirmBaseRelocation():this.confirmStartingBase(),'accent')
    }
    this.drawMapZoom(selected,728)
  }
  returnToArmorySite(id=this.localVillage){
    this.openWorldMap()
    if(isVillage(id))this.openVillage(id)
    else if(mapRegion(id)?.type==='city')this.openRegion(id)
  }
  openArmoryTransfer(target=null,origin=armorySiteIds(this.save)[0]){
    this.openWorldMap();this.relocatingArmory=true;this.armoryTransferFrom=origin;this.mapSelected=target
  }
  drawArmoryTransfer(selected){
    const c=this.ctx,s=this.save,origin=this.armoryTransferFrom
    text(c,'转移兵工厂',44,40,32,C.ink,800)
    text(c,`当前位于${mapLocation(origin,s).name} · 选择我方村庄或城池`,44,77,16,C.muted)
    this.button('armory-transfer-cancel',1190,26,200,46,'取消转移',()=>{
      this.returnToArmorySite(origin)
    },'light')
    text(c,selected?selected.name:'请选择目的据点',44,724,24,C.ink,700)
    text(c,'迁移后，正在兵工厂工作的部队将随兵工厂一起迁往新址继续生产。',44,762,16,C.muted)
    if(selected){
      const error=armoryTransferError(s,selected.id,origin)
      if(error)text(c,error,1090,729,16,C.gold)
      else this.button('armory-transfer-confirm',1090,706,300,45,'确认转移兵工厂',()=>{
        const result=transferArmory(s,selected.id,origin)
        if(!result.ok){this.notify(result.message);return}
        this.returnToArmorySite(selected.id);focusCamera(this.mapCamera,selected)
        this.persist();this.notify('兵工厂已迁至'+selected.name)
      },'accent')
    }
    this.drawMapZoom(selected)
  }
  drawLobby(){this.drawWorldMap()}
  drawMapNavigation(){
    const c=this.ctx,s=this.save,tabs=[['formation','我的部队'],['warehouse','仓库'],['shop','商城'],['kitchen','灶房'],['tasks','作战任务'],['settings','设置']]
    line(c,48,750,1392,750,C.line)
    tabs.forEach(([id,label],i)=>{
      const x=48+i*225,offset=105-label.length*10
      if(i)line(c,x-8,764,x-8,793,C.line)
      icon(c,id,x+offset-17,778,25,C.gold);text(c,label,x+offset+8,778,20,C.ink,600)
      if(id==='tasks'&&MISSIONS.some(m=>missionProgress(s,m)>=m.goal&&!s.claimed.includes(m.id)))circle(c,x+194,766,4,C.red)
      this.buttons.push({id,x,y:756,w:210,h:45,fn:()=>this.open(id)})
    })
  }
  inputRecruitQuantity(){
    const coins=this.recruitFoodId==='coins'
    wx.showModal({title:coins?'设置赠送金币数量':'设置投放食品数量',editable:true,content:String(this.recruitQuantity),placeholderText:coins?'输入1—10000枚':'输入 1—10000 份',maxLength:5,inputLabel:coins?'金币数量':'食品份数',numberLabel:coins?'金币数量':'食品份数',confirmText:'确认数量',numberInput:true,minValue:RECRUITMENT.min,maxValue:RECRUITMENT.max,success:r=>{
      if(!r.confirm)return
      const count=Number(r.content?.trim())
      if(!Number.isInteger(count)||count<RECRUITMENT.min||count>RECRUITMENT.max){this.notify(coins?'每次可赠送1—10000枚金币':'每次可投放 1—10000 份食品');return}
      this.recruitQuantity=count;this.dirty=true
    }})
  }
  recruit(){
    const result=donateAllVillages(this.save,this.recruitFoodId,this.recruitQuantity)
    if(!result.ok){this.notify(result.message);return}
    this.persist();this.notify('已统一送出'+result.food.name+' '+result.count+result.food.unit+' · 所有村庄共同动员')
  }
  openFoodShop(){this.open('shop');this.inventoryTab='logistics'}
  drawRecruitment(){
    const c=this.ctx,s=this.save,f=formation(s),count=this.recruitQuantity,sites=mobilizationSites(s),totalPop=sites.reduce((n,site)=>n+villagePopulation(s,site.id),0)
    const choices=[...FOODS,{id:'coins',name:'金币',unit:'枚'}],food=choices.find(food=>food.id===this.recruitFoodId)||FOODS[0],quote=validateDonation(s,food.id,count),taste=donationTaste(s)
    const stats=[['总兵力',s.troops,C.ink],['未编人员',f.unassignedTroops,C.olive],['可发动群众',totalPop,C.gold],['累计报名',s.recruitedTroops,C.gold]]
    stats.forEach(([label,value,color],i)=>{const x=312+i*208;box(c,x,257,189,68,C.raised,2,C.line);text(c,label,x+15,275,14,C.muted);text(c,value.toLocaleString(),x+15,306,27,color,700)})
    box(c,312,339,260,240,C.raised,2,C.line)
    text(c,'驻军村庄与城池',325,357,16,C.olive,700)
    text(c,'据点　　群众　　动员　　累计',325,378,11,C.muted)
    if(!sites.length){text(c,'暂无驻军村庄或城池',442,445,14,C.muted,600,'center');text(c,'请先在地图上派驻部队',442,469,12,C.muted,400,'center')}
    const recruitScrollable=this.drawScrollableRoster({source:'recruitment',key:'recruitScroll',view:{x:316,y:388,w:252,h:154},rows:sites,rowHeight:26,cardHeight:24},(v,y,right)=>{
      const m=mobilizationRecord(s,v.id),status=mobilizationStatus(s,v.id)
      const label=status==='动员已暂停'?'暂停':status==='村民不足'?'待增长':status==='兵力已达上限'?'满额':recruitmentInterval(s,v.id)===10?'10秒':'20秒'
      const recruited=m.recruitedTroops>=10000?(m.recruitedTroops/10000).toFixed(1)+'万':String(m.recruitedTroops)
      text(c,v.name,325,y+12,14,C.ink,600,'left',70);text(c,villagePopulation(s,v.id),399,y+12,12,C.muted)
      text(c,label,447,y+12,11,s.allVillagesMobilizing?C.olive:C.muted);text(c,recruited,right-4,y+12,11,C.gold,500,'right')
    })
    if(recruitScrollable)text(c,'上下滑动',560,357,11,C.muted,500,'right')
    this.button('recruit-toggle',332,548,220,27,s.allVillagesMobilizing?'暂停发动群众':'发动群众',()=>{if(!s.allVillagesMobilizing&&!sites.length){this.notify('请先派部队驻防至少一处村庄或城池');return}setAllVillagesMobilizing(s,!s.allVillagesMobilizing);this.persist()},'accent')
    text(c,'统一储备：食物 '+s.mobilizationFood+' · 金币 '+s.mobilizationCoins,600,348,15,C.ink,700)
    text(c,taste.name?`${taste.name} · 连续 ${taste.streak}/2 次`:'换着送食品',1120,348,12,taste.blocked?C.red:C.muted,500,'right')
    choices.forEach((item,i)=>{
      const x=600+(i%4)*134,y=368+Math.floor(i/4)*43,chosen=item.id===food.id
      box(c,x,y,123,36,chosen?'#3c4e30':C.raised,2,chosen?C.olive:C.line)
      supplyArt(c,item.id,x+19,y+18,27)
      text(c,item.name,x+38,y+18,15,chosen?C.ink:C.muted,600)
      text(c,String(s[item.id]),x+117,y+18,12,C.gold,500,'right',46)
      this.buttons.push({id:'recruit-food-'+item.id,x,y,w:123,h:36,fn:()=>{this.recruitFoodId=item.id}})
    })
    text(c,food.name+' · 持有 '+s[food.id]+' '+food.unit+' · 本次赠送',600,461,15,C.muted)
    this.button('recruit-minus',600,479,52,36,'−',()=>{this.recruitQuantity=Math.max(RECRUITMENT.min,count-1)},'light')
    this.button('recruit-quantity',664,479,397,36,count+' '+food.unit+' · 点击输入',()=>this.inputRecruitQuantity(),'dark')
    this.button('recruit-plus',1073,479,52,36,'＋',()=>{this.recruitQuantity=Math.min(RECRUITMENT.max,count+1)},'light')
    ;[10,20,50].forEach((quantity,i)=>this.button('recruit-preset-'+quantity,600+i*179,531,167,36,quantity+' '+food.unit,()=>{this.recruitQuantity=quantity},count===quantity?'accent':'light'))
    text(c,'统一赠送只扣一次 · 招募后扣除当地群众人数 · 有支持10秒，无支持20秒一批',312,596,14,C.muted)
    this.button('recruit-shop',312,622,230,35,'商城采购食品',()=>this.openFoodShop(),'light')
    this.button('recruit-confirm',600,622,320,35,quote.ok?'统一送出'+food.name+' '+count+food.unit:s[food.id]<count?(food.id==='coins'?'金币不足':'食品不足 · 先采购'):'乡亲吃腻了 · 换一样',()=>this.recruit(),quote.ok?'accent':'light')
    this.button('recruit-formation',936,622,189,35,this.localVillage?'返回村庄':'返回地图',()=>this.returnToVillage(),'light')
  }
  inputKitchenBatch(){
    wx.showModal({title:'设置做饭批数',editable:true,content:String(this.kitchenBatch),placeholderText:`输入 1—${RECRUITMENT.maxBatches} 批`,maxLength:5,inputLabel:'做饭批数',numberLabel:'做饭批数',confirmText:'确认批数',numberInput:true,minValue:1,maxValue:RECRUITMENT.maxBatches,success:r=>{
      if(!r.confirm)return
      const count=Number(r.content?.trim())
      if(!Number.isInteger(count)||count<1||count>RECRUITMENT.maxBatches){this.notify(`每次可做饭 1—${RECRUITMENT.maxBatches} 批`);return}
      this.kitchenBatch=count;this.dirty=true
    }})
  }
  cook(id){
    const previous=hungerStatus(this.save)
    const result=cookDish(this.save,id,this.kitchenBatch)
    if(!result.ok){this.notify(result.message);return}
    const hunger=hungerStatus(this.save)
    this.syncBattleReadiness()
    this.persist();this.notify(`${result.dish.name}出锅 +${result.dish.output*result.batches} 份 · `+(result.feeding.consumed?`部队立即进食 ${result.feeding.consumed} 份`+(previous.disabled&&!hunger.disabled?'，恢复正常战斗效果':''):'部队口粮已补充'))
  }
  drawKitchen(){
    const c=this.ctx,s=this.save,batch=this.kitchenBatch||10,need=mealCost(s),cooked=rationStock(s)
    text(c,'自动做饼、炒米、玉米。肉、蛋、鱼可手动加工。',312,263,14,C.muted)
    this.button('kitchen-auto',860,252,265,28,s.autoCooking?'自动做饭：开启':'自动做饭：关闭',()=>{s.autoCooking=!s.autoCooking;this.persist()},s.autoCooking?'accent':'light')
    text(c,`熟食储备 ${cooked} 份 · 每次需 ${need} 份（5分钟/次）· ${Math.ceil(RATIONS.interval-s.mealElapsed)} 秒后开饭`,312,286,15,hungerStatus(s).debt>0?C.red:C.olive,600)
    DISHES.forEach((dish,i)=>{
      const x=312+(i%2)*420,y=306+Math.floor(i/2)*88,quote=validateCooking(s,dish.id,batch)
      box(c,x,y,393,80,C.raised,5,quote.ok?C.line:'#89523e')
      supplyPlate(c,dish.id,x+7,y+7,86,66)
      text(c,dish.name,x+104,y+19,20,C.ink,700)
      text(c,`库存 ${s[dish.id]} 份 · 每批出 ${dish.output} 份`,x+104,y+42,14,C.olive,600,'left',162)
      text(c,dish.recipe+(dish.autoCook?'':' · 仅手动'),x+104,y+64,13,C.muted,400,'left',272)
      this.button('cook-'+dish.id,x+272,y+14,110,35,`做 ${batch} 批`,()=>this.cook(dish.id),quote.ok?'accent':'light')
    })
    text(c,'批量做饭：',312,588,14,C.muted)
    ;[1,5,10,20].forEach((n,i)=>this.button('kitchen-preset-'+n,410+i*92,572,82,32,n+' 批',()=>{this.kitchenBatch=n},batch===n?'accent':'light'))
    this.button('kitchen-batch',800,572,205,32,batch+' 批 · 点击输入',()=>this.inputKitchenBatch(),'dark')
    this.button('kitchen-feed',1025,572,100,32,'手动开饭',()=>{
      const result=serveMealNow(s);if(!result.ok){this.notify(result.message);return}
      this.syncBattleReadiness();this.persist();this.notify('已供餐 '+result.consumed+' 份'+(result.shortage?' · 本餐还缺 '+result.shortage+' 份':' · 本餐已吃饱'))
    },'accent')
    this.button('kitchen-shop',312,612,220,36,'商城采购食材',()=>this.openFoodShop(),'light')
    this.button('kitchen-warehouse',548,612,220,36,'查看熟食仓库',()=>{this.open('warehouse');this.inventoryTab='dishes'},'light')
    this.button('kitchen-recruit',784,612,220,36,'发动所有村庄',()=>this.open('recruitment'),'light')
    text(c,'状态：'+hungerStatus(s).label+' · '+(s.lastMealServed>0&&!s.lastMealShortage?'本餐已吃饱':'缺餐 '+hungerStatus(s).debt.toFixed(1)+'/3')+' · 严重饥饿有饭即吃，极饿仍可作战但效果下降',312,665,12,hungerStatus(s).disabled?C.red:C.muted)
  }
  battleMarkerScale(){
    const zoom=this.getBattleCamera().zoom
    return zoom<1?Math.min(1.65,1/Math.pow(zoom,.58)):1
  }
  battleTacticalCovers(){
    const b=this.battle
    if(!b)return null
    if(!b.siege?.buildings)return b.covers
    if(!b._tacticalCovers)b._tacticalCovers=[...(b.covers||[]),...b.siege.buildings]
    return b._tacticalCovers
  }
  drawTacticalUnit(unit,hostile=false,selected=false){
    tacticalMarker(this.ctx,unit,hostile,selected,coverAt(this.battleTacticalCovers(),unit.x,unit.y),this.battleMarkerScale())
  }
  drawFocusReticle(c,target,ms,primary=true){
    const {x,y}=target,r=(target.isGate?34:27)*ms,col=primary?'#ffd978':'#ff8f6b'
    c.save();c.translate(x,y)
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.strokeStyle=col;c.lineWidth=2.2*ms;c.setLineDash([7*ms,5*ms]);c.stroke();c.setLineDash([])
    const tick=8*ms
    line(c,-r-tick,0,-r+4*ms,0,col,2.2*ms);line(c,r-4*ms,0,r+tick,0,col,2.2*ms)
    line(c,0,-r-tick,0,-r+4*ms,col,2.2*ms);line(c,0,r-4*ms,0,r+tick,col,2.2*ms)
    if(primary){
      box(c,-22*ms,-r-21*ms,44*ms,16*ms,'#3d2415ee',4*ms,col)
      text(c,'集火',0,-r-13*ms,11*ms,'#ffe8a6',700,'center')
    }
    c.restore()
  }
  drawCampaignUnits(){
    const c=this.ctx,b=this.battle,ms=this.battleMarkerScale()
    const focusedAll=new Set()
    const selectedFocus=b.focusStatus?.(b.selectedUnit)
    for(const unit of b.units){
      const alive=unit.hp>0,selected=b.selectedUnitId===unit.id&&alive
      if(alive){
        const ft=b.validFocusTarget?.(unit)
        if(ft)focusedAll.add(ft)
      }
      const route=unit.descendGoal?[{x:unit.descendGoal.gate.x,y:unit.descendGoal.gate.y},{x:unit.descendGoal.gate.innerX,y:unit.descendGoal.gate.innerY},unit.descendGoal.dest]
        :unit.climbGoal?[...(unit.path?.length?unit.path:[{x:unit.climbGoal.gate.innerX,y:unit.climbGoal.gate.innerY}]),{x:unit.climbGoal.gate.x,y:unit.climbGoal.gate.y},{x:unit.climbGoal.wall.x,y:unit.climbGoal.wall.y}]
        :unit.path?.length?unit.path:[unit.target]
      const end=route[route.length-1]
      if(selected&&end&&Math.hypot(end.x-unit.x,end.y-unit.y)>5){
        c.save();c.globalAlpha=.75;c.setLineDash([6*ms,7*ms])
        let px=unit.x,py=unit.y
        for(const wp of route){
          line(c,px,py,wp.x,wp.y,UNIT_COLORS.selected,1.8*ms)
          px=wp.x;py=wp.y
        }
        c.restore()
        for(let i=0;i<route.length-1;i++)circle(c,route[i].x,route[i].y,3.5*ms,UNIT_COLORS.selected)
        const tx=end.x,ty=end.y,r=9*ms
        line(c,tx,ty-r,tx+r,ty,UNIT_COLORS.selected,1.6*ms);line(c,tx+r,ty,tx,ty+r,UNIT_COLORS.selected,1.6*ms)
        line(c,tx,ty+r,tx-r,ty,UNIT_COLORS.selected,1.6*ms);line(c,tx-r,ty,tx,ty-r,UNIT_COLORS.selected,1.6*ms)
        circle(c,tx,ty,2.4*ms,UNIT_COLORS.selected)
      }
      if(selected&&selectedFocus){
        c.save();c.globalAlpha=selectedFocus.inRange&&!selectedFocus.blocked?.72:.38
        c.setLineDash([9*ms,6*ms])
        line(c,unit.x,unit.y,selectedFocus.target.x,selectedFocus.target.y,'#ffd978',2*ms)
        c.restore()
      }
      this.drawTacticalUnit(unit,false,selected)
      if(alive&&b.mortarDeployed(unit)){
        box(c,unit.x+23*ms,unit.y-10*ms,36*ms,20*ms,'#3f301d',4,C.gold)
        text(c,'架炮',unit.x+41*ms,unit.y,13*ms,C.gold,700,'center')
      }
    }
    for(const target of focusedAll){
      this.drawFocusReticle(c,target,ms,selectedFocus?.target===target)
    }
  }
  drawCampaignRoster(){
    const c=this.ctx,b=this.battle,parents=new Map(this.save.formations.map(unit=>[unit.id,unit.splitParent]))
    const rows=lineageRows(b.units.map(actor=>({id:actor.id,splitParent:actor.parentActorId??parents.get(actor.id),actor})))
    const selectedUnit=b.selectedUnit
    battleAmmo.forEach(({id,name,unit},i)=>{
      const x=42+i*269,count=b.ammoStock?.[id]??this.save[id]??0,blocked=b.fireBlocked(selectedUnit,id)
      const active=!blocked&&selectedUnit.fire[id]
      const status=blocked||(active?(id==='mortarAmmo'?'架设中':'已开'):'关闭')
      const color=blocked?'#81958b':active?C.gold:C.muted
      box(c,x,671,260,36,active?'#3c3522':blocked?'#132320':C.raised,5,active?C.gold:C.line)
      c.save()
      if(blocked)c.globalAlpha=.45
      supplyArt(c,id,x+20,689,29)
      c.restore()
      text(c,`${name}：${number(count)} ${unit}`,x+40,689,16,blocked?color:C.ink,600,'left',154)
      box(c,x+200,677,54,24,active?C.gold:C.paper,4)
      text(c,status,x+227,690,13,active?C.paper:color,700,'center')
      if(!blocked)this.buttons.push({id:'battle-fire-'+id,x,y:671,w:260,h:36,fn:()=>{
        if(b.toggleFire(id)&&id==='mortarAmmo')this.notify(selectedUnit.fire.mortarAmmo?'迫击炮已架设 · 收炮后可移动':'迫击炮已收起 · 可以移动')
      }})
    })
    this.button('battle-split',918,674,230,28,'分遣下级部队',()=>this.openBattleSplit(),'light')
    this.button('battle-recall',1160,674,236,28,'召回选中分遣部队',()=>{if(b.mortarDeployed(b.selectedUnit))this.notify('请先收炮再召回');else if(!b.recallUnit())this.notify('请先选中一支分遣部队');else this.notify('分遣部队正在返回，接触原部队后自动归队')},'light')
    // 战术姿态控制区（稳步推进 / 火力压制 / 急行穿插）
    const activeStance=selectedUnit?battleStance(selectedUnit.stance):null
    const stanceW=[152,152,158]
    BATTLE_STANCES.forEach((st,i)=>{
      const sx=918+i*160,active=activeStance?.id===st.id
      this.button('battle-stance-'+st.id,sx,710,stanceW[i],34,st.name,()=>{
        const res=b.setUnitStance(st.id)
        if(!res.ok)this.notify(res.message)
      },active?'accent':'dark')
    })
    // 指定集火控制 / 姿态说明栏
    const focusInfo=selectedUnit?b.focusStatus?.(selectedUnit):null
    if(focusInfo){
      box(c,918,751,232,36,'#2d2316',5,C.gold)
      const fState=focusInfo.blocked?'受遮挡':focusInfo.inRange?'精准+12%':'拉近中'
      text(c,`集火：${focusInfo.name}`,928,763,13,'#ffe7a0',700,'left',212)
      text(c,fState,928,779,11,focusInfo.inRange&&!focusInfo.blocked?C.olive:C.gold,600)
      this.button('battle-focus-all',1158,751,116,36,'全军集火',()=>{
        const res=b.focusAllOn(focusInfo.target)
        if(res.ok)this.notify(`全军 ${res.count} 支部队已集火 ${focusInfo.name}`)
      },'accent')
      this.button('battle-focus-clear',1282,751,114,36,'取消集火',()=>{
        b.clearFocusTarget()
      },'light')
    }else{
      box(c,918,751,478,36,'#152521',5,hungerStatus(this.save).disabled?C.red:C.line)
      const tip=hungerStatus(this.save).disabled
        ?'极度饥饿：火力50% · 射速降低 · 移速70%'
        :activeStance?`${activeStance.name}：${activeStance.desc} · 点敌军集火`:'选中部队可切战术姿态 · 点击敌军或城门可指定集火'
      text(c,tip,930,769,13,hungerStatus(this.save).disabled?C.red:C.muted,600,'left',454)
    }
    const scrollable=this.drawHorizontalScrollRoster({source:'battle',scene:'battle',key:'battleRosterScroll',view:{x:42,y:713,w:856,h:86},rows,colWidth:187,cardWidth:175,cardHeight:72},({unit:{actor:unit},depth},x)=>{
      const y=715,selected=b.selectedUnitId===unit.id,color=unit.hp<=0?C.muted:selected?UNIT_COLORS.selected:UNIT_COLORS.friendly
      box(c,x,y,175,72,unit.hp<=0?C.raised:selected?'#16462d':'#412325',2,color)
      text(c,depth?'↳ '+unit.name:unit.name,x+14,y+18,depth?17:21,color,700,'left',112)
      if(unit.hp>0&&unit.stance&&unit.stance!=='standard'){
        const st=battleStance(unit.stance)
        box(c,x+127,y+7,40,18,unit.stance==='suppress'?'#54371d':'#234733',4,unit.stance==='suppress'?C.gold:C.olive)
        text(c,st.short,x+147,y+16,11,unit.stance==='suppress'?'#ffe49e':'#b6f2b2',700,'center')
      }
      text(c,unit.hp>0?`${Math.ceil(unit.hp)} / ${unit.maxHp} 人`:`阵亡 · 损失 ${unit.maxHp} 人`,x+14,y+41,15,unit.hp>0?C.muted:C.red)
      if(unit.hp>0){
        const modes=[],guns=unit.groups.filter(g=>g.weapon?.ammo==='bullets')
        if(unit.fire.bullets&&guns.some(g=>b.canFire(g)))modes.push(guns.length===1?guns[0].weapon.name:'枪械')
        if(unit.fire.grenades&&(b.ammoStock?.grenades??this.save.grenades))modes.push('手榴弹')
        if(b.mortarDeployed(unit))modes.push('架炮')
        if(b.meleeTroops(unit))modes.push('近战')
        if(b.validFocusTarget?.(unit))modes.push('集火')
        text(c,modes.join(' · ')||'停火',x+14,y+60,13,C.gold,600,'left',148)
      }
      this.buttons.push({id:'battle-unit-'+unit.id,x,y,w:175,h:72,fn:()=>{if(!b.selectUnit(unit.id))this.notify('该部队已阵亡，请选择其他部队')}})
    })
    if(scrollable)text(c,'左右滑动',898,690,12,C.muted,500,'right')
  }
  openBattleSplit(){
    const unit=this.battle.selectedUnit,choices=this.battle.splitOptions()
    if(!unit||!choices.length){this.notify('请选中可分遣下级的部队，并为主力保留至少1人');return}
    this.splitDraft={actorId:unit.id,type:choices[0].id,troops:choices[0].min};this.modal='battle-split';this.dirty=true
  }
  drawBattleSplit(){
    const b=this.battle,d=this.splitDraft,unit=b.units.find(unit=>unit.id===d.actorId),choices=b.splitOptions(unit),kind=FORMATION_TYPES.find(kind=>kind.id===d.type)
    const max=Math.min(kind.max,Math.ceil(unit.hp)-1),c=this.ctx
    text(c,unit.name+' · 现有 '+Math.ceil(unit.hp)+' 人',312,274,23,C.ink,700)
    text(c,'选择下级编制和人数，武器随分遣部队调拨。',312,307,15,C.muted)
    choices.forEach((kind,i)=>this.button('split-type-'+kind.id,312+(i%4)*208,332+Math.floor(i/4)*43,189,34,kind.name,()=>{d.type=kind.id;d.troops=kind.min},d.type===kind.id?'accent':'light'))
    text(c,kind.name+'：'+kind.min+'—'+max+' 人 · 分遣后主力 '+(Math.ceil(unit.hp)-d.troops)+' 人',312,447,18,C.olive,600)
    this.button('split-minus',312,468,60,42,'−',()=>{d.troops=Math.max(kind.min,d.troops-1)},'light')
    this.button('split-count',384,468,669,42,d.troops+' 人 · 点击输入',()=>{
      wx.showModal({title:'设置分遣人数',editable:true,content:String(d.troops),inputLabel:'分遣人数',numberLabel:'分遣人数',numberInput:true,minValue:kind.min,maxValue:max,confirmText:'确认人数',success:r=>{
        if(!r.confirm)return
        const n=Number(r.content?.trim());if(!Number.isInteger(n)||n<kind.min||n>max){this.notify('人数须为 '+kind.min+'—'+max+' 的整数');return}d.troops=n;this.dirty=true
      }})
    },'dark')
    this.button('split-plus',1065,468,60,42,'＋',()=>{d.troops=Math.min(max,d.troops+1)},'light')
    text(c,'主力仍为'+unit.name+'，分遣只影响本场战斗。',312,551,17,C.muted)
    text(c,'选中分遣部队点击原部队，或使用召回；接触后自动归队。',312,581,15,C.muted)
    this.button('split-cancel',312,615,230,42,'取消',()=>{this.modal=null},'light')
    this.button('split-confirm',565,615,560,42,'确认分遣 · '+d.troops+' 人',()=>{
      b.selectUnit(d.actorId);const result=b.splitSelected(d.type,d.troops)
      if(!result.ok){this.notify(result.message);return}
      if(applyBattleLosses(this.save,b))this.persist()
      this.modal=null;this.notify(result.unit.name+'已分遣，点选后可独立移动作战')
    },'accent')
  }
  drawBattle(){
    const c=this.ctx,b=this.battle,{x:left,w:width}=this.mapView,right=left+width
    const arena=this.battleArena(),fit=this.battleFitZoom(arena)
    const cam=this.constrainBattleCamera(),cy=BATTLE_VIEW.y+BATTLE_VIEW.h/2
    box(c,left,BATTLE_VIEW.y,width,BATTLE_VIEW.h,'#15221e')
    c.save()
    c.beginPath();c.rect(left,BATTLE_VIEW.y,width,BATTLE_VIEW.h);c.clip()
    c.translate(720,cy);c.scale(cam.zoom,cam.zoom);c.translate(-cam.x,-cam.y)
    const bgLeft=arena.expanded?arena.x:cam.zoom<.999?0:left
    const bgWidth=arena.expanded?arena.w:cam.zoom<.999?1440:width
    battleGround(c,bgLeft,bgWidth,b.terrain,b.siege,arena,b.covers,b.time)
    battleAtmosphere(c,b,cam,{w:width,h:BATTLE_VIEW.h},this.save.settings.effects!==false)
    const ms=this.battleMarkerScale(),visionMode=this.visionMode??0
    this.watchGuard=drawGuardFields(c,b,visionMode,ms,this.watchGuard)
    const field=b.covers?.[0]?.field,hasTacticalCovers=field||!!b.siege
    const tacticalCovers=this.battleTacticalCovers()
    const actor=hasTacticalCovers&&b.selectedUnit
    const atCover=actor&&coverAt(tacticalCovers,actor.x,actor.y)
    const destination=actor?.target&&coverAt(tacticalCovers,actor.target.x,actor.target.y)
    const shelter=destination||atCover
    if(shelter){
      const {x,y,w,h,pad}=shelter
      c.save();c.setLineDash([14,9]);c.strokeStyle=C.blue;c.lineWidth=2.5
      c.strokeRect(x-w/2-pad,y-h/2-pad,w+pad*2,h+pad*2);c.restore()
    }
    if(!b.covers)for(let i=0;i<14;i++){const x=(i*337+90)%1440,y=140+(i*191)%480;box(c,x,y,38,16,'#536047',2);line(c,x+8,y+5,x+28,y+5,'#748266',2)}
    else if(b.siege)siegeCovers(c,b.covers)
    else if(field)fieldLabels(c,b.covers)
    else for(const cover of b.covers)coverArt(c,cover)
    if(!b.units){c.save();c.setLineDash([5,6]);c.strokeStyle='#5a7d4d';c.beginPath();c.arc(b.target.x,b.target.y,28,0,Math.PI*2);c.stroke();c.setLineDash([]);c.restore()}
    if(b.artillery>4.65&&this.save.settings.effects)box(c,arena.x,arena.y,arena.w,arena.h,'rgba(255,228,169,.5)')
    for(const e of b.enemies){
      if(b.units){
        if((e.suppression||0)>=.35){
          c.save();c.beginPath();c.arc(e.x,e.y,(21+Math.sin(b.time*12)*2.5)*ms,0,Math.PI*2)
          c.strokeStyle='rgba(255,172,78,.56)';c.lineWidth=2.2*ms;c.stroke();c.restore()
        }
        this.drawTacticalUnit(e,true)
        if(b.garrison&&!b.autoRaidExchange)guardHeading(c,e,ms,e===this.watchGuard)
      }
      else{
        if(e.heavy)tank(c,e.x,e.y,.8,'#ac7962',Math.PI)
        else{circle(c,e.x,e.y+7,13,'#a2a48c');circle(c,e.x,e.y,11,'#986453');circle(c,e.x,e.y-4,9,'#ba8c6d');line(c,e.x-19,e.y,e.x-2,e.y,'#4f4a39',4)}
        box(c,e.x-16,e.y-24,32,3,'#8a8f78');box(c,e.x-16,e.y-24,32*Math.max(0,e.hp/e.maxHp),3,C.red)
      }
    }
    if(b.units)this.drawCampaignUnits()
    else{
      const number=Math.max(1,Math.ceil(b.hp/b.maxHp*9))
      for(let i=0;i<number;i++){const x=b.x+(i%3-1)*24,y=b.y+(Math.floor(i/3)-1)*25;circle(c,x,y+5,11,'#a2ac90');circle(c,x,y,10,'#547348');circle(c,x,y-4,8,'#7f995a');line(c,x+3,y,x+21,y-1,'#354a38',4)}
      if(b.weapon.id==='mortar'||b.groups?.some(g=>g.weapon.id==='mortar'))weaponArt(c,'mortar',b.x+38,b.y+22,.48)
    }
    for(const s of b.shots){
      if(s.kind==='mortar'){
        const height=Math.min(180,38+Math.hypot(s.tx-s.x,s.ty-s.y)*.3)
        c.save();c.beginPath();c.moveTo(s.x,s.y)
        c.quadraticCurveTo((s.x+s.tx)/2,(s.y+s.ty)/2-height*2,s.tx,s.ty)
        c.setLineDash([10,6]);c.lineWidth=3*ms
        c.strokeStyle=s.hostile?UNIT_COLORS.enemy:'#ffdc94';c.stroke();c.restore()
      }else{
        const col=s.hostile?UNIT_COLORS.enemy:s.suppress?'#ffcb69':s.kind==='melee'?C.gold:weaponById(s.kind).color
        const w=(s.kind==='sniper'||s.suppress?3.2:2)*(cam.zoom<.7?1.4:1)
        line(c,s.x,s.y,s.tx,s.ty,col,w)
      }
    }
    for(const f of b.bursts){
      if(f.kind==='ambush'){
        const alpha=Math.min(1,f.life/.55),rise=(1.1-f.life)*36*ms
        c.save();c.globalAlpha=alpha
        box(c,f.x-42*ms,f.y-rise-12*ms,84*ms,22*ms,'#3d2410ee',5*ms,'#ffd978')
        text(c,'偷袭 +35%',f.x,f.y-rise-1*ms,12*ms,'#ffe9a8',700,'center')
        c.restore()
        continue
      }
      if(!this.save.settings.effects)continue
      if(f.kind==='grenade'){drawGrenadeBurst(c,f);continue}
      c.save();c.globalAlpha=f.life/.4;circle(c,f.x,f.y,(1-f.life/.4)*(f.radius||25)+6,'#e7c989');c.restore()
    }
    if(b.siege)siegeLabels(c,b.siege)
    if(arena.expanded||cam.zoom<.999){c.strokeStyle='rgba(215,206,148,.48)';c.lineWidth=2/cam.zoom;c.strokeRect(arena.x,arena.y,arena.w,arena.h)}
    c.restore()
    box(c,left,0,width,116,C.paper);line(c,left,115,right,115,C.gold);const encObj=b.encounterId?this.save.encounters.find(item=>item.id===b.encounterId):null;const playerCityDef=b.siege?.defender==='player';title(c,b.regionName?b.regionName+(b.encounterId?' · '+(encObj?.mapLabel||'遭遇战'):playerCityDef?' · 守城战':b.raidId?' · 驻地防守':b.siege?' · 攻城战':' · 争夺战'):MODES.find(m=>m.id===b.mode)?.name||'战斗演练',42,37,29);text(c,b.encounterId?(encObj?.roadPlace||'道路交战')+' · '+(encounterLabels[b.encounterDirection]||'遭遇战')+' · 胜利后继续行军':playerCityDef?(b.siege.breached?'城门已破 · 城内巷战击退敌军':'守城阶段 · 依托城墙迎敌（点击四面城墙可登墙，射程+120）'):b.raidId?'驻军应敌':b.siege?(b.siege.breached?'城内巷战 · 肃清城墙与城内守军':'攻城阶段 · 压制城墙守军并攻破城门入城'):`第 ${b.level} 战区  /  波次 ${b.wave}${Number.isFinite(b.goal)?' / '+b.goal:''}`,42,80,16,b.siege&&!b.siege.breached?C.gold:'#bdc7b5')
    text(c,`部队兵力  ${Math.ceil(b.hp)} / ${b.maxHp}`,460,38,20,'#f3f2dd',600);box(c,460,70,360,9,'#51604d',4);box(c,460,70,360*b.hp/b.maxHp,9,UNIT_COLORS.friendly,4)
    text(c,`歼敌 ${b.kills}${b.units?' 人':''}`,886,45,18,'#f1eedc',600)
    text(c,`${b.units?'我军 '+b.units.filter(unit=>unit.hp>0).length+'/'+b.units.length+' 支 · ':''}${Math.floor(b.time)}s`,886,78,13,'#b4c1aa')
    if(b.weather)weatherBadge(c,b.weather)
    this.button('pause',1250,30,146,55,'暂停',()=>this.open('pause'),'light')
    box(c,left,667,width,143,C.paper);line(c,left,667,right,667,C.gold)
    if(b.units){
      const selected=b.selectedUnit,canPan=this.battleCanPan(cam)
      const hint=b.mortarDeployed(selected)?'迫击炮已架设 · 点击下方迫击炮弹收炮后移动':playerCityDef?(selected?.onWall?'城墙上（射程+120 · 掩体减伤50%）· 点城内任意处或点「下墙进城」下墙':'点四面城墙登墙守城 · 点城门名牌或右下门控开门出城 · 滚轮缩放'):b.siege&&!b.siege.breached?'敌军在城墙上居高射击 · 攻破任一城门即可入城 · 滚轮/双指缩放':canPan?'拖动战场平移 · 轻点地面移动 · 滚轮/双指缩放':'点击地面移动 · 滚轮/双指放大局部战场'
      let instructions=hint
      if(actor&&!b.mortarDeployed(actor)){
        let protection=playerCityDef?(actor.onWall?'城墙上 · 射程+120 · 减伤50%':'点城墙登墙守城 · 点盾牌贴靠城内掩体'):b.siege&&!b.siege.breached?'点盾牌贴靠掩体 · 攻破任一城门即可入城':'点盾牌贴靠掩体'
        if(shelter&&!actor.onWall){
          const moving=shelter!==atCover
          protection=(moving?'前往':'')+shelter.name+' · 基础减伤 '+Math.round(shelter.reduction*100)+'%'
          if(!moving&&actor.flanked)protection='遭夹击，掩体失效'
        }
        instructions=protection+(canPan?' · 拖动平移 / 双指缩放':' · 点击移动 / 滚轮或双指缩放')
      }
      if(field||b.siege){
        box(c,30,123,selected?565:320,32,'#10201ed9',5)
        const panelWidth=b.siege?370:262
        box(c,1402-panelWidth,123,panelWidth,32,'#10201ed9',5)
      }
      text(c,selected?`已选 ${selected.name} · ${instructions}`:'先选中部队，再点击下方弹药切换火力',42,139,16,selected?UNIT_COLORS.selected:C.muted,600)
      const wallCount=b.siege?(playerCityDef?b.units.filter(u=>u.onWall&&u.hp>0).length:b.enemies.filter(e=>e.onWall&&e.hp>0).length):0
      text(c,`敌军 ${b.enemies.length} 支 / ${b.enemies.reduce((sum,unit)=>sum+Math.ceil(unit.hp),0)} 人${wallCount?(playerCityDef?` · 我方上墙 ${wallCount} 支`:`（城墙 ${wallCount} 支）`):''} · 待入场 ${b.pending} 支`,1390,139,15,UNIT_COLORS.enemy,600,'right')
      if(b.siege?.breachNotice>0){
        box(c,495,148,450,34,'#253827ee',4,C.gold)
        const msg=b.siege.breachReason==='enemy-breached'?`${b.siege.breachedName||'城门'}已被敌军攻破！敌军涌入城内展开巷战！`:b.siege.breachReason==='opened'?`${b.siege.breachedName||'城门'}已从城内打开！城外友军可直接进城！`:`${b.siege.breachedName||'城门'}已攻破！部队杀入城内展开巷战！`
        text(c,msg,720,165,16,'#ffe6a8',700,'center')
      }else if(b.siege?.sortieNotice>0){
        box(c,470,148,500,34,'#3a2914ee',4,'#ffcf70')
        text(c,`晴朗天气 · ${b.siege.sortieGateName||'城门'}守军开门出城侦察！可设伏或乘虚抢门`,720,165,16,'#ffe8a6',700,'center')
      }else if(b.siege?.playerGateNotice>0){
        box(c,460,148,520,34,'#1c3828ee',4,'#88e69a')
        text(c,b.siege.playerGateText||'城门状态已切换',720,165,16,'#d8ffe0',700,'center')
      }else if(b.siege?.reliefNotice>0){
        box(c,485,148,470,34,'#182d3fee',4,'#7ec4f5')
        text(c,`${b.siege.reliefGateName||'城门'}守军被全歼 · 其余城墙已分遣小队驰援！`,720,165,16,'#bfe5ff',700,'center')
      }
      this.drawCampaignRoster()
    }else{
      text(c,b.groups?.length>1?`混编火力 · ${b.groups.length} 种武器协同作战`:`当前军械 · ${b.weapon.name}`,42,704,21,b.weapon.color,700);text(c,'点击或拖动战场移动部队 · 进入射程自动开火',42,743,16,C.muted)
    }
    const atFit=Math.abs(cam.zoom-fit)<.015
    if(playerCityDef&&b.siege?.gates?.length){
      const selected=b.selectedUnit
      if(selected?.onWall&&!b.mortarDeployed(selected)){
        box(c,736,620,108,40,'rgba(13,25,23,.88)',6,'rgba(215,206,148,.48)')
        this.button('battle-descend-wall',742,626,96,28,'下墙进城',()=>{
          if(b.descendSelected())this.notify(`${selected.name}正在沿城门阶梯下墙入城`)
        },'accent')
      }
      box(c,854,620,364,40,'rgba(13,25,23,.88)',6,'rgba(215,206,148,.38)')
      b.siege.gates.forEach((g,i)=>{
        const gx=860+i*89
        const label=g.breached?`${g.name}已破`:g.sortieOpen?`${g.name}已开`:`${g.name}关`
        const style=g.breached?'dark':g.sortieOpen?'accent':'light'
        this.button('gate-toggle-'+g.side,gx,626,83,28,label,()=>{
          const r=b.togglePlayerGate(g)
          if(r?.message)this.notify(r.message)
        },style)
      })
    }
    if(b.garrison&&!b.autoRaidExchange){
      box(c,1091,619,132,42,'rgba(13,25,23,.84)',6,'rgba(215,206,148,.38)')
      this.button('battle-vision',1095,623,124,34,VISION_MODES[visionMode],()=>{
        this.visionMode=(visionMode+1)%VISION_MODES.length
        this.dirty=true
      },visionMode===1?'accent':'light')
    }
    box(c,1230,620,172,40,'rgba(13,25,23,.84)',6,'rgba(215,206,148,.38)')
    this.button('battle-zoom-out',1236,626,36,28,'−',()=>{this.zoomBattleCamera(1/1.25)},'light')
    this.button('battle-zoom-reset',1276,626,80,28,arena.expanded&&atFit?'全局':`${Math.round(cam.zoom*100)}%`,()=>{this.resetBattleCamera()},atFit?'dark':'accent')
    this.button('battle-zoom-in',1360,626,36,28,'＋',()=>{this.zoomBattleCamera(1.25)},'light')
    if(b.breather>0)text(c,b.wave>=b.goal?'战场已清理':'警戒待命 · 下一波即将抵达',720,158,19,C.olive,700,'center')
  }
  openCityDefense(cityId){
    const s=this.save,site=mapRegion(cityId)
    if(!site||site.type!=='city'||regionOwner(s,cityId)!=='player'){this.notify('请先占领该城池再进行城防布防');return}
    const localUnits=s.baseVillageId===cityId?baseDisplayForces(s).units:regionLocalUnits(s,cityId)
    if(!localUnits.length){this.notify('请先向该城池派驻守军，再布置城防阵位');return}
    const roster=localUnits.map(u=>({id:u.id,name:unitName(u),type:u.type,troops:u.troops}))
    const preview=createCityDefensePreview(cityId,roster,regionRecord(s,cityId)?.defensePlan||null)
    this.cityDefense={cityId,site,...preview,selectedUnitId:preview.units[0]?.id??null}
    this.cityDefenseScroll=0
    this.scene='city-defense';this.modal=null;this.battleCamera=null;this.cancelTouch();this.dirty=true
  }
  applyCityDefensePreset(mode){
    const cd=this.cityDefense;if(!cd)return
    const positions=defaultCityDefensePositions(cd.units,cd.siege,cd.obstacles,null,mode)
    cd.units.forEach((u,i)=>{u.x=positions[i].x;u.y=positions[i].y;u.onWall=positions[i].onWall;u.wallSide=positions[i].wallSide})
    this.notify(mode==='inner'?'已将全部驻军撤入城内待命':'已按四面城墙与城内街区均衡布防')
    this.dirty=true
  }
  commandCityDefense(wp,hitScale=1){
    const cd=this.cityDefense;if(!cd)return
    const r=34*hitScale
    const hit=cd.units.filter(u=>Math.hypot(u.x-wp.x,u.y-wp.y)<=r).sort((a,b)=>Math.hypot(a.x-wp.x,a.y-wp.y)-Math.hypot(b.x-wp.x,b.y-wp.y))[0]
    if(hit){cd.selectedUnitId=hit.id;this.dirty=true;return}
    const unit=cd.units.find(u=>u.id===cd.selectedUnitId)
    if(!unit){this.notify('请先点选一支守军部队');return}
    const placed=placeCityDefender(wp.x,wp.y,cd.siege,cd.obstacles)
    if(!placed.ok){this.notify(placed.message);return}
    unit.x=placed.x;unit.y=placed.y;unit.onWall=placed.onWall;unit.wallSide=placed.wallSide
    this.dirty=true
  }
  saveCityDefense(){
    const cd=this.cityDefense;if(!cd)return
    const record=regionRecord(this.save,cd.cityId)
    if(record&&!record.enemies.length){
      record.defensePlan=Object.fromEntries(cd.units.map(u=>[u.id,{x:Math.round(u.x),y:Math.round(u.y),onWall:!!u.onWall,...(u.onWall&&u.wallSide?{wallSide:u.wallSide}:{})}]))
      this.persist()
    }
    const cityId=cd.cityId,name=cd.site.name
    this.cityDefense=null;this.openWorldMap();this.openRegion(cityId)
    this.notify(`已保存${name}城防布防，敌军来袭时将按此阵型守城`)
  }
  cancelCityDefense(){
    const cityId=this.cityDefense?.cityId
    this.cityDefense=null;this.openWorldMap()
    if(cityId)this.openRegion(cityId)
  }
  drawCityDefense(){
    const cd=this.cityDefense
    if(!cd){this.openWorldMap();return}
    const c=this.ctx,{x:left,w:width}=this.mapView,right=left+width
    const arena=EXPANDED_ARENA,fit=this.battleFitZoom(arena),cam=this.constrainBattleCamera(),cy=BATTLE_VIEW.y+BATTLE_VIEW.h/2
    const ms=Math.min(1.65,1/Math.pow(cam.zoom,.55))
    box(c,left,BATTLE_VIEW.y,width,BATTLE_VIEW.h,'#15221e')
    c.save()
    c.beginPath();c.rect(left,BATTLE_VIEW.y,width,BATTLE_VIEW.h);c.clip()
    c.translate(720,cy);c.scale(cam.zoom,cam.zoom);c.translate(-cam.x,-cam.y)
    battleGround(c,arena.x,arena.w,'city',cd.siege,arena,cd.covers,0)
    // 淡淡勾勒四面可布防城墙马道，提示玩家可直接点选城墙上墙布防。
    const s=cd.siege,wt=s.wallThick
    c.save();c.strokeStyle='rgba(232,185,72,.52)';c.lineWidth=3*ms;c.setLineDash([16*ms,10*ms])
    c.strokeRect(s.left+wt/2,s.top+wt/2,s.right-s.left-wt,s.bottom-s.top-wt)
    c.restore()
    siegeCovers(c,cd.covers,cd.siege,ms)
    for(const unit of cd.units){
      const selected=unit.id===cd.selectedUnitId
      tacticalMarker(c,unit,false,selected,false,ms)
    }
    siegeLabels(c,cd.siege)
    c.strokeStyle='rgba(215,206,148,.48)';c.lineWidth=2/cam.zoom;c.strokeRect(arena.x,arena.y,arena.w,arena.h)
    c.restore()
    box(c,left,0,width,116,C.paper);line(c,left,115,right,115,C.gold)
    title(c,`${cd.site.name} · 城防布防`,42,37,29)
    text(c,'点选驻军，再点击四面城墙（射程+120 · 减伤50%）或城内街区部署防位',42,80,16,C.gold)
    this.button('defense-auto',740,32,146,52,'四门均衡',()=>this.applyCityDefensePreset('balanced'),'light')
    this.button('defense-inner',900,32,146,52,'全撤城内',()=>this.applyCityDefensePreset('inner'),'light')
    this.button('defense-cancel',1060,32,130,52,'取消',()=>this.cancelCityDefense(),'light')
    this.button('defense-save',1204,32,192,52,'保存布防',()=>this.saveCityDefense(),'accent')
    box(c,30,123,600,32,'#10201ed9',5)
    const sel=cd.units.find(u=>u.id===cd.selectedUnitId)
    const wallSideName={west:'西墙城墙',east:'东墙城墙',north:'北墙城墙',south:'南墙城墙'}
    const selPos=sel?(sel.onWall?wallSideName[sel.wallSide]||'城墙上':'城内街区'):''
    text(c,sel?`已选 ${sel.name}（${selPos}）· 点击城墙或城内街区调整位置`:'请点击下方或城内驻军选中后调整位置',42,139,15,UNIT_COLORS.selected,600)
    const wallNum=cd.units.filter(u=>u.onWall).length
    box(c,1120,123,282,32,'#10201ed9',5)
    text(c,`守军 ${cd.units.length} 支 · 城墙 ${wallNum} 支 / 城内 ${cd.units.length-wallNum} 支`,1390,139,15,C.ink,600,'right')
    const atFit=Math.abs(cam.zoom-fit)<.015
    if(sel?.onWall){
      box(c,1112,620,108,40,'rgba(13,25,23,.88)',6,'rgba(215,206,148,.48)')
      this.button('defense-descend',1118,626,96,28,'下墙进城',()=>{
        const gate=cd.siege.gates.find(g=>g.side===sel.wallSide)||cd.siege.gates[0]
        const placed=placeCityDefender(gate.innerX,gate.innerY,cd.siege,cd.obstacles)
        if(placed.ok&&!placed.onWall){sel.x=placed.x;sel.y=placed.y;sel.onWall=false;sel.wallSide=null;this.dirty=true}
      },'accent')
    }
    box(c,1230,620,172,40,'rgba(13,25,23,.84)',6,'rgba(215,206,148,.38)')
    this.button('battle-zoom-out',1236,626,36,28,'−',()=>{this.zoomBattleCamera(1/1.25)},'light')
    this.button('battle-zoom-reset',1276,626,80,28,atFit?'全局':`${Math.round(cam.zoom*100)}%`,()=>{this.resetBattleCamera()},atFit?'dark':'accent')
    this.button('battle-zoom-in',1360,626,36,28,'＋',()=>{this.zoomBattleCamera(1.25)},'light')
    box(c,left,667,width,143,C.paper);line(c,left,667,right,667,C.gold)
    text(c,'驻城部队（敌军来袭时将按以下防位展开守城战）',42,688,15,C.muted,600)
    const scrollable=this.drawHorizontalScrollRoster({source:'city-defense',scene:'city-defense',key:'cityDefenseScroll',view:{x:42,y:708,w:1354,h:94},rows:cd.units,colWidth:212,cardWidth:200,cardHeight:82},(unit,x)=>{
      const y=710,selected=unit.id===cd.selectedUnitId,color=selected?UNIT_COLORS.selected:UNIT_COLORS.friendly
      box(c,x,y,200,82,selected?'#16462d':'#3a2325',3,color)
      text(c,unit.name,x+14,y+21,19,color,700,'left',172)
      text(c,`${number(unit.troops)} 人`,x+14,y+46,15,C.muted,600)
      text(c,unit.onWall?wallSideName[unit.wallSide]||'城墙上':'城内待命',x+14,y+67,13,unit.onWall?C.gold:C.olive,700)
      this.buttons.push({id:'defense-unit-'+unit.id,x,y,w:200,h:82,fn:()=>{cd.selectedUnitId=unit.id;this.dirty=true}})
    })
    if(scrollable)text(c,`左右滑动查看全部 ${cd.units.length} 支部队`,1396,688,13,C.muted,500,'right')
  }
  drawWeapons(type){
    const c=this.ctx,s=this.save
    const assignedWeapons=type==='warehouse'?formation(s).assignedWeapons:null
    const items=type==='shop'?WEAPONS:WEAPONS.filter(w=>s.weaponCounts[w.id]>0)
    if(!items.length)this.drawEmptyInventory()
    items.forEach((w,i)=>{
      const x=312+(i%2)*420,y=312+Math.floor(i/2)*109,count=s.weaponCounts[w.id]
      box(c,x,y,393,100,C.raised,5,C.line)
      weaponPlate(c,w.id,x+8,y+8)
      text(c,w.name,x+201,y+23,22,C.ink,700)
      if(type==='warehouse'){
        const equipped=assignedWeapons[w.id]
        text(c,`总数 ${number(count)} 把`,x+381,y+23,15,C.muted,600,'right',110)
        text(c,`已装备 ${number(equipped)} 把`,x+201,y+51,17,C.ink,600,'left',180)
        text(c,`未装备 ${number(count-equipped)} 把`,x+201,y+77,17,C.olive,700,'left',180)
        return
      }
      text(c,`持有 ${number(count)} 把 · 待售 ${shopAvailable(s,w.id)} 把`,x+201,y+47,15,C.olive,600,'left',182)
      const quote=purchaseQuote(s,w,true)
      this.button('buy-weapon-'+w.id,x+201,y+61,181,32,quote.available?`${w.price} 金币 / 把`:'已售罄',()=>this.buyShopItem(w,true),quote.available?'accent':'light')
    })
    if(type==='shop')text(c,'货源限量 · 每 5 分钟补满 · 缴获武器不占商城额度',312,655,15,C.muted)
  }
  shopRestockLabel(){
    const seconds=Math.max(0,Math.ceil((this.save.shopNextRestockAt-Date.now())/1000))
    return `限量货源 · 每 5 分钟补满 · 下次补货 ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`
  }
  buyShopItem(item,weapon=false){
    const quote=purchaseQuote(this.save,item,weapon)
    if(!quote.ok){this.notify(quote.message);return}
    const bought=weapon?purchaseWeapon(this.save,item.id):purchase(this.save,item.id)
    if(bought){this.persist();this.notify(`${item.name} +${quote.amount}${weapon?'把':item.unit} · 已入库`)}
    else this.notify('商品状态已更新，请重新选择')
  }
  drawBase(){
    const c=this.ctx,s=this.save,base=baseDisplayForces(s)
    const home=mapBase(s)
    c.save();c.translate(720,318);c.scale(1.15,1.15);siteArt(c,'base',C.red,false,false,home.siteType);c.restore()
    text(c,home.name,720,392,34,C.ink,700,'center')
    text(c,`根据地指挥中心 · 留守兵力 ${base.troops.toLocaleString()} 人`,720,436,19,C.gold,700,'center')
    const isVillageBase=isVillage(home.villageId),extraUnits=base.units.length-base.garrisonCount
    text(c,`总部驻军 ${base.garrisonCount} 支${extraUnits>0?` · 留守分队 ${extraUnits} 支`:''} · 未编 ${number(base.unassigned)} 人`,720,474,17,C.ink,600,'center')
    const villages=controlledVillages(s),units=villages.flatMap(v=>villageUnits(s,v.id)),troops=units.reduce((sum,u)=>sum+u.troops,0)
    text(c,'名下 '+villages.length+' 个村庄 · 驻军 '+units.length+' 支 / '+troops.toLocaleString()+' 人',720,512,18,C.olive,600,'center')
    if(s.baseVillageId!=null)text(c,`新编与撤回部队默认驻守总部，可随时调派或从「${isVillageBase?'管理本村驻军':'管理驻地驻军'}」管理。`,720,553,15,C.muted,400,'center')
    if(s.baseVillageId!=null)this.button('base-transfer',895,256,230,39,'转移驻地',()=>this.openTransferPicker(home.roadId),'accent')
    this.button('base-home',312,615,192,42,'返回指挥部',()=>this.home(),'light')
    if(s.baseVillageId!=null)this.button('base-village',519,615,192,42,isVillageBase?'管理本村驻军':'管理驻地驻军',()=>isVillageBase?this.openVillage(home.villageId):this.openRegion(home.roadId),'accent')
    this.button('base-map',726,615,192,42,'定位根据地',()=>{this.openWorldMap();this.mapSelected='base';focusCamera(this.mapCamera,home)},'light')
    if(s.baseVillageId!=null)this.button('base-relocate',933,615,192,42,'迁移根据地',()=>this.openBaseRelocation(),'accent')
  }
  manageArmory(id){
    const result=placeVillageFacility(this.save,'armory',id)
    if(!result.ok){this.notify(result.message);return}
    this.persist();this.localVillage=id;this.open('base-armory')
  }
  confirmArmoryRemoval(id){
    wx.showModal({title:'拆除'+mapLocation(id,this.save).name+'兵工厂',content:`会结束该厂的生产项目。拆除可回收 ${materialAmountsLabel(ARMORY_DISMANTLE_REFUND)}。`,confirmText:'拆除',success:response=>{
      if(!response.confirm)return
      const result=removeVillageFacility(this.save,'armory',id)
      if(!result.ok){this.notify(result.message);return}
      this.persist();this.notify(`兵工厂已拆除 · 回收入库 ${materialAmountsLabel(result.refunded)}`)
    }})
  }
  drawArmoryActions(id,prefix,y,height){
    const s=this.save,c=this.ctx,sites=armorySiteIds(s),village=isVillage(id)
    if(sites.includes(id)){
      this.button(prefix+'-armory',312,y,255,height,'进入兵工厂',()=>this.manageArmory(id),'dark')
      this.button(prefix+'-transfer-armory',591,y,255,height,'转移兵工厂',()=>this.openArmoryTransfer(null,id),'accent')
      this.button(prefix+'-remove-armory',870,y,255,height,'拆除兵工厂',()=>this.confirmArmoryRemoval(id),'light')
    }else if(sites.length<ARMORY_LIMIT){
      const missing=missingArmoryMaterials(s),canTransfer=sites.length===1&&!armoryTransferError(s,id,sites[0])
      this.button(prefix+'-armory',312,y,canTransfer?245:393,height,village?'在本村建立兵工厂':'在本城建立兵工厂',()=>this.manageArmory(id),missing.length?'light':'accent')
      if(canTransfer)this.button(prefix+'-transfer-armory',565,y,139,height,'迁入兵工厂',()=>this.openArmoryTransfer(id,sites[0]),'dark')
      text(c,`建造需要 ${materialAmountsLabel(ARMORY_BUILD_COST)}`,724,y+8,15,C.ink,600)
      const current=Object.fromEntries(Object.keys(ARMORY_BUILD_COST).map(material=>[material,s.materials[material]]))
      text(c,`仓库现有 ${materialAmountsLabel(current)}`,724,y+30,14,missing.length?C.gold:C.olive)
    }else text(c,`已有 ${sites.length} / ${ARMORY_LIMIT} 座兵工厂 · 可从现有兵工厂转移`,312,y+height/2,15,C.muted)
  }
  drawVillage(){
    const c=this.ctx,s=this.save,id=this.villageId,units=villageUnits(s,id),local=villageLocalUnits(s,id),troops=local.reduce((sum,u)=>sum+u.troops,0)
    // 本村驻军与分出留村的部队，缩进排在上级下面（含正在本村设施或田地工作的分队）。
    const rows=lineageRows(local)
    text(c,'驻军 '+local.length+' 支 / '+troops.toLocaleString()+' 人 · '+(troops?'守护本村乡亲':'尚未派驻保护部队'),312,277,22,troops?C.olive:C.gold,700)
    const rule=populationRule(id)
    text(c,rule.name+' · 村民 '+villagePopulation(s,id)+' / '+rule.cap+' 人',312,309,16,C.muted)
    this.button('village-transfer',895,256,230,39,'转移驻地',()=>this.openTransferPicker(villageRegionId(id)),'accent')
    this.button('village-station',312,335,257,38,'调入驻军',()=>this.open('village-station'),'accent')
    this.button('village-fields',590,335,257,38,'查看周边田地',()=>{this.openWorldMap();focusCamera(this.mapCamera,mapLocation(id))},'light')
    const mobilizing=!!s.allVillagesMobilizing&&mobilizationSites(s).length>0
    this.button('village-recruitment',868,335,257,38,mobilizing?'正在发动群众':'发动群众',()=>{this.localVillage=id;this.open('recruitment')},mobilizing?'accent':'active')
    const scrollable=this.drawScrollableRoster({source:'village',key:'villageScroll',view:{x:312,y:387,w:813,h:185},rows,rowHeight:46,cardHeight:40},({unit,depth},y,right)=>{
      const busy=formationActivity(s,unit.id,true),x=rosterRowX(depth)
      box(c,x,y,right-x,40,C.raised,2,C.line);text(c,unitName(unit),x+15,y+20,depth?17:20,C.ink,700,'left',500-x)
      const available=availableWorkforce(s,unit.id)
      text(c,number(unit.troops)+' 人'+(available<unit.troops?' · 可派 '+number(available):''),523,y+11,14,C.olive,600,'left',137)
      drawLoadoutBadge(c,unit,523,y+29)
      const parentState=splitParentState(s,unit)
      if(!units.includes(unit)){
        text(c,busy?activityLabel(busy):'待命中 · 可在大地图调往他处',710,y+20,15,busy?C.gold:C.muted)
        if(!busy&&parentState.sameSite)this.button('village-rejoin-'+unit.id,right-102,y+5,98,30,'合回上级',()=>this.combineBranch(unit),'accent')
        return
      }
      const isCurrentBase=id===s.baseVillageId
      const canSplit=!busy&&garrisonSplitTypes(s,unit).length>0
      const canRejoin=!busy&&parentState.sameSite
      const canRecall=!isCurrentBase&&(!parentState.hasParent||parentState.sameSite)
      const recallFn=()=>{
        const result=startRecallMarch(s,villageRegionId(id),unit.id);if(!result.ok){this.notify(result.message);return}
        this.persist()
        if(!villageUnits(s,id).length){this.openWorldMap();if(result.order)focusCamera(this.mapCamera,mapLocation(id,s))}
        this.notify(result.message)
      }
      const actions=[]
      if(!busy){
        actions.push({id:'village-edit-'+unit.id,label:'修改编制',fn:()=>this.editFormation(unit,true),style:'accent'})
        if(canRejoin)actions.push({id:'village-rejoin-'+unit.id,label:'合回上级',fn:()=>this.combineBranch(unit),style:'accent'})
        if(canSplit)actions.push({id:'village-split-'+unit.id,label:'分出部队',fn:()=>this.openGarrisonSplit(unit.id,'village'),style:'light'})
      }
      if(canRecall)actions.push({id:'village-recall-'+unit.id,label:'撤回总部',fn:recallFn,style:'light'})
      text(c,busy?activityLabel(busy):isCurrentBase?'总部驻守':actions.length===4?'驻防中':'驻防保护中',669,y+20,14,busy?C.gold:C.muted)
      const btnW=90,gap=7
      const startX=right-4-(actions.length*btnW+Math.max(0,actions.length-1)*gap)
      actions.forEach((act,idx)=>this.button(act.id,startX+idx*(btnW+gap),y+5,btnW,30,act.label,act.fn,act.style))
    })
    if(!local.length)text(c,'暂无驻军，点击“调入驻军”选择空闲的独立部队。',312,435,18,C.muted)
    if(scrollable)text(c,'上下滑动查看更多驻军',1125,309,13,C.muted,500,'right')
    this.drawArmoryActions(id,'village',582,36)
    this.button('village-back',312,632,230,30,id===s.baseVillageId?'返回根据地':'返回大地图',()=>id===s.baseVillageId?this.open('base'):this.openWorldMap(),'light')
    if(s.baseVillageId!=null&&s.baseVillageId!==id)this.button('village-relocate-base',886,632,239,30,'设为根据地中心',()=>this.openBaseRelocation(id),'accent')
  }
  openGarrisonSplit(unitId,source='village'){
    const unit=this.save.formations.find(u=>u.id===unitId),types=garrisonSplitTypes(this.save,unit)
    if(!unit||!types.length){this.notify('当前部队不可再分出更低级编制');return}
    this.garrisonSplitId=unitId;this.garrisonSplitSource=source
    this.garrisonSplitType=types[types.length-1].id;this.garrisonSplitTroops=types[types.length-1].min
    this.open('garrison-split')
  }
  drawGarrisonSplit(){
    const c=this.ctx,s=this.save,unit=s.formations.find(u=>u.id===this.garrisonSplitId),types=garrisonSplitTypes(s,unit)
    if(!unit||!types.length){this.modal=this.garrisonSplitSource||'village';return}
    const kind=types.find(k=>k.id===this.garrisonSplitType)||types[types.length-1]
    this.garrisonSplitType=kind.id
    const max=Math.min(kind.max,unit.troops-1)
    this.garrisonSplitTroops=Math.max(kind.min,Math.min(max,this.garrisonSplitTroops||kind.min))
    text(c,`从 ${unitName(unit)}（${unit.troops}人）分出一支所属分队 · 原驻军保留 ${unit.troops-this.garrisonSplitTroops} 人`,312,282,18,C.ink,700)
    text(c,'选择分出编制（须低于原编制）',312,324,14,C.muted)
    const typeGap=12,typeW=Math.min(116,Math.floor((813-Math.max(0,types.length-1)*typeGap)/Math.max(1,types.length)))
    types.forEach((k,i)=>this.button('gsplit-type-'+k.id,312+i*(typeW+typeGap),346,typeW,38,k.name,()=>{this.garrisonSplitType=k.id;this.garrisonSplitTroops=k.min},k.id===kind.id?'accent':'light'))
    text(c,`分出人数：${kind.min}—${max} 人（按比例调拨武器）`,312,414,14,C.muted)
    this.button('gsplit-minus',312,442,56,40,'−',()=>{this.garrisonSplitTroops=Math.max(kind.min,this.garrisonSplitTroops-1)},'light')
    this.button('gsplit-count',380,442,270,40,this.garrisonSplitTroops+' 人 · 点击输入',()=>wx.showModal({title:'设置分出人数',editable:true,content:String(this.garrisonSplitTroops),placeholderText:`输入 ${kind.min}—${max} 人`,maxLength:5,inputLabel:'分出人数',numberLabel:'分出人数',confirmText:'确认',numberInput:true,minValue:kind.min,maxValue:max,success:r=>{
      if(!r.confirm)return
      const n=Number(String(r.content??'').trim())
      if(!Number.isInteger(n)||n<kind.min||n>max){this.notify(`人数须为 ${kind.min}—${max} 的整数`);return}
      this.garrisonSplitTroops=n;this.dirty=true
    }}),'dark')
    this.button('gsplit-plus',662,442,56,40,'＋',()=>{this.garrisonSplitTroops=Math.min(max,this.garrisonSplitTroops+1)},'light')
    const mid=Math.floor((kind.min+max)/2)
    ;[kind.min,mid,max].filter((v,i,a)=>a.indexOf(v)===i).forEach((v,i)=>this.button('gsplit-preset-'+v,736+i*126,442,116,40,v+' 人',()=>{this.garrisonSplitTroops=v},this.garrisonSplitTroops===v?'accent':'light'))
    text(c,'分出的新部队处于空闲待命状态，可直接派去作战、占领或驻防其他村庄。',312,516,14,C.olive)
    this.button('gsplit-back',312,615,230,42,'取消返回',()=>{this.modal=this.garrisonSplitSource||'village'},'light')
    this.button('gsplit-confirm',565,615,560,42,`确认分出 ${kind.name}（${this.garrisonSplitTroops} 人）`,()=>{
      const result=splitGarrisonUnit(s,unit.id,kind.id,this.garrisonSplitTroops)
      if(!result.ok){this.notify(result.message);return}
      const source=this.garrisonSplitSource||'village'
      if(source==='campaign-deploy'){
        const region=mapRegion(this.deploymentRegionId),combat=!region||regionEnemyTroops(s,region.id)>0
        this.deploymentIds=[...(this.deploymentIds||[]).filter(id=>id!==unit.id),result.unit.id]
        this.revealDispatchedUnit('deployment',dispatchRows(s,combat,!!region,region?.id??null),result.unit.id)
      }else if(source==='village-station'){
        this.stationSelected=[...(this.stationSelected||[]),result.unit.id]
        this.revealDispatchedUnit('station',dispatchRows(s,false,true,villageRegionId(this.villageId)),result.unit.id)
      }
      this.persist();this.modal=source;this.notify(`已分出 ${unitName(result.unit)}（${result.unit.troops}人），现已待命`)
    },'accent')
  }
  revealDispatchedUnit(prefix,rows,id){
    const filtered=filterDispatchRows(rows,this[prefix+'Tier']),index=filtered.findIndex(row=>row.unit.id===id)
    if(index<0)return
    const collapsed=this[prefix+'Collapsed']||=new Set()
    let depth=filtered[index].depth
    for(let i=index-1;i>=0&&depth>0;i--)if(filtered[i].depth<depth){
      collapsed.delete(filtered[i].unit.id);depth=filtered[i].depth
    }
    const visible=visibleRosterRows(filtered,collapsed),top=visible.findIndex(row=>row.unit.id===id)*DISPATCH_ROW_HEIGHT
    const key=prefix+'Scroll',offset=this[key]||0
    this[key]=Math.min(top,Math.max(offset,top+DISPATCH_CARD_HEIGHT-DISPATCH_VIEW.h))
  }
  drawVillageStation(){
    const c=this.ctx,s=this.save,id=this.villageId,targetRegionId=villageRegionId(id),rows=dispatchRows(s,false,true,targetRegionId)
    const {ids,total:troops}=dispatchSelection(rows,this.stationSelected)
    const tier=this.stationTier||'all',readyIds=filterDispatchRows(rows,tier).filter(row=>row.ready).map(({unit})=>unit.id)
    text(c,'向'+villageName(id)+'调入保护部队',312,275,21,C.ink,700)
    if(readyIds.length)this.button('station-all',864,260,125,37,tier==='all'?'全选可派':'全选本级',()=>{this.stationSelected=[...new Set([...this.stationSelected,...readyIds])]},'light')
    this.button('station-clear',1001,260,124,37,'清空选择',()=>{this.stationSelected=[]},'light')
    this.drawDispatchList('station',rows,ids,troops,'village-station',unitId=>{
      if(garrisonSite(s,unitId)===targetRegionId){this.notify('该部队已驻防在本村');return}
      if(formationActivity(s,unitId,true)){this.notify('部队正在执行任务，请先结束当前任务');return}
      this.stationSelected=this.stationSelected.includes(unitId)?this.stationSelected.filter(key=>key!==unitId):[...this.stationSelected,unitId]
    },'可整支调派或分兵。可以派无枪编制，合编部队包含其下属。')
    this.button('station-back',312,615,230,42,this.villageStationFromMap?'返回大地图':'返回村庄',()=>this.villageStationFromMap?this.openWorldMap():this.openVillage(id),'light')
    this.button('station-confirm',565,615,560,42,ids.length?'出发行军 · '+number(troops)+' 人':'请选择调入部队',()=>{
      const current=dispatchSelection(rows,this.stationSelected).ids
      if(!current.length){this.notify('请先选择要调入的部队');return}
      const result=startMarch(s,'village',id,current);if(!result.ok){this.notify(result.message);return}
      this.persist();this.openWorldMap();this.notify(result.message)
    },ids.length?'accent':'light')
  }
  setFacilityStaffing(adding=false){
    this.addingFacilityStaff=adding;this.facilitySelected=[];this.facilityScroll=0;this.gatherListScroll=0;this.facilityTaskScroll=0;this.dirty=true
  }
  drawFacilityPicker(stationed=null,limit=Infinity){
    const c=this.ctx,s=this.save,roots=stationed||(this.localVillage?armoryLocalUnits(s,this.localVillage):formationRoots(s))
    const rows=lineageRows(roots)
    const chosen=this.facilitySelected||[]
    const scrollable=this.drawScrollableRoster({source:this.modal,key:'facilityScroll',view:{x:312,y:406,w:813,h:174},rows,rowHeight:45,cardHeight:37},({unit,depth},y,right)=>{
      const x=rosterRowX(depth),busy=formationActivity(s,unit.id,!!stationed||!!this.localVillage),selected=chosen.includes(unit.id)
      box(c,x,y,right-x,37,selected?'#31432d':C.raised,2,selected?C.olive:C.line)
      text(c,(selected?'☑ ':'☐ ')+unitName(unit),x+15,y+19,depth?16:18,C.ink,600)
      text(c,unit.troops+' 人'+(unit.children?' · 包含全部下属':''),580,y+19,15,C.muted)
      drawLoadoutBadge(c,unit,776,y+19)
      text(c,busy?activityLabel(busy):'可派驻',right-12,y+19,14,busy?C.gold:C.olive,500,'right')
      this.buttons.push({id:'facility-unit-'+unit.id,x,y,w:right-x,h:37,fn:()=>{
        if(busy){this.notify('该部队正在执行任务，请先召回归队');return}
        const current=this.facilitySelected||[]
        if(current.includes(unit.id))this.facilitySelected=current.filter(id=>id!==unit.id)
        else if(current.length<limit)this.facilitySelected=[...current,unit.id]
        else this.notify(`本次最多可选 ${limit} 支部队`)
      }})
    })
    if(!roots.length)text(c,this.localVillage?'本据点暂无驻军，请先调入部队。':'暂无独立编制，请先到我的部队组建。',312,462,19,C.muted)
    const workers=roots.filter(unit=>chosen.includes(unit.id)).reduce((sum,unit)=>sum+unit.troops,0)
    text(c,'已选 '+chosen.length+(Number.isFinite(limit)?' / '+limit:'')+' 支 · '+workers+' 人',312,596,14,C.muted)
    if(scrollable)text(c,'上下滑动查看更多',1125,596,13,C.muted,500,'right')
    return workers
  }
  openWorkDispatch(kind,id){
    if(kind==='armory'?!isArmorySite(id):!isVillage(id))return
    this.workKind=kind;this.workVillage=id;this.workScroll=0;this.workPlan=[];this.workReturn=kind==='farm'?'farm':'base-armory';this.modal='work-dispatch';this.dirty=true
  }
  returnWorkDispatch(){this.modal=this.workReturn;this.dirty=true}
  drawWorkDispatch(){
    const c=this.ctx,s=this.save,units=armoryLocalUnits(s,this.workVillage)
    const armoryTask=this.workKind==='armory'?s.armoryTasks[armoryTaskKey(s,this.factoryProduct||'rifle',this.workVillage)]:null
    const rows=lineageRows(units)
    text(c,'从'+mapLocation(this.workVillage,s).name+(this.workKind==='farm'?'本地部队':'驻军')+'中选择',312,277,22,C.ink,700)
    text(c,'派出编制和人数另行设置，其余人员留守。',312,309,16,C.muted)
    const scrollable=this.drawScrollableRoster({source:'work-dispatch',key:'workScroll',view:{x:312,y:332,w:813,h:244},rows,rowHeight:50,cardHeight:42},({unit,depth},y,right)=>{
      const x=rosterRowX(depth),free=availableWorkforce(s,unit.id),planned=this.workPlan.find(a=>a.unitId===unit.id)
      const alreadyAssigned=armoryTask?.unitIds.includes(unit.id)
      box(c,x,y,right-x,42,C.raised,2,C.line);text(c,unitName(unit),x+15,y+21,depth?17:20,C.ink,700)
      text(c,'可派 '+free+' 人'+(planned?' · 已选 '+planned.troops+' 人':' / 共 '+unit.troops+' 人'),580,y+21,16,C.olive)
      drawLoadoutBadge(c,unit,823,y+21)
      this.button('work-root-'+unit.id,right-138,y+6,132,30,alreadyAssigned?'已在本产线':planned?'调整派遣':free?'选择原部队':'暂无余员',()=>{
        if(alreadyAssigned){this.notify('这支部队已在本产线工作');return}
        if(!free){this.notify('该部队人员已全部派出');return}
        const suggested=this.workKind==='armory'?PRODUCTS.find(product=>product.id===(this.factoryProduct||'rifle')).workers:free<=12?Math.ceil(free/2):7
        this.workUnitId=unit.id;this.workType=planned?.type||'group';this.workCount=planned?.troops||Math.min(free,suggested);this.modal='work-config'
      },free&&!alreadyAssigned?'accent':'light')
    })
    if(!units.length)text(c,'本据点暂无驻军，请先调入部队。',312,420,20,C.muted)
    const workers=this.workPlan.reduce((n,a)=>n+a.troops,0)
    text(c,'已选 '+this.workPlan.length+' 支分队 / '+workers+' 人 · '+(this.workKind==='farm'?'完工得粮 '+number(helpHarvestYield(workers))+' 份':'可继续选择其他原部队'),312,591,16,C.olive)
    if(scrollable)text(c,'上下滑动查看更多',1125,591,13,C.muted,500,'right')
    this.button('work-back',312,615,230,42,'返回任务',()=>this.returnWorkDispatch(),'light')
    this.button('work-submit',565,615,560,42,'确认派遣名单 · '+workers+' 人',()=>this.submitWork(this.workPlan),this.workPlan.length?'accent':'light')
  }
  workRange(){
    const type=DUTY_TYPES.find(t=>t.id===this.workType)||DUTY_TYPES[0]
    return {min:type.min,max:Math.min(type.max,availableWorkforce(this.save,this.workUnitId))}
  }
  inputWorkCount(){
    const range=this.workRange()
    if(range.max<range.min){this.notify('可派人数不足，请改选临时分队');return}
    wx.showModal({title:'设置派遣人数',editable:true,content:String(this.workCount),inputLabel:'派遣人数',numberLabel:'派遣人数',numberInput:true,minValue:range.min,maxValue:range.max,maxLength:8,confirmText:'确认人数',success:r=>{
      if(!r.confirm)return;const count=Number(r.content?.trim())
      if(!Number.isInteger(count)||count<range.min||count>this.workRange().max){this.notify('人数不在可派范围内');return}this.workCount=count;this.dirty=true
    }})
  }
  drawWorkConfig(){
    const c=this.ctx,unit=this.save.formations.find(u=>u.id===this.workUnitId)
    if(!unit){text(c,'原部队已不存在，请返回重选',312,300,22,C.red);this.button('work-back',312,615,230,42,'返回重选',()=>{this.modal='work-dispatch'},'light');return}
    const free=availableWorkforce(this.save,unit.id),types=dutyTypes(unit),range=this.workRange()
    text(c,unitName(unit)+' · 原编制 '+unit.troops+' 人 · 可派 '+free+' 人',312,276,23,C.ink,700)
    text(c,'临时分队可按实际人数派遣，班、排等沿用对应人数区间。',312,310,15,C.muted)
    if(this.workPlan.some(a=>a.unitId===unit.id))this.button('work-remove',940,294,185,30,'移出派遣名单',()=>{this.workPlan=this.workPlan.filter(a=>a.unitId!==unit.id);this.modal='work-dispatch'},'light')
    types.forEach((type,i)=>this.button('work-type-'+type.id,312+i%4*208,329+Math.floor(i/4)*37,189,30,type.name,()=>{
      if(free<type.min){this.notify('人数不足，'+type.name+'至少需要 '+type.min+' 人');return}
      this.workType=type.id;this.workCount=Math.max(type.min,Math.min(this.workCount,type.max,free))
    },this.workType===type.id?'accent':'light'))
    this.button('work-minus',312,454,60,42,'−',()=>{this.workCount=Math.max(range.min,this.workCount-1)},'light')
    this.button('work-count',384,454,669,42,'派出 '+this.workCount+' 人 · 点击输入',()=>this.inputWorkCount(),'dark')
    this.button('work-plus',1065,454,60,42,'＋',()=>{this.workCount=Math.min(range.max,this.workCount+1)},'light')
    text(c,'本次范围 '+range.min+'—'+range.max+' 人 · 派出后可留用 '+Math.max(0,free-this.workCount)+' 人',312,531,18,C.olive,600)
    text(c,'原部队名称、总人数、武器和经验保留；任务结束自动回到原部队。',312,573,15,C.muted)
    this.button('work-back',312,615,230,42,'返回重选',()=>{this.modal='work-dispatch'},'light')
    const plan=()=>[...this.workPlan.filter(a=>a.unitId!==unit.id),{unitId:unit.id,troops:this.workCount,type:this.workType}]
    this.button('work-add',565,615,250,42,'加入名单 · 继续选',()=>{
      if(this.workCount<range.min||this.workCount>this.workRange().max){this.notify('派遣人数不在可用范围内');return}
      this.workPlan=plan();this.modal='work-dispatch'
    },'light')
    this.button('work-confirm',831,615,294,42,'确认派遣',()=>this.submitWork(plan()),'accent')
  }
  submitWork(allocations){
    const ids=allocations.map(a=>a.unitId),s=this.save;let result
    if(this.workKind==='farm'){const field=mapField(this.farmFieldId);result=startFarming(s,'help',0,field?.crop||'millet',ids,field?.id||null,allocations)}
    else result=startProduction(s,ids,this.factoryProduct||'rifle',this.workVillage,allocations)
    if(!result.ok){this.notify(result.message);return}
    if(this.workKind==='armory')this.setFacilityStaffing()
    this.persist();this.returnWorkDispatch();this.notify('已派出 '+allocations.length+' 支分队 / '+allocations.reduce((n,a)=>n+a.troops,0)+' 人，余员继续留守')
  }
  workNames(task){return task.allocations?task.allocations.map(a=>unitName(this.save.formations.find(u=>u.id===a.unitId))+'派出'+(DUTY_TYPES.find(t=>t.id===a.type)?.name||'分队')+' '+a.troops+'人').join('、'):task.unitIds.map(id=>unitName(this.save.formations.find(u=>u.id===id))).join('、')}
  drawActiveWorkerList(task,prefix,scrollKey,onStop,hintRight=1125){
    const c=this.ctx,s=this.save,units=(task.unitIds||[]).map(uid=>s.formations.find(u=>u.id===uid)).filter(Boolean)
    const scrollable=this.drawScrollableRoster({source:this.modal,key:scrollKey,view:{x:312,y:502,w:813,h:102},rows:units,rowHeight:33,cardHeight:28},(unit,y,right)=>{
      const uid=unit.id,workers=taskWorkersFrom(task,uid,unit)
      box(c,312,y,right-312,28,C.raised,2,C.line)
      text(c,unitName(unit),326,y+14,15,C.ink,600)
      const assignment=task.allocations?.find(a=>a.unitId===uid)
      text(c,`${workers} 人${assignment?.remote?' · 随厂派驻':''}`,540,y+14,14,C.olive,600)
      drawLoadoutBadge(c,unit,759,y+14)
      this.button(`${prefix}-stop-${uid}`,right-108,y+2,102,24,'停止工作',()=>onStop(uid),'light')
    })
    if(scrollable)text(c,'上下滑动',hintRight,484,12,C.muted,500,'right')
  }
  drawFacilityTask(kind,task,product){
    const c=this.ctx,s=this.save,running=facilityRunning(s,kind)&&!hungerStatus(s).disabled
    const shortStaff=task.workers<product.workers
    const shortMaterials=productionMaterialLimit(s,product)===0
    const waiting=shortStaff?'人手不足，等待加派':shortMaterials?'材料不足，等待补充':'仓库空间不足，等待出库'
    text(c,'派驻 '+task.workers+' 人 · '+(hungerStatus(s).disabled?'极度饥饿，工作暂停':running?'工作进行中':waiting),312,425,21,running?C.olive:C.gold,700)
    box(c,312,455,813,10,C.line,3);box(c,312,455,813*task.elapsed/FACILITY_INTERVAL,10,C.olive,3)
    text(c,'本轮进度 '+Math.floor(task.elapsed)+' / '+FACILITY_INTERVAL+' 秒',312,484,15,C.muted)
    this.drawActiveWorkerList(task,'facility-unit','facilityTaskScroll',uid=>{
      if(recallFacility(s,kind,uid)){this.setFacilityStaffing();this.persist();this.notify(`已停止该部队生产${product.name}`)}
    })
    this.button('facility-recall',565,615,315,42,`结束${product.name}生产`,()=>{
      if(recallFacility(s,kind)){this.setFacilityStaffing();this.persist();this.notify(`已结束${product.name}生产`)}
    },'light')
  }
  drawArmory(){
    const c=this.ctx,s=this.save,id=this.factoryProduct||'rifle',product=PRODUCTS.find(p=>p.id===id)
    const key=armoryTaskKey(s,id,this.localVillage),task=s.armoryTasks[key]
    const deployed=task?.unitIds.length??0,adding=task&&this.addingFacilityStaff
    const gap=13,width=(813-(PRODUCTS.length-1)*gap)/PRODUCTS.length
    PRODUCTS.forEach((p,i)=>{
      const x=312+i*(width+gap)
      this.button('factory-product-'+p.id,x,257,width,40,p.name,()=>{
        if(p.id===id)return
        this.factoryProduct=p.id;this.setFacilityStaffing()
      },p.id===id?'accent':'light')
      if(s.armoryTasks[armoryTaskKey(s,p.id,this.localVillage)])circle(c,x+width-10,264,4,C.olive)
    })
    const unit=product.unit,recipeQuantity=product.recipeQuantity||1,minutes=FACILITY_INTERVAL/60
    const rate=`每 ${product.workers} 人产 1 ${unit}`
    if(id==='rifle'||id==='pistol')weaponArt(c,id,353,324,.43)
    else supplyArt(c,id,353,324,44)
    text(c,`每 ${minutes} 分钟 · ${rate}`,411,324,17,C.ink,600)
    text(c,`已派 ${deployed} 支`,1125,324,15,C.olive,600,'right')
    text(c,`${product.name}库存 ${number(productionInventory(s,product))} · 每 ${recipeQuantity} ${unit}消耗 ${materialAmountsLabel(product.recipe)} · 仓库矿石 ${number(s.materials.ore)} / 木头 ${number(s.materials.wood)}`,312,355,16,C.muted)
    if(task&&!adding){
      text(c,`按当前库存预计本轮可产 ${productionCapacity(s,product,task.cycleWorkers??task.workers)} ${unit}，各项目共用材料`,312,387,16,C.gold)
      this.drawFacilityTask(key,task,product)
      this.button('facility-add',895,615,230,42,'加派部队',()=>this.setFacilityStaffing(true),'accent')
    }else{
      if(adding)text(c,'本轮已开始时，新部队从下轮计入产量。',312,386,15,C.muted)
      if(this.localVillage)this.button('facility-detach',900,367,225,30,'派遣部分驻军',()=>this.openWorkDispatch('armory',this.localVillage),'accent')
      const workers=this.drawFacilityPicker()
      this.button('facility-start',565,615,560,42,adding?`确认加派 · ${workers} 人`:`派驻生产 · 本轮可产 ${productionCapacity(s,product,workers)} ${unit}`,()=>{
        const result=startProduction(s,[...this.facilitySelected],id,this.localVillage||null)
        if(!result.ok){this.notify(result.message);return}
        this.setFacilityStaffing();this.persist();this.notify(adding?`已加派 ${workers} 人生产${product.name}`:`部队已驻厂，有材料时每 ${minutes} 分钟结算生产`)
      },'accent')
    }
    this.button('base-return',312,615,230,42,adding?'取消加派':isVillage(this.localVillage)?'返回村庄':this.localVillage?'返回城池':'返回大地图',()=>adding?this.setFacilityStaffing():this.returnToArmorySite(),'light')
  }
  dispatchFarm(field,workers,unitIds=null){
    const result=startFarming(this.save,'help',workers,field.crop,unitIds,field.id)
    if(!result.ok){this.notify(result.message);return}
    this.persist();this.notify('部队已出发，抵达田地后开始耕作')
  }
  inputFarmReserve(field){
    const available=farmReserveAvailable(this.save)
    if(!available){this.notify('根据地暂无可派的未编人员');return}
    wx.showModal({title:'派未编人员代耕',editable:true,content:String(Math.min(30,available)),
      numberInput:true,minValue:1,maxValue:available,inputLabel:'派遣人数',numberLabel:'派遣人数',confirmText:'派出代耕',
      success:result=>{if(result.confirm)this.dispatchFarm(field,Number(result.content))}
    })
  }
  drawFarm(){
    const c=this.ctx,s=this.save,task=farmTaskAt(s,this.farmFieldId),kind=task?.type||'help'
    const field=mapField(task?.fieldId||this.farmFieldId)
    const homeField=field?.villageId===s.baseVillageId,units=field?farmLocalUnits(s,field.villageId):[]
    const selected=units.filter(unit=>this.farmSelected.includes(unit.id))
    const count=selected.reduce((sum,unit)=>sum+unit.troops,0)
    const population=field&&populationRule(field.villageId),recruits=population?population.min+'—'+population.max:5
    box(c,312,257,813,42,C.raised,2,C.line)
    text(c,field?field.name+' · 帮乡亲耕种':task?.type==='self'?'原有耕作任务 · 完成后归队':'帮助乡亲耕田',330,278,21,C.olive,700)
    text(c,kind==='help'?'完工得粮：出工人数 × 30%，向下取整；随机发谷子、大米、苞谷。':'原有自耕任务完成后归队。',312,325,15,C.muted)
    if(!task&&field){
      if(!homeField||villageLocalUnits(s,field.villageId).length)this.button('farm-detach',800,308,325,34,'★ 只派几个人（选本村部队）',()=>this.openWorkDispatch('farm',field.villageId),'accent')
      if(homeField){
        const available=farmReserveAvailable(s)
        this.button('farm-source-reserve',800,346,325,34,'派未编人员 · 可派 '+available+' 人',()=>this.inputFarmReserve(field),available?'accent':'light')
      }
    }
    text(c,'每轮 '+FARM.duration+' 秒 · '+hungerStatus(s).label,312,351,15,C.olive,600)
    if(!task&&field)text(c,homeField?'可派留守部队或未编人员代耕。':`可派${villageName(field.villageId)}驻军及留村待命的分队。`,312,380,16,C.ink)
    if(task){
      const travelling=task.phase&&task.phase!=='working',returning=task.phase==='returning'
      const remaining=travelling?Math.ceil((farmRouteLength(task)-task.travelled)/(FARM_TRAVEL_SPEED*hungerStatus(s).speedMultiplier)):Math.ceil(FARM.duration-task.elapsed)
      const progress=travelling?Math.min(1,task.travelled/(farmRouteLength(task)||1)):task.elapsed/FARM.duration
      text(c,(returning?'返村归队中':travelling?'正在前往田地':(task.type==='help'?'代耕':'自耕')+'进行中')+' · '+task.workers+' 人'+(!travelling&&hungerStatus(s).disabled?' · 饥饿暂停':''),312,423,24,C.ink,700)
      box(c,312,452,813,10,C.line,4);box(c,312,452,813*progress,10,C.olive,4)
      const names=task.unitIds?this.workNames(task):'未编人员'
      text(c,'派出：'+names.slice(0,45)+' · 剩余 '+remaining+' 秒',312,490,17,C.muted)
      text(c,returning?'抵达'+villageName(task.villageId)+'后'+(task.unitIds?'归入原部队':'恢复为可用的未编人员')+'，返程中仍占用派出人数':task.type==='help'?'完工：得粮 '+number(helpHarvestYield(task.workers))+' 份 · 减耗 '+task.workers+' 批 · 报名 '+recruits+' 人':'预计收获 '+CROPS.find(crop=>crop.id===task.crop).name+' '+task.workers*FARM.grainPerWorker+' 份',312,523,17,C.gold,600)
      this.button('farm-cancel',312,554,310,36,returning?'正在返回本村':'召回归队 · 本轮不发奖励',()=>{
        if(cancelFarming(s,this.farmFieldId)){this.persist();this.notify(farmTaskAt(s,this.farmFieldId)?.phase?'代耕人员开始返村':'已召回归队，可以执行其他任务')}
      },'light')
    }else if(field){
        const rows=lineageRows(units)
        const scrollable=this.drawScrollableRoster({source:'farm',key:'farmScroll',view:{x:312,y:400,w:813,h:140},rows,rowHeight:38,cardHeight:32},({unit,depth},y,right)=>{
          const x=rosterRowX(depth),busy=formationActivity(s,unit.id,true),chosen=this.farmSelected.includes(unit.id)
          box(c,x,y,right-x,32,chosen?'#3c4e30':C.raised,2,chosen?C.olive:C.line)
          text(c,(chosen?'☑ ':'☐ ')+unitName(unit),x+15,y+16,depth?16:17,C.ink,600)
          text(c,`${number(unit.troops)} 人`,580,y+16,14,C.muted)
          drawLoadoutBadge(c,unit,740,y+16)
          text(c,busy?activityLabel(busy):'可派出',right-12,y+16,14,busy?C.gold:C.olive,600,'right')
          this.buttons.push({id:'farm-unit-'+unit.id,x,y,w:right-x,h:32,fn:()=>{
            if(busy){this.notify('该部队正在执行任务，请等待归队');return}
            this.farmSelected=chosen?this.farmSelected.filter(id=>id!==unit.id):[...this.farmSelected,unit.id]
          }})
        })
        if(!units.length)text(c,homeField?'暂无可选的留守编制。':'本村暂无驻军，请先派部队到本村驻扎。',312,454,17,C.muted)
        text(c,'已选 '+selected.length+' 支 / '+count+' 人 · 部队同一时间只能执行一项任务',312,556,14,C.muted)
        if(scrollable)text(c,'上下滑动查看更多',1125,556,13,C.muted,500,'right')
      text(c,'预计得粮 '+number(helpHarvestYield(count))+' 份 · 减耗 '+count+' 批 · 完工报名 '+recruits+' 人',312,584,16,C.gold)
      if(!homeField||units.length)this.button('farm-start',565,615,560,42,'派出代耕 · '+count+' 人',()=>this.dispatchFarm(field,count,[...this.farmSelected]),count?'accent':'light')
    }else{
      text(c,'请在大地图选择本村田地，再安排驻军代耕。',720,455,20,C.muted,500,'center')
    }
    this.button('farm-back',312,615,230,42,this.farmReturnToMap?'返回大地图':'返回根据地',()=>this.returnFromFarm(),'light')
    if(task)this.button('farm-kitchen',895,615,230,42,'前往灶房',()=>this.open('kitchen'),'light')
  }
  drawEmptyInventory(){
    const c=this.ctx
    icon(c,'warehouse',720,413,52,C.muted)
    text(c,'暂无此类库存',720,480,25,C.ink,600,'center')
    text(c,'可前往商城购买补给',720,521,17,C.muted,400,'center')
  }
  drawFormation(){
    const c=this.ctx,s=this.save,f=formation(s),number=v=>v.toLocaleString()
    const stats=[['总兵力',f.troops,C.ink],['已编人数',f.assignedTroops,C.olive],['未编人数',f.unassignedTroops,C.muted],['持枪人数',f.armedTroops,C.gold]]
    stats.forEach(([label,value,color],i)=>{
      const x=312+i*208;box(c,x,257,189,68,C.raised,2,C.line)
      text(c,label,x+15,275,14,C.muted);text(c,number(value),x+15,306,27,color,700)
    })
    const roots=formationPool(s),orphans=orphanBranches(s)
    FORMATION_TYPES.forEach((kind,i)=>{
      const units=roots.filter(u=>u.type===kind.id),x=312+(i%4)*208,y=345+Math.floor(i/4)*113
      const total=units.reduce((sum,u)=>sum+formationOccupancy(s,u.id),0)
      box(c,x,y,189,100,C.raised,2,units.length?C.olive:C.line)
      text(c,kind.name,x+17,y+24,29,C.ink,700);text(c,`${units.length} 支`,x+171,y+28,23,units.length?C.olive:C.muted,700,'right')
      text(c,`${number(total)} 人`,x+17,y+68,18,C.muted,600)
      this.buttons.push({id:'formation-category-'+kind.id,x,y,w:189,h:100,fn:()=>this.openFormationList(kind.id)})
    })
    const food=orphans.length?'':` · 熟食 ${rationStock(s)} 份 / 每次需 ${mealCost(s)} 份`
    text(c,`正式编制 ${roots.length} 支 · 耕作 ${farmWorkers(s)} 人 · ${hungerStatus(s).label} · 缺餐 ${hungerStatus(s).debt.toFixed(1)}/3${food}`,312,584,15,hungerStatus(s).disabled?C.red:C.muted)
    if(orphans.length){
      const orphanTroops=orphans.reduce((sum,u)=>sum+formationOccupancy(s,u.id),0)
      this.button('formation-orphan-roster',905,567,220,32,`待归属分队 ${orphans.length}（${number(orphanTroops)}人）`,()=>this.openFormationList(ORPHAN_ROSTER),'light')
    }
    this.button('formation-add',312,610,185,40,'添加编制',()=>this.editFormation(),'accent')
    this.button('formation-merge',513,610,185,40,'组建上级',()=>this.openFormationMerge(),'light')
    this.button('formation-food',723,610,185,40,'去灶房做饭',()=>this.open('kitchen'),'light')
    this.button('formation-shop',940,610,185,40,'补充武器',()=>this.open('shop'),'light')
    text(c,`武器总数 ${number(f.totalWeapons)} 把 · 缺弹或无枪时可投掷手榴弹或近战`,312,662,14,C.muted)
  }
  openFormationList(type){
    if(type!==this.formationListType){this.formationListScroll=0;this.formationListCollapsed=new Set()}
    this.formationListType=type;this.modal='formation-list';this.dirty=true
  }
  drawFormationBreadcrumb(unit=null){
    const chain=[],seen=new Set()
    for(let current=unit;current&&!seen.has(current.id);current=formationRosterParent(this.save,current)){
      seen.add(current.id);chain.unshift(current)
    }
    const top=chain[0],type=top?.splitParent!==undefined?ORPHAN_ROSTER:top?.type||this.formationListType
    const kind=FORMATION_TYPES.find(v=>v.id===type),label=kind?kind.name+'级部队':type===ORPHAN_ROSTER?'待归属分队':null
    const crumbs=[{label:'我的部队',fn:()=>this.open('formation')}]
    if(label)crumbs.push({label,fn:()=>this.openFormationList(type)})
    chain.forEach(item=>crumbs.push({label:unitName(item),fn:()=>this.openFormationChildren(item,this.formationDetailFromVillage)}))
    let x=312,y=265
    crumbs.forEach((crumb,i)=>{
      const w=Array.from(crumb.label).length*15+18
      if(x+w>1125){x=312;y+=25}
      text(this.ctx,crumb.label,x,y,15,i===crumbs.length-1?C.olive:C.muted,600)
      this.buttons.push({id:'formation-path-'+i,x,y:y-11,w:w-7,h:23,fn:crumb.fn})
      if(i<crumbs.length-1)text(this.ctx,'›',x+w-3,y,17,C.muted)
      x+=w+10
    })
  }
  drawFormationList(){
    const c=this.ctx,s=this.save,kind=FORMATION_TYPES.find(v=>v.id===this.formationListType)
    const units=kind?formationPool(s).filter(unit=>unit.type===kind.id):orphanBranches(s)
    const collapsed=this.formationListCollapsed||=new Set(),rows=visibleRosterRows(formationRosterRows(s,units),collapsed)
    const totalTroops=units.reduce((sum,u)=>sum+formationOccupancy(s,u.id),0)
    this.drawFormationBreadcrumb()
    text(c,kind?`${kind.name}级部队 · ${units.length} 支 / ${number(totalTroops)} 人`:`原上级已不在编 · ${units.length} 支 / ${number(totalTroops)} 人`,312,317,25,C.ink,700)
    if(kind)this.button('formation-list-add',940,296,185,39,'添加'+kind.name,()=>{this.editFormation(null,false,kind.id)},'accent')
    if(!units.length){icon(c,'formation',720,426,46,C.muted);text(c,kind?'暂无此类独立部队':'暂无待归属分队',720,485,24,C.ink,600,'center');if(kind)text(c,'下属和分队请从所属上级查看',720,527,16,C.muted,400,'center')}
    const scrollable=this.drawScrollableRoster({source:'formation-list',key:'formationListScroll',view:FORMATION_LIST_VIEW,rows,rowHeight:58,cardHeight:50},({unit,depth,indent,hasChildren,folded},y,right)=>{
      const x=FORMATION_LIST_VIEW.x+indent,activity=formationActivity(s,unit.id),atBase=isBaseGarrison(s,unit.id),busy=formationActivity(s,unit.id,atBase),branch=unit.splitParent!==undefined
      const shortage=unit.troops<FORMATION_TYPES.find(type=>type.id===unit.type).min
      box(c,x,y,right-x,50,C.raised,2,C.line)
      if(hasChildren){
        text(c,folded?'▸':'▾',x+16,y+25,18,C.olive,700)
        this.buttons.push({id:'formation-collapse-'+unit.id,x,y,w:990-x,h:50,fn:()=>{
          if(folded)collapsed.delete(unit.id)
          else collapsed.add(unit.id)
        }})
      }
      text(c,unitName(unit),x+38,y+25,depth?18:23,C.ink,700)
      text(c,`${number(unit.troops)} 人`,545,y+14,19,C.olive,700)
      drawLoadoutBadge(c,unit,545,y+36)
      const siteId=garrisonSite(s,unit.id),siteLabel=siteId!=null?mapLocation(siteId,s).name:''
      const status=busy?((busy==='garrison'||busy==='region')&&siteLabel?`${siteLabel} · 驻防中`:activityLabel(busy)):atBase?(shortage?(unit.battleDamaged?'总部驻守 · 战损欠编':'总部驻守 · 欠编'):'总部驻守'):shortage?(unit.battleDamaged?'战损欠编':'欠编'):unit.children?`下属 ${unit.children.length} 支部队`:branch?'待命':'独立编制'
      text(c,branch?'分队 · '+status:status,740,y+25,17,shortage?C.gold:C.muted)
      this.button('formation-view-'+unit.id,1000,y+7,109,36,'查看',()=>this.openFormationChildren(unit),'light')
    })
    this.button('formation-list-back',312,615,185,39,'返回总览',()=>this.open('formation'),'light')
    const listHint=[scrollable?'上下滑动':'',rows.some(row=>row.hasChildren)?'点击上级名称展开或收起':''].filter(Boolean).join(' · ')
    if(listHint)text(c,listHint,1125,635,14,C.muted,500,'right')
  }
  defaultFormationTroops(typeId){
    const kind=FORMATION_TYPES.find(v=>v.id===typeId),minimum=formationMinimum(this.save,typeId)
    const unassigned=formationResources(this.save).troops
    if(unassigned>=kind.max)return kind.max
    if(unassigned>=minimum)return unassigned
    return minimum
  }
  editFormation(unit=null,fromVillage=false,typeId='squad'){
    const busy=unit?formationEditActivity(this.save,unit.id):null
    if(busy){this.notify(`部队${activityLabel(busy)}，结束当前任务后才能修改`);return}
    if(unit?.children){this.openFormationChildren(unit,fromVillage);return}
    const initial=this.defaultFormationTroops(typeId)
    this.formationDraft=unit?{...unit,baseTroops:unit.troops,baseWeapons:{...unit.weapons},reinforcements:0,weaponAuto:true,weapons:{...unit.weapons}}:{id:null,type:typeId,troops:initial,weapons:autoFormationWeapons(this.save,initial)}
    this.formationReturnId=unit?.id
    this.formationEditorFromVillage=fromVillage
    this.formationError='';this.modal='formation-edit';this.dirty=true
  }
  returnFormationEditor(){
    const unit=this.save.formations.find(u=>u.id===this.formationReturnId)
    if(this.formationEditorFromVillage&&(!unit||!formationParent(this.save,unit.id)))this.modal='village'
    else if(unit)this.openFormationChildren(unit,this.formationEditorFromVillage)
    else if(this.formationListType)this.openFormationList(this.formationListType)
    else this.open('formation')
  }
  openFormationChildren(unit,fromVillage=false){this.formationDetailId=unit.id;this.formationDetailScroll=0;this.formationDetailFromVillage=fromVillage;this.modal='formation-detail';this.dirty=true}
  combineBranch(unit){
    const result=rejoinFormation(this.save,unit.id)
    if(!result.ok){this.notify(result.message);return}
    if(this.modal==='formation-detail')this.openFormationChildren(result.parent,this.formationDetailFromVillage)
    this.persist();this.notify(result.message)
  }
  releaseFormation(unit){
    const result=unmergeFormation(this.save,unit.id)
    if(!result.ok){this.notify(result.message);return}
    this.persist();this.open('formation');this.notify(`已解除合编，${unit.children.length} 支下属部队恢复原编制，人员武器保留`)
  }
  openFormationMerge(){this.mergeType='squad';this.mergeSelected=[];this.mergeScroll=0;this.mergeError='';this.modal='formation-merge';this.dirty=true}
  drawFormationMerge(){
    const c=this.ctx,s=this.save,index=FORMATION_TYPES.findIndex(v=>v.id===this.mergeType),next=FORMATION_TYPES[index+1]
    text(c,'选择三支独立的同级部队，组建上一级编制。',312,265,17,C.ink,600)
    FORMATION_TYPES.slice(0,-1).forEach((kind,i)=>{
      this.button('merge-type-'+kind.id,312+i*116,284,105,38,kind.name,()=>{this.mergeType=kind.id;this.mergeSelected=[];this.mergeScroll=0;this.mergeError=''},kind.id===this.mergeType?'accent':'light')
    })
    const candidates=formationPool(s).filter(u=>u.type===this.mergeType)
    const selected=this.mergeSelected.map(id=>s.formations.find(u=>u.id===id)).filter(Boolean)
    let scrollable=false
    if(!candidates.length){
      box(c,312,341,468,251,C.raised,2,C.line);icon(c,'formation',546,423,44,C.muted)
      text(c,`暂无独立的${FORMATION_TYPES[index].name}级部队`,546,479,21,C.ink,600,'center')
      text(c,'先添加部队，或解除已有合编。',546,518,15,C.muted,400,'center')
    }else{
      scrollable=this.drawScrollableRoster({source:'formation-merge',key:'mergeScroll',view:{x:312,y:341,w:472,h:251},rows:candidates,rowHeight:51,cardHeight:45},(unit,y,right)=>{
        const checked=this.mergeSelected.includes(unit.id)
        box(c,312,y,right-312,45,C.raised,2,checked?C.olive:C.line)
        text(c,unitName(unit),328,y+23,21,C.ink,700);text(c,`${number(unit.troops)} 人`,462,y+12,17,C.olive,600)
        drawLoadoutBadge(c,unit,462,y+33)
        this.button('merge-select-'+unit.id,right-105,y+5,99,35,checked?'已选择':'选择',()=>{
          if(checked)this.mergeSelected=this.mergeSelected.filter(id=>id!==unit.id)
          else if(this.mergeSelected.length<3)this.mergeSelected.push(unit.id)
          else{this.mergeError='最多选择三支部队，请先取消一支';return}
          this.mergeError=''
        },checked?'accent':'light')
      })
    }
    const troops=selected.reduce((sum,u)=>sum+u.troops,0)
    box(c,798,341,327,251,C.raised,2,C.line)
    text(c,`合编预览 · 已选 ${selected.length} / 3`,818,365,18,C.ink,700)
    text(c,`${next.name} · ${troops.toLocaleString()} 人`,818,402,27,C.olive,700)
    text(c,`合编无人数下限 · 上限 ${next.max.toLocaleString()} 人`,818,433,14,C.muted)
    WEAPONS.forEach((w,i)=>text(c,`${w.name}：${selected.reduce((sum,u)=>sum+u.weapons[w.id],0)} 把`,818,460+i*24,15,w.color,600))
    const preview=previewFormationMerge(s,this.mergeSelected),message=this.mergeError||(!preview.ok?preview.message:'合编不设人数下限，原部队和武器配置完整保留。')
    text(c,message,312,606,15,this.mergeError||(selected.length===3&&!preview.ok)?C.red:C.muted)
    if(scrollable)text(c,'上下滑动查看更多',1125,606,13,C.muted,500,'right')
    this.button('merge-cancel',312,625,185,37,'返回编制',()=>this.open('formation'),'light')
    this.button('merge-confirm',940,625,185,37,'确认合编',()=>{
      const result=mergeFormations(s,this.mergeSelected)
      if(!result.ok){this.mergeError=result.message;return}
      this.persist();this.openFormationChildren(result.unit);this.notify(`${unitName(result.unit)}已组建，兵力与武器不重复计算`)
    },'accent')
  }
  drawFormationChildren(){
    const c=this.ctx,s=this.save,unit=s.formations.find(u=>u.id===this.formationDetailId),parent=formationParent(s,unit.id)
    const rosterParent=formationRosterParent(s,unit)
    const children=(unit.children||[]).map(id=>s.formations.find(child=>child.id===id))
    const branches=s.formations.filter(child=>child.id!==unit.id&&child.splitParent===unit.id&&!unit.children?.includes(child.id)).sort((first,second)=>first.number-second.number)
    const related=[...children,...branches]
    const activity=formationActivity(s,unit.id),atBase=isBaseGarrison(s,unit.id),busy=formationActivity(s,unit.id,atBase),stationed=(busy==='garrison'||busy==='region'),fromVillage=this.formationDetailFromVillage
    this.drawFormationBreadcrumb(unit)
    const occupied=formationOccupancy(s,unit.id),maximum=FORMATION_TYPES.find(kind=>kind.id===unit.type).max
    const stats=[[occupied>unit.troops?'本队人数':'总人数',unit.troops],occupied>unit.troops?['编制占用（含分队）',`${number(occupied)} / ${number(maximum)}`]:['直属部队',related.length]]
    stats.forEach(([label,value],i)=>{const x=312+i*420;box(c,x,301,393,69,C.raised,2,C.line);text(c,label,x+16,320,14,C.muted);text(c,value.toLocaleString(),x+16,351,27,C.olive,700)})
    box(c,312,388,488,200,C.raised,2,C.line);text(c,branches.length?(children.length?'直属部队与分队':'所属分队'):children.length?'直属部队':'部队信息',331,411,19,C.ink,700)
    if(related.length){
      const scrollable=this.drawScrollableRoster({source:'formation-detail',key:'formationDetailScroll',view:{x:324,y:426,w:470,h:154},rows:related,rowHeight:41,cardHeight:36},(child,y,right)=>{
        const branch=branches.includes(child),x=branch?339:326
        box(c,x,y,right-x,36,C.panel,2,C.line);text(c,unitName(child),x+12,y+18,branch?16:20,C.ink,700)
        text(c,`${number(child.troops)} 人`,512,y+10,15,C.olive,700)
        drawLoadoutBadge(c,child,512,y+26)
        text(c,branch?'分队':child.children?`下属${child.children.length}支`:'无下属',right-103,y+11,13,C.muted,400,'right')
        this.button('child-view-'+child.id,right-93,y+3,87,30,'查看',()=>this.openFormationChildren(child,fromVillage),'light')
      })
      if(scrollable)text(c,'上下滑动',784,411,12,C.muted,500,'right')
    }
    else{
      icon(c,'army',555,465,45,C.olive);text(c,unitName(unit),555,520,29,C.ink,700,'center')
    }
    box(c,819,388,306,200,C.raised,2,C.line);text(c,'武器配置',839,411,19,C.ink,700)
    drawLoadoutBadge(c,unit,977,411)
    WEAPONS.forEach((w,i)=>{weaponArt(c,w.id,871,445+i*28,.34);text(c,w.name,922,445+i*28,16,C.muted);text(c,`${unit.weapons[w.id].toLocaleString()} 把`,1105,445+i*28,18,w.color,600,'right')})
    const branchHint=unit.splitParent!==undefined?(rosterParent?`由${unitName(rosterParent)}分出 · 只在所属上级下列出。`:'原上级已不在编 · 可在待归属分队查看。'):null
    text(c,stationed?`${activityLabel(busy)}：${unit.children?'选择下属部队补员或调整配发。':'可就地补员或调整配发。'}`:busy?activityLabel(busy)+'：结束当前任务后才能修改、配发、解散或执行其他任务。':parent?`隶属于${unitName(parent)}，人员与武器已计入上级。`:atBase?`总部驻守：可随时调往其他据点，也可直接${unit.children?'解除合编':'修改编制、配发或解散'}。`:branchHint|| (unit.children?`解除合编将恢复 ${unit.children.length} 支部队，人员武器保持原样。`:unit.troops<FORMATION_TYPES.find(kind=>kind.id===unit.type).min?'欠编部队：保留实际人数，可修改编制补充未编人员。':'可在此修改人数、分配武器或解散部队。'),312,608,14,C.muted)
    this.button('children-back',312,625,185,37,rosterParent?'返回上级':fromVillage?'返回村庄':'返回分类',()=>{
      if(rosterParent)this.openFormationChildren(rosterParent,fromVillage)
      else if(fromVillage)this.openVillage(this.villageId)
      else this.openFormationList(unit.splitParent!==undefined?ORPHAN_ROSTER:unit.type)
    },'light')
    if(!parent&&splitParentState(s,unit).sameSite&&rosterParent)this.button('formation-rejoin',513,625,185,37,'合回上级',()=>this.combineBranch(unit),'accent')
    if(unit.children){if(!parent)this.button('children-release',940,625,185,37,'解除合编',()=>this.releaseFormation(unit),'accent')}
    else{
      this.button('formation-detail-edit',734,625,185,37,'修改编制',()=>this.editFormation(unit,fromVillage),'accent')
      if(!parent)this.button('formation-detail-remove',940,625,185,37,'解散部队',()=>{
        if(removeFormation(s,unit.id)){
          this.persist()
          if(rosterParent)this.openFormationChildren(rosterParent,fromVillage)
          else this.openFormationList(unit.splitParent!==undefined?ORPHAN_ROSTER:unit.type)
          this.notify('部队已解散，人员和武器名额已释放')
        }else this.notify('部队正在执行任务，归队后才能解散')
      },'light')
    }
  }
  inputFormationTroops(){
    const draft=this.formationDraft,kind=FORMATION_TYPES.find(v=>v.id===draft.type),minimum=formationMinimum(this.save,draft.type,draft.id)
    if(draft.id!==null){
      const space=reinforcementCapacity(this.save,draft.id)
      if(!space){this.notify('当前编制已变化，请重新选择部队');return}
      wx.showModal({title:`补充兵力（现有 ${draft.baseTroops} 人，最多补 ${space.capacity} 人）`,editable:true,content:String(draft.reinforcements),placeholderText:'输入本次新增人数，不含原有士兵',maxLength:8,inputLabel:'补员人数',numberLabel:'补员人数',confirmText:'确认补员人数',numberInput:true,minValue:0,maxValue:space.capacity,success:r=>{
        if(!r.confirm)return
        const value=r.content?.trim()||''
        if(!/^\d+$/.test(value)){this.formationError='补员人数必须为非负整数';this.dirty=true;return}
        this.setFormationReinforcements(Number(value))
      }})
      return
    }
    wx.showModal({title:`设置${kind.name}人数（${minimum}—${kind.max}）`,editable:true,content:String(draft.troops),placeholderText:'输入整数人数',maxLength:8,inputLabel:'编制人数',confirmText:'确认人数',numberInput:true,minValue:minimum,maxValue:kind.max,maxAvailable:formationResources(this.save,draft.id).troops,success:r=>{
      if(!r.confirm)return
      const value=r.content?.trim()||'',troops=Number(value)
      if(!/^\d+$/.test(value)||!Number.isInteger(troops)||troops<minimum||troops>kind.max){this.formationError=`${kind.name}人数必须为 ${minimum}—${kind.max} 之间的整数`;this.dirty=true;return}
      draft.troops=troops;this.formationError='';this.dirty=true
    }})
  }
  setFormationReinforcements(count){
    const draft=this.formationDraft,validation=validateReinforcement(this.save,draft.id,count,null,draft.baseTroops)
    if(!validation.ok){this.formationError=validation.message;this.dirty=true;return}
    draft.reinforcements=count;draft.troops=draft.baseTroops+count
    if(draft.weaponAuto)draft.weapons=reinforcementWeapons(this.save,draft.id,count)
    this.formationError='';this.dirty=true
  }
  inputFormationWeapon(weapon){
    const draft=this.formationDraft,available=formationResources(this.save,draft.id).weapons[weapon.id]
    wx.showModal({title:`分配${weapon.name}（可用 ${available} 把）`,editable:true,content:String(draft.weapons[weapon.id]),placeholderText:'输入调整后的总配发数量，0为全部卸下',maxLength:8,inputLabel:'武器总数量',confirmText:'确认分配',numberInput:true,numberLabel:'武器总数量',minValue:0,maxValue:available,success:r=>{
      if(!r.confirm)return
      const value=r.content?.trim()||'',count=Number(value)
      if(!/^\d+$/.test(value)||!Number.isInteger(count)||count<0||count>available){this.formationError=`${weapon.name}最多可分配 ${available} 把`;this.dirty=true;return}
      draft.weapons[weapon.id]=count;draft.weaponAuto=false;this.formationError='';this.dirty=true
    }})
  }
  drawFormationEditor(){
    const c=this.ctx,draft=this.formationDraft,kind=FORMATION_TYPES.find(v=>v.id===draft.type),available=formationResources(this.save,draft.id)
    const minimum=formationMinimum(this.save,draft.type,draft.id),existing=draft.id!==null,space=existing?reinforcementCapacity(this.save,draft.id):null
    if(existing&&!space){
      text(c,'当前编制已变化，请返回重新选择部队。',312,293,20,C.muted)
      this.button('formation-cancel',312,621,185,37,'返回',()=>this.returnFormationEditor(),'light')
      return
    }
    const weaponStock=available.weapons
    if(existing){
      box(c,312,254,813,88,C.raised,2,C.line)
      text(c,`${unitName(draft)} · 补员与配发`,332,282,25,C.ink,700)
      const detached=space.assigned-space.current
      text(c,detached?`本队 ${number(space.current)} 人 + 分队 ${number(detached)} 人 · 已占 ${number(space.assigned)} / ${number(kind.max)} 人`:'新增人员从未编人员中调入。',332,318,16,C.muted)
      text(c,`${kind.name}上限 ${kind.max} 人`,1105,282,20,C.olive,600,'right')
    }else FORMATION_TYPES.forEach((item,i)=>{
      const x=312+(i%4)*208,y=254+Math.floor(i/4)*52,selected=item.id===draft.type
      box(c,x,y,189,46,selected?'#546c3c':C.raised,2,selected?C.olive:C.line)
      text(c,item.name,x+17,y+15,20,C.ink,700)
      text(c,`${formationMinimum(this.save,item.id).toLocaleString()}—${item.max.toLocaleString()} 人`,x+17,y+35,13,C.muted)
      this.buttons.push({id:'formation-type-'+item.id,x,y,w:189,h:46,fn:()=>{
        if(formationParent(this.save,draft.id)&&item.id!==draft.type){this.formationError='已编入上级的部队不能改变类型，请先解除合编';return}
        draft.type=item.id;draft.troops=this.defaultFormationTroops(item.id);draft.weapons=autoFormationWeapons(this.save,draft.troops);this.formationError=''
      }})
    })
    text(c,existing?`现有 ${draft.baseTroops} 人 · 本次最多补 ${space.capacity} 人 · ${kind.name}上限 ${kind.max} 人`:`设置${kind.name}人数 · 允许 ${minimum.toLocaleString()}—${kind.max.toLocaleString()} 人`,312,373,18,C.ink,700)
    this.button('formation-minus',312,390,70,46,'−',()=>{if(existing)this.setFormationReinforcements(Math.max(0,draft.reinforcements-1));else{draft.troops=Math.max(minimum,draft.troops-1);this.formationError=''}},'light')
    this.button('formation-count',398,390,641,46,existing?`补充 ${draft.reinforcements} 人 → 本队 ${draft.troops} 人 · 点击输入`:`${draft.troops.toLocaleString()} 人 · 点击输入`,()=>this.inputFormationTroops(),'dark')
    this.button('formation-plus',1055,390,70,46,'＋',()=>{if(existing)this.setFormationReinforcements(draft.reinforcements+1);else{draft.troops=Math.min(kind.max,draft.troops+1);this.formationError=''}},'light')
    const reinforcementHint=existing&&space.limiting.id!==draft.id?` · ${space.limiting.name}占用 ${number(space.limiting.assigned)} / ${number(space.limiting.maximum)} 人（含分队）`:''
    text(c,existing?`可用未编人员：${space.personnel} 人${reinforcementHint}`:`可用未编人员：${available.troops.toLocaleString()} 人`,312,454,15,draft.troops>available.troops?C.red:C.muted)
    const guns=firearmCount(draft.weapons),mortars=draft.weapons.mortar||0
    const dual=Math.max(0,guns+mortars-draft.troops),unarmed=Math.max(0,draft.troops-guns-mortars)
    const allocLabel=mortars>0
      ?`枪械 ${guns}/${draft.troops} 把 · 迫击炮 ${mortars}/${draft.troops} 门${dual?`（${dual}人兼配副枪）`:unarmed>0?` · 无武器 ${unarmed} 人`:''}`
      :`配发 ${guns} 把 · 未配 ${Math.max(0,draft.troops-guns)} 人（可卸下原有武器）`
    text(c,allocLabel,312,481,16,C.ink,700,'left',498)
    box(c,980,460,145,29,C.raised,2,C.line);text(c,'自动配齐',1052,475,17,C.olive,600,'center')
    this.buttons.push({id:'formation-auto',x:980,y:460,w:145,h:29,fn:()=>{
      const keepMortar=Math.min(draft.troops,weaponStock.mortar,draft.weapons.mortar||0)
      const auto=autoFormationWeapons(this.save,draft.troops,draft.id)
      if(keepMortar>0){
        let left=draft.troops
        for(const w of FIREARM_WEAPONS){auto[w.id]=Math.min(left,weaponStock[w.id]);left-=auto[w.id]}
        auto.mortar=keepMortar
      }
      draft.weapons=auto;draft.weaponAuto=true;this.formationError=''
    }})
    this.button('formation-unarmed',819,460,145,29,existing?'全部卸下':'暂不配枪',()=>{draft.weapons=Object.fromEntries(WEAPONS.map(weapon=>[weapon.id,0]));draft.weaponAuto=false;this.formationError=''},'light')
    WEAPONS.forEach((w,i)=>{
      const x=312+i*166,y=494,count=draft.weapons[w.id],stock=weaponStock[w.id]
      box(c,x,y,149,88,C.raised,2,count?C.olive:C.line)
      text(c,w.name,x+12,y+16,18,C.ink,700)
      weaponArt(c,w.id,x+106,y+17,.37)
      text(c,`可用 ${stock.toLocaleString()} 把`,x+12,y+38,13,C.muted)
      box(c,x+7,y+51,30,30,C.panel,2,C.line);text(c,'−',x+22,y+66,20,C.ink,600,'center')
      box(c,x+112,y+51,30,30,C.panel,2,C.line);text(c,'＋',x+127,y+66,20,C.ink,600,'center')
      text(c,String(count),x+74,y+67,count>9999?13:20,w.color,700,'center')
      this.buttons.push({id:'formation-weapon-minus-'+w.id,x:x+7,y:y+51,w:30,h:30,fn:()=>{draft.weapons[w.id]=Math.max(0,count-1);draft.weaponAuto=false;this.formationError=''}})
      this.buttons.push({id:'formation-weapon-count-'+w.id,x:x+39,y:y+51,w:71,h:30,fn:()=>this.inputFormationWeapon(w)})
      this.buttons.push({id:'formation-weapon-plus-'+w.id,x:x+112,y:y+51,w:30,h:30,fn:()=>{draft.weapons[w.id]=Math.min(stock,count+1);draft.weaponAuto=false;this.formationError=''}})
    })
    const validation=existing?validateReinforcement(this.save,draft.id,draft.reinforcements,draft.weapons,draft.baseTroops,true):validateFormation(this.save,draft.type,draft.troops,draft.id,draft.weapons),warning=this.formationError||(!validation.ok?validation.message:'')
    text(c,warning||(existing?'迫击炮可额外兼配自卫枪械，未架炮或炮弹耗尽时自动改用枪械射击。':'枪械每人限1把；迫击炮可额外兼配枪械，无炮弹时自动用枪射击。'),312,603,15,warning?C.red:C.muted)
    this.button('formation-cancel',312,621,185,37,'取消',()=>this.returnFormationEditor(),'light')
    this.button('formation-save',940,621,185,37,draft.id===null?'创建编制':draft.reinforcements?'确认补员':'保存修改',()=>{
      const result=existing?reinforceFormation(this.save,draft.id,draft.reinforcements,draft.weapons,draft.baseTroops,true):setFormation(this.save,draft.type,draft.troops,draft.id,draft.weapons)
      if(!result.ok){this.formationError=result.message;return}
      this.persist();if(draft.id===null)this.openFormationList(draft.type);else this.returnFormationEditor();this.notify(draft.id===null?'编制已创建':draft.reinforcements?`已补充 ${draft.reinforcements} 人，现有 ${draft.troops} 人`:'部队配发已更新')
    },'accent')
  }
  drawGoods(type){
    const c=this.ctx,s=this.save,category=this.inventoryTab
    const inventory=type==='shop'?GOODS:[...GOODS,FISH]
    const items=inventory.filter(item=>item.category===category&&(type==='shop'?shopSells(item.id):s[item.id]>0))
    if(category==='materials'){
      const stocked=MATERIALS.filter(material=>s.materials[material.id]>0)
      if(!stocked.length)text(c,'暂无采集材料',720,435,25,C.ink,700,'center')
      stocked.forEach((material,i)=>{
        const x=312+(i%2)*420,y=312+Math.floor(i/2)*80
        box(c,x,y,393,73,C.raised,5,C.line);supplyPlate(c,material.id,x+6,y+6,91,61)
        text(c,material.name,x+110,y+22,21,C.ink,700);text(c,`库存 ${number(s.materials[material.id])} 份`,x+110,y+51,16,C.olive,600)
      })
      text(c,'山地采集矿石 · 树林采集木头或干草 · 先派部队进驻采集点',312,655,15,C.muted)
      return
    }
    if(category==='dishes'){
      DISHES.forEach((dish,i)=>{
        const x=312+(i%2)*420,y=312+Math.floor(i/2)*80
        box(c,x,y,393,73,C.raised,5,C.line);supplyPlate(c,dish.id,x+6,y+6,91,61)
        text(c,dish.name,x+110,y+21,20,C.ink,700);text(c,`库存 ${number(s[dish.id])} 份`,x+110,y+51,16,C.olive,600)
        text(c,dish.recipe,x+380,y+21,14,C.muted,500,'right',183)
      })
      text(c,`熟食库存 ${rationStock(s)} 份 · 部队每次需 ${mealCost(s)} 份`,312,577,16,rationStock(s)<mealCost(s)?C.red:C.olive,600)
      text(c,'部队每 5 分钟从这里取饭，生食要先在灶房做成饭；熟食不可购买。',312,655,14,C.muted)
      this.button('dishes-kitchen',940,600,185,38,'去灶房做饭',()=>this.open('kitchen'),'accent')
      return
    }
    if(category==='logistics'){
      if(!items.length){supplyArt(c,'rice',720,410,70);text(c,'暂无食品库存',720,469,25,C.ink,600,'center');text(c,'采购后可送给乡亲，或送进灶房做成饭。',720,510,16,C.muted,400,'center')}
      items.forEach((item,i)=>{
        const x=312+(i%2)*420,y=312+Math.floor(i/2)*80
        box(c,x,y,393,73,C.raised,5,C.line);supplyPlate(c,item.id,x+6,y+6,91,61)
        text(c,item.name,x+110,y+21,20,C.ink,700)
        text(c,type==='shop'?`持有 ${number(s[item.id])} · 待售 ${shopAvailable(s,item.id)} 份`:`库存 ${number(s[item.id])} 份`,x+110,y+51,15,C.olive,600,'left',type==='shop'?152:266)
        if(item.id===FISH.id)text(c,'河流捕获 · 灶房加工',x+380,y+21,14,C.muted,500,'right')
        if(type==='shop'){const q=purchaseQuote(s,item);this.button('buy-'+item.id,x+268,y+18,114,37,q.amount?`${q.cost}金币 / ${q.amount}份`:'已售罄',()=>this.buyShopItem(item),q.amount?'accent':'light')}
      })
      text(c,'生食送乡亲或送灶房 · 有支持10秒报名一批 · 本村规模决定每批人数',312,655,14,C.muted)
      return
    }
    if(!items.length)this.drawEmptyInventory()
    items.forEach((item,i)=>{
      const x=312+(i%2)*420,y=312+Math.floor(i/2)*109
      box(c,x,y,393,100,C.raised,5,C.line)
      supplyPlate(c,item.id,x+8,y+8,111,84)
      text(c,item.name,x+132,y+21,21,C.ink,700)
      text(c,item.desc,x+132,y+46,15,C.muted,500,'left',249)
      text(c,`持有 ${number(s[item.id])} ${item.unit}`,x+132,y+76,16,C.olive,600,'left',type==='shop'?120:246)
      if(type==='shop'){
        const q=purchaseQuote(s,item)
        text(c,`待售 ${shopAvailable(s,item.id)} ${item.unit}`,x+380,y+21,15,C.gold,600,'right')
        this.button('buy-'+item.id,x+260,y+59,122,34,q.amount?`${q.cost}金币 / ${q.amount}${item.unit}`:'已售罄',()=>this.buyShopItem(item),q.amount?'accent':'light')
      }
    })
    text(c,'步枪、手枪、轻机枪、狙击枪共用子弹，迫击炮使用炮弹。',312,655,15,C.muted)
  }
  drawSettings(){
    const c=this.ctx,s=this.save,transfer=this.saveTransfer===true
    const tabs=[
      {id:'av',label:'画面音效',sub:'特效 · 音乐',heading:'画面与音效',hint:'视觉特效、声音与显示偏好'},
      {id:'game',label:'游戏控制',sub:'暂停 · 重开',heading:'游戏控制',hint:'时间暂停与新开局管理'},
      ...(transfer?[{id:'save',label:'存档同步',sub:'导出 · 导入',heading:'跨设备存档同步',hint:'手机与电脑之间转移进度'}]:[]),
    ]
    if(!tabs.some(t=>t.id===this.settingsTab))this.settingsTab=tabs[0].id
    const active=tabs.find(t=>t.id===this.settingsTab)

    // 左侧分类导航栏（整体上移，为底部全局退出栏留出空间）
    box(c,312,244,170,348,'#131d18',2,C.line)
    text(c,'设置分类',328,264,13,C.muted,600)
    line(c,326,278,468,278,C.line)
    tabs.forEach((tab,i)=>{
      const y=290+i*62,selected=tab.id===active.id
      box(c,324,y,146,52,selected?'#2a3a29':C.raised,2,selected?C.gold:C.line)
      if(selected)box(c,324,y,4,52,C.gold)
      text(c,tab.label,342,y+20,17,selected?C.ink:'#d2d9cb',selected?700:600)
      text(c,tab.sub,342,y+38,12,selected?C.gold:C.muted,500)
      this.buttons.push({id:'settings-tab-'+tab.id,x:324,y,w:146,h:52,fn:()=>{this.settingsTab=tab.id}})
    })
    line(c,326,544,468,544,C.line)
    text(c,transfer?'网页版本V1.0':'小程序版本V1.0',397,568,14,C.gold,600,'center')

    // 右侧当前分类内容区
    box(c,500,249,4,20,C.gold)
    text(c,active.heading,514,259,19,C.ink,700)
    text(c,active.hint,1125,259,13,C.muted,500,'right')
    line(c,500,278,1125,278,C.line)

    const drawCard=(y,h,label,sub,btnId,btnText,btnFn,btnStyle)=>{
      box(c,500,y,625,h,C.raised,2,C.line)
      text(c,label,522,y+h*.35,19,C.ink,700)
      text(c,sub,522,y+h*.71,14,C.muted,500)
      const bh=Math.min(42,h-22)
      this.button(btnId,935,y+Math.round((h-bh)/2),170,bh,btnText,btnFn,btnStyle)
    }

    if(active.id==='av'){
      const canFs=typeof wx!=='undefined'&&!!wx.canFullscreen?.()
      const cardH=canFs?66:78,step=canFs?76:92
      ;[['effects','战斗特效','关闭动态天气和爆炸粒子，保留天气色调'],['vibration','触感反馈','操作时的触感反馈'],['music','背景音乐','大地图、战场与结算配乐自动切换，可随时关闭']].forEach(([key,label,sub],i)=>{
        drawCard(290+i*step,cardH,label,sub,'toggle-'+key,s.settings[key]?'已开启':'已关闭',()=>{
          s.settings[key]=!s.settings[key];if(key==='music')setMusicEnabled(s.settings.music);this.persist()
        },s.settings[key]?'accent':'light')
      })
      if(canFs){
        drawCard(290+3*step,cardH,'全屏显示','切换横屏全屏视野，获得更宽阔的战场画面','settings-fullscreen',wx.isFullscreen()?'退出全屏':'进入全屏',()=>{
          wx.toggleFullscreen().catch(()=>this.notify('当前浏览器无法进入全屏，请在系统浏览器中打开'))
        },'accent')
      }
    }else if(active.id==='game'){
      drawCard(290,84,'暂停游戏','停止推进一切时间与音乐，锁定所有操作直到点击继续游戏','settings-pause','暂停游戏',()=>this.togglePause(),'gold')
      drawCard(388,84,'重新开始游戏','清空当前部队、物资与据点进度，重新选择根据地','settings-restart','重新开始游戏',()=>this.open('restart'),'gold')
      box(c,500,488,625,80,'#131d18',2,C.line)
      text(c,'进度说明',522,512,15,C.gold,700)
      text(c,'大地图进度自动保存在当前设备，战斗进行中退出不会保存战场。',522,540,14,C.muted,500)
    }else if(active.id==='save'){
      drawCard(290,84,'导出存档','设置专属口令加密，生成 ZLQX2 存档码或加密 .json 文件','settings-export','导出存档',()=>this.exportSave(),'accent')
      drawCard(388,84,'导入存档','输入口令解密存档码或 .json 文件，覆盖当前设备进度','settings-import','导入存档',()=>this.openSaveImport(),'light')
      box(c,500,488,625,88,'#131d18',2,C.line)
      text(c,'口令保护说明',522,510,15,C.gold,700)
      text(c,'1. 导出时设置 4—32 位专属口令，文件内容已加密且防篡改。',522,534,14,C.muted,500)
      text(c,'2. 在另一台设备点击「导入存档」，输入同一口令即可解密恢复。',522,556,14,C.muted,500)
    }

    // 底部独立操作栏（不属于任何设置分类，常驻右下角）
    line(c,312,604,1125,604,C.line)
    text(c,this.startScreenEnabled?'退出游戏会自动保存当前进度并返回主界面':'退出游戏会自动保存当前进度',312,636,14,C.muted,500)
    this.button('settings-exit',955,614,170,44,'退出游戏',()=>this.exitGame(),'gold')
  }
  drawModal(){
    this.rosterScroll=null
    const c=this.ctx,s=this.save,type=this.modal
    const detail=s.formations.find(u=>u.id===this.formationDetailId)
    const region=mapRegion(this.regionId)
    const names={encounter:'行军遭遇战','road-support':'调派增援','road-retreat':'确认撤退',raid:'驻地警报',region:region?.name+' · 地区情报',gathering:region?.name+(region?.type==='river'?' · 捕鱼':' · 材料采集'),'transfer-picker':'转移驻地','garrison-transfer':'确认转移驻地','march-control':'行军调度','march-reroute':'确认修改目的地','march-attack':'选择出击时机','garrison-split':'从驻军分出部队','work-dispatch':'选择原驻村部队','work-config':'设置派遣编制',village:villageName(this.villageId)+' · 村庄管理','village-station':villageName(this.villageId)+' · 调入驻军',campaign:'主线战役','campaign-deploy':'选择派遣部队','battle-split':'战场分遣',recruitment:'发动群众',kitchen:'灶房',base:'根据地',farm:'耕地',
      'base-armory':'兵工厂',formation:'我的部队','formation-list':'分类部队','formation-merge':'组建上级 · 三合一','formation-detail':detail?unitName(detail)+' · 部队详情':'部队详情','formation-edit':this.formationDraft?.id==null?'添加编制':'修改编制',warehouse:'物资仓库',shop:'商城',army:'总指挥',tasks:'作战任务',settings:'指挥设置',restart:'重新开始游戏？',pause:'战斗暂停',result:this.battle?.won?'行动成功':'战斗结束',retreat:'结束本次行动？'}
    modalFrame(c)
    const heading=type==='result'&&this.battle?.raidId?'驻地防守结果':this.localVillage&&type==='base-armory'?mapLocation(this.localVillage,s).name+' · '+names[type]:names[type]
    const dispatchSite=type==='campaign-deploy'&&mapRegion(this.deploymentRegionId)
    const dispatchHint=dispatchSite?`${REGION_KINDS[dispatchSite.type]} · ${regionRecord(s,dispatchSite.id).enemies.length?regionRecord(s,dispatchSite.id).enemies.slice(0,3).map(u=>`${u.name} ${u.troops.toLocaleString()}人`).join(' / '):'无敌军，可直接派驻占领'}`:null
    title(c,heading,312,179,32);text(c,dispatchHint||(type==='shop'?this.shopRestockLabel():type==='farm'?'军民同心 · 完工后按出工人数分粮':type==='recruitment'?'军民同心 · 暂停乡亲物资补给':'指临前线  /  作战指挥部'),312,215,14,type==='shop'?C.gold:C.muted,500)
    if(!['result','march-attack'].includes(type))this.button('close',1080,157,48,44,'×',()=>{
      if(type==='transfer-picker')this.cancelGarrisonTransfer()
      else if(type==='work-dispatch')this.returnWorkDispatch()
      else if(type==='work-config')this.modal='work-dispatch'
      else if(type==='formation-edit')this.returnFormationEditor()
      else if(type==='formation-detail'&&this.formationDetailFromVillage)this.openVillage(this.villageId)
      else if(type==='campaign-deploy'){if(this.deploymentRegionId)this.openRegion(this.deploymentRegionId);else this.open('campaign')}
      else if(['formation-merge','formation-detail'].includes(type))this.open('formation')
      else if(type==='farm')this.returnFromFarm()
      else if(type==='gathering')this.openRegion(this.regionId)
      else if(type==='village')this.openWorldMap()
      else if(type==='village-station'){if(this.villageStationFromMap)this.openWorldMap();else this.openVillage(this.villageId)}
      else if(type==='garrison-split')this.modal=this.garrisonSplitSource||'village'
      else if(type==='base-armory')this.returnToArmorySite()
      else if(type==='recruitment')this.returnToVillage()
      else if(type==='restart')this.open('settings')
      else this.modal=null
    },'light')
    if(['encounter','road-support','road-retreat'].includes(type)){this.drawEncounter()
    }else if(type==='raid'){this.drawRaidDetail()
    }else if(type==='region'){this.drawRegion()
    }else if(type==='transfer-picker'){this.drawTransferPicker()
    }else if(type==='garrison-transfer'){this.drawGarrisonTransfer()
    }else if(type==='march-control'){this.drawMarchControl()
    }else if(type==='march-reroute'){this.drawMarchReroute()
    }else if(type==='march-attack'){this.drawMarchAttack()
    }else if(type==='gathering'){this.drawGathering()
    }else if(type==='garrison-split'){this.drawGarrisonSplit()
    }else if(type==='work-dispatch'){this.drawWorkDispatch()
    }else if(type==='work-config'){this.drawWorkConfig()
    }else if(type==='village'){this.drawVillage()
    }else if(type==='village-station'){this.drawVillageStation()
    }else if(type==='formation'){
      this.drawFormation()
    }else if(type==='formation-list'){
      this.drawFormationList()
    }else if(type==='formation-merge'){
      this.drawFormationMerge()
    }else if(type==='formation-detail'){
      this.drawFormationChildren()
    }else if(type==='formation-edit'){
      this.drawFormationEditor()
    }else if(type==='battle-split'){
      this.drawBattleSplit()
    }else if(type==='campaign-deploy'){
      this.drawCampaignDeployment()
    }else if(type==='base'){this.drawBase()
    }else if(type==='farm'){this.drawFarm()
    }else if(type==='base-armory'){
      this.drawArmory()
    }else if(type==='recruitment'){
      this.drawRecruitment()
    }else if(type==='kitchen'){
      this.drawKitchen()
    }else if(type==='warehouse'||type==='shop'){
      const tabs=[['weapons','枪械区'],['ammo','弹药区'],['logistics','后勤区'],...(type==='warehouse'?[['dishes','熟食区'],['materials','材料区']]:[])]
      const step=type==='warehouse'?135:157,width=step-12
      tabs.forEach(([id,label],i)=>{
        this.button('tab-'+id,312+i*step,255,width,44,label,()=>{this.inventoryTab=id},this.inventoryTab===id?'accent':'light')
      })
      text(c,`金币 ${s.coins}`,1125,278,17,C.gold,600,'right')
      if(this.inventoryTab==='weapons'){this.drawWeapons(type);return}
      this.drawGoods(type)
    }else if(type==='army'){
      icon(c,'army',397,372,108,C.olive)
      text(c,s.name,510,346,30,C.ink,700)
      text(c,`部队兵力 ${number(s.troops)}    /    累计胜利 ${number(s.wins)}`,510,398,19,C.muted)
      this.button('rename',510,450,190,48,'修改名称',()=>this.rename(),'light')
    }else if(type==='tasks'){
      MISSIONS.forEach((m,i)=>{const y=270+i*112,done=s.claimed.includes(m.id),progress=missionProgress(s,m),ready=progress>=m.goal;icon(c,'tasks',345,y+40,30,C.olive);text(c,m.name,380,y+18,21,C.ink,700)
        const legacy=m.id==='hold'&&s.bestWave>=5&&s.recruitedTroops<m.goal
        text(c,legacy?'旧版坚守目标已完成，原奖励仍可领取':`${m.desc}  ${Math.min(progress,m.goal)} / ${m.goal}`,380,y+52,16,C.muted);text(c,`奖励 ${m.reward} 金币`,760,y+35,16,C.gold,600)
        this.button('claim-'+m.id,940,y+10,185,58,done?'已领取':ready?'领取奖励':'进行中',()=>{if(claim(s,m.id)){this.persist();this.notify(`获得 ${m.reward} 金币`)}else this.notify(done?'奖励已领取':'继续完成作战目标')},ready&&!done?'accent':'light');line(c,312,y+90,1125,y+90,C.line)})
    }else if(type==='settings'){
      this.drawSettings()
    }else if(type==='restart'){
      text(c,'确认后将覆盖当前存档，部队、物资和据点进度都会清空。',720,345,22,C.ink,700,'center')
      text(c,'新开局会重新生成敌军分布，并让你选择根据地。',720,390,17,C.muted,400,'center')
      this.button('cancel-restart',350,510,350,65,'取消',()=>this.open('settings'),'light')
      this.button('confirm-restart',740,510,350,65,'确认重新开始',()=>this.restartGame(),'gold')
    }else if(this.battle?.encounterId&&(type==='pause'||type==='retreat')){
      const e=s.encounters.find(e=>e.id===this.battle.encounterId)
      const haven=safeHaven(s,e)
      if(type==='pause'){
        text(c,'遭遇战已暂停',720,323,26,C.ink,700,'center')
        text(c,'切换为自动应战后，可以在战况播报中再次接管。',720,373,18,C.muted,500,'center')
        this.button('resume',486,420,468,55,'继续指挥',()=>{this.modal=null},'accent')
        this.button('road-handover',486,487,468,55,'自动应战 · 返回大地图',()=>this.leaveEncounter(),'active')
        this.button('leave',486,554,468,55,'撤出战斗',()=>this.open('retreat'),'light')
      }else{
        text(c,haven?'幸存部队将撤往'+haven.name+'，敌军残部继续行军。':'暂无安全的撤退地点。',720,374,21,C.ink,600,'center')
        this.button('cancel',350,510,350,65,'继续作战',()=>{this.modal=null},'light')
        if(haven)this.button('confirm-retreat',740,510,350,65,'确认撤退',()=>this.leaveEncounter(finishEncounter(s,e,true)),'dark')
      }
    }else if(type==='pause'){
      text(c,'部队正在等待你的下一道命令。',720,338,25,C.ink,600,'center');text(c,'离开战场会按当前战果结算。',720,393,17,C.muted,400,'center')
      this.button('resume',486,465,468,65,'继续战斗',()=>{this.modal=null},'accent');this.button('leave',486,548,468,60,'结束行动并结算',()=>this.open('retreat'),'light')
    }else if(type==='retreat'){
      const raid=this.battle.raidId
      text(c,raid&&!raidRepelled(this.battle)?'撤离后，存活的敌军会占领该据点。':'本次行动将结束，获得已击败敌军的战果奖励。',720,350,22,C.ink,600,'center');this.button('cancel',350,510,350,65,'继续作战',()=>{this.modal=null},'light');this.button('confirm-retreat',740,510,350,65,'结束并结算',()=>{this.battle.done=true;this.battle.won=!!raid&&raidRepelled(this.battle);this.finish()},'dark')
    }else if(type==='result'){
      const r=this.result,b=this.battle;icon(c,b.won?'flag':'shield',720,302,55,b.won?C.olive:C.gold)
      const recovered=weaponSupplyLabels(r.recoveredWeapons).join(' · '),actionsY=recovered?592:563
      const outcome=b.raidId?`${b.regionName} · ${b.won?'已击退敌袭':r.raid?.occupied?'失守，敌军已占领':'未能击退敌袭，已结算战损'}`:b.regionId&&b.won?`${b.regionName}已占领，幸存部队留驻。`:r.retreat?`已从${b.regionName}撤退，部队正撤往${r.retreat.target.name}。`:b.won?'阵地已控制，行动目标达成。':'本次行动已结束，请整备后再战。'
      text(c,outcome,720,362,26,C.ink,700,'center');text(c,`歼敌 ${r.kills}${b.units?' 人':''}${b.raidId?`    ·    我方出战 ${number(b.maxHp)} 人`:`    ·    第 ${r.wave} 波`}    ·    ${Math.floor(b.time)} 秒`,720,410,18,C.muted,400,'center')
      text(c,`+ ${r.coins} 金币`,720,469,28,C.gold,700,'center')
      if(b.units)text(c,`我方伤亡 ${number(r.lostTroops)} 人`,720,515,17,r.lostTroops?C.red:C.muted,600,'center')
      if(b.mode==='campaign'){
        const captured=capturedSuppliesLabel(r)
        text(c,captured?'缴获入库：'+captured:'本次无缴获',720,544,15,captured?C.olive:C.muted,600,'center')
        if(recovered)text(c,'打扫战场 · 回收己方武器 · '+recovered,720,570,15,C.olive,600,'center')
      }
      if(this.choosingBase===false&&this.save.baseVillageId===null){
        this.button('home',486,actionsY,468,65,'选择新的根据地中心',()=>this.home(),'accent')
        return
      }
      this.button('home',312,actionsY,280,65,'返回指挥部',()=>this.home(),'light')
      this.button('next',620,actionsY,505,65,b.raidId?'查看驻地':r.retreat?'查看撤退行军':b.regionId?'查看交战地区':b.won&&b.mode==='campaign'&&b.level<12?'进军下一关':'再次部署',()=>{
        if(b.raidId){
          const site=raidSite(b.raidSiteId)
          this.home()
          if(site?.type==='village')this.openVillage(site.id)
          else if(site)this.openRegion(site.id)
        }else if(r.retreat)this.home()
        else if(b.regionId)this.openRegion(b.regionId)
        else this.start(b.mode,b.mode==='campaign'&&b.won?Math.min(12,b.level+1):b.level)
      },'accent','arrow')
    }
  }
}
