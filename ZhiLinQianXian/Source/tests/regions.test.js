import {timeAt} from '../js/march-time.js'
import {loadLegacyUnit} from './legacy-formation.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {REGION_ZOOM,MAP_BASE,MAP_SITES,MAP_LOCAL_VILLAGES,ALL_VILLAGES,REGION_VILLAGES,MAP_FIELDS,MAP_REGIONS,MAP_CITIES,CITY_GARRISON_RANGES,OCCUPIABLE_SITES,MAP_ROADS,MAP_REGION_ROADS,MAP_BOUNDS,MAP_SIZE,mapLocation,fitCamera,focusCamera,mapToScreen,REGION_KINDS,MAP_TERRAIN_STYLES,MAP_FLAG_COLORS} from '../js/world-map.js'
import {LAYOUT_FIELDS,LAYOUT_REGIONS} from '../js/map-layout.js'
import {FORMATION_TYPES,BASE_RESERVE_ACTOR_ID,createNewGameSave,freshSave,normalizeSave,setFormation,mergeFormations,unmergeFormation,removeFormation,splitGarrisonUnit,formation,formationName,rejoinFormation,formationOccupancy,reinforcementCapacity,reinforceFormation,baseForces,isBaseGarrison,garrisonSite,chooseStartingBase} from '../js/state.js'
import {decomposeTroopsToFormations,buildEnemyUnitsByWeapons,buildEnemyUnitsByMix,enemyWeaponTierMix,isEnemyFormationListValid} from '../js/formation-types.js'
import {WEAPONS,weaponById} from '../js/weapons.js'
import {campaignDeployment} from '../js/campaign.js'
import {occupyRegion,recallRegion,repairCityGates,regionOwner,regionUnits,regionLocalUnits,regionDispatch,regionRecord,regionEnemyTroops} from '../js/regions.js'
import {stationTroops,recallGarrison,placeVillageFacility,transferArmory,controlledVillages,villageUnits,ARMORY_BUILD_COST} from '../js/villages.js'
import {MARCH_SPEED,startMarch,startGarrisonTransfer,startRecallMarch,advanceMarches,marchOrigin,marchPosition,marchRoute,roadMarch,routeLength} from '../js/marching.js'
import {populationRule,villagePopulation} from '../js/population.js'
import {farmTaskAt,formationActivity,startFarming} from '../js/base.js'
import {Game} from '../js/game.js'
import {startGathering,stopGathering} from '../js/gathering.js'
import {controlRegionGeometry,regionContains} from '../js/control-regions.js'
import {RAID_INTERVAL,RAID_RESPONSE_WINDOW,RAID_TRAVEL_SECONDS,RAID_COMBAT_SECONDS,ENEMY_OCCUPATION_INTERVAL,ENEMY_RECRUIT_INTERVAL,ENEMY_REINFORCE_INTERVAL,advanceRaids,advanceEnemyOccupation,advanceEnemyGrowth,enemyAlertStatus,raidSite,raidOrigin,raidOrigins,raidMarch,raidMarches,raidDeployment,raidLiveStatus,raidInCombatAt,makeRaidBattle,resolveRaidAutomatically,autoDefendRaid} from '../js/raids.js'
import {startProduction,recallFacility} from '../js/facilities.js'

const neutral=MAP_REGIONS.find(v=>!v.enemyTroops),enemy=MAP_REGIONS.find(v=>v.enemyTroops&&v.enemyTroops<=24)
function setup(){const s=freshSave();for(let i=0;i<6;i++)assert(setFormation(s,'squad',10).ok);s.cookedRice=100;return s}
function buildArmory(s,id){
  for(const [material,amount] of Object.entries(ARMORY_BUILD_COST))s.materials[material]+=amount
  assert(placeVillageFacility(s,'armory',id).ok)
}
const reachTarget=(s,alert)=>advanceRaids(s,alert.responseSeconds-RAID_COMBAT_SECONDS,()=>0)
function game(s=setup()){
  const g=Object.create(Game.prototype);Object.assign(g,{save:s,scene:'world-map',scale:1,ox:0,oy:0,buttons:[],modal:null,persist(){this.saved=structuredClone(this.save)},notify(message){this.message=message}})
  g.ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
  return g
}
const click=(g,id)=>{const button=g.buttons.find(b=>b.id===id);assert(button,id);button.fn()}
const drawModal=g=>{g.buttons=[];g.drawModal();for(const b of g.buttons)assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)}
const inputPoint=(g,x,y)=>({clientX:g.ox+x*g.scale,clientY:g.oy+y*g.scale})
const tap=(g,x,y)=>{const p=inputPoint(g,x,y);g.touch({touches:[p]});g.touchEnd({touches:[],changedTouches:[p]})}
const tapButton=(g,id)=>{const b=g.buttons.find(b=>b.id===id);assert(b,id);tap(g,b.x+b.w/2,b.y+b.h/2)}

test('新档随机改变敌占位置、现有守军和村民人口，保留可选根据地与城池编制下限',()=>{
  const seeded=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32}
  const a=createNewGameSave(seeded(1)),b=createNewGameSave(seeded(2))
  const occupied=(save,sites)=>sites.filter(site=>regionEnemyTroops(save,site.id)>0)
  assert.notDeepEqual(occupied(a,OCCUPIABLE_SITES),occupied(b,OCCUPIABLE_SITES))
  assert(occupied(a,OCCUPIABLE_SITES).some(site=>{
    const other=regionEnemyTroops(b,site.id)
    return other>0&&other!==regionEnemyTroops(a,site.id)
  }))
  assert.notDeepEqual(a.villagePopulation,b.villagePopulation)
  for(const save of [a,b]){
    assert.equal(save.baseVillageId,null)
    assert.equal(Object.keys(save.mapRegions).length,OCCUPIABLE_SITES.length)
    assert(MAP_LOCAL_VILLAGES.length-occupied(save,MAP_LOCAL_VILLAGES).length>=4)
    for(const type of Object.keys(REGION_KINDS)){
      const sites=OCCUPIABLE_SITES.filter(site=>site.type===type),guarded=occupied(save,sites)
      assert(guarded.length>0&&guarded.length<sites.length,type)
    }
    const cityBySize={small:[],medium:[],large:[]}
    for(const city of occupied(save,MAP_CITIES)){
      const enemies=regionRecord(save,city.id).enemies,range=CITY_GARRISON_RANGES[city.size]
      const total=regionEnemyTroops(save,city.id)
      assert(total>=range.min&&total<=range.max,`${city.name} 驻军 ${total} 应落在 ${range.min}–${range.max}`)
      assert(isEnemyFormationListValid(enemies),city.name)
      assert.deepEqual(new Set(enemies.map(u=>u.weapon)),new Set(['rifle','pistol','machinegun','mortar','sniper']),city.name)
      cityBySize[city.size].push(total)
    }
    if(cityBySize.small.length&&cityBySize.medium.length)assert(Math.max(...cityBySize.small)<Math.min(...cityBySize.medium),'中城池驻军应多于小城池')
    if(cityBySize.medium.length&&cityBySize.large.length)assert(Math.max(...cityBySize.medium)<Math.min(...cityBySize.large),'大城池（县）驻军应多于中城池')
    for(const village of ALL_VILLAGES){
      const {cap}=populationRule(village.id),population=villagePopulation(save,village.id)
      assert(population>=Math.ceil(cap*.7)&&population<=cap,village.name)
    }
  }
})

test('村庄与地区驻军可点转移驻地后在大地图选择，确认才出发，取消返回原驻地',()=>{
  const g=game(),s=g.save,destination=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  const drawMap=()=>{g.buttons=[];g.drawWorldMap()}
  assert(stationTroops(s,1,[1,2]).ok);g.openVillage(1);drawModal(g)
  const choose=source=>{
    assert(!g.buttons.some(b=>/^((village|region)-transfer-\d+)$/.test(b.id)))
    tapButton(g,source+'-transfer');assert.equal(g.modal,'transfer-picker');drawModal(g)
    tapButton(g,'transfer-unit-1');drawModal(g);tapButton(g,'transfer-next')
  }
  choose('village');assert.equal(g.modal,null);assert.deepEqual(s.garrisons[1],[1,2])
  drawMap();tapButton(g,'map-location-action');assert.equal(g.modal,'village');assert.equal(g.villageId,1)
  drawModal(g);choose('village')
  focusCamera(g.mapCamera,destination);drawMap();tapButton(g,'map-region-'+destination.id)
  assert.equal(g.modal,'garrison-transfer');assert.deepEqual(s.garrisons[1],[1,2]);drawModal(g)
  tapButton(g,'transfer-reselect');assert.equal(g.modal,null)
  drawMap();tapButton(g,'map-region-'+destination.id);drawModal(g);tapButton(g,'transfer-confirm')
  assert.equal(g.modal,null);assert.deepEqual(s.garrisons[1],[2]);assert.equal(s.marchingOrders[0].targetId,destination.id)
  g.updateMapMarches(10000);assert.equal(regionOwner(s,destination.id),'player')
  g.openRegion(destination.id);drawModal(g);choose('region')
  assert.equal(g.garrisonTransfer.originId,destination.id)
  focusCamera(g.mapCamera,MAP_SITES[1]);drawMap();tapButton(g,'map-site-2');drawModal(g);tapButton(g,'transfer-confirm')
  g.updateMapMarches(10000);assert.deepEqual(s.garrisons[2],[1])
})

test('城池驻军按级别批量转移，保留筛选前的选择，确认前不扣兵，未选待命分队留守',()=>{
  const s=freshSave(),g=game(s),city=MAP_CITIES[0]
  regionRecord(s,city.id).enemies=[]
  for(let i=0;i<2;i++)assert(loadLegacyUnit(s,'platoon',30).ok)
  assert(setFormation(s,'squad',10).ok)
  assert(occupyRegion(s,city.id,[1,2,3]).ok)
  assert(splitGarrisonUnit(s,1,'squad',10).ok)
  g.openRegion(city.id);drawModal(g)
  assert.equal(g.buttons.filter(b=>b.id==='region-transfer').length,1)
  assert(!g.buttons.some(b=>/^region-transfer-\d/.test(b.id)))
  tapButton(g,'region-transfer');drawModal(g)
  tapButton(g,'transfer-tier-platoon');drawModal(g)
  assert(g.buttons.some(b=>b.id==='transfer-unit-4'))
  tapButton(g,'transfer-all');drawModal(g)
  tapButton(g,'transfer-unit-4');drawModal(g)
  tapButton(g,'transfer-tier-squad');drawModal(g)
  assert.deepEqual(g.transferSelected,[1,2])
  tapButton(g,'transfer-next');g.selectGarrisonTransferTarget(1);drawModal(g)
  tapButton(g,'transfer-edit');drawModal(g)
  assert.deepEqual(g.transferSelected,[1,2]);assert.equal(s.marchingOrders.length,0)
  tapButton(g,'transfer-next');g.selectGarrisonTransferTarget(1);drawModal(g)
  tapButton(g,'transfer-confirm')
  assert.deepEqual(s.marchingOrders.map(o=>o.unitIds),[[1,2]])
  assert.deepEqual(regionUnits(s,city.id).map(u=>u.id),[3,4])
  const loaded=normalizeSave(s)
  advanceMarches(loaded,10000)
  assert.deepEqual(loaded.garrisons[1],[1,2])
  assert.deepEqual(regionLocalUnits(loaded,city.id).map(u=>u.id),[3,4])
  assert.equal(loaded.troops,s.troops)
})

test('驻地全选跳过正在采集的部队，确认时重验整批并支持改选',()=>{
  const s=setup(),g=game(s),site=MAP_REGIONS.find(p=>p.type==='mountain'&&!p.enemyTroops)
  assert(occupyRegion(s,site.id,[1,2,3]).ok)
  g.openRegion(site.id);drawModal(g)
  tapButton(g,'region-transfer');drawModal(g);tapButton(g,'transfer-all');drawModal(g)
  tapButton(g,'transfer-next');g.selectGarrisonTransferTarget(2)
  assert(startGathering(s,site.id,[2],'ore').ok)
  drawModal(g);tapButton(g,'transfer-confirm')
  assert.equal(s.marchingOrders.length,0)
  assert.equal(regionUnits(s,site.id).length,3)
  tapButton(g,'transfer-edit');drawModal(g)
  assert(!g.buttons.some(b=>b.id==='transfer-unit-2'))
  tapButton(g,'transfer-clear');drawModal(g);tapButton(g,'transfer-all');drawModal(g)
  assert.deepEqual(g.transferSelected,[1,3])
  tapButton(g,'transfer-next');g.selectGarrisonTransferTarget(2);drawModal(g);tapButton(g,'transfer-confirm')
  assert.deepEqual(s.marchingOrders[0].unitIds,[1,3])
  assert.equal(formationActivity(s,2),'gathering')
})

test('调整中心地区后，三倍地图边界和144个外围据点保留，全图道路连通',()=>{
  assert.deepEqual(MAP_SIZE,{w:13856,h:8228});assert.equal(MAP_BOUNDS.x,-5328);assert.equal(MAP_BOUNDS.y,-3164)
  assert.equal(MAP_BASE.x,1600);assert.equal(MAP_BASE.y,950);assert.equal(MAP_SITES.length,6)
  const outer=MAP_REGIONS.filter(v=>v.id.startsWith('region-outer-'))
  assert.equal(MAP_REGIONS.length,224);assert.equal(new Set(MAP_REGIONS.map(v=>v.id)).size,224)
  assert.equal(new Set(MAP_REGIONS.map(v=>v.name)).size,224)
  const newCounts={village:36,mountain:36,forest:34,river:32,city:6}
  for(const kind of Object.keys(REGION_KINDS))assert.equal(outer.filter(v=>v.type===kind).length,newCounts[kind])
  for(const v of outer)assert(v.x<-2400||v.x>5600||v.y<-1425||v.y>3325,v.name)
  for(const [key,name,x,y] of LAYOUT_REGIONS){
    const original=mapLocation('region-'+key)
    assert.deepEqual([original.name,original.x,original.y],[name,x,y])
  }
  assert.deepEqual(MAP_FIELDS.slice(0,LAYOUT_FIELDS.length).map(({x,y})=>[x,y]),LAYOUT_FIELDS)
  const right=MAP_BOUNDS.x+MAP_SIZE.w,bottom=MAP_BOUNDS.y+MAP_SIZE.h,roads=[...MAP_ROADS,...MAP_REGION_ROADS]
  for(const v of MAP_REGIONS){assert(v.x-150>=MAP_BOUNDS.x&&v.x+150<=right&&v.y-150>=MAP_BOUNDS.y&&v.y+150<=bottom,v.name);assert.equal(mapLocation(v.id),v);assert(roads.some(r=>r.from===v.id||r.to===v.id))}
  for(let i=0;i<MAP_REGIONS.length;i++)for(let j=i+1;j<MAP_REGIONS.length;j++){const a=MAP_REGIONS[i],b=MAP_REGIONS[j];assert(Math.hypot(a.x-b.x,a.y-b.y)>=360,a.name+'/'+b.name)}
  for(const road of MAP_REGION_ROADS){assert(mapLocation(road.from).id===road.from);assert(mapLocation(road.to).id===road.to)}
  const connected=new Set([MAP_BASE.roadId])
  for(const from of connected)for(const road of roads){
    if(road.from===from)connected.add(road.to)
    if(road.to===from)connected.add(road.from)
  }
  assert.equal(connected.size,MAP_REGIONS.length+MAP_LOCAL_VILLAGES.length)
  for(const site of outer)assert(marchRoute(site).length>2,site.name)
  for(const v of MAP_REGIONS.filter(v=>v.id.startsWith('region-far-')))assert(v.enemyTroops<=144)
})

test('旧地图存档保留驻军、占领记录和村民人数，新增据点加载固定初始状态',()=>{
  const s=setup(),village=REGION_VILLAGES.find(v=>!v.regionId.startsWith('region-outer-'))
  regionRecord(s,village.regionId).enemies=[]
  assert(occupyRegion(s,village.regionId,[1]).ok)
  assert(occupyRegion(s,neutral.id,[2]).ok)
  s.villagePopulation[village.id]=125
  for(const site of MAP_REGIONS.filter(v=>v.id.startsWith('region-outer-')))delete s.mapRegions[site.id]
  for(const site of REGION_VILLAGES.filter(v=>v.regionId.startsWith('region-outer-')))delete s.villagePopulation[site.id]

  const loaded=normalizeSave(s)
  assert.equal(regionEnemyTroops(loaded,village.regionId),0)
  assert.deepEqual(villageUnits(loaded,village.id).map(unit=>unit.id),[1])
  assert.deepEqual(regionUnits(loaded,neutral.id).map(unit=>unit.id),[2])
  assert.equal(villagePopulation(loaded,village.id),125)
  for(const site of MAP_REGIONS.filter(v=>v.id.startsWith('region-outer-'))){
    assert.equal(regionEnemyTroops(loaded,site.id),site.enemyTroops)
    if(site.villageId)assert.equal(villagePopulation(loaded,site.villageId),populationRule(site.villageId).cap)
  }
})

test('空地区可派多支无枪部队占领，驻防不复制兵力武器且与其他任务互斥',()=>{
  const s=setup();s.formations[0].weapons.rifle=0;const before=structuredClone(s)
  assert(occupyRegion(s,neutral.id,[1,2]).ok);assert.equal(regionOwner(s,neutral.id),'player');assert.equal(regionUnits(s,neutral.id).length,2)
  assert.equal(s.troops,before.troops);assert.deepEqual(s.weaponCounts,before.weaponCounts)
  assert.equal(formationActivity(s,1),'region');assert.equal(regionDispatch(s,enemy.id,[1]).ok,false)
  assert.equal(stationTroops(s,1,[1]).ok,false);assert.equal(startFarming(s,'help',0,'millet',[1]).ok,false);assert.equal(removeFormation(s,1),false)
  assert.equal(occupyRegion(s,neutral.id,[3,3]).ok,false)
  assert(recallRegion(s,neutral.id,1).ok);assert.equal(regionOwner(s,neutral.id),'player')
  assert(recallRegion(s,neutral.id,2).ok);assert.equal(regionOwner(s,neutral.id),'neutral');assert.equal(formationActivity(s,1),null)
})

test('合编部队及全部下属一起占领且不能重复派遣，存档刷新保留真实驻军与守敌',()=>{
  const s=setup(),parent=mergeFormations(s,[1,2,3]).unit
  assert(occupyRegion(s,neutral.id,[parent.id]).ok)
  for(const id of [parent.id,1,2,3])assert.equal(formationActivity(s,id),'region')
  assert.equal(regionDispatch(s,enemy.id,[1]).ok,false)
  const loaded=normalizeSave(structuredClone(s));assert.deepEqual(loaded,s)
  assert.equal(regionOwner(loaded,enemy.id),'enemy');assert.equal(regionEnemyTroops(loaded,enemy.id),enemy.enemyTroops)
  assert(recallRegion(loaded,neutral.id,parent.id).ok);assert.equal(formationActivity(loaded,1),null)
})

test('旧存档只初始化一次敌军，清空守军不因刷新复活，非法重复和跨任务驻军被清理',()=>{
  const raw=setup();delete raw.mapRegions
  const s=normalizeSave(raw);assert.equal(regionEnemyTroops(s,enemy.id),enemy.enemyTroops)
  regionRecord(s,enemy.id).enemies=[];assert.equal(regionEnemyTroops(normalizeSave(s),enemy.id),0)
  stationTroops(s,1,[1]);regionRecord(s,neutral.id).garrisonIds=[1,2,2,999]
  const other=MAP_REGIONS.find(v=>v.id!==neutral.id&&!v.enemyTroops);regionRecord(s,other.id).garrisonIds=[2,3]
  const restored=normalizeSave(s);assert.deepEqual(regionRecord(restored,neutral.id).garrisonIds,[2]);assert.deepEqual(regionRecord(restored,other.id).garrisonIds,[3])
})

test('敌占点需要进攻，无枪编制可出战，胜利后占领并缴获实际守军武器',()=>{
  const g=game(),s=g.save;assert.equal(occupyRegion(s,enemy.id,[1]).ok,false)
  s.formations[0].weapons.rifle=0
  assert.deepEqual(regionDispatch(s,enemy.id,[1]).units[0].groups,[{weapon:null,troops:10}])
  const before=s.weaponCounts.rifle,stage=s.stage;g.beginRegionBattle(enemy.id,[1,2,3]);const b=g.battle
  assert.equal(g.scene,'battle');assert.equal(b.goal,1);assert.equal(formationActivity(s,1),'battle')
  for(let i=0;i<100&&!b.done;i++){for(const e of b.enemies)e.hp=0;b.update(.5)}
  assert(b.done&&b.won);assert.equal(b.kills,enemy.enemyTroops);assert.equal(b.pending,0);assert.equal(b.regionEnemyQueue.length,0)
  g.finish();assert.equal(regionOwner(s,enemy.id),'player');assert.equal(regionUnits(s,enemy.id).length,3)
  assert.equal(s.stage,stage);assert.equal(s.weaponCounts.rifle,before+enemy.enemyTroops);assert.equal(g.result.region.occupied,true)
  assert.equal(g.result.capturedBullets,enemy.enemyTroops*2);assert.equal(s.bullets,g.result.capturedBullets)
  const snapshot=structuredClone(s);g.finish();assert.deepEqual(s,snapshot);assert.deepEqual(normalizeSave(s),s)
  const labels=[];g.ctx.fillText=t=>labels.push(String(t));drawModal(g)
  assert(labels.includes(enemy.name+' · 进攻战报')&&labels.includes('已占领据点'))
  assert(labels.includes('敌方守军  '+enemy.enemyTroops+' 人')&&labels.includes('歼敌率 100%'))
  assert(labels.includes('缴获军粮')&&labels.includes('+'+g.result.coins.toLocaleString()))
  assert(labels.includes('含缴获 '+g.result.captureCoins.toLocaleString()+' 金币'))
  assert(labels.includes(g.result.capturedBullets+' 发')&&labels.some(t=>t.includes('幸存部队已留驻')))
  assert(!g.buttons.some(b=>b.id==='raid-report-delete'||b.id==='close'))
  assert.deepEqual(s,snapshot)
  tapButton(g,'next');assert.equal(g.scene,'world-map');assert.equal(g.modal,enemy.villageId?'village':'region')
})

test('进攻失败保留剩余敌军，不获得占领；全灭扣兵扣枪且无轻重伤',()=>{
  const g=game();g.beginRegionBattle(enemy.id,[1]);const b=g.battle;b.update(1.1)
  assert.equal(b.enemies.length,1);const injured=b.enemies[0];injured.hp-=3
  b.units[0].hp=0;b.done=true;b.won=false;g.finish()
  assert.equal(regionOwner(g.save,enemy.id),'enemy');assert.equal(regionEnemyTroops(g.save,enemy.id),enemy.enemyTroops-3)
  assert.equal(regionUnits(g.save,enemy.id).length,0);assert.equal(g.save.troops,110);assert.equal(g.save.weaponCounts.rifle,110)
  assert.equal(g.result.lostTroops,10)
  const labels=[];g.ctx.fillText=t=>labels.push(String(t));drawModal(g)
  assert(labels.includes('进攻失败')&&labels.includes('幸存 0 人'))
  assert(labels.includes('我方出战部队全军覆没。')&&!labels.includes('缴获军粮'))
  tapButton(g,'home');assert.equal(g.scene,'world-map')
})

test('获胜驻防只保留真实余员和武器，不自动补满战损编制',()=>{
  const g=game();g.beginRegionBattle(enemy.id,[1]);const b=g.battle
  for(let i=0;i<100&&!b.done;i++){for(const e of b.enemies)e.hp=0;b.update(.5)}
  assert(b.won);b.units[0].hp=4;g.finish()
  const unit=regionUnits(g.save,enemy.id)[0];assert.equal(unit.troops,4);assert.equal(unit.weapons.rifle,4);assert.equal(g.save.troops,114)
  assert.equal(g.result.recoveredWeapons.rifle,6)
  const labels=[];g.ctx.fillText=t=>labels.push(String(t));drawModal(g)
  assert(labels.includes('幸存 4 人')&&labels.includes('伤亡率 60%'))
  assert(labels.includes('我方回收')&&labels.includes('6'))
  assert.equal(g.save.weaponCounts.rifle,120+enemy.enemyTroops)
  assert.deepEqual(normalizeSave(g.save),g.save)
})

test('全图可准确点击全部新点位，选择派遣数量、占领、撤军以及返回原村庄路径可用',()=>{
  const g=game();g.openWorldMap();fitCamera(g.mapCamera);g.buttons=[];g.drawWorldMap()
  const buttons=g.buttons.filter(b=>b.id.startsWith('map-region-'));assert.equal(buttons.length,MAP_REGIONS.length)
  const points=g.buttons.filter(b=>/^map-(region|site|field)-/.test(b.id))
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){const a=points[i],b=points[j];assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,a.id+'/'+b.id)}
  for(const site of MAP_REGIONS){const p=mapToScreen(g.mapCamera,site),b=buttons.find(b=>b.id==='map-region-'+site.id);assert(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);b.fn();assert.equal(g.regionId,site.id);assert.equal(g.modal,'region');drawModal(g);click(g,'close')}
  g.openRegion(neutral.id);drawModal(g);click(g,'region-dispatch');assert.equal(g.deploymentRegionId,neutral.id);drawModal(g)
  click(g,'deployment-unit-1');drawModal(g);click(g,'deployment-confirm');assert.equal(regionOwner(g.save,neutral.id),'neutral');g.updateMapMarches(10000);g.openRegion(neutral.id);assert.equal(regionOwner(g.save,neutral.id),'player');assert.equal(g.modal,'region')
  drawModal(g);click(g,'region-recall-1');assert.equal(regionOwner(g.save,neutral.id),'neutral')
  g.openRegionDeployment(enemy.id);drawModal(g);click(g,'close');assert.equal(g.modal,'region');assert.equal(g.regionId,enemy.id)
  g.openCampaignDeployment(1);assert.equal(g.deploymentRegionId,null)
})

