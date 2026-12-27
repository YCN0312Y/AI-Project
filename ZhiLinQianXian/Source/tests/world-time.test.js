import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceWorldTime,worldClock,MINUTES_PER_SECOND} from '../js/world-time.js'
import {freshSave,normalizeSave,setFormation} from '../js/state.js'
import {stationTroops} from '../js/villages.js'
import {CampaignBattle} from '../js/campaign.js'
import {encounterBattle} from '../js/encounters.js'
import {stepLiveRaids,raidLiveStatus,takeOverRaidBattle} from '../js/raids.js'
import {Game} from '../js/game.js'
import {mapAtmosphere} from '../js/weather-art.js'

test('全局时钟从清晨开始，跨日、暂停和读档保留进度',()=>{
  const s=freshSave()
  assert.equal(worldClock(s).time,'06:00')
  assert.equal(advanceWorldTime(s,.25/MINUTES_PER_SECOND),false)
  advanceWorldTime(s,719.5/MINUTES_PER_SECOND)
  assert.equal(worldClock(s).time,'17:59')
  assert.equal(worldClock(s).weather.isNight,false)
  const resumed=normalizeSave(JSON.parse(JSON.stringify(s)))
  assert.equal(resumed.worldSeconds,719.75)
  assert.equal(advanceWorldTime(resumed,.25/MINUTES_PER_SECOND),true)
  assert.equal(worldClock(resumed).time,'18:00')
  assert.equal(worldClock(resumed).weather.isNight,true)
  advanceWorldTime(resumed,360/MINUTES_PER_SECOND)
  assert.equal(worldClock(resumed).day,2)
  assert.equal(worldClock(resumed).time,'00:00')
  assert.equal(worldClock(resumed).weather.isNight,true)
  advanceWorldTime(resumed,360/MINUTES_PER_SECOND)
  assert.equal(worldClock(resumed).time,'06:00')
  assert.equal(worldClock(resumed).weather.isNight,false)
  for(const invalid of [undefined,NaN,-1,Infinity]){
    assert.equal(normalizeSave({...s,worldSeconds:invalid}).worldSeconds,0)
  }
})

test('五类据点、读档恢复的遭遇战和自动防守交接都跟随同一雨夜',()=>{
  const s=freshSave()
  s.worldSeconds=720
  while(s.villageMapSeed<100&&worldClock(s).weather.skyId!=='rain')s.villageMapSeed++
  const wet=worldClock(s).weather
  assert.equal(wet.skyId,'rain')
  assert.equal(wet.speedMult,.9)
  assert.equal(wet.nightBonus,1.2)
  assert.equal(worldClock(normalizeSave(s)).weather,wet)
  s.worldSeconds=719
  const fights=['mountain','forest','village','river','city'].map(t=>new CampaignBattle(1,[],[],s,'region:'+t,t))
  fights.push(encounterBattle(s,{id:2,place:'山道',terrain:'forest',seed:'road',weather:'clear',snapshot:{units:[],enemies:[]}}))
  assert.ok(setFormation(s,'squad',10).ok)
  assert.ok(stationTroops(s,1,[1]).ok)
  const alert={id:1,siteId:1,force:20,responseSeconds:40,weather:'clear'}
  s.raidAlerts=[alert]
  assert.ok(stepLiveRaids(s,new Map([[1,.1]])).stepped)
  for(const b of fights)assert.equal(b.weather.isNight,false)
  advanceWorldTime(s,1/MINUTES_PER_SECOND)
  assert.equal(raidLiveStatus(s,alert).weatherName,wet.name)
  fights.push(takeOverRaidBattle(s,1))
  for(const b of fights)assert.equal(b.weather,wet)
  advanceWorldTime(s,720/MINUTES_PER_SECOND)
  for(const b of fights)assert.equal(b.weather.isNight,false)
})

test('大地图白天和夜间均有移动的雨丝与水花，关闭特效或放晴后消失',()=>{
  const view={x:0,y:106,w:1440,h:586}
  function frame(isNight,skyId,time,effects=true){
    const drops=[],ripples=[]
    const c=new Proxy({moveTo:(x,y)=>drops.push([x,y]),ellipse:(x,y)=>ripples.push([x,y])},
      {get:(o,k)=>o[k]??(()=>{})})
    mapAtmosphere(c,view,{hour:isNight?21:10,weather:{skyId,isNight}},time,effects)
    return {drops,ripples}
  }
  for(const dark of [false,true]){
    const rain=frame(dark,'rain',1),next=frame(dark,'rain',1.1)
    assert(rain.drops.length>100&&rain.ripples.length>0)
    assert.notDeepEqual(rain.drops[0],next.drops[0])
    assert.deepEqual(frame(dark,'rain',1,false),{drops:[],ripples:[]})
    assert.deepEqual(frame(dark,'clear',1),{drops:[],ripples:[]})
  }
})

test('天气按12小时昼夜段稳定切换，晴天占绝大多数且雨雾后至少连续晴朗一整天',()=>{
  let clear=0,rain=0,fog=0,switches=0,total=0
  for(let seed=1;seed<=40;seed++){
    let prev='clear',nonClearStreak=0,clearAfterBad=99
    for(let period=0;period<20;period++){
      const s=freshSave()
      s.villageMapSeed=seed
      s.worldSeconds=period*720
      const sky=worldClock(s).weather.skyId
      // 同一12小时段内（如+300分钟、+719分钟）天气保持不变
      s.worldSeconds=period*720+300
      assert.equal(worldClock(s).weather.skyId,sky)
      s.worldSeconds=period*720+719
      assert.equal(worldClock(s).weather.skyId,sky)
      if(period>0){
        total++
        if(sky==='clear')clear++;else if(sky==='rain')rain++;else fog++
        if(sky!==prev)switches++
        if(sky!=='clear'){
          assert.equal(nonClearStreak,0,'不应连续出现雨雾时段')
          assert(clearAfterBad>=2,'雨雾后应至少连续晴朗24小时（2个半天时段）')
          nonClearStreak++;clearAfterBad=0
        }else{
          nonClearStreak=0;clearAfterBad++
        }
      }
      prev=sky
    }
  }
  assert(clear/total>=.78,`晴天比例应明显偏高，当前 ${(clear/total*100).toFixed(1)}%`)
  assert(rain>0&&fog>0,'仍应包含适度阴雨和大雾天气')
  assert(switches/total<=.4,`天气切换频率应明显降低，当前 ${(switches/total).toFixed(2)}`)
})

test('只由活动游戏推进时钟，战斗暂停、切后台和开局选址均停表',()=>{
  const raf=globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame=()=>{}
  try{
    const g=Object.assign(Object.create(Game.prototype),{save:freshSave(),scene:'world-map',last:1000,acc:0,
      logisticsActive:true,render(){},persist(){},notify(){},updateMapMarches(){}})
    g.tick(2000)
    assert.equal(g.save.worldSeconds,MINUTES_PER_SECOND)
    for(const [key,val] of [['modal','pause'],['logisticsActive',false],['paused',true],['choosingBase',true],['startScreenOpen',true]]){
      const prev=g[key]
      g[key]=val
      g.tick(g.last+1000)
      assert.equal(g.save.worldSeconds,MINUTES_PER_SECOND,key)
      g[key]=prev
    }
    g.tick(g.last+1000)
    assert.equal(g.save.worldSeconds,2*MINUTES_PER_SECOND)
  }finally{
    if(raf===undefined)delete globalThis.requestAnimationFrame
    else globalThis.requestAnimationFrame=raf
  }
})
