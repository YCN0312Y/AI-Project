import {loadLegacyUnit} from './legacy-formation.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshSave,normalizeSave,setFormation } from '../js/state.js'
import {worldClock} from '../js/world-time.js'
import { nextMeal,serveMealNow,advanceLogistics,donateFood,grantVillageSupplies,VILLAGE_SUPPLY_IDS } from '../js/logistics.js'
import { startFarming,advanceFarming,cancelFarming } from '../js/base.js'
import { advanceEconomy } from '../js/economy.js'
import { Game } from '../js/game.js'

test('早餐07:00、午餐12:00、晚餐18:00准时开饭，夜间不加餐',()=>{
  const s=freshSave();s.cookedRice=100
  for(const [time,seconds] of [['07:00',12.5],['12:00',62.5],['18:00',75],['07:00',162.5]]){
    const before=s.cookedRice
    assert.equal(nextMeal(s).time,time)
    advanceLogistics(s,seconds-.1)
    assert.equal(s.cookedRice,before)
    assert.equal(advanceLogistics(s,.1).consumed,12)
    assert.equal(worldClock(s).time,time)
    assert.equal(s.cookedRice,before-12)
  }
  const meals=advanceLogistics(s,600)
  assert.equal(meals.meals,6);assert.equal(meals.consumed,52)
  const hungry=freshSave();advanceLogistics(hungry,149.9);assert.equal(hungry.hungerDebt,2)
  advanceLogistics(hungry,.1);assert.equal(hungry.hungerDebt,3)
})

test('旧档忽略原五分钟倒计时，按当前游戏时刻开饭，饭点读档不会重复扣粮',()=>{
  const old=normalizeSave({troops:120,cookedRice:40,worldSeconds:355.2,mealElapsed:299.9,rationClockVersion:2,hungerDebt:1.5})
  assert.equal(old.cookedRice,40);assert.equal(old.hungerDebt,1.5)
  assert.equal(nextMeal(old).seconds,1)
  advanceLogistics(old,.9);assert.equal(old.cookedRice,40)
  advanceLogistics(old,.1);assert.equal(old.cookedRice,28)
  const restored=normalizeSave(JSON.parse(JSON.stringify(old)))
  assert.deepEqual(restored,old)
  advanceLogistics(restored,.1);assert.equal(restored.cookedRice,28)
  assert.equal(nextMeal(restored).time,'18:00')
})

test('手动开饭不推迟固定餐次，暂停停表，快速推进一日只扣三餐并同步保存',()=>{
  const s=freshSave();s.cookedRice=120
  const before=nextMeal(s)
  assert.equal(serveMealNow(s).consumed,12)
  assert.deepEqual(nextMeal(s),before)
  assert.equal(serveMealNow(s).ok,false)
  const g=Object.assign(Object.create(Game.prototype),{save:s,scene:'world-map',modal:null,notify(){}})
  const wxBefore=globalThis.wx,saved=[]
  globalThis.wx={setStorageSync(_,save){saved.push([save.worldSeconds,save.foodConsumed])}}
  try{
    g.setTimeRate(0);g.advanceStrategy(60);assert.equal(s.worldSeconds,0)
    g.setTimeRate(30)
    for(let i=0;i<10;i++)g.advanceStrategy(1)
    assert.equal(s.worldSeconds,1440);assert.equal(s.cookedRice,72)
    for(const [at,amount] of [[60,24],[360,36],[720,48]]){
      assert.equal(saved.find(([,n])=>n===amount)?.[0],at)
    }
  }finally{if(wxBefore===undefined)delete globalThis.wx;else globalThis.wx=wxBefore}
})

