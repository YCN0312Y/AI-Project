import {loadLegacyUnit} from './legacy-formation.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {freshSave,setFormation,normalizeSave} from '../js/state.js'
import {MAP_BASE,MAP_SITES,MAP_REGIONS,MAP_CITIES,MAP_ROADS,MAP_REGION_ROADS,OCCUPIABLE_SITES,mapLocation,mapRegion} from '../js/world-map.js'
import {startMarch,advanceMarches,marchPosition,marchRoute,routeLength,MARCH_COLUMN_SPACING,playerTravel} from '../js/marching.js'
import {stationTroops} from '../js/villages.js'
import {occupyRegion,regionOwner,regionEnemyTroops,regionRecord} from '../js/regions.js'
import {RAID_RESPONSE_WINDOW,RAID_TRAVEL_SECONDS,raidMarches,raidSite} from '../js/raids.js'
import {roadContact,encounterTerrainFor,encounterBattle,encounterStrength,advanceEncounters,stepEncounter,finishEncounter,supportOptions,sendSupport,safeHaven,removeEncounterReport,clearEncounterReports} from '../js/encounters.js'
import {fieldLayoutFor,boxHitsRoadSamples,buildRoadSamples} from '../js/covers.js'
import {battleGround} from '../js/atlas.js'
import {Game} from '../js/game.js'

function setup(troops=600){
  const s=freshSave()
  s.troops=troops;s.weaponCounts.rifle=troops;s.bullets=20000;s.cookedRice=500
  for(let i=0;i<5;i++)assert(loadLegacyUnit(s,'company',100).ok)
  return s
}
function mockCtx(){
  const labels=[]
  const ctx=new Proxy({labels},{
    get:(o,k)=>k==='labels'?labels:k==='fillText'?((txt)=>labels.push(String(txt))):o[k]??(()=>{}),
    set:(o,k,v)=>(o[k]=v,true)
  })
  return ctx
}
function makeGame(s=setup()){
  const g=Object.create(Game.prototype)
  Object.assign(g,{save:s,scene:'world-map',modal:null,buttons:[],notify(m){this.message=m},persist(){this.saved=structuredClone(this.save)}})
  g.ctx=mockCtx()
  g.openWorldMap()
  return g
}
function tapButton(g,id){
  const btn=g.buttons.find(b=>b.id===id)
  assert(btn,`未找到按钮 ${id}，现有：${g.buttons.map(b=>b.id).join(', ')}`)
  btn.fn()
}
function findDirectRoadPair(){
  // 找一条直连禾川村(base)的道路端点，确保双方走完全相同的双向路径。
  const baseId=MAP_BASE.roadId
  const road=[...MAP_ROADS,...MAP_REGION_ROADS].find(r=>r.from===baseId||r.to===baseId)
  assert(road)
  const otherId=road.from===baseId?road.to:road.from
  return {baseId,otherId,other:mapRegion(otherId)}
}
function spawnHeadOnEncounter(s,{playerIds=[1],enemyForce=80,enemyType='raid'}={}){
  const {baseId,otherId,other}=findDirectRoadPair()
  for(const rec of Object.values(s.mapRegions))rec.enemies=[]
  regionRecord(s,otherId).enemies=[{name:'敌1连',type:'company',weapon:'rifle',troops:enemyForce}]
  const m=startMarch(s,'region',otherId,playerIds)
  assert(m.ok,m.message)
  const sentUnits=[{name:'敌1连',type:'company',weapon:'rifle',troops:enemyForce}]
  const alert={id:++s.raidSerial,siteId:MAP_BASE.villageId,originId:otherId,force:enemyForce,responseSeconds:RAID_RESPONSE_WINDOW,sentUnits}
  if(enemyType==='reinforcement'){alert.reinforcement=true;s.enemyReinforcement=alert}
  else if(enemyType==='occupation'){s.enemyOccupation=alert}
  else s.raidAlerts.push(alert)
  // 同步推进足够时间使双方在路中迎面相遇
  let started=[]
  for(let i=0;i<60&&!started.length;i++){
    const res=advanceEncounters(s,.25)
    if(res.started.length){started=res.started;break}
    advanceMarches(s,.25)
    alert.responseSeconds=Math.max(0,alert.responseSeconds-.25)
  }
  assert.equal(started.length,1,'双方同路相向行军应触发遭遇战')
  return {e:started[0],order:m.order,alert,otherId,other,baseId}
}