test('新驻防点位纳入红色地区，敌占和未驻防地形会阻止跨点合并',()=>{
  const g=game();occupyRegion(g.save,neutral.id,[1]);g.openWorldMap();fitCamera(g.mapCamera);g.buttons=[];g.drawWorldMap()
  const geometry=controlRegionGeometry([MAP_BASE,neutral]);assert(geometry.polygons.some(p=>regionContains(p,neutral)))
  assert.equal(geometry.polygons.some(p=>regionContains(p,enemy)),false)
  assert(recallRegion(g.save,neutral.id,1).ok);g.buttons=[];g.drawWorldMap()
  assert.equal(regionOwner(g.save,neutral.id),'neutral')
})

test('所有新点位经真实按下/松开路径优先弹出地区情报窗口，点击选择部队进入派遣，地图拖动不会误触',()=>{
  for(const scale of [.5,1,1.4]){
    const g=game();g.scale=scale;g.ox=12;g.oy=7;g.openWorldMap();fitCamera(g.mapCamera)
    g.buttons=[];g.drawWorldMap()
    for(const site of MAP_REGIONS){
      g.openWorldMap();g.buttons=[];g.drawWorldMap();const p=mapToScreen(g.mapCamera,site)
      tap(g,p.x,p.y);assert.equal(g.modal,'region',site.name);assert.equal(g.regionId,site.id)
      drawModal(g);assert(g.buttons.some(b=>b.id==='region-dispatch'))
      tapButton(g,'region-dispatch');assert.equal(g.modal,'campaign-deploy',site.name);assert.equal(g.deploymentRegionId,site.id)
      drawModal(g);assert(g.buttons.some(b=>b.id==='deployment-confirm'))
    }
    g.openWorldMap();focusCamera(g.mapCamera,enemy);g.buttons=[];g.drawWorldMap();const p=mapToScreen(g.mapCamera,enemy)
    g.touch({touches:[inputPoint(g,p.x,p.y)]});g.touchMove({touches:[inputPoint(g,p.x+40,p.y+30)]});g.touchEnd({touches:[],changedTouches:[inputPoint(g,p.x+40,p.y+30)]})
    assert.equal(g.modal,null)
  }
})

test('原生点击可先看地区情报再选人数、确认占领、管理驻军；敌占点确认进入战斗',()=>{
  const g=game();g.openWorldMap();fitCamera(g.mapCamera);g.buttons=[];g.drawWorldMap();let p=mapToScreen(g.mapCamera,neutral)
  tap(g,p.x,p.y);assert.equal(g.modal,'region');drawModal(g);tapButton(g,'region-dispatch');assert.equal(g.modal,'campaign-deploy');drawModal(g)
  tapButton(g,'deployment-unit-1');tapButton(g,'deployment-unit-2');drawModal(g)
  assert.equal(g.deploymentIds.length,2);tapButton(g,'deployment-confirm');assert.equal(g.save.marchingOrders.length,1);g.updateMapMarches(10000);assert.equal(regionUnits(g.save,neutral.id).reduce((sum,u)=>sum+u.troops,0),20)
  g.openWorldMap();g.buttons=[];g.drawWorldMap();p=mapToScreen(g.mapCamera,neutral);tap(g,p.x,p.y);assert.equal(g.modal,'region')
  drawModal(g);tapButton(g,'region-recall-1');drawModal(g);tapButton(g,'region-recall-2')
  assert.equal(g.save.marchingOrders.length,2);g.updateMapMarches(10000);assert.equal(g.save.marchingOrders.length,0)
  g.openWorldMap();fitCamera(g.mapCamera);g.buttons=[];g.drawWorldMap();p=mapToScreen(g.mapCamera,enemy);tap(g,p.x,p.y);assert.equal(g.modal,'region');drawModal(g);tapButton(g,'region-dispatch');drawModal(g);tapButton(g,'deployment-unit-1');drawModal(g);tapButton(g,'deployment-confirm');g.updateMapMarches(10000)
  assert.equal(g.scene,'battle');assert.equal(g.battle.regionId,enemy.id);assert.equal(g.modal,null)
})

test('十座城池相距至少2950单位，守军为团级以上真实编制，战损和旧档迁移保留',()=>{
  const s=setup();assert.equal(MAP_CITIES.length,10)
  for(let i=0;i<MAP_CITIES.length;i++)for(let j=i+1;j<MAP_CITIES.length;j++)assert(Math.hypot(MAP_CITIES[i].x-MAP_CITIES[j].x,MAP_CITIES[i].y-MAP_CITIES[j].y)>=2950)
  for(const city of MAP_CITIES){
    const record=regionRecord(s,city.id);assert.equal(regionOwner(s,city.id),'enemy');assert.equal(regionEnemyTroops(s,city.id),city.enemyTroops)
    assert(city.enemyTroops>=1500);assert(isEnemyFormationListValid(record.enemies),city.name)
    const byWeapon=w=>record.enemies.filter(u=>u.weapon===w).reduce((n,u)=>n+u.troops,0)
    assert(byWeapon('sniper')>0&&byWeapon('sniper')<byWeapon('mortar')&&byWeapon('mortar')<byWeapon('machinegun')&&byWeapon('machinegun')<byWeapon('rifle'),city.name)
  }
  const old=structuredClone(s);for(const city of MAP_CITIES)delete old.mapRegions[city.id]
  const restored=normalizeSave(old);for(const city of MAP_CITIES)assert.equal(regionEnemyTroops(restored,city.id),city.enemyTroops)
  const g=game(restored),city=MAP_CITIES[0];g.beginRegionBattle(city.id,[1]);g.battle.update(1.1)
  assert.equal(g.battle.enemies.reduce((sum,e)=>sum+e.maxHp,0),city.enemyTroops)
  for(const [smaller,bigger] of [['small','medium'],['medium','large']]){
    assert(Math.max(...MAP_CITIES.filter(c=>c.size===smaller).map(c=>c.enemyTroops))<Math.min(...MAP_CITIES.filter(c=>c.size===bigger).map(c=>c.enemyTroops)))
  }
  let remain=600
  for(const e of g.battle.enemies){const keep=Math.min(e.maxHp,remain);e.hp=keep;remain-=keep}
  g.battle.done=true;g.battle.won=false;g.finish()
  const loaded=normalizeSave(g.save);assert.equal(regionEnemyTroops(loaded,city.id),600);assert(regionRecord(loaded,city.id).enemies.length>0)
  regionRecord(loaded,city.id).enemies=[];assert.equal(regionEnemyTroops(normalizeSave(loaded),city.id),0)
})

test('村庄名牌按名称、规模、村民和敌军分行居中，最下方仍能点击',()=>{
  const g=game(),site=MAP_REGIONS.find(v=>v.name==='鱼塘村'),labels=[]
  g.save.villagePopulation[site.villageId]=192
  regionRecord(g.save,site.id).enemies=[{name:'敌排',troops:67,weapon:'rifle'}]
  g.ctx.fillText=(value,x,y)=>labels.push({value,x,y})
  g.openWorldMap();focusCamera(g.mapCamera,site);g.drawWorldMap()
  const index=labels.findIndex(row=>row.value===site.name)
  assert(index>=0)
  const rows=labels.slice(index,index+5)
  assert.deepEqual(rows.map(row=>row.value),[site.name,populationRule(site.villageId).name,'村民 192人','敌军 67人','排级 · 敌排'])
  assert(rows.every((row,i)=>row.x===rows[0].x&&(!i||row.y>rows[i-1].y)))
  const p=mapToScreen(g.mapCamera,site)
  tap(g,p.x,p.y+rows[4].y*g.mapCamera.zoom/REGION_ZOOM)
  assert.equal(g.modal,'region');assert.equal(g.regionId,site.id)
  drawModal(g);tapButton(g,'region-dispatch')
  assert.equal(g.deploymentRegionId,site.id)
})

test('名牌错开田地后，点名牌和田地仍分别打开对应面板',()=>{
  const g=game(),site=MAP_REGIONS.find(v=>v.name==='海口村')
  const field=MAP_FIELDS.find(f=>f.villageId===site.villageId)
  regionRecord(g.save,site.id).enemies=[]
  assert(occupyRegion(g.save,site.id,[1]).ok)
  g.openWorldMap();focusCamera(g.mapCamera,site);g.drawWorldMap()
  const label=g.buttons.find(b=>b.id==='map-region-'+site.id).plateHit
  const farm=g.buttons.find(b=>b.id==='map-field-'+field.id)
  assert(label&&farm)
  assert(label.x+label.w<farm.x||farm.x+farm.w<label.x)
  tap(g,label.x+label.w/2,label.y+label.h-5);assert.equal(g.modal,'village')
  g.openWorldMap();g.buttons=[];g.drawWorldMap()
  tapButton(g,farm.id);assert.equal(g.modal,'farm')
})

test('城池地图标注分行显示城内人口和驻军',()=>{
  const g=game(),s=g.save,city=MAP_CITIES[0],record=regionRecord(s,city.id),labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  g.openWorldMap()
  focusCamera(g.mapCamera,city)
  const cityLabels=(count=4)=>{
    labels.length=0;g.buttons=[];g.drawWorldMap()
    const index=labels.indexOf(city.name)
    assert(index>=0)
    return labels.slice(index+1,index+1+count)
  }
  record.enemies=[{name:'敌1团',type:'regiment',weapon:'rifle',troops:1234}]
  s.villagePopulation[city.id]=350
  assert.deepEqual(cityLabels(4),['小城池','人口 350人',`敌军 ${(1234).toLocaleString()}人`,'营级 · 敌1团'])
  record.enemies=[{name:'敌1营',type:'battalion',weapon:'rifle',troops:790}]
  assert.deepEqual(cityLabels(4),['小城池','人口 350人','敌军 790人','营级 · 敌1营'])
  record.enemies=[]
  assert(occupyRegion(s,city.id,[1,2]).ok)
  assert.deepEqual(cityLabels(3),['小城池','人口 350人','驻军 20人'])
  s.villagePopulation[city.id]=345
  assert(recallRegion(s,city.id,1).ok)
  assert.deepEqual(cityLabels(3),['小城池','人口 345人','驻军 10人'])
  assert(recallRegion(s,city.id,2).ok)
  assert.deepEqual(cityLabels(3),['小城池','人口 345人','无驻军'])
})

test('地形颜色固定，原六村和外围村庄全黄；归属只用红蓝旗区分且随占领撤军更新',()=>{
  const g=game(),labels=new Map(),fills=[]
  g.ctx.fillText=value=>labels.set(String(value),g.ctx.fillStyle);g.ctx.fill=()=>fills.push(g.ctx.fillStyle)
  const render=()=>{labels.clear();fills.length=0;g.buttons=[];g.drawWorldMap()}
  g.openWorldMap();fitCamera(g.mapCamera);render()
  for(const site of [...MAP_SITES,...MAP_REGIONS])assert.equal(labels.get(site.name),MAP_TERRAIN_STYLES[site.type].color,site.name)
  const count=color=>fills.filter(value=>value===color).length,enemyCount=MAP_REGIONS.filter(site=>site.enemyTroops>0).length
  assert.equal(count(MAP_FLAG_COLORS.player),1);assert.equal(count(MAP_FLAG_COLORS.enemy),enemyCount)
  assert(stationTroops(g.save,1,[1]).ok);assert(occupyRegion(g.save,neutral.id,[2]).ok);render();assert.equal(count(MAP_FLAG_COLORS.player),3)
  assert.equal(labels.get(neutral.name),MAP_TERRAIN_STYLES[neutral.type].color)
  regionRecord(g.save,enemy.id).enemies=[];assert(occupyRegion(g.save,enemy.id,[3]).ok);render()
  assert.equal(count(MAP_FLAG_COLORS.enemy),enemyCount-1);assert.equal(count(MAP_FLAG_COLORS.player),4);assert.equal(labels.get(enemy.name),MAP_TERRAIN_STYLES[enemy.type].color)
  assert(recallRegion(g.save,enemy.id,3).ok);render();assert.equal(count(MAP_FLAG_COLORS.player),3)
  assert.deepEqual(normalizeSave(g.save),g.save)
})

test('所有村庄各有1块田地及规模/人数，占领外围村庄后可进入完整村庄管理、种田和设厂',()=>{
  const g=game(),s=g.save
  assert.equal(ALL_VILLAGES.length,MAP_LOCAL_VILLAGES.length+REGION_VILLAGES.length)
  for(const v of ALL_VILLAGES){
    assert.equal(MAP_FIELDS.filter(f=>f.villageId===v.id).length,1,v.name)
    assert(populationRule(v.id),v.name);assert(villagePopulation(s,v.id)>0,v.name)
  }
  const rv=REGION_VILLAGES.find(v=>v.regionId.startsWith('region-outer-')&&!mapLocation(v.regionId).enemyTroops),rf=MAP_FIELDS.find(f=>f.villageId===rv.id)
  assert.equal(controlledVillages(s).some(v=>v.id===rv.id),false)
  g.openMapField(rf.id);assert.equal(g.modal,null);assert(g.message.includes('需要先占领'))
  g.openWorldMap();fitCamera(g.mapCamera);g.buttons=[];g.drawWorldMap()
  const p=mapToScreen(g.mapCamera,rv);tap(g,p.x,p.y);assert.equal(g.modal,'region')
  drawModal(g);tapButton(g,'region-dispatch');assert.equal(g.modal,'campaign-deploy')
  drawModal(g);tapButton(g,'deployment-unit-1');drawModal(g);tapButton(g,'deployment-confirm')
  g.updateMapMarches(10000);g.openRegion(rv.regionId);assert.equal(regionOwner(s,rv.regionId),'player');assert.equal(g.modal,'village');assert.equal(g.villageId,rv.id)
  assert(controlledVillages(s).some(v=>v.id===rv.id))
  drawModal(g);g.openMapField(rf.id);assert.equal(g.modal,'farm');assert.equal(g.farmFieldId,rf.id)
  assert(startFarming(s,'help',10,rf.crop,[1],rf.id).ok)
  buildArmory(s,rv.id);assert.equal(s.facilityVillages.armory,rv.id)
  assert(occupyRegion(s,rv.regionId,[2]).ok)
  assert.deepEqual(normalizeSave(structuredClone(s)),s)
})

test('只有被驻军村庄的田地显示点击派兵，未占领或未驻军村庄田地不显示点击派兵',()=>{
  const g=game(),labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  g.openWorldMap();fitCamera(g.mapCamera);g.buttons=[];g.drawWorldMap()
  assert.equal(labels.includes('点击派兵'),false)
  assert(stationTroops(g.save,1,[1]).ok)
  labels.length=0;g.buttons=[];g.drawWorldMap()
  assert.equal(labels.filter(v=>v==='点击派兵').length,1)
})

test('驻军可分出低于当前编制的独立部队去执行其他任务，且地图驻军介绍显示当前人数',()=>{
  const s=freshSave();s.troops=100;s.weaponCounts.rifle=100;s.cookedRice=100
  assert(loadLegacyUnit(s,'company',100).ok)
  assert(stationTroops(s,1,[1]).ok)
  const g=game(s),labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  g.openWorldMap();g.buttons=[];g.drawWorldMap()
  assert(labels.includes('1连 100人'))
  g.openVillage(1);drawModal(g);click(g,'village-split-1');assert.equal(g.modal,'garrison-split')
  drawModal(g);click(g,'gsplit-type-platoon');drawModal(g);click(g,'gsplit-preset-40');drawModal(g);click(g,'gsplit-confirm')
  assert.equal(g.modal,'village');assert.equal(s.formations.find(u=>u.id===1).troops,60)
  const split=s.formations.find(u=>u.id!==1);assert.equal(split.type,'platoon');assert.equal(split.troops,40);assert.equal(split.weapons.rifle,40)
  const nonVillageNeutral=MAP_REGIONS.find(v=>!v.enemyTroops&&v.type!=='village')
  assert.equal(formationActivity(s,split.id),null);assert(occupyRegion(s,nonVillageNeutral.id,[split.id]).ok)
  g.openRegion(nonVillageNeutral.id);drawModal(g);click(g,'region-split-'+split.id);assert.equal(g.modal,'garrison-split')
  drawModal(g);click(g,'gsplit-type-squad');drawModal(g);click(g,'gsplit-confirm')
  assert.equal(s.formations.find(u=>u.id===split.id).troops,30)
  assert.deepEqual(normalizeSave(structuredClone(s)),s)
})

test('在派遣名单分出新部队后回到原名单，在上级下面自动选中新部队',()=>{
  const s=freshSave();s.troops=100;s.weaponCounts.rifle=100;s.cookedRice=100
  assert(loadLegacyUnit(s,'company',100).ok);assert(stationTroops(s,1,[1]).ok)
  const g=game(s)
  g.openRegionDeployment(enemy.id);drawModal(g);click(g,'deployment-unit-1');click(g,'deployment-split-1');assert.equal(g.modal,'garrison-split')
  drawModal(g);click(g,'gsplit-type-platoon');drawModal(g);click(g,'gsplit-preset-40');drawModal(g);click(g,'gsplit-confirm')
  assert.equal(g.modal,'campaign-deploy');assert.equal(g.deploymentIds.length,1)
  drawModal(g);assert(g.buttons.some(b=>b.id==='deployment-unit-'+g.deploymentIds[0]));click(g,'deployment-confirm');g.updateMapMarches(10000);assert.equal(g.scene,'battle');assert.equal(g.battle.units[0].hp,40)
})

test('攻打敌占据点时可选驻村整团，从原驻地出发行军并带上合编下属',()=>{
  const s=freshSave(),g=game(s),origin=MAP_SITES[0]
  s.troops=1210;s.weaponCounts.rifle=1210
  for(let i=0;i<3;i++)assert(loadLegacyUnit(s,'battalion',400).ok)
  const regiment=mergeFormations(s,[1,2,3]).unit
  assert(setFormation(s,'squad',10).ok)
  const guard=s.formations.find(unit=>unit.type==='squad')
  assert(stationTroops(s,origin.id,[regiment.id,guard.id]).ok)
  g.openRegionDeployment(enemy.id);drawModal(g);click(g,'deployment-tier-regiment');drawModal(g)
  assert(g.buttons.some(button=>button.id==='deployment-split-'+regiment.id))
  click(g,'deployment-unit-'+regiment.id);drawModal(g)
  assert.deepEqual(g.deploymentIds,[regiment.id]);assert.equal(s.marchingOrders.length,0)
  click(g,'deployment-confirm')
  assert.deepEqual(s.garrisons[origin.id],[guard.id]);assert.equal(s.troops,1210)
  assert.equal(regionOwner(s,enemy.id),'enemy');assert.equal(g.scene,'world-map')
  assert.deepEqual(marchPosition(s.marchingOrders[0]),{x:origin.x,y:origin.y})
  assert.deepEqual(s.marchingOrders[0].unitIds,[regiment.id]);assert.deepEqual(normalizeSave(s),s)
  for(const id of regiment.children)assert.equal(formationActivity(s,id),'march')
  g.updateMapMarches(10000);assert.equal(g.scene,'battle')
  assert.equal(g.battle.units.length,1);assert.equal(g.battle.units[0].hp,1200)
  for(const id of regiment.children)assert.equal(formationActivity(s,id),'battle')
})

test('调入与出战把分出部队缩进排在上级下，显示不可派的原因并在滚动时保留选择',()=>{
  const s=freshSave(),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  const forest=MAP_REGIONS.find(site=>site.type==='forest'&&!site.enemyTroops)
  assert(loadLegacyUnit(s,'platoon',25).ok);assert(stationTroops(s,1,[1]).ok)
  assert(setFormation(s,'squad',10).ok);assert(occupyRegion(s,mountain.id,[2]).ok);assert(startGathering(s,mountain.id,[2],'ore').ok)
  for(let i=0;i<4;i++)assert(setFormation(s,'squad',10).ok)
  assert(setFormation(s,'squad',10,null,{}).ok)
  assert(splitGarrisonUnit(s,1,'squad',10).ok)
  assert(occupyRegion(s,forest.id,[8]).ok);assert(startGathering(s,forest.id,[8],'grass').ok)
  const g=game(s),labels=[]
  g.ctx.fillText=(value,x,y)=>labels.push({value:String(value),x,y})
  const ids=()=>g.buttons.map(b=>b.id)
  for(const prefix of ['deployment','station']){
    if(prefix==='deployment')g.openRegionDeployment(enemy.id);else g.openVillageStation(2,true)
    labels.length=0;drawModal(g)
    const parent=labels.find(label=>label.value==='1排'),child=labels.find(label=>label.value==='1排-1班')
    assert(parent&&child);assert(child.x>parent.x);assert.equal(child.y-parent.y,53)
    assert(!ids().some(id=>id.startsWith(prefix+'-tab-')));assert(ids().includes(`${prefix}-split-1`))
    assert(labels.some(label=>label.value===`${mountain.name} · 采集矿石`));assert(!ids().includes(`${prefix}-unit-2`))
    assert(labels.some(label=>label.y===child.y&&label.value===`${forest.name} · 采集干草`));assert(!ids().includes(`${prefix}-unit-8`))
    click(g,`${prefix}-unit-3`);g.scrollRoster(g.rosterScroll.max);labels.length=0;drawModal(g)
    assert.equal(labels.some(label=>label.value==='待命 · 仅近战'),prefix==='deployment')
    assert(ids().includes(`${prefix}-unit-7`))
    assert(labels.some(label=>label.value==='已选 1 支 · 10 人'))
    assert.deepEqual(prefix==='deployment'?g.deploymentIds:g.stationSelected,[3])
  }
  g.scrollRoster(0);drawModal(g);click(g,'station-split-1');drawModal(g);click(g,'gsplit-confirm');drawModal(g)
  assert.equal(g.stationScroll,0);assert.deepEqual(g.stationSelected,[3,9]);assert(ids().includes('station-unit-9'))
})

test('派遣列表能逐级折叠、滚轮和拖动滚动，并保留隐藏部队的勾选',()=>{
  const s=freshSave(),g=game(s)
  s.troops=510;s.weaponCounts.rifle=510
  assert(setFormation(s,'battalion',450).ok);assert(stationTroops(s,1,[1]).ok)
  const company=splitGarrisonUnit(s,1,'company',120).unit
  assert(stationTroops(s,1,[company.id]).ok)
  const platoon=splitGarrisonUnit(s,company.id,'platoon',35).unit
  for(let i=0;i<6;i++)assert(setFormation(s,'squad',10).ok)

  const companyToggle='deployment-collapse-'+company.id,platoonRow='deployment-unit-'+platoon.id
  const button=id=>g.buttons.find(b=>b.id===id)
  g.openRegionDeployment(enemy.id);drawModal(g)
  tap(g,button(platoonRow).x+23,button(platoonRow).y+21);drawModal(g)
  tapButton(g,companyToggle);drawModal(g)
  assert(!button(platoonRow));assert.deepEqual(g.deploymentIds,[platoon.id])
  tapButton(g,'deployment-collapse-1');drawModal(g);assert(!button(companyToggle))
  tapButton(g,'deployment-collapse-1');drawModal(g);assert(button(companyToggle));assert(!button(platoonRow))
  tapButton(g,companyToggle);drawModal(g);assert(button(platoonRow))

  const wheel=inputPoint(g,800,445)
  assert(g.mouseWheel({...wheel,deltaY:200,deltaMode:0}));drawModal(g)
  assert(g.deploymentScroll>0);assert(!button('deployment-collapse-1'))
  assert(g.mouseWheel({...wheel,deltaY:-1000,deltaMode:0}));drawModal(g)
  assert.equal(g.deploymentScroll,0)
  const row=button(platoonRow),start=inputPoint(g,row.x+23,row.y+21),end=inputPoint(g,row.x+23,row.y-104)
  g.touch({touches:[start]});g.touchMove({touches:[end]});g.touchEnd({touches:[],changedTouches:[end]})
  assert(g.deploymentScroll>0);assert.deepEqual(g.deploymentIds,[platoon.id])
})