test('送粮动员和缺粮每日报名都不再赠送乡亲物资，不额外扣金币或商城限额',()=>{
  const s=freshSave();s.millet=25;const coins=s.coins,stock={...s.shopStock}
  donateFood(s,'millet',25);assert.equal(s.villageSuppliesReceived,0)
  const result=advanceLogistics(s,1500);assert.equal(result.recruited,25)
  assert.deepEqual(result.supplies,{})
  for(const id of VILLAGE_SUPPLY_IDS)assert.equal(s[id],0)
  assert.equal(s.troops,145);assert.equal(s.villageSuppliesReceived,0);assert.equal(s.coins,coins);assert.deepEqual(s.shopStock,stock)
  assert.equal(s.salt,0);assert.equal(s.oil,0);assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  const slow=advanceLogistics(s,300);assert.equal(slow.recruited,5);assert.deepEqual(slow.supplies,{});assert.equal(s.villageSuppliesReceived,0)
})

test('代耕按人数分粮；保留报名5人和减耗，编制保留',()=>{
  const s=freshSave();loadLegacyUnit(s,'squad',7);const units=JSON.stringify(s.formations)
  assert(startFarming(s,'help',0,'millet',[1]).ok);assert.equal(advanceFarming(s,59.9),null)
  const saved=normalizeSave(JSON.parse(JSON.stringify(s))),result=advanceFarming(saved,.1,true,()=>0)
  assert.equal(result.recruited,5);assert.equal(saved.troops,125);assert.equal(saved.recruitedTroops,5);assert.equal(saved.mobilizationDiscounts,7)
  assert.equal(result.amount,2);assert.deepEqual(result.supplies,{millet:2});assert.equal(saved.villageSuppliesReceived,0)
  for(const id of VILLAGE_SUPPLY_IDS)assert.equal(saved[id],id==='millet'?2:0)
  assert.equal(JSON.stringify(saved.formations),units);assert.equal(advanceFarming(saved,60),null)
  assert(startFarming(saved,'help',1).ok);cancelFarming(saved);advanceFarming(saved,60);assert.equal(saved.troops,125)
  const cap=freshSave();cap.troops=9999998;startFarming(cap,'help',1);const limited=advanceFarming(cap,60)
  assert.equal(limited.recruited,2);assert.equal(cap.troops,10000000)
})

test('乡亲物资补给接口暂停但保留历史库存，自耕产出为原来的150%',()=>{
  const s=freshSave();for(const id of VILLAGE_SUPPLY_IDS)s[id]=9999999
  const result=grantVillageSupplies(s,20);assert.deepEqual(result,{})
  for(const id of VILLAGE_SUPPLY_IDS)assert.equal(s[id],9999999)
  const snapshot=JSON.stringify(s);for(const n of [0,-1,1.2,NaN,Infinity])assert.deepEqual(grantVillageSupplies(s,n),{})
  assert.equal(JSON.stringify(s),snapshot);assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  const t=freshSave();startFarming(t,'self',5,'corn');advanceFarming(t,60);assert.equal(t.corn,15);assert.equal(t.troops,120);assert.equal(t.villageSuppliesReceived,0)
})

test('整步和逐秒结算一致，界面显示每次需求与乡亲食材需加工的提示',()=>{
  const a=freshSave();a.millet=25;donateFood(a,'millet',25);startFarming(a,'help',5)
  const b=structuredClone(a);advanceEconomy(a,300,()=>0);for(let i=0;i<300;i++)advanceEconomy(b,1,()=>0);assert.deepEqual(a,b)
  const labels=[],g=Object.create(Game.prototype);g.save=a;g.scene='lobby';g.buttons=[];g.notify=()=>{};g.persist=()=>{}
  g.ctx=new Proxy({fillText:value=>labels.push(String(value))},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
  g.open('kitchen');g.drawModal();assert(labels.includes('每餐所需')&&labels.some(t=>/早餐 07:00.*午餐 12:00.*晚餐 18:00/.test(t))&&labels.includes('距早餐 07:00'))
  g.open('warehouse');g.inventoryTab='logistics';g.drawModal();assert(labels.some(label=>label.includes('食材存入仓库，做熟后才能供餐')))
})
