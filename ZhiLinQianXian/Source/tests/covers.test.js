import test from 'node:test'
import assert from 'node:assert/strict'
import { COVER_TYPES,TERRAIN_COVER_TYPES,COVER_ZONE,makeCovers,coverAt,coverReduction } from '../js/covers.js'
import { CampaignBattle } from '../js/campaign.js'
import { weaponById,GRENADE } from '../js/weapons.js'
import { freshSave,setFormation } from '../js/state.js'
import { MAP_REGIONS,MAP_CITIES } from '../js/world-map.js'
import { Game } from '../js/game.js'

const roster=(troops=100)=>({id:1,name:'1班',troops,groups:[{weapon:'rifle',troops}]})
const TEST_COVER={id:'test-cover',type:'sandbag',name:'沙袋工事',x:560,y:400,w:52,h:20,reduction:.35}

test('每场战斗按种子生成固定掩体布局，分布在中场上下两带且互不重叠',()=>{
  const a=makeCovers('campaign:1'),again=makeCovers('campaign:1'),other=makeCovers('campaign:2')
  assert.equal(a.length,COVER_ZONE.count);assert.deepEqual(a,again)
  assert.notDeepEqual(a.map(cover=>[cover.type,cover.x,cover.y]),other.map(cover=>[cover.type,cover.x,cover.y]))
  for(const cover of a){
    assert(COVER_TYPES.some(type=>type.id===cover.type))
    assert(cover.reduction>0&&cover.reduction<1)
    assert(cover.x>=COVER_ZONE.minX&&cover.x<=COVER_ZONE.maxX)
    assert(COVER_ZONE.bands.some(([lo,hi])=>cover.y>=lo&&cover.y<=hi))
  }
  for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)assert(Math.hypot(a[i].x-a[j].x,a[i].y-a[j].y)>=COVER_ZONE.minGap)
})

test('闯关、地区争夺与驻地防守各有自己的掩体布局',()=>{
  const campaign=new CampaignBattle(1,[roster()]),region=new CampaignBattle(1,[roster()],[],null,'region:3'),raid=new CampaignBattle(1,[roster()],[],null,'raid:9')
  for(const battle of [campaign,region,raid])assert.equal(battle.covers.length,COVER_ZONE.count)
  assert.notDeepEqual(campaign.covers,region.covers);assert.notDeepEqual(region.covers,raid.covers)
  assert(coverAt(campaign.covers,campaign.covers[0].x,campaign.covers[0].y)===campaign.covers[0])
  assert.equal(coverAt(campaign.covers,120,405),null)
  assert.equal(coverReduction(campaign.covers,120,405),1)
})

test('贴近掩体的单位受到的射击伤害按掩体比例降低，离开后恢复正常',()=>{
  const battleFor=(actorX,actorY,enemyX,enemyY,{silenceActor=false,actorTroops=100,enemyMaxHp=100000,enemyTroops=100000}={})=>{
    const battle=new CampaignBattle(1,[roster(actorTroops)],null)
    const actor=battle.units[0]
    battle.covers=[TEST_COVER];battle.pending=0
    battle.enemies=[{x:enemyX,y:enemyY,hp:enemyMaxHp,maxHp:enemyMaxHp,troops:enemyTroops,cool:silenceActor?0:100,weapon:'rifle'}]
    actor.x=actorX;actor.y=actorY;actor.target={x:actorX,y:actorY}
    actor.groups.forEach(group=>{group.cool=silenceActor?1000:0})
    battle.update(.01)
    return {battle,actor,enemyMaxHp}
  }
  // 我方射击掩体上的敌人（同距300px对比）：敌人减伤。
  const open=battleFor(400,400,700,400),covered=battleFor(260,400,560,400)
  const openDealt=open.enemyMaxHp-open.battle.enemies[0].hp,coveredDealt=covered.enemyMaxHp-covered.battle.enemies[0].hp
  assert(openDealt>0);assert(Math.abs(coveredDealt/openDealt-(1-TEST_COVER.reduction))<1e-9)
  // 敌方射击贴在掩体上的我方单位：我方同样减伤。
  const hitOptions={silenceActor:true,actorTroops:1000,enemyMaxHp:100,enemyTroops:10}
  const openHit=battleFor(400,400,520,400,hitOptions),coveredHit=battleFor(560,400,680,400,hitOptions)
  const openTaken=openHit.actor.maxHp-openHit.actor.hp,coveredTaken=coveredHit.actor.maxHp-coveredHit.actor.hp
  assert(openTaken>0&&openHit.actor.hp>0);assert(Math.abs(coveredTaken/openTaken-(1-TEST_COVER.reduction))<1e-9)
})

test('战斗界面绘制掩体，并给贴近掩体的存活单位标注“掩体中”',()=>{
  const g=Object.create(Game.prototype),labels=[]
  g.save=freshSave();g.scene='battle';g.modal=null;g.buttons=[];g.battleRosterPage=0
  g.ctx=new Proxy({fillText:value=>labels.push(String(value))},{get:(object,key)=>object[key]??(()=>{}),set:(object,key,value)=>(object[key]=value,true)})
  g.battle=new CampaignBattle(1,[roster(100)]);g.battle.pending=0;g.battle.enemies=[]
  const unit=g.battle.units[0],cover=g.battle.covers[0]
  unit.x=cover.x;unit.y=cover.y;unit.target={x:cover.x,y:cover.y}
  g.drawBattle();assert(labels.includes('掩体中'))
  labels.length=0
  unit.x=400;unit.y=405;unit.target={x:400,y:405}
  g.drawBattle();assert.equal(labels.includes('掩体中'),false)
})

test('不同地形据点的战斗生成对应地形掩体，全部地形战场与掩体类型均可正常绘制',()=>{
  const g=Object.create(Game.prototype)
  g.save=freshSave();g.scene='battle';g.modal=null;g.buttons=[];g.battleRosterPage=0
  g.ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(object,key)=>object[key]??(()=>{}),set:(object,key,value)=>(object[key]=value,true)})
  for(const terrain of Object.keys(TERRAIN_COVER_TYPES)){
    const allowed=TERRAIN_COVER_TYPES[terrain]
    const covers=makeCovers('site:1',terrain)
    assert.equal(covers.length,COVER_ZONE.count)
    for(const cover of covers)assert(allowed.includes(cover.type),`${terrain}不应出现${cover.type}`)
    g.battle=new CampaignBattle(1,[roster(100)],[],null,'site:1',terrain)
    assert.equal(g.battle.terrain,terrain)
    g.drawBattle()
  }
  // 真实地区开战携带对应地形
  const s=freshSave();s.troops=100;s.weaponCounts.rifle=100;s.bullets=100;setFormation(s,'squad',10)
  const forest=MAP_REGIONS.find(r=>r.type==='forest'&&r.enemyTroops>0)
  const g2=Object.create(Game.prototype)
  Object.assign(g2,{save:s,scene:'world-map',modal:null,buttons:[],persist(){},notify(){}})
  assert(g2.beginRegionBattle(forest.id,[1]))
  assert.equal(g2.battle.terrain,'forest')
  for(const cover of g2.battle.covers)assert(TERRAIN_COVER_TYPES.forest.includes(cover.type))
})