test('调军筛选按上级级别保留分队层级，换级别不清空选择',()=>{
  const s=freshSave(),g=game(s),labels=[]
  g.ctx.fillText=(value,x,y)=>labels.push({value:String(value),x,y})
  const draw=()=>{labels.length=0;drawModal(g)}
  assert(setFormation(s,'squad',10).ok);assert(setFormation(s,'platoon',35).ok);assert(setFormation(s,'squad',10).ok)
  assert(stationTroops(s,1,[2]).ok)
  const branch=splitGarrisonUnit(s,2,'squad',10).unit
  for(const prefix of ['deployment','station']){
    if(prefix==='deployment')g.openRegionDeployment(enemy.id);else g.openVillageStation(2,true)
    draw();click(g,prefix+'-tier-squad');draw()
    assert(labels.some(label=>label.value==='1班'));assert(!labels.some(label=>label.value==='1排-1班'))
    click(g,prefix+'-unit-1');click(g,prefix+'-tier-platoon');draw()
    const parent=labels.find(label=>label.value==='1排'),child=labels.find(label=>label.value==='1排-1班')
    assert(parent&&child&&child.x>parent.x&&child.y>parent.y)
    assert(!g.buttons.some(button=>button.id===prefix+'-unit-3'))
    if(prefix==='deployment')click(g,'deployment-all')
    else click(g,'station-unit-'+branch.id)
    click(g,prefix+'-tier-division');draw();assert(labels.some(label=>label.value==='暂无此级别的部队'))
    if(prefix==='deployment'){
      assert(labels.some(label=>label.value==='已选 3 支 · 45 人'))
      assert.deepEqual(g.deploymentIds,[1,2,branch.id])
    }else{
      assert(labels.some(label=>label.value==='已选 2 支 · 20 人'))
      assert.deepEqual(g.stationSelected,[1,branch.id])
    }
  }
  click(g,'station-confirm')
  assert.deepEqual(s.marchingOrders.flatMap(order=>order.unitIds),[1,branch.id])
})

test('分类部队按编制级别对齐，可滚动浏览，折叠上级只隐藏其直属或间接下属',()=>{
  const s=freshSave(),g=game(s);s.troops=1800
  assert(setFormation(s,'battalion',450).ok);assert(stationTroops(s,1,[1]).ok)
  const company=splitGarrisonUnit(s,1,'company',120).unit
  assert(stationTroops(s,1,[company.id]).ok)
  const platoon=splitGarrisonUnit(s,company.id,'platoon',35).unit
  const directPlatoon=splitGarrisonUnit(s,1,'platoon',35).unit
  for(let i=0;i<3;i++)assert(setFormation(s,'battalion',450).ok)
  const last=s.formations.find(unit=>unit.type==='battalion'&&unit.number===4)
  const button=id=>g.buttons.find(b=>b.id===id)
  const childRow='formation-view-'+platoon.id,childToggle='formation-collapse-'+company.id
  const directRow='formation-view-'+directPlatoon.id,lastRow='formation-view-'+last.id
  const left=new Map()
  g.ctx.fillText=(label,x)=>left.set(String(label),x)

  g.openFormationList('battalion');drawModal(g)
  assert(button(childRow)&&button(directRow));assert(!button(lastRow));assert(!button('formation-next'))
  assert.equal(left.get('1营-1排'),left.get('1营-1连-1排'))
  assert(left.get('1营-1排')>left.get('1营-1连'))
  tapButton(g,childToggle);drawModal(g);assert(!button(childRow)&&button(directRow))
  tapButton(g,'formation-collapse-1');drawModal(g);assert(!button(childToggle)&&!button(directRow));assert(button(lastRow))
  tapButton(g,lastRow);assert.equal(g.formationDetailId,last.id);drawModal(g)
  tapButton(g,'children-back');drawModal(g)
  assert(button(lastRow)&&!button(childToggle))
  tapButton(g,'formation-collapse-1');drawModal(g);assert(button(childToggle)&&!button(childRow))
  tapButton(g,childToggle);drawModal(g);assert(button(childRow))

  const wheel=inputPoint(g,800,445)
  assert(g.mouseWheel({...wheel,deltaY:200,deltaMode:0}));drawModal(g)
  assert.equal(g.formationListScroll,g.rosterScroll.max);assert(button(lastRow))
  assert(g.mouseWheel({...wheel,deltaY:-200,deltaMode:0}));drawModal(g)
  assert.equal(g.formationListScroll,0)
  const swipe=(x,y,delta)=>{
    const start=inputPoint(g,x,y),end=inputPoint(g,x,y+delta)
    g.touch({touches:[start]});g.touchMove({touches:[end]});g.touchEnd({touches:[],changedTouches:[end]})
  }
  const first=button('formation-view-1')
  swipe(first.x+30,first.y+10,-120);drawModal(g)
  assert.equal(g.modal,'formation-list');assert(button(lastRow))
  g.scrollRoster(0);drawModal(g)
  const {view,thumbHeight}=g.rosterScroll
  swipe(view.x+view.w-3,view.y+20,view.h-thumbHeight+1);drawModal(g)
  assert(button(lastRow));assert.equal(g.formationListScroll,g.rosterScroll.max)
})

test('地区驻防及各任务名单统一显示分出关系并支持滚动，不再使用上下页按钮',()=>{
  const s=freshSave(),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops),g=game(s),labels=[]
  g.ctx.fillText=(value,x,y)=>labels.push({value:String(value),x,y})
  const draw=()=>{labels.length=0;drawModal(g)}
  const parentLabel=()=>labels.find(label=>/^(☐ |☑ )?1排$/.test(label.value))
  const childLabel=()=>labels.find(label=>/^(☐ |☑ )?1排-1班$/.test(label.value))
  const assertHierarchy=()=>{
    const parent=parentLabel(),child=childLabel()
    assert(parent&&child,g.modal);assert(child.x>parent.x&&child.y>parent.y,g.modal)
    return child
  }
  for(let i=0;i<5;i++)assert(setFormation(s,'squad',10).ok)
  assert(loadLegacyUnit(s,'platoon',25).ok);assert(occupyRegion(s,mountain.id,[1,2,3,4,5,6]).ok)
  const child=splitGarrisonUnit(s,6,'squad',10).unit
  assert(occupyRegion(s,mountain.id,[child.id]).ok)
  g.openRegion(mountain.id);draw();assertHierarchy()
  assert(!labels.some(label=>label.value==='5班'))
  assert(!g.buttons.some(b=>b.id==='region-prev'||b.id==='region-next'))
  g.scrollRoster(g.rosterScroll.max);draw();assert(labels.some(label=>label.value==='5班'))
  click(g,'region-gather');draw();assertHierarchy()
  assert(!g.buttons.some(b=>b.id==='facility-prev'||b.id==='facility-next'))
  g.scrollRoster(g.rosterScroll.max);draw();assert(labels.some(label=>/^(☐ |☑ )?5班$/.test(label.value)))
  assert(startGathering(s,mountain.id,[child.id],'ore').ok)
  g.openRegion(mountain.id);draw()
  assert(labels.some(label=>label.value==='采集矿石中'&&label.y===assertHierarchy().y))
  assert(recallRegion(s,mountain.id,6).ok);g.openRegion(mountain.id);draw()
  assert(!parentLabel());assert.equal(childLabel()?.x,329)
  assert(stopGathering(s,mountain.id,'ore'));assert(recallRegion(s,mountain.id,child.id).ok)
  assert(stationTroops(s,1,[child.id,6]).ok);buildArmory(s,1)
  g.openVillage(1);draw();assertHierarchy()
  g.openVillage(1);draw();click(g,'village-armory');draw();assertHierarchy()
  click(g,'facility-detach');draw();assertHierarchy()
  g.openMapField(MAP_FIELDS.find(field=>field.villageId===1).id);draw();assertHierarchy()
})

test('独立分队从地区或村庄撤回到上级的当前地点待命，刷新保留且各自独立；上级不在场时不显示合回与撤回总部',()=>{
  const s=freshSave(),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops),g=game(s),labels=[]
  g.ctx.fillText=(value,x,y)=>labels.push({value:String(value),x,y})
  assert(loadLegacyUnit(s,'platoon',30).ok);assert(stationTroops(s,1,[1]).ok)
  const branch=splitGarrisonUnit(s,1,'squad',10).unit;assert(occupyRegion(s,mountain.id,[branch.id]).ok)
  // 上级在柳树村、分队在山地：山地界面不显示「合回上级」也不显示「撤回总部」
  g.openRegion(mountain.id);drawModal(g)
  assert(!g.buttons.some(b=>b.id==='region-rejoin-'+branch.id))
  assert(!g.buttons.some(b=>b.id==='region-recall-'+branch.id))
  const r1=startRecallMarch(s,mountain.id,branch.id)
  assert(r1.ok&&r1.message.includes('柳树村'));assert.equal(regionOwner(s,mountain.id),'neutral')
  assert.equal(s.marchingOrders.length,1);assert.equal(formationActivity(s,branch.id),'march')
  g.updateMapMarches(10000)
  assert.equal(marchOrigin(s,branch.id),1);assert.deepEqual(villageUnits(s,1).map(unit=>unit.id),[1])
  const state=structuredClone(s.formations)
  g.openVillage(1);labels.length=0;drawModal(g)
  const assertRows=()=>{
    const parent=labels.find(label=>label.value==='1排'),child=labels.find(label=>label.value==='1排-1班')
    assert(parent&&child&&child.x>parent.x&&child.y>parent.y)
    assert(labels.some(label=>label.y===child.y&&label.value.startsWith('待命中')))
  }
  assertRows()
  assert(stationTroops(s,2,[branch.id]).ok);assert(recallGarrison(s,1,1).ok)
  assert(startMarch(s,'region',mountain.id,[1]).ok)
  // 上级不在2号村：2号村界面不显示「合回上级」与「撤回总部」
  g.openVillage(2);drawModal(g)
  assert(!g.buttons.some(b=>b.id==='village-rejoin-'+branch.id))
  assert(!g.buttons.some(b=>b.id==='village-recall-'+branch.id))
  const r2=startRecallMarch(s,2,branch.id)
  assert(r2.ok&&r2.message.includes('等待上级'));assert.equal(s.garrisons[2],undefined);assert.equal(marchOrigin(s,branch.id),2)
  assert.equal(marchOrigin(normalizeSave(s),branch.id),2)
  advanceMarches(s,1000);assert.equal(marchOrigin(s,branch.id),mountain.id)
  assert.deepEqual(s.formations,state.map(unit=>unit.id===branch.id?{...unit,splitOrigin:mountain.id}:unit))
  const restored=normalizeSave(s);assert.deepEqual(restored,s);g.save=restored
  assert.equal(formationActivity(restored,branch.id),null)
  assert.deepEqual(regionUnits(restored,mountain.id).map(unit=>unit.id),[1])
  assert.deepEqual(regionLocalUnits(restored,mountain.id).map(unit=>unit.id),[1,branch.id])
  g.openRegion(mountain.id);labels.length=0;drawModal(g);assertRows()
})

test('我的部队只在原上级下显示分队，分队不占班级编制池且不能参与合编',()=>{
  const s=freshSave(),g=game(s),labels=[]
  g.ctx.fillText=(value,x,y)=>labels.push({value:String(value),x,y})
  const draw=()=>{labels.length=0;drawModal(g)}
  assert(loadLegacyUnit(s,'platoon',30).ok)
  assert(setFormation(s,'squad',10).ok);assert(setFormation(s,'squad',10).ok)
  assert(stationTroops(s,1,[1]).ok)
  const first=splitGarrisonUnit(s,1,'squad',10).unit,second=splitGarrisonUnit(s,1,'squad',10).unit
  const mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert(occupyRegion(s,mountain.id,[second.id]).ok);assert(startGathering(s,mountain.id,[second.id],'ore').ok)
  assert.equal(formation(s).assignedTroops,50)
  assert.match(mergeFormations(s,[2,3,first.id]).message,/分队归属原上级/)
  g.open('formation');draw()
  assert(labels.some(label=>label.x===483&&label.y===373&&label.value==='2 支'))
  click(g,'formation-category-squad');draw()
  assert.deepEqual(g.buttons.filter(button=>button.id.startsWith('formation-view-')).map(button=>button.id),['formation-view-2','formation-view-3'])
  g.openFormationList('platoon');draw()
  const parent=labels.find(label=>label.value==='1排'),child=labels.find(label=>label.value==='1排-2班')
  assert(parent&&child&&child.x>parent.x&&child.y>parent.y)
  assert(labels.some(label=>label.y===child.y&&label.value==='分队 · 采集中'))
  click(g,'formation-view-1');draw();click(g,'child-view-'+first.id);draw();click(g,'children-back');assert.equal(g.formationDetailId,1)
  g.openFormationMerge();draw();assert.deepEqual(g.buttons.filter(button=>button.id.startsWith('merge-select-')).map(button=>button.id),['merge-select-2','merge-select-3'])
  assert(recallGarrison(s,1,1).ok);assert(removeFormation(s,1))
  g.open('formation');draw();click(g,'formation-orphan-roster');draw()
  assert(g.buttons.some(button=>button.id==='formation-view-'+first.id))
  assert.equal(formation(normalizeSave(s)).assignedTroops,40)
})

test('分队回到原上级处才可合回，结束任务后可在村庄名单合回，兵力和装备守恒',()=>{
  const s=freshSave(),g=game(s),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert(loadLegacyUnit(s,'platoon',30).ok)
  const before=structuredClone(s.formations[0]),stock=structuredClone(s.weaponCounts)
  assert(stationTroops(s,1,[1]).ok)
  const branch=splitGarrisonUnit(s,1,'squad',10).unit
  assert(occupyRegion(s,mountain.id,[branch.id]).ok)
  const away=structuredClone(s);assert.match(rejoinFormation(s,branch.id).message,/同一地点/);assert.deepEqual(s,away)
  assert(recallRegion(s,mountain.id,branch.id).ok)
  buildArmory(s,1);assert(startProduction(s,[1],'pistol',1).ok)
  assert.match(rejoinFormation(s,branch.id).message,/先结束/)
  assert(recallFacility(s,'pistol'))
  g.openVillage(1);drawModal(g);click(g,'village-rejoin-'+branch.id)
  assert.equal(g.modal,'village');assert.match(g.message,/已合回1排/)
  assert.deepEqual(s.formations,[{...before,battleDamaged:true}]);assert.deepEqual(s.weaponCounts,stock)
  assert.equal(s.troops,120);assert.deepEqual(s.garrisons[1],[1]);assert.deepEqual(normalizeSave(s),s)
})

test('分队合回合编部队时可补足下属空位，已编人数不重复且刷新保留',()=>{
  const s=freshSave()
  for(let i=0;i<3;i++)assert(setFormation(s,'squad',10).ok)
  const parent=mergeFormations(s,[1,2,3]).unit
  assert(stationTroops(s,1,[parent.id]).ok)
  const branch=splitGarrisonUnit(s,parent.id,'squad',10).unit
  assert.equal(parent.children.length,2)
  assert(rejoinFormation(s,branch.id).ok)
  assert.equal(parent.troops,30);assert.equal(parent.weapons.rifle,30);assert.equal(parent.children.length,3)
  assert.equal(formation(s).assignedTroops,30)
  assert.deepEqual(normalizeSave(s),s)
})

test('15人排加三个10人分队占满45人，双方不能补兵，仍可换装和合回',()=>{
  const s=freshSave(),g=game(s),labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  assert(setFormation(s,'platoon',44).ok);assert(stationTroops(s,1,[1]).ok)
  const branches=Array.from({length:3},()=>splitGarrisonUnit(s,1,'squad',10).unit)
  assert(reinforceFormation(s,1,1).ok)
  assert.equal(s.formations[0].troops,15);assert.equal(formationOccupancy(s,1),45)
  for(const unit of s.formations){
    assert.equal(reinforcementCapacity(s,unit.id).capacity,0)
    assert.match(reinforceFormation(s,unit.id,1).message,/45 \/ 45/)
  }
  assert.equal(setFormation(s,'platoon',16,1).ok,false)
  g.editFormation(s.formations[0]);drawModal(g)
  assert(labels.some(value=>value.includes('本队 15 人 + 分队 30 人')&&value.includes('45 / 45')))
  click(g,'formation-plus');assert.match(g.formationError,/最多可补 0 人/)
  assert(reinforceFormation(s,1,0,{},15,true).ok)
  assert(rejoinFormation(s,branches[0].id).ok)
  assert.equal(s.formations[0].troops,25);assert.equal(formationOccupancy(s,1),45)
  assert.deepEqual(normalizeSave(s),s)
})

test('地区驻防的战损排可以从部队详情就地补员，采集期间仍受任务占用校验',()=>{
  const s=freshSave(),g=game(s),labels=[]
  const mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  g.ctx.fillText=value=>labels.push(String(value))
  assert(loadLegacyUnit(s,'platoon',30).ok)
  const unit=s.formations[0]
  unit.troops=7;unit.weapons.rifle=7;unit.battleDamaged=true
  assert(occupyRegion(s,mountain.id,[unit.id]).ok)
  assert.equal(formationActivity(s,unit.id),'region')
  assert.match(setFormation(s,'platoon',6,unit.id,{}).message,/撤回后才能改编或减员/)
  assert.match(setFormation(s,'squad',7,unit.id,{}).message,/撤回后才能改编或减员/)
  const before=formation(s).unassignedTroops
  g.openFormationChildren(unit);drawModal(g)
  assert(labels.some(label=>label.includes('地区驻防中：可就地补员')))
  tapButton(g,'formation-detail-edit');assert.equal(g.modal,'formation-edit');drawModal(g)
  g.setFormationReinforcements(39);assert.match(g.formationError,/最多可补 38 人/)
  g.setFormationReinforcements(3);drawModal(g);tapButton(g,'formation-save')
  assert.equal(g.modal,'formation-detail');assert.equal(unit.troops,10)
  assert.equal(formation(s).unassignedTroops,before-3);assert.equal(s.troops,120)
  assert.deepEqual(regionRecord(s,mountain.id).garrisonIds,[unit.id])
  const restored=normalizeSave(g.saved)
  assert.equal(regionUnits(restored,mountain.id)[0].troops,10)
  assert(startGathering(s,mountain.id,[unit.id],'ore').ok)
  assert.equal(reinforceFormation(s,unit.id,1).ok,false)
})

test('多级分队算入各自上级上限，分队解散后释放相同名额',()=>{
  const s=freshSave();s.troops=200;s.weaponCounts.rifle=200
  assert(setFormation(s,'company',149).ok);assert(stationTroops(s,1,[1]).ok)
  const platoon=splitGarrisonUnit(s,1,'platoon',35).unit;assert(stationTroops(s,1,[platoon.id]).ok)
  const squad=splitGarrisonUnit(s,platoon.id,'squad',10).unit
  assert(reinforceFormation(s,squad.id,1).ok)
  assert.equal(formationOccupancy(s,platoon.id),36);assert.equal(formationOccupancy(s,1),150)
  for(const unit of [s.formations[0],platoon,squad])assert.equal(reinforcementCapacity(s,unit.id).capacity,0)
  assert(removeFormation(s,squad.id))
  assert.equal(formationOccupancy(s,1),139);assert.equal(reinforcementCapacity(s,1).capacity,11)
  assert(reinforceFormation(s,1,11).ok);assert.equal(formationOccupancy(s,1),150)
})

test('三合一组建上级时同时检查继承的分队人数',()=>{
  const s=freshSave();s.troops=8000;s.weaponCounts.rifle=8000
  for(let i=0;i<3;i++)assert(setFormation(s,'regiment',2100).ok)
  assert(stationTroops(s,1,[1]).ok);assert(splitGarrisonUnit(s,1,'battalion',450).ok);assert(recallGarrison(s,1,1).ok)
  assert.equal(s.formations.slice(0,3).reduce((sum,unit)=>sum+unit.troops,0),5850)
  assert.match(mergeFormations(s,[1,2,3]).message,/6300 人，超过旅的 6000 人上限/)
})

test('敌袭只选有驻军的驻地，每处一条，上限三条，刷新保留警报',()=>{
  const s=setup(),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>0).alert,null)
  assert(stationTroops(s,1,[1]).ok);assert(stationTroops(s,2,[2]).ok);assert(stationTroops(s,3,[3]).ok)
  assert(occupyRegion(s,mountain.id,[4]).ok)
  assert.equal(advanceRaids(s,170,()=>0).alert,null)
  assert.equal(advanceRaids(s,1,()=>0).alert.siteId,1)
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>.99).alert.siteId,mountain.id)
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>0).alert.siteId,2)
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>0).alert,null)
  assert.deepEqual(normalizeSave(s).raidAlerts,s.raidAlerts)
  assert(recallGarrison(s,1,1).ok)
  assert.equal(advanceRaids(s,1,()=>0).changed,true)
  assert.deepEqual(s.raidAlerts.map(alert=>alert.siteId),[mountain.id,2])
})

test('一处、五处及十七处驻地分别每五分钟、两分半和一分钟遇袭',()=>{
  const baseline=freshSave()
  const sites=ALL_VILLAGES.filter(village=>regionEnemyTroops(baseline,village.regionId??village.id)===0).slice(0,17)
  for(const [count,interval] of [[1,300],[5,150],[17,60]]){
    const s=freshSave();s.troops=170
    for(const [index,site] of sites.slice(0,count).entries()){
      assert(setFormation(s,'squad',10).ok)
      assert(stationTroops(s,site.id,[index+1]).ok)
    }
    assert.equal(advanceRaids(s,interval-1,()=>0).alert,null)
    const alert=advanceRaids(s,1,()=>0).alert
    assert.equal(alert.siteId,sites[0].id)
  }
})

test('附近敌军充足时来袭人数匹配大型驻地，完整保存兵力',()=>{
  const s=freshSave();s.troops=500;s.weaponCounts.rifle=500
  assert(setFormation(s,'battalion',500).ok);assert(stationTroops(s,1,[1]).ok)
  const {originId}=advanceRaids(structuredClone(s),RAID_INTERVAL,()=>0).alert
  regionRecord(s,originId).enemies=[{name:'敌1营',type:'battalion',weapon:'rifle',troops:600}]
  for(const [random,force] of [[0,450],[.5,500],[.99,549]]){
    const next=structuredClone(s),alert=advanceRaids(next,RAID_INTERVAL,()=>random).alert
    assert.equal(alert.force,force)
    const loaded=normalizeSave(next)
    assert.equal(loaded.raidAlerts[0].force,force)
    const battle=makeRaidBattle(raidDeployment(loaded,alert.id),loaded)
    assert(isEnemyFormationListValid(battle.regionEnemyQueue))
    assert(battle.regionEnemyQueue.length<=16)
    assert.equal(battle.regionEnemyQueue.reduce((count,unit)=>count+unit.troops,0),force)
  }
})

test('来袭出发时实际扣除来源兵力，兵力明显不足时跳过重兵驻地而改攻可抗衡目标',()=>{
  const s=setup(),origin=MAP_REGIONS.find(site=>site.type==='river'&&site.enemyTroops>0)
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  regionRecord(s,origin.id).enemies=[{name:'敌1排',type:'platoon',weapon:'rifle',troops:20}]
  s.troops=510;s.weaponCounts.rifle=510
  assert(setFormation(s,'battalion',450).ok)
  assert(stationTroops(s,1,[1]).ok);assert(stationTroops(s,2,[7]).ok);assert(stationTroops(s,3,[2]).ok)
  const first=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(first.siteId,1);assert.equal(first.originId,origin.id);assert.equal(first.force,9)
  assert.equal(regionEnemyTroops(s,origin.id),11)
  // 2号村驻有450人而敌军仅剩11人，跳过2号村改攻10人的3号村。
  const second=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(second.siteId,3);assert.equal(second.originId,origin.id);assert.equal(second.force,9)
  assert.equal(regionEnemyTroops(s,origin.id),2)
  assert.equal(regionEnemyTroops(normalizeSave(s),origin.id),2)
  assert.deepEqual(normalizeSave(s).raidAlerts,s.raidAlerts)
  // 仅剩2人不足以攻打450人的2号村，不再盲目出击。
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>0).alert,null)
  assert(recallGarrison(s,1,1).ok)
  const restored=normalizeSave(s)
  advanceRaids(s,1,()=>0)
  assert.equal(regionEnemyTroops(restored,origin.id),11)
  assert.equal(regionEnemyTroops(s,origin.id),11)
  assert.deepEqual(s.raidAlerts,[second])
})

test('敌袭从敌占据点沿道路行军，显示来源和兵力，抵达后在目标显示交战标记',()=>{
  const g=game(),s=g.save,labels=[]
  g.ctx.fillText=value=>labels.push(value)
  const drawMap=()=>{labels.length=0;g.buttons=[];g.drawWorldMap()}
  assert(stationTroops(s,1,[1,2]).ok)
  g.updateLogistics(RAID_INTERVAL,()=>0)
  const alert=s.raidAlerts[0],origin=raidOrigin(alert),destination=mapLocation(alert.siteId),start=raidMarch(alert)
  assert(regionEnemyTroops(s,origin.id)>0)
  assert.deepEqual(start.position,{x:origin.x,y:origin.y});assert.deepEqual(start.route.at(-1),{x:destination.x,y:destination.y})
  assert(start.route.length>2)
  assert(g.message.includes(origin.name)&&g.message.includes(`${alert.force} 人`))

  g.openWorldMap();g.openRaid(alert.id);drawModal(g);tapButton(g,'raid-route')
  assert.equal(g.modal,null)
  drawMap();assert(labels.includes(`敌军 ${alert.force} 人`)&&labels.includes(`来自${origin.name}`))
  const markerId='map-raid-'+alert.id,first=g.buttons.find(button=>button.id===markerId)
  assert(first)
  g.updateLogistics(alert.march.duration/2,()=>0);drawMap()
  const middle=raidMarch(alert),moved=g.buttons.find(button=>button.id===markerId)
  assert.notDeepEqual(middle.position,start.position)
  assert(moved&&(moved.x!==first.x||moved.y!==first.y))
  assert.deepEqual(raidMarch(normalizeSave(s).raidAlerts[0]).position,middle.position)
  g.updateLogistics(alert.march.duration/2,()=>0);drawMap()
  assert.equal(raidMarch(alert),null)
  assert(!labels.includes(`敌军 ${alert.force} 人`));assert(labels.includes('交战中'))
  const last=g.buttons.find(button=>button.id===markerId),targetScreen=mapToScreen(g.mapCamera,destination)
  assert.equal(last.y,targetScreen.y-35)
  tapButton(g,markerId);assert.equal(g.modal,'raid');drawModal(g)
  assert(!g.buttons.some(button=>button.id==='raid-route'))
  g.updateLogistics(RAID_RESPONSE_WINDOW-RAID_TRAVEL_SECONDS,()=>0);g.openWorldMap();drawMap()
  assert(!g.buttons.some(button=>button.id===markerId));assert.equal(s.raidReports[0].originId,origin.id)
})