test('roadContact 严格按实际道路与交叉口判定，区分正面/侧翼/追击/遇袭，隔河隔山平行道路不误触发',()=>{
  const head=roadContact(
    {route:[{x:0,y:100},{x:400,y:100}],travelled:0,speed:100},
    {route:[{x:400,y:100},{x:0,y:100}],travelled:0,speed:100},
    3
  )
  assert(head);assert.equal(head.direction,'head')
  assert(Math.abs(head.t-2)<.05);assert(Math.abs(head.point.x-200)<5)

  // 交叉路口侧翼截击
  const flank=roadContact(
    {route:[{x:200,y:0},{x:200,y:400}],travelled:0,speed:100},
    {route:[{x:0,y:200},{x:400,y:200}],travelled:0,speed:100},
    3
  )
  assert(flank);assert.equal(flank.direction,'flank')
  assert(Math.abs(flank.point.x-200)<5&&Math.abs(flank.point.y-200)<5)

  // 同向尾随追击（我快敌慢）与后队遇袭（敌快我慢）
  const pursuit=roadContact(
    {route:[{x:0,y:100},{x:600,y:100}],travelled:0,speed:160},
    {route:[{x:0,y:100},{x:600,y:100}],travelled:80,speed:80},
    2
  )
  assert(pursuit);assert.equal(pursuit.direction,'pursuit')

  const pursued=roadContact(
    {route:[{x:0,y:100},{x:600,y:100}],travelled:80,speed:80},
    {route:[{x:0,y:100},{x:600,y:100}],travelled:0,speed:160},
    2
  )
  assert(pursued);assert.equal(pursued.direction,'pursued')

  // 隔河/隔山的平行道路（相距 30px，虽近但不在同一条道路上）绝不误触发
  const acrossRiver=roadContact(
    {route:[{x:0,y:100},{x:400,y:100}],travelled:0,speed:100},
    {route:[{x:400,y:130},{x:0,y:130}],travelled:0,speed:100},
    4
  )
  assert.equal(acrossRiver,null)

  // 不相交斜路（最近处仍差 14px 未交汇）不触发
  const nonIntersecting=roadContact(
    {route:[{x:0,y:0},{x:100,y:0}],travelled:0,speed:100},
    {route:[{x:114,y:-50},{x:114,y:50}],travelled:0,speed:100},
    2
  )
  assert.equal(nonIntersecting,null)

  // 同一条道路带极小浮点偏移（2px）仍能稳定判定
  const jitter=roadContact(
    {route:[{x:0,y:100},{x:400,y:100}],travelled:0,speed:100},
    {route:[{x:400,y:102},{x:0,y:102}],travelled:0,speed:100},
    3
  )
  assert(jitter);assert.equal(jitter.direction,'head')
})

