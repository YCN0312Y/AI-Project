import {FORMER_BASE_VILLAGE_ID,LAYOUT_VILLAGES,LAYOUT_FIELDS,LAYOUT_REGIONS,LAYOUT_CORE_ROADS,LAYOUT_TRAILS,LAYOUT_REGION_ROADS} from './map-layout.js'
import {OUTER_REGIONS,OUTER_CITIES,OUTER_FIELDS,OUTER_ROADS} from './map-expansion.js'
import {startingSquadTroops} from './formation-types.js'
export {FORMER_BASE_VILLAGE_ID}

// 地图坐标独立于屏幕坐标；缩放时以指针/双指中心下的地图位置为锚点。
export const MAP_CORE={x:0,y:0,w:3200,h:1900}
export const MAP_EXPANSION=2.5*Math.sqrt(3)
const mapExtent=length=>2*Math.round(length*MAP_EXPANSION/2)
export const MAP_SIZE={w:mapExtent(MAP_CORE.w),h:mapExtent(MAP_CORE.h)}
export const MAP_BOUNDS={x:(MAP_CORE.w-MAP_SIZE.w)/2,y:(MAP_CORE.h-MAP_SIZE.h)/2,...MAP_SIZE}
export const MAP_VIEW={x:0,y:106,w:1440,h:586}
const formerBaseVillage={id:FORMER_BASE_VILLAGE_ID,name:'禾川村',x:1600,y:950,type:'village',size:'medium',direction:'中部'}
const baseMarker=site=>({...site,id:'base',siteType:site.type,villageId:site.id,roadId:site.regionId??site.id,type:'base',direction:'根据地中心'})
export const MAP_BASE=baseMarker(formerBaseVillage)
export const mapDirection=(x,y)=>{const a=Math.atan2(y-950,x-1600)*180/Math.PI;return ['东','东南','南','西南','西','西北','北','东北'][Math.round(((a+360)%360)/45)%8]}
export const MAP_SITES=[
  ['柳树村','small'],['石桥村','medium'],['青山村','large'],['河湾村','medium'],['枣林村','small'],['白杨村','large']
].map(([name,size],i)=>({id:i+1,name,x:LAYOUT_VILLAGES[i][0],y:LAYOUT_VILLAGES[i][1],direction:mapDirection(...LAYOUT_VILLAGES[i]),type:'village',size}))
export const REGION_ZOOM=.55
export const REGION_KINDS={village:'村庄',mountain:'山地',forest:'树林',river:'河流',city:'城池'}
export const MAP_TERRAIN_STYLES={
  village:{color:'#e5d3a1',fill:'#2f2b20'},forest:{color:'#5ea872',fill:'#1b3123'},
  mountain:{color:'#a6b0ad',fill:'#272d2c'},river:{color:'#4da8c9',fill:'#18303b'},city:{color:'#e8b948',fill:'#362916'}
}
export const MAP_FLAG_COLORS={player:'#e65545',enemy:'#4c94e8'}
// 城池规模固定，敌军驻军随城池规模严格递增：
// 小城池 1–2 师（8,000–28,000）、中城池 1 军（15,000–35,000）、县（大城池）1–2 军（15,000–70,000）。
export const CITY_GARRISON_RANGES={
  small:{min:8000,max:28000,startMin:10000,startMax:22000},
  medium:{min:15000,max:35000,startMin:24000,startMax:33000},
  large:{min:15000,max:70000,startMin:38000,startMax:64000},
}
const originalCities=[
  ['nw','北关城',-1150,-560,'small','division',10000],['ne','东宁城',4320,-380,'small','division',12000],
  ['sw','西陵城',-880,2470,'medium','army',25000],['se','南川县',4120,2600,'large','army',44000]
].map(([key,name,x,y,size,enemyType,enemyTroops])=>({id:'region-city-'+key,name,x,y,type:'city',size,enemyType,enemyTroops,strategic:true,direction:({nw:'西北',ne:'东北',sw:'西南',se:'东南'})[key]}))
const outerCities=OUTER_CITIES.map(([key,name,x,y,size,enemyType,enemyTroops])=>({id:'region-'+key,name,x,y,type:'city',size,enemyType,enemyTroops,strategic:true,direction:mapDirection(x,y)}))
export const MAP_CITIES=[...originalCities,...outerCities]
const makeRegion=([key,name,x,y,type,enemyTroops])=>({id:'region-'+key,name,x,y,type,enemyTroops:startingSquadTroops(enemyTroops),strategic:true,direction:mapDirection(x,y)})
export const MAP_REGIONS=[...LAYOUT_REGIONS.map(makeRegion),...originalCities,...OUTER_REGIONS.map(makeRegion),...outerCities]
export const MAP_LOCAL_VILLAGES=[...MAP_SITES,formerBaseVillage]
export const OCCUPIABLE_SITES=[...MAP_REGIONS,...MAP_LOCAL_VILLAGES.map(site=>({...site,villageId:site.id,enemyTroops:0}))]
const regionsById=new Map(OCCUPIABLE_SITES.map(site=>[site.id,site]))
export const mapRegion=id=>regionsById.get(id)
// 外围村庄同样是完整村庄：拥有数字村ID、规模、人口与一块田地；占领后可用村庄管理。
export const REGION_VILLAGES=MAP_REGIONS.filter(site=>site.type==='village').map((site,i)=>{
  const village={id:MAP_SITES.length+1+i,name:site.name,x:site.x,y:site.y,direction:site.direction,type:'village',size:['small','medium','small','large','medium','small','large','medium'][i%8],regionId:site.id}
  site.villageId=village.id;return village
})
export const ALL_VILLAGES=[...MAP_LOCAL_VILLAGES,...REGION_VILLAGES]
export const BASE_SITES=[...ALL_VILLAGES,...MAP_REGIONS.filter(site=>!site.villageId)]
const villagesById=new Map(ALL_VILLAGES.map(village=>[village.id,village]))
const baseSitesById=new Map(BASE_SITES.flatMap(site=>site.regionId?[[site.id,site],[site.regionId,site]]:[[site.id,site]]))
const locationsById=new Map([...MAP_REGIONS,...ALL_VILLAGES].map(site=>[site.id,site]))
const basesBySite=new Map(BASE_SITES.map(site=>[site.id,baseMarker(site)]))
export const mapVillage=id=>villagesById.get(id)
export const mapBaseSite=id=>baseSitesById.get(id)
export const mapBase=s=>basesBySite.get(s?.baseVillageId)||MAP_BASE
export const mapLocation=(id,s)=>locationsById.get(id)||mapBase(s)
// 每个村庄只有一块田地；原六村沿用field-1/3/5/7/9/11的ID，外围村庄接续编号。
const FIELD_CROPS=['millet','rice','corn']
const fieldPositions=[...LAYOUT_FIELDS,...OUTER_FIELDS,[1340,1240]]
export const MAP_FIELDS=[
  [1,'millet','field-1'],[2,'millet','field-3'],[3,'corn','field-5'],[4,'rice','field-7'],[5,'millet','field-9'],[6,'corn','field-11'],
  ...REGION_VILLAGES.map((v,i)=>[v.id,FIELD_CROPS[i%3],'field-'+(13+i)]),
  [FORMER_BASE_VILLAGE_ID,'rice','field-hechuan']
].map(([villageId,crop,id],i)=>{
  const [x,y]=fieldPositions[i]
  return {id,villageId,x,y,crop,w:190,h:108,name:mapLocation(villageId).name+'田地'}
})
export const mapField=id=>MAP_FIELDS.find(field=>field.id===id)
// 两端引用点位ID，控制点决定乡道的弯曲走向；自动避让途经据点与田地，并按连接类型分三级路网。
export const MAP_TRAILS=LAYOUT_TRAILS
function roadTier(a,b){
  if(a.type==='city'||b.type==='city')return 'highway'
  if(a.type==='village'||b.type==='village')return 'road'
  return 'path'
}
function roadCurvePenalty(a,b,controls,from,to,nearSites,nearFields){
  const [x1,y1,x2,y2]=controls
  let penalty=0
  for(let k=1;k<12;k++){
    const t=k/12,u=1-t
    const px=u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*b.x
    const py=u*u*u*a.y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*b.y
    for(const site of nearSites){
      const d=Math.hypot(px-site.x,py-site.y)
      if(d<105)penalty+=(105-d)*(105-d)*3
    }
    for(const field of nearFields){
      const dx=Math.max(0,Math.abs(px-field.x)-(field.w/2+18))
      const dy=Math.max(0,Math.abs(py-field.y)-(field.h/2+18))
      if(dx===0&&dy===0)penalty+=6000
      else if(dx<24&&dy<24)penalty+=(24-Math.max(dx,dy))*40
    }
  }
  return penalty
}
function curvedRoad([from,to],i){
  const a=mapLocation(from),b=mapLocation(to),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1
  const nx=-dy/length,ny=dx/length,sign=i%2?1:-1
  const natural=Math.min(length*.12,38+(i*37)%58)
  const minX=Math.min(a.x,b.x)-240,maxX=Math.max(a.x,b.x)+240,minY=Math.min(a.y,b.y)-240,maxY=Math.max(a.y,b.y)+240
  const nearSites=OCCUPIABLE_SITES.filter(s=>s.id!==from&&s.id!==to&&s.x>=minX&&s.x<=maxX&&s.y>=minY&&s.y<=maxY)
  const nearFields=MAP_FIELDS.filter(f=>f.x>=minX&&f.x<=maxX&&f.y>=minY&&f.y<=maxY)
  const makeControls=(b1,b2)=>[a.x+dx*.33+nx*b1,a.y+dy*.33+ny*b1,a.x+dx*.67+nx*b2,a.y+dy*.67+ny*b2]
  const candidates=[
    [natural*sign,natural*.85*sign,0],
    [natural*.65*sign,-natural*.55*sign,15],
    [-natural*sign,-natural*.85*sign,25],
    [0,0,60],
    [Math.min(length*.18,125)*sign,Math.min(length*.16,115)*sign,120],
    [-Math.min(length*.18,125)*sign,-Math.min(length*.16,115)*sign,130],
    [Math.min(length*.24,175)*sign,Math.min(length*.22,165)*sign,260],
    [-Math.min(length*.24,175)*sign,-Math.min(length*.22,165)*sign,270],
  ]
  let best=makeControls(natural*sign,natural*.85*sign),bestScore=Infinity
  for(const [b1,b2,bias] of candidates){
    const controls=makeControls(b1,b2)
    const score=roadCurvePenalty(a,b,controls,from,to,nearSites,nearFields)+bias
    if(score<bestScore){bestScore=score;best=controls}
  }
  return {from,to,tier:roadTier(a,b),controls:best}
}
export const MAP_ROADS=LAYOUT_CORE_ROADS.map(curvedRoad)
const roadKey=(from,to)=>[from,to].sort().join('|')
const coreRoadKeys=new Set(MAP_ROADS.map(road=>roadKey(road.from,road.to)))
export const MAP_REGION_ROADS=[...LAYOUT_REGION_ROADS,...OUTER_ROADS].map(curvedRoad).filter(road=>!coreRoadKeys.has(roadKey(road.from,road.to)))
// 图标与地形保持相同比例，缩小时不再维持固定屏幕尺寸。
export const mapMarkerScale=camera=>camera.zoom/REGION_ZOOM
export const MIN_ZOOM=Math.min(MAP_VIEW.w/MAP_SIZE.w,MAP_VIEW.h/MAP_SIZE.h)
export const MAX_ZOOM=2
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
const cameraView=camera=>camera.view||MAP_VIEW
const fitZoom=view=>Math.min(view.w/MAP_SIZE.w,view.h/MAP_SIZE.h)
function viewCenter(camera){
  const view=cameraView(camera)
  return {x:view.x+view.w/2,y:view.y+view.h/2}
}
export function constrainCamera(camera){
  const view=cameraView(camera)
  camera.zoom=clamp(camera.zoom,fitZoom(view),MAX_ZOOM)
  for(const [axis,dimension] of [['x','w'],['y','h']]){
    const half=view[dimension]/camera.zoom/2,size=MAP_SIZE[dimension],start=MAP_BOUNDS[axis]
    camera[axis]=half>=size/2?start+size/2:clamp(camera[axis],start+half,start+size-half)
  }
  return camera
}
export function createCamera(site=MAP_BASE){return constrainCamera({x:site.x,y:site.y,zoom:REGION_ZOOM})}
export function mapToScreen(camera,p){const center=viewCenter(camera);return {x:center.x+(p.x-camera.x)*camera.zoom,y:center.y+(p.y-camera.y)*camera.zoom}}
export function screenToMap(camera,p){const center=viewCenter(camera);return {x:camera.x+(p.x-center.x)/camera.zoom,y:camera.y+(p.y-center.y)/camera.zoom}}
export function anchorCamera(camera,zoom,world,screen){
  const center=viewCenter(camera)
  camera.zoom=clamp(zoom,fitZoom(cameraView(camera)),MAX_ZOOM)
  camera.x=world.x-(screen.x-center.x)/camera.zoom
  camera.y=world.y-(screen.y-center.y)/camera.zoom
  return constrainCamera(camera)
}
export function zoomCamera(camera,factor,screen=viewCenter(camera)){return anchorCamera(camera,camera.zoom*factor,screenToMap(camera,screen),screen)}
export function panCamera(camera,dx,dy){camera.x-=dx/camera.zoom;camera.y-=dy/camera.zoom;return constrainCamera(camera)}
export function fitCamera(camera){return Object.assign(camera,{x:MAP_BOUNDS.x+MAP_SIZE.w/2,y:MAP_BOUNDS.y+MAP_SIZE.h/2,zoom:fitZoom(cameraView(camera))})}
export function focusCamera(camera,site){return constrainCamera(Object.assign(camera,{x:site.x,y:site.y,zoom:Math.max(.65,camera.zoom)}))}