test('敌袭按实际行军进度在第一个可应敌的沿路据点交战，拦截状态随存档保存',()=>{
  const s=setup(),g=game(s),origin=mapLocation('region-e3'),target=MAP_SITES[0]
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  regionRecord(s,origin.id).enemies=[{name:'敌1排',type:'platoon',weapon:'rifle',troops:35}]
  assert(stationTroops(s,target.id,[1]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(alert.siteId,target.id);assert.equal(alert.originId,origin.id)
  const {route,stops}=roadMarch(target,origin.id),[first,second]=stops
  assert.equal(first.siteId,'region-x71');assert.equal(second.siteId,5)
  const crossing=timeAt(raidMarches(alert)[0].plan,routeLength(route.slice(0,first.pointIndex+1)))

  assert(stationTroops(s,second.siteId,[2]).ok)
  assert(stationTroops(s,2,[3]).ok)
  g.openWorldMap();g.updateLogistics(crossing-.1,()=>0)
  assert.equal(alert.siteId,target.id);assert(raidMarch(alert))
  const noFirst=normalizeSave(s)
  const later=reachTarget(noFirst,noFirst.raidAlerts[0]).intercepted[0]
  assert.equal(later.siteId,second.siteId)

  assert(occupyRegion(s,first.siteId,[4,5]).ok)
  g.beginRaid(alert.id);assert.equal(g.scene,'world-map');assert(g.message.includes(mapLocation(first.siteId).name))
  g.updateLogistics(.2,()=>0)
  assert.equal(alert.siteId,first.siteId);assert.equal(alert.interceptedTargetId,target.id)
  assert.equal(alert.responseSeconds,RAID_RESPONSE_WINDOW-RAID_TRAVEL_SECONDS)
  assert.equal(raidMarch(alert),null);assert.deepEqual(g.saved.raidAlerts,[alert])
  assert.deepEqual(raidDeployment(s,alert.id).units.map(unit=>unit.id),[4,5])
  assert.equal(regionEnemyTroops(s,origin.id),35-alert.force)
  assert.deepEqual(normalizeSave(s).raidAlerts,[alert])
  const checkpoint=mapLocation(first.siteId)
  focusCamera(g.mapCamera,checkpoint);g.buttons=[];g.drawWorldMap()
  assert.equal(g.buttons.find(button=>button.id==='map-raid-'+alert.id).y,mapToScreen(g.mapCamera,checkpoint).y-35)

  s.bullets=2000
  g.updateLogistics(RAID_RESPONSE_WINDOW-RAID_TRAVEL_SECONDS,()=>0)
  assert.deepEqual(s.raidAlerts,[])
  const [report]=s.raidReports
  assert.equal(report.siteId,first.siteId);assert.equal(report.interceptedTargetId,target.id)
  assert.deepEqual(s.garrisons[target.id],[1]);assert.equal(s.formations.find(unit=>unit.id===1).troops,10)
  assert.deepEqual(normalizeSave(s).raidReports,[report])
})

test('根据地中心遇袭时留守编制和未编人员全员出战，外派人员照常执行任务',()=>{
  const s=setup(),g=game(s),home=MAP_SITES[0],field=MAP_FIELDS.find(field=>field.villageId===home.id)
  s.baseVillageId=home.id
  assert(stationTroops(s,home.id,[1]).ok)
  assert(stationTroops(s,2,[2]).ok)
  assert(startMarch(s,'village',2,[3]).ok)
  assert(startFarming(s,'help',7,field.crop,null,field.id).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(alert.siteId,home.id)
  assert.deepEqual(normalizeSave(s).raidAlerts,[alert])
  const {units,troops,unarmedTroops}=raidDeployment(s,alert.id)
  assert.deepEqual(units.map(unit=>unit.id),[1,4,5,6,BASE_RESERVE_ACTOR_ID]);assert.equal(troops,93);assert.equal(unarmedTroops,53)
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id)
  assert.equal(g.battle.maxHp,93);assert.equal(formationActivity(s,4),'battle')
  assert.equal(formationActivity(s,2),'garrison');assert.equal(formationActivity(s,3),'march')
  g.battle.units.find(unit=>unit.id===BASE_RESERVE_ACTOR_ID).hp=46
  g.battle.units.find(unit=>unit.id===1).hp=7
  g.battle.done=true;g.battle.won=true;g.finish()
  assert.equal(g.result.lostTroops,10);assert.equal(s.troops,110)
  assert.equal(s.weaponCounts.rifle,120);assert.equal(g.result.recoveredWeapons.rifle,3)
  assert.equal(s.formations.find(unit=>unit.id===1).troops,7)
  assert.equal(farmTaskAt(s,field.id).workers,7)
  assert.deepEqual(s.garrisons[home.id],[1]);assert.equal(s.baseVillageId,home.id)
})

test('只有未编人员的根据地仍可自动应敌，失守后保留战损并重新选址',()=>{
  const s=freshSave(),g=game(s),home=MAP_SITES[0]
  s.baseVillageId=home.id;g.choosingBase=false
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  regionRecord(s,'region-e3').enemies=[{name:'敌1连',type:'company',weapon:'rifle',troops:100}]
  g.openWorldMap()
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(alert.force,100)
  // 敌军出发后，将有编制的人员调往路线以外的村庄。
  assert(loadLegacyUnit(s,'company',119).ok);assert(stationTroops(s,2,[1]).ok)
  assert.equal(alert.siteId,home.id);assert.equal(raidDeployment(s,alert.id).troops,1)
  assert.equal(raidDeployment(s,alert.id).units[0].id,BASE_RESERVE_ACTOR_ID)
  g.updateLogistics(s.raidAlerts[0].responseSeconds,()=>0)
  const [report]=s.raidReports
  assert.equal(report.outcome,'lost');assert.equal(report.deployedTroops,1);assert.equal(report.lostTroops,1)
  assert.equal(report.baseLost,true);assert.equal(s.troops,119);assert.equal(s.weaponCounts.rifle,120)
  assert.equal(s.baseVillageId,null);assert.equal(regionOwner(s,home.id),'enemy');assert(g.choosingBase)
  const loaded=normalizeSave(s)
  assert.equal(loaded.baseVillageId,null);assert.equal(regionOwner(loaded,home.id),'enemy');assert(loaded.raidReports[0].baseLost)
  assert.equal(loaded.troops,119);assert.deepEqual(loaded.garrisons[2],[1])

  g.save=loaded;g.mapSelected=2;g.confirmStartingBase()
  assert.equal(loaded.baseVillageId,2);assert.deepEqual(loaded.garrisons[2],[1])
  assert.deepEqual(normalizeSave(g.saved),loaded)
  const labels=[];g.ctx.fillText=value=>labels.push(String(value))
  g.buttons=[];g.drawWorldMap()
  assert(labels.includes('1连 119人'));assert(labels.includes('根据地中心'));assert(labels.includes('兵力 119人'))
  tapButton(g,'map-site-base');assert.equal(g.modal,'base');drawModal(g)
  assert(labels.includes('总部驻军 1 支 · 未编 0 人'))
  tapButton(g,'base-village');assert.equal(g.modal,'village');assert.equal(g.villageId,2);drawModal(g)
  assert(g.buttons.some(button=>button.id==='village-transfer'))
  assert(!g.buttons.some(button=>button.id==='village-recall-1'))
  tapButton(g,'village-back');assert.equal(g.modal,'base')
})

test('地图上没有敌占据点时不生成来袭，旧警报会补充现存的敌军来源',()=>{
  const s=setup()
  assert(stationTroops(s,1,[1]).ok)
  s.raidAlerts=[{id:1,siteId:1,force:10,responseSeconds:18}]
  const loaded=normalizeSave(s),origin=raidOrigin(loaded.raidAlerts[0])
  assert.equal(regionEnemyTroops(loaded,origin.id),regionEnemyTroops(s,origin.id)-10)
  loaded.mapRegions[origin.id].enemies=[]
  assert.equal(normalizeSave(loaded).raidAlerts[0].originId,origin.id)
  s.raidAlerts=[]
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>0).alert,null)
  assert.equal(advanceEnemyOccupation(s,ENEMY_OCCUPATION_INTERVAL,()=>0),null)
})

function occupationSetup(){
  const s=setup(),origin=MAP_REGIONS.find(site=>site.name==='红枫林')
  for(const [id,record] of Object.entries(s.mapRegions))if(id!==origin.id)record.enemies=[]
  return {s,origin}
}

test('没有我方驻地时敌军也会向空据点进军，保存途中状态并在抵达后插旗',()=>{
  const {s,origin}=occupationSetup(),g=game(s)
  const before=regionEnemyTroops(s,origin.id)
  g.updateLogistics(ENEMY_OCCUPATION_INTERVAL-1,()=>0);assert.equal(s.enemyOccupation,null)
  g.updateLogistics(1,()=>0);assert.deepEqual(s.raidAlerts,[])
  const order=s.enemyOccupation,site=raidSite(order.siteId),regionId=site.regionId||site.id
  assert.equal(order.originId,origin.id);assert.equal(order.force,Math.floor(before/4))
  assert.equal(regionEnemyTroops(s,origin.id),before-order.force)
  assert.equal(regionOwner(s,regionId),'neutral')
  assert.deepEqual(raidMarch(order).position,{x:origin.x,y:origin.y})
  g.openWorldMap();focusCamera(g.mapCamera,origin);g.drawWorldMap()
  click(g,'map-raid-'+order.id);assert.equal(g.regionId,regionId);assert.equal(g.modal,'region')
  g.openWorldMap()

  g.updateLogistics(order.march.duration/2,()=>0)
  const restored=normalizeSave(s)
  assert.deepEqual(restored.enemyOccupation,order)
  assert.equal(regionEnemyTroops(restored,origin.id),before-order.force)
  assert(raidMarch(restored.enemyOccupation))
  assert(startMarch(restored,'region',regionId,[1]).ok)
  g.save=restored;g.updateLogistics(order.march.duration/2,()=>0)
  assert.equal(restored.enemyOccupation,null)
  assert.equal(regionOwner(restored,regionId),'enemy');assert.equal(regionEnemyTroops(restored,regionId),order.force)
  assert.equal(restored.raidAlerts.length,0);assert.equal(restored.raidReports.length,0)
  assert.equal(restored.marchingOrders.length,1)
  assert.equal(regionOwner(normalizeSave(g.saved),regionId),'enemy')
  const flagColors=[]
  g.ctx.fill=()=>flagColors.push(g.ctx.fillStyle)
  g.buttons=[];focusCamera(g.mapCamera,site);g.drawWorldMap()
  assert(g.buttons.some(button=>button.flagHit&&['map-region-'+regionId,'map-site-'+site.id].includes(button.id)))
  assert(flagColors.includes(MAP_FLAG_COLORS.enemy))
  g.updateMapMarches(10000);assert.equal(g.battle.regionId,regionId)
})

test('我军赶在进驻部队前占据据点，敌军抵达时转为驻地警报',()=>{
  const {s}=occupationSetup()
  const order=advanceEnemyOccupation(s,ENEMY_OCCUPATION_INTERVAL,()=>0).dispatched
  const site=raidSite(order.siteId),regionId=site.regionId||site.id
  assert(occupyRegion(s,regionId,[1]).ok)
  const arrival=advanceEnemyOccupation(s,order.march.duration,()=>0)
  assert.equal(s.enemyOccupation,null);assert.equal(arrival.alert,order)
  assert.equal(regionOwner(s,regionId),'player')
  assert.equal(raidDeployment(s,order.id).troops,10);assert.equal(raidMarch(order),null)
  const loaded=normalizeSave(s)
  assert.deepEqual(loaded.raidAlerts,[order])
  assert(recallRegion(loaded,regionId,1).ok)
  assert.deepEqual(advanceRaids(loaded,1,()=>0).due,[order.id])
  assert(autoDefendRaid(loaded,order.id).occupied)
  assert.equal(regionEnemyTroops(loaded,regionId),order.force)
})

test('撤空城池后优先进驻团级以上部队，派出人数从实际来源扣除',()=>{
  const s=setup(),city=MAP_CITIES[0],origin=MAP_CITIES[1]
  regionRecord(s,city.id).enemies=[]
  regionRecord(s,origin.id).enemies=[{name:'敌1军',type:'army',weapon:'rifle',troops:32000}]
  for(const other of MAP_CITIES.slice(2))regionRecord(s,other.id).enemies=[{name:'缺员守备团',type:'regiment',weapon:'rifle',troops:999}]
  assert(occupyRegion(s,city.id,[1]).ok);assert(recallRegion(s,city.id,1).ok)
  const order=advanceEnemyOccupation(s,ENEMY_OCCUPATION_INTERVAL,()=>0).dispatched
  assert.equal(order.siteId,city.id);assert.equal(order.originId,origin.id);assert.equal(order.force,8000)
  assert.equal(regionEnemyTroops(s,origin.id),24000);assert.equal(regionOwner(s,city.id),'neutral')
  const loaded=normalizeSave(s)
  assert.deepEqual(loaded.enemyOccupation,order)
  assert.equal(advanceEnemyOccupation(loaded,loaded.enemyOccupation.march.duration,()=>0).occupied.force,8000)
  assert.equal(regionEnemyTroops(loaded,city.id),8000)
  assert(isEnemyFormationListValid(regionRecord(loaded,city.id).enemies),'城池守军每支编制人数须严格符合编制区间')
  assert(regionRecord(loaded,city.id).enemies.some(unit=>['regiment','brigade','division','army'].includes(unit.type)))
  assert.deepEqual(new Set(regionRecord(loaded,city.id).enemies.map(unit=>unit.weapon)),new Set(['rifle','pistol','machinegun','mortar','sniper']))
  assert.deepEqual(normalizeSave(loaded),loaded)
})

test('敌军兵力不足一团时跳过城池，旧存档中的小股进攻撤回来源',()=>{
  const {s,origin}=occupationSetup(),city=MAP_CITIES[0]
  const defenders=[{name:'敌营',type:'battalion',weapon:'rifle',troops:990}]
  regionRecord(s,origin.id).enemies=defenders
  assert(occupyRegion(s,city.id,[1]).ok)
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>0).alert,null)
  s.raidAlerts=[{id:1,siteId:city.id,originId:origin.id,force:9,responseSeconds:20,sentUnits:[{...defenders[0],troops:9}]}]
  const loaded=normalizeSave(s)
  assert.deepEqual(loaded.raidAlerts,[]);assert.equal(regionEnemyTroops(loaded,origin.id),999)
  assert(recallRegion(loaded,city.id,1).ok)
  const {dispatched}=advanceEnemyOccupation(loaded,ENEMY_OCCUPATION_INTERVAL,()=>0)
  assert.notEqual(raidSite(dispatched.siteId).type,'city')
  advanceEnemyOccupation(loaded,loaded.enemyOccupation.march.duration,()=>0)
  assert.equal(regionOwner(loaded,city.id),'neutral')
})

test('左侧警报可接管本村全员防守，未配枪士兵也能出战',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1,2,3]).ok);assert(stationTroops(s,2,[4]).ok)
  s.formations[1].weapons.rifle=0
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.deepEqual(raidDeployment(s,alert.id).units.map(unit=>unit.id),[1,2,3])
  g.openWorldMap();g.drawWorldMap()
  tapButton(g,'raid-alert-toggle');g.buttons=[];g.drawWorldMap()
  tapButton(g,'raid-alert-'+alert.id)
  assert.equal(g.modal,'raid');drawModal(g);tapButton(g,'raid-manual')
  assert.equal(g.scene,'world-map','敌人还在行军时不可瞬移进入战斗')
  reachTarget(s,alert);drawModal(g);tapButton(g,'raid-manual')
  const b=g.battle
  assert.equal(g.scene,'battle');assert.equal(b.raidId,alert.id)
  assert.deepEqual(b.units.map(unit=>unit.id),[1,2,3])
  assert.equal(b.maxHp,30);assert.equal(b.armedTroops,20)
  assert.equal(formationActivity(s,1),'battle')
  assert.equal(formationActivity(s,2),'battle');assert.equal(formationActivity(s,3),'battle');assert.equal(formationActivity(s,4),'garrison')
  g.updateLogistics(RAID_RESPONSE_WINDOW+1,()=>0)
  assert.equal(s.raidAlerts[0].responseSeconds,RAID_COMBAT_SECONDS);assert.deepEqual(s.raidReports,[])
  assert.equal(g.battle,b);assert.equal(g.modal,null)
  b.units[0].hp=7;b.units[1].hp=6;b.done=true;b.won=true;g.finish()
  assert.equal(g.result.lostTroops,7);assert.equal(s.formations[0].weapons.rifle,7)
  assert.equal(s.formations[1].troops,6);assert.equal(s.weaponCounts.rifle,120)
  assert.equal(g.result.recoveredWeapons.rifle,3)
  assert.equal(s.stage,1);assert.deepEqual(s.raidAlerts,[]);assert.deepEqual(s.garrisons[1],[1,2,3])
  assert.equal(formationActivity(s,1),'garrison')
  const settled=structuredClone(s);g.finish();assert.deepEqual(s,settled)
  drawModal(g);tapButton(g,'next');assert.equal(g.modal,'village');assert.equal(g.villageId,1)
})

test('驻地警报默认隐藏为左侧边缘按钮，点击才展开面板、再点击隐藏回左侧，隐藏时地图区域正常可点',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  const alertId='raid-alert-'+alert.id,toggleId='raid-alert-toggle'
  let mapClicks=0
  const draw=()=>{
    g.buttons=[{id:'map-region-under-alerts',x:90,y:325,w:40,h:25,fn:()=>mapClicks++}]
    g.drawWorldMap()
  }
  g.openWorldMap();draw()
  // 默认隐藏在左侧边缘，仅显示小按钮，不遮挡右侧地图点击
  assert.equal(g.raidPanelBounds.w,44)
  assert(!g.buttons.some(button=>button.id===alertId))
  tap(g,110,335);assert.equal(mapClicks,1)
  // 点击左侧按钮后才展开完整面板，此时挡住面板下方的地图点击
  tapButton(g,toggleId);draw()
  assert(g.raidPanelBounds.w>200)
  assert(g.buttons.some(button=>button.id===alertId))
  tap(g,110,335);assert.equal(mapClicks,1)
  // 再点击隐藏按钮收起回左侧边缘，恢复下方地图点击
  tapButton(g,toggleId);draw()
  assert.equal(g.raidPanelBounds.w,44)
  assert(!g.buttons.some(button=>button.id===alertId))
  tap(g,110,335);assert.equal(mapClicks,2)
  // 再次展开可点击警报详情
  tapButton(g,toggleId);draw()
  tapButton(g,alertId);assert.equal(g.modal,'raid');assert.deepEqual(s.raidAlerts,[alert])
})

test('敌袭默认倒计时并自动结算，手枪驻军可应敌，战报可回看且不会切换场景',t=>{
  t.mock.method(Math,'random',()=>.5)
  const g=game(),s=g.save,mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  const origin=MAP_REGIONS.find(site=>site.type==='forest'&&site.enemyTroops)
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  regionRecord(s,origin.id).enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:9}]
  s.formations[0].weapons.rifle=0;s.formations[0].weapons.pistol=10;s.weaponCounts.pistol=10
  s.bullets=500
  assert(occupyRegion(s,mountain.id,[1]).ok)
  g.updateLogistics(RAID_INTERVAL,()=>0)
  assert.match(g.message,RegExp(mountain.name+'遭到敌袭'))
  const alert=s.raidAlerts[0];assert.deepEqual(g.saved.raidAlerts,[alert])
  const simulated=makeRaidBattle(raidDeployment(s,alert.id),structuredClone(s));resolveRaidAutomatically(simulated)
  assert(simulated.units[0].x>340);assert(simulated.time<180)
  g.updateLogistics(alert.march.duration+2,()=>0)
  assert.equal(alert.responseSeconds,RAID_COMBAT_SECONDS-2);assert.deepEqual(s.raidReports,[])
  assert(alert.live&&alert.live.time>=1.9,'进入交战阶段后应开始实时推进自动应战')
  assert.equal(normalizeSave(s).raidAlerts[0].responseSeconds,RAID_COMBAT_SECONDS-2)
  assert.deepEqual(normalizeSave(s).raidAlerts[0].live,alert.live)
  const legacy=structuredClone(s);delete legacy.raidAlerts[0].responseSeconds
  const reset=normalizeSave(legacy).raidAlerts[0]
  assert.equal(reset.responseSeconds,reset.march.duration+RAID_COMBAT_SECONDS)
  g.updateLogistics(RAID_COMBAT_SECONDS-2,()=>0)
  assert(!g.battle);assert.equal(g.scene,'world-map');assert.equal(g.modal,null)
  assert.deepEqual(s.raidAlerts,[]);assert.equal(s.stage,1)
  assert.equal(s.raidReports[0].id,alert.id);assert.notEqual(s.raidReports[0].outcome,'undefended')
  assert(!Object.hasOwn(s.raidReports[0],'xp'))
  assert(s.bullets-s.raidReports[0].capturedBullets<500);assert.equal(g.saved.bullets,s.bullets)
  assert.deepEqual(normalizeSave(s).raidReports,s.raidReports)
  const after=structuredClone(s);g.updateLogistics(1,()=>0)
  for(const key of ['troops','weaponCounts','raidReports','coins'])assert.deepEqual(s[key],after[key])
  g.openWorldMap();g.drawWorldMap();tapButton(g,'raid-alert-toggle');g.buttons=[];g.drawWorldMap();tapButton(g,'raid-alert-'+alert.id)
  assert.equal(g.modal,'raid');drawModal(g)
  assert(!g.buttons.some(button=>button.id==='raid-manual'));tapButton(g,'raid-back');assert.equal(g.modal,null)
})

test('自动迎敌按道路时间行军，旧存档按原路程比例迁移，抵达后再计算交战倒计时',()=>{
  const s=setup()
  assert(stationTroops(s,1,[1]).ok)
  const a=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(a.responseSeconds,a.march.duration+RAID_COMBAT_SECONDS)
  assert(a.march.duration>12)
  const legacy=structuredClone(s)
  delete legacy.raidCombatSeconds
  delete legacy.raidAlerts[0].march
  legacy.raidAlerts[0].responseSeconds=14
  const loaded=normalizeSave(legacy)
  const col=raidMarches(loaded.raidAlerts[0])[0]
  assert(Math.abs(col.travelled-routeLength(col.route)/2)<1e-6)
  assert.deepEqual(reachTarget(loaded,loaded.raidAlerts[0]).due,[])
  assert.equal(loaded.raidAlerts[0].responseSeconds,RAID_COMBAT_SECONDS)
  assert.deepEqual(advanceRaids(loaded,RAID_COMBAT_SECONDS-1).due,[])
  assert.deepEqual(advanceRaids(normalizeSave(loaded),1).due,[a.id])
})

test('自动迎敌时援军在失守后继续行军，刷新不掉队，抵达后按敌占状态反攻',t=>{
  t.mock.method(Math,'random',()=>.5)
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok)
  assert(stationTroops(s,2,[2]).ok)
  const order=startGarrisonTransfer(s,[2],2,1).order
  s.bullets=0
  s.raidAlerts=[{id:1,siteId:1,force:500,responseSeconds:1,meleeOrder:'off'}]
  g.updateMapMarches(.5)
  const distance=order.travelled
  assert(distance>0)
  g.updateLogistics(1,()=>0)
  assert.equal(s.raidReports[0].outcome,'lost')
  assert.equal(regionOwner(s,1),'enemy')
  assert.equal(formationActivity(s,2),'march')
  assert.equal(s.marchingOrders[0].travelled,distance)
  g.save=normalizeSave(s)
  assert.deepEqual(g.save.marchingOrders[0].route,order.route)
  g.updateMapMarches(.1)
  assert(g.save.marchingOrders[0].travelled>distance)
  g.updateMapMarches(1000)
  assert.equal(g.scene,'battle')
  assert.equal(g.battle.regionId,1)
  assert.deepEqual(g.battle.regionDeployedIds,[2])
})

test('援军赶在自动结算前抵达，地区驻防与增援一同参战',t=>{
  t.mock.method(Math,'random',()=>.5)
  const g=game(),s=g.save,site=MAP_REGIONS.find(r=>r.type==='mountain'&&!r.enemyTroops)
  assert(occupyRegion(s,site.id,[1]).ok)
  assert(stationTroops(s,1,[2]).ok)
  assert(startGarrisonTransfer(s,[2],1,site.id).ok)
  s.bullets=500;s.raidAlerts=[{id:1,siteId:site.id,force:4,responseSeconds:45}]
  g.updateMapMarches(1000)
  assert.equal(raidDeployment(s,1).troops,20)
  g.updateLogistics(45,()=>0)
  assert.equal(s.raidReports[0].deployedTroops,20)
  assert.equal(s.raidReports[0].outcome,'won')
})