test('六类遭遇战地形映射正确，平原与城郊战场零重叠且均可正常渲染',()=>{
  const village=MAP_SITES[0]
  const mountain=MAP_REGIONS.find(s=>s.type==='mountain')
  const forest=MAP_REGIONS.find(s=>s.type==='forest')
  const river=MAP_REGIONS.find(s=>s.type==='river')
  const city=MAP_CITIES[0]
  assert.equal(encounterTerrainFor({x:village.x+80,y:village.y}).terrain,'village')
  assert.equal(encounterTerrainFor({x:mountain.x+80,y:mountain.y}).terrain,'mountain')
  assert.equal(encounterTerrainFor({x:forest.x+80,y:forest.y}).terrain,'forest')
  assert.equal(encounterTerrainFor({x:river.x+80,y:river.y}).terrain,'river')
  const sub=encounterTerrainFor({x:city.x+120,y:city.y})
  assert.equal(sub.terrain,'suburb');assert.equal(sub.mapLabel,'城郊遭遇战')
  const far=encounterTerrainFor({x:99999,y:99999})
  assert.equal(far.terrain,'plains');assert.equal(far.mapLabel,'平原遭遇战')

  // 校验 plains 和 suburb 掩体零重叠、严格避路，并且 battleGround 正常绘制不抛错
  for(const terrain of ['plains','suburb']){
    const layout=fieldLayoutFor(terrain,'enc-test-seed-1')
    assert(layout.covers.length>=18,`${terrain} 应生成充足掩体`)
    const roads=terrain==='plains'?layout.plains.roads:layout.suburb.roads
    const samples=buildRoadSamples(roads)
    for(let i=0;i<layout.covers.length;i++){
      const a=layout.covers[i]
      assert(!boxHitsRoadSamples(a.x-a.w/2,a.y-a.h/2,a.x+a.w/2,a.y+a.h/2,samples,6),`${terrain} 掩体不得压住道路`)
      for(let j=i+1;j<layout.covers.length;j++){
        const b=layout.covers[j]
        const overlapX=Math.abs(a.x-b.x)<(a.w+b.w)/2
        const overlapY=Math.abs(a.y-b.y)<(a.h+b.h)/2
        assert(!(overlapX&&overlapY),`${terrain} 掩体 ${a.id} 与 ${b.id} 重叠`)
      }
    }
    const ctx=mockCtx()
    battleGround(ctx,0,3400,terrain,null,{x:0,y:0,w:3400,h:1700,expanded:true},layout.covers,1.5)
  }
})

test('遭遇战敌军以行军状态入场并启用视野扇区，尾随追击与侧翼截击可实施背后偷袭',()=>{
  const s=setup()
  const {e}=spawnHeadOnEncounter(s,{playerIds:[1],enemyForce:60})
  // 测试尾随追击部署
  const b=encounterBattle(s,e)
  b.regionEnemyQueue=[{name:'敌1连',type:'company',weapon:'rifle',troops:60}]
  b.enemies=[];b.contactMade=false
  b.deployEncounter('pursuit')
  assert.equal(b.garrison,true)
  assert.equal(b.enemies[0].marching,true)
  assert.equal(b.enemies[0].patrol.mode,'patrol')
  assert.equal(b.inVisionCone(b.enemies[0],b.units[0]),false,'追击时我军在敌背后视野外')
  assert.equal(b.openingAmbush(b.enemies[0],b.units[0]),true,'追击首轮满足背后偷袭')

  // 推进到射程内开火（清空障碍并就绪射速）应触发偷袭 +35%
  b.covers=[];b.nav=null
  b.units[0].x=b.enemies[0].x-180;b.units[0].y=b.enemies[0].y
  b.units[0].target={x:b.units[0].x,y:b.units[0].y}
  b.units[0].groups.forEach(g=>{g.cool=0})
  b.update(.05)
  assert(b.bursts.some(f=>f.kind==='ambush'),'追击首轮开火应触发偷袭 +35% 提示')

  // 测试侧翼截击部署：初始处于敌军视野外
  b.regionEnemyQueue=[{name:'敌1连',type:'company',weapon:'rifle',troops:60}]
  b.enemies=[];b.contactMade=false
  b.deployEncounter('flank')
  assert.equal(b.inVisionCone(b.enemies[0],b.units[0]),false,'侧翼截击初始应处于敌方视野外')

  // 渡口(river)地形侧翼部署不应落入河道中心(1520..1880)
  b.terrain='river';b.regionEnemyQueue=[{name:'敌1连',type:'company',weapon:'rifle',troops:60}]
  b.enemies=[];b.deployEncounter('flank')
  assert(Math.abs(b.units[0].x-1700)>180&&Math.abs(b.enemies[0].x-1700)>180,'渡口遭遇战双方不应出生在河道水中')
})

