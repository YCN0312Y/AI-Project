// 据点战场共用同一套工事坐标。实体轮廓用于挡弹，外沿用于贴靠减伤。
// 单位紧贴掩体时受到的射击伤害降低（对敌我双方一致），玩家可把部队点到掩体旁再交战。
const BASE_COVER_IDS=['sandbag','crate','rock','wall','bush']
export const COVER_TYPES=[
  {id:'sandbag',name:'沙袋工事',w:52,h:20,reduction:.35},
  {id:'crate',name:'木箱堆',w:36,h:28,reduction:.30},
  {id:'rock',name:'石堆',w:44,h:30,reduction:.35},
  {id:'wall',name:'残墙',w:64,h:16,reduction:.40},
  {id:'bush',name:'灌丛',w:46,h:26,reduction:.25},
  // 村庄专属掩体
  {id:'house',name:'土屋农舍',w:54,h:32,reduction:.40},
  {id:'haystack',name:'打谷草垛',w:44,h:30,reduction:.25},
  {id:'fence',name:'木篱笆',w:54,h:16,reduction:.25},
  // 树林专属掩体
  {id:'tree',name:'粗壮树干',w:44,h:40,reduction:.35},
  {id:'log',name:'倒木掩体',w:62,h:20,reduction:.35},
  {id:'stump',name:'老树桩',w:38,h:28,reduction:.30},
  // 山地专属掩体
  {id:'boulder',name:'山体巨岩',w:54,h:36,reduction:.45},
  {id:'ridge',name:'山脊土坎',w:64,h:22,reduction:.40},
  // 河流专属掩体
  {id:'reeds',name:'芦苇荡',w:50,h:30,reduction:.25},
  {id:'boat',name:'翻扣木船',w:62,h:24,reduction:.35},
  // 城池专属掩体
  {id:'bunker',name:'砖石碉堡',w:56,h:34,reduction:.45},
  {id:'barricade',name:'街垒路障',w:62,h:24,reduction:.40},
]
export const TERRAIN_COVER_TYPES={
  village:['house','crate','haystack','fence','wall'],
  forest:['tree','log','stump','bush'],
  mountain:['boulder','rock','ridge','bush'],
  river:['reeds','boat','sandbag','rock'],
  city:['bunker','barricade','wall','sandbag','crate'],
  plains:['ridge','rock','bush','fence','haystack'],
  suburb:['house','wall','sandbag','barricade','bunker','tree','bush'],
}
const COVER_BY_ID=new Map(COVER_TYPES.map(type=>[type.id,type]))
// 掩体全部布置在中场；x 上限 745 保证矩形与贴靠判定不伸进两侧测试/部署区。
// 掩体避开中线走廊（y≈405）和两侧部署区，沿上下两条带分布。
export const COVER_ZONE={minX:510,maxX:745,minY:200,maxY:580,bands:[[200,325],[478,580]],count:7,minGap:60,pad:14}
function seeded(seed){
  let state=2166136261
  for(const ch of String(seed)){state^=ch.codePointAt(0);state=Math.imul(state,16777619)>>>0}
  return()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}
}
// 3400 × 1700 据点战场。地标压住路口，次要工事按据点种子微调。
// [种类, 中心横坐标, 中心纵坐标, 宽, 高, 地标名] 同时供绘制和交战判定使用。
const FIELD_POSITIONS={
  village:[
    ['house',1040,475,330,236,'西厢院'],['house',1640,400,414,260,'祠堂'],
    ['house',2250,505,332,228,'东大院'],['house',1170,1180,350,240,'粮仓'],
    ['house',2110,1240,360,250,'南院'],['house',2550,990,228,156],
    ['wall',850,797,164,45],['wall',1420,723,174,48],['wall',1930,1025,160,46],
    ['wall',2450,698,170,46],['wall',1690,1150,205,46],
    ['crate',1210,872,110,80],['crate',1850,640,110,80],['crate',2220,850,110,80],
    ['haystack',665,417,166,112],['haystack',760,1200,170,122],['haystack',1500,1400,160,110],
    ['haystack',2660,445,180,112],['haystack',2590,1320,174,112],
    ['fence',1270,242,182,52],['fence',2040,230,170,52],['fence',960,1435,195,52]
  ],
  forest:[
    ['tree',860,520,215,175,'西林哨'],['tree',2400,1120,210,178,'东林哨'],
    ['tree',1660,1240,258,194,'古树林'],['tree',2000,400,214,170],['tree',1210,850,196,164],
    ['log',1700,790,252,108,'伐木场'],['log',1140,1250,200,88],['log',2300,585,196,86],
    ['log',2600,853,185,92],['log',805,976,185,88],['log',1410,495,180,86],
    ['stump',1490,974,116,97],['stump',2220,803,130,116],['stump',1080,368,124,96],
    ['stump',2690,1240,136,96],['stump',2230,1390,130,106],
    ['bush',650,1290,178,100],['bush',2660,405,182,106],['bush',1570,285,194,106],
    ['bush',2110,1232,190,122],['bush',1105,625,152,90],['bush',2015,670,158,95]
  ],
  mountain:[
    ['boulder',997,485,298,178,'鹰嘴岩'],['boulder',2260,1190,318,200,'断崖'],
    ['boulder',1500,1080,240,167],['boulder',1920,520,236,154],['boulder',2590,690,214,150],
    ['boulder',915,1220,240,168],['ridge',1690,808,252,91,'山口哨卡'],
    ['ridge',1290,655,190,74],['ridge',2090,948,190,80],['ridge',2260,395,202,80,'北坡石垒'],
    ['ridge',1270,1350,208,80,'南坡石垒'],['ridge',815,855,184,74],
    ['rock',1140,995,132,96],['rock',1855,1190,148,100],['rock',2460,963,152,102],
    ['rock',1550,470,150,90],['rock',2670,1280,146,100],['rock',670,594,144,96],
    ['bush',720,1420,165,95],['bush',2020,1430,174,98],['bush',1370,310,152,90],['bush',2680,355,174,90]
  ],
  river:[
    ['sandbag',1410,385,166,78,'北桥西哨'],['sandbag',1990,380,166,78],
    ['sandbag',1410,945,172,76],['sandbag',1990,790,172,76,'石桥东哨'],
    ['sandbag',1390,1340,178,78],['sandbag',2000,1350,176,76],
    ['boat',1450,640,208,84,'旧渡口'],['boat',1960,1090,196,86,'渔埠'],
    ['boat',1150,1150,170,80],['boat',2170,565,180,86],
    ['reeds',1470,184,170,116],['reeds',1920,590,168,108],['reeds',1470,1140,160,110],
    ['reeds',1910,1540,166,115],['reeds',885,610,185,106],['reeds',2510,1120,184,100],
    ['rock',990,900,174,116],['rock',2340,872,165,115],['rock',1010,1400,172,114],
    ['rock',2400,285,174,112],['rock',2700,620,152,110],['rock',770,1130,154,108]
  ],
  plains:[
    ['ridge',1180,620,210,78,'土坡高地'],['rock',1920,1090,156,104,'路旁石堆'],
    ['haystack',1340,1160,166,108,'田埂草垛'],['fence',2180,610,182,52,'道口木栅']
  ],
  suburb:[
    ['house',1120,520,248,168,'城外客栈'],['house',2280,1180,242,166,'关厢民居'],
    ['barricade',1440,1060,174,56,'废弃路障'],['sandbag',2020,620,174,74,'旧沙袋阵'],
    ['wall',1640,560,178,48,'城郊残壁']
  ]
}
// 共用桥面边界，避免画面和寻路各用一套坐标。
export const RIVER_BRIDGES=[[336,438],[818,926],[1292,1394]]
// 没有盾牌的固定建筑也挡路、挡弹，但不额外提供贴靠减伤。
export const FIELD_STRUCTURES={
  village:[{x:1700,y:804,w:124,h:168}],
  forest:[[1510,668],[1820,647],[1740,966]].map(([x,y])=>({x,y,w:138,h:84})),
  river:[[1190,690],[1230,545],[2034,1220],[2210,1130]].map(([x,y])=>({x,y,w:122,h:82})),
  mountain:[{x:1690,y:748,w:125,h:78}],
  plains:[],
  suburb:[]
}
const randRange=(r,min,max)=>min+r()*(max-min)
const randInt=(r,min,max)=>Math.round(randRange(r,min,max))
const pickOne=(r,arr)=>arr[Math.floor(r()*arr.length)]
const shuffle=(r,arr)=>{
  const out=[...arr]
  for(let i=out.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
  return out
}
const layoutCache=new Map()

// 精确采样与 atlas.js track() 相同的二次贝塞尔平滑道路中心线，供所有地形的建筑、掩体、农田与背景树木统一避让。
export function sampleTrackPoints(points,stepLen=28){
  if(!points||points.length<2)return points||[]
  const out=[points[0]]
  let [cx,cy]=points[0]
  const pushSeg=(ax,ay,bx,by)=>{
    const len=Math.hypot(bx-ax,by-ay),steps=Math.max(1,Math.ceil(len/stepLen))
    for(let k=1;k<=steps;k++)out.push([ax+(bx-ax)*k/steps,ay+(by-ay)*k/steps])
  }
  const pushQuad=(x0,y0,qx,qy,x2,y2)=>{
    const approx=Math.hypot(qx-x0,qy-y0)+Math.hypot(x2-qx,y2-qy)
    const steps=Math.max(2,Math.ceil(approx/stepLen))
    for(let k=1;k<=steps;k++){
      const t=k/steps,u=1-t
      out.push([u*u*x0+2*u*t*qx+t*t*x2,u*u*y0+2*u*t*qy+t*t*y2])
    }
  }
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i],[a,b]=points[i+1],mx=(x+a)/2,my=(y+b)/2
    pushQuad(cx,cy,x,y,mx,my)
    cx=mx;cy=my
  }
  const last=points[points.length-1]
  pushSeg(cx,cy,last[0],last[1])
  return out
}
export function buildRoadSamples(roads){
  return (roads||[]).map(road=>({w:road.w,pts:sampleTrackPoints(road.pts,28)}))
}
export function boxHitsRoadSamples(x1,y1,x2,y2,roadSamples,extra=14){
  for(const road of roadSamples){
    const r=road.w*.68+extra,r2=r*r
    for(const [rx,ry] of road.pts){
      const dx=rx<x1?x1-rx:rx>x2?rx-x2:0
      const dy=ry<y1?y1-ry:ry>y2?ry-y2:0
      if(dx*dx+dy*dy<r2)return true
    }
  }
  return false
}
export function rectHitsRoadSamples(x,y,w,h,roadSamples,extra=16){
  return boxHitsRoadSamples(x-w/2,y-h/2,x+w/2,y+h/2,roadSamples,extra)
}
export function pointInPaddy(px,py,paddy,pad=16){
  const [x,y,w,h,angle]=paddy
  const dx=px-x,dy=py-y,ca=Math.cos(-angle),sa=Math.sin(-angle)
  const lx=dx*ca-dy*sa,ly=dx*sa+dy*ca
  return lx>=-pad&&lx<=w+pad&&ly>=-pad&&ly<=h+pad
}
function paddyCorners(paddy){
  const [x,y,w,h,angle]=paddy,ca=Math.cos(angle),sa=Math.sin(angle)
  return [[x,y],[x+w*ca,y+w*sa],[x-h*sa,y+h*ca],[x+w*ca-h*sa,y+w*sa+h*ca]]
}
export function boxHitsPaddy(x1,y1,x2,y2,paddy,pad=16){
  const mx=(x1+x2)/2,my=(y1+y2)/2
  const probes=[[x1,y1],[x2,y1],[x1,y2],[x2,y2],[mx,my],[mx,y1],[mx,y2],[x1,my],[x2,my]]
  for(const [px,py] of probes)if(pointInPaddy(px,py,paddy,pad))return true
  for(const [cx,cy] of paddyCorners(paddy)){
    if(cx>=x1-pad&&cx<=x2+pad&&cy>=y1-pad&&cy<=y2+pad)return true
  }
  return false
}
function paddyHitsRoadSamples(paddy,roadSamples,extra=16){
  for(const road of roadSamples){
    const pad=road.w*.68+extra
    for(const [rx,ry] of road.pts)if(pointInPaddy(rx,ry,paddy,pad))return true
  }
  return false
}
function paddiesOverlap(a,b,pad=24){
  for(const [cx,cy] of paddyCorners(a))if(pointInPaddy(cx,cy,b,pad))return true
  for(const [cx,cy] of paddyCorners(b))if(pointInPaddy(cx,cy,a,pad))return true
  const ca=paddyCorners(a),cb=paddyCorners(b)
  const amx=(ca[0][0]+ca[3][0])/2,amy=(ca[0][1]+ca[3][1])/2
  const bmx=(cb[0][0]+cb[3][0])/2,bmy=(cb[0][1]+cb[3][1])/2
  return pointInPaddy(amx,amy,b,pad)||pointInPaddy(bmx,bmy,a,pad)
}
function rectHitsEllipse(x,y,w,h,ex,ey,rx,ry){
  const nx=Math.max(x-w/2,Math.min(ex,x+w/2))
  const ny=Math.max(y-h/2,Math.min(ey,y+h/2))
  const dx=(nx-ex)/rx,dy=(ny-ey)/ry
  return dx*dx+dy*dy<1
}