test('据点地标和盾牌均可抵达，按实际工事范围减伤，建筑、农田、道路与掩体排布随据点种子整体打乱',()=>{
  for(const [terrain,landmark] of Object.entries({village:'祠堂',forest:'伐木场',mountain:'山口哨卡',river:'旧渡口'})){
    const b=new CampaignBattle(1,[roster()],[],null,'field:1',terrain)
    assert.ok(b.covers.length>=22)
    if(terrain==='village')assert.ok(b.covers.filter(c=>c.type==='house').length>=10,'村庄应包含更丰富的房屋建筑（不少于10座）')
    assert.deepEqual(b.covers,makeCovers('field:1',terrain,b.arena))
    const other=makeCovers('field:2',terrain,b.arena)
    assert.notDeepEqual(b.covers,other)
    assert.notDeepEqual(b.covers.filter(p=>p.label).map(p=>[p.x,p.y]),other.filter(p=>p.label).map(p=>[p.x,p.y]),terrain+' 不同据点地标位置应随机变化')
    assert(b.covers.some(p=>p.label===landmark))
    for(const p of b.covers){
      assert(p.field&&TERRAIN_COVER_TYPES[terrain].includes(p.type))
      for(const q of b.covers)if(q!==p){
        assert(Math.abs(p.x-q.x)>(p.w+q.w)/2+p.pad+q.pad||Math.abs(p.y-q.y)>(p.h+q.h)/2+p.pad+q.pad)
      }
      assert.equal(coverAt(b.covers,p.x,p.y),p)
      assert(b.command(p.x,p.y))
      const goal=b.selectedUnit.path.at(-1)
      if(p.solid)assert(Math.abs(goal.x-p.x)>=p.w/2+12||Math.abs(goal.y-p.y)>=p.h/2+12)
      assert.equal(coverAt(b.covers,goal.x,goal.y),p)
      assert.equal(b.targetFactor({},goal,{id:'rifle'}),1-p.reduction)
      assert.equal(coverAt([p],p.x+p.w/2+p.pad+1,p.y),null)
      assert.equal(b.targetFactor({},{...goal,flanked:true},{id:'rifle'}),1.4)
    }
  }
})