test('遭遇战默认后台自动应战，我方胜利后缴获装备子弹并继续原行军，且不直接占领附近据点',t=>{
  t.mock.method(Math,'random',()=>.5)
  const s=setup(600)
  const {e,order,otherId}=spawnHeadOnEncounter(s,{playerIds:[1,2],enemyForce:40})
  const bulletsBefore=s.bullets,riflesBefore=s.weaponCounts.rifle
  assert.equal(order.encounterId,e.id)
  assert.match(e.roadPlace,/至.+途中/)
  // 自动应战直至结束
  let report=null
  for(let i=0;i<600&&!report;i++){
    const res=advanceEncounters(s,.25)
    if(res.finished.length)report=res.finished[0]
  }
  assert(report,'自动应战应正常结算')
  assert(report.outcome==='我方获胜'||report.outcome==='敌军撤退')
  assert.equal(s.encounters.length,0)
  assert.equal(s.raidAlerts.length,0)
  assert.equal(order.encounterId,undefined,'战后原行军命令应解除锁定继续前进')
  assert(s.marchingOrders.includes(order),'幸存我军应继续原行军')
  assert(s.weaponCounts.rifle>=riflesBefore,'胜利打扫战场应回收/缴获武器')
  assert(report.capturedBullets>0||report.outcome==='敌军撤退')
  assert.notEqual(regionOwner(s,otherId),'player','沿途遭遇战胜利不得直接占领目标据点')
})

test('敌军增援与进驻均可在途中拦截；敌军获胜扣除实际伤亡继续原任务；双方全军覆没则双向清空',()=>{
  // 1) 拦截敌军增援纵队 + 敌军获胜后带余兵继续前进
  const s1=setup(600)
  const {e:e1,alert:rein}=spawnHeadOnEncounter(s1,{playerIds:[1],enemyForce:180,enemyType:'reinforcement'})
  assert.equal(s1.enemyReinforcement,rein)
  assert.equal(rein.encounterId,e1.id)
  const b1=encounterBattle(s1,e1)
  b1.units.forEach(u=>{u.hp=0})
  b1.enemies[0].hp=74
  b1.syncHealth()
  const r1=finishEncounter(s1,e1)
  assert.equal(r1.outcome,'我方战败')
  assert.equal(r1.remaining,74)
  assert.equal(s1.marchingOrders.length,0)
  assert.equal(s1.enemyReinforcement.encounterId,undefined)
  assert.equal(s1.enemyReinforcement.force,74,'敌军获胜后应仅带剩余 74 人继续执行增援任务')

  // 2) 拦截敌军进驻纵队 + 双方全军覆没
  const s2=setup(600)
  const {e:e2,alert:occ}=spawnHeadOnEncounter(s2,{playerIds:[1],enemyForce:100,enemyType:'occupation'})
  assert.equal(s2.enemyOccupation,occ)
  const b2=encounterBattle(s2,e2)
  b2.units.forEach(u=>{u.hp=0});b2.enemies.forEach(en=>{en.hp=0})
  b2.syncHealth()
  const r2=finishEncounter(s2,e2)
  assert.equal(r2.outcome,'双方全军覆没')
  assert.equal(s2.marchingOrders.length,0)
  assert.equal(s2.enemyOccupation,null)
})

