export const BATTLE_WEATHERS=[
  {id:'clear',name:'晴朗',icon:'☀',sightMult:1,rangeMult:1,speedMult:1,nightBonus:1,desc:'标准射程与视野'},
  {id:'rain',name:'阴雨',icon:'🌧',sightMult:.95,rangeMult:.92,speedMult:.9,nightBonus:1,desc:'移速-10% · 射程-8%'},
  {id:'fog',name:'大雾',icon:'🌫',sightMult:.7,rangeMult:.78,speedMult:1,nightBonus:1,desc:'敌视-30% · 直射-22%'},
  {id:'night',name:'夜战',icon:'☾',sightMult:.65,rangeMult:.82,speedMult:1,nightBonus:1.2,desc:'夜袭+20% · 敌视-35%'},
]
export const battleWeather=id=>BATTLE_WEATHERS.find(w=>w.id===id)||BATTLE_WEATHERS[0]
export const DAWN=6
const DUSK=18, HOURS_PER_PERIOD=12
// 延续旧档 worldSeconds 的刻度（每格为游戏内一分钟），仅改变以后的流速。
export const DAY_SECONDS=300
export const MINUTES_PER_SECOND=1440/DAY_SECONDS
export function advanceWorldTime(s,seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return false
  const before=s.worldSeconds??0
  // 稳定整分钟边界，避免跨帧累加让饭点或昼夜提前、滞后一帧。
  const minutes=Math.round((before+seconds*MINUTES_PER_SECOND)*1e9)/1e9
  s.worldSeconds=Math.abs(minutes-Math.round(minutes))<1e-7?Math.round(minutes):minutes
  return Math.floor(before)!==Math.floor(s.worldSeconds)
}

// 每十二个游戏小时（按06:00日出、18:00日落划分半天）按本局种子决定天气，晴天为主且雨雾后至少连续晴朗一整天。
function rawSkyForPeriod(seed,period){
  if(period<=0)return 'clear'
  let h=(seed^Math.imul(period,0x9e3779b1))>>>0
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  const roll=((h^(h>>>16))>>>0)%100
  return roll<72?'clear':roll<89?'rain':'fog'
}
function skyForPeriod(seed,period){
  if(period<=0)return 'clear'
  if(rawSkyForPeriod(seed,period-1)!=='clear'||rawSkyForPeriod(seed,period-2)!=='clear')return 'clear'
  return rawSkyForPeriod(seed,period)
}

function conditions(skyId,isNight){
  const sky=battleWeather(skyId)
  if(!isNight)return {...sky,skyId,isNight,name:'白天 · '+sky.name}
  // 夜间沿用夜战视距与近袭加成，雨雾的射程和移动效果仍然有效。重叠减益取较强的一项。
  const night=battleWeather('night')
  return {...night,skyId,isNight,name:'夜间 · '+sky.name,
    sightMult:Math.min(sky.sightMult,night.sightMult),rangeMult:Math.min(sky.rangeMult,night.rangeMult),
    speedMult:sky.speedMult,
    desc:skyId==='rain'?'夜袭+20% · 移速-10%':skyId==='fog'?'夜袭+20% · 直射-22%':night.desc}
}
const weatherSets=['clear','rain','fog'].map(id=>[conditions(id,false),conditions(id,true)])
const clocks=new WeakMap()
const pad=n=>String(n).padStart(2,'0')
// 供行军分段推演使用，天气周期从 06:00 起算，恰好覆盖日出日落。
export function travelConditions(seed,minutes){
  const span=HOURS_PER_PERIOD*60,period=Math.floor((minutes+1e-8)/span)
  const hour=(DAWN+period*HOURS_PER_PERIOD)%24
  const sky=skyForPeriod(seed,period)
  const light=hour<DAWN||hour>=DUSK ? .7 : 1
  return {until:(period+1)*span,speed:light*(sky==='rain' ? .8 : sky==='fog' ? .85 : 1)}
}
export function arrivalText(s,seconds){
  const now=DAWN*60+(s.worldSeconds||0)
  const end=Math.ceil(now+Math.max(0,seconds)*MINUTES_PER_SECOND-1e-7)
  const days=Math.floor(end/1440)-Math.floor(now/1440)
  return (['今天','明天','后天'][days]??days+'天后 ')+pad(Math.floor(end/60)%24)+':'+pad(end%60)
}
export function durationText(seconds,s){
  const m=seconds>0?Math.ceil((s?.worldSeconds||0)%1+seconds*MINUTES_PER_SECOND-1e-7):0
  return (m>=1440?Math.floor(m/1440)+'天':'')+(m%1440>=60?Math.floor(m%1440/60)+'小时':'')+(m%60||!m?m%60+'分':'')
}
export function worldClock(s){
  const elapsed=Math.floor(s.worldSeconds||0),seed=s.villageMapSeed||0
  const cached=clocks.get(s)
  if(cached?.elapsed===elapsed&&cached.seed===seed)return cached
  const minutes=DAWN*60+elapsed,hour=Math.floor(minutes/60)%24
  const day=1+Math.floor(minutes/1440),time=pad(hour)+':'+pad(minutes%60)
  const isNight=hour<DAWN||hour>=DUSK
  const sky=skyForPeriod(seed,Math.floor(elapsed/(HOURS_PER_PERIOD*60)))
  const weather=weatherSets.find(pair=>pair[0].skyId===sky)[Number(isNight)]
  const clock={elapsed,seed,day,hour,time,weather}
  clocks.set(s,clock)
  return clock
}