// 真正的全场景程序化随机据点生成器：先生成道路/河道与核心地貌，再放置建筑、掩体、农田与背景林石，严格零重叠。
export function fieldLayoutFor(terrain,seed='field'){
  const key=`${terrain}:${seed}`
  if(layoutCache.has(key))return layoutCache.get(key)
  const r=seeded(key+':proc-v3')
  const flipX=r()>.5,flipY=r()>.5
  const variant={seed:String(seed),flipX,flipY,shiftY:0,noiseOffset:Math.floor(r()*10000)}
  let layout

  if(terrain==='village'){
    // 1) 先生成村心老井广场与蜿蜒村道，确保后续全部房屋、掩体、农田与树丛严格避开道路与广场
    const wellX=randInt(r,1320,2080),wellY=randInt(r,560,1140)
    const structures=[{x:wellX,y:wellY,w:124,h:168}]
    const entryY=randInt(r,580,1120),exitY=randInt(r,580,1120)
    const northLoop=wellY>850
    const sideY1=northLoop?randInt(r,300,520):randInt(r,1180,1400)
    const sideY2=northLoop?randInt(r,280,500):randInt(r,1200,1420)
    const roads=[
      {w:84,pts:[[-40,entryY],[440,randInt(r,680,1020)],[Math.round((440+wellX)/2),randInt(r,wellY-130,wellY+130)],[wellX,wellY+36],[Math.round((wellX+2940)/2),randInt(r,wellY-130,wellY+130)],[2960,randInt(r,680,1020)],[3450,exitY]]},
      {w:48,pts:[[randInt(r,1200,2200),-40],[wellX+randInt(r,-120,120),Math.max(250,wellY-330)],[wellX,wellY+36],[wellX+randInt(r,-140,140),Math.min(1450,wellY+330)],[randInt(r,1200,2200),1740]]},
      {w:40,pts:[[340,randInt(r,720,980)],[randInt(r,780,1180),sideY1],[randInt(r,1460,1980),sideY2],[randInt(r,2280,2760),sideY1],[3100,randInt(r,700,1000)]]},
    ]
    const roadSamples=buildRoadSamples(roads)
    const placed=[]
    const hitsWell=(x,y,w,h,extra=18)=>
      rectHitsEllipse(x,y,w,h,wellX,wellY+38,200+extra,154+extra)||
      (Math.abs(x-wellX)<(w+124)/2+extra+20&&Math.abs(y-wellY)<(h+168)/2+extra+20)
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      const edge=dense?100:160
      if(x-w/2<600||x+w/2>2800||y-h/2<edge||y+h/2>1700-edge)return true
      if(hitsWell(x,y,w,h,pad+extra))return true
      if(rectHitsRoadSamples(x,y,w,h,roadSamples,16))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    // 同一局使用固定村庄等级，不随实时人口、驻军或攻守方改变。
    const size=String(seed).match(/^village:(small|medium|large):/)?.[1]
    const houseCount=size==='small'?randInt(r,6,10):size==='medium'?randInt(r,12,20):size==='large'?randInt(r,22,35):12
    const dense=size==='large'
    const pattern=Math.floor(r()*4)
    const sampleHouseZone=()=>{
      if(pattern===0)return [randInt(r,720,2680),randInt(r,240,1460)]
      if(pattern===1){
        const t=r(),x=Math.round(740+t*1920),baseY=flipY?1320-t*940:380+t*940
        return [x,Math.max(240,Math.min(1460,Math.round(baseY+(r()*2-1)*380)))]
      }
      if(pattern===2){
        const east=r()>.48
        return [east?randInt(r,1760,2680):randInt(r,720,1560),randInt(r,240,1460)]
      }
      const angle=r()*Math.PI*2,dist=randRange(r,280,860)
      return [Math.max(720,Math.min(2680,Math.round(wellX+Math.cos(angle)*dist))),
        Math.max(240,Math.min(1460,Math.round(wellY+Math.sin(angle)*dist*.74)))]
    }
    const namedHouses=shuffle(r,[
      ['祠堂',344,218],['粮仓',304,204],['东大院',288,198],['西厢院',288,198],['南院',296,202]
    ]).slice(0,size==='small'?2:5)
    // 先挑选符合聚落形状的地块，再尝试全村空位。密集村落保留房屋间的通行间隙。
    const placeHouse=(name,label,w,h)=>{
      for(let attempt=0;attempt<240;attempt++){
        const [x,y]=attempt<100?sampleHouseZone():[randInt(r,600+w/2,2800-w/2),randInt(r,100+h/2,1600-h/2)]
        if(overlaps(x,y,w,h,20,attempt<100?14:5))continue
        addCover('house',name,label,x,y,w,h)
        return true
      }
      for(let y=100+h/2;y<=1600-h/2;y+=32)for(let x=600+w/2;x<=2800-w/2;x+=32){
        if(overlaps(x,y,w,h,20,3))continue
        addCover('house',name,label,x,y,w,h)
        return true
      }
      return false
    }
    for(const [label,w,h] of namedHouses)placeHouse(label,label,w,h)
    const folkNames=['民居','农舍','青瓦房','乡绅宅','村东院','村西屋','老宅','杂院']
    for(let i=0,remaining=houseCount-placed.length;i<remaining;i++){
      const name=folkNames[i%folkNames.length]
      const w=dense?randInt(r,144,178):randInt(r,184,226),h=dense?randInt(r,100,122):randInt(r,126,154)
      if(!placeHouse(name,undefined,w,h))placeHouse(name,undefined,130,92)
    }
    const coverCount=placed.length+12
    const requiredSec=[['wall',164,46],['wall',170,46],['haystack',156,106],['crate',108,78],['fence',172,50]]
    const secPool=[['wall',164,46],['haystack',156,106],['crate',108,78],['fence',172,50]]
    const secSpecs=[...requiredSec,...Array.from({length:12},()=>pickOne(r,secPool))]
    for(const [type,w,h] of secSpecs){
      if(placed.length>=coverCount)break
      let ok=false
      for(let attempt=0;attempt<280;attempt++){
        const x=randInt(r,640,2760),y=randInt(r,190,1510)
        if(overlaps(x,y,w,h,20,attempt<220?14:4))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);ok=true;break
      }
      if(!ok&&placed.length<coverCount-2){
        const spec=COVER_BY_ID.get(type)
        for(let gx=660;gx<=2740&&!ok;gx+=55)for(let gy=200;gy<=1500&&!ok;gy+=55){
          if(!overlaps(gx,gy,w,h,20,2)){addCover(type,spec.name,undefined,gx,gy,w,h);ok=true}
        }
      }
    }
    // 3) 程序化农田：严格避开村道、老井广场与所有房屋掩体（按旋转后真实轮廓判定）
    const paddies=[]
    const paddyClear=p=>{
      if(pointInPaddy(wellX,wellY+38,p,215))return false
      if(paddyHitsRoadSamples(p,roadSamples,20))return false
      if(placed.some(c=>boxHitsPaddy(c.x-c.w/2,c.y-c.h/2,c.x+c.w/2,c.y+c.h/2,p,32)))return false
      if(paddies.some(q=>paddiesOverlap(p,q,26)))return false
      return true
    }
    const fieldCount=size==='small'?16:dense?7:12
    for(let attempt=0;attempt<560&&paddies.length<fieldCount;attempt++){
      const pw=randInt(r,300,520),ph=randInt(r,180,320)
      const px=randInt(r,30,3370-pw),py=randInt(r,30,1670-ph)
      const p=[px,py,pw,ph,Number(((r()*2-1)*.16).toFixed(3)),ph>260?3:2]
      if(!paddyClear(p))continue
      paddies.push(p)
    }
    // 4) 村树丛中心严格避开村道、广场、农田与掩体（绘制时每棵树还会逐棵检测）
    const copses=[]
    for(let attempt=0;attempt<280&&copses.length<16;attempt++){
      const tx=randInt(r,140,3260),ty=randInt(r,120,1580)
      const rx=randInt(r,56,82),ry=randInt(r,42,62)
      if(rectHitsEllipse(tx,ty,rx*2+80,ry*2+80,wellX,wellY+38,215,168))continue
      if(rectHitsRoadSamples(tx,ty,rx*2+70,ry*2+70,roadSamples,18))continue
      if(placed.some(c=>Math.abs(tx-c.x)<c.w/2+rx+56&&Math.abs(ty-c.y)<c.h/2+ry+56))continue
      if(paddies.some(p=>boxHitsPaddy(tx-rx-48,ty-ry-48,tx+rx+48,ty+ry+48,p,20)))continue
      if(copses.some(([ox,oy])=>Math.hypot(tx-ox,ty-oy)<210))continue
      copses.push([tx,ty,rx,ry,randInt(r,5,7),randInt(r,68,86)])
    }
    layout={terrain,variant,covers:placed,structures,bridges:null,village:{wellX,wellY,roads,paddies,copses}}
  }else if(terrain==='forest'){
    // 1) 先生成林间空地与三条林道，保证所有木屋、原木、树桩、哨塔与背景松林均不压路、不互叠
    const clearX=randInt(r,1400,2000),clearY=randInt(r,620,1080)
    const roads=[
      {w:70,pts:[[-60,randInt(r,560,1120)],[540,randInt(r,640,1060)],[Math.round((540+clearX)/2),randInt(r,520,1180)],[clearX,clearY],[Math.round((clearX+2860)/2),randInt(r,520,1180)],[3500,randInt(r,560,1120)]]},
      {w:42,pts:[[380,randInt(r,720,1040)],[randInt(r,840,1240),randInt(r,1020,1340)],[clearX,clearY],[randInt(r,2160,2600),randInt(r,360,680)],[3060,randInt(r,660,1000)]]},
      {w:36,pts:[[randInt(r,1140,2240),20],[clearX+randInt(r,-160,160),Math.max(280,clearY-320)],[clearX,clearY],[clearX+randInt(r,-160,160),Math.min(1420,clearY+320)],[randInt(r,1140,2240),1760]]},
    ]
    const roadSamples=buildRoadSamples(roads)
    const hitsClearing=(x,y,w,h,extra=18)=>rectHitsEllipse(x,y,w,h,clearX,clearY,246+extra,188+extra)
    // 2) 在林间空地外沿无路空隙中安放 3 座伐木小屋
    const structures=[]
    for(let i=0;i<3;i++){
      const baseAngle=(i*2*Math.PI)/3+randRange(r,-.45,.45)
      for(let a=0;a<220;a++){
        const ang=baseAngle+(a===0?0:(a%2?1:-1)*Math.ceil(a/2)*.07)
        const dist=295+(a%5)*22
        const sx=Math.round(clearX+Math.cos(ang)*dist*1.12),sy=Math.round(clearY+Math.sin(ang)*dist*.88)
        if(sx<660||sx>2740||sy<210||sy>1490)continue
        if(hitsClearing(sx,sy,138,84,14))continue
        if(rectHitsRoadSamples(sx,sy,138,84,roadSamples,20))continue
        if(structures.some(s=>Math.abs(sx-s.x)<180&&Math.abs(sy-s.y)<130))continue
        structures.push({x:sx,y:sy,w:138,h:84});break
      }
    }
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=18)=>{
      if(x-w/2<600||x+w/2>2820||y-h/2<160||y+h/2>1540)return true
      if(hitsClearing(x,y,w,h,20))return true
      if(rectHitsRoadSamples(x,y,w,h,roadSamples,18))return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    // 3) 核心地标：伐木场贴近林间空地外沿（绝不压路或压空地），其余三大地标随机排布
    const forestLandmarks=[
      ['log','伐木场',244,102,clearX,clearY,true],
      ['tree','西林哨',208,172,randInt(r,780,1420),randInt(r,260,1440),false],
      ['tree','东林哨',208,172,randInt(r,1980,2640),randInt(r,260,1440),false],
      ['tree','古树林',242,184,randInt(r,1020,2380),randInt(r,260,1440),false],
    ]
    for(const [type,label,w,h,gx,gy,nearClear] of forestLandmarks){
      let ok=false
      for(let a=0;a<320;a++){
        let x,y
        if(nearClear&&a<160){
          const ang=r()*Math.PI*2,dist=randRange(r,310,560)
          x=Math.max(700,Math.min(2700,Math.round(clearX+Math.cos(ang)*dist)))
          y=Math.max(240,Math.min(1460,Math.round(clearY+Math.sin(ang)*dist*.82)))
        }else if(a<120){
          x=Math.max(700,Math.min(2700,gx+randInt(r,-260,260)))
          y=Math.max(240,Math.min(1460,gy+randInt(r,-220,220)))
        }else{
          x=randInt(r,700,2700);y=randInt(r,240,1460)
        }
        if(overlaps(x,y,w,h,20,a<240?18:8))continue
        addCover(type,label,label,x,y,w,h);ok=true;break
      }
      if(!ok){
        for(let sx=720;sx<=2680&&!ok;sx+=55)for(let sy=240;sy<=1460&&!ok;sy+=55){
          if(!overlaps(sx,sy,w,h,20,6)){addCover(type,label,label,sx,sy,w,h);ok=true}
        }
      }
    }
    const pool=[['tree',192,160],['log',184,84],['stump',122,96],['bush',170,98]]
    const required=[['log',186,84],['tree',192,160],['stump',122,96],['bush',170,98]]
    const extras=[...required,...Array.from({length:18},()=>pickOne(r,pool))]
    for(const [type,w,h] of extras){
      if(placed.length>=23)break
      let ok=false
      for(let a=0;a<280;a++){
        const x=randInt(r,640,2760),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,a<220?14:4))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);ok=true;break
      }
      if(!ok&&placed.length<22){
        const spec=COVER_BY_ID.get(type)
        for(let gx=660;gx<=2740&&!ok;gx+=55)for(let gy=200;gy<=1500&&!ok;gy+=55){
          if(!overlaps(gx,gy,w,h,20,2)){addCover(type,spec.name,undefined,gx,gy,w,h);ok=true}
        }
      }
    }
    // 4) 背景林带（绘制时每棵松树还会逐棵剔除压到道路、空地、木屋与任何掩体的个体）
    const groves=[]
    for(let a=0;a<200&&groves.length<12;a++){
      const gx=randInt(r,220,3180),gy=randInt(r,240,1460)
      if(Math.hypot(gx-clearX,gy-clearY)<360)continue
      if(groves.some(([ox,oy])=>Math.hypot(gx-ox,gy-oy)<380))continue
      groves.push([gx,gy,randInt(r,180,360),randInt(r,120,200)])
    }
    layout={terrain,variant,covers:placed,structures,bridges:null,forest:{clearX,clearY,roads,groves}}
  }else if(terrain==='mountain'){
    // 1) 先生成山口与三条迂回山道，确保山口哨卡、石垒、巨岩与背景山石绝不压路或互叠
    const passX=randInt(r,1400,2000),passY=randInt(r,620,1080)
    const roads=[
      {w:78,pts:[[-50,randInt(r,660,1040)],[440,randInt(r,720,1040)],[Math.round((440+passX)/2),randInt(r,640,1060)],[passX,passY],[Math.round((passX+2920)/2),randInt(r,640,1060)],[3470,randInt(r,640,1060)]]},
      {w:38,pts:[[425,randInt(r,760,1020)],[randInt(r,820,1220),randInt(r,380,640)],[passX,Math.max(280,passY-340)],[randInt(r,2220,2660),randInt(r,380,660)],[3020,randInt(r,720,980)]]},
      {w:40,pts:[[415,randInt(r,780,1040)],[randInt(r,820,1220),randInt(r,1060,1320)],[passX,Math.min(1420,passY+340)],[randInt(r,2220,2660),randInt(r,1040,1320)],[3040,randInt(r,720,980)]]},
    ]
    const roadSamples=buildRoadSamples(roads)
    // 山口哨卡紧靠山口主路一侧安放，且哨卡石垒与上方哨亭屋顶均不压路
    let cpX=passX,cpY=passY-140,cpOk=false
    for(const dy of [-135,155,-165,185,-195,215]){
      for(const dx of [0,-80,80,-160,160]){
        const tx=Math.max(760,Math.min(2640,passX+dx)),ty=Math.max(300,Math.min(1440,passY+dy))
        if(rectHitsRoadSamples(tx,ty,252,91,roadSamples,16))continue
        if(rectHitsRoadSamples(tx,ty-60,125,78,roadSamples,16))continue
        cpX=tx;cpY=ty;cpOk=true;break
      }
      if(cpOk)break
    }
    if(!cpOk){
      for(let sx=900;sx<=2500&&!cpOk;sx+=60)for(let sy=300;sy<=1420&&!cpOk;sy+=60){
        if(!rectHitsRoadSamples(sx,sy,252,91,roadSamples,14)&&!rectHitsRoadSamples(sx,sy-60,125,78,roadSamples,14)){
          cpX=sx;cpY=sy;cpOk=true
        }
      }
    }
    const structures=[{x:cpX,y:cpY-60,w:125,h:78}]
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<600||x+w/2>2820||y-h/2<160||y+h/2>1540)return true
      if(rectHitsRoadSamples(x,y,w,h,roadSamples,16))return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    addCover('ridge','山口哨卡','山口哨卡',cpX,cpY,252,91)
    const mtnLandmarks=[
      ['boulder','鹰嘴岩',274,168],['boulder','断崖',288,182],
      ['ridge','北坡石垒',198,78],['ridge','南坡石垒',202,78],
    ]
    for(const [type,label,w,h] of mtnLandmarks){
      let ok=false
      for(let a=0;a<280;a++){
        const x=randInt(r,720,2660),y=label.startsWith('北')?randInt(r,240,620):label.startsWith('南')?randInt(r,1080,1460):randInt(r,260,1440)
        if(overlaps(x,y,w,h,20,a<220?16:8))continue
        addCover(type,label,label,x,y,w,h);ok=true;break
      }
      if(!ok){
        for(let sx=720;sx<=2680&&!ok;sx+=55)for(let sy=240;sy<=1460&&!ok;sy+=55){
          if(!overlaps(sx,sy,w,h,20,6)){addCover(type,label,label,sx,sy,w,h);ok=true}
        }
      }
    }
    const pool=[['boulder',216,146],['ridge',184,74],['rock',142,94],['bush',158,90]]
    const required=[['boulder',218,148],['ridge',184,74],['rock',142,94],['bush',158,90]]
    for(const [type,w,h] of [...required,...Array.from({length:18},()=>pickOne(r,pool))]){
      if(placed.length>=23)break
      let ok=false
      for(let a=0;a<280;a++){
        const x=randInt(r,640,2760),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,a<220?14:4))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);ok=true;break
      }
      if(!ok&&placed.length<22){
        const spec=COVER_BY_ID.get(type)
        for(let gx=660;gx<=2740&&!ok;gx+=55)for(let gy=200;gy<=1500&&!ok;gy+=55){
          if(!overlaps(gx,gy,w,h,20,2)){addCover(type,spec.name,undefined,gx,gy,w,h);ok=true}
        }
      }
    }
    const ridges=[
      [randInt(r,280,620),randInt(r,80,240),randInt(r,520,700),randInt(r,320,420)],
      [randInt(r,1420,1980),randInt(r,10,110),randInt(r,600,780),randInt(r,240,340)],
      [randInt(r,2680,3080),randInt(r,60,220),randInt(r,560,720),randInt(r,320,410)],
      [randInt(r,280,620),randInt(r,1480,1680),randInt(r,520,700),randInt(r,300,410)],
      [randInt(r,1400,2020),randInt(r,1600,1740),randInt(r,600,780),randInt(r,260,350)],
      [randInt(r,2700,3080),randInt(r,1480,1660),randInt(r,580,780),randInt(r,280,380)],
    ]
    layout={terrain,variant,covers:placed,structures,bridges:null,mountain:{passX,passY,cpX,cpY,ridges,roads}}
  }else if(terrain==='river'){
    // river: 1) 先生成三桥与东西两岸道路，保证屋舍、工事、农田与岸边林地均严格避开河道、桥头与道路
    const b1=randInt(r,270,440),b2=randInt(r,760,920),b3=randInt(r,1240,1400)
    const bridges=[[b1,b1+104],[b2,b2+108],[b3,b3+104]]
    const [m1,m2,m3]=bridges.map(([t,b])=>(t+b)/2)
    const roads=[]
    for(const d of [-1,1]){
      const bank=points=>points.map(([x,y])=>[1700+d*x,y])
      roads.push(
        {w:50,pts:bank([[1240,m2],[820,m1],[520,m1],[0,m1]])},
        {w:54,pts:bank([[1160,m2],[820,m3],[540,m3],[0,m3]])},
        {w:42,pts:bank([[430,-40],[380,m1],[510,m2],[350,m3],[520+d*180,1750]])},
        {w:80,pts:bank([[1760,m2+(d<0?-60:60)],[1240,m2],[860,m2],[540,m2],[0,m2]])}
      )
    }
    const roadSamples=buildRoadSamples(roads)
    const hitsWater=(x,y,w,h,extra=16)=>
      Math.abs(x-1700)<w/2+205+extra||
      (Math.abs(x-1700)<w/2+275+extra&&bridges.some(([bt,bb])=>y+h/2+extra+18>bt&&y-h/2-extra-18<bb))
    const structures=[]
    const hutZones=[
      [1050,1420,440,740],[1050,1420,980,1280],
      [1980,2350,440,740],[1980,2350,980,1280],
    ]
    for(const [x1,x2,y1,y2] of hutZones){
      for(let a=0;a<240;a++){
        const sx=randInt(r,x1,x2),sy=randInt(r,y1,y2)
        if(hitsWater(sx,sy,122,82,16))continue
        if(rectHitsRoadSamples(sx,sy,122,82,roadSamples,18))continue
        if(structures.some(s=>Math.abs(sx-s.x)<180&&Math.abs(sy-s.y)<130))continue
        structures.push({x:sx,y:sy,w:122,h:82});break
      }
    }
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<600||x+w/2>2820||y-h/2<160||y+h/2>1540)return true
      if(hitsWater(x,y,w,h,pad))return true
      if(rectHitsRoadSamples(x,y,w,h,roadSamples,16))return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    const riverLandmarks=[
      ['sandbag','北桥西哨',164,76,1280,Math.max(240,b1-40),true],
      ['sandbag','石桥东哨',168,76,2120,Math.min(1440,b2+180),false],
      ['boat','旧渡口',196,82,1280,Math.round((b1+b2)/2)+50,true],
      ['boat','渔埠',192,84,2120,Math.round((b2+b3)/2)+50,false],
    ]
    for(const [type,label,w,h,gx,gy,westSide] of riverLandmarks){
      let ok=false
      for(let a=0;a<280;a++){
        const x=a<100?Math.max(680,Math.min(2720,gx+randInt(r,-220,220))):westSide?randInt(r,680,1410):randInt(r,1990,2720)
        const y=a<100?Math.max(210,Math.min(1490,gy+randInt(r,-190,190))):randInt(r,210,1490)
        if(overlaps(x,y,w,h,20,a<220?16:6))continue
        addCover(type,label,label,x,y,w,h);ok=true;break
      }
      if(!ok){
        const lo=westSide?680:1990,hi=westSide?1410:2720
        for(let sx=lo;sx<=hi&&!ok;sx+=50)for(let sy=210;sy<=1490&&!ok;sy+=50){
          if(!overlaps(sx,sy,w,h,20,4)){addCover(type,label,label,sx,sy,w,h);ok=true}
        }
      }
    }
    const pool=[['sandbag',156,72],['boat',168,78],['reeds',154,100],['rock',148,100]]
    const required=[['sandbag',156,72],['boat',168,78],['reeds',154,100],['rock',148,100]]
    for(const [type,w,h] of [...required,...Array.from({length:20},()=>pickOne(r,pool))]){
      if(placed.length>=23)break
      let ok=false
      for(let a=0;a<300;a++){
        const west=a%2===0
        const x=west?randInt(r,620,1420):randInt(r,1980,2780),y=randInt(r,185,1515)
        if(overlaps(x,y,w,h,20,a<220?12:4))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);ok=true;break
      }
      if(!ok&&placed.length<22){
        const spec=COVER_BY_ID.get(type)
        for(const [lo,hi] of [[620,1420],[1980,2780]]){
          for(let gx=lo;gx<=hi&&!ok;gx+=45)for(let gy=185;gy<=1515&&!ok;gy+=45){
            if(!overlaps(gx,gy,w,h,20,2)){addCover(type,spec.name,undefined,gx,gy,w,h);ok=true}
          }
        }
      }
    }
    // 2) 河岸农田与林地同样严格避开河道、桥梁、岸路、屋舍与全部掩体
    const paddies=[]
    for(let attempt=0;attempt<360&&paddies.length<6;attempt++){
      const west=attempt%2===0
      const pw=randInt(r,300,480),ph=randInt(r,190,300)
      const px=west?randInt(r,30,1360-pw):randInt(r,2040,3370-pw),py=randInt(r,40,1660-ph)
      const p=[px,py,pw,ph,Number(((r()*2-1)*.12).toFixed(3)),2]
      if(paddyHitsRoadSamples(p,roadSamples,20))continue
      if(placed.some(c=>boxHitsPaddy(c.x-c.w/2,c.y-c.h/2,c.x+c.w/2,c.y+c.h/2,p,32)))continue
      if(structures.some(s=>boxHitsPaddy(s.x-s.w/2,s.y-s.h/2,s.x+s.w/2,s.y+s.h/2,p,32)))continue
      if(paddies.some(q=>paddiesOverlap(p,q,26)))continue
      paddies.push(p)
    }
    const woods=[]
    for(let attempt=0;attempt<280&&woods.length<12;attempt++){
      const west=attempt%2===0
      const wx=west?randInt(r,140,1380):randInt(r,2020,3260),wy=randInt(r,130,1570)
      const rx=randInt(r,120,180),ry=randInt(r,75,110)
      if(hitsWater(wx,wy,rx*2+50,ry*2+50,16))continue
      if(woods.some(([ox,oy])=>Math.hypot(wx-ox,wy-oy)<280))continue
      woods.push([wx,wy,rx,ry])
    }
    const phase=r()*Math.PI*2
    layout={terrain,variant,covers:placed,structures,bridges,river:{phase,bridges,roads,paddies,woods}}
  }else if(terrain==='plains'){
    // 平原遭遇战：东西向乡间主道 + 纵横岔路 + 缓土坡 + 散落石块、草丛、木栅、粮垛，全部严格避开路面且零重叠。
    const mainY=randInt(r,780,920),crossX=randInt(r,1480,1920)
    const roads=[
      {w:92,pts:[[-40,mainY+randInt(r,-70,70)],[760,mainY+randInt(r,-80,80)],[crossX,mainY],[2640,mainY+randInt(r,-80,80)],[3450,mainY+randInt(r,-70,70)]]},
      {w:56,pts:[[crossX+randInt(r,-140,140),-40],[crossX+randInt(r,-70,70),460],[crossX,mainY],[crossX+randInt(r,-70,70),1240],[crossX+randInt(r,-140,140),1740]]},
    ]
    const roadSamples=buildRoadSamples(roads)
    const mounds=[]
    for(let a=0;a<220&&mounds.length<5;a++){
      const mx=randInt(r,520,2880),my=randInt(r,220,1480),rx=randInt(r,150,230),ry=randInt(r,85,135)
      if(boxHitsRoadSamples(mx-rx*.7,my-ry*.7,mx+rx*.7,my+ry*.7,roadSamples,14))continue
      if(mounds.some(([ox,oy,orx,ory])=>Math.hypot(mx-ox,my-oy)<(rx+orx)*.85))continue
      mounds.push([mx,my,rx,ry])
    }
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<540||x+w/2>2860||y-h/2<160||y+h/2>1540)return true
      if(rectHitsRoadSamples(x,y,w,h,roadSamples,18))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    const landmarks=[
      ['ridge','土坡高地',204,76],['rock','路旁石堆',156,104],
      ['haystack','田埂草垛',166,108],['fence','道口木栅',178,50],
    ]
    for(const [type,label,w,h] of landmarks){
      let ok=false
      for(let a=0;a<260;a++){
        const x=randInt(r,680,2720),y=randInt(r,220,1480)
        if(overlaps(x,y,w,h,20,a<180?16:6))continue
        addCover(type,label,label,x,y,w,h);ok=true;break
      }
      if(!ok){
        for(let gx=680;gx<=2720&&!ok;gx+=55)for(let gy=220;gy<=1480&&!ok;gy+=55){
          if(!overlaps(gx,gy,w,h,20,4)){addCover(type,label,label,gx,gy,w,h);ok=true}
        }
      }
    }
    const pool=[['ridge',184,72],['rock',146,98],['bush',166,98],['fence',172,48],['haystack',156,102]]
    const required=[['ridge',184,72],['rock',146,98],['bush',166,98],['fence',172,48],['haystack',156,102]]
    for(const [type,w,h] of [...required,...Array.from({length:18},()=>pickOne(r,pool))]){
      if(placed.length>=22)break
      let ok=false
      for(let a=0;a<280;a++){
        const x=randInt(r,580,2820),y=randInt(r,185,1515)
        if(overlaps(x,y,w,h,20,a<200?14:4))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);ok=true;break
      }
      if(!ok&&placed.length<20){
        const spec=COVER_BY_ID.get(type)
        for(let gx=600;gx<=2800&&!ok;gx+=50)for(let gy=190;gy<=1510&&!ok;gy+=50){
          if(!overlaps(gx,gy,w,h,20,2)){addCover(type,spec.name,undefined,gx,gy,w,h);ok=true}
        }
      }
    }
    const paddies=[]
    for(let a=0;a<420&&paddies.length<7;a++){
      const pw=randInt(r,290,460),ph=randInt(r,175,280)
      const px=randInt(r,40,3360-pw),py=randInt(r,40,1660-ph)
      const p=[px,py,pw,ph,Number(((r()*2-1)*.12).toFixed(3)),2]
      if(paddyHitsRoadSamples(p,roadSamples,20))continue
      if(placed.some(c=>boxHitsPaddy(c.x-c.w/2,c.y-c.h/2,c.x+c.w/2,c.y+c.h/2,p,30)))continue
      if(paddies.some(q=>paddiesOverlap(p,q,26)))continue
      paddies.push(p)
    }
    const copses=[]
    for(let a=0;a<220&&copses.length<9;a++){
      const cx=randInt(r,180,3220),cy=randInt(r,140,1560),rx=randInt(r,110,165),ry=randInt(r,72,108)
      if(copses.some(([ox,oy])=>Math.hypot(cx-ox,cy-oy)<280))continue
      copses.push([cx,cy,rx,ry,randInt(r,7,12),randInt(r,54,76)])
    }
    layout={terrain,variant,covers:placed,structures:[],plains:{roads,mounds,paddies,copses}}
  }else if(terrain==='suburb'){
    // 城郊遭遇战：宽阔官道 + 城外民居 + 废弃工事（路障/沙袋/残壁/碉堡）+ 护城河外围水渠，严格避开路面与水渠且零重叠。
    const moatSide=r()>.5?'north':'south'
    const moatMinY=moatSide==='north'?0:1555,moatMaxY=moatSide==='north'?145:1700
    const mainY=randInt(r,790,910),crossX=randInt(r,1500,1900)
    const roads=[
      {w:106,pts:[[-40,mainY+randInt(r,-40,40)],[920,mainY+randInt(r,-50,50)],[crossX,mainY],[2480,mainY+randInt(r,-50,50)],[3450,mainY+randInt(r,-40,40)]]},
      {w:64,pts:[[crossX+randInt(r,-90,90),-40],[crossX+randInt(r,-45,45),450],[crossX,mainY],[crossX+randInt(r,-45,45),1250],[crossX+randInt(r,-90,90),1740]]},
    ]
    const roadSamples=buildRoadSamples(roads)
    const hitsMoat=(y,h,extra=16)=>y+h/2+extra>moatMinY&&y-h/2-extra<moatMaxY
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<540||x+w/2>2860||y-h/2<165||y+h/2>1535)return true
      if(hitsMoat(y,h,pad+extra))return true
      if(rectHitsRoadSamples(x,y,w,h,roadSamples,20))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    const landmarks=[
      ['house','城外客栈',238,162],['house','关厢民居',224,154],['house','骡马店',218,148],
      ['bunker','废弃碉堡',124,78],['barricade','废弃路障',166,54],['sandbag','旧沙袋阵',168,74],['wall','城郊残壁',174,46],
    ]
    for(const [type,label,w,h] of landmarks){
      let ok=false
      for(let a=0;a<280;a++){
        const x=randInt(r,640,2760),y=randInt(r,220,1480)
        if(overlaps(x,y,w,h,20,a<200?16:5))continue
        addCover(type,label,label,x,y,w,h);ok=true;break
      }
      if(!ok){
        for(let gx=640;gx<=2760&&!ok;gx+=55)for(let gy=220;gy<=1480&&!ok;gy+=55){
          if(!overlaps(gx,gy,w,h,20,4)){addCover(type,label,label,gx,gy,w,h);ok=true}
        }
      }
    }
    const pool=[['house',196,134],['wall',168,46],['sandbag',160,72],['barricade',158,52],['tree',178,146],['bush',158,94]]
    const required=[['house',196,134],['wall',168,46],['sandbag',160,72],['barricade',158,52],['tree',178,146],['bush',158,94]]
    for(const [type,w,h] of [...required,...Array.from({length:16},()=>pickOne(r,pool))]){
      if(placed.length>=22)break
      let ok=false
      for(let a=0;a<280;a++){
        const x=randInt(r,580,2820),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,a<200?14:4))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,type==='house'?'城郊民宅':spec.name,undefined,x,y,w,h);ok=true;break
      }
      if(!ok&&placed.length<20){
        const spec=COVER_BY_ID.get(type)
        for(let gx=600;gx<=2800&&!ok;gx+=50)for(let gy=200;gy<=1500&&!ok;gy+=50){
          if(!overlaps(gx,gy,w,h,20,2)){addCover(type,type==='house'?'城郊民宅':spec.name,undefined,gx,gy,w,h);ok=true}
        }
      }
    }
    const copses=[]
    for(let a=0;a<200&&copses.length<8;a++){
      const cx=randInt(r,180,3220),cy=randInt(r,200,1500),rx=randInt(r,110,165),ry=randInt(r,72,106)
      if(hitsMoat(cy,ry*2,20))continue
      if(copses.some(([ox,oy])=>Math.hypot(cx-ox,cy-oy)<290))continue
      copses.push([cx,cy,rx,ry,randInt(r,8,13),randInt(r,58,82)])
    }
    layout={terrain,variant,covers:placed,structures:[],suburb:{roads,moatSide,crossX,copses}}
  }

  if(layoutCache.size>120)layoutCache.clear()
  layoutCache.set(key,layout)
  return layout
}
export function fieldVariant(seed='field'){
  const r=seeded(String(seed)+':variant')
  return {seed:String(seed),flipX:r()>.5,flipY:r()>.5,shiftY:0,noiseOffset:Math.floor(r()*10000)}
}
export function transformFieldPoint(x,y,variant,arenaW=3400,arenaH=1700){
  if(!variant)return {x,y}
  const nx=variant.flipX?arenaW-x:x
  const ny=Math.max(120,Math.min(arenaH-120,(variant.flipY?arenaH-y:y)+(variant.shiftY||0)))
  return {x:nx,y:ny}
}
export function fieldStructuresFor(terrain,seed){
  if(!seed||!FIELD_POSITIONS[terrain])return FIELD_STRUCTURES[terrain]||[]
  return fieldLayoutFor(terrain,seed).structures
}
export function riverBridgesFor(seed){
  if(!seed)return RIVER_BRIDGES
  return fieldLayoutFor('river',seed).bridges||RIVER_BRIDGES
}
export function makeCovers(seed='campaign',terrain=null,arena=null){
  const pool=(TERRAIN_COVER_TYPES[terrain]||BASE_COVER_IDS).map(id=>COVER_BY_ID.get(id))
  const random=seeded(seed),covers=[]
  if(arena?.expanded){
    if(FIELD_POSITIONS[terrain])return fieldLayoutFor(terrain,seed).covers.map(c=>({...c}))
    const minX=arena.x+460,maxX=arena.x+arena.w-460,minY=arena.y+150,maxY=arena.y+arena.h-150
    const count=22,minGap=165
    for(let guard=0;guard<2800&&covers.length<count;guard++){
      const type=pool[Math.floor(random()*pool.length)]
      const x=Math.round(minX+random()*(maxX-minX))
      const y=Math.round(minY+random()*(maxY-minY))
      if(covers.some(cover=>Math.hypot(cover.x-x,cover.y-y)<minGap))continue
      covers.push({id:`cover-${covers.length+1}`,type:type.id,name:type.name,x,y,w:type.w,h:type.h,reduction:type.reduction})
    }
    return covers
  }
  for(let guard=0;guard<1200&&covers.length<COVER_ZONE.count;guard++){
    const type=pool[Math.floor(random()*pool.length)]
    const x=Math.round(COVER_ZONE.minX+random()*(COVER_ZONE.maxX-COVER_ZONE.minX))
    const band=COVER_ZONE.bands[Math.floor(random()*COVER_ZONE.bands.length)]
    const y=Math.round(band[0]+random()*(band[1]-band[0]))
    if(covers.some(cover=>Math.hypot(cover.x-x,cover.y-y)<COVER_ZONE.minGap))continue
    covers.push({id:`cover-${covers.length+1}`,type:type.id,name:type.name,x,y,w:type.w,h:type.h,reduction:type.reduction})
  }
  return covers
}
// 城池内部四象限程序化街区建筑生成：每座城池随机组合 14~16 座风格各异的中式建筑与巷道，房子数量翻倍且布局互不雷同。
const CITY_BUILDING_CATALOG=[
  {kind:'hall',name:'城防县府',reduction:.45},
  {kind:'barracks',name:'守军营房',reduction:.45},
  {kind:'granary',name:'军械粮仓',reduction:.45},
  {kind:'academy',name:'宗祠学堂',reduction:.40},
  {kind:'shops',name:'临街商铺',reduction:.40},
  {kind:'courtyard',name:'西关四合院',reduction:.40},
  {kind:'courtyard',name:'南街民居',reduction:.40},
  {kind:'courtyard',name:'东关院落',reduction:.40},
  {kind:'shops',name:'济世药铺',reduction:.40},
  {kind:'shops',name:'聚福茶楼',reduction:.40},
  {kind:'granary',name:'东市货栈',reduction:.45},
  {kind:'courtyard',name:'城北民宅',reduction:.40},
  {kind:'shops',name:'绸缎商行',reduction:.40},
  {kind:'barracks',name:'守备衙门',reduction:.45},
  {kind:'courtyard',name:'城南杂院',reduction:.40},
  {kind:'academy',name:'文昌书院',reduction:.40},
]
export function makeSiegeBuildings(seed='city',siege){
  const r=seeded(String(seed)+':city-blocks')
  const {innerLeft:il,innerRight:ir,innerTop:it,innerBottom:ib,cx,cy}=siege
  // 留出四面顺城街（宽 62px）与十字主街（宽 132px），将四个象限各自随机切分为 3~4 座建筑与贯通小巷（全城 12~16 座建筑）。
  const padWall=62,halfMain=66
  const quadrants=[
    {id:'nw',x1:il+padWall,x2:cx-halfMain,y1:it+padWall,y2:cy-halfMain},
    {id:'ne',x1:cx+halfMain,x2:ir-padWall,y1:it+padWall,y2:cy-halfMain},
    {id:'sw',x1:il+padWall,x2:cx-halfMain,y1:cy+halfMain,y2:ib-padWall},
    {id:'se',x1:cx+halfMain,x2:ir-padWall,y1:cy+halfMain,y2:ib-padWall},
  ]
  const catalog=shuffle(r,CITY_BUILDING_CATALOG)
  let ci=0
  const nextMeta=()=>catalog[ci++%catalog.length]
  const buildings=[]
  const pushRect=(qId,idx,x1,y1,x2,y2)=>{
    const w=Math.round(x2-x1),h=Math.round(y2-y1)
    if(w<86||h<74)return
    const meta=nextMeta()
    buildings.push({id:`b-${qId}-${idx}`,...meta,x:Math.round((x1+x2)/2),y:Math.round((y1+y2)/2),w,h,pad:22})
  }
  const alley=46
  for(const q of quadrants){
    const W=q.x2-q.x1,H=q.y2-q.y1
    const mode=Math.floor(r()*4)
    if(mode===0){
      // 3 列错落排布（3 座中大型院落 + 两条南北穿巷）
      const w1=Math.round((W-alley*2)*randRange(r,.30,.37)),w2=Math.round((W-alley*2)*randRange(r,.30,.36))
      const xA=q.x1+w1,xB=xA+alley+w2
      pushRect(q.id,1,q.x1,q.y1,xA,q.y2)
      pushRect(q.id,2,xA+alley,q.y1+randInt(r,0,14),xB,q.y2-randInt(r,0,14))
      pushRect(q.id,3,xB+alley,q.y1,q.x2,q.y2)
    }else if(mode===1){
      // 2×2 密集街坊（4 座紧凑中式坊屋 + 十字小巷）
      const splitX=q.x1+Math.round((W-alley)*randRange(r,.44,.56))
      const splitY=q.y1+Math.round((H-alley)*randRange(r,.46,.54))
      pushRect(q.id,1,q.x1,q.y1,splitX,splitY)
      pushRect(q.id,2,splitX+alley,q.y1,q.x2,splitY)
      pushRect(q.id,3,q.x1,splitY+alley,splitX,q.y2)
      pushRect(q.id,4,splitX+alley,splitY+alley,q.x2,q.y2)
    }else if(mode===2){
      // 一大配二小（左侧大院 + 右侧上下两座商铺/民居）
      const splitX=q.x1+Math.round((W-alley)*randRange(r,.44,.52))
      const splitY=q.y1+Math.round((H-alley)*randRange(r,.46,.54))
      pushRect(q.id,1,q.x1,q.y1,splitX,q.y2)
      pushRect(q.id,2,splitX+alley,q.y1,q.x2,splitY)
      pushRect(q.id,3,splitX+alley,splitY+alley,q.x2,q.y2)
    }else{
      // 左二小配右一大（左侧上下两座民居 + 右侧大院）
      const splitX=q.x1+Math.round((W-alley)*randRange(r,.48,.56))
      const splitY=q.y1+Math.round((H-alley)*randRange(r,.46,.54))
      pushRect(q.id,1,q.x1,q.y1,splitX,splitY)
      pushRect(q.id,2,q.x1,splitY+alley,splitX,q.y2)
      pushRect(q.id,3,splitX+alley,q.y1,q.x2,q.y2)
    }
  }
  return buildings
}
// 城池环城路采样（供攻城战掩体与背景树木共同避让，保证零重叠）。
export function siegeRingRoadSamples(cx=1840,cy=850,arenaH=1700){
  const ringTop=195,ringBottom=arenaH-195,ringLeft=580,ringRight=3100,samples=[]
  const addQuad=(x0,y0,x1,y1,x2,y2)=>{
    for(let k=0;k<=28;k++){
      const t=k/28,u=1-t
      samples.push([u*u*x0+2*u*t*x1+t*t*x2,u*u*y0+2*u*t*y1+t*t*y2])
    }
  }
  addQuad(ringLeft,cy,ringLeft,ringTop,cx,ringTop)
  addQuad(ringLeft,cy,ringLeft,ringBottom,cx,ringBottom)
  addQuad(cx,ringTop,ringRight,ringTop,ringRight,cy)
  addQuad(cx,ringBottom,ringRight,ringBottom,ringRight,cy)
  return samples
}
const SIEGE_FORT_SPECS={
  bunker:{w:96,h:64,reduction:.45,label:'碉堡'},
  trench:{w:124,h:48,reduction:.35,label:'战壕'},
  brickwall:{w:140,h:44,reduction:.40,label:'青砖壁'},
  barricade:{w:106,h:40,reduction:.40,label:'拒马'},
  camp:{w:160,h:92,reduction:.35,label:'营地'},
}
// 攻城战专用掩体：按城池种子随机排布外围四关城防工事（青砖碉堡、战壕、青砖壁、拒马、野战营地）与城内街垒，严格避开官道、环城路、护城河、出生区与城内八大建筑。
export function makeSiegeCovers(seed='city',siege,buildings=[]){
  const random=seeded(String(seed)+':siege')
  const {left:cl,right:cr,top:ct,bottom:cb,cx,cy}=siege
  const ringSamples=siegeRingRoadSamples(cx,cy,1700)
  const covers=[]
  // 1) 固定复用城池自带核心地标：城外四关护城树林 + 城内鼓楼广场 + 城内顺城街树
  const baseFixtures=[
    ['tree','西关北林',970,625,92,96,.30,true,false],
    ['tree','西关南林',970,1075,92,96,.30,true,false],
    ['tree','东关北林',2710,625,92,96,.30,true,false],
    ['tree','东关南林',2710,1075,92,96,.30,true,false],
    ['tree','北关西林',1515,295,124,54,.30,true,false],
    ['tree','北关东林',2165,295,124,54,.30,true,false],
    ['tree','南关西林',1515,1405,124,54,.30,true,false],
    ['tree','南关东林',2165,1405,124,54,.30,true,false],
    ['wall','鼓楼广场',cx,cy,112,112,.30,true,true],
    ['tree','北街西林',1451,553,68,44,.30,true,false],
    ['tree','北街东林',2229,553,68,44,.30,true,false],
    ['tree','南街西林',1451,1147,68,44,.30,true,false],
    ['tree','南街东林',2229,1147,68,44,.30,true,false],
  ]
  const hitsBuilding=(x,y,w=0,h=0)=>buildings.some(b=>Math.abs(x-b.x)<b.w/2+w/2+16&&Math.abs(y-b.y)<b.h/2+h/2+16)
  for(const [type,name,x,y,w,h,reduction,existingArt,labelHasShield] of baseFixtures){
    if(name!=='鼓楼广场'&&hitsBuilding(x,y,w,h))continue
    covers.push({id:`cover-${covers.length+1}`,type,name,existingArt,labelHasShield,x,y,w,h,pad:20,reduction})
  }
  const outerBlocked=(x,y,w,h)=>{
    if(x-w/2<110||x+w/2>3290||y-h/2<80||y+h/2>1620)return true
    // 避开城池本体与护城河（含外缓冲）
    if(x+w/2>cl-92&&x-w/2<cr+92&&y+h/2>ct-92&&y-h/2<cb+92)return true
    // 避开城西玩家初始部署区
    if(x+w/2>290&&x-w/2<545&&y+h/2>660&&y-h/2<1040)return true
    // 避开四向官道
    if(Math.abs(y-cy)<h/2+48)return true
    if(Math.abs(x-cx)<w/2+42)return true
    // 避开环城路（任一角点或中心离环城路均保持充足距离）
    const r=Math.hypot(w/2,h/2)+34
    if(ringSamples.some(([rx,ry])=>Math.hypot(x-rx,y-ry)<r))return true
    // 避开已有掩体（零重叠）
    if(covers.some(c=>Math.abs(x-c.x)<(w+c.w)/2+26&&Math.abs(y-c.y)<(h+c.h)/2+26))return true
    return false
  }
  const placeOuter=(prefix,types,bounds,count)=>{
    const [minX,maxX,minY,maxY]=bounds
    let added=0
    for(let guard=0;guard<450&&added<count;guard++){
      const type=types[Math.floor(random()*types.length)],spec=SIEGE_FORT_SPECS[type]
      const x=Math.round(minX+random()*(maxX-minX)),y=Math.round(minY+random()*(maxY-minY))
      if(outerBlocked(x,y,spec.w,spec.h))continue
      covers.push({id:`cover-${covers.length+1}`,type,name:prefix+spec.label,existingArt:false,labelHasShield:false,x,y,w:spec.w,h:spec.h,pad:20,reduction:spec.reduction})
      added++
    }
  }
  // 2) 按城池种子在四关外围各防区随机生成多样化城防掩体（保证东西南北均有不同配比的碉堡、战壕、青砖壁、拒马与营地）
  placeOuter('西关',['trench','barricade','bunker'],[650,910,450,760],2)
  placeOuter('西关',['trench','barricade','bunker'],[650,910,940,1250],2)
  placeOuter('西郊',['camp','bunker','brickwall'],[180,520,160,560],2)
  placeOuter('西郊',['camp','bunker','brickwall'],[180,520,1140,1540],2)
  placeOuter('北郊',['bunker','trench','brickwall','barricade'],[1040,1720,95,145],2)
  placeOuter('北郊',['bunker','trench','brickwall','barricade'],[1960,2640,95,145],2)
  placeOuter('南郊',['bunker','trench','brickwall','barricade'],[1040,1720,1555,1605],2)
  placeOuter('南郊',['bunker','trench','brickwall','barricade'],[1960,2640,1555,1605],2)
  placeOuter('东关',['trench','barricade','bunker'],[2770,3030,450,760],2)
  placeOuter('东关',['trench','barricade','bunker'],[2770,3030,940,1250],2)
  placeOuter('东郊',['camp','bunker','brickwall'],[2920,3220,160,560],1)
  placeOuter('东郊',['camp','bunker','brickwall'],[2920,3220,1140,1540],1)
  // 3) 城内主街随机布置 3~4 处巷战街垒/碉堡（严格避开八大建筑、鼓楼广场与四座城门正中破口）
  const innerSlots=[
    ['barricade','西街路障',1420,822,94,34,.40],
    ['bunker','西街碉堡',1615,878,86,44,.45],
    ['bunker','东街碉堡',2065,822,86,44,.45],
    ['barricade','东街路障',2260,878,94,34,.40],
    ['barricade','北街路障',1840,635,94,34,.40],
    ['barricade','南街路障',1840,1065,94,34,.40],
  ]
  for(let i=innerSlots.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[innerSlots[i],innerSlots[j]]=[innerSlots[j],innerSlots[i]]
  }
  const innerTarget=3+Math.floor(random()*2)
  let innerAdded=0
  for(const [type,name,bx,by,w,h,reduction] of innerSlots){
    if(innerAdded>=innerTarget)break
    const x=bx+Math.round((random()*2-1)*18),y=by+Math.round((random()*2-1)*8)
    if(hitsBuilding(x,y,w,h))continue
    if(covers.some(c=>Math.abs(x-c.x)<(w+c.w)/2+16&&Math.abs(y-c.y)<(h+c.h)/2+16))continue
    covers.push({id:`cover-${covers.length+1}`,type,name,existingArt:false,labelHasShield:false,x,y,w,h,pad:18,reduction})
    innerAdded++
  }
  return covers
}
export function coverAt(covers,x,y,pad=COVER_ZONE.pad){
  for(const cover of covers||[]){
    const margin=cover.pad??pad
    if(Math.abs(x-cover.x)<=cover.w/2+margin&&Math.abs(y-cover.y)<=cover.h/2+margin)return cover
  }
  return null
}
export const coverReduction=(covers,x,y)=>1-(coverAt(covers,x,y)?.reduction||0)