test('选中部队前往村庄地标时预告掩体，抵达后显示实际保护状态',()=>{
  const b=new CampaignBattle(1,[roster()],[],null,'field:2','village')
  const g=Object.create(Game.prototype),labels=[]
  Object.assign(g,{save:freshSave(),scene:'battle',modal:null,buttons:[],battleRosterPage:0,battle:b})
  g.ctx=new Proxy({fillText:v=>labels.push(String(v))},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
  const p=b.covers.find(p=>p.label==='祠堂')
  b.command(p.x,p.y);g.drawBattle()
  assert(labels.some(s=>s.includes('前往祠堂 · 基础减伤 40%')))
  labels.length=0
  Object.assign(b.selectedUnit,b.selectedUnit.target);g.drawBattle()
  assert(labels.includes('掩体中'))
  assert(labels.some(s=>s.includes('祠堂 · 基础减伤 40%')&&!s.includes('前往')))
})

test('村庄、山地、树林、河流的硬掩体会让部队绕行，双方直射均被阻挡，曲射可越过',()=>{
  for(const [terrain,type] of [['village','house'],['mountain','boulder'],['forest','log'],['river','sandbag']]){
    const b=new CampaignBattle(1,[roster()],[],null,'collision',terrain)
    const p=b.covers.find(c=>c.type===type),u=b.selectedUnit
    const start={x:p.x-p.w/2-36,y:p.y},goal={x:p.x+p.w/2+36,y:p.y}
    Object.assign(u,start,{target:start})
    for(const weapon of ['rifle','pistol','machinegun','sniper']){
      assert(b.shotBlocked(u,goal,weaponById(weapon)))
      assert(b.shotBlocked(goal,u,weaponById(weapon)))
    }
    assert(!b.shotBlocked(u,goal,weaponById('mortar')))
    assert(!b.shotBlocked(u,goal,GRENADE))
    b.breather=-100
    b.moveSelected(goal.x,goal.y);assert(u.path.length>1)
    for(let i=0;i<200;i++){
      b.update(.05)
      for(const r of b.getNav().obstacles)assert(Math.abs(u.x-r.x)>=r.w/2+r.pad-.001||Math.abs(u.y-r.y)>=r.h/2+r.pad-.001)
    }
    assert(Math.hypot(u.x-goal.x,u.y-goal.y)<1,terrain+' 绕行后应当到达另一侧')
  }
})

test('隔墙步枪不扣弹、不穿透，换靶仍检查遮挡，手榴弹和迫击炮可以越墙命中',()=>{
  const stock={bullets:100,mortarAmmo:4,grenades:2}
  const b=new CampaignBattle(1,[roster()],[],stock,'wall','village'),u=b.selectedUnit
  const wall=b.covers.find(p=>p.type==='wall')
  Object.assign(u,{x:wall.x,y:wall.y-48})
  const e={x:wall.x,y:wall.y+48,hp:100,maxHp:100,troops:100,weapon:'rifle'}
  b.enemies=[e]
  const shoot=()=>b.fireGroup(u,u.groups[0],weaponById('rifle'),b.enemies)
  assert(!shoot());assert.equal(stock.bullets,100);assert.equal(e.hp,100)
  assert(!b.fireGroup(e,{troops:100},weaponById('rifle'),[u],true));assert.equal(u.hp,100)
  assert.equal(b.shots.length,0)
  const clear={...e,x:u.x+160,y:u.y,hp:.01}
  b.enemies.push(clear)
  assert(shoot());assert.equal(clear.hp,0);assert.equal(e.hp,100)
  u.fire.grenades=true;b.throwGrenades(u)
  assert(stock.grenades<2&&e.hp<100)
  const afterGrenade=e.hp
  assert(b.fireGroup(u,u.groups[0],weaponById('mortar'),[e]))
  assert(stock.mortarAmmo<4&&e.hp<afterGrenade)
})

test('敌人会绕到墙侧找射界，贴墙分兵不会跨墙生成',()=>{
  const b=new CampaignBattle(1,[{...roster(),type:'company'}],[],null,'wall','village'),u=b.selectedUnit
  const p=b.covers.find(r=>r.type==='wall')
  Object.assign(u,{x:p.x,y:p.y-42});u.target={x:u.x,y:u.y}
  const det=b.splitSelected('squad',10).unit
  assert(det&&!b.shotBlocked(u,det,'rifle'))
  det.hp=0
  const enemy={x:p.x,y:p.y+50,hp:100,maxHp:100,troops:100,cool:0,splitCool:999,weapon:'rifle'}
  b.enemies=[enemy];b.pending=0
  assert(b.shotBlocked(u,enemy,'rifle'))
  for(let i=0;i<200&&!enemy.hasFired;i++){
    b.update(.05)
    assert(Math.abs(enemy.x-p.x)>=p.w/2+12||Math.abs(enemy.y-p.y)>=p.h/2+12)
    if(b.shotBlocked(enemy,u,'rifle'))assert.equal(u.hp,90)
  }
  assert(enemy.hasFired&&u.hp<90)
})

const guards=()=>Array.from({length:4},(_,i)=>({name:'守军'+i,type:'company',weapon:'rifle',troops:120}))
test('进攻五类据点时守军沿路线巡逻，不主动冲向出生区或提前分兵',()=>{
  for(const terrain of ['village','mountain','river','forest','city']){
    const troops=Array.from({length:8},(_,i)=>({...roster(),id:i+1}))
    const b=new CampaignBattle(1,troops,guards(),{bullets:0},'region:patrol',terrain)
    const deployment=b.units.map(u=>[u.x,u.y])
    const seen=new Map()
    for(let i=0;i<450;i++){
      b.update(.1)
      for(const enemy of b.enemies){
        assert.equal(enemy.patrol.mode,'patrol',terrain)
        if(!seen.has(enemy))seen.set(enemy,new Set())
        seen.get(enemy).add(enemy.patrol.next)
      }
    }
    assert.equal(b.enemies.reduce((sum,e)=>sum+e.hp,0),480)
    assert.equal(b.hp,b.maxHp);assert(!b.enemies.some(e=>e.isDetachment))
    assert.deepEqual(b.units.map(u=>[u.x,u.y]),deployment)
    for(const steps of seen.values())assert(steps.size>=2,terrain+' 守军应在巡逻点之间移动')
  }
})

test('房屋遮挡视线，守军看见目标才交战，失联后只搜索最后位置，随后恢复巡逻',()=>{
  const b=new CampaignBattle(1,[roster()],guards().slice(0,1),null,'region:patrol','village')
  b.update(1.1)
  const guard=b.enemies[0],u=b.selectedUnit
  const place=(x,y)=>Object.assign(u,{x,y,target:{x,y}})
  u.groups[0].cool=999
  Object.assign(guard,{x:1250,y:475,cool:0,path:null})
  place(810,475);b.update(.01)
  assert.equal(guard.patrol.mode,'patrol');assert.equal(u.hp,u.maxHp)
  place(1270,700);b.update(.01)
  assert.equal(guard.patrol.mode,'engaged');assert(u.hp<u.maxHp)
  place(810,475);b.update(.01)
  assert.equal(guard.patrol.mode,'search')
  const {x,y}=guard.patrol.lastSeen
  assert.deepEqual([x,y],[1270,700])
  place(140,1100);b.update(.1)
  assert.deepEqual([guard.patrol.lastSeen.x,guard.patrol.lastSeen.y],[x,y])
  for(let i=0;i<90;i++)b.update(.1)
  assert.equal(guard.patrol.mode,'patrol');assert.equal(guard.patrol.lastSeen,null)
})

test('任一巡逻队目击我军，全体当帧应援并实际靠近；丢失视野后停止追踪',()=>{
  for(const terrain of ['village','mountain','forest','river']){
    const b=new CampaignBattle(1,[roster(500)],guards(),null,'region:patrol',terrain)
    for(let i=0;i<55;i++)b.update(.1)
    const u=b.units[0],scout=b.enemies.at(-1),others=b.enemies.slice(0,-1)
    u.groups[0].cool=999
    u.x=scout.x+25;u.y=scout.y;u.target={x:u.x,y:u.y}
    const distance=g=>Math.hypot(g.x-u.x,g.y-u.y)
    const before=others.map(distance)
    b.update(.1)
    assert.equal(scout.patrol.mode,'engaged',terrain)
    assert.equal(others.length,3)
    assert.ok(others.every(g=>g.patrol.mode==='support'&&!g.hasFired),terrain)
    for(let i=0;i<20;i++)b.update(.1)
    others.forEach((g,i)=>assert.ok(distance(g)<before[i]-40,terrain+' '+g.name))
    const last={...b.alarm}
    u.x=120;u.y=400;u.target={x:u.x,y:u.y}
    b.update(.1)
    assert.deepEqual(b.alarm,last)
    for(let i=0;i<85;i++)b.update(.1)
    assert.ok(b.enemies.every(g=>g.patrol.mode==='patrol'),terrain)
    assert.equal(b.alarm,null)
  }
})

test('西门未破且西墙守军存活时，城内巡逻部队赶赴西门并登上西墙增援，他门城墙守军原地坚守；西墙守军全灭后无战事的他墙沿马道驰援，自身遇袭城墙不驰援',()=>{
  const b=new CampaignBattle(1,[roster(500),{...roster(500),id:2,name:'2班'}],guards(),null,'region:region-city-se','city')
  const [uWest,uSouth]=b.units
  const westWall=b.enemies.find(e=>e.wallSide==='west')
  const southWall=b.enemies.find(e=>e.wallSide==='south')
  const northWall=b.enemies.find(e=>e.wallSide==='north')
  const eastWall=b.enemies.find(e=>e.wallSide==='east')
  const streets=b.enemies.filter(e=>!e.onWall)
  uWest.x=900;uWest.y=850;uWest.target={x:uWest.x,y:uWest.y};uWest.groups[0].cool=999
  uSouth.x=180;uSouth.y=1550;uSouth.target={x:uSouth.x,y:uSouth.y};uSouth.groups[0].cool=999
  for(const e of b.enemies){e.cool=999;e.splitCool=999}
  // 阶段1：西门未破且西墙守军仍存活 -> 城内巡逻部队赶到西门并登上西门城墙参战，其余三门城墙守军不离岗。
  b.update(.1)
  assert.equal(westWall.patrol.mode,'engaged')
  assert.ok(streets.every(e=>e.patrol.mode==='support'||e.onWall),'城内全部巡逻部队应向西门集结登墙')
  assert.equal(northWall.patrol.mode,'patrol')
  assert.equal(southWall.patrol.mode,'patrol')
  assert.equal(eastWall.patrol.mode,'patrol')
  for(let i=0;i<180;i++)b.update(.1)
  assert.ok(streets.every(e=>e.onWall&&e.wallSide==='west'),'西门未破时城内所有巡逻部队应全部登上西门城墙增援')
  assert.equal(eastWall.wallSide,'east')
  assert.equal(northWall.wallSide,'north')
  assert.equal(southWall.wallSide,'south')
  // 阶段2：同时攻打南门，并令西墙全部守军（含登墙增援）阵亡 -> 东墙/北墙沿马道驰援西门，南墙因本门也在被攻打绝不驰援西门。
  uSouth.x=1840;uSouth.y=1420;uSouth.target={x:uSouth.x,y:uSouth.y}
  for(const e of b.enemies)if(e.onWall&&e.wallSide==='west')e.hp=0
  b.update(.1)
  assert.equal(eastWall.patrol.mode,'support')
  assert.equal(northWall.patrol.mode,'support')
  assert.equal(southWall.patrol.mode,'engaged')
  for(let i=0;i<105;i++){
    b.update(.1)
    assert.ok(Math.abs(eastWall.y-850)===400||Math.abs(eastWall.x-1840)===670)
    assert.equal(southWall.wallSide,'south','南门也在被攻打时南墙守军不能离开去支援西门')
  }
  assert.ok(eastWall.x<2150,'无战事的东墙守军应沿马道绕过角楼驰援西门')
})

test('城门破后城内巡逻队不再登墙，我方攻入城内后当前城门城墙上的全部守军（含已登墙增援）全部撤入城内',()=>{
  const b=new CampaignBattle(1,[roster(500)],guards(),null,'region:region-city-se','city')
  const u=b.units[0],westGate=b.siege.gates.find(g=>g.side==='west')
  const westWall=b.enemies.find(e=>e.wallSide==='west')
  const westStreet=b.enemies.find(e=>!e.onWall&&Math.hypot(e.x-westGate.innerX,e.y-westGate.innerY)<120)
  const eastStreet=b.enemies.find(e=>!e.onWall&&e.x>2200)
  for(const e of b.enemies){e.cool=999;e.splitCool=999}
  u.groups[0].cool=999
  // 先在西门未破时接敌，让靠近西门的西门巡逻队登上西墙，远处的东门巡逻队仍在赶路。
  u.x=950;u.y=850;u.target={x:u.x,y:u.y}
  for(let i=0;i<10;i++)b.update(.1)
  assert.equal(westStreet.onWall,true,'城门未破时赶到的城内巡逻队应登上西墙')
  assert.equal(eastStreet.onWall,false)
  // 西门攻破但部队仍在城外：尚未登墙的城内巡逻队（如东门巡逻队）到达西门后不再登墙。
  westGate.hp=0;b.checkSiegeBreach(westGate)
  for(let i=0;i<180;i++)b.update(.1)
  assert.equal(eastStreet.onWall,false,'城门破后城内巡逻队不应再登上已破城门的城墙')
  assert.equal(westWall.onWall,true)
  assert.equal(westStreet.onWall,true)
  // 我方部队进入城内：西墙上的全部守军（原西墙守军+已登墙的西门巡逻队）全部撤下城墙进入城内。
  u.x=westGate.innerX+40;u.y=westGate.innerY;u.target={x:u.x,y:u.y}
  b.update(.1)
  assert.equal(westWall.onWall,false,'我方进城后原西墙守军应撤入城内')
  assert.equal(westStreet.onWall,false,'我方进城后此前登墙增援的部队也应撤入城内')
  for(const g of [westWall,westStreet]){
    assert.ok(g.x>=b.siege.innerLeft&&g.x<=b.siege.innerRight)
    assert.ok(g.y>=b.siege.innerTop&&g.y<=b.siege.innerBottom)
  }
})

test('西门已破后，城外北门处的我方部队仍可正常攻打完好的北门',()=>{
  const b=new CampaignBattle(1,[roster(2000)],guards(),{bullets:50000,mortarAmmo:0,grenades:0},'region:region-city-se','city')
  const u=b.units[0],westGate=b.siege.gates.find(g=>g.side==='west'),northGate=b.siege.gates.find(g=>g.side==='north')
  westGate.hp=0;b.checkSiegeBreach(westGate)
  assert.equal(b.siege.breached,true)
  // 把敌军留在西门内街，确保西门附近仍有可达敌军（复现旧bug：reachable非空导致漏掉完好城门）。
  const northBefore=northGate.hp
  u.x=northGate.outerX;u.y=northGate.outerY;u.target={x:u.x,y:u.y}
  u.groups[0].cool=0
  for(const e of b.enemies){e.cool=999;e.splitCool=999}
  b.update(.1)
  assert.ok(northGate.hp<northBefore,`西门已破时北门外我军应攻击北门：${northGate.hp}/${northBefore}`)
})

test('攻城战的城门状态与建筑地名文字 UI 绘制在城池建筑与掩体房屋的最顶层',()=>{
  const b=new CampaignBattle(1,[roster(500)],guards(),null,'region:region-city-se','city')
  b.siege.gate.hp=0;b.checkSiegeBreach(b.siege.gate)
  const g=Object.create(Game.prototype),events=[]
  Object.assign(g,{save:freshSave(),scene:'battle',modal:null,buttons:[],battleRosterPage:0,battle:b})
  g.ctx=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),
    fillText:value=>events.push({kind:'text',value:String(value)}),
    strokeRect:()=>events.push({kind:'border'})
  },{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
  g.drawBattle()
  const idxBroken=events.findIndex(e=>e.kind==='text'&&e.value==='西门已破')
  const idxBuilding=events.findIndex(e=>e.kind==='text'&&e.value==='西关四合院')
  const idxUnit=events.findIndex(e=>e.kind==='text'&&e.value==='1班')
  assert.ok(idxBroken>0&&idxBuilding>0&&idxUnit>0)
  assert.ok(idxBroken>idxUnit,'西门已破等城门文字UI应在建筑、掩体与战场单位之后绘制（最顶层）')
  assert.ok(idxBuilding>idxUnit,'城内建筑地名文字UI应在城池建筑与掩体之后绘制')
})

