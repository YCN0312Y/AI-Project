import test from 'node:test'
import assert from 'node:assert/strict'
import {freshSave,setFormation,normalizeSave,removeFormation,mergeFormations,baseForces} from '../js/state.js'
import {MAP_BASE,MAP_SITES,MAP_FIELDS,MAP_REGIONS,MAP_ROADS,MAP_REGION_ROADS,fitCamera,mapBase,mapRegion} from '../js/world-map.js'
import {startMarch,startGarrisonTransfer,startRetreatMarch,startRecallMarch,marchOriginInfo,previewMarchReroute,rerouteMarch,returnMarchToOrigin,findRetreatSite,RETREAT_PRIORITY,advanceMarches,marchPosition,marchPositionAt,marchUnitPositions,MARCH_COLUMN_SPACING,routeLength,normalizeMarches,MARCH_SPEED,playerTravel} from '../js/marching.js'
import {formationActivity,startFarming} from '../js/base.js'
import {villageUnits,stationTroops} from '../js/villages.js'
import {occupyRegion,regionUnits,regionOwner,regionEnemyTroops} from '../js/regions.js'
import {startGathering} from '../js/gathering.js'
import {Game} from '../js/game.js'

const setup=()=>{const s=freshSave();for(let i=0;i<6;i++)assert(setFormation(s,'squad',10).ok);s.cookedRice=100;return s}
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a}/${b}`)
function game(s=setup()){
  const g=Object.create(Game.prototype);Object.assign(g,{save:s,scene:'world-map',modal:null,buttons:[],notify(message){this.message=message},persist(){this.saved=structuredClone(this.save)}})
  g.ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});g.openWorldMap();return g
}

test('原中心改成普通路网节点，分散的六村保有田地和各自道路',()=>{
  for(const site of MAP_SITES){
    const field=MAP_FIELDS.find(f=>f.villageId===site.id);assert(field);assert(Math.hypot(field.x-site.x,field.y-site.y)<450)
    assert([...MAP_ROADS,...MAP_REGION_ROADS].some(r=>r.from===site.id||r.to===site.id))
  }
  const homeRoads=MAP_ROADS.filter(r=>r.from===MAP_BASE.roadId||r.to===MAP_BASE.roadId)
  assert(homeRoads.length>0&&homeRoads.length<MAP_SITES.length)
})

test('派驻先生成行军而非瞬移，沿路移动，到达一次性销毁Actor并驻军，不复制兵力枪械',()=>{
  const s=setup(),before=structuredClone(s),r=startMarch(s,'village',1,[1,2]);assert(r.ok)
  assert.equal(villageUnits(s,1).length,0);assert.deepEqual(marchPosition(r.order),{x:1600,y:950})
  assert.equal(formationActivity(s,1),'march');assert.equal(removeFormation(s,1),false);assert.equal(startMarch(s,'village',2,[1]).ok,false)
  assert.equal(startFarming(s,'help',0,'millet',[1]).ok,false);assert.equal(mergeFormations(s,[1,2,3]).ok,false)
  advanceMarches(s,1);near(r.order.travelled,MARCH_SPEED*1.15*.65);assert.notDeepEqual(marchPosition(r.order),{x:1600,y:950});assert.equal(villageUnits(s,1).length,0)
  assert.equal(advanceMarches(s,10000).length,1);assert.equal(s.marchingOrders.length,0);assert.equal(villageUnits(s,1).length,2)
  assert.equal(formationActivity(s,1),'garrison');assert.equal(advanceMarches(s,10000).length,0)
  assert.equal(s.troops,before.troops);assert.deepEqual(s.weaponCounts,before.weaponCounts);assert.deepEqual(s.formations,before.formations)
})

test('刷新保存路线和途中进度，无离线推进，合法状态恢复后继续行军',()=>{
  const s=setup();assert(startMarch(s,'village',2,[1]).ok);advanceMarches(s,2.5)
  const p=marchPosition(s.marchingOrders[0]),loaded=normalizeSave(structuredClone(s));assert.deepEqual(loaded,s);assert.deepEqual(marchPosition(loaded.marchingOrders[0]),p)
  assert.equal(formationActivity(loaded,1),'march');advanceMarches(loaded,1);assert.notDeepEqual(marchPosition(loaded.marchingOrders[0]),p)
  for(const seconds of [NaN,-1,0]){const before=structuredClone(loaded);advanceMarches(loaded,seconds);assert.deepEqual(loaded,before)}
  advanceMarches(loaded,10000);assert.equal(villageUnits(loaded,2).length,1)
})

test('驻军可从村庄直达其他据点再转驻其他村庄，刷新继续原路，不复制兵力武器',()=>{
  const s=setup(),site=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert(stationTroops(s,1,[1,2]).ok);assert(occupyRegion(s,site.id,[3]).ok)
  const before=structuredClone(s),source=MAP_SITES[0]
  const result=startGarrisonTransfer(s,1,source.id,site.id)
  assert(result.ok,result.message);assert.deepEqual(marchPosition(result.order),{x:source.x,y:source.y})
  assert.deepEqual(s.garrisons[source.id],[2]);assert.deepEqual(regionUnits(s,site.id).map(unit=>unit.id),[3])
  assert.equal(formationActivity(s,1),'march')
  assert.equal(startGarrisonTransfer(s,1,source.id,site.id).ok,false)
  advanceMarches(s,1)
  const loaded=normalizeSave(s);assert.deepEqual(loaded,s)
  assert.equal(advanceMarches(loaded,10000).length,1)
  assert.equal(advanceMarches(loaded,10000).length,0)
  assert.deepEqual(regionUnits(loaded,site.id).map(unit=>unit.id),[1,3])
  const onward=startGarrisonTransfer(loaded,1,site.id,2)
  assert(onward.ok);assert.deepEqual(marchPosition(onward.order),{x:site.x,y:site.y})
  advanceMarches(loaded,10000)
  assert.deepEqual(loaded.garrisons[2],[1]);assert.deepEqual(regionUnits(loaded,site.id).map(unit=>unit.id),[3])
  assert.equal(loaded.troops,before.troops);assert.deepEqual(loaded.weaponCounts,before.weaponCounts);assert.deepEqual(loaded.formations,before.formations)
})

test('转驻拒绝正在工作的驻军、原地和过期来源，失败时保留原驻防',()=>{
  const s=setup(),mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&!site.enemyTroops)
  assert(occupyRegion(s,mountain.id,[1]).ok)
  const before=structuredClone(s)
  assert.match(startGarrisonTransfer(s,1,mountain.id,mountain.id).message,/另一处/)
  assert.match(startGarrisonTransfer(s,1,1,2).message,/原驻地/)
  assert.deepEqual(s,before)
  assert(startGathering(s,mountain.id,[1],'ore').ok)
  const working=structuredClone(s)
  assert.match(startGarrisonTransfer(s,1,mountain.id,2).message,/采集中/)
  assert.deepEqual(s,working)
})

test('空地允许无枪行军，同目标多次到达会增援，合编下属途中不可再次派遣',()=>{
  const s=setup(),target=MAP_REGIONS.find(v=>!v.enemyTroops),parent=mergeFormations(s,[1,2,3]).unit
  assert(startMarch(s,'region',target.id,[parent.id]).ok);for(const id of [parent.id,1,2,3])assert.equal(formationActivity(s,id),'march')
  assert(startMarch(s,'region',target.id,[4]).ok);advanceMarches(s,10000)
  assert.equal(regionUnits(s,target.id).length,2);assert.equal(regionOwner(s,target.id),'player')
  const loose=setup();loose.formations[0].weapons.rifle=0;assert(startMarch(loose,'village',1,[1]).ok);advanceMarches(loose,10000);assert.equal(villageUnits(loose,1)[0].weapons.rifle,0)
})

test('敌占目标到达前不进战场，抵达后自动进入原RTS且不提前改变归属',()=>{
  const g=game(),target=MAP_REGIONS.find(v=>v.enemyTroops)
  assert(stationTroops(g.save,1,[1]).ok)
  g.openGarrisonTransfer(1,1);g.selectGarrisonTransferTarget(target.id)
  assert.equal(g.modal,'garrison-transfer');assert.deepEqual(g.save.garrisons[1],[1])
  g.drawGarrisonTransfer();g.buttons.find(button=>button.id==='transfer-confirm').fn()
  assert.equal(g.scene,'world-map');assert.equal(g.battle,undefined);assert.equal(regionOwner(g.save,target.id),'enemy')
  assert.equal(g.save.garrisons[1],undefined)
  assert.deepEqual(marchPosition(g.save.marchingOrders[0]),{x:MAP_SITES[0].x,y:MAP_SITES[0].y})
  g.save=normalizeSave(g.save)
  g.updateMapMarches(.5);assert.equal(g.battle,undefined)
  g.updateMapMarches(10000);assert.equal(g.scene,'battle');assert.equal(g.battle.regionId,target.id);assert.equal(g.save.marchingOrders.length,0)
  assert.equal(formationActivity(g.save,1),'battle')
  g.battle.done=true;g.battle.won=true;g.finish()
  assert.deepEqual(regionUnits(g.save,target.id).map(unit=>unit.id),[1])
})

test('抵达时有其他战斗或编辑窗口则等待，不覆盖当前战场，关闭窗口后接战',()=>{
  const g=game(),target=MAP_REGIONS.find(v=>v.enemyTroops);g.dispatchRegion(target.id,[1]);g.modal='formation-edit'
  g.updateMapMarches(10000);assert.equal(g.modal,'formation-edit');assert.equal(g.battle,undefined);assert.equal(g.save.marchingOrders[0].status,'awaiting-battle')
  const loaded=normalizeSave(g.save);assert.equal(formationActivity(loaded,1),'march')
  g.modal=null;g.scene='battle';g.battle={done:false};const current=g.battle;g.updateMapMarches(1);assert.equal(g.battle,current)
  g.scene='world-map';g.updateMapMarches(0);assert.notEqual(g.battle,current);assert.equal(g.battle.regionId,target.id)
})

function convergeOnEnemy(){
  const g=game(),s=g.save,target=MAP_REGIONS.find(site=>site.enemyTroops)
  assert(stationTroops(s,1,[1]).ok);assert(stationTroops(s,5,[2]).ok)
  g.dispatchRegion(target.id,[1,2]);assert.equal(s.marchingOrders.length,2)
  const [near,far]=[...s.marchingOrders].sort((a,b)=>playerTravel(s,a).seconds-playerTravel(s,b).seconds)
  assert(playerTravel(s,far).seconds>playerTravel(s,near).seconds)
  g.updateMapMarches(playerTravel(s,near).seconds)
  assert.equal(g.modal,'march-attack');assert.equal(g.battle,undefined)
  assert.equal(near.status,'awaiting-battle');assert.equal(far.status,'moving')
  g.drawModal()
  return {g,target,firstId:near.unitIds[0],laterId:far.unitIds[0]}
}

test('近队抵达后可等待，刷新保留集结选择，到齐后全部出战',()=>{
  const {g,target,firstId,laterId}=convergeOnEnemy()
  g.buttons.find(button=>button.id==='march-attack-wait').fn()
  assert.equal(g.modal,null);assert.equal(formationActivity(g.save,firstId),'march')
  assert.equal(g.saved.marchingOrders.find(order=>order.unitIds.includes(firstId)).waitForAll,true)
  const restored=game(normalizeSave(g.saved))
  restored.updateMapMarches(0);assert.equal(restored.modal,null);assert.equal(restored.battle,undefined)
  restored.updateMapMarches(10000)
  assert.equal(restored.battle.regionId,target.id)
  assert.deepEqual(restored.battle.units.map(unit=>unit.id).sort(),[firstId,laterId].sort())
  assert.equal(restored.battle.maxHp,20);assert.deepEqual(restored.save.marchingOrders,[])
})

test('近队可立即开战，远队抵达时加入原战场并随幸存部队驻防',()=>{
  const {g,target,firstId,laterId}=convergeOnEnemy()
  g.buttons.find(button=>button.id==='march-attack-now').fn()
  const s=g.save,battle=g.battle
  assert.deepEqual(battle.units.map(unit=>unit.id),[firstId]);assert.equal(formationActivity(s,laterId),'march')
  battle.units[0].hp=7;battle.time=6;battle.selectUnit(firstId)
  const enemyQueue=battle.regionEnemyQueue
  g.updateMapMarches(10000);g.updateMapMarches(0)
  assert.equal(g.battle,battle);assert.equal(battle.regionEnemyQueue,enemyQueue)
  assert.equal(battle.time,6);assert.equal(battle.selectedUnitId,firstId)
  assert.deepEqual(battle.units.map(unit=>[unit.id,unit.hp]),[[firstId,7],[laterId,10]])
  assert.deepEqual(battle.regionDeployedIds,[firstId,laterId]);assert.equal(formationActivity(s,laterId),'battle')
  assert.equal(battle.hp,17);assert.equal(battle.maxHp,20);assert.equal(battle.armedTroops,20)
  assert.deepEqual(s.marchingOrders,[])
  battle.units[1].hp=8;battle.done=true;battle.won=true;g.finish()
  assert.equal(g.result.lostTroops,5);assert.equal(s.troops,115);assert.equal(s.weaponCounts.rifle,120)
  assert.equal(g.result.recoveredWeapons.rifle,5)
  assert.deepEqual(regionUnits(s,target.id).map(unit=>unit.id).sort(),[firstId,laterId].sort())
})

test('先到部队在援军抵达前已占领目标时，援军到达后直接驻防',()=>{
  const {g,target,firstId,laterId}=convergeOnEnemy()
  g.buttons.find(button=>button.id==='march-attack-now').fn()
  g.battle.done=true;g.battle.won=true;g.finish()
  g.updateMapMarches(10000)
  assert.deepEqual(regionUnits(g.save,target.id).map(unit=>unit.id).sort(),[firstId,laterId].sort())
  assert.deepEqual(g.save.marchingOrders,[])
  assert.equal(g.modal,'result')
})

test('每个行军根编制复用战斗Actor绘制，抵达后不再绘制，缩放不改变实际进度',()=>{
  const g=game(),actors=[];g.drawTacticalUnit=unit=>actors.push(unit)
  assert(startMarch(g.save,'village',1,[1,2]).ok);g.drawMapMarches();assert.equal(actors.length,2);assert.equal(actors[0].hp,10)
  const p=marchPosition(g.save.marchingOrders[0]);fitCamera(g.mapCamera);actors.length=0;g.drawMapMarches();assert.deepEqual(marchPosition(g.save.marchingOrders[0]),p)
  g.updateMapMarches(10000);actors.length=0;g.drawMapMarches();assert.equal(actors.length,0)
})

test('多支部队按选择顺序沿道路排成单列纵队依次跟随，而非横向并行',()=>{
  const g=game(),s=g.save
  const target=MAP_REGIONS.find(site=>routeLength(startMarch(setup(),'region',site.id,[1]).order.route)>600)
  const res=startMarch(s,'region',target.id,[3,1,2]);assert(res.ok)
  const order=res.order
  assert.deepEqual(order.unitIds,[3,1,2])
  order.travelled=450
  const positions=marchUnitPositions(order)
  assert.deepEqual(positions.map(p=>p.unitId),[3,1,2])
  assert.deepEqual({x:positions[0].x,y:positions[0].y},marchPositionAt(order.route,450))
  assert.deepEqual({x:positions[1].x,y:positions[1].y},marchPositionAt(order.route,450-MARCH_COLUMN_SPACING))
  assert.deepEqual({x:positions[2].x,y:positions[2].y},marchPositionAt(order.route,450-MARCH_COLUMN_SPACING*2))
  // 绘制时按道路纵队依次压序绘制（队尾到队首），且所有位置都落在路线采样点上。
  const drawn=[]
  let lastTranslate=null
  g.ctx.translate=(x,y)=>{lastTranslate={x,y}}
  g.drawTacticalUnit=unit=>drawn.push({name:unit.name,pos:lastTranslate})
  fitCamera(g.mapCamera);g.drawMapMarches()
  assert.equal(drawn.length,3)
  assert.deepEqual(drawn.map(d=>d.name),['2班','1班','3班'])
  assert.notDeepEqual(drawn[0].pos,drawn[2].pos)
})

test('非法和跨任务行军记录不会复制人员，饥饿降低行军速度但不会禁止出发',()=>{
  const s=setup();s.hungerDebt=3;assert(startMarch(s,'village',1,[1]).ok);advanceMarches(s,1);near(s.marchingOrders[0].travelled,MARCH_SPEED*1.15*.65*.7)
  const bad=structuredClone(s);bad.marchingOrders.push({...structuredClone(bad.marchingOrders[0]),id:2})
  bad.marchingOrders.push({...structuredClone(bad.marchingOrders[0]),id:3,targetId:999})
  assert.equal(normalizeSave(bad).marchingOrders.length,1)
  const occupied=setup();stationTroops(occupied,1,[1]);normalizeMarches(occupied,s);assert.equal(occupied.marchingOrders.length,0)
  near(routeLength([{x:0,y:0},{x:3,y:4}]),5)
})

test('进攻敌占据点后撤退：幸存部队沿道路行军撤往周围无敌军据点，刷新保留并在抵达后驻防',()=>{
  const s=setup()
  const enemySite=MAP_REGIONS.find(site=>regionEnemyTroops(s,site.id)>0&&[...MAP_ROADS,...MAP_REGION_ROADS].some(r=>{
    const nb=r.from===site.id?r.to:r.to===site.id?r.from:null
    return nb!=null&&mapRegion(nb)&&regionEnemyTroops(s,nb)===0
  }))
  assert(enemySite)
  const g=game(s),labels=[]
  g.ctx.fillText=v=>labels.push(String(v))
  assert(g.beginRegionBattle(enemySite.id,[1,2]))
  assert.equal(g.scene,'battle')
  // 玩家主动撤退
  g.battle.done=true;g.battle.won=false;g.finish()
  assert(g.result.retreat?.ok)
  const order=s.marchingOrders.find(o=>o.retreat)
  assert(order);assert.deepEqual(order.unitIds,[1,2])
  assert.deepEqual(marchPosition(order),{x:enemySite.x,y:enemySite.y})
  assert.equal(formationActivity(s,1),'march')
  assert.equal(formationActivity(s,2),'march')
  // 回到大地图绘制撤退行军 Actor 与文字
  g.buttons=[];g.drawModal()
  assert(labels.includes('已撤退')&&labels.includes('幸存部队撤往'+g.result.retreat.target.name+'。'))
  assert(labels.includes('查看撤退行军')&&!labels.includes('缴获军粮'))
  g.buttons.find(b=>b.id==='next').fn();assert.equal(g.scene,'world-map')
  const actors=[];g.drawTacticalUnit=unit=>actors.push(unit)
  fitCamera(g.mapCamera);labels.length=0;g.drawMapMarches()
  assert.equal(actors.length,2)
  assert(labels.some(t=>t.includes('撤退 →')))
  // 途中保存与重载保留撤退行军
  advanceMarches(s,1.5)
  const midPos=marchPosition(order)
  assert.notDeepEqual(midPos,{x:enemySite.x,y:enemySite.y})
  const reloaded=normalizeSave(structuredClone(s))
  assert.equal(reloaded.marchingOrders.length,1)
  assert.equal(reloaded.marchingOrders[0].retreat,true)
  assert.deepEqual(marchPosition(reloaded.marchingOrders[0]),midPos)
  // 抵达后驻防在该撤退据点（若目标恰是总部则回总部待命）
  const target=g.result.retreat.target
  advanceMarches(reloaded,10000)
  assert.equal(reloaded.marchingOrders.length,0)
  if(order.kind==='base')assert(baseForces(reloaded).units.some(u=>u.id===1))
  else if(order.kind==='village')assert.deepEqual(villageUnits(reloaded,target.id).map(u=>u.id),[1,2])
  else assert.deepEqual(regionUnits(reloaded,target.id).map(u=>u.id),[1,2])

  // 若撤退目标在途中被敌军占领，撤退部队自动改道回总部而非再次开战
  const s2=setup()
  const safeSite=findRetreatSite(s2,enemySite.id,()=>0)
  const r2=startRetreatMarch(s2,enemySite.id,[1],()=>0)
  assert(r2.ok)
  if(r2.order.kind!=='base'){
    const regId=r2.order.kind==='region'?r2.order.targetId:safeSite.regionId??safeSite.id
    s2.mapRegions[regId].enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:10}]
    advanceMarches(s2,10000)
    assert.equal(s2.marchingOrders[0].kind,'base')
    assert.equal(s2.marchingOrders[0].status,'moving')
    advanceMarches(s2,10000)
    assert.equal(s2.marchingOrders.length,0)
    assert(baseForces(s2).units.some(u=>u.id===1))
  }
})

test('地区与村庄界面「撤回总部」沿道路行军返回总部，非瞬移且刷新保留，抵达后回到总部待命',()=>{
  const s=setup(),site=MAP_REGIONS.find(r=>!r.enemyTroops&&r.id!==mapBase(s).roadId&&r.villageId!==s.baseVillageId)
  assert(occupyRegion(s,site.id,[1]).ok)
  const g=game(s),labels=[]
  g.ctx.fillText=v=>labels.push(String(v))
  g.openRegion(site.id);g.buttons=[];g.drawModal()
  assert(labels.includes('撤回总部'))
  assert(!labels.includes('撤回待命'))
  g.buttons.find(b=>b.id==='region-recall-1').fn()
  // 触发撤回行军而非秒回总部
  assert.equal(regionOwner(s,site.id),'neutral')
  assert.equal(s.marchingOrders.length,1)
  assert.equal(s.marchingOrders[0].kind,'base')
  assert.equal(formationActivity(s,1),'march')
  assert.equal(baseForces(s).units.some(u=>u.id===1),false)
  assert.equal(g.modal,null)
  const actors=[];g.drawTacticalUnit=unit=>actors.push(unit)
  fitCamera(g.mapCamera);labels.length=0;g.drawMapMarches()
  assert.equal(actors.length,1)
  assert(labels.some(t=>t.includes('撤回 →')))
  // 途中推进并重载保留进度，抵达后回到总部待命
  advanceMarches(s,1.5)
  const reloaded=normalizeSave(structuredClone(s))
  assert.equal(reloaded.marchingOrders.length,1)
  assert.equal(reloaded.marchingOrders[0].kind,'base')
  advanceMarches(reloaded,10000)
  assert.equal(reloaded.marchingOrders.length,0)
  assert.equal(formationActivity(reloaded,1),null)
  assert(baseForces(reloaded).units.some(u=>u.id===1))

  // 村庄驻军界面同样显示「撤回总部」并走大地图行军
  const s2=setup(),v=MAP_SITES.find(x=>x.id!==s2.baseVillageId)
  assert(stationTroops(s2,v.id,[2]).ok)
  const g2=game(s2),vLabels=[]
  g2.ctx.fillText=val=>vLabels.push(String(val))
  g2.openVillage(v.id);g2.buttons=[];g2.drawModal()
  assert(vLabels.includes('撤回总部'))
  g2.buttons.find(b=>b.id==='village-recall-2').fn()
  assert.equal(s2.marchingOrders.length,1)
  assert.equal(s2.marchingOrders[0].kind,'base')
  advanceMarches(s2,10000)
  assert.equal(s2.marchingOrders.length,0)
  assert(baseForces(s2).units.some(u=>u.id===2))
})

test('撤退目标严格按 1村庄 > 2树林 > 3河流 > 4山地 > 5城池 优先级选择',()=>{
  assert.deepEqual(RETREAT_PRIORITY,['village','forest','river','mountain','city'])
  const s=setup()
  // 找一个道路直连多个不同类型据点的起点，清空周边敌军再逐级放回敌军验证优先级
  const roads=[...MAP_ROADS,...MAP_REGION_ROADS]
  let bestOrigin=null,bestTypes=0
  for(const site of MAP_REGIONS){
    const nbs=new Set()
    for(const r of roads){if(r.from===site.id)nbs.add(r.to);else if(r.to===site.id)nbs.add(r.from)}
    const types=new Set([...nbs].map(id=>mapRegion(id)?.type).filter(Boolean))
    if(types.size>bestTypes){bestTypes=types.size;bestOrigin=site}
  }
  assert(bestOrigin&&bestTypes>=3)
  // 场景 A：直连邻点按优先级逐级回退
  const directNbs=[...new Set(roads.flatMap(r=>r.from===bestOrigin.id?[r.to]:r.to===bestOrigin.id?[r.from]:[]))]
    .map(id=>mapRegion(id)).filter(Boolean)
  for(const nb of directNbs)s.mapRegions[nb.id].enemies=[]
  for(const type of RETREAT_PRIORITY){
    if(!directNbs.some(nb=>nb.type===type))continue
    const chosen=findRetreatSite(s,bestOrigin.id)
    assert.equal(chosen.type,type,`周边有${type}时应优先撤往${type}`)
    for(const nb of directNbs)if(nb.type===type)s.mapRegions[nb.id].enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:10}]
  }
  // 场景 B：直连全被敌占时，全五种类型都在近邻中，严格按 村庄→树林→河流→山地→城池 依次命中
  const sAll=setup(),directIds=new Set(directNbs.map(nb=>nb.id))
  for(const rec of Object.values(sAll.mapRegions))rec.enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:10}]
  const pickedByType={}
  for(const type of RETREAT_PRIORITY){
    const cand=MAP_REGIONS.filter(r=>r.id!==bestOrigin.id&&!directIds.has(r.id)&&r.type===type)
      .sort((a,b)=>Math.hypot(a.x-bestOrigin.x,a.y-bestOrigin.y)-Math.hypot(b.x-bestOrigin.x,b.y-bestOrigin.y))[0]
    pickedByType[type]=cand
    sAll.mapRegions[cand.id].enemies=[]
  }
  for(const type of RETREAT_PRIORITY){
    const chosen=findRetreatSite(sAll,bestOrigin.id)
    assert.equal(chosen.type,type,`应按顺序优先撤往 ${type}`)
    sAll.mapRegions[pickedByType[type].id].enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:10}]
  }
})

test('行军途中可修改目的地（村庄、敌占据点、根据地），从当前位置沿路改道且刷新保留',()=>{
  const s=setup(),before=structuredClone(s)
  const start=startMarch(s,'village',1,[1,2]);assert(start.ok)
  advanceMarches(s,2.5)
  const midPos=marchPosition(start.order)
  assert.notDeepEqual(midPos,{x:MAP_BASE.x,y:MAP_BASE.y})
  // 拒绝改成同一目的地
  assert.equal(rerouteMarch(s,start.order.id,'village',1).ok,false)
  // 改道前往 2 号村庄
  const rerouted=rerouteMarch(s,start.order.id,'village',2)
  assert(rerouted.ok,rerouted.message)
  assert.equal(start.order.kind,'village');assert.equal(start.order.targetId,2)
  assert.equal(start.order.travelled,0)
  near(marchPosition(start.order).x,midPos.x);near(marchPosition(start.order).y,midPos.y)
  advanceMarches(s,1)
  const loaded=normalizeSave(structuredClone(s))
  assert.deepEqual(loaded,s)
  advanceMarches(loaded,10000)
  assert.equal(loaded.marchingOrders.length,0)
  assert.deepEqual(villageUnits(loaded,2).map(u=>u.id),[1,2])
  assert.equal(villageUnits(loaded,1).length,0)
  assert.equal(loaded.troops,before.troops);assert.deepEqual(loaded.weaponCounts,before.weaponCounts)

  // 行军途中改道前往敌占据点，抵达后进入 awaiting-battle
  const s2=setup(),enemySite=MAP_REGIONS.find(r=>regionEnemyTroops(s2,r.id)>0)
  const m2=startMarch(s2,'village',1,[1]);assert(m2.ok)
  advanceMarches(s2,1.5)
  const rEnemy=rerouteMarch(s2,m2.order.id,'region',enemySite.id)
  assert(rEnemy.ok,rEnemy.message)
  assert.equal(m2.order.kind,'region');assert.equal(m2.order.targetId,enemySite.id)
  advanceMarches(s2,10000)
  assert.equal(m2.order.status,'awaiting-battle')

  // 行军途中改道返回根据地中心，抵达后回到总部待命
  const s3=setup(),m3=startMarch(s3,'village',3,[1]);assert(m3.ok)
  advanceMarches(s3,1.5)
  const rBase=rerouteMarch(s3,m3.order.id,'base','base')
  assert(rBase.ok,rBase.message)
  assert.equal(m3.order.kind,'base')
  advanceMarches(s3,10000)
  assert.equal(s3.marchingOrders.length,0)
  assert(baseForces(s3).units.some(u=>u.id===1))
})

test('行军途中可返回原本驻地：原驻军恢复驻防、原撤回可中途取消、原驻地沦陷自动改道总部',()=>{
  // 场景 A：转移驻地途中折返，沿原路返回并在抵达后恢复原驻防
  const s=setup()
  assert(stationTroops(s,1,[1]).ok)
  const t=startGarrisonTransfer(s,1,1,2);assert(t.ok)
  assert.equal(t.order.originId,1);assert.equal(t.order.originStationed,true)
  advanceMarches(s,2)
  const mid=marchPosition(t.order)
  const back=returnMarchToOrigin(s,t.order.id)
  assert(back.ok,back.message)
  assert.equal(t.order.kind,'village');assert.equal(t.order.targetId,1)
  near(marchPosition(t.order).x,mid.x);near(marchPosition(t.order).y,mid.y)
  // 已在返程途中不允许重复触发
  assert.equal(returnMarchToOrigin(s,t.order.id).ok,false)
  const loaded=normalizeSave(structuredClone(s))
  assert.deepEqual(loaded,s)
  advanceMarches(loaded,10000)
  assert.equal(loaded.marchingOrders.length,0)
  assert.deepEqual(villageUnits(loaded,1).map(u=>u.id),[1])
  assert.equal(villageUnits(loaded,2).length,0)

  // 场景 B：点击「撤回总部」后反悔，中途点击「返回原本驻地」回到原据点重新驻防
  const s2=setup(),site=MAP_REGIONS.find(r=>!r.enemyTroops&&r.id!==mapBase(s2).roadId&&r.villageId!==s2.baseVillageId)
  assert(occupyRegion(s2,site.id,[2]).ok)
  const rec=startRecallMarch(s2,site.id,2);assert(rec.ok&&rec.order)
  advanceMarches(s2,1.5)
  const backSite=returnMarchToOrigin(s2,rec.order.id)
  assert(backSite.ok,backSite.message)
  advanceMarches(s2,10000)
  assert.equal(s2.marchingOrders.length,0)
  assert.deepEqual(regionUnits(s2,site.id).map(u=>u.id),[2])

  // 场景 C：原驻地在中途被敌军占领时，返回原本驻地自动改道撤回根据地中心
  const s3=setup()
  assert(stationTroops(s3,1,[1]).ok)
  const t3=startGarrisonTransfer(s3,1,1,2);assert(t3.ok)
  advanceMarches(s3,1.5)
  s3.mapRegions[1].enemies=[{name:'敌1班',type:'squad',weapon:'rifle',troops:10}]
  const info3=marchOriginInfo(s3,t3.order)
  assert.equal(info3.fallbackToBase,true)
  const backBase=returnMarchToOrigin(s3,t3.order.id)
  assert(backBase.ok&&backBase.fallbackToBase)
  assert.equal(t3.order.kind,'base')
  advanceMarches(s3,10000)
  assert.equal(s3.marchingOrders.length,0)
  assert(baseForces(s3).units.some(u=>u.id===1))
})

test('大地图点击行军部队可打开行军调度，支持修改目的地与返回原本驻地',()=>{
  const s=setup()
  assert(stationTroops(s,1,[1]).ok)
  const t=startGarrisonTransfer(s,1,1,2);assert(t.ok)
  advanceMarches(s,1.5)
  const g=game(s)
  fitCamera(g.mapCamera)
  g.buttons=[];g.drawMapMarches()
  const marchBtn=g.buttons.find(b=>b.id==='map-march-'+t.order.id)
  assert(marchBtn,'大地图行军部队应注册可点击热区')
  marchBtn.fn()
  assert.equal(g.modal,'march-control')

  // 点「修改目的地」进入大地图选点，再选 3 号村庄确认改道
  g.buttons=[];g.drawModal()
  assert(g.buttons.some(b=>b.id==='march-control-return'))
  assert(g.buttons.some(b=>b.id==='march-control-reroute'))
  g.buttons.find(b=>b.id==='march-control-reroute').fn()
  assert.equal(g.modal,null);assert.equal(g.marchReroute?.orderId,t.order.id)
  g.selectMarchRerouteTarget(MAP_SITES[2],false)
  assert.equal(g.modal,'march-reroute')
  g.buttons=[];g.drawModal()
  g.buttons.find(b=>b.id==='march-reroute-confirm').fn()
  assert.equal(g.modal,null);assert.equal(g.marchReroute,null)
  assert.equal(t.order.targetId,3)

  // 再次点开行军调度并点「返回原本驻地」
  g.openMarchControl(t.order.id)
  g.buttons=[];g.drawModal()
  g.buttons.find(b=>b.id==='march-control-return').fn()
  assert.equal(g.modal,null)
  assert.equal(t.order.kind,'village');assert.equal(t.order.targetId,1)
  advanceMarches(g.save,10000)
  assert.deepEqual(villageUnits(g.save,1).map(u=>u.id),[1])
})
