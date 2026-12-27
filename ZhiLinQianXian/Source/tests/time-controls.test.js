import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../js/game.js'
import {freshSave,setFormation,normalizeSave} from '../js/state.js'
import {startMarch,routeLength,playerTravel} from '../js/marching.js'
import {stationTroops,villageUnits,placeVillageFacility} from '../js/villages.js'
import {MINUTES_PER_SECOND} from '../js/world-time.js'
import {MAP_REGIONS} from '../js/world-map.js'
import {RAID_INTERVAL} from '../js/raids.js'
import {syncShop,shopNow,SHOP_INTERVAL,SHOP_LIMITS} from '../js/shop.js'
import {nextMeal} from '../js/logistics.js'

const game=()=>{
  const save=freshSave()
  assert(setFormation(save,'squad',10).ok)
  const g=Object.assign(Object.create(Game.prototype),{save,scene:'world-map',modal:null,persist(){}})
  g.openWorldMap()
  return g
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' / '+b)

test('正常（1倍）和快速（30倍）同时推进地图、行军和开饭，战术暂停时下令不会提前移动',()=>{
  for(const rate of [1,30]){
    const g=game(),s=g.save
    g.setTimeRate(0)
    assert(startMarch(s,'village',1,[1]).ok)
    const o=s.marchingOrders[0],expected=playerTravel(s,o,rate*.2)
    const before=structuredClone(s)
    g.advanceStrategy(1)
    assert.deepEqual(s,before)
    g.setTimeRate(rate)
    g.advanceStrategy(.2)
    near(s.worldSeconds,rate*.2*MINUTES_PER_SECOND)
    near(o.travelled,expected.distance)
    near(nextMeal(s).seconds,60/MINUTES_PER_SECOND-rate*.2)
  }
})

test('暂停和读档保留地图倍速，只有手动选正常才取消快速',()=>{
  const g=game()
  g.setTimeRate(30)
  g.togglePause()
  assert.equal(g.timeLabel(),'暂停')
  g.togglePause()
  g.save=normalizeSave(structuredClone(g.save))
  assert.equal(g.timeLabel(),'快速')
  g.setTimeRate(1)
  g.save=normalizeSave(structuredClone(g.save))
  assert.equal(g.timeLabel(),'正常')
})

test('加速进攻抵达后先确认并保留地图倍速，不自动暂停，进入手动战斗保持正常时间',()=>{
  const g=game(),s=g.save,target=MAP_REGIONS.find(site=>site.enemyTroops)
  g.dispatchRegion(target.id,[1])
  const o=s.marchingOrders[0]
  o.travelled=routeLength(o.route)-1
  g.setTimeRate(30)
  g.advanceStrategy(.1)
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30)
  assert.equal(g.modal,'march-attack')
  assert.equal(g.battle,undefined)
  g.chooseMarchAttack(false)
  assert.equal(g.scene,'battle')
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30)
  const before=s.worldSeconds
  g.advanceStrategy(.1)
  near(s.worldSeconds-before,.1*MINUTES_PER_SECOND)
  g.battle.done=true;g.battle.won=true;g.finish();g.openWorldMap()
  assert.equal(g.timeLabel(),'快速')
  const after=s.worldSeconds
  g.advanceStrategy(.1)
  near(s.worldSeconds-after,3*MINUTES_PER_SECOND)
})

test('倍速不覆盖正在编辑的窗口，关窗后确认出击且不会自动暂停',()=>{
  const g=game(),s=g.save,target=MAP_REGIONS.find(site=>site.enemyTroops)
  g.dispatchRegion(target.id,[1])
  const o=s.marchingOrders[0]
  o.travelled=routeLength(o.route)-1
  g.modal='formation-edit'
  g.setTimeRate(30)
  g.advanceStrategy(.1)
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30)
  assert.equal(g.modal,'formation-edit')
  g.modal=null
  g.presentMarchAttack()
  assert.equal(g.modal,'march-attack')
})

test('敌军出发保持快速并完整结算时间，不自动暂停也不弹出驻地警报，仅在左侧战况播报显示',()=>{
  const g=game(),s=g.save
  assert(stationTroops(s,1,[1]).ok)
  s.raidElapsed=RAID_INTERVAL-.5
  g.setTimeRate(30)
  g.advanceStrategy(.2)
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30)
  assert.equal(g.modal,null,'敌军攻打我方据点不应自动弹出驻地警报')
  assert.equal(s.raidAlerts.length,1)
  near(s.worldSeconds,6*MINUTES_PER_SECOND)
  g.advanceStrategy(1)
  assert.equal(g.paused,false)
  near(s.worldSeconds,36*MINUTES_PER_SECOND)
})

test('首次缺餐保持快速且不暂停，补货按战局时钟同步，后续不因同一缺餐反复中断',()=>{
  const g=game(),s=g.save
  s.autoCooking=false
  s.worldSeconds=60-.125*MINUTES_PER_SECOND
  syncShop(s)
  s.shopStock.rifle=0
  s.shopNextRestockAt=shopNow(s)+125
  g.setTimeRate(30)
  g.advanceStrategy(.2)
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30)
  assert(s.hungerDebt>0)
  near(s.worldSeconds,60+(6-.125)*MINUTES_PER_SECOND)
  assert.equal(s.shopStock.rifle,SHOP_LIMITS.rifle)
  g.advanceStrategy(.5)
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30)
})