test('我方部队在城内靠近未攻破的城门时，会直接从城内打开该城门并放行城外友军',()=>{
  const b=new CampaignBattle(1,[roster(500),{...roster(500),id:2,name:'2班'}],guards(),null,'region:region-city-se','city')
  const [insideUnit,outsideUnit]=b.units
  const northGate=b.siege.gates.find(g=>g.side==='north')
  const northWall=b.enemies.find(e=>e.wallSide==='north')
  for(const e of b.enemies){e.cool=999;e.splitCool=999}
  insideUnit.groups[0].cool=999;outsideUnit.groups[0].cool=999
  // 城外部队靠近完好北门外侧不会直接开门
  outsideUnit.x=northGate.outerX;outsideUnit.y=northGate.outerY;outsideUnit.target={x:outsideUnit.x,y:outsideUnit.y}
  b.update(.1)
  assert.equal(northGate.breached,false)
  // 城内我方部队靠近北门内侧 -> 直接从城内打开北门，刷新寻路，北墙守军同时撤入城内
  insideUnit.x=northGate.innerX;insideUnit.y=northGate.innerY+30;insideUnit.target={x:insideUnit.x,y:insideUnit.y}
  const navBefore=b.navVersion
  b.update(.1)
  assert.equal(northGate.breached,true)
  assert.equal(northGate.openedInside,true)
  assert.equal(northGate.hp,0)
  assert.equal(b.siege.breachReason,'opened')
  assert.ok(b.navVersion>navBefore,'开门后应刷新寻路网格放行城外友军')
  assert.equal(northWall.onWall,false,'城门从城内打开后该门城墙上的守军也应撤入城内')
  // 城外友军可直接穿过刚打开的北门进城
  outsideUnit.target={x:northGate.innerX,y:northGate.innerY+60}
  for(let i=0;i<30;i++)b.update(.1)
  assert.ok(outsideUnit.y>b.siege.innerTop,'城外友军应能直接从城内打开的北门进城')
})