test('多支部队纵队按距离陆续参战，驻军与行军援军可增援，敌方途经纵队亦自动加入战斗',()=>{
  const s=setup(600)
  // 先派 3 支连队排成纵队触发遭遇战
  const {e,order,otherId}=spawnHeadOnEncounter(s,{playerIds:[1,2,3],enemyForce:120})
  const b=encounterBattle(s,e)
  assert.equal(b.units.length,1,'排头兵 1 连率先进入战斗')
  assert.equal(e.column.length,2,'后队 2 连与 3 连留在纵队按距离赶来')
  assert.equal(e.column[0].distance,MARCH_COLUMN_SPACING)
  assert.equal(e.column[1].distance,2*MARCH_COLUMN_SPACING)
  // 推进足够时间让后队陆续入场
  stepEncounter(s,e,playerTravel(s,{...order,travelled:Math.max(0,order.travelled-MARCH_COLUMN_SPACING)},Infinity,Math.max(order.travelled,MARCH_COLUMN_SPACING)).seconds+.15,true)
  assert.equal(b.units.length,2,'2 连抵达后自动加入战场')
  stepEncounter(s,e,playerTravel(s,{...order,travelled:Math.max(0,order.travelled-MARCH_COLUMN_SPACING)},Infinity,Math.max(order.travelled,MARCH_COLUMN_SPACING)).seconds+.15,true)
  assert.equal(b.units.length,3,'3 连随后抵达加入战场')

  // 从驻军调派 4 连增援，从另一行军调派 5 连增援
  assert(stationTroops(s,MAP_SITES[1].id,[4]).ok)
  const opts=supportOptions(s,e)
  const garrisonOpt=opts.find(o=>o.key==='unit-4')
  assert(garrisonOpt,'应可从驻地调派增援')
  assert.equal(sendSupport(s,e,'unit-4'),true)
  assert.equal(e.support.length,1)

  // 添加第二路敌军经过该遭遇点，验证敌方援军也会汇入
  const extraEnemy={id:++s.raidSerial,siteId:MAP_BASE.villageId,originId:otherId,force:50,
    responseSeconds:RAID_RESPONSE_WINDOW-.2,sentUnits:[{name:'敌2连',type:'company',weapon:'machinegun',troops:50}]}
  s.raidAlerts.push(extraEnemy)
  const enemiesBefore=b.enemies.length,forceBefore=e.force
  for(let i=0;i<60&&!extraEnemy.encounterId;i++){
    advanceEncounters(s,.2,e.id)
    if(!extraEnemy.encounterId)extraEnemy.responseSeconds=Math.max(0,extraEnemy.responseSeconds-.2)
  }
  assert.equal(extraEnemy.encounterId,e.id,'途经交战点的第二路敌军应自动汇入遭遇战')
  assert.equal(e.force,forceBefore+50)
  assert(b.enemies.length>enemiesBefore)
})

test('我方撤退遵循「村庄>树林>河流>山地>城池」优先级；敌军重创撤退将余兵退回原出发据点',()=>{
  const s=setup(600)
  const {e,order,alert,otherId}=spawnHeadOnEncounter(s,{playerIds:[1],enemyForce:90})
  // 在周围同时占据山地和村庄，验证 safeHaven 优先选择村庄
  const mountain=MAP_REGIONS.find(site=>site.type==='mountain'&&site.id!==otherId&&Math.hypot(site.x-e.x,site.y-e.y)<2200)
  const village=OCCUPIABLE_SITES.find(site=>site.type==='village'&&site.id!==otherId&&Math.hypot(site.x-e.x,site.y-e.y)<2200)
  if(mountain&&village){
    regionRecord(s,mountain.id).enemies=[];regionRecord(s,village.id).enemies=[]
    assert(occupyRegion(s,mountain.id,[4]).ok)
    assert(occupyRegion(s,village.id,[5]).ok)
    const haven=safeHaven(s,e)
    assert.equal(haven.type,'village','安全撤离点应优先选择村庄而非山地')
  }
  // 1) 测试我方主动撤退
  const b=encounterBattle(s,e)
  b.enemies[0].hp=65
  const repRetreat=finishEncounter(s,e,true)
  assert.equal(repRetreat.outcome,'我方撤退')
  assert(repRetreat.retreatTo)
  assert.equal(order.retreat,true,'我方撤退后应切换为撤退行军')
  assert.equal(alert.encounterId,undefined,'敌军应解除锁定继续前进')
  assert.equal(alert.force,65)
  assert.equal(advanceEncounters(s,.05).started.length,0,'撤离时不应立刻与同一路残敌再次交战')

  // 2) 测试敌军撤退（退回原出发据点，我方继续原行军）
  const s2=setup(600)
  const {e:e2,order:ord2,otherId:origId}=spawnHeadOnEncounter(s2,{playerIds:[1,2],enemyForce:80})
  const origBefore=regionEnemyTroops(s2,origId)
  const b2=encounterBattle(s2,e2)
  b2.enemies[0].hp=12
  const repEnemyRetreat=finishEncounter(s2,e2,false,true)
  assert.equal(repEnemyRetreat.outcome,'敌军撤退')
  assert.equal(repEnemyRetreat.enemyRetreatTo,mapRegion(origId).name)
  assert.equal(s2.raidAlerts.length,0,'撤退敌军不再继续进攻原目标')
  assert.equal(regionEnemyTroops(s2,origId),origBefore+12,'敌军撤退残部应退回原出发据点')
  assert.equal(ord2.encounterId,undefined)
  assert(!ord2.retreat,'敌军撤退后我方幸存部队应继续原行军')
})

