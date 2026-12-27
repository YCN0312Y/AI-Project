import test from 'node:test'
import assert from 'node:assert/strict'
import {freshSave,normalizeSave,setFormation} from '../js/state.js'
import {advanceWorldTime,worldClock,arrivalText,travelConditions} from '../js/world-time.js'
import {MAP_CITIES,MAP_SITES} from '../js/world-map.js'
import {travelPlan,registerRoad,columnSpeed,UNITS_PER_LI,positionAt} from '../js/march-time.js'
import {advanceMarches,marchRoute,routeLength,playerTravel,startMarch,previewDispatch} from '../js/marching.js'
import {advanceEncounters} from '../js/encounters.js'
import {stationTroops} from '../js/villages.js'
import {advanceRaids,planEnemyMarch,raidMarches,RAID_COMBAT_SECONDS} from '../js/raids.js'
import {mealCost,advanceLogistics,nextMeal} from '../js/logistics.js'

const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`)
test('现实五分钟过一天，跨日预报只报相对时间',()=>{
  const s=freshSave()
  assert.equal(arrivalText(s,300),'明天06:00')
  advanceWorldTime(s,150)
  assert.equal(worldClock(s).time,'18:00')
  advanceWorldTime(s,150)
  assert.equal(worldClock(s).day,2)
  assert.equal(worldClock(s).time,'06:00')
  assert.equal(arrivalText(s,600),'后天06:00')
})
test('行军三档、纵队最慢编制、各类道路及夜雨减速按比例生效',()=>{
  const s=freshSave(),units=[{type:'battalion'}]
  for(const [mode,daily] of [['normal',60],['quick',100],['forced',150]]){
    near(columnSpeed(units,mode)*300,daily*UNITS_PER_LI)
  }
  near(columnSpeed([{type:'squad'},{type:'army'}]),12*.8)
  for(const [i,[a,b,mult]] of [['city','city',1.2],['village','village',1],['mountain','forest',.65],['forest','city',.85],['river','village',.6]].entries()){
    const route=[0,60,120].map(x=>({x,y:-50000-i}))
    registerRoad(route,a,b)
    near(travelPlan(s,route,12).seconds,10/mult)
    near(travelPlan(s,[...route].reverse(),12).seconds,10/mult)
  }
  const factors=new Set(Array.from({length:100},(_,i)=>travelConditions(i,720).speed))
  for(const f of [.7,.7*.8,.7*.85])assert(factors.has(f))
})
test('北关城到南川县的联合行军按完整路线推算，跨天气和昼夜后读档仍能精确抵达',()=>{
  let s=freshSave()
  s.worldSeconds=710;s.villageMapSeed=25
  assert(setFormation(s,'platoon',35).ok)
  const origin=MAP_CITIES[0],target=MAP_CITIES[3]
  const route=marchRoute(target,origin.id)
  const order={id:1,kind:'region',originId:origin.id,targetId:target.id,unitIds:[1],route,mode:'quick',travelled:0,status:'moving'}
  s.marchingOrders=[order]
  const [plan]=previewDispatch(s,target,[1],'quick',origin.id)
  assert(plan.distance>100*UNITS_PER_LI)
  assert(plan.seconds>300)
  const alert=planEnemyMarch(s,{originId:origin.id,siteId:target.id,sentUnits:[{type:'platoon',troops:35}],force:35},'quick')
  near(alert.responseSeconds-RAID_COMBAT_SECONDS,plan.seconds)
  let elapsed=0
  for(const step of [9,31.25,63,59.5,151]){
    elapsed+=step
    advanceMarches(s,step);advanceWorldTime(s,step)
    alert.responseSeconds-=step
    s=normalizeSave(JSON.parse(JSON.stringify(s)))
    const current=s.marchingOrders[0]
    assert.equal(current.mode,'quick')
    near(current.travelled,positionAt(plan,elapsed))
    near(raidMarches(alert)[0].travelled,current.travelled)
    near(playerTravel(s,current).seconds,plan.seconds-elapsed)
  }
  const remaining=plan.seconds-elapsed
  advanceMarches(s,remaining-.01);advanceWorldTime(s,remaining-.01)
  assert.equal(s.marchingOrders[0].status,'moving')
  advanceMarches(s,.01)
  assert.equal(s.marchingOrders[0].status,'awaiting-battle')
})
test('改变速度不重置路程，额外口粮按行军时间累计并仅在开饭时结清',()=>{
  const s=freshSave()
  s.cookedRice=500
  assert(setFormation(s,'company',120).ok)
  const {order}=startMarch(s,'region',MAP_CITIES[0].id,[1],'normal')
  advanceMarches(s,10);advanceWorldTime(s,10)
  const before=order.travelled,normal=playerTravel(s,order)
  order.mode='forced'
  assert(playerTravel(s,order).seconds<normal.seconds)
  assert.equal(order.travelled,before)
  advanceMarches(s,50)
  near(s.marchRations,1.2)
  assert.equal(mealCost(s),13)
  assert.equal(advanceLogistics(s,nextMeal(s).seconds).consumed,13)
  assert.equal(advanceLogistics(s,nextMeal(s).seconds).consumed,12)
  near(s.marchRations,.2)
})
test('敌我同速反向行军，在道路中段遭遇并停止赶路',()=>{
  const s=freshSave()
  assert(setFormation(s,'squad',10).ok&&setFormation(s,'squad',10).ok)
  assert(stationTroops(s,1,[1,2]).ok)
  const {order}=startMarch(s,'village',6,[1])
  const alert=planEnemyMarch(s,{id:1,siteId:1,originId:6,force:10,sentUnits:[{type:'squad',weapon:'rifle',name:'敌1班',troops:10}]})
  s.raidAlerts=[alert]
  const eta=playerTravel(s,order).seconds
  near(alert.march.duration,eta)
  for(let i=0;i<eta&&!s.encounters.length;i++){
    advanceEncounters(s,1)
    advanceRaids(s,1);advanceMarches(s,1);advanceWorldTime(s,1)
  }
  assert.equal(s.encounters.length,1)
  assert.equal(order.encounterId,alert.encounterId)
  assert(Math.abs(order.travelled-routeLength(order.route)/2)<18)
  const distance=order.travelled
  advanceMarches(s,5)
  near(order.travelled,distance)
})
test('敌军多路行军独立推进，先到的一路等其余部队',()=>{
  const s=freshSave(),target=MAP_SITES[0]
  const origins=[MAP_SITES[5],MAP_CITIES[3]].map(site=>({originId:site.id,force:10,sentUnits:[{type:'squad',troops:10}]}))
  const alert=planEnemyMarch(s,{siteId:target.id,originId:origins[0].originId,origins})
  const [first,second]=raidMarches(alert)
  assert(first.plan.seconds<second.plan.seconds)
  near(alert.march.duration,second.plan.seconds)
  alert.responseSeconds-=first.plan.seconds
  const [nearby,far]=raidMarches(alert)
  near(nearby.travelled,routeLength(nearby.route))
  assert(far.travelled>0&&far.travelled<routeLength(far.route))
})