test('切回游戏时按结算时刻区分及时和迟到的两路援军，不提前推进迟到部队',t=>{
  t.mock.method(Math,'random',()=>.5)
  const g=game(),s=g.save
  for(const id of [1,2,3])assert(stationTroops(s,id,[id]).ok)
  const early=startGarrisonTransfer(s,[2],2,1).order
  const late=startGarrisonTransfer(s,[3],3,1).order
  early.travelled=routeLength(early.route)-.5*MARCH_SPEED
  late.travelled=routeLength(late.route)-1.5*MARCH_SPEED
  const distance=late.travelled
  s.raidAlerts=[{id:1,siteId:1,force:500,responseSeconds:1,meleeOrder:'off'}]
  g.updateLogistics(2,()=>0)
  assert.equal(s.raidReports[0].deployedTroops,20)
  assert.deepEqual(s.marchingOrders,[late])
  assert.equal(late.travelled,distance)
  g.updateMapMarches(2)
  assert.deepEqual(g.battle.regionDeployedIds,[3])
})

test('警报选择近战策略后读档仍生效，手动接管可以逐队切换',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1,2]).ok)
  s.bullets=0
  const a=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  g.openWorldMap();g.openRaid(a.id);drawModal(g);click(g,'raid-melee-off')
  g.save=normalizeSave(s)
  assert.equal(g.save.raidAlerts[0].meleeOrder,'off')
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===a.id))
  g.beginRaid(a.id)
  const b=g.battle
  assert(b.units.every(u=>!b.attackRange(u)))
  assert(b.selectUnit(1))
  g.buttons=[];g.drawCampaignRoster();click(g,'battle-melee-hold')
  assert.equal(b.meleeOrder(b.units[0]),'hold')
  assert.equal(b.meleeOrder(b.units[1]),'off')
  assert.equal(b.attackRange(b.units[0]),34)
})

test('无武器守军自动迎敌默认不冲锋，选择主动近战才追击',t=>{
  t.mock.method(Math,'random',()=>.5)
  for(const mode of [undefined,'off','charge']){
    const s=setup();s.formations[0].weapons.rifle=0;s.bullets=0
    assert(stationTroops(s,1,[1]).ok)
    s.raidAlerts=[{id:1,siteId:1,force:10,responseSeconds:0,meleeOrder:mode}]
    const b=makeRaidBattle(raidDeployment(s,1),s)
    const unit=b.units[0],pos={x:unit.x,y:unit.y}
    resolveRaidAutomatically(b)
    const moved=Math.hypot(unit.x-pos.x,unit.y-pos.y)
    if(mode==='charge')assert(moved>100)
    else assert(moved<1)
  }
})

test('驻地无弹和无枪都能自动近战，伤亡比有弹防守更大',t=>{
  t.mock.method(Math,'random',()=>.5)
  const g=game(),s=g.save,mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  s.bullets=2000;assert(occupyRegion(s,mountain.id,[1]).ok)
  g.updateLogistics(RAID_INTERVAL,()=>0)
  const alert=s.raidAlerts[0],dry=structuredClone(s),unarmed=structuredClone(s)
  dry.bullets=0;unarmed.formations[0].weapons.rifle=0
  const supplied=autoDefendRaid(s,alert.id),noAmmo=autoDefendRaid(dry,alert.id),noGuns=autoDefendRaid(unarmed,alert.id)
  assert.equal(supplied.outcome,'won');assert(s.bullets-supplied.capturedBullets<2000)
  assert.equal(noAmmo.deployedTroops,10);assert.equal(noGuns.deployedTroops,10)
  assert.notEqual(noAmmo.outcome,'undefended');assert.notEqual(noGuns.outcome,'undefended')
  assert(noAmmo.lostTroops>supplied.lostTroops);assert.equal(noGuns.lostTroops,noAmmo.lostTroops)
  assert.equal(dry.bullets,0);assert.equal(unarmed.bullets,2000)
})

test('两支有弹的10人班挡住18名来敌时，接近的兵力带来明显战损',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=setup();s.bullets=2000
  assert(stationTroops(s,1,[1,2]).ok)
  s.raidAlerts=[{id:1,siteId:1,force:18,responseSeconds:0}]
  const report=autoDefendRaid(s,1)
  assert.equal(report.outcome,'won')
  assert.equal(report.deployedTroops,20)
  assert.equal(report.kills,18)
  // 战场掩体会降低贴近掩体单位的受击伤害，双方各减一成左右；仍须有明显战损。
  assert(report.lostTroops>=5)
  assert.equal(report.recoveredWeapons.rifle,report.lostTroops)
  assert.equal(s.weaponCounts.rifle,120+report.capturedWeapons.rifle)
  assert.equal(report.capturedBullets,36);assert(s.bullets>1900&&s.bullets<2036)
  assert.deepEqual(normalizeSave(s).raidReports[0],report)
  const g=game(s),labels=[]
  g.ctx.fillText=value=>labels.push(String(value));g.openWorldMap();g.openRaid(report.id);drawModal(g)
  assert(labels.includes('我方回收')&&labels.includes('步枪')&&labels.includes(String(report.recoveredWeapons.rifle)))
  assert(labels.includes('幸存 '+(report.deployedTroops-report.lostTroops)+' 人'))
  assert(labels.includes('36 发')&&labels.includes('歼敌率 100%'))
  assert(!Object.hasOwn(report,'woundedLight'))
})

test('石坝村40人自动防守红枫林来袭39人，兵力按出发和实际战损扣除',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=freshSave(),origin=MAP_REGIONS.find(site=>site.name==='红枫林')
  const target=ALL_VILLAGES.find(site=>site.name==='石坝村')
  regionRecord(s,target.regionId).enemies=[]
  s.bullets=500;s.cookedRice=100
  assert(setFormation(s,'platoon',40).ok);assert(stationTroops(s,target.id,[1]).ok)
  assert.equal(regionEnemyTroops(s,origin.id),66)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>.375).alert
  assert.equal(alert.originId,origin.id);assert.equal(alert.force,39)
  assert.equal(regionEnemyTroops(s,origin.id),27)
  const loaded=normalizeSave(s)
  assert.equal(regionEnemyTroops(loaded,origin.id),27)
  const report=autoDefendRaid(loaded,alert.id)
  assert.equal(report.outcome,'won');assert.equal(report.kills,39)
  assert(report.lostTroops>0)
  assert.equal(loaded.troops,120-report.lostTroops)
  assert.equal(loaded.formations[0].troops,40-report.lostTroops)
  assert.equal(regionEnemyTroops(loaded,origin.id),27)
})

test('杉木林自动防守按交火规模结算，双方接近时战损更重，兵力占优时仍有战损',t=>{
  t.mock.method(Math,'random',()=>.5)
  const site=MAP_REGIONS.find(region=>region.name==='杉木林')
  const casualties=[]
  for(const [defenders,attackers] of [[400,377],[464,137]]){
    const s=freshSave()
    s.troops=500;s.weaponCounts.rifle=500;s.bullets=2000;s.cookedRice=100
    regionRecord(s,site.id).enemies=[]
    assert(loadLegacyUnit(s,'battalion',defenders).ok);assert(occupyRegion(s,site.id,[1]).ok)
    s.raidAlerts=[{id:1,siteId:site.id,force:attackers,responseSeconds:0}]
    const report=autoDefendRaid(s,1)
    assert.equal(report.outcome,'won');assert.equal(report.kills,attackers)
    assert.equal(s.troops,500-report.lostTroops)
    assert.equal(regionUnits(s,site.id)[0].troops,defenders-report.lostTroops)
    casualties.push(report.lostTroops)
  }
  assert(casualties[0]>=40)
  assert(casualties[1]>0&&casualties[1]<casualties[0])
})

test('山地遇袭时30人驻防和150人采集一起应敌，守住后幸存人员继续原进度',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=freshSave(),g=game(s),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  s.troops=180;s.weaponCounts.rifle=180;s.bullets=2000;s.cookedRice=100
  assert(loadLegacyUnit(s,'platoon',30).ok);assert(loadLegacyUnit(s,'company',150).ok)
  assert(occupyRegion(s,mountain.id,[1,2]).ok)
  assert(startGathering(s,mountain.id,[2],'ore').ok)
  const task=s.gatheringTasks[mountain.id].ore
  task.elapsed=20
  const alert=advanceRaids(s,RAID_INTERVAL,()=>.5).alert
  assert.equal(alert.force,180)
  assert(raidOrigins(alert).length>=2)
  assert.deepEqual(raidDeployment(s,alert.id).units.map(unit=>[unit.id,unit.troops]),[[1,30],[2,150]])
  const automatic=structuredClone(s)
  const report=autoDefendRaid(automatic,alert.id)
  assert.equal(report.deployedTroops,180)
  assert.equal(report.outcome,'won')
  assert.equal(automatic.gatheringTasks[mountain.id].ore.elapsed,20)
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);assert.equal(g.battle.maxHp,180)
  assert.equal(formationActivity(s,2),'battle')
  g.updateLogistics(50,()=>0);assert.equal(task.elapsed,20);assert.equal(s.materials.ore,0)
  g.battle.units[1].hp=120;g.battle.done=true;g.battle.won=true;g.finish()
  assert.equal(formationActivity(s,2),'gathering');assert.equal(task.workers,120)
  assert.deepEqual(normalizeSave(s).gatheringTasks,s.gatheringTasks)
  g.updateLogistics(40,()=>0);assert.equal(s.materials.ore,120);assert.equal(task.elapsed,0)
})

test('驻防主队阵亡时，守住据点的采集分队继续采集并保留我方控制',()=>{
  const s=freshSave(),g=game(s),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert(setFormation(s,'platoon',40).ok);assert(occupyRegion(s,mountain.id,[1]).ok)
  const branch=splitGarrisonUnit(s,1,'squad',10).unit
  assert(startGathering(s,mountain.id,[branch.id],'ore').ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>.5).alert
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);assert.equal(g.battle.maxHp,40)
  g.battle.units[0].hp=0;g.battle.done=true;g.battle.won=true;g.finish()
  assert.equal(regionOwner(s,mountain.id),'player')
  assert.deepEqual(regionUnits(s,mountain.id).map(unit=>unit.id),[branch.id])
  assert.equal(s.gatheringTasks[mountain.id].ore.workers,10)
  assert.deepEqual(normalizeSave(s),s)
})

test('自动应敌可在玩家指挥另一场战斗时结算，保留原战斗状态与未结伤亡',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  g.beginRegionBattle(enemy.id,[2,3]);const battle=g.battle
  battle.units[0].hp=0;g.updateBattle(.05)
  const losses=battle.lostTroops;assert.equal(losses,10)
  g.updateLogistics(s.raidAlerts[0].responseSeconds,()=>0)
  assert.equal(g.battle,battle);assert.equal(g.scene,'battle');assert.equal(g.modal,null)
  assert.equal(battle.lostTroops,losses)
  assert.equal(formationActivity(s,3),'battle');assert.equal(s.raidReports[0].id,alert.id)
})

test('结算后的战报不再自动清除，可单条删除或在下拉菜单中一键手动清除',t=>{
  let now=Date.now()
  t.mock.method(Date,'now',()=>now);t.mock.method(Math,'random',()=>.5)
  const s=freshSave(),g=game(s)
  s.troops=150;s.weaponCounts.rifle=150;s.bullets=20000;s.cookedRice=100
  assert(setFormation(s,'company',150).ok);assert(stationTroops(s,1,[1]).ok)
  g.updateLogistics(RAID_INTERVAL,()=>0);g.updateLogistics(s.raidAlerts[0].responseSeconds,()=>0)
  const won=s.raidReports[0]
  assert.equal(won.outcome,'won')
  const lost={...won,id:2,outcome:'lost'}
  s.raidReports.push(lost)
  // 经过很长时间并刷新存档，战报不会自动消失
  now+=600000;g.updateLogistics(1,()=>0)
  assert.deepEqual(s.raidReports.map(report=>report.id),[won.id,lost.id])
  assert.deepEqual(normalizeSave(s).raidReports.map(report=>report.id),[won.id,lost.id])
  // 在战报详情弹窗中可单条清除
  g.openWorldMap();g.openRaid(lost.id);drawModal(g)
  tapButton(g,'raid-report-delete')
  assert.deepEqual(s.raidReports.map(report=>report.id),[won.id])
  assert.equal(g.modal,null)
  // 展开左侧警报面板后可一键清除全部战报
  g.buttons=[];g.drawWorldMap()
  tapButton(g,'raid-alert-toggle');g.buttons=[];g.drawWorldMap()
  assert(g.buttons.some(button=>button.id==='raid-alert-'+won.id))
  tapButton(g,'raid-alert-clear')
  assert.deepEqual(s.raidReports,[]);assert.deepEqual(g.saved.raidReports,[])
  g.buttons=[];g.drawWorldMap()
  assert(!g.buttons.some(button=>button.id==='raid-alert-'+won.id))
  assert(!g.buttons.some(button=>button.id==='raid-alert-clear'))
})

test('村庄自动防守调动驻厂部队，失守时驻厂部队损失计入战报',t=>{
  t.mock.method(Math,'random',()=>.5)
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok)
  buildArmory(s,1);assert(startProduction(s,[1],'rifle',1).ok)
  g.updateLogistics(RAID_INTERVAL,()=>0);g.updateLogistics(s.raidAlerts[0].responseSeconds,()=>0)
  assert.deepEqual(s.raidAlerts,[]);assert.equal(s.raidReports[0].outcome,'lost')
  assert.equal(s.raidReports[0].deployedTroops,10);assert.equal(s.raidReports[0].lostTroops,10);assert(s.raidReports[0].occupied)
  assert.deepEqual(s.armoryTasks,{});assert.equal(s.facilityVillages.armory,null)
  assert.equal(formationActivity(s,1),null);assert.equal(regionOwner(s,1),'enemy')
  assert.equal(regionEnemyTroops(s,1),s.raidReports[0].enemyTroops)
  assert.equal(s.troops,110);assert.equal(s.weaponCounts.rifle,110)
  assert.deepEqual(normalizeSave(s),s)
})

test('村庄自动应敌统计武装和无枪的驻厂分队，不重复计算原编制',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=freshSave(),g=game(s)
  s.troops=150;s.bullets=20000;s.cookedRice=100
  assert(loadLegacyUnit(s,'platoon',30).ok)
  assert(loadLegacyUnit(s,'company',100,null,{rifle:20}).ok)
  assert(stationTroops(s,1,[1,2]).ok);buildArmory(s,1)
  const allocation=[{unitId:2,troops:10,type:'group'}]
  const task=startProduction(s,[2],'rifle',1,allocation)
  assert(task.ok,task.message)
  g.updateLogistics(RAID_INTERVAL,()=>0)
  const alert=s.raidAlerts[0],deployment=raidDeployment(s,alert.id)
  assert.deepEqual(deployment.units.map(unit=>[unit.id,unit.troops]),[[1,30],[2,100]])
  assert.equal(deployment.unarmedTroops,80)
  assert.deepEqual(deployment.units[1].groups.filter(group=>group.production).map(({weapon,troops})=>[weapon,troops]),[['rifle',2],[null,8]])
  g.updateLogistics(s.raidAlerts[0].responseSeconds,()=>0)
  assert.equal(s.raidReports[0].deployedTroops,130)
  assert.equal(s.raidReports[0].unarmedTroops,80)
  const staffed=s.armoryTasks.rifle
  if(s.raidReports[0].occupied)assert(!staffed)
  else assert((staffed?.workers||0)<=10)
  assert.deepEqual(normalizeSave(s).raidReports,s.raidReports)
})

test('亲自防守时驻厂全员出战，守住后按幸存人数从原进度复工',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1,2]).ok);buildArmory(s,1)
  s.formations[1].weapons.rifle=0;s.materials.ore=100;s.materials.wood=100;s.bullets=500
  assert(startProduction(s,[1,2],'rifle').ok)
  g.updateLogistics(20,()=>.5)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>.5).alert
  const deployment=raidDeployment(s,alert.id)
  assert.equal(deployment.troops,20);assert.equal(deployment.unarmedTroops,10)
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);g.updateLogistics(45,()=>.5)
  assert.equal(s.armoryTasks.rifle.elapsed,20);assert.equal(s.productionTotals.rifle,0)
  g.battle.units[0].hp=6;g.battle.units[1].hp=7;g.battle.won=true;g.battle.done=true;g.finish()
  assert.equal(s.facilityVillages.armory,1)
  assert.equal(g.result.lostTroops,7);assert.equal(s.armoryTasks.rifle.workers,13)
  assert.deepEqual(normalizeSave(s).armoryTasks,s.armoryTasks)
  g.updateLogistics(40,()=>.5);assert.equal(s.productionTotals.rifle,1)
})

test('失守时迁来的部分驻厂人员全部计入伤亡，原村的留守人员仍在',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok);assert(stationTroops(s,2,[2]).ok)
  buildArmory(s,1)
  assert(startProduction(s,[1],'pistol',1,[{unitId:1,troops:7,type:'group'}]).ok)
  assert(transferArmory(s,2).ok)
  s.raidAlerts=[{id:1,siteId:2,force:12,responseSeconds:0}]
  assert.equal(raidDeployment(s,1).troops,17)
  g.beginRaid(1);g.battle.done=true;g.finish()
  assert.equal(g.result.lostTroops,7);assert.equal(s.troops,113)
  assert.deepEqual(s.garrisons[1],[1]);assert.equal(s.formations.find(unit=>unit.id===1).troops,3)
  assert.equal(regionOwner(s,2),'enemy');assert.deepEqual(s.armoryTasks,{})
  assert.equal(s.facilityVillages.armory,null)
  assert.deepEqual(normalizeSave(s),s)
  const legacy={...s,facilityVillages:{armory:2}}
  assert.equal(normalizeSave(legacy).facilityVillages.armory,null)
})

test('本村待命分队与上级一起防守，外出代耕人员避开战损并在失守后撤回',()=>{
  const s=freshSave(),g=game(s)
  assert(setFormation(s,'platoon',40).ok);assert(stationTroops(s,1,[1]).ok)
  buildArmory(s,1)
  const branch=splitGarrisonUnit(s,1,'squad',10).unit
  const field=MAP_FIELDS.find(field=>field.villageId===1)
  assert(startFarming(s,'help',7,field.crop,[1],field.id,[{unitId:1,troops:7,type:'group'}]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);const b=g.battle
  assert.deepEqual(b.units.map(unit=>[unit.id,unit.maxHp]),[[1,23],[branch.id,10]])
  assert.equal(farmTaskAt(s,field.id).workers,7)
  const second=startProduction(s,[1],'rifle',1,[{unitId:1,troops:7,type:'group'}])
  assert.match(second.message,/可派人数不足/)
  for(const unit of b.units)unit.hp=0
  b.done=true;b.won=false;g.finish()
  assert.equal(g.result.lostTroops,33);assert.equal(s.weaponCounts.rifle,87)
  assert.equal(s.formations.find(unit=>unit.id===1).troops,7);assert.equal(farmTaskAt(s,field.id),null)
  assert.equal(formationActivity(s,1),null);assert.equal(regionOwner(s,1),'enemy')
})

test('驻军全灭扣兵扣枪且不产生伤员，清除据点驻防',()=>{
  const g=game(),s=g.save,mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert(occupyRegion(s,mountain.id,[1]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id)
  const b=g.battle;b.units[0].hp=0;b.done=true;b.won=false;g.finish()
  assert.equal(g.result.lostTroops,10)
  assert.equal(s.troops,110);assert.equal(s.weaponCounts.rifle,110)
  assert.deepEqual(s.raidAlerts,[]);assert.deepEqual(regionRecord(s,mountain.id).garrisonIds,[])
  assert.equal(regionOwner(s,mountain.id),'enemy');assert.equal(regionEnemyTroops(s,mountain.id),alert.force)
})

test('原排与一个分队同时阵亡时，仍在别村生产的2班继承1排，保留任务和实际兵力',()=>{
  const s=freshSave(),g=game(s),labels=[]
  assert(setFormation(s,'platoon',40).ok);assert(stationTroops(s,1,[1]).ok)
  const fallen=splitGarrisonUnit(s,1,'squad',10).unit,survivor=splitGarrisonUnit(s,1,'squad',10).unit
  assert.equal(formationName(survivor),'1排-2班')
  assert(stationTroops(s,1,[fallen.id]).ok);assert(stationTroops(s,2,[survivor.id]).ok)
  buildArmory(s,2);assert(startProduction(s,[survivor.id],'rifle',2).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);const battle=g.battle
  assert.deepEqual(battle.units.map(unit=>unit.id),[1,fallen.id])
  for(const actor of battle.units)actor.hp=0
  g.updateBattle(.05)
  assert.equal(g.result.lostTroops,30);assert.equal(s.troops,90);assert.equal(s.weaponCounts.rifle,90)
  assert.deepEqual(s.formations.map(unit=>unit.id),[survivor.id]);assert.equal(formationName(survivor),'1排')
  assert.equal(survivor.type,'platoon');assert.equal(survivor.troops,10);assert.equal(survivor.weapons.rifle,10)
  assert.equal(survivor.splitParent,undefined);assert.deepEqual(s.garrisons[2],[survivor.id]);assert.deepEqual(s.armoryTasks.rifle.unitIds,[survivor.id])
  g.save=normalizeSave(s);assert.deepEqual(g.save,s)
  g.home();g.openFormationList('platoon');g.ctx.fillText=value=>labels.push(String(value));drawModal(g)
  assert(labels.includes('1排'));assert(!labels.includes('1排-2班'))
})

test('原编制阵亡而多个分队存活时，只继承一个番号，其余分队归到新上级',()=>{
  const s=freshSave(),g=game(s)
  assert(loadLegacyUnit(s,'platoon',30).ok);assert(stationTroops(s,1,[1]).ok)
  const first=splitGarrisonUnit(s,1,'squad',10).unit,second=splitGarrisonUnit(s,1,'squad',11).unit
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);const battle=g.battle
  battle.units[0].hp=0;g.updateBattle(.05)
  assert.equal(battle.done,false);assert.equal(formationName(first),'1排');assert.equal(first.troops,10)
  assert.equal(battle.units.find(unit=>unit.id===first.id).name,'1排')
  assert.equal(second.splitParent,first.id);assert.equal(formationName(second),'1排-2班');assert.equal(formationOccupancy(s,first.id),21)
})

test('内圈村庄失守时摧毁兵工厂，刷新后可夺回但需重新建厂',()=>{
  const g=game(),s=g.save,village=MAP_SITES[0],painted=[]
  g.ctx.fill=()=>painted.push(g.ctx.fillStyle)
  assert(stationTroops(s,village.id,[1]).ok)
  buildArmory(s,village.id)
  assert(startMarch(s,'village',village.id,[3]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id);const b=g.battle
  b.update(1.1);b.enemies[0].hp=3.2;b.units[0].hp=6
  g.open('retreat');drawModal(g);tapButton(g,'confirm-retreat')
  assert.equal(g.result.raid.occupied,true);assert.equal(regionEnemyTroops(s,village.id),4)
  assert.equal(g.saved.facilityVillages.armory,null)
  assert.deepEqual(g.saved.materials,{ore:0,wood:0,grass:0})
  assert.equal(formationActivity(s,1),null);assert.equal(formationActivity(s,3),'march')
  assert.equal(s.formations[0].troops,6);assert.equal(s.garrisons[village.id],undefined)
  assert.equal(stationTroops(s,village.id,[2]).ok,false)
  g.save=normalizeSave(g.saved);assert.equal(regionOwner(g.save,village.id),'enemy')
  assert.deepEqual(g.save.marchingOrders[0].unitIds,[3])
  g.home();focusCamera(g.mapCamera,village);g.buttons=[];g.drawWorldMap()
  assert(painted.includes(MAP_FLAG_COLORS.enemy));assert(g.buttons.find(button=>button.id==='map-site-'+village.id).flagHit)
  tapButton(g,'map-site-'+village.id);assert.equal(g.modal,'region');drawModal(g)
  tapButton(g,'region-dispatch');assert.equal(g.modal,'campaign-deploy');drawModal(g)
  tapButton(g,'deployment-unit-2');drawModal(g);tapButton(g,'deployment-confirm')
  g.updateMapMarches(1000);assert.equal(g.battle.regionId,village.id);assert.equal(g.battle.pending,1)
  for(let i=0;i<20&&!g.battle.done;i++){for(const unit of g.battle.enemies)unit.hp=0;g.battle.update(.5)}
  assert(g.battle.won);g.finish()
  assert.equal(regionOwner(g.save,village.id),'player');assert.deepEqual([...g.save.garrisons[village.id]].sort(),[2,3])
  assert.equal(regionOwner(normalizeSave(g.save),village.id),'player')
  assert.equal(g.save.facilityVillages.armory,null);assert.deepEqual(g.save.armoryTasks,{})
  assert.equal(placeVillageFacility(g.save,'armory',village.id).ok,false)
  buildArmory(g.save,village.id)
})

test('自动防守战败后，来袭部队占领原据点并保存实际剩余守军',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok);s.formations[0].weapons.rifle=0
  buildArmory(s,1)
  g.updateLogistics(RAID_INTERVAL,()=>0);g.updateLogistics(s.raidAlerts[0].responseSeconds,()=>0)
  const report=s.raidReports[0]
  assert.equal(report.outcome,'lost');assert.equal(report.occupied,true)
  assert.equal(report.enemyTroops,report.force);assert.equal(regionOwner(s,1),'enemy')
  assert.equal(s.facilityVillages.armory,null)
  assert.equal(g.scene,'world-map');assert.match(g.message,/敌军占领/)
  assert.deepEqual(normalizeSave(s),s)
})