test('遭遇战与战报支持完整存档读档、亲自指挥与自动交接、以及手动单条/一键清除战报',()=>{
  const g=makeGame(setup(600)),s=g.save
  const {e}=spawnHeadOnEncounter(s,{playerIds:[1,2],enemyForce:60})
  stepEncounter(s,e,1.2,false)
  const loaded=normalizeSave(structuredClone(s))
  assert.deepEqual(loaded.encounters,s.encounters,'遭遇战中途读档应完整还原')
  const lb=encounterBattle(loaded,loaded.encounters[0])
  assert.equal(lb.garrison,true)
  assert(lb.enemies[0].patrol,'读档后敌军行军/巡逻状态应保留')

  // 亲自指挥与交回自动应战
  g.openEncounter(e.id);assert.equal(g.modal,'encounter')
  g.drawModal()
  tapButton(g,'road-command')
  assert.equal(g.scene,'battle');assert.equal(g.battle.encounterId,e.id)
  g.leaveEncounter()
  assert.equal(g.scene,'world-map');assert.equal(s.encounters.length,1)

  // 结算战报并验证持久保存与手动清除
  const rep=finishEncounter(s,e,true)
  assert.equal(s.encounterReports.length,1)
  advanceEncounters(s,120)
  assert.equal(s.encounterReports.length,1,'遭遇战报不应自动消失')
  assert.deepEqual(normalizeSave(structuredClone(s)).encounterReports,s.encounterReports)
  assert.equal(removeEncounterReport(s,rep.id),true)
  assert.equal(s.encounterReports.length,0)
  s.encounterReports.push(rep)
  assert.equal(clearEncounterReports(s),true)
  assert.equal(s.encounterReports.length,0)
})

