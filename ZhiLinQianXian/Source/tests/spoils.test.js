import test from 'node:test'
import assert from 'node:assert/strict'
import {freshSave,normalizeSave,chooseStartingBase,setFormation} from '../js/state.js'
import {stationTroops} from '../js/villages.js'
import {MAP_REGIONS,MAP_CITIES} from '../js/world-map.js'
import {resolveRegionBattle,regionRecord} from '../js/regions.js'
import {autoDefendRaid,RAID_COMBAT_SECONDS} from '../js/raids.js'
import {Game} from '../js/game.js'
import {
  CAPTURE_FOOD_IDS,
  VILLAGER_GIFT_FOOD_IDS,
  HUNGER_GIFT_COOLDOWN,
  calcRegionCaptureLoot,
  grantVillageDefenseGift,
  advanceHungerVillagerGift,
  formatFoodLoot,totalFoodLoot,
} from '../js/spoils.js'

test('攻占敌占据点按敌军兵力分档缴获7种粮食和金币，兵力越多缴获越丰厚',()=>{
  const samples=[
    [20,   [60,200],    [2,9],     false],
    [200,  [220,700],   [10,40],   true],
    [800,  [750,2000],  [45,130],  true],
    [3000, [2200,7500], [140,540], true],
    [12000,[8000,18000],[580,1500],true],
    [28000,[18000,28000],[1600,2350],true],
    [52000,[30000,55000],[2500,4300],true],
  ]
  let prevCoins=0,prevMillet=0
  for(const [troops,[cMin,cMax],[mMin,mMax],hasPork] of samples){
    const loot=calcRegionCaptureLoot(troops,()=>.5)
    assert(loot.coins>=cMin&&loot.coins<=cMax,`${troops}人金币 ${loot.coins} 应在 ${cMin}–${cMax}`)
    assert(loot.foods.millet>=mMin&&loot.foods.millet<=mMax,`${troops}人谷子 ${loot.foods.millet} 应在 ${mMin}–${mMax}`)
    assert(loot.coins>prevCoins&&loot.foods.millet>prevMillet,'更高兵力档位应获得更多金币和主粮')
    if(hasPork){
      for(const id of CAPTURE_FOOD_IDS)assert(loot.foods[id]>0,`${troops}人连级以上应包含全部7种食材(${id})`)
    }else{
      assert.equal(loot.foods.pork||0,0,'班排级小股敌人不刷猪肉')
    }
    prevCoins=loot.coins;prevMillet=loot.foods.millet
  }
})

test('攻克并占领敌占据点时自动入库缴获粮食与金币，未占领撤退或空白据点不发放',()=>{
  const s=freshSave()
  assert(chooseStartingBase(s,1))
  s.troops=1000;s.weaponCounts.rifle=1000;s.bullets=20000
  assert(setFormation(s,'battalion',500).ok)
  const target=MAP_REGIONS.find(r=>r.enemyTroops>0&&r.type!=='city')
  const coinsBefore=s.coins,milletBefore=s.millet

  // 撤退失败不发放据点缴获
  const lostBattle={regionId:target.id,won:false,enemyTroops:300,enemies:[{type:'company',weapon:'rifle',hp:120,troops:120}],regionDeployedIds:[1],regionEnemyQueue:[]}
  const lostRes=resolveRegionBattle(s,lostBattle,()=>.5)
  assert.equal(lostRes.occupied,false)
  assert.equal(lostRes.loot,undefined)
  assert.equal(s.coins,coinsBefore);assert.equal(s.millet,milletBefore)

  // 彻底攻克敌占据点后按敌军兵力发放金币与7种粮食
  regionRecord(s,target.id).enemies=[{name:'敌1连',type:'company',weapon:'rifle',troops:200}]
  const winBattle={regionId:target.id,won:true,enemyTroops:200,enemies:[],regionDeployedIds:[1],regionEnemyQueue:[]}
  const winRes=resolveRegionBattle(s,winBattle,()=>.5)
  assert.equal(winRes.occupied,true)
  assert(winRes.loot&&winRes.loot.coins>=220)
  assert.equal(s.coins,coinsBefore+winRes.loot.coins)
  for(const id of CAPTURE_FOOD_IDS)assert(s[id]>0,`攻占后应获得${id}`)

  // 空白据点无敌人时不发放缴获
  const neutral=MAP_REGIONS.find(r=>!r.enemyTroops&&r.type==='mountain')
  const coinsNow=s.coins
  const emptyBattle={regionId:neutral.id,won:true,enemyTroops:0,enemies:[],regionDeployedIds:[1],regionEnemyQueue:[]}
  const emptyRes=resolveRegionBattle(s,emptyBattle,()=>.5)
  assert.equal(emptyRes.loot,undefined)
  assert.equal(s.coins,coinsNow)
})

