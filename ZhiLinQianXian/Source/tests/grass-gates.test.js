import test from 'node:test'
import assert from 'node:assert/strict'
import {freshSave,createNewGameSave,normalizeSave,setFormation} from '../js/state.js'
import {cookDish,autoCookMeal,serveMealNow,donateAllVillages,advanceLogistics} from '../js/logistics.js'
import {MAP_CITIES,MAP_REGIONS} from '../js/world-map.js'
import {occupyRegion,resolveRegionBattle,repairCityGates} from '../js/regions.js'
import {startGathering} from '../js/gathering.js'
import {advanceEconomy} from '../js/economy.js'
import {CampaignBattle,createCityDefensePreview} from '../js/campaign.js'
import {finishRaid} from '../js/raids.js'
import {gateRepairs} from '../js/city-gates.js'

test('仅新开局带干草，手动做饭按批次向上取整，食材或燃料不足均不扣料',()=>{
  assert.equal(createNewGameSave(()=>.35).materials.grass,20)
  const s=normalizeSave({rice:21,materials:{grass:2}})
  assert.equal(cookDish(s,'cookedFish',1).ok,false)
  assert.equal(s.materials.grass,2)
  assert.equal(cookDish(s,'cookedRice',11).ok,true)
  assert.equal(s.materials.grass,0)
  const before=structuredClone(s)
  assert.equal(cookDish(s,'cookedRice',10).ok,false)
  assert.deepEqual(s,before)
  assert.equal(serveMealNow(s).consumed,11)
  assert.equal(s.rice,10)
})
test('自动灶房同一餐混合原料合算干草，燃料不足时按实际可做批数扣粮',()=>{
  const s=freshSave()
  s.materials.grass=1;s.millet=3;s.rice=12
  assert.deepEqual(autoCookMeal(s,()=>0),{cookedMillet:3,cookedRice:7})
  assert.equal(s.materials.grass,0)
  assert.deepEqual(autoCookMeal(s),{})
  assert.equal(s.rice,5)
  s.materials.grass=1
  assert.equal(serveMealNow(s).consumed,12)
  assert.equal(s.rice,3)
  assert.equal(s.materials.grass,0)
})
test('干草统一赠送只扣一次，可读档、支持每日动员并按批消耗，不计入食品',()=>{
  let s=freshSave()
  s.baseVillageId=1;s.materials.grass=6
  assert.equal(donateAllVillages(s,'grass',7).ok,false)
  assert.ok(donateAllVillages(s,'grass',5).ok)
  s=normalizeSave(s)
  assert.equal(s.materials.grass,1)
  assert.equal(s.mobilizationGrass,5)
  assert.equal(s.mobilizationFood,0)
  advanceLogistics(s,24,()=>0);assert.equal(s.mobilizationGrass,5)
  const rolls=[0,1];advanceLogistics(s,1,()=>rolls.shift())
  assert.equal(s.mobilizationGrass,0)
  assert.equal(s.recruitedTroops,3)
  assert.equal(advanceLogistics(s,300,()=>0).recruited,1)
})
test('极饿时可割草生火，伐木仍暂停',()=>{
  const s=freshSave(),forest=MAP_REGIONS.find(r=>r.type==='forest'&&!r.enemyTroops).id
  for(let i=0;i<2;i++)assert.ok(setFormation(s,'squad',10).ok)
  assert.ok(occupyRegion(s,forest,[1,2]).ok)
  s.hungerDebt=3
  assert.ok(startGathering(s,forest,[1],'grass').ok)
  assert.ok(startGathering(s,forest,[2],'wood').ok)
  advanceEconomy(s,60,()=>0)
  assert.deepEqual(s.materials,{grass:10,wood:0,ore:0})
})

const id=MAP_CITIES[0].id
const roster=[{id:1,type:'squad',name:'1班',troops:10,groups:[{weapon:'rifle',troops:10}]}]
function siege(s,defend=false){
  const enemies=[{name:'敌1团',type:'regiment',weapon:'rifle',troops:defend?2000:1000}]
  return new CampaignBattle(1,roster,enemies,s,(defend?'raid:':'region:')+id,'city','clear',defend?{siteId:id}:null)
}
function conquered(){
  const s=freshSave()
  assert.ok(setFormation(s,'squad',10).ok)
  const b=siege(s),[west,north,south]=b.siege.gates
  west.hp=0;b.checkSiegeBreach(west)
  north.hp-=11
  b.openGateFromInside(south)
  b.won=true;b.regionId=id;b.regionDeployedIds=[1]
  assert.ok(resolveRegionBattle(s,b).occupied)
  return normalizeSave(s)
}
test('攻城破门后换防、布防、守城和读档均保留缺口，主动开门不算损坏',()=>{
  const s=conquered(),record=s.mapRegions[id],b=siege(s,true)
  assert.deepEqual(record.gateDamage,{maxHp:800,west:0,north:789})
  assert.ok(b.siege.breached)
  assert.ok(b.siege.gates[0].breached)
  assert.equal(b.siege.gates[1].hp,789)
  assert.ok(createCityDefensePreview(id,roster,null,record.gateDamage).siege.gates[0].breached)
  b.siege.gates[3].hp-=25
  b.raidSiteId=id;b.won=true;finishRaid(s,b)
  assert.equal(siege(normalizeSave(s)).siege.gates[3].hp,775)
  assert.equal(s.mapRegions[MAP_CITIES[1].id].gateDamage,undefined)
})
test('只许我方战后修门，整城修复余额不足不扣料，单门可分次修复，修满后不重复扣费',()=>{
  const s=conquered()
  s.materials={ore:90,wood:3,grass:10}
  assert.equal(repairCityGates(s,MAP_CITIES[1].id).ok,false)
  s.raidAlerts.push({siteId:id})
  assert.equal(repairCityGates(s,id,'north').ok,false)
  s.raidAlerts=[]
  assert.equal(repairCityGates(s,id).ok,false)
  assert.equal(repairCityGates(s,id,'west').restored,30)
  assert.deepEqual(s.materials,{ore:87,wood:0,grass:10})
  assert.equal(siege(s,true).siege.gates[0].breached,false)
  s.materials.wood=100
  assert.equal(repairCityGates(s,id,'north').spent,2)
  assert.equal(repairCityGates(s,id).spent,77)
  assert.equal(repairCityGates(s,id).ok,false)
  assert.deepEqual(s.materials,{ore:8,wood:21,grass:10})
  assert.ok(gateRepairs(s.mapRegions[id]).every(g=>g.cost===0))
  const b=siege(normalizeSave(s),true)
  assert.ok(!b.siege.breached&&b.siege.gates.every(g=>g.hp===800))
})
