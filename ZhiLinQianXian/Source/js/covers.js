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
const randRange=(r,min,max)=>min+r()*(max-min)
const randInt=(r,min,max)=>Math.round(randRange(r,min,max))
const pickOne=(r,arr)=>arr[Math.floor(r()*arr.length)]
const shuffle=(r,arr)=>{
  const out=[...arr]
  for(let i=out.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
  return out
}
const layoutCache=new Map()

// 真正的全场景程序化随机据点生成器：连建筑/院落、农田、道路、村心老井/林间空地/山脊/河湾与三桥都随据点种子整体打乱重组，绝不千篇一律。
export function fieldLayoutFor(terrain,seed='field'){
  const key=`${terrain}:${seed}`
  if(layoutCache.has(key))return layoutCache.get(key)
  const r=seeded(key+':proc-v2')
  const flipX=r()>.5,flipY=r()>.5
  const variant={seed:String(seed),flipX,flipY,shiftY:0,noiseOffset:Math.floor(r()*10000)}
  let layout

  if(terrain==='village'){
    // 1) 随机村心井台广场位置（不再固定在正中央）
    const wellX=randInt(r,1240,2160),wellY=randInt(r,540,1160)
    const structures=[{x:wellX,y:wellY,w:124,h:168}]
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<620||x+w/2>2780||y-h/2<165||y+h/2>1535)return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    // 2) 选择一种村庄聚落格局（横向街村 / 斜向带状村 / 东西双聚落 / 环心散落村），彻底打乱全部房屋排布！
    const pattern=Math.floor(r()*4)
    const sampleHouseZone=()=>{
      if(pattern===0)return [randInt(r,760,2640),randInt(r,260,1440)]
      if(pattern===1){
        const t=r(),x=Math.round(780+t*1840),baseY=flipY?1320-t*940:380+t*940
        return [x,Math.max(250,Math.min(1450,Math.round(baseY+(r()*2-1)*380)))]
      }
      if(pattern===2){
        const east=r()>.48
        return [east?randInt(r,1780,2640):randInt(r,740,1520),randInt(r,240,1460)]
      }
      const angle=r()*Math.PI*2,dist=randRange(r,260,820)
      return [Math.max(740,Math.min(2660,Math.round(wellX+Math.cos(angle)*dist))),
        Math.max(240,Math.min(1460,Math.round(wellY+Math.sin(angle)*dist*.72)))]
    }
    // 5 座有名大院（祠堂、粮仓、东大院、西厢院、南院）全部随机散落排布
    const namedHouses=shuffle(r,[
      ['祠堂',360,226],['粮仓',312,212],['东大院',296,204],['西厢院',296,204],['南院',310,210]
    ])
    for(const [label,w,h] of namedHouses){
      for(let attempt=0;attempt<240;attempt++){
        const [x,y]=attempt<160?sampleHouseZone():[randInt(r,740,2660),randInt(r,240,1460)]
        if(overlaps(x,y,w,h,20,18))continue
        addCover('house',label,label,x,y,w,h);break
      }
    }
    // 再增加 7 座普通村民瓦房/农舍，使每个村庄拥有 11~12 座房屋建筑，真实巷战感拉满！
    const folkNames=['民居','农舍','青瓦房','乡绅宅','村东院','村西屋','老宅','杂院']
    for(let i=0;i<7;i++){
      const w=randInt(r,190,238),h=randInt(r,132,162)
      for(let attempt=0;attempt<180;attempt++){
        const [x,y]=attempt<120?sampleHouseZone():[randInt(r,720,2680),randInt(r,230,1470)]
        if(overlaps(x,y,w,h,20,18))continue
        addCover('house',folkNames[i%folkNames.length],undefined,x,y,w,h);break
      }
    }
    // 保证至少 2 处残墙（满足绕墙/隔墙战术需求）+ 其余次要掩体（草垛、木箱、篱笆、残墙），总计 24 处掩体
    const requiredSec=[['wall',164,46],['wall',170,46],['haystack',164,110],['crate',110,80],['fence',176,50]]
    const secPool=[['wall',166,46],['haystack',166,112],['crate',110,80],['fence',176,52]]
    const secSpecs=[...requiredSec,...Array.from({length:7},()=>pickOne(r,secPool))]
    for(const [type,w,h] of secSpecs){
      for(let attempt=0;attempt<200;attempt++){
        const x=randInt(r,660,2740),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,18))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);break
      }
    }
    // 3) 程序化随机村道：主路穿过随机老井，再由 2~3 条随机蜿蜒村巷贯穿南北与民居群
    const entryY=randInt(r,540,1160),exitY=randInt(r,540,1160)
    const roads=[
      {w:92,pts:[[-40,entryY],[460,randInt(r,660,1040)],[Math.round((460+wellX)/2),randInt(r,wellY-160,wellY+160)],[wellX,wellY+36],[Math.round((wellX+2920)/2),randInt(r,wellY-160,wellY+160)],[2940,randInt(r,660,1040)],[3450,exitY]]},
      {w:52,pts:[[randInt(r,1100,2300),-40],[wellX+randInt(r,-140,140),Math.max(260,wellY-340)],[wellX,wellY+36],[wellX+randInt(r,-160,160),Math.min(1440,wellY+340)],[randInt(r,1100,2300),1740]]},
      {w:44,pts:[[340,randInt(r,720,980)],[randInt(r,740,1180),randInt(r,340,680)],[randInt(r,1420,2060),randInt(r,280,640)],[randInt(r,2340,2820),randInt(r,380,760)],[3120,randInt(r,680,1000)]]},
      {w:44,pts:[[360,randInt(r,740,1000)],[randInt(r,740,1180),randInt(r,1020,1360)],[randInt(r,1420,2060),randInt(r,1060,1420)],[randInt(r,2340,2820),randInt(r,960,1340)],[3100,randInt(r,700,1020)]]},
    ]
    // 4) 程序化随机农田块（彻底打乱位置、大小与倾角，铺在建筑与广场之外的所有空地！）
    const paddies=[]
    const paddyClear=(px,py,pw,ph)=>{
      const cx=px+pw/2,cy=py+ph/2
      if(Math.hypot(cx-wellX,cy-wellY)<Math.max(pw,ph)/2+210)return false
      if(placed.some(c=>Math.abs(cx-c.x)<(pw+c.w)/2+36&&Math.abs(cy-c.y)<(ph+c.h)/2+36))return false
      if(paddies.some(p=>Math.abs(cx-(p[0]+p[2]/2))<(pw+p[2])/2+24&&Math.abs(cy-(p[1]+p[3]/2))<(ph+p[3])/2+24))return false
      return true
    }
    for(let attempt=0;attempt<420&&paddies.length<13;attempt++){
      const pw=randInt(r,360,640),ph=randInt(r,210,390)
      const px=randInt(r,-60,3460-pw),py=randInt(r,-60,1760-ph)
      if(!paddyClear(px,py,pw,ph))continue
      paddies.push([px,py,pw,ph,Number(((r()*2-1)*.18).toFixed(3)),ph>300?3:2])
    }
    // 5) 程序化随机村树丛（避开房屋与老井）
    const copses=[]
    for(let attempt=0;attempt<220&&copses.length<16;attempt++){
      const tx=randInt(r,140,3260),ty=randInt(r,120,1580)
      if(Math.hypot(tx-wellX,ty-wellY)<200)continue
      if(placed.some(c=>Math.abs(tx-c.x)<c.w/2+86&&Math.abs(ty-c.y)<c.h/2+86))continue
      if(copses.some(([ox,oy])=>Math.hypot(tx-ox,ty-oy)<210))continue
      copses.push([tx,ty,randInt(r,64,96),randInt(r,48,72),randInt(r,5,8),randInt(r,72,96)])
    }
    layout={terrain,variant,covers:placed,structures,bridges:null,village:{wellX,wellY,roads,paddies,copses}}
  }else if(terrain==='forest'){
    const clearX=randInt(r,1360,2040),clearY=randInt(r,580,1120)
    const structures=[
      {x:clearX-randInt(r,155,215),y:clearY-randInt(r,105,155),w:138,h:84},
      {x:clearX+randInt(r,110,185),y:clearY-randInt(r,115,165),w:138,h:84},
      {x:clearX+randInt(r,-40,95),y:clearY+randInt(r,140,195),w:138,h:84},
    ]
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<600||x+w/2>2820||y-h/2<160||y+h/2>1540)return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    // 核心地标：伐木场紧靠林间空地，其余三大林地标全图随机排布
    const forestLandmarks=[
      ['log','伐木场',248,104,clearX,clearY],
      ['tree','西林哨',212,174,randInt(r,780,1450),randInt(r,280,1420)],
      ['tree','东林哨',212,174,randInt(r,1950,2640),randInt(r,280,1420)],
      ['tree','古树林',252,190,randInt(r,1050,2350),randInt(r,280,1420)],
    ]
    for(const [type,label,w,h,gx,gy] of forestLandmarks){
      let ok=false
      for(let a=0;a<200;a++){
        const x=a===0?gx:a<80?Math.max(700,Math.min(2700,gx+randInt(r,-260,260))):randInt(r,720,2680)
        const y=a===0?gy:a<80?Math.max(250,Math.min(1450,gy+randInt(r,-220,220))):randInt(r,250,1450)
        if(overlaps(x,y,w,h,20,18))continue
        addCover(type,label,label,x,y,w,h);ok=true;break
      }
      if(!ok)addCover(type,label,label,gx,gy,w,h)
    }
    const pool=[['tree',202,168],['log',190,88],['stump',126,100],['bush',178,104]]
    const required=[['log',192,88],['tree',200,168],['stump',126,100],['bush',178,104]]
    for(const [type,w,h] of [...required,...Array.from({length:14},()=>pickOne(r,pool))]){
      for(let a=0;a<200;a++){
        const x=randInt(r,640,2760),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,16))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);break
      }
    }
    const roads=[
      {w:75,pts:[[-60,randInt(r,520,1160)],[560,randInt(r,620,1080)],[Math.round((560+clearX)/2),randInt(r,480,1220)],[clearX,clearY],[Math.round((clearX+2840)/2),randInt(r,480,1220)],[3500,randInt(r,520,1160)]]},
      {w:44,pts:[[390,randInt(r,680,1040)],[randInt(r,840,1260),randInt(r,960,1340)],[clearX,clearY],[randInt(r,2140,2600),randInt(r,380,740)],[3060,randInt(r,660,1040)]]},
      {w:36,pts:[[randInt(r,1080,2240),20],[clearX+randInt(r,-180,180),Math.max(280,clearY-320)],[clearX,clearY],[clearX+randInt(r,-180,180),Math.min(1420,clearY+320)],[randInt(r,1080,2240),1760]]},
    ]
    const groves=[]
    for(let a=0;a<160&&groves.length<12;a++){
      const gx=randInt(r,240,3160),gy=randInt(r,260,1440)
      if(Math.hypot(gx-clearX,gy-clearY)<340)continue
      if(groves.some(([ox,oy])=>Math.hypot(gx-ox,gy-oy)<380))continue
      groves.push([gx,gy,randInt(r,190,420),randInt(r,130,220)])
    }
    layout={terrain,variant,covers:placed,structures,bridges:null,forest:{clearX,clearY,roads,groves}}
  }else if(terrain==='mountain'){
    const passX=randInt(r,1380,2020),passY=randInt(r,600,1100)
    const structures=[{x:passX,y:passY-60,w:125,h:78}]
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<600||x+w/2>2820||y-h/2<160||y+h/2>1540)return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    // 山口哨卡固定与哨亭屋顶绑定，其余地标全图随机排布
    addCover('ridge','山口哨卡','山口哨卡',passX,passY,252,91)
    const mtnLandmarks=[
      ['boulder','鹰嘴岩',286,174],['boulder','断崖',304,192],
      ['ridge','北坡石垒',202,80],['ridge','南坡石垒',208,80],
    ]
    for(const [type,label,w,h] of mtnLandmarks){
      for(let a=0;a<220;a++){
        const x=randInt(r,740,2640),y=label.startsWith('北')?randInt(r,260,640):label.startsWith('南')?randInt(r,1060,1440):randInt(r,280,1420)
        if(overlaps(x,y,w,h,20,18))continue
        addCover(type,label,label,x,y,w,h);break
      }
    }
    const pool=[['boulder',232,158],['ridge',192,78],['rock',148,98],['bush',166,94]]
    const required=[['boulder',236,158],['ridge',190,78],['rock',148,98],['bush',166,94]]
    for(const [type,w,h] of [...required,...Array.from({length:13},()=>pickOne(r,pool))]){
      for(let a=0;a<200;a++){
        const x=randInt(r,640,2760),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,16))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);break
      }
    }
    const ridges=[
      [randInt(r,280,620),randInt(r,80,260),randInt(r,540,740),randInt(r,340,460)],
      [randInt(r,1420,1980),randInt(r,10,120),randInt(r,620,820),randInt(r,260,360)],
      [randInt(r,2680,3080),randInt(r,60,240),randInt(r,580,760),randInt(r,340,440)],
      [randInt(r,280,620),randInt(r,1460,1680),randInt(r,540,740),randInt(r,320,440)],
      [randInt(r,1400,2020),randInt(r,1580,1740),randInt(r,640,820),randInt(r,280,380)],
      [randInt(r,2700,3080),randInt(r,1460,1660),randInt(r,620,840),randInt(r,300,400)],
    ]
    const roads=[
      {w:82,pts:[[-50,randInt(r,640,1060)],[440,randInt(r,720,1040)],[Math.round((440+passX)/2),randInt(r,620,1080)],[passX,passY],[Math.round((passX+2920)/2),randInt(r,620,1080)],[3470,randInt(r,620,1080)]]},
      {w:38,pts:[[425,randInt(r,760,1020)],[randInt(r,820,1220),randInt(r,380,660)],[passX,Math.max(300,passY-320)],[randInt(r,2220,2660),randInt(r,380,680)],[3020,randInt(r,720,980)]]},
      {w:40,pts:[[415,randInt(r,780,1040)],[randInt(r,820,1220),randInt(r,1040,1320)],[passX,Math.min(1400,passY+320)],[randInt(r,2220,2660),randInt(r,1020,1320)],[3040,randInt(r,720,980)]]},
    ]
    layout={terrain,variant,covers:placed,structures,bridges:null,mountain:{passX,passY,ridges,roads}}
  }else{
    // river: 随机三桥纵坐标（保证北/中/南三桥间距充足）、河岸屋舍与两岸掩体完全打乱
    const b1=randInt(r,260,460),b2=randInt(r,740,940),b3=randInt(r,1220,1420)
    const bridges=[[b1,b1+104],[b2,b2+108],[b3,b3+104]]
    const structures=[
      {x:randInt(r,1140,1320),y:randInt(r,480,720),w:122,h:82},
      {x:randInt(r,1140,1340),y:randInt(r,980,1240),w:122,h:82},
      {x:randInt(r,2020,2240),y:randInt(r,460,720),w:122,h:82},
      {x:randInt(r,2020,2260),y:randInt(r,980,1240),w:122,h:82},
    ]
    const placed=[]
    const overlaps=(x,y,w,h,pad=20,extra=16)=>{
      if(x-w/2<600||x+w/2>2820||y-h/2<160||y+h/2>1540)return true
      if(Math.abs(x-1700)<w/2+145)return true
      if(Math.abs(x-1700)<w/2+265&&bridges.some(([bt,bb])=>y+h/2+pad+10>bt&&y-h/2-pad-10<bb))return true
      if(structures.some(s=>Math.abs(x-s.x)<(w+s.w)/2+pad+extra+14&&Math.abs(y-s.y)<(h+s.h)/2+pad+extra+14))return true
      return placed.some(q=>Math.abs(x-q.x)<(w+q.w)/2+pad+q.pad+extra&&Math.abs(y-q.y)<(h+q.h)/2+pad+q.pad+extra)
    }
    const addCover=(type,name,label,x,y,w,h)=>{
      const spec=COVER_BY_ID.get(type)
      placed.push({id:'cover-'+(placed.length+1),type,name,label,field:true,variant,solid:type!=='bush'&&type!=='reeds',
        x,y,w,h,pad:20,reduction:spec.reduction})
    }
    const riverLandmarks=[
      ['sandbag','北桥西哨',166,78,1360,Math.max(240,b1-40)],
      ['sandbag','石桥东哨',172,76,2040,Math.min(1440,b2+180)],
      ['boat','旧渡口',204,84,1360,Math.round((b1+b2)/2)+50],
      ['boat','渔埠',196,86,2040,Math.round((b2+b3)/2)+50],
    ]
    for(const [type,label,w,h,gx,gy] of riverLandmarks){
      for(let a=0;a<200;a++){
        const x=a<80?Math.max(700,Math.min(2700,gx+randInt(r,-190,190))):gx<1700?randInt(r,720,1450):randInt(r,1950,2680)
        const y=a<80?Math.max(220,Math.min(1480,gy+randInt(r,-170,170))):randInt(r,220,1480)
        if(overlaps(x,y,w,h,20,18))continue
        addCover(type,label,label,x,y,w,h);break
      }
    }
    const pool=[['sandbag',170,76],['boat',178,82],['reeds',168,110],['rock',164,112]]
    const required=[['sandbag',170,76],['boat',178,82],['reeds',168,110],['rock',164,112]]
    for(const [type,w,h] of [...required,...Array.from({length:14},()=>pickOne(r,pool))]){
      for(let a=0;a<220;a++){
        const west=a%2===0
        const x=west?randInt(r,650,1450):randInt(r,1950,2750),y=randInt(r,200,1500)
        if(overlaps(x,y,w,h,20,16))continue
        const spec=COVER_BY_ID.get(type)
        addCover(type,spec.name,undefined,x,y,w,h);break
      }
    }
    const phase=r()*Math.PI*2
    layout={terrain,variant,covers:placed,structures,bridges,river:{phase,bridges}}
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
    if(hitsBuilding(x,y))continue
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