test('村庄被敌军攻打并成功守住时，本村老乡送来谷子、大米、苞谷、鸡蛋，战报持久化并展示',()=>{
  const s=freshSave()
  assert(chooseStartingBase(s,1))
  s.troops=200;s.weaponCounts.rifle=200;s.bullets=5000;s.cookedRice=500
  assert(setFormation(s,'company',120).ok)
  assert(stationTroops(s,2,[1]).ok)

  // 自动应战守住村庄（石桥村 id=2），同时测试较强敌军来袭时既缴获敌军粮食又收到老乡慰问送粮
  const origin=MAP_CITIES[0]
  const alert={id:1,siteId:2,originId:origin.id,force:10,responseSeconds:RAID_COMBAT_SECONDS,sentUnits:[{name:'敌1班',type:'squad',weapon:'rifle',troops:10}]}
  s.raidAlerts=[alert]
  const before=Object.fromEntries(VILLAGER_GIFT_FOOD_IDS.map(k=>[k,s[k]]))
  const report=autoDefendRaid(s,1)
  assert.equal(report.outcome,'won')
  assert(report.capturedFoods&&report.capturedFoods.millet>0,'击溃来犯敌军应缴获敌军随军粮食')
  assert(report.coins>40,'击溃来犯敌军应包含缴获金币')
  assert(report.villagerGift,'守住村庄后战报应记录老乡送粮')
  assert.deepEqual(Object.keys(report.villagerGift).sort(),[...VILLAGER_GIFT_FOOD_IDS].sort())
  for(const id of VILLAGER_GIFT_FOOD_IDS){
    assert(s[id]>before[id],`守住村庄应收到老乡送来的 ${id}`)
  }
  // 读档保留战报里的缴获粮食与老乡慰问送粮
  const restored=normalizeSave(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(restored.raidReports[0].capturedFoods,report.capturedFoods)
  assert.deepEqual(restored.raidReports[0].villagerGift,report.villagerGift)

  // 战报弹窗同时显示「缴获粮食」与「乡亲慰问送粮」
  const drawn=[]
  const g=Object.assign(Object.create(Game.prototype),{
    save:restored,scene:'world-map',modal:'raid',raidAlertId:1,buttons:[],
    notify(){},persist(){},
    ctx:new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
      get:(o,k)=>k==='fillText'?(txt=>{drawn.push(String(txt))}):(o[k]??(()=>{})),
      set:(o,k,v)=>(o[k]=v,true),
    }),
  })
  g.drawRaidDetail()
  assert(drawn.includes('缴获军粮')&&drawn.includes('共 '+totalFoodLoot(report.capturedFoods)+' 份'))
  assert(drawn.includes('谷子')&&drawn.includes('+'+report.capturedFoods.millet))
  assert(drawn.includes('乡亲慰问送粮')&&drawn.includes('共 '+totalFoodLoot(report.villagerGift)+' 份'))
  assert(drawn.includes('谷子 +'+report.villagerGift.millet)&&drawn.includes('鸡蛋 +'+report.villagerGift.eggs))
})

test('部队陷入严重或极度饥饿时我方安全村庄老乡送来谷子、大米、苞谷、鸡蛋，并遵守冷却与存档保留',()=>{
  // 尚未控制任何村庄时不触发
  const noVillage=freshSave()
  noVillage.hungerDebt=3
  assert.equal(advanceHungerVillagerGift(noVillage,1,()=>.5),null)

  const s=freshSave()
  assert(chooseStartingBase(s,1))
  // 仅轻度饥饿（欠餐 1）还不算很饥饿，不触发
  s.hungerDebt=1
  assert.equal(advanceHungerVillagerGift(s,1,()=>.5),null)

  // 严重饥饿（欠餐 >= 2）触发老乡送粮
  s.hungerDebt=2
  const gift=advanceHungerVillagerGift(s,1,()=>.5)
  assert(gift)
  assert.equal(gift.villageId,1)
  assert.deepEqual(Object.keys(gift.foods).sort(),[...VILLAGER_GIFT_FOOD_IDS].sort())
  for(const id of VILLAGER_GIFT_FOOD_IDS)assert(s[id]>0,`饥饿时老乡应送来 ${id}`)
  assert.equal(s.pork,0);assert.equal(s.salt,0);assert.equal(s.oil,0)
  assert.equal(s.hungerGiftCooldown,HUNGER_GIFT_COOLDOWN)

  // 冷却期内读档保留且不会重复刷粮
  const loaded=normalizeSave(JSON.parse(JSON.stringify(s)))
  assert.equal(loaded.hungerGiftCooldown,HUNGER_GIFT_COOLDOWN)
  assert.equal(advanceHungerVillagerGift(loaded,100,()=>.5),null)
  assert.equal(loaded.hungerGiftCooldown,HUNGER_GIFT_COOLDOWN-100)

  // 冷却结束后若依然很饥饿可再次送粮
  const again=advanceHungerVillagerGift(loaded,HUNGER_GIFT_COOLDOWN,()=>.5)
  assert(again)
  assert(formatFoodLoot(again.foods).includes('谷子'))

  // 直接调用守村慰问接口：仅限我方控制村庄
  assert.equal(grantVillageDefenseGift(loaded,9999),null)
})