test('城池战场移除农田与零散民居，按城池种子随机排布外围城防工事、城内街垒与建筑功能',()=>{
  const b=new CampaignBattle(1,[roster(500)],guards(),null,'region:region-city-se','city')
  const bOther=new CampaignBattle(1,[roster(500)],guards(),null,'region:region-city-nw','city')
  const s=b.siege,u=b.selectedUnit
  assert.ok(!b.covers.some(c=>['haystack','fence','house'].includes(c.type)),'城池外围不应保留村庄草垛、篱笆或零散小屋')
  assert.notDeepEqual(b.covers.map(c=>[c.type,c.x,c.y]),bOther.covers.map(c=>[c.type,c.x,c.y]),'不同城池的外围工事与街垒排布应随种子随机变化')
  assert.notDeepEqual(b.siege.buildings.map(x=>x.name),bOther.siege.buildings.map(x=>x.name),'不同城池的城内八大建筑排布应随种子变化')
  assert.ok(b.covers.some(c=>['bunker','trench','barricade','brickwall','camp'].includes(c.type)&&c.x<s.left),'城西外围应有城防掩体')
  assert.ok(b.covers.some(c=>!c.existingArt&&c.x>s.innerLeft&&c.x<s.innerRight&&c.y>s.innerTop&&c.y<s.innerBottom),'城内主街应随机布置巷战工事')
  assert.ok(b.covers.some(c=>c.name==='西关北林'&&c.x<s.left),'城外四关护城树林保持为掩体')
  assert.ok(b.covers.some(c=>c.name==='鼓楼广场'&&c.x===s.cx&&c.y===s.cy),'城内鼓楼广场保持为掩体')
  // 所有城池掩体彼此互不重叠，城外掩体不压在官道上
  for(let i=0;i<b.covers.length;i++)for(let j=i+1;j<b.covers.length;j++){
    const a=b.covers[i],c2=b.covers[j]
    assert.ok(Math.abs(a.x-c2.x)>=(a.w+c2.w)/2||Math.abs(a.y-c2.y)>=(a.h+c2.h)/2,`掩体 ${a.name} 与 ${c2.name} 不应重叠`)
  }
  const outerForts=b.covers.filter(c=>!c.existingArt&&(c.x<s.left||c.x>s.right||c.y<s.top||c.y>s.bottom))
  assert.ok(outerForts.length>=14,'城外四关应随机生成充足的城防工事')
  for(const cv of outerForts){
    assert.ok(Math.abs(cv.y-s.cy)>=cv.h/2+40,`城外掩体 ${cv.name} 不应压在东西官道上`)
    assert.ok(Math.abs(cv.x-s.cx)>=cv.w/2+36,`城外掩体 ${cv.name} 不应压在南北官道上`)
  }
  const g=Object.create(Game.prototype),labels=[]
  Object.assign(g,{save:freshSave(),scene:'battle',modal:null,buttons:[],battleRosterPage:0,battle:b})
  g.ctx=new Proxy({fillText:v=>labels.push(String(v)),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
  const outerFort=outerForts.find(c=>c.x<s.left)
  const pct=Math.round(outerFort.reduction*100)
  b.command(outerFort.x,outerFort.y);g.drawBattle()
  assert.ok(labels.some(t=>t.includes(`前往${outerFort.name} · 基础减伤 ${pct}%`)))
  labels.length=0
  Object.assign(u,{x:outerFort.x,y:outerFort.y,target:{x:outerFort.x,y:outerFort.y}})
  g.drawBattle()
  assert.ok(labels.includes('掩体中'))
  assert.ok(labels.some(t=>t.includes(`${outerFort.name} · 基础减伤 ${pct}%`)&&!t.includes('前往')))
  // 点击城内八大建筑（如西关四合院）自动停在建筑掩体保护区内并触发减伤预告
  s.gate.hp=0;b.checkSiegeBreach(s.gate)
  const yard=s.buildings[0]
  Object.assign(u,{x:s.innerLeft+40,y:s.cy,target:{x:s.innerLeft+40,y:s.cy}})
  b.command(yard.x,yard.y)
  assert.equal(coverAt(s.buildings,u.target.x,u.target.y),yard,'点击城内建筑应自动落位到该建筑外沿掩体区')
})

test('被越墙炮击的守军搜索开火位置，其他巡逻队不会凭空获得目标',()=>{
  const b=new CampaignBattle(1,[roster()],guards().slice(0,2),null,'region:patrol','village')
  b.update(1.1);b.update(1.5)
  const [a,other]=b.enemies,u=b.selectedUnit
  Object.assign(a,{x:1250,y:475,path:null})
  Object.assign(u,{x:810,y:475,target:{x:810,y:475}})
  assert(b.fireGroup(u,u.groups[0],weaponById('mortar'),[a]))
  b.update(.05)
  assert.equal(a.patrol.mode,'search');assert.equal(a.patrol.lastSeen.x,810)
  assert.equal(other.patrol.mode,'patrol')
})

test('我方被袭时来袭部队保持进攻，无需先发现目标',()=>{
  const b=new CampaignBattle(1,[roster()],guards().slice(0,1),null,'raid:patrol','forest')
  b.update(1.1)
  const e=b.enemies[0],x=e.x
  for(let i=0;i<90;i++)b.update(.1)
  assert(!e.patrol);assert(e.x<x-200)
})

test('近代中国四面城池攻城战：敌军登城墙居高打击来犯者，破门后杀入城内八大建筑街区巷战',()=>{
  const s=freshSave();s.troops=2000;s.weaponCounts.rifle=2000;s.bullets=20000;setFormation(s,'regiment',2000)
  const city=MAP_CITIES[0]
  const g=Object.create(Game.prototype)
  Object.assign(g,{save:s,scene:'world-map',modal:null,buttons:[],battleRosterPage:0,persist(){},notify(){}})
  const labels=[]
  g.ctx=new Proxy({fillText:value=>labels.push(String(value)),createLinearGradient:()=>({addColorStop(){}})},{get:(object,key)=>object[key]??(()=>{}),set:(object,key,value)=>(object[key]=value,true)})
  assert(g.beginRegionBattle(city.id,[1]))
  const b=g.battle,siege=b.siege,unit=b.units[0]
  assert.equal(b.arena.expanded,true);assert.equal(b.arena.w,3400);assert.equal(b.arena.h,1700)
  assert(siege&&!siege.breached&&siege.gates.length===4&&siege.buildings.length>=12)
  assert(siege.top>=400&&b.arena.h-siege.bottom>=400,'城池上下城外阵地应足够宽阔')
  // 不同城池按地理特征区分护城河：北关城等山关/内陆城无护城河，锦河城/南川城等临水城有护城河
  assert.equal(siege.hasMoat,false)
  const riverCity=MAP_CITIES.find(c=>c.name==='锦河城')
  const moatBattle=new CampaignBattle(1,[roster(1000)],[{name:'敌1营',troops:400,weapon:'rifle'}],null,'region:'+riverCity.id,'city')
  assert.equal(moatBattle.siege.hasMoat,true)
  // 敌军在西、北、南、东四面城墙与四座城门内街均有布防，总兵力严格守恒
  const wallSides=new Set(b.enemies.filter(e=>e.onWall).map(e=>e.wallSide))
  for(const side of ['west','north','south','east'])assert(wallSides.has(side),`城池${side}面城墙应有守军布防`)
  for(const gate of siege.gates){
    assert(b.enemies.some(e=>!e.onWall&&Math.hypot(e.x-gate.innerX,e.y-gate.innerY)<150),`${gate.name}内街应有守军布防`)
  }
  assert.equal(b.enemies.reduce((sum,e)=>sum+e.troops,0),b.enemyTroops,'四门布防后守军总兵力必须守恒')
  const wallEnemy=b.enemies.find(e=>e.onWall&&e.wallSide==='west')
  assert(wallEnemy,'攻城战必须有敌军守在西城墙上')
  assert(b.covers.some(c=>c.x<siege.left)&&b.covers.some(c=>c.x>siege.innerLeft&&c.x<siege.innerRight))
  for(const building of siege.buildings){
    for(const cover of b.covers){
      assert(Math.abs(cover.x-building.x)>=building.w/2+12||Math.abs(cover.y-building.y)>=building.h/2+12)
    }
  }
  g.drawBattle()
  assert(labels.includes('城墙上'))
  // 城墙上守军可居高打击城外来犯者（比平地步枪多出高地射程），且享有垛口 50% 减伤
  assert.equal(b.targetFactor(unit,wallEnemy,{id:'rifle',damagePerRound:1}),.5)
  const hpBeforeWallFire=unit.hp
  unit.x=siege.left-460;unit.y=wallEnemy.y;unit.target={x:unit.x,y:unit.y}
  b.toggleFire('bullets')
  wallEnemy.cool=0
  b.update(.05)
  assert(unit.hp<hpBeforeWallFire,'城墙上的敌军应能在高地射程内打击城外来犯者')
  // 暂缓敌军反击，验证：城门未破前指令进城被完整城墙阻挡在城外
  for(const e of b.enemies)e.cool=999
  b.moveSelected(1840,850)
  for(let i=0;i<50;i++)b.update(.1)
  assert.equal(siege.breached,false)
  assert(unit.x<=siege.left)
  // 恢复开火压制并攻破西门
  unit.x=siege.gate.outerX;unit.y=siege.gate.outerY;unit.target={x:unit.x,y:unit.y}
  b.toggleFire('bullets')
  for(let i=0;i<160&&!siege.breached;i++)b.update(.1)
  assert.equal(siege.breached,true);assert.equal(siege.gate.hp,0);assert.equal(siege.gate.breached,true)
  g.drawBattle()
  // 多支守军部署时，同时包含城墙垛口守军与城内街道守军
  const multi=new CampaignBattle(1,[roster(1000)],[{name:'敌1营',troops:400,weapon:'rifle'},{name:'敌2营',troops:400,weapon:'rifle'},{name:'敌3营',troops:400,weapon:'machinegun'},{name:'敌4营',troops:400,weapon:'rifle'}],null,'city:multi','city')
  assert(multi.enemies.some(e=>e.onWall)&&multi.enemies.some(e=>!e.onWall))
  // 破门后停火并点击城内中心广场，部队经破口杀入城内
  b.toggleFire('bullets')
  b.moveSelected(1840,850)
  for(let i=0;i<60;i++)b.update(.1)
  assert(unit.x>siege.innerLeft)
  // 强行向建筑中心移动会被建筑外墙挡住，且贴近建筑可获得减伤掩护与“掩体中”标注
  const hall=siege.buildings[0]
  unit.x=hall.x;unit.y=hall.y;unit.target={x:hall.x,y:hall.y}
  b.update(.05)
  assert(Math.abs(unit.x-hall.x)>=hall.w/2+14||Math.abs(unit.y-hall.y)>=hall.h/2+14)
  unit.flanked=false
  assert(b.targetFactor(b.enemies[0],unit)<1)
  labels.length=0
  g.drawBattle()
  assert(labels.includes('掩体中'))
})

test('扩大后的据点战场支持全局缩略与局部放大平移，点击指令准确映射到全场坐标',()=>{
  const s=freshSave();s.troops=100;s.weaponCounts.rifle=100;s.bullets=500;setFormation(s,'company',100)
  const g=Object.create(Game.prototype)
  Object.assign(g,{save:s,scene:'battle',modal:null,buttons:[],battleRosterPage:0,ox:0,oy:0,scale:1,paused:false,dirty:false,persist(){},notify(){}})
  g.ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(object,key)=>object[key]??(()=>{}),set:(object,key,value)=>(object[key]=value,true)})
  g.battle=new CampaignBattle(1,[roster(100)],[],null,'zoom:1','city')
  g.battle.pending=0;g.battle.enemies=[]
  const unit=g.battle.units[0]
  const fit=g.battleFitZoom()
  assert(fit<.5,'扩大后的2880×1200据点战场全局缩放应小于50%以容纳整片战场')
  g.drawBattle()
  assert(Math.abs(g.getBattleCamera().zoom-fit)<1e-6)
  // 缩放按钮在合法屏幕范围内，放大/缩小/全局复位均有效
  const zoomIn=g.buttons.find(b=>b.id==='battle-zoom-in')
  const zoomOut=g.buttons.find(b=>b.id==='battle-zoom-out')
  const zoomReset=g.buttons.find(b=>b.id==='battle-zoom-reset')
  assert(zoomIn&&zoomOut&&zoomReset)
  zoomIn.fn();assert(g.getBattleCamera().zoom>fit*1.2)
  zoomReset.fn();assert(Math.abs(g.getBattleCamera().zoom-fit)<1e-6)
  // 全局视角下点击整片战场任意角落，坐标准确映射到 2880×1200 战场
  const fullViewWorld=g.screenToBattle({x:1120,y:240})
  assert(fullViewWorld.x>2000&&fullViewWorld.y<400)
  g.touch({touches:[{clientX:1120,clientY:240}]})
  assert(Math.abs(unit.target.x-fullViewWorld.x)<1&&Math.abs(unit.target.y-fullViewWorld.y)<1)
  // 滚轮放大局部后：单指拖动平移视角，不触发误移动；轻点则按缩放后坐标下达指令
  assert.equal(g.mouseWheel({clientX:720,clientY:391.5,deltaY:-500,deltaMode:0}),true)
  assert(g.battleCanPan())
  const camBeforePan={...g.getBattleCamera()},targetBeforePan={...unit.target}
  g.buttons=[];g.drawBattle()
  g.touch({touches:[{clientX:700,clientY:400}]})
  g.touchMove({touches:[{clientX:560,clientY:340}]})
  g.touchEnd({touches:[],changedTouches:[{clientX:560,clientY:340}]})
  assert(g.getBattleCamera().x>camBeforePan.x)
  assert.deepEqual(unit.target,targetBeforePan)
  const tapScreen={x:820,y:390},expectedWorld=g.screenToBattle(tapScreen)
  g.touch({touches:[{clientX:tapScreen.x,clientY:tapScreen.y}]})
  g.touchEnd({touches:[],changedTouches:[{clientX:tapScreen.x,clientY:tapScreen.y}]})
  assert(Math.abs(unit.target.x-expectedWorld.x)<1&&Math.abs(unit.target.y-expectedWorld.y)<1)
  // 切换到新战斗时视角自动复位为该战场全局视野
  g.battle=new CampaignBattle(1,[roster(100)],[],null,'zoom:2','forest')
  assert(Math.abs(g.getBattleCamera().zoom-g.battleFitZoom())<1e-6)
})

