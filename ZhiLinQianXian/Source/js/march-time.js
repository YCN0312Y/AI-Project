import {DAY_SECONDS,MINUTES_PER_SECOND,travelConditions} from './world-time.js'

export const UNITS_PER_LI=60
export const MARCH_MODES=[
  {id:'normal',name:'常规行军',daily:60,food:1},
  {id:'quick',name:'急行军',daily:100,food:1.3},
  {id:'forced',name:'强行军',daily:150,food:1.6}
]
export const marchMode=id=>MARCH_MODES.find(m=>m.id===id)||MARCH_MODES[0]
export const MARCH_SPEED=MARCH_MODES[0].daily*UNITS_PER_LI/DAY_SECONDS
const formationSpeed={squad:1.15,platoon:1.1,company:1.05,battalion:1,regiment:.95,brigade:.9,division:.85,army:.8}
export function columnSpeed(units,mode){
  const factor=units.length?Math.min(...units.map(u=>formationSpeed[u?.type]??1)):1
  return marchMode(mode).daily*UNITS_PER_LI/DAY_SECONDS*factor
}

// 道路中间采样点可识别同一路段，反向、改道、支援折返、读档后仍沿用原路况。
const roadRates=new Map(),profiles=new WeakMap()
const key=p=>p.x+','+p.y
export function registerRoad(points,a,b){
  const terrain=[a,b]
  const rate=terrain.includes('river') ? .6 : terrain.includes('mountain') ? .65 :
    terrain.includes('forest') ? .85 : a==='city'&&b==='city' ? 1.2 : 1
  for(let i=1;i<points.length-1;i++)roadRates.set(key(points[i]),rate)
}
function profile(route){
  if(profiles.has(route))return profiles.get(route)
  const legs=[]
  let length=0
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],rate=roadRates.get(key(a))??roadRates.get(key(b))??1
    length+=Math.hypot(b.x-a.x,b.y-a.y)
    if(legs.at(-1)?.rate===rate)legs.at(-1).end=length
    else legs.push({rate,end:length})
  }
  const value={legs,length}
  profiles.set(route,value)
  return value
}

// 按道路、天气分段，以同一条时间线计算预览、实际位移与道路相遇。
export function travelPlan(s,route,speed,start=0,end=Infinity,seconds=Infinity){
  const {legs,length}=profile(route)
  const limit=Math.min(length,end)
  let d=start,t=0,minutes=s.worldSeconds||0,weather=null
  const spans=[]
  for(const leg of legs){
    const to=Math.min(limit,leg.end)
    while(d<to-1e-8&&t<seconds){
      if(!weather||minutes>=weather.until-1e-8)weather=travelConditions(s.villageMapSeed||0,minutes)
      const v=speed*leg.rate*weather.speed
      const dt=Math.min((to-d)/v,(weather.until-minutes)/MINUTES_PER_SECOND,seconds-t)
      if(!(dt>0))break
      const from=d
      d=Math.min(to,d+v*dt)
      spans.push({time:t,from,speed:v,end:d,until:t+dt})
      t+=dt
      minutes+=dt*MINUTES_PER_SECOND
    }
    if(d>=limit-1e-8||t>=seconds)break
  }
  return {spans,start,distance:d,seconds:t}
}
export function positionAt(plan,t){
  const span=plan.spans.find(p=>p.until>t)
  return span?span.from+Math.max(0,t-span.time)*span.speed:plan.distance
}
export function timeAt(plan,distance){
  const span=plan.spans.find(p=>p.end>=distance)
  return span?span.time+Math.max(0,distance-span.from)/span.speed:plan.seconds
}
export const liText=distance=>(Math.max(0,distance)/UNITS_PER_LI).toFixed(1)+' 里'