test('城池失守时保存敌军守备编制与实际存活人数',()=>{
  const g=game(),s=g.save,city=MAP_CITIES[0]
  regionRecord(s,city.id).enemies=[]
  assert(occupyRegion(s,city.id,[1]).ok)
  assert(stationTroops(s,1,[2]).ok)
  const before=new Map(MAP_REGIONS.map(site=>[site.id,regionEnemyTroops(s,site.id)]))
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(alert.siteId,city.id);assert.equal(alert.force,1500)
  assert.equal(regionEnemyTroops(s,alert.originId),before.get(alert.originId)-alert.force)
  const vacated=normalizeSave(s)
  assert(recallRegion(vacated,city.id,1).ok)
  const restoredVacated=normalizeSave(vacated)
  assert.deepEqual(advanceRaids(restoredVacated,alert.march.duration-1,()=>0).due,[])
  assert.equal(regionOwner(restoredVacated,city.id),'neutral')
  assert.deepEqual(advanceRaids(restoredVacated,1,()=>0).due,[alert.id])
  assert(autoDefendRaid(restoredVacated,alert.id).occupied)
  assert.equal(regionEnemyTroops(restoredVacated,city.id),1500)
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id)
  assert.equal(g.battle.regionEnemyQueue.reduce((sum,unit)=>sum+unit.troops,0),1500)
  assert(isEnemyFormationListValid(g.battle.regionEnemyQueue),'攻城混编敌军各分队编制与人数必须一一对应')
  assert.deepEqual(new Set(g.battle.regionEnemyQueue.map(unit=>unit.weapon)),new Set(['rifle','pistol','machinegun','mortar','sniper']))
  g.battle.units[0].hp=0;g.battle.done=true;g.finish()
  const loaded=normalizeSave(s)
  assert.equal(regionOwner(loaded,city.id),'enemy')
  assert(isEnemyFormationListValid(regionRecord(loaded,city.id).enemies))
  assert.equal(regionEnemyTroops(loaded,city.id),alert.force)
})

test('城池兵工厂的工作人员参加守城，失守仅摧毁该城的工厂',()=>{
  const g=game(),s=g.save,city=MAP_CITIES[0]
  regionRecord(s,city.id).enemies=[]
  assert(occupyRegion(s,city.id,[1]).ok)
  assert(stationTroops(s,1,[2]).ok)
  buildArmory(s,1);buildArmory(s,city.id)
  assert(startProduction(s,[1],'rifle',city.id).ok)
  assert(startProduction(s,[2],'rifle',1).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert.equal(alert.siteId,city.id)
  const deployment=raidDeployment(s,alert.id)
  assert.equal(deployment.troops,10)
  assert.equal(deployment.units[0].groups[0].production,'second:rifle')
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===alert.id))
  g.beginRaid(alert.id)
  g.battle.units[0].hp=0;g.battle.done=true;g.finish()
  assert.equal(regionOwner(s,city.id),'enemy')
  assert.equal(s.facilityVillages.secondArmory,undefined)
  assert.deepEqual(Object.keys(s.armoryTasks),['rifle'])
  assert.equal(s.facilityVillages.armory,1)
  assert.deepEqual(normalizeSave(s),s)
})

test('周边单据点兵力不足时，敌军可联合多个周边据点合兵进攻并完整存档、多路行军与退回',()=>{
  const s=freshSave(),g=game(s),target=MAP_SITES[0]
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  const nearby=OCCUPIABLE_SITES
    .filter(site=>site.id!==(target.regionId||target.id)&&site.type!=='city')
    .sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y))
    .slice(0,3)
  regionRecord(s,nearby[0].id).enemies=[{name:'东哨敌排',type:'company',weapon:'rifle',troops:65}]
  regionRecord(s,nearby[1].id).enemies=[{name:'西哨敌排',type:'company',weapon:'rifle',troops:65}]
  regionRecord(s,nearby[2].id).enemies=[{name:'北哨敌排',type:'company',weapon:'rifle',troops:65}]
  s.troops=150;s.weaponCounts.rifle=150;s.bullets=2000;s.cookedRice=100
  assert(setFormation(s,'company',150).ok);assert(stationTroops(s,target.id,[1]).ok)

  // 三个据点合兵凑足150人，而不是单独送65人送死。
  g.openWorldMap();g.updateLogistics(RAID_INTERVAL-1,()=>.5)
  s.enemyOccupationElapsed=0
  g.updateLogistics(1,()=>.5)
  const alert=s.raidAlerts[0]
  assert(alert)
  assert.equal(alert.force,150)
  const origins=raidOrigins(alert)
  assert.equal(origins.length,3)
  assert.deepEqual(new Set(origins.map(item=>item.originId)),new Set(nearby.map(site=>site.id)))
  assert.equal(origins.reduce((sum,item)=>sum+item.force,0),150)
  for(const item of origins){
    assert.equal(regionEnemyTroops(s,item.originId),65-item.force)
  }
  assert(g.message.includes('联军合兵'))

  // 多路行军绘制每个参战据点的路线和行军标记，且刷新存档完整保留。
  const marches=raidMarches(alert)
  assert.equal(marches.length,3)
  const labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  g.openRaid(alert.id);drawModal(g)
  assert(labels.some(line=>line.includes('联军进攻（3处）')))
  tapButton(g,'raid-route')
  labels.length=0;g.buttons=[];g.drawWorldMap()
  assert(labels.some(line=>line.includes('联军·')))
  const loaded=normalizeSave(s)
  assert.deepEqual(loaded.raidAlerts,s.raidAlerts)

  // 撤空我方驻军取消本次袭扰时，各路联军分别退回原出发据点。
  assert(recallGarrison(loaded,target.id,1).ok)
  advanceRaids(loaded,1,()=>0)
  assert.deepEqual(loaded.raidAlerts,[])
  for(const site of nearby)assert.equal(regionEnemyTroops(loaded,site.id),65)
})

test('周边据点联合兵力仍明显不足时按兵不动；多据点凑足一团后可联手反攻城池',()=>{
  const s=freshSave(),target=MAP_SITES[0]
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  const nearby=OCCUPIABLE_SITES
    .filter(site=>site.id!==(target.regionId||target.id)&&site.type!=='city')
    .sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y))
    .slice(0,3)
  // 周边三处合计只有180人，而我方驻守500人，绝不傻乎乎来送人头。
  for(const site of nearby)regionRecord(s,site.id).enemies=[{name:'敌1排',type:'platoon',weapon:'rifle',troops:60}]
  s.troops=500;s.weaponCounts.rifle=500;s.cookedRice=100
  assert(setFormation(s,'battalion',500).ok);assert(stationTroops(s,target.id,[1]).ok)
  assert.equal(advanceRaids(s,RAID_INTERVAL,()=>.5).alert,null)
  for(const site of nearby)assert.equal(regionEnemyTroops(s,site.id),60)

  // 玩家占领城池后，周边三处各600人（单处均不足一团1500人）可联军凑满1500人反攻城池。
  const city=MAP_CITIES[0]
  assert(recallGarrison(s,target.id,1).ok)
  assert(occupyRegion(s,city.id,[1]).ok)
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  const cityNearby=OCCUPIABLE_SITES
    .filter(site=>site.id!==city.id&&site.type!=='city')
    .sort((a,b)=>Math.hypot(a.x-city.x,a.y-city.y)-Math.hypot(b.x-city.x,b.y-city.y))
    .slice(0,3)
  for(const site of cityNearby)regionRecord(s,site.id).enemies=[{name:'敌1营',type:'battalion',weapon:'rifle',troops:600}]
  const cityAlert=advanceRaids(s,RAID_INTERVAL,()=>.5).alert
  assert(cityAlert)
  assert.equal(cityAlert.siteId,city.id)
  assert.equal(cityAlert.force,1500)
  assert.equal(raidOrigins(cityAlert).length,3)
  assert.deepEqual(normalizeSave(s).raidAlerts,s.raidAlerts)
})

test('敌占城池和村庄定时征兵，警戒等级越高速度越快并混编机枪/狙击/迫击炮；清空敌城后兵源断绝',()=>{
  const s=freshSave(),city=MAP_CITIES[0],enemyVillage=OCCUPIABLE_SITES.find(site=>site.type==='village'&&site.enemyTroops>0)
  assert.equal(enemyAlertStatus(s).level,1)
  const cityBefore=regionEnemyTroops(s,city.id),villageBefore=regionEnemyTroops(s,enemyVillage.id)
  // 常态下满一个征兵周期，敌城和敌村均补充兵力
  const lv1=advanceEnemyGrowth(s,ENEMY_RECRUIT_INTERVAL,()=>.5)
  assert(lv1.recruited>0)
  assert(regionEnemyTroops(s,city.id)>cityBefore)
  assert(regionEnemyTroops(s,enemyVillage.id)>villageBefore)
  assert.deepEqual(normalizeSave(s).mapRegions[city.id],s.mapRegions[city.id])

  // 玩家总兵力达到总动员/决战反扑门槛后，敌方警戒升至 Lv.4，征兵更快且混编轻机枪/狙击枪/迫击炮
  s.troops=16000
  const high=enemyAlertStatus(s)
  assert.equal(high.level,4);assert.equal(high.label,'决战反扑')
  const cityBeforeHigh=regionEnemyTroops(s,city.id)
  const fastInterval=Math.max(60,Math.round(ENEMY_RECRUIT_INTERVAL/high.rateMultiplier))
  const lv4=advanceEnemyGrowth(s,fastInterval,()=>.5)
  assert(lv4.recruited>0)
  assert(regionEnemyTroops(s,city.id)>cityBeforeHigh)
  const cityWeapons=new Set(regionRecord(s,city.id).enemies.map(unit=>unit.weapon))
  assert(cityWeapons.has('machinegun')&&cityWeapons.has('sniper')&&cityWeapons.has('mortar'))
  // 存档读档完整保留城内多兵种编制
  assert.deepEqual(normalizeSave(s).mapRegions[city.id],s.mapRegions[city.id])

  // 敌城全部被清空后，敌方进入兵源断绝状态，停止征兵和增援
  for(const c of MAP_CITIES)regionRecord(s,c.id).enemies=[]
  assert.equal(enemyAlertStatus(s).collapsed,true)
  const villageAfterCollapse=regionEnemyTroops(s,enemyVillage.id)
  const collapsed=advanceEnemyGrowth(s,ENEMY_RECRUIT_INTERVAL*2,()=>.5)
  assert.equal(collapsed.recruited,0);assert.equal(collapsed.reinforced,null)
  assert.equal(regionEnemyTroops(s,enemyVillage.id),villageAfterCollapse)
})

test('敌城定期沿公路向前线据点增援，途中可存档保留，抵达汇入守军，遇我方驻军则半路被伏击拦截',()=>{
  const s=freshSave(),g=game(s)
  // 留下一座敌城和一个距离在增援半径内的弱小敌占前线据点
  const city=MAP_CITIES[0]
  const outpost=OCCUPIABLE_SITES.find(site=>site.type==='mountain'&&site.enemyTroops>0&&Math.hypot(site.x-city.x,site.y-city.y)<=3600)
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  regionRecord(s,city.id).enemies=[{name:'敌1师',type:'division',weapon:'rifle',troops:3600}]
  regionRecord(s,outpost.id).enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:20}]
  s.troops=5200;s.weaponCounts.rifle=5200 // Lv.3 总动员
  assert(setFormation(s,'battalion',500).ok)

  const reinforceInterval=Math.max(90,Math.round(ENEMY_REINFORCE_INTERVAL/enemyAlertStatus(s).rateMultiplier))
  const dispatched=advanceEnemyGrowth(s,reinforceInterval,()=>.5)
  const order=dispatched.reinforced
  assert(order)
  assert.equal(order.originId,city.id)
  assert.equal(order.siteId,outpost.villageId??outpost.id)
  assert(order.force>=80)
  assert.equal(regionEnemyTroops(s,city.id),3600+dispatched.recruited-order.force)
  assert(order.sentUnits.some(unit=>unit.weapon==='mortar'||unit.weapon==='machinegun'))
  // 途中可保存并在大地图绘制增援标记
  const mid=normalizeSave(s)
  assert.deepEqual(mid.enemyReinforcement,order)
  assert(raidMarches(mid.enemyReinforcement).length===1)

  // 分支1：放任其抵达后，援军并入前线据点守军
  const arrived=advanceEnemyGrowth(mid,order.march.duration,()=>.5)
  assert.equal(arrived.arrived.id,order.id)
  assert.equal(mid.enemyReinforcement,null)
  assert.equal(regionEnemyTroops(mid,outpost.id),20+order.force)
  assert.deepEqual(normalizeSave(mid).mapRegions[outpost.id],mid.mapRegions[outpost.id])

  // 分支2：若援军沿路经过我方驻军据点，则被半路伏击拦截为驻地警报
  const routeStops=roadMarch(raidSite(order.siteId),order.originId).stops
  if(routeStops.length){
    const ambushId=routeStops[0].siteId
    const ambushSite=raidSite(MAP_REGIONS.find(r=>r.id===ambushId)?.villageId??ambushId)
    if(ambushSite.type==='village')assert(stationTroops(s,ambushSite.id,[1]).ok)
    else assert(occupyRegion(s,ambushSite.id,[1]).ok)
    const ambushed=advanceEnemyGrowth(s,order.march.duration,()=>.5)
    assert(ambushed.intercepted)
    assert.equal(ambushed.intercepted.siteId,ambushSite.id)
    assert.equal(ambushed.intercepted.interceptedTargetId,order.siteId)
    assert.equal(s.enemyReinforcement,null)
    assert.equal(s.raidAlerts.length,1)
    // 拦截后的战斗保留敌军援兵的升级武器
    const battle=makeRaidBattle(raidDeployment(s,ambushed.intercepted.id),s)
    assert(battle.regionEnemyQueue.some(unit=>unit.weapon!=='rifle'))
  }
  // 确认展开左侧警报面板后能正常绘制敌军态势
  g.openWorldMap();const labels=[];g.ctx.fillText=value=>labels.push(String(value));g.drawWorldMap()
  tapButton(g,'raid-alert-toggle');labels.length=0;g.buttons=[];g.drawWorldMap()
  assert(labels.some(line=>line.includes('敌军态势')))
})

test('我的部队总览与分类列表人数包含分出的下级分队，与顶部已编人数一致',()=>{
  const s=freshSave(),g=game(s)
  s.troops=2000;s.weaponCounts.rifle=2000
  assert(setFormation(s,'regiment',1592).ok)
  assert(stationTroops(s,1,[1]).ok)
  assert(splitGarrisonUnit(s,1,'battalion',600).ok)
  assert.equal(s.formations[0].troops,992)
  const labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  g.open('formation');g.drawModal()
  assert(labels.includes('1,592 人'))
  assert(!labels.includes('992 人'))
  labels.length=0
  g.openFormationList('regiment');g.drawModal()
  assert(labels.includes('团级部队 · 1 支 / 1,592 人'))
})

test('同时存在多条村庄敌袭警报时，点击亲自指挥接管其中一场不会报错卡死',()=>{
  const s=freshSave(),g=game(s)
  s.troops=100;s.weaponCounts.rifle=100;s.bullets=2000;s.cookedRice=100
  assert(loadLegacyUnit(s,'platoon',30).ok);assert(loadLegacyUnit(s,'platoon',30).ok)
  assert(stationTroops(s,1,[1]).ok);assert(stationTroops(s,2,[2]).ok)
  const first=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  const second=advanceRaids(s,RAID_INTERVAL,()=>0).alert
  assert(first&&second&&first.siteId!==second.siteId)
  reachTarget(g.save,g.save.raidAlerts.find(item=>item.id===first.id))
  g.beginRaid(first.id)
  assert.equal(g.scene,'battle')
  assert.doesNotThrow(()=>g.updateLogistics(1,()=>0))
  assert.equal(g.battle.raidId,first.id)
})

test('同等规模敌袭中，亲自指挥依托掩体防守的战损明显低于无人自动应敌',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=freshSave()
  s.troops=2000;s.weaponCounts.rifle=2000;s.bullets=50000;s.grenades=50;s.cookedRice=500
  assert(loadLegacyUnit(s,'regiment',1000).ok);assert(stationTroops(s,1,[1]).ok)
  const alert=advanceRaids(s,RAID_INTERVAL,()=>.5).alert
  assert(alert&&alert.force===1000)
  const dep=raidDeployment(s,alert.id)
  const autoBattle=makeRaidBattle(dep,structuredClone(s))
  resolveRaidAutomatically(autoBattle)
  const autoLost=1000-Math.ceil(autoBattle.hp)

  const manualBattle=makeRaidBattle(dep,structuredClone(s))
  manualBattle.toggleFire('grenades')
  const u0=manualBattle.units[0]
  const cover=manualBattle.covers.filter(c=>!c.solid&&c.x<1500).sort((a,b)=>Math.hypot(a.x-u0.x,a.y-u0.y)-Math.hypot(b.x-u0.x,b.y-u0.y))[0]
  if(cover)u0.target={x:cover.x-24,y:cover.y}
  for(let i=0;i<180/.05&&!manualBattle.done;i++){
    const u=manualBattle.units[0],e=manualBattle.enemies.find(x=>x.hp>0)
    if(e&&Math.hypot(e.x-u.x,e.y-u.y)<600&&manualBattle.shotBlocked(u,e,'rifle'))u.target={x:e.x,y:e.y}
    manualBattle.update(.05)
  }
  const manualLost=1000-Math.ceil(manualBattle.hp)
  assert.equal(manualBattle.won,true)
  assert(manualLost<autoLost,`期望亲自指挥伤亡(${manualLost})低于自动应敌(${autoLost})`)
})

test('敌人装备按稀有度与编制规模逐级解锁：连级带轻机枪、营级加迫击炮、团级才出最稀有的狙击枪，且每次来袭均带手榴弹',()=>{
  const s=freshSave()
  s.troops=2000;s.weaponCounts.rifle=2000;s.bullets=50000
  // 武器稀有度顺序：普通(步枪/手枪) < 精良(轻机枪) < 稀有(迫击炮) < 极稀有(狙击枪)
  assert.equal(weaponById('rifle').rarity,'普通')
  assert.equal(weaponById('pistol').rarity,'普通')
  assert.equal(weaponById('machinegun').rarity,'精良')
  assert.equal(weaponById('mortar').rarity,'稀有')
  assert.equal(weaponById('sniper').rarity,'极稀有')
  assert(weaponById('sniper').rarityTier>weaponById('mortar').rarityTier)
  assert(weaponById('mortar').rarityTier>weaponById('machinegun').rarityTier)
  assert(weaponById('machinegun').rarityTier>weaponById('rifle').rarityTier)

  const check=(force,expectedWeapons,forbiddenWeapons=[])=>{
    const alert={id:1,siteId:1,originId:'region-city-se',force,responseSeconds:0,sentUnits:[{name:'敌军',type:'regiment',weapon:'rifle',troops:force}]}
    const dep={alert,site:{id:1,name:'柳树村',type:'village'},units:[{id:1,type:'regiment',name:'1团',troops:1000,groups:[{weapon:'rifle',troops:1000}]}],troops:1000}
    const battle=makeRaidBattle(dep,s)
    assert(battle.enemyGrenades>=2,'每次来袭敌军均应携带手榴弹')
    const weapons=new Set(battle.regionEnemyQueue.map(unit=>unit.weapon))
    for(const w of expectedWeapons)assert(weapons.has(w),`兵力 ${force} 应携带 ${w}`)
    for(const w of forbiddenWeapons)assert(!weapons.has(w),`兵力 ${force} 不应越级携带 ${w}`)
    return battle
  }
  const small=check(30,['rifle'],['pistol','machinegun','mortar','sniper'])
  check(120,['rifle','pistol','machinegun'],['mortar','sniper'])
  check(450,['rifle','pistol','machinegun','mortar'],['sniper'])
  const regBattle=check(1500,['rifle','pistol','machinegun','mortar','sniper'])
  // 同编制下狙击枪人数始终明显少于迫击炮，迫击炮少于轻机枪，轻机枪少于步枪
  for(const force of [1500,4000,8000,15000]){
    const units=buildEnemyUnitsByMix(force)
    const count=w=>units.filter(u=>u.weapon===w).reduce((n,u)=>n+u.troops,0)
    assert(count('sniper')>0&&count('sniper')<count('mortar')&&count('mortar')<count('machinegun')&&count('machinegun')<count('rifle'),`兵力 ${force} 稀有度比例不对`)
  }
  // 高警戒等级只加速征兵，不会让几十人小村庄越级刷出机枪、迫击炮或狙击枪
  const highAlert=freshSave(),smallVillage=OCCUPIABLE_SITES.find(site=>site.type==='village'&&site.strategic)
  for(const rec of Object.values(highAlert.mapRegions))rec.enemies=[]
  regionRecord(highAlert,MAP_CITIES[0].id).enemies=buildEnemyUnitsByMix(2000)
  regionRecord(highAlert,smallVillage.id).enemies=buildEnemyUnitsByMix(40)
  highAlert.troops=20000
  assert.equal(enemyAlertStatus(highAlert).level,4)
  advanceEnemyGrowth(highAlert,120,()=>.5)
  const smallTroops=regionEnemyTroops(highAlert,smallVillage.id)
  if(smallTroops<120){
    const wSet=new Set(regionRecord(highAlert,smallVillage.id).enemies.map(u=>u.weapon))
    assert.deepEqual(wSet,new Set(['rifle']),'不足连级的小据点即使高警戒也不应越级刷出稀有武器')
  }
  // 商城、仓库与地区情报不显示武器品质标签；据点地区情报与大地图名牌均显示敌军编制级别
  const g=game(s),labels=[]
  g.ctx.fillText=v=>labels.push(String(v))
  g.open('shop');drawModal(g)
  for(const rarity of ['普通','精良','稀有','极稀有'])assert(!labels.includes(rarity),`商城不应显示武器品质标签 ${rarity}`)
  labels.length=0;g.openRegion(MAP_CITIES[0].id);drawModal(g)
  assert(labels.some(line=>line.includes('师级守军 · 10,000 人')))
  for(const rarity of ['普通','精良','稀有','极稀有'])assert(!labels.includes(rarity),`地区情报不应显示武器品质标签 ${rarity}`)
  assert(regBattle.regionEnemyQueue.length>0)
  // 近距交战时敌军会实际向我军投掷手榴弹并产生敌方手榴弹爆炸特效
  small.pending=0
  small.enemies=[{name:'来袭敌1队',type:'platoon',weapon:'rifle',hp:30,maxHp:30,x:small.units[0].x+80,y:small.units[0].y,cool:99}]
  small.units[0].fire.bullets=false
  small.update(.1)
  assert(small.enemyGrenadesSpent>0,'敌军进入投弹距离后应投掷手榴弹')
  assert(small.bursts.some(b=>b.kind==='grenade'&&b.hostile===true))
})

test('村庄驻军分出留村待命的分队时，大地图与村庄管理界面均计入留村总兵力，派走后实时扣减',()=>{
  const s=freshSave(),g=game(s)
  s.troops=1500;s.weaponCounts.rifle=1500
  assert(loadLegacyUnit(s,'regiment',1000).ok)
  assert(stationTroops(s,6,[1]).ok)
  const split=splitGarrisonUnit(s,1,'battalion',450)
  assert(split.ok)
  const labels=[]
  g.ctx.fillText=value=>labels.push(String(value))
  // 村庄管理标题显示 2 支 / 1,000 人
  g.openVillage(6);drawModal(g)
  assert(labels.includes('驻军 2 支 / 1,000 人 · 守护本村乡亲'))
  // 大地图牌子显示 驻军 1,000人
  labels.length=0;g.openWorldMap();focusCamera(g.mapCamera,mapLocation(6));g.buttons=[];g.drawWorldMap()
  assert(labels.includes('驻军 1,000人'))
  // 将 450 人分队派往其他据点后，白杨村回落为 驻军 550人
  assert(startMarch(s,'village',2,[split.unit.id]).ok)
  labels.length=0;g.buttons=[];g.drawWorldMap()
  assert(labels.includes('驻军 550人'))
})

test('来敌约我方一半兵力时，自动应敌产生合理战损而不再出现极低失真战损',()=>{
  const s=freshSave()
  s.troops=2000;s.weaponCounts.rifle=2000;s.bullets=50000;s.cookedRice=500
  const alert={id:1,siteId:5,originId:'region-city-nw',force:356,responseSeconds:0,sentUnits:[{name:'敌军',type:'regiment',weapon:'rifle',troops:356}]}
  const dep={alert,site:{id:5,name:'枣林村',type:'village'},units:[{id:1,type:'battalion',name:'1营',troops:671,groups:[{weapon:'rifle',troops:671}]}],troops:671}
  const ab=makeRaidBattle(dep,structuredClone(s))
  resolveRaidAutomatically(ab)
  const lost=671-Math.ceil(ab.hp)
  assert.equal(ab.won,true)
  assert(lost>=55&&lost<=220,`356人攻打671人自动应敌应造成合理战损，实际伤亡 ${lost} 人`)
})