test('智能寻路：部队自动绕开城墙、护城河、城内建筑与河道，拐弯经通路抵达目标',()=>{
  // 1. 攻城战有护城河场景：从城西官道前往城南官道，自动绕过西南角城墙与护城河拐弯抵达
  const riverCity=MAP_CITIES.find(c=>c.name==='锦河城')
  const siegeBattle=new CampaignBattle(1,[roster(500)],[{name:'敌1营',troops:200,weapon:'rifle'}],null,'region:'+riverCity.id,'city')
  siegeBattle.enemies[0].cool=9999
  const unit=siegeBattle.units[0]
  unit.fire.bullets=false
  unit.x=530;unit.y=870;unit.target={x:530,y:870}
  assert(siegeBattle.moveSelected(1700,1460))
  assert(unit.path.length>=2,'直线被城墙与护城河阻挡时应规划出带拐点的绕行路线')
  const s=siegeBattle.siege
  for(let i=0;i<220&&Math.hypot(unit.x-1700,unit.y-1460)>=20;i++){
    siegeBattle.update(.1)
    assert(!(unit.x>s.left-50&&unit.x<s.right+50&&unit.y>s.top-50&&unit.y<s.bottom+50),'绕城行军时不应穿入城墙或护城河水体')
  }
  assert(Math.hypot(unit.x-1700,unit.y-1460)<25,'应顺利绕行抵达城南官道目标点')

  // 2. 城内巷战：从西门内街前往东北建筑后方，自动沿大街与巷道拐弯绕开实体建筑
  s.gate.hp=0;siegeBattle.checkSiegeBreach(s.gate)
  unit.x=1250;unit.y=850;unit.target={x:1250,y:850}
  assert(siegeBattle.moveSelected(2150,530))
  assert(unit.path.length>=2,'城内跨街区移动应沿街道拐弯绕开建筑')
  for(let i=0;i<180&&Math.hypot(unit.x-2150,unit.y-530)>=20;i++){
    siegeBattle.update(.1)
    for(const b of s.buildings){
      assert(Math.abs(unit.x-b.x)>=b.w/2+10||Math.abs(unit.y-b.y)>=b.h/2+10,'行军路径不应穿入城内建筑')
    }
  }
  assert(Math.hypot(unit.x-2150,unit.y-530)<25,'应顺利沿巷道绕过建筑抵达目标')

  // 3. 河流战场：西岸直去东岸自动拐弯经桥梁渡河
  const riverBattle=new CampaignBattle(1,[roster(200)],[{name:'敌1营',troops:200,weapon:'rifle'}],null,'river:path','river')
  riverBattle.pending=0;riverBattle.enemies=[{name:'敌1营',x:3200,y:1500,hp:200,maxHp:200,troops:200,cool:9999,weapon:'rifle'}]
  const ru=riverBattle.units[0];ru.fire.bullets=false
  ru.x=950;ru.y=600;ru.target={x:950,y:600}
  assert(riverBattle.moveSelected(2350,600))
  assert(ru.path.length>=2,'跨河移动应自动拐弯寻找桥梁过河')
  for(let i=0;i<280&&Math.hypot(ru.x-ru.target.x,ru.y-ru.target.y)>=20;i++)riverBattle.update(.1)
  assert(ru.x>1800&&Math.hypot(ru.x-ru.target.x,ru.y-ru.target.y)<25,'应顺利经桥梁过河抵达东岸目标')
})

