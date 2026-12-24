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
  ]
}
// 共用桥面边界，避免画面和寻路各用一套坐标。
export const RIVER_BRIDGES=[[336,438],[818,926],[1292,1394]]
// 没有盾牌的固定建筑也挡路、挡弹，但不额外提供贴靠减伤。
export const FIELD_STRUCTURES={
  village:[{x:1700,y:804,w:124,h:168}],
  forest:[[1510,668],[1820,647],[1740,966]].map(([x,y])=>({x,y,w:138,h:84})),
  river:[[1190,690],[1230,545],[2034,1220],[2210,1130]].map(([x,y])=>({x,y,w:122,h:82})),
  mountain:[{x:1690,y:748,w:125,h:78}]
}
export function makeCovers(seed='campaign',terrain=null,arena=null){
  const pool=(TERRAIN_COVER_TYPES[terrain]||BASE_COVER_IDS).map(id=>COVER_BY_ID.get(id))
  const random=seeded(seed),covers=[]
  if(arena?.expanded){
    const positions=FIELD_POSITIONS[terrain]
    if(positions)return positions.map(([type,x,y,w,h,label],i)=>{
      const spec=COVER_BY_ID.get(type)
      // 每个点最多偏移相邻保护区间隙的一半，避免两处盾牌同时覆盖一个位置。
      const space=Math.min(...positions.map(([,cx,cy,cw,ch],j)=>i===j?Infinity:
        Math.max(Math.abs(x-cx)-(w+cw)/2,Math.abs(y-cy)-(h+ch)/2)-40))
      const jitter=label?0:Math.max(0,Math.min(24,Math.floor((space-1)/2)))
      const offset=()=>Math.round((random()*2-1)*jitter)
      return {id:'cover-'+(i+1),type,name:label||spec.name,label,field:true,solid:type!=='bush'&&type!=='reeds',
        x:x+offset(),y:y+offset(),w,h,pad:20,reduction:spec.reduction}
    })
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
// 攻城战专用掩体：城外关厢攻城工事 + 城内十字街区街垒碉堡，避开城墙、护城河与城内实体建筑。
export function makeSiegeCovers(seed='city',siege,buildings=[]){
  const random=seeded(seed+':siege'),covers=[]
  const outerPool=['sandbag','wall','crate','house'].map(id=>COVER_BY_ID.get(id))
  const innerPool=['bunker','barricade','wall','sandbag'].map(id=>COVER_BY_ID.get(id))
  const hitsBuilding=(x,y,w,h)=>buildings.some(b=>Math.abs(x-b.x)<(w+b.w)/2+26&&Math.abs(y-b.y)<(h+b.h)/2+26)
  const place=(pool,minX,maxX,minY,maxY,target,minGap=130)=>{
    for(let guard=0;guard<1800&&covers.length<target;guard++){
      const type=pool[Math.floor(random()*pool.length)]
      const x=Math.round(minX+random()*(maxX-minX))
      const y=Math.round(minY+random()*(maxY-minY))
      if(hitsBuilding(x,y,type.w,type.h))continue
      if(covers.some(cover=>Math.hypot(cover.x-x,cover.y-y)<minGap))continue
      covers.push({id:`cover-${covers.length+1}`,type:type.id,name:type.name,x,y,w:type.w,h:type.h,reduction:type.reduction})
    }
  }
  // 城西攻城阵地与关厢工事
  place(outerPool,660,siege.left-110,360,1340,6,145)
  // 城北与城南宽阔城外迂回阵地
  place(outerPool,1180,2500,115,siege.top-110,10,190)
  place(outerPool,1180,2500,siege.bottom+110,1585,14,190)
  // 城东关外阵地
  place(outerPool,siege.right+115,3140,460,1240,17,175)
  // 城内街道、广场与巷口工事
  place(innerPool,siege.innerLeft+55,siege.innerRight-55,siege.innerTop+50,siege.innerBottom-50,25,140)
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