test('旧版商城时间戳转为游戏时间，读档和暂停保留剩余补货时间',()=>{
  const g=game(),s=g.save
  s.worldSeconds=600
  s.cookedRice=20
  s.shopStock.rifle=3
  s.shopNextRestockAt=Date.now()+32000
  const restored=normalizeSave(s)
  const left=restored.shopNextRestockAt-shopNow(restored)
  assert(left>31000&&left<=32000)
  assert.equal(restored.shopStock.rifle,3)
  assert.equal(normalizeSave(restored).shopNextRestockAt,restored.shopNextRestockAt)
  g.save=restored
  g.setTimeRate(0)
  g.advanceStrategy(300)
  assert.equal(restored.shopNextRestockAt-shopNow(restored),left)
  g.setTimeRate(30)
  g.advanceStrategy(1.1)
  assert.equal(restored.shopStock.rifle,SHOP_LIMITS.rifle)
  assert.equal(restored.shopNextRestockAt-shopNow(restored),left+SHOP_INTERVAL-33000)
})

test('时间控制面板仅保留正常（1倍）与快速（30倍），总部遇袭不弹窗且在左侧战况播报显示',()=>{
  const g=game(),s=g.save,drawn=[]
  s.materials={ore:200,wood:200,grass:20}
  g.ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(o,k)=>k==='fillText'?(txt=>{drawn.push(String(txt))}):(o[k]??(()=>{})),
    set:(o,k,v)=>(o[k]=v,true),
  })
  g.notify=msg=>{g.message=msg}
  assert(startMarch(s,'village',1,[1]).ok)
  g.buttons=[];g.drawTimeMenu()
  assert(drawn.some(t=>t.includes('06:00')&&t.includes('晴朗')))
  assert(drawn.includes('正常')&&drawn.includes('快速'))
  assert(!drawn.includes('下一事件'),'时间面板不应显示下一事件区')
  assert(!g.buttons.some(b=>['time-0','time-5','time-10','time-autopause','time-skip'].includes(b.id)),'时间面板只应保留正常和快速两档')
  assert(['time-1','time-30'].every(id=>g.buttons.some(b=>b.id===id)))
  assert.equal(g.timeLabel(),'正常')
  g.buttons.find(b=>b.id==='time-30').fn()
  assert.equal(g.timeRate,30);assert.equal(g.timeLabel(),'快速')
  g.buttons.find(b=>b.id==='time-1').fn()
  assert.equal(g.timeRate,1);assert.equal(g.timeLabel(),'正常')

  // 根据地总部遇袭时保持所选倍速、重点提醒并在左侧战况播报显示，不自动弹窗、不自动暂停、也不显示「继续」按钮
  const g2=game(),s2=g2.save
  g2.ctx=g.ctx
  g2.notify=msg=>{g2.message=msg}
  s2.baseVillageId=1
  assert(stationTroops(s2,1,[1]).ok)
  s2.raidElapsed=RAID_INTERVAL-.5
  g2.setTimeRate(30)
  g2.advanceStrategy(.2)
  assert.equal(g2.paused,false)
  assert.equal(g2.timeRate,30)
  assert.equal(g2.modal,null,'据点遇袭不应自动弹出驻地警报窗口')
  assert.match(g2.message,/根据地总部.*突袭/)
  g2.raidPanelOpen=true;g2.buttons=[];g2.drawRaidAlerts()
  const alertBtn=g2.buttons.find(b=>b.id==='raid-alert-'+s2.raidAlerts[0].id)
  assert(alertBtn,'左侧战况播报应显示遇袭条目')
  alertBtn.fn()
  assert.equal(g2.modal,'raid')
  g2.buttons=[];g2.drawModal()
  assert(!g2.buttons.some(b=>b.id==='time-resume'),'弹窗标题栏不应出现暂停继续按钮')

  // 兵工厂界面标题栏按钮互不重叠，且据点信息弹窗标题栏不再显示右上角时间与天气
  const g3=game(),s3=g3.save
  s3.materials={ore:200,wood:200,grass:20}
  assert(stationTroops(s3,1,[1]).ok)
  assert(placeVillageFacility(s3,'armory',1).ok)
  g3.ctx=g.ctx
  drawn.length=0
  g3.regionId=MAP_REGIONS[0].id;g3.modal='region';g3.buttons=[];g3.drawModal()
  assert(!drawn.some(t=>t.includes('06:00')&&t.includes('晴朗')),'据点信息窗口右上方不应再显示速度、时间与天气')
  g3.localVillage=1;g3.modal='base-armory';g3.buttons=[];g3.drawModal()
  const headerIds=['armory-transfer','armory-remove','close']
  const btns=headerIds.map(id=>g3.buttons.find(b=>b.id===id))
  assert(btns.every(Boolean))
  for(let i=0;i<btns.length-1;i++){
    assert(btns[i].x+btns[i].w<btns[i+1].x,`按钮 ${btns[i].id} 与 ${btns[i+1].id} 不得重叠`)
  }
})

test('常速和倍速下均不再自动暂停，友军抵达安全据点不打断倍速',()=>{
  const g=game(),s=g.save
  s.cookedRice=500
  assert(startMarch(s,'village',1,[1]).ok)
  const o=s.marchingOrders[0]
  o.travelled=routeLength(o.route)-1
  g.setTimeRate(30)
  g.advanceStrategy(.2)
  assert.equal(villageUnits(s,1).length,1,'友军应正常抵达安全据点')
  assert.equal(g.paused,false)
  assert.equal(g.timeRate,30,'30× 普通加速下友军抵达安全据点保持30×继续')

  // 常速1×下新敌袭也不暂停也不强行弹窗
  s.raidElapsed=RAID_INTERVAL-.5
  g.setTimeRate(1)
  g.advanceStrategy(1)
  assert.equal(s.raidAlerts.length,1)
  assert.equal(g.paused,false)
  assert.equal(g.modal,null)
})