test('按编制单次伤害持久交战：军对军不会秒杀，分兵侧翼夹击触发“遭夹击”且不显示压制值',()=>{
  const armyA={id:1,type:'army',name:'1军',troops:50000,groups:[{weapon:'rifle',troops:50000}]}
  const enemyArmy={type:'army',name:'敌1军',troops:50000,weapon:'rifle'}
  const b=new CampaignBattle(1,[armyA],[enemyArmy],{bullets:1000000,mortarAmmo:0,grenades:0},'combat:army','village')
  b.pending=0;b.enemies=[{...enemyArmy,x:1000,y:850,hp:50000,maxHp:50000,cool:.2}]
  const u=b.units[0];u.x=700;u.y=850;u.target={x:700,y:850}
  // 激战 2 秒后双方仍有绝大部分兵力，绝不会一见面秒杀，指挥官有充足时间分兵
  for(let i=0;i<20;i++)b.update(.1)
  assert(u.hp>42000&&b.enemies[0].hp>42000,'同级军对打2秒后应处于持久拉锯而非秒杀')
  // 分遣一支师绕到敌军北翼形成多方向夹击：触发 flanked 并无视掩体 +40% 伤害
  const split=b.splitSelected('division',12000)
  assert(split.ok)
  split.unit.x=1000;split.unit.y=600;split.unit.target={x:1000,y:600}
  b.update(.05)
  assert.equal(b.enemies[0].flanked,true)
  assert.equal(b.targetFactor(u,b.enemies[0],{id:'rifle',damagePerRound:1}),1.4)
  // 界面显示“遭夹击”，不显示“压制值”和倍速按钮
  const g=Object.create(Game.prototype),labels=[]
  Object.assign(g,{save:freshSave(),scene:'battle',modal:null,buttons:[],battleRosterPage:0,battle:b,persist(){},notify(){}})
  g.ctx=new Proxy({fillText:v=>labels.push(String(v)),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
  g.drawBattle()
  assert(labels.includes('遭夹击'))
  assert(!labels.some(t=>t.includes('压制')))
  assert(!g.buttons.some(btn=>btn.id.startsWith('battle-speed-')))
})

test('敌军在交战中会主动分遣下级部队包抄或协防，总兵力、歼敌数与缴获武器严格守恒',()=>{
  // 1. 野战中敌军1军分遣下级师级部队拉向侧翼包抄
  const armyA={id:1,type:'army',name:'1军',troops:50000,groups:[{weapon:'rifle',troops:50000}]}
  const enemyArmy={type:'army',name:'敌1军',troops:50000,weapon:'rifle'}
  const b=new CampaignBattle(1,[armyA],[enemyArmy],{bullets:2000000,mortarAmmo:0,grenades:0},'esplit:1','village')
  b.pending=0;b.enemies=[{...enemyArmy,x:1100,y:850,hp:50000,maxHp:50000,cool:.5}]
  const u=b.units[0];u.x=650;u.y=850;u.target={x:650,y:850};u.fire.bullets=false
  for(let i=0;i<50;i++)b.update(.1)
  const det=b.enemies.find(e=>e.isDetachment)
  assert(det,'敌军1军交战中应分遣下级部队协同作战')
  assert.equal(det.type,'division')
  assert(Math.abs(det.y-u.y)>90,'敌军分遣部队应主动拉向侧翼包抄')
  const aliveSum=b.enemies.reduce((s,e)=>s+Math.ceil(e.hp),0)
  assert.equal(aliveSum+b.kills,50000,'分遣前后敌军总兵力+歼敌数必须守恒')
  // 全歼母队与分遣后，累计歼敌数与缴获步枪数严格等于原 50000 人
  for(const e of b.enemies)e.hp=0
  b.update(.01)
  assert.equal(b.kills,50000)
  assert.equal(b.defeatedWeapons.rifle,50000)

  // 2. 攻城战中守军默认覆盖四面城墙与四门内街，交战中也能继续分遣下级协防
  const cityBattle=new CampaignBattle(1,[{id:1,type:'regiment',name:'1团',troops:2000,groups:[{weapon:'rifle',troops:2000}]}],[{type:'regiment',name:'敌1团',troops:2000,weapon:'rifle'}],null,'esplit:city','city')
  const initialCount=cityBattle.enemies.length
  assert.equal(initialCount,8)
  cityBattle.units[0].fire.bullets=false
  for(let i=0;i<50;i++)cityBattle.update(.1)
  assert.equal(cityBattle.enemies.length,initialCount,'尚未接敌时不应提前分兵')
  assert(cityBattle.enemies.every(e=>e.patrol.mode==='patrol'))
  cityBattle.moveSelected(cityBattle.siege.gate.outerX,cityBattle.siege.gate.outerY)
  for(let i=0;i<50;i++)cityBattle.update(.1)
  assert(cityBattle.enemies.length>initialCount,'攻城守军交战中应能分遣下级部队协防')
  assert(cityBattle.enemies.some(e=>e.isDetachment))
})

test('攻城战严格射界遮挡：城门打开后，城内外地面部队仍不能穿墙或穿建筑互相射击，只有经破口直线通视才能开火',()=>{
  const b=new CampaignBattle(
    1,
    [{id:1,type:'battalion',name:'1营',troops:500,groups:[{weapon:'rifle',troops:500}]}],
    [{type:'battalion',name:'敌1营',troops:500,weapon:'rifle'},{type:'battalion',name:'敌2营',troops:500,weapon:'rifle'}],
    {bullets:50000,mortarAmmo:0,grenades:0},'los:city','city'
  )
  // 攻破西门（y=850 ± 62），但南北两段实体城墙与城内建筑依然存在
  const s=b.siege
  s.gate.hp=0;b.checkSiegeBreach(s.gate)
  assert.equal(s.breached,true)
  const u=b.units[0],streetEnemy=b.enemies.find(e=>!e.onWall),wallEnemy=b.enemies.find(e=>e.onWall)
  assert(streetEnemy&&wallEnemy)
  b.enemies=[streetEnemy,wallEnemy]
  // 场景 A：我军在西墙北侧城外 (980, 620)，敌地面部队在西墙内侧 (1260, 620) —— 中间隔着实心西墙，双方都不能穿墙射击
  u.x=980;u.y=620;u.target={x:980,y:620};u.groups[0].cool=0
  streetEnemy.x=1260;streetEnemy.y=620;streetEnemy.cool=0
  wallEnemy.x=2300;wallEnemy.y=450;wallEnemy.cool=999
  const uHp0=u.hp,eHp0=streetEnemy.hp
  b.update(.02)
  assert.equal(u.hp,uHp0,'城门打开后，城内地面敌军也不能穿过实心城墙射击城外我军')
  assert.equal(streetEnemy.hp,eHp0,'城外地面我军也不能穿过实心城墙射击城内地面敌军')
  // 场景 B：双方移到西门破口正对面（y=850），经破口直线通视，立即可以互相射击
  u.x=1040;u.y=850;u.target={x:1040,y:850};u.groups[0].cool=0
  streetEnemy.x=1260;streetEnemy.y=850;streetEnemy.cool=0
  b.update(.02)
  assert(u.hp<uHp0&&streetEnemy.hp<eHp0,'经城门破口无遮挡通视时双方应正常交火')
  // 场景 C：城内两支部队隔着实体建筑，不能穿建筑直射
  const uHp1=u.hp,eHp1=streetEnemy.hp
  const bld=s.buildings[0]
  u.x=bld.x-bld.w/2-26;u.y=bld.y;u.target={x:u.x,y:u.y};u.groups[0].cool=0
  streetEnemy.x=bld.x+bld.w/2+26;streetEnemy.y=bld.y;streetEnemy.cool=0
  b.update(.02)
  assert.equal(u.hp,uHp1,'城内地面敌军不能穿过实体建筑射击我军')
  assert.equal(streetEnemy.hp,eHp1,'城内我军不能穿过实体建筑射击敌军')
  // 场景 D：城墙守军可经城门顶部通道从西门北侧直接走到西门南侧迎敌
  const westWall=new CampaignBattle(
    1,[{id:1,type:'battalion',name:'1营',troops:500,groups:[{weapon:'rifle',troops:500}]}],
    [{type:'battalion',name:'敌1营',troops:500,weapon:'rifle'}],null,'wallpass:city','city'
  )
  const wDef=westWall.enemies.find(e=>e.onWall&&e.wallSide==='west')
  westWall.enemies=[wDef];wDef.y=690;wDef.cool=999
  const wu=westWall.units[0];wu.x=900;wu.y=1060;wu.target={x:900,y:1060};wu.groups[0].cool=999
  for(let i=0;i<80;i++)westWall.update(.1)
  assert(wDef.y>westWall.siege.gate.y+westWall.siege.gate.half,'城墙守军应能经西门顶部通道从北侧走到南侧')
})