test('无敌军的据点与村庄也可直接整支调派已驻防他处的部队，与有敌军据点一致且不重复派本地驻军',()=>{
  const s=freshSave(),g=game(s)
  s.troops=1500;s.weaponCounts.rifle=1500
  assert(setFormation(s,'battalion',500).ok)
  assert(setFormation(s,'battalion',500).ok)
  assert(stationTroops(s,1,[1]).ok)
  const neutral=MAP_REGIONS.find(site=>!site.enemyTroops&&site.type==='mountain')
  assert(occupyRegion(s,neutral.id,[2]).ok)
  // 打开无敌军山地据点的派驻名单：驻防在 1 号村的 1 营可直接勾选并全选，已驻防在本地的 2 营不可再勾选
  g.openRegionDeployment(neutral.id);drawModal(g)
  assert(g.buttons.some(b=>b.id==='deployment-all'))
  assert(g.buttons.some(b=>b.id==='deployment-unit-1'))
  assert(!g.buttons.some(b=>b.id==='deployment-unit-2'))
  click(g,'deployment-all');drawModal(g)
  assert.deepEqual(g.deploymentIds,[1])
  click(g,'deployment-confirm')
  assert.equal(villageUnits(s,1).length,0)
  assert.equal(s.marchingOrders.length,1)
  assert.equal(s.marchingOrders[0].originId,1)
  assert.equal(s.marchingOrders[0].originStationed,true)
  g.updateMapMarches(10000)
  assert.deepEqual(regionUnits(s,neutral.id).map(u=>u.id).sort(),[1,2])

  // 无敌军村庄的「调入驻军」同样可直接调派驻防在据点的整支部队
  g.openVillageStation(2,true);drawModal(g)
  assert(g.buttons.some(b=>b.id==='station-all'))
  assert(g.buttons.some(b=>b.id==='station-unit-1'))
  click(g,'station-unit-1');drawModal(g)
  click(g,'station-confirm')
  assert.deepEqual(regionUnits(s,neutral.id).map(u=>u.id),[2])
  g.updateMapMarches(10000)
  assert.deepEqual(villageUnits(s,2).map(u=>u.id),[1])
})

test('分出的连/营等可再分兵的驻防分队调出后再调回原驻地，村庄与地区界面均显示合回上级并可正常合回',()=>{
  const s=freshSave(),g=game(s)
  s.troops=1200;s.weaponCounts.rifle=1200
  assert(loadLegacyUnit(s,'regiment',1000).ok)
  assert(stationTroops(s,1,[1]).ok)
  // 1团分出 1团-1连（120人，仍可继续分出排/班），先调往2号村驻防，再调回1号村驻防
  const split=splitGarrisonUnit(s,1,'company',120)
  assert(split.ok)
  const branchId=split.unit.id
  assert(startMarch(s,'village',2,[branchId]).ok)
  g.updateMapMarches(10000)
  assert.deepEqual(villageUnits(s,2).map(u=>u.id),[branchId])
  // 在2号村（无原上级1团）：不显示「合回上级」和「撤回总部」，转移入口在村庄管理顶部
  g.openVillage(2);drawModal(g)
  assert(!g.buttons.some(b=>b.id==='village-rejoin-'+branchId))
  assert(!g.buttons.some(b=>b.id==='village-recall-'+branchId))
  assert(g.buttons.some(b=>b.id==='village-split-'+branchId))
  assert(g.buttons.some(b=>b.id==='village-transfer'))
  assert(!g.buttons.some(b=>b.id==='village-transfer-'+branchId))
  assert(startMarch(s,'village',1,[branchId]).ok)
  g.updateMapMarches(10000)
  assert.deepEqual(villageUnits(s,1).map(u=>u.id).sort(),[1,branchId])

  // 打开1号村管理：1团-1连同时拥有「合回上级」与「分出部队」，点击合回上级成功合并回1团
  g.openVillage(1);drawModal(g)
  assert(g.buttons.some(b=>b.id==='village-split-'+branchId))
  assert(g.buttons.some(b=>b.id==='village-rejoin-'+branchId))
  click(g,'village-rejoin-'+branchId)
  assert.deepEqual(villageUnits(s,1).map(u=>u.id),[1])
  assert.equal(s.formations.find(u=>u.id===1).troops,1000)

  // 非村庄战略据点同样支持：分出连级分队调走再调回后同时显示「合回上级」与「分出部队」
  const neutral=MAP_REGIONS.find(site=>!site.enemyTroops&&site.type==='mountain')
  assert(startMarch(s,'region',neutral.id,[1]).ok)
  g.updateMapMarches(10000)
  const split2=splitGarrisonUnit(s,1,'company',120)
  assert(split2.ok)
  assert(startMarch(s,'village',2,[split2.unit.id]).ok)
  g.updateMapMarches(10000)
  assert(startMarch(s,'region',neutral.id,[split2.unit.id]).ok)
  g.updateMapMarches(10000)
  g.openRegion(neutral.id);drawModal(g)
  assert(g.buttons.some(b=>b.id==='region-split-'+split2.unit.id))
  assert(g.buttons.some(b=>b.id==='region-rejoin-'+split2.unit.id))
  click(g,'region-rejoin-'+split2.unit.id)
  assert.deepEqual(regionUnits(s,neutral.id).map(u=>u.id),[1])
  assert.equal(s.formations.find(u=>u.id===1).troops,1000)
})

test('占领城池后可在城防布防界面部署城墙与城内阵位，敌军来袭时在真实城池中按布防展开守城战',()=>{
  const s=freshSave(),g=game(s)
  s.troops=3000;s.weaponCounts.rifle=3000;s.bullets=50000;s.cookedRice=500
  assert(loadLegacyUnit(s,'regiment',1000).ok)
  assert(loadLegacyUnit(s,'regiment',1000).ok)
  const city=MAP_CITIES.find(c=>c.id==='region-city-se')||MAP_CITIES[0]
  regionRecord(s,city.id).enemies=[]
  assert(occupyRegion(s,city.id,[1,2]).ok)

  // 1) 在城池管理面板点击「城防布防」进入交互式城池布防界面
  g.openRegion(city.id);drawModal(g)
  assert(g.buttons.some(b=>b.id==='region-city-defense'),'已占领城池应提供城防布防按钮')
  tapButton(g,'region-city-defense')
  assert.equal(g.scene,'city-defense')
  assert.equal(g.cityDefense.siege.defender,'player')
  g.buttons=[];g.drawCityDefense()

  // 点城外空地应被拒绝；将1团布防在东墙城墙上，2团布防在城内中央街区
  const siege=g.cityDefense.siege
  g.commandCityDefense({x:300,y:siege.cy},1)
  assert.match(g.message,/城墙|城内/)
  g.cityDefense.selectedUnitId=1
  g.commandCityDefense({x:siege.right-siege.wallThick/2,y:siege.cy-100},1)
  const u1Preview=g.cityDefense.units.find(u=>u.id===1)
  assert.equal(u1Preview.onWall,true)
  assert.equal(u1Preview.wallSide,'east')
  g.cityDefense.selectedUnitId=2
  g.commandCityDefense({x:siege.cx,y:siege.cy},1)
  const u2Preview=g.cityDefense.units.find(u=>u.id===2)
  assert.equal(u2Preview.onWall,false)
  assert(u2Preview.x>siege.innerLeft&&u2Preview.x<siege.innerRight&&u2Preview.y>siege.innerTop&&u2Preview.y<siege.innerBottom)

  // 测试预设后再恢复并保存布防，校验存档归一化完整保留
  tapButton(g,'defense-inner')
  assert(g.cityDefense.units.every(u=>!u.onWall))
  tapButton(g,'defense-auto')
  assert(g.cityDefense.units.some(u=>u.onWall))
  g.cityDefense.selectedUnitId=1
  g.commandCityDefense({x:siege.right-siege.wallThick/2,y:siege.cy-100},1)
  g.cityDefense.selectedUnitId=2
  g.commandCityDefense({x:siege.cx,y:siege.cy},1)
  tapButton(g,'defense-save')
  assert.equal(g.scene,'world-map')
  assert.equal(g.modal,'region')
  const plan=regionRecord(s,city.id).defensePlan
  assert.equal(plan[1].onWall,true);assert.equal(plan[1].wallSide,'east')
  assert.equal(plan[2].onWall,false)
  assert.deepEqual(normalizeSave(structuredClone(s)).mapRegions[city.id].defensePlan,plan)

  // 2) 敌军来袭该城池 -> 亲自指挥守城：真实城池地图、红旗城墙、按布防位置入场、敌军在城外攻城门
  const origin=MAP_CITIES.find(c=>c.id!==city.id)
  const alert={id:++s.raidSerial,siteId:city.id,originId:origin.id,force:1200,responseSeconds:5,
    sentUnits:[{name:'敌1团',type:'regiment',weapon:'rifle',troops:1200}]}
  s.raidAlerts.push(alert)
  g.openRaid(alert.id);drawModal(g);tapButton(g,'raid-manual')
  const b=g.battle
  assert.equal(g.scene,'battle')
  assert(b.siege,'我方守城必须生成真实城池与城墙，不能是空地')
  assert.equal(b.siege.defender,'player')
  const bU1=b.units.find(u=>u.id===1),bU2=b.units.find(u=>u.id===2)
  assert.equal(bU1.onWall,true);assert.equal(bU1.wallSide,'east')
  assert.equal(bU2.onWall,false)
  assert(bU2.x>b.siege.innerLeft&&bU2.x<b.siege.innerRight,'城内守军应部署在城墙内部')
  assert(b.attackRange(bU1)>b.attackRange(bU2),'城墙上守军应享有 +120 射程加成')
  assert.equal(b.targetFactor({x:3000,y:850},bU1,{id:'rifle'}),.5,'城墙上守军应享有 50% 女墙掩体减伤')

  // 推进战斗让城外敌军入场并推进攻门、甚至触发敌军分遣；城门未破前任何敌军及分遣队绝不能直接瞬移/穿墙进城
  for(let i=0;i<140&&!b.siege.breached&&!b.done;i++)b.update(.05)
  assert(b.enemies.length>0)
  for(const e of b.enemies){
    if(b.siege.breached)break
    const inside=e.x>b.siege.innerLeft&&e.x<b.siege.innerRight&&e.y>b.siege.innerTop&&e.y<b.siege.innerBottom
    assert.equal(inside,false,`城门未破前攻城敌军 ${e.name} 绝不能进入城内`)
  }
  const splitTarget=b.enemies.find(e=>!e.isDetachment&&e.hp>0)
  if(splitTarget&&!b.siege.breached){
    const det=b.splitEnemyUnit(splitTarget,bU1)
    assert(det)
    const detInside=det.x>b.siege.innerLeft&&det.x<b.siege.innerRight&&det.y>b.siege.innerTop&&det.y<b.siege.innerBottom
    assert.equal(detInside,false,'城外攻城敌军分遣出的分队绝不能直接出现在城内')
  }
  const westGate=b.siege.gates.find(gt=>gt.side==='west')
  bU2.x=westGate.innerX;bU2.y=westGate.innerY
  b.checkInsideGateOpen()
  assert.equal(westGate.breached,false,'我方守城时靠近自家城门绝不能把城门弄破')

  // 我方城内部队点击北墙可沿门洞阶梯登墙，城墙部队点击城内可下墙
  b.selectUnit(2)
  assert(b.moveSelected(b.siege.cx,b.siege.top+b.siege.wallThick/2))
  assert(bU2.climbGoal,'点击城墙应下达登墙指令')
  b.selectUnit(1)
  assert(b.moveSelected(b.siege.cx,b.siege.cy))
  assert(bU1.descendGoal,'墙上部队点击城内应下达下墙指令')

  // 渲染守城战斗界面不报错且显示「守城战」标题
  const labels=[];g.ctx.fillText=v=>labels.push(String(v))
  g.buttons=[];g.drawBattle()
  assert(labels.some(l=>l.includes(city.name+' · 守城战')))

  // 3) 自动守城可正常结算；若失守则清除旧城防布防
  const autoSave=structuredClone(s)
  autoSave.raidAlerts=[{id:++autoSave.raidSerial,siteId:city.id,originId:origin.id,force:1000,responseSeconds:1,
    sentUnits:[{name:'敌1团',type:'regiment',weapon:'rifle',troops:1000}]}]
  const autoBattle=makeRaidBattle(raidDeployment(autoSave,autoSave.raidAlerts[0].id),autoSave)
  assert.equal(autoBattle.siege?.defender,'player')
  resolveRaidAutomatically(autoBattle)
  assert.equal(autoBattle.done,true)
})

test('全游戏所有原上下页列表均改为滚动框：城池驻防、城防布防、村庄、耕地、派遣、采集任务、动员、部队详情均无分页按钮且可滚动',()=>{
  const s=freshSave();s.troops=2000;s.weaponCounts.rifle=2000
  const city=MAP_REGIONS.find(site=>site.type==='city'),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  const g=game(s)
  const noPager=label=>{
    for(const b of g.buttons)assert(!/-(prev|next)$/.test(b.id),`${label} 不应存在分页按钮 ${b.id}`)
  }
  const units=[]
  for(let i=0;i<8;i++){assert(setFormation(s,'squad',10).ok);units.push(s.formations[s.formations.length-1])}

  // 1) 城池驻防弹窗（drawRegion）纵向滚动
  regionRecord(s,city.id).enemies=[]
  assert(occupyRegion(s,city.id,units.map(u=>u.id)).ok)
  g.openRegion(city.id);drawModal(g);noPager('region')
  assert(g.rosterScroll.max>0&&g.rosterScroll.axis==='y')
  assert(!g.buttons.some(b=>b.id==='region-recall-'+units[7].id))
  const regWheel=inputPoint(g,600,460)
  assert(g.mouseWheel({...regWheel,deltaY:600,deltaMode:0}));drawModal(g)
  assert.equal(g.regionScroll,g.rosterScroll.max)
  assert(g.buttons.some(b=>b.id==='region-recall-'+units[7].id))

  // 2) 城防布防底部守军栏（drawCityDefense）横向滚动
  g.openCityDefense(city.id);g.buttons=[];g.rosterScroll=null;g.drawCityDefense();noPager('city-defense')
  assert(g.rosterScroll.max>0&&g.rosterScroll.axis==='x')
  assert(!g.buttons.some(b=>b.id==='defense-unit-'+units[7].id))
  const defWheel=inputPoint(g,500,750)
  assert(g.mouseWheel({...defWheel,deltaY:600,deltaMode:0}))
  g.buttons=[];g.rosterScroll=null;g.drawCityDefense()
  assert.equal(g.cityDefenseScroll,g.rosterScroll.max)
  click(g,'defense-unit-'+units[7].id);assert.equal(g.cityDefense.selectedUnitId,units[7].id)

  // 3) 村庄、耕地、选择原驻村部队（work-dispatch）纵向滚动
  for(const u of units)assert(recallRegion(s,city.id,u.id).ok)
  assert(stationTroops(s,1,units.map(u=>u.id)).ok);buildArmory(s,1)
  g.openVillage(1);drawModal(g);noPager('village')
  assert(g.rosterScroll.max>0)
  assert(!g.buttons.some(b=>b.id==='village-recall-'+units[7].id))
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert(g.buttons.some(b=>b.id==='village-recall-'+units[7].id))

  g.openMapField(MAP_FIELDS.find(field=>field.villageId===1).id);drawModal(g);noPager('farm')
  assert(g.rosterScroll.max>0)
  assert(!g.buttons.some(b=>b.id==='farm-unit-'+units[7].id))
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert(g.buttons.some(b=>b.id==='farm-unit-'+units[7].id))

  g.openWorkDispatch('farm',1);drawModal(g);noPager('work-dispatch')
  assert(g.rosterScroll.max>0)
  assert(!g.buttons.some(b=>b.id==='work-root-'+units[7].id))
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert(g.buttons.some(b=>b.id==='work-root-'+units[7].id))

  // 4) 正在工作的采集部队列表（drawActiveWorkerList）纵向滚动
  for(const u of units)assert(recallGarrison(s,1,u.id).ok)
  assert(occupyRegion(s,mountain.id,units.slice(0,5).map(u=>u.id)).ok)
  assert(startGathering(s,mountain.id,units.slice(0,5).map(u=>u.id),'ore').ok)
  g.openRegion(mountain.id);drawModal(g);click(g,'region-gather');drawModal(g);noPager('gathering-active')
  assert(g.rosterScroll.max>0)
  assert(!g.buttons.some(b=>b.id==='gather-unit-stop-'+units[4].id))
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert(g.buttons.some(b=>b.id==='gather-unit-stop-'+units[4].id))

  // 5) 发动群众（drawRecruitment）驻军村庄列表滚动
  const villages=MAP_LOCAL_VILLAGES.filter(v=>v.id!==1).slice(0,6)
  for(const v of villages){
    assert(setFormation(s,'squad',10).ok)
    const u=s.formations[s.formations.length-1]
    assert(stationTroops(s,v.id,[u.id]).ok)
  }
  assert(setFormation(s,'squad',10).ok)
  assert(stationTroops(s,1,[s.formations[s.formations.length-1].id]).ok)
  g.open('recruitment');drawModal(g);noPager('recruitment')
  assert(g.rosterScroll.max>0)
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert.equal(g.recruitScroll,g.rosterScroll.max)

  // 6) 部队详情（formation-detail）直属部队与分队纵向滚动
  assert(setFormation(s,'battalion',450).ok)
  const parentUnit=s.formations[s.formations.length-1]
  assert(stationTroops(s,1,[parentUnit.id]).ok)
  const branches=[]
  for(let i=0;i<5;i++){const sp=splitGarrisonUnit(s,parentUnit.id,'squad',10);assert(sp.ok);branches.push(sp.unit)}
  g.openFormationChildren(parentUnit);drawModal(g);noPager('formation-detail')
  assert(g.rosterScroll.max>0)
  assert(!g.buttons.some(b=>b.id==='child-view-'+branches[4].id))
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert(g.buttons.some(b=>b.id==='child-view-'+branches[4].id))

  // 7) 行军调度（march-control）纵队纵向滚动
  const marchUnits=[]
  for(let i=0;i<5;i++){assert(setFormation(s,'squad',10).ok);marchUnits.push(s.formations[s.formations.length-1].id)}
  const mRes=startMarch(s,'region',city.id,marchUnits);assert(mRes.ok)
  g.openMarchControl(mRes.order.id);drawModal(g);noPager('march-control')
  assert(g.rosterScroll.max>0)
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  assert.equal(g.marchControlScroll,g.rosterScroll.max)
})

test('分出驻军7级按钮不超界；上墙部队可在布防与实战顺畅下墙进城；守城可手动开关城门放部队出城',()=>{
  const s=freshSave();s.troops=70000;s.weaponCounts.rifle=70000;s.bullets=200000
  const city=MAP_REGIONS.find(site=>site.type==='city'),origin=MAP_REGIONS.find(site=>site.type==='city'&&site.id!==city.id)
  assert(loadLegacyUnit(s,'army',62033).ok)
  const corps=s.formations[s.formations.length-1]
  regionRecord(s,city.id).enemies=[]
  assert(occupyRegion(s,city.id,[corps.id]).ok)
  const g=game(s)

  // 1) 从「军」分出部队包含 7 个下级编制按钮，全部位于弹窗内容区 [312, 1125] 内绝不超界
  g.openGarrisonSplit(corps.id,'region');drawModal(g)
  const typeBtns=g.buttons.filter(b=>b.id.startsWith('gsplit-type-'))
  assert.equal(typeBtns.length,7)
  for(const b of typeBtns){
    assert(b.x>=312&&b.x+b.w<=1125,`${b.id} 超出弹窗边界: x=${b.x}, right=${b.x+b.w}`)
  }

  // 2) 城防布防：上墙部队点击顺城街（紧邻城墙内侧）或点击「下墙进城」均可下墙，保存后重新进入不会吸回墙上
  const b1=splitGarrisonUnit(s,corps.id,'battalion',500).unit
  assert(occupyRegion(s,city.id,[b1.id]).ok)
  g.openCityDefense(city.id)
  const cd=g.cityDefense
  cd.selectedUnitId=b1.id
  // 先上东墙（避开初始站在东墙 cy-110 的 corps）
  g.commandCityDefense({x:cd.siege.right-30,y:cd.siege.cy+160})
  const cdB1=cd.units.find(u=>u.id===b1.id)
  assert.equal(cdB1.onWall,true);assert.equal(cdB1.wallSide,'east')
  // 点击东门内侧顺城街（旧版 tolerance=42 会吸回东墙）应直接落入城内
  const eastGate=cd.siege.gates.find(gt=>gt.side==='east')
  g.commandCityDefense({x:eastGate.innerX,y:eastGate.innerY})
  assert.equal(cdB1.onWall,false,'点击城门内侧顺城街必须下墙进城，不能被城墙吸回')
  // 再放回西墙，用「下墙进城」按钮一键下墙
  g.commandCityDefense({x:cd.siege.left+30,y:cd.siege.cy+160})
  assert.equal(cdB1.onWall,true)
  g.buttons=[];g.drawCityDefense()
  click(g,'defense-descend')
  assert.equal(cdB1.onWall,false,'点击布防界面「下墙进城」按钮应将部队移入城内')
  // 保存城内布防后重新打开，城内部队应保持在城内而不是被吸回城墙
  const savedX=cdB1.x,savedY=cdB1.y
  g.saveCityDefense()
  g.openCityDefense(city.id)
  const reloadedB1=g.cityDefense.units.find(u=>u.id===b1.id)
  assert.equal(reloadedB1.onWall,false,'保存的城内防位重新载入后必须留在城内')
  assert(Math.hypot(reloadedB1.x-savedX,reloadedB1.y-savedY)<20)

  // 3) 守城实战：上墙部队点城内（含顺城街与鼓楼广场）就近从本墙城门快速下墙，且可一键「下墙进城」
  g.cityDefense=null
  regionRecord(s,city.id).defensePlan={
    [corps.id]:{x:2510,y:740,onWall:true,wallSide:'east'},
    [b1.id]:{x:1840,y:850,onWall:false},
  }
  s.raidAlerts=[{id:++s.raidSerial,siteId:city.id,originId:origin.id,force:1000,responseSeconds:45,
    sentUnits:[{name:'敌1团',type:'regiment',weapon:'rifle',troops:1000}]}]
  g.openRaid(s.raidAlerts[0].id);drawModal(g);click(g,'raid-manual')
  const b=g.battle
  const wallUnit=b.units.find(u=>u.id===corps.id),innerUnit=b.units.find(u=>u.id===b1.id)
  assert.equal(wallUnit.onWall,true);assert.equal(innerUnit.onWall,false)
  // 东墙上的部队点击城内东顺城街，应选择东门（而非绕去南门/北门）并在 2 秒内下墙
  b.selectUnit(corps.id)
  assert(b.command(2440,850))
  assert.equal(wallUnit.descendGoal?.gate?.side,'east','东墙部队点城内应就近走东门下墙')
  for(let i=0;i<50;i++)b.update(.05)
  assert.equal(wallUnit.onWall,false,'东墙部队应在短时间内顺利下墙进入城内')
  assert(wallUnit.x<b.siege.innerRight&&wallUnit.x>b.siege.innerLeft)

  // 再次把 b1 送上北墙并用 HUD「下墙进城」按钮令其下墙
  innerUnit.onWall=true;innerUnit.wallSide='north';innerUnit.x=b.siege.cx;innerUnit.y=b.siege.top+30
  b.selectUnit(b1.id);g.buttons=[];g.drawBattle()
  click(g,'battle-descend-wall')
  for(let i=0;i<10;i++)b.update(.05)
  assert.equal(innerUnit.onWall,false,'实战中点击「下墙进城」按钮应令部队顺利下墙')

  // 4) 守城手动开关城门 & 城内部队出城作战
  const westGate=b.siege.gates.find(gt=>gt.side==='west')
  assert.equal(westGate.breached,false);assert.equal(westGate.sortieOpen,false)
  // 城门未开时点击城外，部队先走到城门内侧待命且给出开门提示，城门保持完好关闭
  b.selectUnit(b1.id)
  assert(b.command(westGate.outerX-180,westGate.y))
  assert.match(b.lastMoveHint||'',/城门尚未开启/)
  assert.equal(westGate.sortieOpen,false);assert.equal(westGate.breached,false)
  // 点击西门名牌打开西门（城门血量与完好状态保留，不算被攻破）
  const plate=b.gatePlatePos(westGate)
  assert(b.command(plate.x,plate.y))
  assert.equal(westGate.sortieOpen,true);assert.equal(westGate.playerOpen,true);assert.equal(westGate.breached,false)
  assert.equal(westGate.hp,westGate.maxHp)
  // 西门打开后，城内部队 b1 自动沿门洞走出城外
  for(let i=0;i<160;i++)b.update(.05)
  assert(innerUnit.x<b.siege.left,'城门打开后，城内部队应能顺利穿门出城作战')
  // 通过右下角 HUD 按钮关闭西门，城门恢复闭合状态
  g.buttons=[];g.drawBattle()
  click(g,'gate-toggle-west')
  assert.equal(westGate.sortieOpen,false);assert.equal(westGate.playerOpen,false);assert.equal(westGate.breached,false)
})