test('统一左侧「战况播报」整合遭遇战、驻地遭袭、敌军增援定位与据点争夺战查看',()=>{
  const g=makeGame(setup(600)),s=g.save
  const {e,otherId}=spawnHeadOnEncounter(s,{playerIds:[1],enemyForce:60})
  // 2) 添加一条驻地遭袭警报
  assert(stationTroops(s,MAP_SITES[0].id,[2]).ok)
  const raidOriginSite=MAP_CITIES[0]
  const raid={id:++s.raidSerial,siteId:MAP_SITES[0].id,originId:raidOriginSite.id,force:50,
    responseSeconds:RAID_RESPONSE_WINDOW-2,sentUnits:[{name:'敌袭击连',type:'company',weapon:'rifle',troops:50}]}
  s.raidAlerts.push(raid)
  // 3) 添加一条敌军增援动向
  const reinTarget=MAP_REGIONS.find(site=>site.type==='mountain'&&site.id!==otherId)
  s.enemyReinforcement={id:++s.raidSerial,siteId:reinTarget.id,originId:raidOriginSite.id,force:120,
    responseSeconds:RAID_RESPONSE_WINDOW-3,sentUnits:[{name:'敌援军连',type:'company',weapon:'rifle',troops:120}],reinforcement:true}
  // 4) 添加一条我军进攻敌占据点的行军（争夺战）
  const attackTarget=MAP_REGIONS.find(site=>site.type==='forest'&&site.id!==otherId&&site.id!==reinTarget.id)
  regionRecord(s,attackTarget.id).enemies=[{name:'敌守军班',type:'squad',weapon:'rifle',troops:20}]
  const atk=startMarch(s,'region',attackTarget.id,[3]);assert(atk.ok)

  g.openWorldMap();g.buttons=[];g.ctx.labels.length=0;g.drawWorldMap()
  tapButton(g,'raid-alert-toggle')
  g.buttons=[];g.ctx.labels.length=0;g.drawWorldMap()
  assert(g.ctx.labels.includes('战况播报'),'左侧面板标题应升级为战况播报')
  assert(g.buttons.some(b=>b.id==='raid-alert-road-'+e.id),'应包含行军遭遇战入口')
  assert(g.buttons.some(b=>b.id==='raid-alert-'+raid.id),'应保留驻地遭袭入口')
  assert(g.buttons.some(b=>b.id==='raid-alert-move-'+s.enemyReinforcement.id),'应包含敌军增援定位入口')
  assert(g.buttons.some(b=>b.id==='raid-alert-attack-'+atk.order.id),'应包含据点争夺战查看入口')

  // 点击遭遇战条目打开完整遭遇战界面，校验配枪与四大按钮齐全
  tapButton(g,'raid-alert-road-'+e.id)
  assert.equal(g.modal,'encounter')
  g.buttons=[];g.ctx.labels.length=0;g.drawModal()
  assert(g.ctx.labels.some(l=>l.includes('交战位置')))
  assert(g.ctx.labels.some(l=>l.includes('战场环境')))
  assert(g.ctx.labels.some(l=>l.includes('当前天气')))
  assert(g.ctx.labels.some(l=>l.includes('配枪')))
  for(const btnId of ['road-command','road-auto','road-support','road-retreat']){
    assert(g.buttons.some(b=>b.id===btnId),`遭遇战界面应包含按钮 ${btnId}`)
  }

  // 点击敌军增援条目应定位镜头并提示
  g.modal=null;g.buttons=[];g.drawWorldMap()
  tapButton(g,'raid-alert-move-'+s.enemyReinforcement.id)
  assert.match(g.message,/增援/)

  // 点击争夺战条目应打开目标据点
  g.buttons=[];g.drawWorldMap()
  tapButton(g,'raid-alert-attack-'+atk.order.id)
  assert.equal(g.modal,'region')

  // 验证遭遇战请求增援弹窗改为滚动框（无 aid-prev / aid-next 分页按钮）
  const extraIds=[]
  for(let i=0;i<6;i++){assert(setFormation(s,'squad',10).ok);extraIds.push(s.formations[s.formations.length-1].id)}
  assert(stationTroops(s,MAP_SITES[1].id,extraIds).ok)
  g.openEncounter(e.id);g.buttons=[];g.drawModal()
  tapButton(g,'road-support');assert.equal(g.modal,'road-support')
  g.buttons=[];g.drawModal()
  assert(!g.buttons.some(b=>b.id==='aid-prev'||b.id==='aid-next'))
  assert(g.rosterScroll?.max>0&&g.rosterScroll.axis==='y')
  const lastChoice=g.supportCache.choices[g.supportCache.choices.length-1]
  assert(!g.buttons.some(b=>b.id==='aid-'+lastChoice.key))
  g.scrollRoster(g.rosterScroll.max);g.buttons=[];g.drawModal()
  assert(g.buttons.some(b=>b.id==='aid-'+lastChoice.key))
})