test('新编与撤回总部的部队直接驻守总部，且总部驻军可随时调往他处或改编合编',()=>{
  const s=freshSave(),home=MAP_SITES[0],otherVillage=MAP_SITES[1]
  s.troops=300;s.weaponCounts.rifle=300;s.cookedRice=100
  for(const record of Object.values(s.mapRegions))record.enemies=[]
  assert(chooseStartingBase(s,home.id))

  // 1) 未编人员新编部队直接驻守总部（村庄总部）
  assert(setFormation(s,'squad',10).ok)
  assert(setFormation(s,'squad',10).ok)
  assert(setFormation(s,'squad',10).ok)
  assert(setFormation(s,'squad',10).ok)
  assert.deepEqual(s.garrisons[home.id],[1,2,3,4])
  assert(isBaseGarrison(s,1));assert.equal(baseForces(s).units.length,4)
  assert.equal(baseForces(s).unassigned,260)

  // 2) 总部驻军可直接合编、解除合编、改编减员、解散，无需先“撤回”
  const merged=mergeFormations(s,[1,2,3])
  assert(merged.ok)
  const platoonId=merged.unit.id
  assert.deepEqual(s.garrisons[home.id],[4,platoonId])
  assert(isBaseGarrison(s,platoonId))
  assert(unmergeFormation(s,platoonId).ok)
  assert.deepEqual(s.garrisons[home.id],[4,1,2,3])
  assert(setFormation(s,'platoon',35,4).ok)
  assert(setFormation(s,'squad',10,4).ok)
  assert(removeFormation(s,4))
  assert.deepEqual(s.garrisons[home.id],[1,2,3])

  // 3) 总部驻军可随时直接调往其他村庄、地区或战役部署
  assert(campaignDeployment(s,[1]).ok)
  const march=startMarch(s,'village',otherVillage.id,[1])
  assert(march.ok)
  assert.deepEqual(s.garrisons[home.id],[2,3],'出发后从总部驻军摘除')
  advanceMarches(s,10000)
  assert.deepEqual(s.garrisons[otherVillage.id],[1])
  assert.equal(isBaseGarrison(s,1),false)

  // 外地驻军不可直接解散或改编减员
  assert.equal(removeFormation(s,1),false)
  assert.equal(setFormation(s,'squad',8,1).ok,false)

  // 4) 其他据点撤回总部：经大地图行军抵达后直接驻守总部；直接召回也驻守总部
  const recall=startRecallMarch(s,otherVillage.id,1)
  assert(recall.ok);assert(recall.order)
  assert.equal(s.garrisons[otherVillage.id],undefined)
  advanceMarches(s,10000)
  assert(s.garrisons[home.id].includes(1),'撤回总部抵达后直接驻守在总部')
  assert(isBaseGarrison(s,1))

  // 直接调往中性地区再直接召回也回到总部驻守
  assert(occupyRegion(s,neutral.id,[2]).ok)
  assert(!s.garrisons[home.id].includes(2))
  assert(regionRecord(s,neutral.id).garrisonIds.includes(2))
  assert(recallRegion(s,neutral.id,2).ok)
  assert(!regionRecord(s,neutral.id).garrisonIds.includes(2))
  assert(s.garrisons[home.id].includes(2))

  // 直接驻防他村再 recallGarrison 也回到总部驻守
  assert(stationTroops(s,otherVillage.id,[3]).ok)
  assert(recallGarrison(s,otherVillage.id,3).ok)
  assert(s.garrisons[home.id].includes(3))

  // 5) 总部界面显示「总部驻守」，不出现多余的「撤回总部」按钮，且存档往返一致
  const g=game(s),labels=[]
  g.ctx.fillText=v=>labels.push(String(v))
  g.openVillage(home.id);drawModal(g)
  assert(labels.includes('总部驻守'))
  assert(!g.buttons.some(b=>b.id.startsWith('village-recall-')))
  assert(g.buttons.some(b=>b.id==='village-transfer'))
  assert.deepEqual(normalizeSave(structuredClone(s)),s)
})

test('城池作为根据地中心时，新编与撤回部队驻守城池总部，旧档空闲编制自动归位总部',()=>{
  const s=freshSave(),city=MAP_CITIES[0]
  s.troops=500;s.weaponCounts.rifle=500;s.cookedRice=100
  for(const record of Object.values(s.mapRegions))record.enemies=[]

  // 选址前已有的空闲编制，选定城池为根据地中心后自动驻守该城池总部
  assert(setFormation(s,'company',120).ok)
  assert.equal(garrisonSite(s,1),null)
  assert(chooseStartingBase(s,city.id))
  assert.deepEqual(regionRecord(s,city.id).garrisonIds,[1])
  assert(isBaseGarrison(s,1))

  // 城池总部新建部队也直接驻守城池总部，可立即派往其他据点并撤回城池总部
  assert(setFormation(s,'company',120).ok)
  assert.deepEqual(regionRecord(s,city.id).garrisonIds,[1,2])
  const march=startMarch(s,'region',neutral.id,[2])
  assert(march.ok)
  advanceMarches(s,10000)
  assert.deepEqual(regionRecord(s,neutral.id).garrisonIds,[2])
  assert(startRecallMarch(s,neutral.id,2).ok)
  advanceMarches(s,10000)
  assert.deepEqual(regionRecord(s,city.id).garrisonIds,[1,2])

  const g=game(s),labels=[]
  g.ctx.fillText=v=>labels.push(String(v))
  g.openRegion(city.id);drawModal(g)
  assert(labels.includes('总部驻守'))
  assert(!g.buttons.some(b=>b.id.startsWith('region-recall-')))
  assert(g.buttons.some(b=>b.id==='region-city-defense'))

  // 旧存档里若有未驻防的独立编制，normalizeSave 载入后自动归位总部驻守
  const legacy=structuredClone(s)
  legacy.mapRegions[city.id].garrisonIds=[1]
  const migrated=normalizeSave(legacy)
  assert.deepEqual(regionRecord(migrated,city.id).garrisonIds,[1,2])
})

test('敌人编制严格遵循我方 FORMATION_TYPES 人数区间，征兵/增援/攻城/旧档修复均不出现超编或错名',()=>{
  const kindMap=new Map(FORMATION_TYPES.map(k=>[k.id,k]))
  const cannotExact=new Set([1,2,3,4,5,6,7,8,9,15,16,17,18,19,29])

  // 1) 穷举 1..1600 及大编制边界人数：总人数严格守恒、永不超上限，可精确拼出的数 100% 落在 [min, max]
  for(const n of [...Array.from({length:1600},(_,i)=>i+1),1920,3000,3001,3840,4000,5500,6001,8000,14000,14500,15000,35000,35001,70001]){
    const parts=decomposeTroopsToFormations(n)
    assert.equal(parts.reduce((sum,p)=>sum+p.troops,0),n,`总数 ${n} 必须守恒`)
    for(const part of parts){
      const kind=kindMap.get(part.type)
      assert(kind&&part.troops<=kind.max,`${n} 拆出的 ${part.type}(${part.troops}) 超出上限 ${kind?.max}`)
      if(!cannotExact.has(n))assert(part.troops>=kind.min,`${n} 拆出的 ${part.type}(${part.troops}) 低于下限 ${kind.min}`)
    }
    assert(isEnemyFormationListValid(buildEnemyUnitsByWeapons([['rifle',n]])),`构建结果 ${n} 须通过合法性校验`)
  }

  // 2) 还原截图中的错编旧存档（127人叫班、55人叫班、38人叫班、29人叫班），载入后自动纠正为我方同标准编制
  const s=freshSave(),village=OCCUPIABLE_SITES.find(site=>site.type==='village'&&site.strategic)
  regionRecord(s,village.id).enemies=[
    {name:'敌1班',type:'company',weapon:'rifle',troops:127},
    {name:'敌2班',type:'squad',weapon:'rifle',troops:14},
    {name:'敌机枪班',type:'platoon',weapon:'machinegun',troops:55},
    {name:'敌狙击班',type:'platoon',weapon:'sniper',troops:38},
    {name:'敌迫击炮班',type:'squad',weapon:'mortar',troops:29},
  ]
  const fixed=normalizeSave(s)
  const units=regionRecord(fixed,village.id).enemies
  assert.equal(regionEnemyTroops(fixed,village.id),127+14+55+38+29)
  assert(isEnemyFormationListValid(units))
  assert.deepEqual(units.filter(u=>u.weapon==='rifle'),[{name:'敌1连',type:'company',weapon:'rifle',troops:141}])
  assert.deepEqual(units.filter(u=>u.weapon==='sniper'),[{name:'敌狙击排',type:'platoon',weapon:'sniper',troops:38}])
  assert.equal(units.filter(u=>u.weapon==='machinegun').reduce((sum,u)=>sum+u.troops,0),55)
  assert(units.filter(u=>u.weapon==='machinegun').every(u=>u.name.endsWith(kindMap.get(u.type).name)&&u.troops>=kindMap.get(u.type).min&&u.troops<=kindMap.get(u.type).max))
  assert.equal(units.filter(u=>u.weapon==='mortar').reduce((sum,u)=>sum+u.troops,0),29)
  assert(units.filter(u=>u.weapon==='mortar').every(u=>u.type==='squad'&&u.troops<=14))
  assert.deepEqual(normalizeSave(structuredClone(fixed)).mapRegions[village.id].enemies,units)

  // 3) 持续高警戒多轮征兵 + 增援后，城池与村庄的所有敌军单位均保持编制与人数完全一致
  fixed.troops=16000
  for(let round=0;round<6;round++)advanceEnemyGrowth(fixed,120,()=>.5)
  for(const site of OCCUPIABLE_SITES){
    const list=regionRecord(fixed,site.id).enemies
    if(list.length)assert(isEnemyFormationListValid(list),`${site.name} 敌军编制须全部合法: ${JSON.stringify(list)}`)
  }

  // 4) 旧存档迁移：未标记 enemyLoadoutVersion 的旧档（如 263 人连级村却含 36 狙击 + 30 迫击炮）读档时自动按新稀有度重编且总人数守恒
  const oldSave=freshSave(),v263=MAP_SITES[0]
  delete oldSave.enemyLoadoutVersion
  regionRecord(oldSave,v263.id).enemies=[
    {name:'敌1连',type:'company',weapon:'rifle',troops:137},
    {name:'敌机枪排',type:'platoon',weapon:'machinegun',troops:46},
    {name:'敌机枪班',type:'squad',weapon:'machinegun',troops:14},
    {name:'敌狙击排',type:'platoon',weapon:'sniper',troops:36},
    {name:'敌迫击炮1班',type:'squad',weapon:'mortar',troops:10},
    {name:'敌迫击炮2班',type:'squad',weapon:'mortar',troops:10},
    {name:'敌迫击炮3班',type:'squad',weapon:'mortar',troops:10},
  ]
  const migratedOld=normalizeSave(oldSave)
  assert.equal(migratedOld.enemyLoadoutVersion,1)
  assert.equal(regionEnemyTroops(migratedOld,v263.id),263,'旧档迁移总兵力严格守恒')
  const migratedWeapons=new Set(regionRecord(migratedOld,v263.id).enemies.map(u=>u.weapon))
  assert(!migratedWeapons.has('sniper')&&!migratedWeapons.has('mortar'),'263人连级据点迁移后不应再含狙击枪和迫击炮')
  assert.deepEqual(migratedWeapons,new Set(['rifle','pistol','machinegun']))
  assert.deepEqual(normalizeSave(structuredClone(migratedOld)).mapRegions[v263.id].enemies,regionRecord(migratedOld,v263.id).enemies)
})

test('下辖分队统一按编制大小排行（军>师>旅>团>营>连>排>班），标签长度逐级缩短，团比营更长且排在营前面',()=>{
  const s=freshSave(),g=game(s)
  s.troops=35000;s.weaponCounts.rifle=35000
  assert(chooseStartingBase(s,1))
  assert(setFormation(s,'army',35000).ok)
  // 故意先分出低级营、再分出高级师/团/班，验证排行和标签长度只由编制级别决定，不受分出先后影响
  const bat=splitGarrisonUnit(s,1,'battalion',500).unit
  const reg1=splitGarrisonUnit(s,1,'regiment',3000).unit
  const reg2=splitGarrisonUnit(s,1,'regiment',3000).unit
  const div=splitGarrisonUnit(s,1,'division',8000).unit
  const sqd=splitGarrisonUnit(s,1,'squad',10).unit

  const btn=id=>g.buttons.find(b=>b.id===id)
  g.openRegionDeployment(enemy.id);drawModal(g)
  const armyBtn=btn('deployment-unit-1')
  const divBtn=btn('deployment-unit-'+div.id)
  const reg1Btn=btn('deployment-unit-'+reg1.id)
  const reg2Btn=btn('deployment-unit-'+reg2.id)
  assert(armyBtn&&divBtn&&reg1Btn&&reg2Btn)
  // 顺序：1军 -> 1军-1师 -> 1军-1团 -> 1军-2团
  assert(armyBtn.y<divBtn.y&&divBtn.y<reg1Btn.y&&reg1Btn.y<reg2Btn.y)
  // 标签长度（宽度）：军 > 师 > 团，且 1军-1团 与 1军-2团 同级等长
  assert(armyBtn.w>divBtn.w&&divBtn.w>reg1Btn.w)
  assert.equal(reg1Btn.w,reg2Btn.w)
  // 向下滚动看到 1军-1营 与 1军-1班，验证 1军-1营 排在 1军-2团 之后且比团更短，班最短
  g.scrollRoster(g.rosterScroll.max);drawModal(g)
  const batBtn=btn('deployment-unit-'+bat.id)
  const sqdBtn=btn('deployment-unit-'+sqd.id)
  assert(batBtn&&sqdBtn)
  assert(reg1Btn.w>batBtn.w&&batBtn.w>sqdBtn.w,'标签长度须严格按 团 > 营 > 班 逐级缩短')
  assert(batBtn.y<sqdBtn.y,'1军-1营 须排在 1军-1班 前面')
})

test('自动应战实时更新双方战损、击杀与警报/地图显示，读档保留实时战况且亲自指挥无缝接管',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=freshSave(),g=game(s),city=MAP_CITIES[0],origin=MAP_CITIES.find(c=>c.id!==city.id)
  s.troops=1800;s.weaponCounts.rifle=1800;s.bullets=30000;s.cookedRice=500
  assert(chooseStartingBase(s,1))
  assert(setFormation(s,'battalion',600).ok)
  assert(setFormation(s,'battalion',600).ok)
  assert(setFormation(s,'battalion',600).ok)
  regionRecord(s,city.id).enemies=[]
  assert(occupyRegion(s,city.id,[1,2,3]).ok)
  const alert={id:++s.raidSerial,siteId:city.id,originId:origin.id,force:1500,responseSeconds:RAID_RESPONSE_WINDOW,
    sentUnits:buildEnemyUnitsByMix(1500)}
  s.raidAlerts.push(alert)
  assert.equal(raidLiveStatus(s,alert),null,'敌军尚未抵达时不显示交战实时战况')

  // 行军抵达并推进实时自动应战，期间应实时产生战损、耗弹与歼敌变化，而不是等到结束后才结算
  g.updateLogistics(RAID_TRAVEL_SECONDS+1,()=>0)
  let live=raidLiveStatus(s,alert)
  assert(live&&live.active&&live.elapsed>=1)
  let changed=false
  for(let i=0;i<20&&s.raidAlerts.length;i++){
    g.updateLogistics(1,()=>0)
    if(!s.raidAlerts.length)break
    live=raidLiveStatus(s,alert)
    if(live.kills>0||live.friendlyLost>0||live.ammoSpent>0){changed=true;break}
  }
  assert(changed,'自动应战进行中必须实时更新兵力伤亡、歼敌或耗弹战况')
  assert.equal(s.raidReports.length,0,'战斗尚未结束时不应提前结算')
  assert(live.hostile<live.hostileMax||live.friendly<live.friendlyMax,'战况人数须实时变化')
  assert(live.gates&&live.gates.length===4,'守城自动应战实时战况应包含四门耐久信息')

  // 警报弹窗、左侧战况播报、大地图徽章均能正常绘制并展示实时数字
  const drawn=[]
  g.ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(o,k)=>k==='fillText'?(txt=>{drawn.push(String(txt))}):(o[k]??(()=>{})),
    set:(o,k,v)=>(o[k]=v,true),
  })
  g.openWorldMap();focusCamera(g.mapCamera,city);g.raidPanelOpen=true;g.buttons=[];g.drawWorldMap()
  assert(drawn.some(t=>t.includes(`我${live.friendly.toLocaleString()} 对 敌${live.hostile.toLocaleString()}`)),'大地图交战徽章应显示实时余兵')
  assert(drawn.some(t=>t.includes(`我${live.friendly.toLocaleString()}人 VS 敌${live.hostile.toLocaleString()}人`)),'左侧战况播报应显示实时余兵')
  drawn.length=0
  g.openRaid(alert.id);drawModal(g)
  assert(drawn.some(t=>t.includes('自动应战中')),'驻地警报弹窗应显示自动应战中')
  assert(drawn.some(t=>t.includes('实时战况 ·')),'驻地警报弹窗应显示实时战况摘要')
  assert(drawn.some(t=>t.includes(`已歼敌 ${live.kills.toLocaleString()} 人`)),'驻地警报弹窗应显示实时歼敌数')
  assert(drawn.some(t=>t.includes(`伤亡 ${live.friendlyLost.toLocaleString()} 人`)),'驻地警报弹窗应显示实时我方伤亡')

  // 读档应完整保留实时战斗快照，且亲自指挥无缝接管当前余兵与时间（不重置回满血）
  const reloaded=normalizeSave(structuredClone(s))
  assert.equal(reloaded.raidAlerts.length,1)
  assert.deepEqual(reloaded.raidAlerts[0].live,alert.live,'读档须无损保留实时自动应战快照')
  const g2=game(reloaded)
  g2.beginRaid(alert.id)
  assert.equal(g2.scene,'battle')
  assert.equal(g2.battle.autoRaidExchange,false,'亲自指挥接管后应退出自动应战模式')
  assert(g2.battle.time>=live.elapsed,'亲自指挥应继承当前已交战时长')
  const takenFriendly=g2.battle.units.reduce((n,u)=>n+Math.ceil(Math.max(0,u.hp)),0)
  const takenHostile=g2.battle.enemies.reduce((n,e)=>n+Math.ceil(Math.max(0,e.hp)),0)
  assert.equal(takenFriendly,live.friendly,'亲自指挥应继承实时我方剩余兵力')
  assert.equal(takenHostile,live.hostile,'亲自指挥应继承实时敌军剩余兵力')
})

test('自动应战期间锁定城防布防与修复城门，正在布防或修门时敌军抵城自动退出并提示',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=freshSave(),g=game(s),city=MAP_CITIES[0],origin=MAP_CITIES.find(c=>c.id!==city.id)
  s.troops=280;s.weaponCounts.rifle=280;s.bullets=6000;s.cookedRice=200
  s.materials={wood:100,ore:100,grass:20}
  assert(chooseStartingBase(s,1))
  assert(setFormation(s,'company',140).ok)
  assert(setFormation(s,'company',140).ok)
  const rec=regionRecord(s,city.id)
  rec.enemies=[]
  rec.gateDamage={maxHp:800,west:500}
  assert(occupyRegion(s,city.id,[1,2]).ok)

  // 敌军行军中（尚未抵城）：允许抢在抵达前布防，但不允许修城门
  const alert={id:++s.raidSerial,siteId:city.id,originId:origin.id,force:120,responseSeconds:RAID_RESPONSE_WINDOW,
    sentUnits:[{name:'敌1连',type:'company',weapon:'rifle',troops:120}]}
  s.raidAlerts.push(alert)
  assert.equal(raidInCombatAt(s,city.id),null)
  assert.equal(repairCityGates(s,city.id,'west').ok,false)
  g.openWorldMap();g.openCityDefense(city.id)
  assert.equal(g.scene,'city-defense','敌军抵达前仍可打开城防布防')

  // 敌军抵达进入自动应战：正在布防界面时自动退回并提示，且后续禁止再布防与修城门
  g.updateLogistics(RAID_TRAVEL_SECONDS+1,()=>0)
  assert(raidInCombatAt(s,city.id),'敌军抵达后应进入自动应战状态')
  assert.equal(g.scene,'world-map','敌军抵城进入自动应战时应自动退出城防布防界面')
  assert.equal(g.modal,'region')
  assert.match(g.message,/自动应战.*无法继续布防/)

  // 交战期间尝试打开城防布防、点击地区面板按钮、修复城门均被拒绝
  g.openCityDefense(city.id)
  assert.equal(g.scene,'world-map')
  assert.match(g.message,/自动应战中.*无法调整城防布防/)
  const rep=repairCityGates(s,city.id,'west')
  assert.equal(rep.ok,false)
  assert.match(rep.message,/自动应战中.*战后才能修复城门/)
  assert.equal(s.materials.wood,100,'被拒绝时不得扣除修门材料')

  g.openRegion(city.id);drawModal(g)
  click(g,'region-city-defense')
  assert.equal(g.scene,'world-map','地区面板点击城防布防不得进入布防界面')
  click(g,'region-city-repair')
  assert.equal(g.modal,'region','地区面板点击修复城门不得打开修门面板')

  // 若玩家在修门面板中遇敌自动应战，也应立即退回地区面板
  g.modal='gate-repair';g.regionId=city.id
  g.updateLogistics(.5,()=>0)
  assert.equal(g.modal,'region','自动应战期间修门弹窗应被强制关闭')

  // 战后胜利解除警报，城防布防与修复城门恢复可用
  g.updateLogistics(RAID_COMBAT_SECONDS,()=>0)
  assert.equal(s.raidAlerts.length,0)
  assert.equal(regionOwner(s,city.id),'player')
  assert.equal(repairCityGates(s,city.id,'west').ok,true,'战后应恢复允许修复城门')
  g.openCityDefense(city.id)
  assert.equal(g.scene,'city-defense','战后应恢复允许打开城防布防')
})

test('融合版驻城部队列表支持折叠、一键合回、显示主武器与城防阵位，且兵工厂迁址/拆除收纳到厂内界面',()=>{
  const s=freshSave(),g=game(s),city=MAP_CITIES[0],drawn=[]
  s.troops=20000;s.weaponCounts={rifle:18000,machinegun:1000,mortar:600,sniper:400,pistol:0}
  s.materials={ore:200,wood:200,grass:20}
  assert(chooseStartingBase(s,1))
  assert(setFormation(s,'army',20000).ok)
  const rec=regionRecord(s,city.id)
  rec.enemies=[]
  assert(occupyRegion(s,city.id,[1]).ok)
  const b1=splitGarrisonUnit(s,1,'brigade',4000).unit
  const r1=splitGarrisonUnit(s,1,'regiment',1500).unit
  const r2=splitGarrisonUnit(s,1,'regiment',2000).unit
  rec.defensePlan={
    1:{x:1840,y:850,onWall:false},
    [b1.id]:{x:1170,y:850,onWall:true,wallSide:'west'},
    [r1.id]:{x:1840,y:450,onWall:true,wallSide:'north'},
  }
  assert(placeVillageFacility(s,'armory',city.id).ok)

  g.ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(o,k)=>k==='fillText'?(txt=>{drawn.push(String(txt))}):(o[k]??(()=>{})),
    set:(o,k,v)=>(o[k]=v,true),
  })
  g.openRegion(city.id);drawModal(g)

  // 1) 兵工厂精简为单个入口按钮，不再在底部堆叠转移/拆除三连按钮
  assert(g.buttons.some(b=>b.id==='region-armory'))
  assert(!g.buttons.some(b=>b.id==='region-transfer-armory'))
  assert(!g.buttons.some(b=>b.id==='region-remove-armory'))

  // 2) 显示千分位总兵力、城防阵位标签、主武器简标与一键合回
  assert(drawn.some(t=>t.includes('20,000 人')),'总兵力应带千分位格式')
  assert(drawn.includes('西墙')&&drawn.includes('北墙')&&drawn.includes('城内')&&drawn.includes('待布防'),'应显示城防阵位标签')
  assert(drawn.some(t=>t.includes('步')),'应显示主武器简标')
  assert(g.buttons.some(b=>b.id==='region-fold-1'))
  assert(g.buttons.some(b=>b.id==='region-fold-all'))
  assert(g.buttons.some(b=>b.id==='region-rejoin-all'))
  assert(g.buttons.some(b=>b.id==='region-split-'+b1.id),'待命分队也支持快捷分出')

  // 3) 点击折叠上级后隐藏下属并显示 +3支 汇总
  drawn.length=0
  click(g,'region-fold-1');drawModal(g)
  assert(!g.buttons.some(b=>b.id==='region-rejoin-'+b1.id),'折叠后下属行应隐藏')
  assert(drawn.includes('+3支'),'折叠后应显示下属数量汇总')

  // 4) 一键合回将全部 3 支待命分队并回 1军
  click(g,'region-rejoin-all');drawModal(g)
  assert.equal(regionLocalUnits(s,city.id).length,1)
  assert.equal(s.formations.find(u=>u.id===1).troops,20000)

  // 5) 点击进入兵工厂后，厂内顶部栏提供转移迁址与拆除工厂入口
  click(g,'region-armory');drawModal(g)
  assert.equal(g.modal,'base-armory')
  assert(g.buttons.some(b=>b.id==='armory-transfer'))
  assert(g.buttons.some(b=>b.id==='armory-remove'))
})
