// 战区图的地貌只由世界坐标决定，拖动、缩放和刷新不会改变纹理。
import {C,box,text,line,circle,poly,icon,brackets,controlRegions} from './art.js'
import { RIVER_BRIDGES,FIELD_STRUCTURES,fieldLayoutFor,fieldStructuresFor,riverBridgesFor,siegeRingRoadSamples,sampleTrackPoints,buildRoadSamples,boxHitsRoadSamples,boxHitsPaddy } from './covers.js'

function tint(c,x,y,w,h,top,bottom,r=0,border){
  const g=c.createLinearGradient?.(x,y,x,y+h)
  if(!g)return box(c,x,y,w,h,top,r,border)
  g.addColorStop(0,top);g.addColorStop(1,bottom)
  box(c,x,y,w,h,g,r,border)
}
function ring(c,x,y,r,color,width=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.lineWidth=width;c.strokeStyle=color;c.stroke()
}
function star(c,x,y,r,color){
  const points=[]
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,s=i%2?r*.46:r
    points.push([x+s*Math.sin(a),y-s*Math.cos(a)])
  }
  poly(c,points,color)
}
function noise(x,y){
  let h=Math.imul(x,374761393)+Math.imul(y,668265263)
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967296
}

// 一次生成带山脊阴影和等高线的地形底图。仅缓存一张约 6 MB 的位图。
let relief
function buildRelief(){
  const w=1600,h=950
  const surface=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):globalThis.document?.createElement?.('canvas')
  if(!surface?.getContext)return null
  surface.width=w;surface.height=h
  const ctx=surface.getContext('2d')
  if(!ctx?.createImageData)return null
  const pixels=ctx.createImageData(w,h),values=new Float32Array(w*h)
  const smooth=t=>t*t*(3-2*t)
  for(const [step,amplitude] of [[138,.55],[65,.26],[33,.12],[16,.05],[6,.02]]){
    for(let y=0;y<h;y++){
      const v=Math.floor(y/step),fy=smooth(y/step-v)
      for(let x=0;x<w;x+=step){
        const u=x/step,a=noise(u,v)*(1-fy)+noise(u,v+1)*fy,b=noise(u+1,v)*(1-fy)+noise(u+1,v+1)*fy
        for(let i=0;i<step&&x+i<w;i++)values[y*w+x+i]+=(a+(b-a)*smooth(i/step))*amplitude
      }
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,z=values[i],dx=z-values[x?i-1:i],dy=z-values[y?i-w:i]
    const stroke=Math.abs(z*21-Math.round(z*21))<Math.min(.1,(Math.abs(dx)+Math.abs(dy))*10)
    const light=(dx+dy)*990+(noise(x,y)-.5)*12+(stroke?8:0)
    pixels.data[i*4]=21+z*71+light
    pixels.data[i*4+1]=58+z*61+light
    pixels.data[i*4+2]=55+z*30+light*.78
    pixels.data[i*4+3]=255
  }
  ctx.putImageData(pixels,0,0)
  return surface
}

function pine(c,x,y,s,lit){
  const ink='#142f29'
  poly(c,[[x-s*.28,y],[x+s*.72,y+s*.06],[x+s*.22,y-s*.16]],'#0a251e66')
  line(c,x,y,x,y-s*.3,ink,s*.065)
  for(let k=0;k<3;k++){
    const r=s*(.31-k*.052),b=y-s*(.09+k*.21),t=y-s*(.65+k*.19)
    poly(c,[[x,t],[x+r,b-3],[x+r*.36,b-4],[x+r*.63,b+1],[x,b+3],[x-r,b]],ink)
    poly(c,[[x,t],[x-.02*s,b],[x-r*.92,b-2]],lit)
    poly(c,[[x,t],[x+r*.87,b-4],[x,b-1]],'#27503d')
  }
}
function peak(c,x,y,s){
  const p=(points,color)=>poly(c,points.map(([a,b])=>[x+a*s,y+b*s]),color)
  p([[-.96,.24],[-.59,-.18],[-.4,-.22],[-.08,-.86],[.07,-.69],[.19,-.7],[.58,-.18],[1,.23],[.32,.12],[-.1,.29]],'#263b36')
  p([[-.89,.19],[-.43,-.24],[-.08,-.86],[.09,-.14],[-.02,-.22],[-.08,.16],[-.33,.06]],'#859489')
  p([[-.08,-.86],[.13,-.61],[.2,-.68],[.62,-.08],[.94,.19],[.47,.04],[.24,.13],[.04,-.21]],'#475d59')
  p([[-.36,-.36],[-.08,-.86],[.09,-.64],[.19,-.69],[.36,-.4],[.12,-.54],[.1,-.45],[-.05,-.58],[-.11,-.38],[-.17,-.5]],'#e2dfc4')
  p([[-.57,-.13],[-.23,-.36],[-.43,-.08],[-.4,-.15],[-.77,.12]],'#bbc2a8')
  p([[.22,-.46],[.49,-.14],[.25,-.28],[.3,-.16]],'#839188')
  for(let i=0;i<5;i++)line(c,x+s*(.18+i*.055),y+s*(-.19+i*.045),x+s*(.27+i*.055),y+s*(-.05+i*.045),'#243e38',s*.018)
}
function hillContours(c,x,y){
  c.save();c.translate(x,y);c.rotate(noise(Math.round(x),Math.round(y))-.5)
  for(let n=0;n<6;n++){
    c.beginPath()
    const w=135+19*n,h=63+16*n
    for(let i=0;i<=48;i++){
      const a=i*Math.PI/24,r=1+.13*Math.sin(a*3+n*.14)+.08*Math.sin(a*5+.8)+.034*Math.cos(a*8)
      const u=Math.cos(a)*w*r,v=Math.sin(a)*h*r-18
      if(i)c.lineTo(u,v);else c.moveTo(u,v)
    }
    c.closePath();c.lineWidth=1.7;c.strokeStyle='#d4d39547';c.stroke()
  }
  c.restore()
}
function stream(c,x,y,detail){
  c.save();c.translate(x,y)
  c.beginPath();c.moveTo(-248,-104);c.bezierCurveTo(-59,-205,-98,-2,12,9);c.bezierCurveTo(138,21,62,156,248,76)
  for(const [color,width] of [['#2a4a3d',66],['#899e76',53],['#1f555c',46],['#388793',37],['#60b0b1',24],['#88c4bc',3]]){
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  if(detail){
    for(const [a,b] of [[-170,-168],[-133,-193],[140,62],[174,69],[-187,-79],[116,173]])pine(c,a,b,34,'#74945a')
    for(const [a,b] of [[-202,-124],[-158,-112],[137,110],[199,84],[110,85]])line(c,a,b,a+24,b-4,'#d1ebd4',3)
  }
  c.restore()
}

function boulder(c,x,y,r,seed){
  const rx=r*(1.12+seed*.28),ry=r*(.72+(1-seed)*.22)
  poly(c,[[x-rx*.85,y+ry*.28],[x+rx*1.12,y+ry*.42],[x+rx*.75,y-ry*.18],[x-rx*.2,y+ry*.05]],'#0c1e1a66')
  poly(c,[
    [x-rx,y+ry*.18],[x-rx*.72,y-ry*.58],[x-rx*.12,y-ry*.92],
    [x+rx*.58,y-ry*.68],[x+rx*.98,y-.05*ry],[x+rx*.64,y+ry*.44],[x-rx*.48,y+ry*.46]
  ],'#3f504c')
  poly(c,[
    [x-rx*.88,y+ry*.12],[x-rx*.66,y-ry*.52],[x-rx*.12,y-ry*.86],
    [x+rx*.22,y-ry*.32],[x-rx*.18,y+ry*.16]
  ],'#7a8981')
  poly(c,[
    [x-rx*.56,y-ry*.48],[x-rx*.12,y-ry*.84],[x+rx*.28,y-ry*.54],[x-rx*.08,y-ry*.34]
  ],'#a7b3a8')
  line(c,x-rx*.1,y-ry*.3,x+rx*.42,y+ry*.18,'#253431',Math.max(1,r*.09))
}
function crag(c,x,y,s,seed){
  const p=(pts,col)=>poly(c,pts.map(([a,b])=>[x+a*s,y+b*s]),col)
  p([[-.95,.25],[1.1,.28],[.72,-.05],[-.45,.06]],'#0a1d1966')
  p([[-.88,.22],[-.62,-.36],[-.18,-.78],[.15,-.56],[.42,-.66],[.86,.18],[.25,.28],[-.48,.26]],'#374844')
  p([[-.82,.18],[-.58,-.34],[-.18,-.76],[.02,-.24],[-.26,.18]],'#6e7e77')
  p([[.02,-.24],[.16,-.54],[.41,-.64],[.54,-.16],[.18,.2]],'#5b6d66')
  p([[-.45,-.36],[-.18,-.76],[.02,-.48],[-.22,-.32]],'#9ea99e')
  if(seed>.5)p([[.22,-.46],[.41,-.64],[.52,-.36],[.32,-.32]],'#96a298')
}
function lowHill(c,x,y,s,seed){
  const p=(pts,col)=>poly(c,pts.map(([a,b])=>[x+a*s,y+b*s]),col)
  // 柔和丘陵/荒野山包（无雪顶，区别于可点击的山地据点）
  c.save();c.globalAlpha=.45
  c.beginPath();c.ellipse(x,y+s*.14,s*1.12,s*.4,0,0,Math.PI*2);c.strokeStyle='#cfc98e48';c.lineWidth=1.4;c.stroke()
  c.restore()
  p([[-1.02,.24],[-.66,-.16],[-.22,-.44],[.16,-.32],[.58,-.48],[1.04,.22],[.44,.32],[-.45,.30]],'#2c433b')
  p([[-.96,.20],[-.62,-.14],[-.22,-.42],[.02,-.06],[-.32,.22]],'#5d7463')
  p([[.02,-.06],[.18,-.30],[.58,-.46],[.66,-.04],[.24,.22]],'#667c6a')
  p([[-.46,-.16],[-.22,-.42],[-.04,-.22],[-.28,-.12]],'#889b82')
  if(seed>.45)p([[.36,-.26],[.58,-.46],[.74,-.20],[.52,-.18]],'#889b82')
  boulder(c,x-s*.48,y+s*.18,s*.16,seed)
  boulder(c,x+s*.54,y+s*.14,s*.13,1-seed)
}
function wildRidge(c,x,y,s,seed){
  const p=(pts,col)=>poly(c,pts.map(([a,b])=>[x+a*s,y+b*s]),col)
  // 荒野连绵低山脉（青岩褐石色调，丰富大地图地貌层次）
  c.save();c.globalAlpha=.38
  for(const k of [1,1.22]){
    c.beginPath();c.ellipse(x,y+s*.12,s*1.25*k,s*.44*k,0,0,Math.PI*2)
    c.strokeStyle='#d4d19442';c.lineWidth=1.5;c.stroke()
  }
  c.restore()
  p([[-1.2,.24],[-.84,-.24],[-.46,-.56],[-.12,-.36],[.26,-.68],[.66,-.28],[1.18,.22],[.56,.30],[-.52,.28]],'#273b36')
  p([[-1.12,.20],[-.78,-.22],[-.46,-.54],[-.18,-.10],[-.56,.22]],'#63746b')
  p([[-.14,-.34],[.26,-.66],[.38,-.12],[.02,.20]],'#738479')
  p([[.26,-.66],[.64,-.26],[1.10,.19],[.52,.10],[.34,-.18]],'#425651')
  p([[-.64,-.28],[-.46,-.54],[-.28,-.30],[-.48,-.22]],'#95a395')
  p([[.06,-.44],[.26,-.66],[.42,-.38],[.22,-.32]],'#a6b3a4')
  if(seed>.5)crag(c,x-s*.72,y+s*.22,s*.24,seed)
  else crag(c,x+s*.68,y+s*.20,s*.22,1-seed)
}

const isCompactDevice=()=>typeof window!=='undefined'&&(Math.min(window.innerWidth||9999,window.innerHeight||9999)<=520||!!window.matchMedia?.('(pointer: coarse)').matches)
let worldDecorCache=null,worldDecorKey=''
function paintWorldDecor(c,bounds,landmarks,left,top,right,bottom,detail,zoom){
  const nearLandmark=(px,py,pad)=>landmarks.some(s=>Math.abs(s.x-px)<pad&&Math.abs(s.y-py)<pad)
  // 荒野连绵山丘与岩峰（大尺度地貌，避开据点与农田，缩小视角也清晰可见）
  if(zoom>=.15){
    for(let i=Math.floor(left/620);i<right/620;i++)for(let j=Math.floor(top/520);j<bottom/520;j++){
      const seed=noise(i*17+3,j*29+7)
      if(seed>.34)continue
      const px=(i+.2+seed*1.8)*620,py=(j+.2+noise(j*13+5,i*19+11)*.6)*520
      if(nearLandmark(px,py,220))continue
      const size=62+noise(i+41,j+13)*42
      if(seed<.17)wildRidge(c,px,py,size,seed*5)
      else lowHill(c,px,py,size*.82,seed*3)
    }
  }
  if(detail){
    for(let i=Math.floor(left/210);i<right/210;i++)for(let j=Math.floor(top/180);j<bottom/180;j++){
      const seed=noise(i,j),px=(i+seed)*210,py=(j+noise(j,i))*180
      if(seed<.24){
        for(let k=0;k<4;k++)pine(c,px+Math.sin(k*4+seed*19)*43,py+k*14,31+noise(i,j+k)*48,k%2?'#547f54':'#67895b')
      }else if(seed<.40){
        if(nearLandmark(px,py,95))continue
        const count=2+Math.floor(noise(i+7,j+3)*3)
        for(let k=0;k<count;k++){
          const s2=noise(i+k*5,j+k*11)
          boulder(c,px+Math.cos(k*2.3+seed*9)*28,py+Math.sin(k*2.3+seed*9)*16,10+s2*13,s2)
        }
      }else if(seed<.52){
        if(nearLandmark(px,py,115))continue
        crag(c,px,py,24+noise(i+19,j)*22,noise(j+7,i))
      }else if(seed<.63){
        if(nearLandmark(px,py,140))continue
        lowHill(c,px,py,34+noise(i+31,j+5)*20,noise(i,j+17))
      }else if(seed<.77){
        for(let k=0;k<4;k++){
          const a=px+k*13,b=py+noise(i+k,j)*24,r=8+noise(k,j)*7
          circle(c,a,b,r,'#193e32');circle(c,a-2,b-4,r*.91,'#51764a')
          circle(c,a-r*.35,b-r*.61,r*.54,'#779358')
        }
      }else{
        for(let k=0;k<5;k++){
          const a=px+k*13,b=py+noise(i+k,j)*29
          line(c,a,b,a+6,b-10,'#b7be797a',2);line(c,a,b,a-6,b-7,'#98ad7080',2)
        }
      }
    }
  }
  for(const site of landmarks){
    const {x:a,y:b,type}=site
    if(a<left||a>right||b<top||b>bottom)continue
    if(type==='mountain'){
      if(detail)hillContours(c,a,b)
      peak(c,a-85,b+25,86);peak(c,a+88,b+31,77);peak(c,a+17,b-18,130)
    }else if(type==='forest'){
      for(let i=0;i<(detail?19:5);i++){
        const u=noise(i,Math.floor(a))
        pine(c,a+Math.sin(i*2.4)*123,b-85+i*(detail?10:40),46+38*u,u>.52?'#8fac62':'#62905b')
      }
    }else if(type==='river')stream(c,a,b,detail)
  }
}
function getWorldDecorCache(bounds,landmarks){
  const key=`${bounds.x},${bounds.y},${bounds.w},${bounds.h}:${landmarks.length}`
  if(worldDecorCache&&worldDecorKey===key)return worldDecorCache
  const scale=isCompactDevice()?.28:.35
  const cw=Math.max(1,Math.round(bounds.w*scale)),ch=Math.max(1,Math.round(bounds.h*scale))
  const surface=typeof OffscreenCanvas==='function'?new OffscreenCanvas(cw,ch):globalThis.document?.createElement?.('canvas')
  if(!surface?.getContext)return null
  surface.width=cw;surface.height=ch
  const layer=surface.getContext('2d')
  if(!layer)return null
  layer.scale(scale,scale);layer.translate(-bounds.x,-bounds.y)
  paintWorldDecor(layer,bounds,landmarks,bounds.x,bounds.y,bounds.x+bounds.w,bounds.y+bounds.h,true,1)
  worldDecorCache={surface,scale};worldDecorKey=key
  return worldDecorCache
}

export function baseRegionMap(c,bounds,landmarks,territories,view,zoom){
  const {x,y,w,h}=bounds,detail=zoom>=.23
  if(relief===undefined)relief=buildRelief()
  if(relief)c.drawImage(relief,x,y,w,h)
  else tint(c,x,y,w,h,'#415e4a','#284b40')
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
  const left=view.x-300,top=view.y-300,right=view.x+view.w+300,bottom=view.y+view.h+300
  const step=detail?200:800
  c.strokeStyle='#e5e7bc1a';c.lineWidth=1/zoom;c.beginPath()
  for(let i=Math.ceil(left/step)*step;i<right;i+=step){c.moveTo(i,top);c.lineTo(i,bottom)}
  for(let j=Math.ceil(top/step)*step;j<bottom;j+=step){c.moveTo(left,j);c.lineTo(right,j)}
  c.stroke()
  controlRegions(c,territories,landmarks)
  const cached=getWorldDecorCache(bounds,landmarks)
  if(cached){
    // 仅裁剪绘制当前视野范围内的预渲染地貌，避免每帧重绘数千棵树与岩石。
    const vx0=Math.max(x,view.x-40),vy0=Math.max(y,view.y-40)
    const vx1=Math.min(x+w,view.x+view.w+40),vy1=Math.min(y+h,view.y+view.h+40)
    if(vx1>vx0&&vy1>vy0){
      const sx=(vx0-x)*cached.scale,sy=(vy0-y)*cached.scale
      const sw=(vx1-vx0)*cached.scale,sh=(vy1-vy0)*cached.scale
      c.drawImage(cached.surface,sx,sy,sw,sh,vx0,vy0,vx1-vx0,vy1-vy0)
    }
  }else{
    paintWorldDecor(c,bounds,landmarks,left,top,right,bottom,detail,zoom)
  }
  c.restore()
  box(c,x,y,w,h,null,0,'#c6b379')
}

export function villageFields(c,fields,activeFields,zoom){
  for(const f of fields){
    const x=f.x-f.w/2,y=f.y-f.h/2,working=activeFields.has(f.id)
    box(c,x-3,y+4,f.w+6,f.h,'#172e22a6',6)
    box(c,x,y,f.w,f.h,working?'#967c37':'#465431',4,working?'#f6cf64':'#b2b976')
    for(let i=0;i<3;i++){
      const a=x+5+i*61
      box(c,a,y+5,57,f.h-10,working?'#bd9846':['#80914c','#a29b55','#859b52'][i],2)
      if(zoom<.32)continue
      for(let k=0;k<6;k++){
        const b=y+13+k*15
        line(c,a+2,b,a+55,b,'#3a4a28ad',4)
        line(c,a+2,b-3,a+55,b-3,'#d9d388a8',2)
        if(zoom>=.45)for(let stem=6;stem<55;stem+=12)line(c,a+stem,b,a+stem+5,b-7,'#cad575',2)
      }
    }
  }
}

export function mapFlag(c,x,y,color,height=44){
  const a=x-17,b=y-height
  line(c,a+1,b,a+1,y,'#172a26',5);line(c,a,b,a,y,'#eddbaf',2.5)
  circle(c,a,b-1,2.6,'#ffe6a5')
  c.beginPath();c.moveTo(a,b);c.bezierCurveTo(a+15,b-5,a+22,b+9,a+39,b+3)
  c.lineTo(a+34,b+14);c.lineTo(a+39,b+25);c.bezierCurveTo(a+22,b+30,a+18,b+17,a,b+22)
  c.closePath();c.fillStyle=color;c.fill();c.lineWidth=1;c.strokeStyle='#162e30aa';c.stroke()
  poly(c,[[a+18,b+3],[a+25,b+6],[a+21,b+23],[a+15,b+21]],'#00000020')
  star(c,a+9,b+11,6,'#fff3cf')
}

// 手绘屋檐、夯土墙与瞭望楼。所有建筑共用底部锚点，旗杆落在屋脊上。
function house(c,x,y,s,roof){
  c.save();c.translate(x,y);c.scale(s,s)
  box(c,-17,-22,34,22,'#e4bd78',1,'#302a20')
  box(c,6,-22,11,22,'#a57247')
  box(c,-10,-14,8,14,'#49382a');box(c,1,-12,4,6,'#463327')
  box(c,9,-12,4,6,'#3b3024')
  poly(c,[[-23,-19],[-12,-33],[10,-33],[23,-19],[6,-16]],'#352d23')
  poly(c,[[-21,-21],[-10,-32],[10,-32],[5,-20]],roof)
  poly(c,[[5,-20],[10,-32],[20,-21]],'#693b2e')
  line(c,-11,-33,12,-33,'#ffe1a3',2)
  for(let i=0;i<3;i++)line(c,-7+i*6,-30,-14+i*7,-22,'#ffdda063',1)
  c.restore()
}
function hqRedStarBadge(c,x,y,r=16){
  c.save();c.translate(x,y)
  circle(c,0,2,r+1.5,'#091512cc')
  circle(c,0,0,r,'#8e241b')
  circle(c,0,0,r-1.5,'#f4cb66')
  circle(c,0,0,r-4,'#fff2c7')
  ring(c,0,0,r-4,'#b98a2f',1)
  star(c,0,0,r*.66,'#d9261e')
  star(c,0,0,r*.32,'#ff6652')
  c.restore()
}
export function siteArt(c,type,color,selected,eligible,terrainType=type){
  const main=type==='base',artType=main?(terrainType&&terrainType!=='base'?terrainType:'village'):type
  const city=artType==='city',r=main?37:type==='city'?30:24
  if(selected||eligible){
    ring(c,0,0,r+5,selected?'#fff3ac':'#ffe28b',selected?3:1.5)
    if(selected)brackets(c,-r-9,-r-9,(r+9)*2,(r+9)*2,'#fff4c2')
  }
  circle(c,0,3,r+2,'#0d211f99');circle(c,0,0,r+1,'#132421')
  ring(c,0,0,r-1,color,main?2.5:2)
  if(main)ring(c,0,0,r-4.5,'#f4cb6688',1)
  c.save()
  if(city){
    c.scale(r/35,r/35)
    house(c,0,-1,1,'#c55137')
    house(c,-24,11,.63,'#ac5438');house(c,24,11,.63,'#ac5438')
    box(c,-29,-1,58,21,'#b58053',1,'#33251d')
    box(c,-28,0,56,5,'#e5b970')
    for(let k=-27;k<28;k+=10)box(c,k,-5,6,6,'#efcf8a')
    box(c,-7,7,14,14,'#342921',6);box(c,-7,15,14,6,'#342921')
    star(c,0,-12,6,'#ae3426')
  }else if(artType==='village'){
    if(main)c.scale(1.18,1.18)
    house(c,10,6,.65,'#ad5c37');house(c,-6,13,.83,'#ce7840')
  }else if(artType==='mountain'){
    if(main)c.scale(1.18,1.18)
    peak(c,-7,4,19);peak(c,9,9,16)
  }else if(artType==='forest'){
    if(main)c.scale(1.14,1.14)
    pine(c,10,12,25,'#96c961');pine(c,-10,12,25,'#73bd69');pine(c,0,17,35,'#b0d971')
  }else{
    icon(c,'river',0,1,main?34:29,main?'#4da8c9':color)
  }
  c.restore()
  if(main)hqRedStarBadge(c,25,-23,15.5)
}

export function overviewPin(c,site,color,owner,selected,eligible,picking){
  const city=site.type==='city',base=site.type==='base'
  if(selected){
    circle(c,0,0,67,'#663a20')
    ring(c,0,0,76,'#fff2bb',11)
    brackets(c,-99,-99,198,198,'#fff6da')
  }
  if(eligible){
    circle(c,0,0,58,'#162923')
    circle(c,0,0,49,selected?'#fff7d4':'#ffcf65')
    poly(c,[[-34,0],[0,-30],[34,0],[24,0],[24,23],[6,23],[6,5],[-6,5],[-6,23],[-24,23],[-24,0]],'#422d17')
  }else{
    const r=base?46:city?32:25
    circle(c,0,0,r+6,'#132d26')
    circle(c,0,0,r,picking?(owner==='neutral'?'#748575':owner==='enemy'?'#548bc1':'#da6956'):color)
    if(base)hqRedStarBadge(c,0,0,30)
    if(!picking)text(c,site.name,0,55,21,color,700,'center')
  }
}
export function plate(c,x,half,height,fill,color,active){
  const border=active?'#fff0b3':color
  const anchor=x-Math.sign(x)*Math.min(Math.abs(x),half-10)
  box(c,x-half+1,33,half*2,height,'#0a1d1c66',5)
  box(c,x-half,30,half*2,height,fill,5,border)
  line(c,x-half+9,56,x+half-9,56,'#f5e7b939')
  poly(c,[[anchor-5,30],[0,24],[anchor+5,30]],border)
}
export function compass(c,x,y,r){
  c.save();c.translate(x,y);c.scale(r/48,r/48)
  circle(c,0,0,48,'#102523ce')
  ring(c,0,0,47,'#c0ad75',1.4);ring(c,0,0,38,'#907e51')
  for(let i=0;i<40;i++){
    c.rotate(Math.PI/20)
    line(c,0,-45,0,i%5?-42:-38,'#c9bc90',i%5?1:2)
  }
  for(let i=0;i<8;i++){
    const span=i%2?19:34
    poly(c,[[0,-span],[-7,-6],[0,0]],i===0?'#ff8864':'#eed499')
    poly(c,[[0,-span],[7,-6],[0,0]],i===0?'#bb4737':'#99825a')
    c.rotate(Math.PI/4)
  }
  circle(c,0,0,5,'#152822');circle(c,0,0,3,'#e6c385')
  c.restore()
}
function ridges(c,x,y,w,h){
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
  for(let k=0;k<3;k++){
    const points=[[x,y+h]]
    for(let i=0;i<=80;i++){
      const t=i/80,peak=Math.sin(t*11+k*2)*.1+Math.cos(t*17+k)*.08+noise(i,k)*.08
      points.push([x+t*w,y+h*(.3+k*.21+peak)])
    }
    points.push([x+w,y+h]);poly(c,points,['#345047','#243d37','#132924'][k])
  }
  for(let i=0;i<20;i++)pine(c,x+w*noise(i,8),y+h+3,10+h*.28*noise(i,5),'#30483b')
  c.restore()
}
export function atlasMargins(c,v,margin,picking){
  if(margin<=0)return
  for(const x of [v.x,v.x+v.w-margin]){
    tint(c,x,v.y,margin,v.h,'#152e2b','#203d34')
    ridges(c,x,v.y+v.h-169,margin,169)
  }
  if(margin<181||!picking)return
  // 保持图例在手机安全区内。
  const x=(v.x+margin)/2,right=1440-x
  if(x<89)return
  compass(c,x,270,63);text(c,'北',x,184,19,C.gold,700,'center')
  text(c,'战 区 全 图',x,377,21,C.ink,700,'center')
  line(c,x-60,404,x+60,404,'#b9a46c77')
  text(c,'拖动地图查看',x,438,16,C.muted,500,'center')
  text(c,'双指或滚轮缩放',x,467,16,C.muted,500,'center')
  text(c,'地图图例',right,215,22,C.ink,700,'center')
  line(c,right-66,243,right+66,243,'#b9a46c77')
  for(const [i,[label,col]] of [['可选据点','#ffcf65'],['敌军驻防','#62acff'],['我方驻防','#ff735b'],['其他地区','#748575']].entries()){
    const y=286+i*55
    if(i===0){circle(c,right-54,y,15,col);icon(c,'village',right-54,y,22,'#2f2818')}
    else if(i===3)circle(c,right-54,y,7,col)
    else{line(c,right-62,y-13,right-62,y+13,C.muted,2);poly(c,[[right-61,y-13],[right-41,y-10],[right-43,y+3],[right-61,y]],col)}
    text(c,label,right-23,y,18,i===0?C.gold:C.ink,600)
  }
}
export function mapFrame(c,v){
  tint(c,v.x,0,v.w,106,'#203630','#101f1e')
  tint(c,v.x,692,v.w,118,'#1b302b','#0f211e')
  for(const y of [105,692]){
    line(c,v.x,y,v.x+v.w,y,'#c6ad74',2)
    for(let i=0;i<3;i++)for(const x of [26+i*10,1390+i*10])line(c,x,y,x+5,y+(y===105?-7:7),'#d9bc79',3)
  }
}
export function crest(c,x,y){
  c.save();c.translate(x,y)
  for(const k of [-1,1]){
    for(let i=0;i<5;i++){
      const a=k*(16+i*3),b=24-i*6
      poly(c,[[a,b],[a+k*8,b-1],[a+k*12,b-8],[a+k*4,b-6]],'#b89657')
    }
  }
  poly(c,[[-25,-26],[25,-26],[21,11],[0,30],[-21,11]],'#efce8a')
  poly(c,[[-22,-23],[22,-23],[18,10],[0,26],[-18,10]],'#843a2d')
  poly(c,[[0,-23],[22,-23],[18,10],[0,26]],'#a4482d')
  star(c,0,-4,18,'#ffe19a')
  line(c,-7,12,0,17,'#f2c97a',2);line(c,0,17,7,12,'#f2c97a',2)
  c.restore()
}
export function title(c,value,x,y,size){
  c.font=`bold ${size}px "STKaiti", "KaiTi", "Songti SC", "SimSun", serif`
  c.textAlign='left';c.textBaseline='middle';c.fillStyle=C.ink;c.fillText(value,x,y)
}
export function buttonFace(c,x,y,w,h,style){
  const accent=style==='accent',gold=style==='gold',active=style==='active'
  const [a,b,edge]=accent?['#f5d491','#d6a763','#ffe6aa']:active?['#4a7d58','#2f5c3e','#92d19e']:gold?['#9b5436','#773a27','#e29567']:style==='dark'?['#385449','#253f37','#708473']:['#2a423c','#203530','#536b5e']
  box(c,x,y+2,w,h,'#06110f66',5)
  tint(c,x,y,w,h,a,b,5,edge)
  line(c,x+5,y+1.5,x+w-5,y+1.5,accent?'#fff6d4ad':active?'#c9f3d280':'#ffffff13')
  return accent?'#2c281e':C.ink
}
export function modalFrame(c){
  box(c,271,139,900,550,'#05100e80',10)
  box(c,270,130,900,550,C.panel,9,'#947f52')
  c.save();c.beginPath();c.rect(272,132,896,109);c.clip()
  tint(c,272,132,896,109,'#263f36',C.panel)
  c.globalAlpha=.55;ridges(c,272,133,896,109)
  c.restore()
  box(c,287,161,5,36,C.gold,1)
  line(c,272,241,1168,241,'#67785a')
  line(c,312,241,401,241,C.gold,3)
  brackets(c,270,130,900,550,'#d8bc80')
}

const BATTLE_PALETTES={
  village:['#243526','#2e3826'],
  forest:['#122b23','#193125'],
  mountain:['#222826','#2b2e29'],
  river:['#192f34','#1e3330'],
  city:['#24292b','#2c302e'],
  plains:['#273423','#303924'],
  suburb:['#262c2b','#2f342e'],
}
function drawChineseRoof(c,x,y,w,h,ridgeCol='#9aa7aa',tileCol='#4c575a',edgeCol='#23292b'){
  const l=x-w/2,t=y-h/2
  box(c,l+4,t+5,w,h,'rgba(5,10,10,.45)',2)
  box(c,l,t,w,h,tileCol,2,edgeCol)
  // 瓦垄与歇山屋脊
  const horiz=w>=h
  if(horiz){
    for(let rx=l+9;rx<l+w-6;rx+=9)line(c,rx,t+3,rx,t+h-3,'rgba(24,30,32,.48)',1)
    line(c,l+6,y,l+w-6,y,ridgeCol,2.5)
    line(c,l+2,t+2,l+8,y,ridgeCol,1.4);line(c,l+2,t+h-2,l+8,y,ridgeCol,1.4)
    line(c,l+w-2,t+2,l+w-8,y,ridgeCol,1.4);line(c,l+w-2,t+h-2,l+w-8,y,ridgeCol,1.4)
  }else{
    for(let ry=t+9;ry<t+h-6;ry+=9)line(c,l+3,ry,l+w-3,ry,'rgba(24,30,32,.48)',1)
    line(c,x,t+6,x,t+h-6,ridgeCol,2.5)
    line(c,l+2,t+2,x,t+8,ridgeCol,1.4);line(c,l+w-2,t+2,x,t+8,ridgeCol,1.4)
    line(c,l+2,t+h-2,x,t+h-8,ridgeCol,1.4);line(c,l+w-2,t+h-2,x,t+h-8,ridgeCol,1.4)
  }
}
// 城楼和街区共用瓦面。亮坡朝北，檐下露出木廊，侧厢旋转后沿院墙布置。
function lantern(c,x,y){
  line(c,x,y-11,x,y+13,'#e3ae54',2)
  oval(c,x,y,6,8,'#9a3423')
  oval(c,x-1,y-1,4,6,'#ee6840')
  line(c,x-2,y-4,x-2,y+2,'#ffc366',2)
}
function cityRoof(c,x,y,w,h,scheme='jade'){
  if(w<h){
    c.save();c.translate(x,y);c.rotate(Math.PI/2)
    cityRoof(c,0,0,h,w,scheme)
    c.restore();return
  }
  const [bright,shade,trim]={
    jade:['#638c89','#31535b','#bcc6a9'],slate:['#7b9195','#394f60','#b8c9c1'],
    amber:['#dfa752','#954c27','#ffdb86'],clay:['#b9734c','#743e30','#ecb580']
  }[scheme]
  const a=w/2,b=h/2,r=a-Math.min(b*.82,a*.58)
  c.save();c.translate(x,y)
  box(c,-a+6,-b+8,w,h+5,'#0c1819a6',3)
  box(c,-a+6,b-4,w-12,12,'#542820',1,'#27191b')
  for(let u=-a+9;u<a-8;u+=17)box(c,u,b,8,5,'#e9bb73')
  for(const side of [-1,1]){
    poly(c,[[-r,0],[r,0],[a,side*b],[-a,side*b]],side<0?bright:shade)
    for(let i=1,n=Math.ceil(w/6);i<n;i++){
      const k=2*i/n-1
      line(c,k*r,0,k*a,side*b,'#14212c87',2)
      line(c,k*r+1,0,k*a+1,side*b,'#f9efbf4d',1)
    }
    poly(c,[[side*r,0],[side*a,b],[side*a,-b]],side<0?shade:'#22363abd')
    for(const v of [-b,b]){
      line(c,side*r,0,side*(a+2),v,trim,2.5)
      line(c,side*(a-9),v,side*(a+4),v-4,trim,2)
    }
    line(c,-a,side*b,a,side*b,trim,2)
  }
  line(c,-r-5,-2,r+5,-2,'#182728',6)
  line(c,-r-5,-3,r+5,-3,trim,3)
  for(const d of [-1,1])circle(c,d*(r+5),-5,3,trim)
  c.restore()
}
function watchTower(c,x,y,size,flagColor='#286db6'){
  c.save();c.translate(x,y);c.scale(size/100,size/100)
  box(c,-48,-36,96,89,'#1c2729a8',4)
  box(c,-46,-40,92,86,'#838981',3,'#292f30')
  cityRoof(c,0,5,100,60)
  for(const u of [-35,-20,20,35])box(c,u-3,-6,6,31,'#b24928',1,'#582a19')
  cityRoof(c,0,-14,76,46,'amber')
  for(const u of [-37,37])lantern(c,u,29)
  mapFlag(c,15,-21,flagColor,46)
  c.restore()
}
function drawSiegeBuilding(c,b){
  const {x,y,w,h,kind}=b,l=x-w/2,t=y-h/2
  c.save()
  box(c,l+6,t+9,w+4,h,'#121b1d88',4)
  box(c,l,t,w,h,'#353d3a',3,'#182320')
  box(c,l+4,t+4,w-8,h-9,'#ada889',2)
  box(c,l+9,t+9,w-18,h-19,'#757261',2,'#414d47')
  const rows=Math.max(2,Math.floor((h-26)/24))
  for(let i=0;i<rows;i++)line(c,l+9,t+20+i*24,l+w-9,t+20+i*24,'#33352f40',2)
  if(h<140){
    // 小街坊保留完整屋脊，按用途细分粮栈、县府与沿街店铺。
    const shop=kind==='shops',hall=kind==='hall'
    const roofCol=kind==='granary'?'amber':shop?'clay':kind==='academy'||hall?'jade':'slate'
    cityRoof(c,x,y-7,w-13,h-25,roofCol)
    if(hall)cityRoof(c,x,y-18,w*.66,h*.42,'amber')
    if(shop){
      const count=Math.floor(w/14)
      for(let i=0;i<count;i++)box(c,l+9+i*(w-18)/count,t+h-22,(w-18)/count,17,i%2?'#f3d6a0':'#b74729',2)
    }else{
      for(const u of [-1,1]){
        if(kind==='granary')box(c,x+u*w*.35-9,t+h-23,18,15,'#aa753d',1,'#523827')
        else lantern(c,x+u*w*.32,t+h-9)
      }
    }
  }else if(kind==='shops'){
    const sx=w*.24,sy=h*.24,rw=Math.max(46,w*.43),rh=Math.max(40,h*.29)
    for(const u of [-1,1])for(const v of [-1,1]){
      const a=x+u*sx,yy=y+v*sy
      cityRoof(c,a,yy-5,rw,rh,u===v?'clay':'slate')
      const stalls=Math.max(3,Math.floor(rw/12))
      for(let j=0;j<stalls;j++)box(c,a-rw*.42+j*(rw*.84/stalls),yy+rh*.3,rw*.72/stalls,10,j%2?'#f2d096':v===u?'#913825':'#39776f',2)
    }
  }else if(kind==='granary'||kind==='barracks'){
    const rh=Math.max(42,Math.min(60,h*.3))
    for(const d of [-1,1]){
      cityRoof(c,x,y+d*(h*.26)-3,w-24,rh,kind==='granary'?'amber':'slate')
      for(let j=0;j<2;j++){
        const a=x+d*(w*.22+j*13)
        box(c,a-5,y-6,10,13,'#a67542',1,'#473924')
        line(c,a-4,y-5,a+4,y+5,'#dfbd7b',2)
      }
    }
  }else{
    const hall=kind==='hall',school=kind==='academy'
    const topH=Math.min(48,h*.24),sideW=Math.min(30,w*.17),sideH=Math.max(46,h*.44)
    cityRoof(c,x,t+topH*.65,w-12,topH,hall?'clay':school?'jade':'slate')
    if(hall)cityRoof(c,x,t+topH*.38,w-46,Math.max(24,topH*.76),'amber')
    for(const d of [-1,1]){
      cityRoof(c,x+d*(w/2-sideW*.68),y+2,sideW,sideH,school?'clay':'jade')
      if(w>=165)copse(c,x+d*w*.21,y+d*h*.13,12,7,3,24)
    }
    cityRoof(c,x,t+h-22,w-16,Math.min(30,h*.17),'slate')
    cityRoof(c,x,t+h-24,Math.min(60,w*.38),Math.min(26,h*.15),hall?'amber':'clay')
    for(const u of [-Math.min(22,w*.18),Math.min(22,w*.18)])lantern(c,x+u,t+h-8)
  }
  c.restore()
}
// 局部坐标以城外为上方，所有朝向共用一套门枢、门扇和门洞。
function gateLeaf(c,length,swing){
  c.save();c.rotate(swing*Math.PI/2)
  // 包铁榆木双扉：上沿亮边、横箍、铜钉及靠近合缝的铜环。
  box(c,-4,-6,length+6,20,'#0a1011a6',3)
  box(c,-3,-8,length+3,16,'#371814',2,'#170f0d')
  for(let i=0;i<5;i++){
    const w=length/5
    box(c,i*w,-6,w-1,12,i%2?'#903b24':'#ae5030',1)
    line(c,i*w,-5,(i+1)*w-1,-5,'#ea8650',1.7)
  }
  for(const v of [-7,6])line(c,0,v,length,v,'#322a24',2)
  for(const x of [6,length*.5,length-5]){
    box(c,x-2.6,-8,5.2,16,'#252d2e',1)
    for(const y of [-5,5])circle(c,x,y,1.5,'#f2c36f')
  }
  ring(c,length-9,0,3.2,'#f8ca77',1.6)
  c.restore()
  circle(c,0,0,5.8,'#322d25');circle(c,0,0,3.6,'#daa454');circle(c,-1,-1,1.5,'#fff2c9')
}
function gatePassage(c,half,t,broken){
  const span=half-10
  // 接通桥面与内街的错缝青石板。门洞深处遮光，两端石阶压亮边。
  box(c,-span,-t/2-7,span*2,t+14,'#403f34')
  const depth=t+12
  for(let i=0;i<7;i++){
    const x=-span+i*span*2/7,width=span*2/7
    for(let j=0;j<3;j++){
      const y=(j-1-i%2*.5)*depth/2,top=Math.max(-depth/2,y),bottom=Math.min(depth/2,y+depth/2)
      if(bottom<=top)continue
      box(c,x,top,width-.7,bottom-top-.8,noise(i,j)>.5?'#a1967d':'#938b75')
      line(c,x+1,top+1,x+1,bottom-1,'#f4dfa841',1.5)
    }
  }
  for(const d of [-1,1]){
    line(c,d*22,-depth/2,d*22,depth/2,'#67593856',4)
    line(c,d*20,-depth/2,d*20,depth/2,'#f1d49461',1.6)
  }
  tint(c,-span,-t/2,span*2,t*.6,'#16202309','#1019196b')
  tint(c,-span,t*.1,span*2,t*.4,'#1019196b','#16202304')
  for(const d of [-1,1]){
    c.save();c.scale(d,1)
    box(c,span-13,-t/2,14,t,'#161c1d47')
    box(c,span,-t/2-5,half-span+5,t+10,'#282e2e',1)
    for(let j=0;j<5;j++){
      const y=-t/2+j*t/5
      box(c,span+1,y,14,t/5-1,j%2?'#5f706e':'#74827c',1)
      line(c,span+2,y,span+14,y,'#a3afa1',1.3)
    }
    for(const v of [-1,1]){
      box(c,span-5,v*t/2-7,22,14,'#434a45',1,'#242b29')
      box(c,span-4,v*t/2-7,20,10,'#aaa98e',1)
      line(c,span-3,v*t/2-6,span+15,v*t/2-6,'#e0dbb6',2)
    }
    if(broken){
      for(let j=0;j<10;j++){
        const x=span-8-noise(j,d)*26,y=(noise(j+31,d)-.5)*(t+24)
        c.save();c.translate(x,y);c.rotate(noise(j+17,d)*3)
        box(c,-6,-3,j%3?11:19,7,j%3?'#666459':'#71371f',1,'#36352c')
        line(c,-5,-2,4,-2,'#b69672',1.6);c.restore()
      }
    }
    c.restore()
  }
}
function drawSiegeGate(c,gate,siege,time){
  const {x,y,side,half,breached,sortieOpen,openedInside}=gate
  const t=siege.wallThick,vert=side==='west'||side==='east',broken=breached&&!openedInside
  const facing={north:0,east:Math.PI/2,south:Math.PI,west:-Math.PI/2}
  // 只使用战斗时间，暂停、缩放、重绘均不推进开合。攻破的门不再合拢。
  const elapsed=time-(gate.sortieChangedAt??-Infinity)
  const phase=Math.min(1,Math.max(0,elapsed/(sortieOpen ? .72 : .64)))
  const progress=breached?1:sortieOpen?phase:1-phase
  const turn=Math.max(0,(progress-.16)/.84)
  const swing=turn*turn*(3-2*turn)
  c.save();c.translate(x,y);c.rotate(facing[side])
  gatePassage(c,half,t,broken)
  for(const d of [-1,1]){
    // 两侧门楼常驻，屋檐下的红柱与门洞齐平。
    const u=d*(half+21)
    box(c,u-19,-t/2-3,38,t+6,'#433f32',2,'#28251f')
    for(const v of [-1,1])box(c,u-15,v*t*.4-5,30,10,'#8e382b',2,'#381e15')
    cityRoof(c,u,0,36,t+14,'clay')
    if(!broken){
      c.save();c.translate(-d*(half-12),-t/2+6);c.scale(d,1)
      gateLeaf(c,half-12,swing)
      c.restore()
    }
  }
  // 俯视剖面：开门时隐去横跨通道的屋顶，保留两侧门楼和门扇。
  if(progress<.24){
    c.save()
    c.globalAlpha=(1-progress/.24)**2
    cityRoof(c,0,4,half*2-6,t-14,'jade')
    cityRoof(c,0,-5,half*1.37,t*.51,'amber')
    c.restore()
  }
  c.restore()
  for(const d of [-1,1])lantern(c,vert?x:x+d*(half+3),vert?y+d*(half+3):y)
}
// 攻城战场的城门状态与建筑地名文字 UI 统一绘制在最顶层，避免被房屋掩体、城墙或城楼遮挡；城内建筑与鼓楼广场名牌自带盾牌标识。
export function siegeLabels(c,siege){
  if(!siege)return
  c.save()
  const {cx,cy,buildings,gates}=siege
  const drawPlate=(x,y,label,bg,stroke,ink,compact=false)=>{
    const fs=compact?15:19,pad=compact?34:44,hh=compact?13:16
    const width=label.length*fs+pad
    box(c,x-width/2,y-hh,width,hh*2,bg,5,stroke)
    coverShield(c,x-width/2+(compact?14:18),y,compact?.50:.62)
    text(c,label,x+(compact?9:11),y,fs,ink,700,'center')
  }
  drawPlate(cx,cy,'鼓楼广场','#2c3734ef','#bca675','#f1daa9')
  for(const b of buildings||[])drawPlate(b.x,b.y,b.name,'#141e20ef','#cbac71','#fff1cf',b.w<165)
  for(const gate of gates||[]){
    const {x,y,side,hp,maxHp,breached,sortieOpen,name}=gate
    if(!breached){
      const ratio=Math.max(0,hp/maxHp)
      const bx=side==='west'?x-145:side==='east'?x+145:x
      const by=side==='north'?y-101:side==='south'?y+101:y-48
      const playerLive=siege.defender==='player'&&!siege.preview
      if(playerLive){
        box(c,bx-82,by-22,164,44,sortieOpen?'#1d3a27ee':'#111a19ee',4,sortieOpen?'#88e69a':C.gold)
        text(c,sortieOpen?`${name}已开 · 可出城`:`${name} ${Math.ceil(hp)}/${maxHp}`,bx,by-8,sortieOpen?15:16,sortieOpen?'#b7f7c2':'#ffe7a8',700,'center')
        text(c,sortieOpen?'点击关门':'点击开门',bx,by+7,11,sortieOpen?'#ffe7a8':'#9bc4a2',600,'center')
        box(c,bx-58,by+15,116,4,'#2d3433',2);box(c,bx-58,by+15,116*ratio,4,sortieOpen?'#88e69a':'#64bafd',2)
      }else{
        box(c,bx-76,by-19,152,38,sortieOpen?'#382814ee':'#111a19ee',4,sortieOpen?'#ffcf70':C.gold)
        text(c,sortieOpen?`${name}开启·侦察`:`${name} ${Math.ceil(hp)}/${maxHp}`,bx,by-4,sortieOpen?16:18,'#ffe7a8',700,'center')
        box(c,bx-56,by+10,112,4,'#2d3433',2);box(c,bx-56,by+10,112*ratio,4,sortieOpen?'#ffcf70':'#64bafd',2)
      }
    }else{
      const bx=side==='west'?x-96:side==='east'?x+96:x
      const by=side==='north'?y-66:side==='south'?y+66:y-40
      box(c,bx-46,by-11,92,22,'#163024ee',4,C.olive)
      text(c,`${name}${gate.openedInside?'已开':'已破'}`,bx,by,16,C.olive,700,'center')
    }
  }
  c.restore()
}
// 据点俯视图。只有底图和静态工事烘焙成一张图，部队、弹道和标记仍实时绘制。
// 网页与小游戏共用战场底图缓存，避免在没有 DOM 的设备上每帧重画地形。
function battleSurface(width,height){
  const compact=isCompactDevice()||typeof window==='undefined'
  const scale=compact?.55:.85
  const w=Math.round(width*scale),h=Math.round(height*scale)
  let bitmap
  try{
    if(typeof OffscreenCanvas==='function')bitmap=new OffscreenCanvas(w,h)
    else if(globalThis.document)bitmap=document.createElement?.('canvas')
    else bitmap=globalThis.wx?.createOffscreenCanvas?.({type:'2d',width:w,height:h})
    if(!bitmap)return null
    bitmap.width=w;bitmap.height=h
    const layer=bitmap.getContext?.('2d')
    if(!layer||typeof layer.scale!=='function')return null
    layer.scale(w/width,h/height)
    return {bitmap,layer}
  }catch{return null}
}
const fieldCache=new WeakMap()
function coverShield(c,sx,y,scale=1){
  const shield=[[0,-18],[16,-13],[14,6],[0,19],[-14,6],[-16,-13]]
  for(const [s,col] of [[1.23,'#0f292a'],[1,'#bce2db'],[.73,'#275155']]){
    poly(c,shield.map(([u,v])=>[sx+u*s*scale,y+v*s*scale]),col)
  }
  poly(c,[[sx,y-10*scale],[sx+9*scale,y-7*scale],[sx+7*scale,y+3*scale],[sx,y+11*scale]],'#6da39d')
}
export function siegeCovers(c,covers){
  // 静态攻城掩体建筑已在 cityCache 的 paintCity 中一次性烘培，每帧仅绘制轻量的盾牌图标。
  for(const cover of covers||[]){
    if(!cover.labelHasShield)coverShield(c,cover.x,cover.y,.85)
  }
}
function fieldBackdrop(c,terrain,arena,covers){
  const {w,h}=arena
  let surface=fieldCache.get(covers)
  if(!surface){
    const cache=battleSurface(w,h)
    if(cache){
      paintField(cache.layer,terrain,covers)
      surface=cache.bitmap
      fieldCache.set(covers,surface)
    }
  }
  if(surface)c.drawImage(surface,0,0,surface.width,surface.height,0,0,w,h)
  else paintField(c,terrain,covers)
}
export function fieldLabels(c,covers){
  // 地名与盾牌在天气之后绘制，避免被雾和夜色遮挡。
  for(const {x,y,label} of covers){
    const w=label?label.length*30+60:0,sx=x-w/2+(label?26:0)
    if(label){
      box(c,x-w/2,y-22,w,44,'#11231ff0',8,'#bfc8a2')
      text(c,label,x+18,y+1,29,'#fff0cc',700,'center')
    }
    coverShield(c,sx,y,1)
  }
}
function oval(c,x,y,rx,ry,color){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill()
}
// 地表色块、林下碎叶和石砾在烘焙底图时生成。纹理由地形种子决定，镜头移动时不会跳动。
const soils={
  village:['#777d42','#516738','#cba84e','#504529','#f7d785'],
  forest:['#224e40','#193b34','#84a24d','#062725','#d8a855'],
  river:['#577e54','#365e49','#acbd57','#163b36','#efe4ac'],
  mountain:['#786a57','#504d45','#c89c6b','#2a2c2f','#e2ca99'],
  city:['#526848','#394c3a','#bead6e','#263d31','#e3c886'],
  plains:['#83864c','#5b6c3c','#ccb259','#53492c','#f3dc8c'],
  suburb:['#62724e','#435540','#bfa969','#2b3e33','#e6cf8e'],
}
function brokenPatch(c,x,y,rx,ry,seed,color){
  const p=[]
  for(let i=0;i<22;i++){
    const a=i*Math.PI/11,r=.72+.28*noise(seed,i)
    p.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r])
  }
  poly(c,p,color)
}
function ground(c,kind,seed){
  const [sun,shade,grass,dark,light]=soils[kind]
  tint(c,0,0,3400,1700,sun,shade)
  if(relief===undefined)relief=buildRelief()
  if(relief){c.globalAlpha=.22;c.drawImage(relief,0,0,3400,1700);c.globalAlpha=1}
  for(let i=0;i<660;i++){
    const k=seed+i,x=noise(k,6)*3400,y=noise(k,7)*1700,r=38+noise(k,3)*224
    brokenPatch(c,x,y,r,r*.64,k,(i%2?grass:dark)+(i%3?'12':'20'))
  }
  for(let i=0;i<930;i++){
    const k=i+seed,x=noise(k,193)*3400,y=noise(k,71)*1700
    const col=i%4?grass:light
    for(let j=0;j<6;j++){
      const u=x+noise(k,j)*54,v=y+noise(j,k)*28,s=3+noise(k,j+20)*8
      line(c,u+1,v+2,u+s,v+1,dark+'70',3)
      line(c,u,v,u+s*.79,v-(kind==='mountain'?1:s*.65),col+'98',2.5)
    }
  }
}
// 沿实际曲线绘制泥土路肩、两道浅车辙和间断的碎石。
function track(c,points,w){
  c.save();c.lineCap='round';c.lineJoin='round'
  c.beginPath();c.moveTo(...points[0])
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i],[a,b]=points[i+1]
    c.quadraticCurveTo(x,y,(x+a)/2,(y+b)/2)
  }
  c.lineTo(...points[points.length-1])
  const [x0,y0]=points[0],[x1,y1]=points[points.length-1]
  const inside=(x,y)=>x>0&&x<3400&&y>0&&y<1700
  for(const [s,col] of [[1.34,'#231e1738'],[1.18,'#76593293'],[1,'#987344'],[.86,'#bb9762'],[.52,'#9b784d'],[.38,'#b89461']]){
    const wash=w<55&&c.createLinearGradient?.(x0,y0,x1,y1)
    if(wash){
      const clear=col.slice(0,7)+'00'
      wash.addColorStop(0,inside(x0,y0)?clear:col)
      wash.addColorStop(.075,col);wash.addColorStop(.925,col)
      wash.addColorStop(1,inside(x1,y1)?clear:col)
    }
    c.strokeStyle=wash||col;c.lineWidth=w*s;c.stroke()
  }
  const samples=sampleTrackPoints(points,13)
  for(let i=1;i<samples.length;i++){
    const [x,y]=samples[i],[u,v]=samples[i-1],dx=x-u,dy=y-v,d=Math.hypot(dx,dy)||1
    for(let j=0;j<4;j++){
      const k=Math.floor(x+y)+j*477,off=w*(j<2?(j?1:-1)*(.43+.22*noise(k,i)):noise(k,i)-.5)
      const a=x-off*dy/d,b=y+off*dx/d
      line(c,a,b,a+dx*.57,b+dy*.57,j<2?'#4a362652':j===2?'#fff0ad63':'#78563355',j<2?3+noise(i,k)*6:2.2)
    }
  }
  c.restore()
}
function foliage(c,x,y,s,tone){
  const [shadow,mid,sun,tip]=tone
  oval(c,x+s*.14,y+s*.15,s*.48,s*.4,'#0b1d21a8')
  for(let i=0;i<11;i++){
    const a=i*2.4,r=i<8?.29:.12,u=x+s*r*Math.cos(a),v=y+s*(r*.76*Math.sin(a)-(i<8?0:.08))
    const k=s*(.14+.09*noise(x+i,y))
    circle(c,u,v,k,shadow)
    circle(c,u-k*.12,v-k*.26,k*.89,mid)
    circle(c,u-k*.27,v-k*.52,k*.62,sun)
    circle(c,u-k*.46,v-k*.71,k*.25,tip)
  }
}
const leafColors=[
  ['#112c25','#214d38','#387453','#76a969'],['#263924','#496534','#84943c','#cac360'],
  ['#193e2c','#387342','#659746','#a5c756'],['#5a3321','#975124','#cb792e','#ffd074']
]
function fir(c,x,y,s){
  line(c,x,y,x,y-s*.5,'#1f211b',s*.08)
  for(let i=0;i<4;i++){
    const a=y-s*(.05+i*.174),r=s*(.34-i*.047),top=a-s*.51
    for(const d of [-1,1]){
      const branch=[[x,top],[x+d*r*.76,a-s*.23],[x+d*r*.55,a-s*.23],[x+d*r*.95,a-s*.1],[x+d*r*.69,a-s*.12],[x+d*r,a],[x,a+s*.04]]
      poly(c,branch,d>0?'#102f2d':'#2e5c40')
      poly(c,[branch[0],branch[1],branch[2],[x,a-s*.13]],d>0?'#25604b':'#78a351')
      poly(c,[branch[2],branch[3],[x,a-s*.07]],d>0?'#22513e':'#568049')
    }
  }
}
function copse(c,x,y,rx,ry,n,size,conifers=false,isBlocked=null){
  const trees=[]
  for(let i=0;i<n;i++){
    const angle=i*2.4,r=Math.sqrt((i+.4)/n)
    const a=x+Math.cos(angle)*r*rx,b=y+Math.sin(angle)*r*ry,s=size*(.55+noise(i,x)*.63)
    if(isBlocked&&isBlocked(a-s*.54,b-s*(conifers?.9:.52),a+s*.54,b+s*.48))continue
    trees.push([a,b,s])
    oval(c,a+s*.19,b+s*.18,s*.56,s*.43,'#071e1980')
  }
  for(const [a,b,s] of trees.sort((u,v)=>u[1]-v[1])){
    const light=noise(Math.round(a),Math.round(b))
    if(conifers&&light>.38)fir(c,a,b+s*.39,s*1.15)
    else foliage(c,a,b,s,leafColors[light>.91?3:light>.54?1:light>.26?2:0])
  }
}
function fieldRock(c,x,y,w,h){
  c.save();c.translate(x,y);c.scale(w/100,h/100)
  oval(c,10,20,52,36,'#121e2199')
  poly(c,[[-50,22],[-42,-23],[-17,-48],[24,-42],[47,-3],[42,33],[7,47],[-30,40]],'#333d3c')
  poly(c,[[-48,19],[-41,-23],[-16,-46],[23,-40],[5,7],[-24,25]],'#929789')
  poly(c,[[-41,-23],[-16,-46],[23,-40],[6,-20],[-25,-10]],'#b3b59b')
  poly(c,[[-24,25],[5,7],[23,-40],[46,-3],[38,22],[9,35]],'#5f6861')
  poly(c,[[-15,-45],[-8,-18],[-11,-3],[-13,-19],[-23,-33]],'#515953')
  c.restore()
}
function makeFieldBlocker({roads=[],covers=[],structures=[],paddies:fields=[],well=null,clearing=null,river=null}){
  const roadSamples=buildRoadSamples(roads)
  const boxesOverlap=(ax1,ay1,ax2,ay2,bx1,by1,bx2,by2)=>ax1<bx2&&ax2>bx1&&ay1<by2&&ay2>by1
  const boxHitsEllipse=(x1,y1,x2,y2,ex,ey,rx,ry)=>{
    const nx=Math.max(x1,Math.min(ex,x2)),ny=Math.max(y1,Math.min(ey,y2))
    const dx=(nx-ex)/rx,dy=(ny-ey)/ry
    return dx*dx+dy*dy<1
  }
  return (x1,y1,x2,y2,pad=14)=>{
    if(boxHitsRoadSamples(x1,y1,x2,y2,roadSamples,pad))return true
    for(const cv of covers){
      if(boxesOverlap(x1,y1,x2,y2,cv.x-cv.w/2-pad,cv.y-cv.h/2-pad,cv.x+cv.w/2+pad,cv.y+cv.h/2+pad))return true
    }
    for(const st of structures){
      if(boxesOverlap(x1,y1,x2,y2,st.x-st.w/2-pad,st.y-st.h/2-pad,st.x+st.w/2+pad,st.y+st.h/2+pad))return true
    }
    for(const p of fields)if(boxHitsPaddy(x1,y1,x2,y2,p,pad))return true
    if(well&&boxHitsEllipse(x1,y1,x2,y2,well.x,well.y+38,202+pad,156+pad))return true
    if(clearing&&boxHitsEllipse(x1,y1,x2,y2,clearing.x,clearing.y,254+pad,196+pad))return true
    if(river){
      if(x2>1700-210-pad&&x1<1700+210+pad)return true
      if(x2>1700-280-pad&&x1<1700+280+pad){
        for(const [bt,bb] of river.bridges)if(y2>bt-pad-12&&y1<bb+pad+12)return true
      }
    }
    return false
  }
}
// 山脊由不同高度的折面叠成，岩层与阴影留在路面和实体掩体下方。
function escarpment(c,x,y,rx,ry,seed){
  const n=64
  const edge=(r,lift)=>Array.from({length:n},(_,i)=>{
    const a=i*Math.PI*2/n,k=r*(.88+.07*Math.sin(5*a+y)+noise(i+seed,x)*.18)
    return [x+rx*Math.cos(a)*k-lift*.28,y+ry*Math.sin(a)*k-lift]
  })
  for(const r of [1.45,1.35,1.28])poly(c,edge(r,0),'#27262244')
  for(const [r,base,hue] of [[1.17,8,'#877d65'],[.91,34,'#988b6f'],[.57,74,'#a69877']]){
    const bottom=edge(r+.07,base),top=edge(r,base+ry*.18)
    poly(c,bottom,'#292b2b')
    for(let i=0;i<n;i++){
      const j=(i+1)%n,d=top[j][1]-top[i][1]
      const plane=[bottom[i],top[i],top[j],bottom[j]]
      poly(c,plane,d>16?'#978064':d>0?'#6e6152':d>-17?'#534d47':'#3b3835')
      line(c,...top[i],...bottom[i],'#241f2055',3)
      if(i%3===0)line(c,...top[i],(top[j][0]+bottom[i][0])/2,(top[j][1]+bottom[i][1])/2,'#c4aa7860',4)
    }
    poly(c,top,hue)
    for(let i=0;i<n;i++){
      const j=(i+1)%n,p=top[i],q=top[j]
      const k=.72+.25*noise(i,seed)
      poly(c,[p,q,[x+(p[0]-x)*k,y-base-46+(p[1]-y+base+46)*k]],i%3?'#d0b47832':'#4b443734')
      line(c,...p,...q,'#ead6a766',3)
      if(i%2){
        const u=bottom[i],v=bottom[j]
        for(const a of [.3,.72]){
          line(c,p[0]*(1-a)+u[0]*a,p[1]*(1-a)+u[1]*a,q[0]*(1-a)+v[0]*a,q[1]*(1-a)+v[1]*a,'#36302b56',3)
        }
      }
    }
  }
}
function bankDetails(c,bankX,bridges,seed){
  for(const d of [-1,1]){
    for(let j=0;j<170;j++){
      const y=noise(j+seed,d)*1700,x=bankX(y,d),r=noise(j,23)
      if(bridges.some(([a,b])=>y>=a-38&&y<=b+48))continue
      const u=x+d*(32+r*16)
      line(c,u,y,u-d*3,y+6+r*19,'#e9fff0a0',2+r*3)
      if(j%3===1){
        const px=x+d*74
        for(let i=0;i<10;i++){
          const v=px-14+noise(i,j)*28,h=10+noise(j,i)*26
          line(c,v,y,v+d*6,y-h,i%3?'#65752c':'#b3ae58',4)
          if(i%3===0)line(c,v+d*6,y-h,v+d*7,y-h-7,'#f1d88b',4)
        }
      }
    }
    // 靠岸的小木栈台和系缆桩放在桥梁之间，水中部分投下短阴影。
    const y=(bridges[d===1?1:0][1]+bridges[d===1?2:1][0])/2
    c.save();c.translate(bankX(y,d)+d*78,y);c.scale(-d,1)
    for(const v of [-21,21])line(c,0,v+8,129,v+8,'#132e2ddd',12)
    for(let i=0;i<11;i++)box(c,i*12,-27,11,54,i%3?'#b4854c':'#92603b',1,'#603e25')
    for(const v of [-25,25])for(const u of [12,68,120]){
      circle(c,u,v,7,'#4c3826');circle(c,u-1,v-3,5,'#dfb073')
    }
    line(c,120,25,137,43,'#dcc392',3)
    oval(c,134,47,14,6,'#d3e9cf72')
    c.restore()
  }
}
function crossing(c,top,bottom,index){
  const stone=index===1,h=bottom-top,w=stone?480:420,l=1700-w/2
  box(c,l+9,top+14,w,h,'#0a211f9e',7)
  box(c,l,top,w,h,stone?'#52534c':'#442e1f',5)
  if(stone){
    for(let j=0;j<5;j++)for(let i=0;i<12;i++){
      const a=l+i*40+1,b=top+j*h/5+1
      box(c,a,b,38,h/5-2,(i+j)%3?'#aaa58c':'#94947f',2)
      line(c,a+2,b+1,a+35,b+1,'#e2d8bb',2)
    }
  }else{
    for(let u=l+3,j=0;u<l+w-6;u+=18,j++){
      box(c,u,top+2,16,h-4,noise(j,index)>.4?'#b98348':'#926034',1)
      line(c,u+3,top+6,u+3,bottom-6,'#dba66c',2)
      line(c,u+9,top+h*.45,u+12,bottom-8,'#4b2e186b',2)
    }
  }
  for(const y of [top+4,bottom-4]){
    line(c,l,y+6,l+w,y+6,'#342c25a6',12)
    line(c,l,y,l+w,y,stone?'#ded6b1':'#e3ac62',7)
    for(let i=0;i<=8;i++){
      const u=l+i*w/8
      box(c,u-8,y-10,17,22,stone?'#69695a':'#6c442b',2,'#372e22')
      box(c,u-8,y-12,17,14,stone?'#f0e6c7':'#e1b575',3,'#372e22')
      if(stone&&(i===1||i===7))lantern(c,u,y-6)
    }
  }
}
function paintField(c,terrain,covers){
  const variant=covers?.[0]?.variant,seed=variant?.seed,nOff=variant?.noiseOffset||0
  const layout=seed?fieldLayoutFor(terrain,seed):null
  ground(c,terrain,nOff)
  const standing=[]
  for(const cover of covers)standing.push({y:cover.y+cover.h/2,draw:()=>fieldPosition(c,cover)})
  if(terrain==='village'){
    if(layout?.village){
      const {wellX,wellY,roads,paddies:fields,copses}=layout.village
      // 层次：1) 地面农田 -> 2) 村道与老井青砖广场 -> 3) 避开道路/农田/建筑的村树 -> 4) 房屋掩体与老井亭按纵深 Y 排序绘制
      for(const p of fields)paddies(c,...p)
      for(const road of roads)track(c,road.pts,road.w)
      for(const [r,color] of [[1,'#655836'],[.94,'#c1ab7f'],[.89,'#827454']])oval(c,wellX,wellY+36,188*r,141*r,color)
      for(let i=0;i<10;i++)for(let j=0;j<9;j++){
        const u=(i-4.5)*32,v=(j-4)*26
        if(Math.hypot(u,v*1.32)<154)box(c,wellX+u-15,wellY+v+24,30,24,noise(i,j)>.5?'#a8936f':'#b1a080',3)
      }
      for(const d of [-1,1]){
        const x=wellX+d*114,y=wellY+42
        box(c,x-25,y-39,54,86,'#51352099',3)
        for(let j=0;j<7;j++)box(c,x-26,y-44+j*12,50,12,j%2?'#ffe5b0':d<0?'#ae4731':'#28645b')
        for(let j=0;j<3;j++)circle(c,x-14+j*14,y+48,7,'#e8a849')
      }
      const blocked=makeFieldBlocker({roads,covers,structures:layout.structures,paddies:fields,well:{x:wellX,y:wellY}})
      for(const p of copses)copse(c,...p,false,(x1,y1,x2,y2)=>blocked(x1,y1,x2,y2,12))
      for(const house of covers.filter(cv=>cv.type==='house')){
        const {x,y,w,h}=house
        for(const d of [-1,1]){
          const u=x+d*(w/2+52),v=y+noise(x,d)*h*.7-h*.3
          if(!blocked(u-37,v-37,u+37,v+37,8))foliage(c,u,v,70,leafColors[noise(x,y+d)>.7?3:1])
        }
        for(let j=0;j<5;j++){
          const v=y+h/2+6+j*12,u=x+Math.sin(j*.6)*10
          if(blocked(u-16,v-4,u+16,v+4,-2))break
          box(c,u-15,v-5,30,10,'#c8b28c',3,'#766844')
        }
      }
      standing.push({y:wellY+84,draw:()=>{
        oval(c,wellX+8,wellY+56,57,44,'#2f2f23')
        for(const [r,col] of [[50,'#cdc69e'],[38,'#544d3d'],[26,'#21424c']])circle(c,wellX,wellY+36,r,col)
        for(const dx of [-45,45])line(c,wellX+dx,wellY+41,wellX+dx,wellY-41,'#53381d',10)
        cityRoof(c,wellX,wellY-38,124,53,'jade')
        for(const dx of [-45,45])lantern(c,wellX+dx,wellY-7)
      }})
    }else villageScene(c,false)
  }
  if(terrain==='forest'){
    if(layout?.forest){
      const {clearX,clearY,roads,groves}=layout.forest
      // 层次：1) 林道与林间空地 -> 2) 严格避开林道、空地、木屋与全部掩体的四周密林与林带 -> 3) 木屋与原木/树桩/林哨按纵深 Y 排序绘制
      for(const road of roads)track(c,road.pts,road.w)
      lumberClearing(c,clearX,clearY,nOff)
      const blocked=makeFieldBlocker({roads,covers,structures:layout.structures,clearing:{x:clearX,y:clearY}})
      const treeBlocked=(x1,y1,x2,y2)=>blocked(x1,y1,x2,y2,14)
      for(const y of [30,1660])for(let i=0;i<9;i++)copse(c,170+i*393,y,330,155+noise(i+nOff,y)*150,38,118,true,treeBlocked)
      for(const [gx,gy,rx,ry] of groves)copse(c,gx,gy,rx,ry,35,105,true,treeBlocked)
      for(const {x,y,w,h} of layout.structures)standing.push({y:y+h/2,draw:()=>lodge(c,x,y,w,h)})
      // 零散林带只填补空地，优先保留所有行动通道和可交互物。
      for(let i=0;i<76;i++){
        const x=140+noise(nOff+i,114)*3120,y=240+noise(nOff+i,314)*1220
        copse(c,x,y,95,67,7,66,true,treeBlocked)
      }
    }else forestScene(c,false)
  }
  if(terrain==='mountain'){
    if(layout?.mountain){
      const {ridges,roads}=layout.mountain
      // 层次：1) 等高线缓坡（地面纹理） -> 2) 迂回山道 -> 3) 严格避开山道与掩体的背景岩峰与碎石 -> 4) 巨岩、石垒、山口哨卡按纵深 Y 排序绘制
      for(const [x,y,rx,ry] of ridges)escarpment(c,x,y,rx,ry,nOff)
      for(const road of roads)track(c,road.pts,road.w)
      const blocked=makeFieldBlocker({roads,covers,structures:layout.structures})
      const placedDecor=[]
      for(let i=0;i<45;i++){
        const x=noise(i+nOff,67)*3400,y=noise(i+nOff,134)*1700
        if(!blocked(x-68,y-73,x+68,y+55,12)){
          copse(c,x,y,45,30,5,48,true)
          placedDecor.push([x-68,y-73,x+68,y+55])
        }
      }
      const decorHits=(x1,y1,x2,y2)=>blocked(x1,y1,x2,y2,14)||placedDecor.some(([ax1,ay1,ax2,ay2])=>x1<ax2&&x2>ax1&&y1<ay2&&y2>ay1)
      for(let i=0;i<320;i++){
        const x=noise(i+nOff,6)*3400,y=noise(i+nOff,117)*1700,s=8+noise(i,12)*24
        if(blocked(x-s*.6,y-s*.5,x+s*.65,y+s*.55,10))continue
        fieldRock(c,x,y,s,s*.75)
      }
      for(const [x,y,rx,ry] of ridges){
        for(let i=0;i<14;i++){
          const bx=x+(noise(i+nOff,x)-.5)*rx*1.4,by=y+(noise(i+nOff,y)-.5)*ry
          const bw=70+noise(i,77)*140,bh=56+noise(i,13)*96
          if(decorHits(bx-bw*.55,by-bh*.52,bx+bw*.62,by+bh*.56))continue
          placedDecor.push([bx-bw*.5,by-bh*.48,bx+bw*.56,by+bh*.5])
          fieldRock(c,bx,by,bw,bh)
        }
        for(let i=0;i<5;i++){
          const px=x+rx*(i-2)*.26,py=y+ry*(.4*noise(i+nOff,8)-.1),ps=rx*(.16+noise(i,34)*.12)
          if(decorHits(px-ps,py-ps*.88,px+ps,py+ps*.32))continue
          placedDecor.push([px-ps*.9,py-ps*.82,px+ps*.9,py+ps*.28])
          peak(c,px,py,ps)
        }
      }
    }else mountainScene(c)
  }
  if(terrain==='river'){
    if(layout?.river){
      const {bridges,phase,roads,paddies:fields,woods}=layout.river
      // 层次：1) 河岸农田 -> 2) 两岸道路 -> 3) 河道与三座桥梁 -> 4) 严格避开河道/道路/农田/建筑/掩体的岸边林带 -> 5) 河岸屋舍与工事按纵深 Y 排序绘制
      for(const p of fields)paddies(c,...p)
      for(const road of roads)track(c,road.pts,road.w)
      const bankX=(y,d)=>1700+d*(87+14*Math.sin(y/83+d+phase)+9*Math.cos(y/34+d+phase)+noise(y,12)*11)
      for(const [size,col] of [[95,'#274c3a9e'],[79,'#817b47'],[70,'#cfa967'],[52,'#e7d9a1'],[41,'#8ec8b1'],[32,'#52ac9d'],[13,'#298e98'],[-9,'#1d738a'],[-39,'#175873']]){
        const edge=[]
        for(const d of [-1,1])for(let i=0;i<=1700;i+=10){
          const y=d===1?1700-i:i
          edge.push([bankX(y,d)+size*d,y])
        }
        poly(c,edge,col)
      }
      const blocked=makeFieldBlocker({roads,covers,structures:layout.structures,paddies:fields,river:{bridges}})
      for(let i=0;i<420;i++){
        const y=noise(i+nOff,10)*1700,x=1700+(noise(i+nOff,83)-.5)*148
        line(c,x,y,x+Math.sin(y/84)*7,y+noise(i,60)*60,'#b0f1e03d',2+noise(i,30)*4)
        if(i%5===0){
          const d=i%2?-1:1,rx=bankX(y,d)+d*53,rw=12+noise(i,96)*24
          const onBridge=bridges.some(([bt,bb])=>y>bt-24&&y<bb+24)
          if(!onBridge)fieldRock(c,rx,y,rw,18)
        }
      }
      bankDetails(c,bankX,bridges,nOff)
      bridges.forEach(([top,bottom],index)=>crossing(c,top,bottom,index))
      for(const [wx,wy,rx,ry] of woods)copse(c,wx,wy,rx,ry,18,86,true,(x1,y1,x2,y2)=>blocked(x1,y1,x2,y2,14))
      for(const {x,y,w,h} of layout.structures){
        standing.push({y:y+h/2,draw:()=>lodge(c,x,y,w,h,true)})
      }
    }else riverScene(c,false)
  }
  if(terrain==='plains'&&layout?.plains){
    const {roads,mounds,paddies:fields,copses}=layout.plains
    // 层次：1) 零散乡田与缓土坡 -> 2) 乡间道路 -> 3) 严格避开道路/农田/掩体的碎石与草丛灌木 -> 4) 掩体按纵深 Y 排序
    for(const p of fields)paddies(c,...p)
    for(const [mx,my,rx,ry] of mounds){
      oval(c,mx+10,my+12,rx*1.04,ry*1.02,'#36342044')
      oval(c,mx,my,rx,ry,'#7e744899')
      oval(c,mx-rx*.06,my-ry*.08,rx*.74,ry*.72,'#9b8e5788')
      oval(c,mx-rx*.1,my-ry*.14,rx*.46,ry*.42,'#b5a66a66')
    }
    for(const road of roads)track(c,road.pts,road.w)
    const blocked=makeFieldBlocker({roads,covers,structures:layout.structures,paddies:fields})
    for(let i=0;i<160;i++){
      const x=noise(i+nOff,29)*3400,y=noise(i+nOff,173)*1700,s=8+noise(i,51)*20
      if(blocked(x-s*.6,y-s*.5,x+s*.65,y+s*.55,10))continue
      fieldRock(c,x,y,s,s*.72)
    }
    for(const p of copses)copse(c,...p,false,(x1,y1,x2,y2)=>blocked(x1,y1,x2,y2,14))
  }
  if(terrain==='suburb'&&layout?.suburb){
    const {roads,moatSide,crossX,copses}=layout.suburb
    // 层次：1) 城郊外围护城河水渠与河岸 -> 2) 宽阔官道与过渠石桥 -> 3) 避开官道/水渠/掩体的城郊林带 -> 4) 城外民居与废弃工事按 Y 排序
    const topY=moatSide==='north'?0:1575,waterH=125
    box(c,0,topY,3400,waterH,'#284b44')
    box(c,0,topY+10,3400,waterH-20,'#216278')
    box(c,0,topY+24,3400,waterH-48,'#1b4f67')
    for(let i=0;i<140;i++){
      const wx=noise(i+nOff,41)*3400,wy=topY+24+noise(i+nOff,87)*(waterH-48)
      line(c,wx,wy,wx+22+noise(i,19)*34,wy,'#a8e7db3a',2.2)
    }
    const edgeY=moatSide==='north'?topY+waterH:topY
    line(c,0,edgeY,3400,edgeY,'#8c8974',10)
    line(c,0,edgeY+(moatSide==='north'?5:-5),3400,edgeY+(moatSide==='north'?5:-5),'#4a4c42',4)
    for(const road of roads)track(c,road.pts,road.w)
    // 官道跨过外围护城河水渠处的石拱涵桥
    const bx=crossX-52
    box(c,bx-6,topY+4,116,waterH-8,'#4f544e',3,'#262b28')
    for(let i=0;i<5;i++)box(c,bx+i*21,topY+8,19,waterH-16,(i%2)?'#9a9884':'#878778',2)
    for(const sideX of [bx-4,bx+104])line(c,sideX,topY+4,sideX,topY+waterH-4,'#ded7bc',6)
    const baseBlocked=makeFieldBlocker({roads,covers,structures:layout.structures})
    const blocked=(x1,y1,x2,y2,pad=14)=>{
      if(y2>topY-pad-18&&y1<topY+waterH+pad+18)return true
      return baseBlocked(x1,y1,x2,y2,pad)
    }
    for(const p of copses)copse(c,...p,true,(x1,y1,x2,y2)=>blocked(x1,y1,x2,y2,14))
  }
  for(const item of standing.sort((a,b)=>a.y-b.y))item.draw()
  // 轻量沙盘坐标网格置于地形和标记之间。
  for(let x=50;x<3400;x+=110)line(c,x,0,x,1700,'#f3f3cc0d',2)
  for(let y=25;y<1700;y+=110)line(c,0,y,3400,y,'#f3f3cc0d',2)
  for(const y of [0,1700])tint(c,0,y?y-166:y,3400,166,y?'#0b191900':'#0b1919ab',y?'#0b1919ab':'#0b191900')
}
function paddies(c,x,y,w,h,angle,rows){
  c.save();c.translate(x,y);c.rotate(angle)
  const cw=w/3,ch=h/rows
  for(let i=0;i<3;i++)for(let j=0;j<rows;j++){
    const a=cw*i,b=ch*j,gold=noise(x+i,y+j)>.52
    box(c,a,b,cw-5,ch-5,'#554a24',5,'#c8b06a')
    box(c,a+5,b+5,cw-15,ch-15,gold?'#97702c':'#4d622c',3)
    for(let t=13;t<ch-14;t+=13){
      line(c,a+9,b+t,a+cw-15,b+t,gold?'#c59938':'#82953d',8)
      for(let s=10;s<cw-20;s+=8){
        const offset=noise(x+s,y+t)*4
        line(c,a+s,b+t,a+s+4,b+t-4-offset,gold?'#efc757':'#b1c857',3.5)
      }
    }
  }
  c.restore()
}
function villageScene(c,skipStructures=false){
  for(const p of [[-70,5,785,555,-.11,3],[68,1170,505,600,.12,3],[2810,-72,660,610,.15,3],[2830,1190,730,586,-.09,3],[785,-140,630,295,.03,2],[1950,-103,735,267,-.05,2],[1060,1520,715,249,-.04,2],[1880,1480,755,311,.04,2]])paddies(c,...p)
  // 弯曲的村道连接南北院落，村心铺青砖、设老井。
  track(c,[[375,870],[730,550],[1150,654],[1670,630],[2210,685],[2580,560],[3040,768]],47)
  track(c,[[490,850],[780,1050],[1400,1010],[1670,980],[2190,1080],[2650,1220],[3000,825]],52)
  track(c,[[1790,-40],[1960,360],[1910,600],[1630,865],[1800,1140],[1810,1720]],59)
  track(c,[[650,-30],[778,481],[681,815],[890,1140],[695,1690]],36)
  track(c,[[2720,-30],[2510,450],[2760,805],[2750,1720]],39)
  track(c,[[-40,995],[440,800],[760,882],[1280,802],[1740,882],[2130,849],[2640,892],[2950,772],[3450,697]],95)
  oval(c,1700,846,217,165,'#655734')
  oval(c,1700,840,206,161,'#988353')
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    if(Math.hypot(i-3.5,j-3.5)<4)box(c,1508+i*48,696+j*36,46,34,(i+j)%3?'#817963':'#726e5d',3)
  }
  if(!skipStructures){
    const well=FIELD_STRUCTURES.village[0]
    oval(c,well.x+8,well.y+56,57,44,'#2f2f23')
    for(const [r,col] of [[50,'#cdc69e'],[38,'#544d3d'],[26,'#21424c']])circle(c,well.x,well.y+36,r,col)
    for(const dx of [-45,45])line(c,well.x+dx,well.y+41,well.x+dx,well.y-41,'#53381d',10)
    drawChineseRoof(c,well.x,well.y-38,well.w,48)
  }
  for(const p of [[597,680],[890,160],[1360,439],[2410,252],[2900,1050],[1780,1350],[989,992],[2300,1450],[610,1420],[2790,670],[3280,560],[1580,865],[355,1050],[2460,1170]])copse(c,...p,82,60,6,89)
}
function farmYard(c,w,h,name){
  const l=-w/2,t=-h/2,shrine=name==='祠堂',grain=name==='粮仓',large=w>255
  const tile=grain?'amber':shrine||name==='南院'?'clay':name==='东大院'||name==='青瓦房'?'jade':'slate'
  box(c,l+9,t+15,w,h,'#20180e88',6)
  box(c,l,t,w,h,'#503920',4)
  box(c,l+4,t+3,w-8,h-10,'#d1b688',4)
  box(c,l+11,t+10,w-22,h-23,shrine?'#868071':'#ab8959',3)
  for(let i=0;i<5;i++)box(c,-w*.069,-t-15-i*h*.11,w*.138,h*.105,'#e1c597',1,'#7d6548')
  const house=(x,y,bw,bh,color)=>{
    box(c,x-bw*.45,y,bw*.9,bh*.81,'#633923')
    box(c,x-bw*.43,y,bw*.86,bh*.74,shrine?'#b94b27':'#e5c08c')
    for(const d of [-1,1]){
      box(c,x+d*bw*.27-bw*.1,y+bh*.44,bw*.2,bh*.24,'#322822')
      for(let j=-1;j<=1;j++)line(c,x+d*bw*.27+j*bw*.055,y+bh*.44,x+d*bw*.27+j*bw*.055,y+bh*.68,'#d99256',2)
    }
    box(c,x-bw*.07,y+bh*.45,bw*.14,bh*.36,'#39241d')
    cityRoof(c,x,y,bw,bh,color)
  }
  house(0,t+h*.18,w*.97,h*.36,tile)
  if(!large){
    box(c,-w*.32-7,t+10,15,20,'#665245',1,'#463834')
    box(c,-w*.32-4,t+10,9,8,'#272625')
  }
  if(shrine)house(0,t+17,w*.74,h*.24,'amber')
  for(const d of [-1,1]){
    if(grain){
      // 粮囤的篾编锥顶
      const x=d*w*.33,y=h*.14
      oval(c,x+3,y+8,39,36,'#5d4027')
      for(let i=0;i<16;i++){
        const edge=a=>[x+Math.cos(a*Math.PI/8)*37,y+Math.sin(a*Math.PI/8)*32]
        poly(c,[[x-6,y-9],edge(i),edge(i+1)],i%2?'#e8ba56':'#bb8436')
      }
      circle(c,x-6,y-9,9,'#85542a')
    }else if(d>0||shrine||name==='西厢院'){
      house(d*w*.355,h*.105,w*.254,h*.275,shrine?'jade':tile)
    }else{
      foliage(c,d*w*.31,h*.12,h*.46,leafColors[name==='南院'?3:1])
    }
    if(large)lantern(c,d*w*.14,h*.42)
  }
  cityRoof(c,0,h*.405,w*.38,h*.135,shrine?'amber':tile)
}
function lodge(c,x,y,w,h,river=false){
  box(c,x-w*.46+6,y-h*.4+9,w*.94,h*.9,'#1d231ba6',3)
  box(c,x-w*.45,y,w*.9,h*.49,river?'#d1ad76':'#764429')
  for(const d of [-1,1]){
    box(c,x+w*d*.27-10,y+h*.24,20,h*.2,'#2b2622',1)
    line(c,x+w*d*.27,y+h*.25,x+w*d*.27,y+h*.43,'#efbf70',3)
  }
  box(c,x-11,y+h*.27,22,h*.22,'#392519')
  cityRoof(c,x,y-h*.14,w,h*.68,river?'jade':'clay')
  if(river){
    for(let j=0;j<6;j++)box(c,x-w*.4+j*w*.132,y+h*.2,w*.13,10,j%2?'#f9d796':'#a95535',2)
  }else{
    box(c,x+w*.23,y-h*.42,18,18,'#998771',2,'#523f33')
    box(c,x+w*.23+4,y-h*.42+4,10,10,'#312e29')
  }
}
function lumberClearing(c,x,y,seed){
  // 车辙交汇处铺木屑与刨痕，保留可穿行的中心区域。
  brokenPatch(c,x,y,246,186,seed,'#44352088')
  brokenPatch(c,x,y,225,170,seed,'#a97944')
  for(let i=0;i<320;i++){
    const a=noise(i,seed)*Math.PI*2,r=Math.sqrt(noise(i,15)),u=x+Math.cos(a)*185*r,v=y+Math.sin(a)*135*r
    line(c,u,v,u+7+noise(i,13)*13,v+noise(i,73)*8-4,i%3?'#edc17c89':'#61351b91',3)
  }
  for(const d of [-1,1]){
    c.save();c.translate(x+d*104,y+d*68);c.rotate(-.32)
    for(let j=0;j<4;j++){
      const n=47+noise(j,seed)*32
      line(c,-n,12*j,n,12*j,'#4b321f',13)
      line(c,-n,12*j-3,n,12*j-3,'#d1954e',8)
      oval(c,n,j*12,4,6,'#f2cd91')
    }
    c.restore()
  }
  oval(c,x,y,39,30,'#462b2188')
  for(let j=0;j<10;j++)fieldRock(c,x+32*Math.cos(.628*j),y+22*Math.sin(.628*j),14,12)
  for(const d of [-1,1])line(c,x-18,y+d*11,x+18,y-d*11,'#45241a',8)
  poly(c,[[x-14,y],[x-9,y-35],[x,y-19],[x+8,y-43],[x+15,y],[x,y+10]],'#d85e20')
  poly(c,[[x-7,y],[x+5,y-23],[x+8,y],[x,y+7]],'#ffdf75')
}
function forestScene(c,skipStructures=false){
  for(const y of [30,1660])for(let i=0;i<9;i++)copse(c,170+i*393,y,330,155+noise(i,y)*150,45,134,true)
  for(const p of [[280,490,480,180],[180,1350,400,300],[880,400,320,163],[810,1210,220,164],[1480,1280,416,181],[1900,400,425,170],[2520,1190,320,209],[2850,452,610,180],[3250,1270,495,243],[2040,790,195,114],[1130,830,165,148]]){
    copse(c,...p,36,114,true)
  }
  track(c,[[-60,660],[560,895],[883,658],[1320,520],[1680,790],[2320,1100],[2740,966],[3500,770]],75)
  track(c,[[390,840],[820,1140],[1260,1060],[1620,842],[2070,570],[2530,637],[3060,866]],44)
  track(c,[[1160,22],[1160,427],[1480,751],[1810,985],[2010,1550],[2070,1760]],36)
  oval(c,1700,793,262,202,'#635731')
  oval(c,1698,789,240,188,'#897042')
  for(let i=0;i<40;i++){
    const x=1510+noise(i,25)*390,y=686+noise(i,45)*196
    circle(c,x,y,10,'#39291d');circle(c,x-2,y-4,8,'#bc9050')
  }
  if(!skipStructures)for(const {x,y,w,h} of FIELD_STRUCTURES.forest){
    box(c,x-68,y-45,145,97,'#30261d8f')
    drawChineseRoof(c,x,y,w,h,'#cfa765','#7a4b29','#452d20')
  }
}
function mountainScene(c){
  // 层叠的山脊向中部收拢，鞍部留出两条迂回小道。
  for(const [x,y,rx,ry] of [[400,140,680,440],[1680,35,740,325],[2840,80,740,410],[390,1640,650,390],[1580,1730,770,350],[2910,1600,860,335],[1130,540,305,180],[2310,1160,320,220]]){
    for(let j=0;j<11;j++){
      const r=1.2-j*.075,points=[]
      for(let i=0;i<44;i++){
        const a=i*Math.PI/22,k=r*(.94+.08*Math.sin(6*a+y)+noise(i,x)*.1)
        points.push([x+rx*Math.cos(a)*k,y+ry*Math.sin(a)*k])
      }
      poly(c,points,j%2?'#252f3060':'#77776a50')
      c.strokeStyle='#c2bb884c';c.lineWidth=2;c.stroke()
    }
    for(let i=0;i<19;i++)fieldRock(c,x+(noise(i,x)-.5)*rx*1.5,y+(noise(i,y)-.5)*ry,80+noise(i,77)*196,66+noise(i,13)*126)
    for(let i=0;i<6;i++)peak(c,x+rx*(i-2.5)*.25,y+ry*(.4*noise(i,8)-.1),rx*(.19+noise(i,34)*.15))
  }
  for(let i=0;i<480;i++){
    const x=noise(i,6)*3400,y=noise(i,117)*1700,s=8+noise(i,12)*32
    fieldRock(c,x,y,s,s*.75)
  }
  track(c,[[425,930],[780,654],[1270,860],[1520,602],[1670,381],[2190,459],[2630,530],[3000,855]],37)
  track(c,[[408,936],[725,1130],[1170,1160],[1350,1260],[1780,1320],[2090,1020],[2590,1050],[3060,840]],41)
  track(c,[[-50,750],[425,1050],[886,720],[1270,968],[1640,740],[1930,770],[2270,695],[2470,1020],[2910,922],[3470,626]],82)
  for(const p of [[712,534],[530,1220],[1235,1137],[1690,574],[2230,541],[2510,1300],[2990,536],[2630,825],[1900,1450]])copse(c,...p,123,54,10,71,true)
}
function riverScene(c,skipStructures=false){
  paddies(c,55,100,605,382,-.05,2)
  paddies(c,2660,1310,825,415,-.08,2)
  for(const d of [-1,1]){
    const bank=points=>points.map(([x,y])=>[1700+d*x,y])
    track(c,bank([[1240,839],[830,429+d*93],[520,380],[0,387]]),54)
    track(c,bank([[1140,845],[820,1220+d*96],[550,1340],[0,1343]]),62)
    track(c,bank([[417,-50],[375,370],[520,685],[490,1000],[320,1320],[520+d*213,1750]]),44)
    track(c,bank([[1760,790+d*154],[1260,845],[880,840],[560,880],[0,872]]),90)
    const woods=d<0?[[750,149],[612,611],[1080,1430],[1480,1170],[520,1580],[790,1055],[1510,550]]
      :[[1350,230],[564,90],[713,525],[1420,1230],[630,1570],[1050,1020],[1590,500]]
    for(const [x,y] of bank(woods))copse(c,x,y,215,115,21,98,true)
  }
  if(!skipStructures)for(const {x,y,w,h} of FIELD_STRUCTURES.river)drawChineseRoof(c,x,y,w,h,'#cfb277','#896434')
  // 浅滩、水纹和码头环绕不可通行的深水区。
  const bankX=(y,d)=>1700+d*(87+14*Math.sin(y/83+d)+9*Math.cos(y/34+d)+noise(y,12)*11)
  for(const [size,col] of [[95,'#2b4031a6'],[73,'#8e8354'],[54,'#c3ae78'],[37,'#66a495'],[21,'#4d9794'],[0,'#2c7784'],[-22,'#22576f']]){
    const edge=[]
    for(const d of [-1,1])for(let i=0;i<=1700;i+=10){
      const y=d===1?1700-i:i
      edge.push([bankX(y,d)+size*d,y])
    }
    poly(c,edge,col)
  }
  for(let i=0;i<490;i++){
    const y=noise(i,10)*1700,x=1700+(noise(i,83)-.5)*148
    line(c,x,y,x+Math.sin(y/84)*7,y+noise(i,60)*60,'#b0f1e03d',2+noise(i,30)*4)
    if(i%5===0){
      const d=i%2?-1:1
      fieldRock(c,bankX(y,d)+d*53,y,12+noise(i,96)*30,20)
    }
  }
  for(const [x,y] of [[1550,640],[1850,1090]]){
    box(c,x-95,y-34,190,68,'#4a321c')
    for(let i=-90;i<92;i+=15)box(c,x+i,y-32,12,64,'#9f784b')
  }
  if(!skipStructures)RIVER_BRIDGES.forEach(([top,bottom],index)=>{
    const stone=index===1,h=bottom-top,w=stone?480:420,l=1700-w/2
    box(c,l+10,top+15,w,h,'#0a211fb0',6)
    box(c,l,top,w,h,stone?'#414746':'#4c3221',4)
    if(stone){
      for(let j=0;j<4;j++)for(let i=0;i<10;i++)box(c,l+2+i*48,top+j*h/4+1,45,h/4-2,(i+j)%3?'#9b9988':'#85877c',2)
    }else for(let x=l+3;x<l+w-6;x+=20)box(c,x,top+3,17,h-6,index===0?'#b48350':'#916941',2)
    for(const y of [top+4,bottom-4]){
      line(c,l,y,l+w,y,stone?'#ded6b1':'#d9b177',7)
      for(let i=0;i<=6;i++)box(c,l+i*w/6-9,y-9,18,18,stone?'#cccbba':'#91643b',2,'#281f1a')
    }
  })
}
function fieldPosition(c,cover){
  const {type,x,y,w,h,name}=cover
  c.save();c.translate(x,y)
  const l=-w/2,t=-h/2
  brokenPatch(c,5,9,w*.61,h*.58,x+y,'#241e1644')
  if(type==='house')farmYard(c,w,h,name)
  if(type==='haystack'){
    for(const [a,b] of [[0,-.22],[-.24,.16],[.24,.16]]){
      const cx=a*w,cy=b*h
      oval(c,cx,cy+13,w*.27,h*.31,'#593e1b')
      for(let i=-6;i<=6;i++)line(c,cx,cy-h*.36,cx+i*w*.04,cy+h*(.33-.005*i*i),i%2?'#bc8a35':'#e1b959',7)
      line(c,cx-24,cy-6,cx+24,cy-6,'#775120',5)
    }
  }
  if(type==='wall'||type==='ridge'||type==='sandbag'){
    const bags=type==='sandbag',stone=type==='ridge',rows=type==='wall'?2:3
    for(let i=0;i<rows;i++)for(let j=0;j<6;j++){
      const a=l+(j+(i%2)*.33)*w/6,b=t+i*h/rows
      box(c,a,b+6,w/6,h/rows,'#352f24',6)
      box(c,a,b,w/6-2,h/rows-2,bags?'#bba36b':stone?'#939788':'#b59872',bags?9:3,'#423828')
      line(c,a+4,b+4,a+w/6-6,b+4,'#e5d6a8',3)
    }
    if(name==='山口哨卡'){
      const roof=fieldStructuresFor('mountain',cover.variant?.seed)[0]
      if(roof){
        cityRoof(c,roof.x-x,roof.y-y,roof.w,roof.h,'jade')
        for(const d of [-1,1])lantern(c,54*d,-28)
        for(const d of [-1,1])line(c,87*d,-66,87*d,5,'#55341d',8)
      }
    }
  }
  if(type==='fence'||type==='log'){
    const fence=type==='fence'
    for(let j=0;j<(fence?2:4);j++){
      const b=t+(j+.5)*h/(fence?2:4)
      line(c,l,b+4,-l,b+4,'#382b1c',fence?12:23)
      line(c,l,b,-l,b,'#985a30',fence?10:18);line(c,l,b-4,-l,b-4,'#d09b5c',4)
      if(!fence)oval(c,-l,b,7,10,'#edc589')
    }
    for(let i=0;i<(fence?9:2);i++){
      const a=fence?l+i*w/8:(i-.5)*w*.7
      line(c,a,t-6,a,-t+4,fence?'#cf9e61':'#50361f',fence?9:6)
    }
  }
  if(type==='crate'){
    for(let i=0;i<3;i++){
      const a=[-23,20,0][i],b=i===2?-18:14
      box(c,a-24,b-20,48,43,'#885731',1,'#462f1c')
      for(const d of [-1,1])line(c,a+20*d,b-18,a-20*d,b+19,'#d39857',4)
    }
  }
  if(type==='bunker'){
    // 青砖城防碉堡：青砖斜壁与城墙同色系、四角护脚沙袋、青瓦小亭顶与四向机枪射孔。
    box(c,l-4,t+5,w+8,h+2,'#192322aa',9)
    for(const [sx,sy] of [[l-4,t-2],[l+w-14,t-2],[l-4,t+h-12],[l+w-14,t+h-12]])box(c,sx,sy,18,12,'#a89463',5,'#403624')
    box(c,l,t,w,h,'#65706e',7,'#262e2d')
    box(c,l+6,t+6,w-12,h-12,'#818b88',5,'#3d4644')
    for(const d of [-1,1]){
      box(c,d*(w*.3)-9,-3,18,6,'#141c1c',1)
      box(c,-11,d*(h*.35)-2,22,4,'#141c1c',1)
    }
    cityRoof(c,0,-2,w-24,h-22,'slate')
  }
  if(type==='trench'){
    // 攻城沙袋战壕：土坡护坎 + 暗色壕沟原木护板 + 麻袋胸墙。
    box(c,l-5,t-3,w+10,h+8,'#353d2d99',10)
    box(c,l+2,t+h*.42,w-4,h*.46,'#27241c',5,'#574934')
    for(let i=0;i<6;i++)line(c,l+10+i*(w-20)/5,t+h*.45,l+10+i*(w-20)/5,t+h*.84,'#6e5739',3)
    for(let row=0;row<2;row++)for(let j=0;j<6;j++){
      const a=l+(j+(row%2)*.25)*w/6,b=t+row*12
      box(c,a,b+4,w/6-1,13,'#352f24',5)
      box(c,a,b,w/6-2,12,'#b8a06a',5,'#473c29')
      line(c,a+3,b+3,a+w/6-5,b+3,'#e3d3a5',2)
    }
  }
  if(type==='brickwall'){
    // 青砖防壁：与城墙同色青砖砌筑 + 条石压顶 + 战损缺口。
    box(c,l+4,t+8,w+4,h,'#151c21aa',4)
    box(c,l,t,w,h,'#6b7674',3,'#2a3231')
    for(let row=0;row<2;row++)for(let j=0;j<6;j++){
      const a=l+3+(j+(row%2)*.3)*(w-8)/6,b=t+3+row*(h-6)/2
      box(c,a,b,(w-14)/6,(h-10)/2,((row+j)%2)?'#5c696b':'#7a8582',1)
    }
    for(let j=0;j<5;j++)if(j!==2)box(c,l+4+j*(w-8)/5,t-3,(w-16)/5,9,'#bfc2ad',1,'#3a4240')
  }
  if(type==='camp'){
    // 野战军需营地：军用帆布营帐 + 沙袋护墙 + 军火补给木箱。
    box(c,l-4,t-2,w+8,h+6,'#26332799',10,'#4f5e4766')
    for(const dx of [-w*.24,w*.24]){
      box(c,dx-29,t+12,62,48,'#15211b99',4)
      box(c,dx-30,t+8,60,46,'#5a6949',4,'#2b3424')
      poly(c,[[dx-28,t+10],[dx,t+28],[dx+28,t+10]],'#798862')
      poly(c,[[dx-28,t+52],[dx,t+28],[dx+28,t+52]],'#4b593d')
      line(c,dx-28,t+29,dx+28,t+29,'#c8bd94',2.5)
    }
    for(let j=0;j<5;j++)box(c,l+10+j*(w-20)/5,t+h-20,(w-28)/5,11,'#b59e68',4,'#423826')
    box(c,-12,t+h-38,24,18,'#855832',2,'#3f2918');line(c,-10,t+h-36,10,t+h-22,'#cfa064',2)
  }
  if(type==='barricade'){
    // 巷战街垒路障：底层沙袋 + 交叉拒马原木 + 铁钉横梁。
    for(let j=0;j<5;j++){
      const a=l+j*w/5
      box(c,a,t+h*.35,w/5-2,h*.62,'#bba36b',7,'#4a3c28')
      line(c,a+3,t+h*.45,a+w/5-5,t+h*.45,'#e5d6a8',2.5)
    }
    line(c,l+2,t+6,-l-2,t+6,'#52351f',11);line(c,l+2,t+4,-l-2,t+4,'#9e6536',7);line(c,l+4,t+2,-l-4,t+2,'#d4a263',2.5)
    for(let i=0;i<5;i++){
      const a=l+10+i*(w-20)/4
      line(c,a-7,t-4,a+7,t+h*.65,'#4b311d',5);line(c,a-6,t-4,a+6,t+h*.65,'#b87c44',2.5)
    }
  }
  if(type==='tree'||type==='bush'){
    copse(c,0,type==='tree'?12:4,w*.26,h*.22,9,type==='tree'?74:44,true)
    if(name.endsWith('林哨')){
      for(const d of [-1,1])line(c,d*50,-30,d*64,67,'#b5844b',13)
      cityRoof(c,0,-31,135,93,'clay')
      cityRoof(c,0,-54,80,50,'amber')
    }
  }
  if(type==='stump'){
    for(const [a,b] of [[-29,-18],[28,-14],[1,20]]){
      for(let i=0;i<7;i++){
        const angle=i*.898,dx=Math.cos(angle),dy=Math.sin(angle)
        line(c,a+dx*18,b+dy*18,a+dx*35,b+dy*29,'#523422',9)
      }
      circle(c,a,b+4,28,'#43291c')
      circle(c,a,b-3,27,'#845331')
      circle(c,a,b-4,22,'#e1b679')
      for(const r of [5,12,16])ring(c,a-2,b-3,r,'#ae7543',2)
      line(c,a+6,b-8,a+21,b-12,'#523422',2.5)
    }
  }
  if(type==='boulder'||type==='rock'){
    fieldRock(c,0,-h*.05,w*.78,h*.96)
    fieldRock(c,-w*.33,h*.18,w*.42,h*.59)
    fieldRock(c,w*.37,h*.23,w*.29,h*.49)
  }
  if(type==='reeds'){
    for(let i=0;i<78;i++){
      const a=(noise(i,x)-.5)*w,b=noise(i,y)*h*.76+h*.02
      line(c,a,b,a-8,b-h*.65,i%3?'#9b9c47':'#536834',5)
      if(i%3===0)line(c,a-8,b-h*.65,a-11,b-h*.78,'#e1c277',6)
    }
  }
  if(type==='boat'){
    for(const [s,col] of [[1,'#442c1c'],[.92,'#dca662'],[.76,'#624126']]){
      poly(c,[[-1,0],[-.65,-1],[.65,-1],[1,0],[.65,1],[-.65,1]].map(([a,b])=>[a*l*s,b*t*s]),col)
    }
    for(let j=-2;j<=2;j++)line(c,j*w*.13,t*.81,j*w*.13,-t*.81,'#b78853',8)
    for(let j=0;j<5;j++)box(c,-w*.22+j*w*.076,t*.92,w*.07,h*.92,j%2?'#dfb670':'#c78d52',3,'#634222')
    line(c,w*.27,t*.9,w*.43,-t,'#d2a569',5)
  }
  c.restore()
}

function paintCity(c,siege,left,top,width,height,covers=[]){
  const right=left+width,bottom=top+height
  const {left:cl,right:cr,top:ct,bottom:cb,wallThick:wt,innerLeft:il,innerRight:ir,innerTop:it,innerBottom:ib,cx,cy,gates,buildings,hasMoat}=siege
  // 真实图层层次：1) 地面与土坡 -> 2) 官道与环城路 -> 3) 护城河与石桥 -> 4) 严格避开道路/护城河/掩体的树木与石块 -> 5) 城内街区、建筑与城墙。
  ground(c,'city',Math.floor(noise(siege.originalGarrison?.length||0,71)*2048))
  for(let x=Math.ceil(left/100)*100;x<right;x+=100)line(c,x,top,x,bottom,'#cadcb912')
  for(let y=Math.ceil(top/100)*100;y<bottom;y+=100)line(c,left,y,right,y,'#cadcb912')
  // 城外四郊缓坡土坎（底层地形纹理，先于道路绘制）
  for(const [rx,ry,rw,rh] of [
    [310,290,260,135],[310,1410,260,135],[3090,290,260,135],[3090,1410,260,135],
    [820,210,210,95],[820,1490,210,95],[2860,210,210,95],[2860,1490,210,95],
  ]){
    oval(c,rx,ry,rw,rh,'#253a3066')
    oval(c,rx,ry,rw*.68,rh*.68,'#49604a33')
  }
  // 城外四向官道与对称宽阔绕城官道（严格避开四角护城河）
  const ringTop=195,ringBottom=bottom-195,ringLeft=580,ringRight=3100
  const drawDirtRoad=(fn,w1=72)=>{
    c.beginPath();fn()
    for(const [w,col] of [[w1,'#1a281fb3'],[w1-8,'#786544'],[w1-16,'#b69a68'],[w1-22,'#91774f'],[w1-32,'#ab9061']]){c.lineWidth=w;c.strokeStyle=col;c.stroke()}
  }
  drawDirtRoad(()=>{c.moveTo(left-10,cy);c.lineTo(cl,cy)},80)
  drawDirtRoad(()=>{c.moveTo(cr,cy);c.lineTo(right+10,cy)},72)
  drawDirtRoad(()=>{c.moveTo(cx,top-10);c.lineTo(cx,ct)},72)
  drawDirtRoad(()=>{c.moveTo(cx,cb);c.lineTo(cx,bottom+10)},72)
  drawDirtRoad(()=>{c.moveTo(ringLeft,cy);c.quadraticCurveTo(ringLeft,ringTop,cx,ringTop)},48)
  drawDirtRoad(()=>{c.moveTo(ringLeft,cy);c.quadraticCurveTo(ringLeft,ringBottom,cx,ringBottom)},48)
  drawDirtRoad(()=>{c.moveTo(cx,ringTop);c.quadraticCurveTo(ringRight,ringTop,ringRight,cy)},48)
  drawDirtRoad(()=>{c.moveTo(cx,ringBottom);c.quadraticCurveTo(ringRight,ringBottom,ringRight,cy)},48)
  // 环城路采样点，用于防止任何装饰树木或石块长在路面上或与工事重叠。
  const roadSamples=siegeRingRoadSamples(cx,cy,height)
  let seedSalt=0
  for(const ch of String(siege.seed||'city'))seedSalt=(seedSalt*31+ch.codePointAt(0))%9973
  const blockedForDecor=(x,y,pad=95)=>{
    if(x>cl-110&&x<cr+110&&y>ct-110&&y<cb+110)return true
    if(Math.abs(y-cy)<65+pad*.55||Math.abs(x-cx)<60+pad*.55)return true
    if(roadSamples.some(([rx,ry])=>Math.hypot(x-rx,y-ry)<48+pad*.7))return true
    if(covers.some(cv=>Math.abs(x-cv.x)<cv.w/2+pad&&Math.abs(y-cv.y)<cv.h/2+pad))return true
    return false
  }
  // 护城河（仅临水/平原城池拥有）或城外干壕护坡（内陆/山关城池）
  const mg=14,mw=44
  if(hasMoat){
    box(c,cl-mg-mw,ct-mg-mw,(cr-cl)+(mg+mw)*2,(cb-ct)+(mg+mw)*2,'#1d4250',12,'#5e6964')
    box(c,cl-mg-mw+8,ct-mg-mw+8,(cr-cl)+(mg+mw)*2-16,(cb-ct)+(mg+mw)*2-16,'#287584',10)
      for(let i=0;i<130;i++){
        const d=mg+4+noise(i,20)*(mw-13),x=cl+noise(i,5)*(cr-cl),y=ct+noise(i,7)*(cb-ct)
        for(const v of [ct-d,cb+d])line(c,x,v,x+noise(i,99)*28,v,'#89e1d959',2)
        for(const u of [cl-d,cr+d])line(c,u,y,u+1,y+noise(i,33)*16,'#97daca52',2)
      }
    box(c,cl-mg,ct-mg,(cr-cl)+mg*2,(cb-ct)+mg*2,'#2b3329',4,'#606861')
    const drawBridge=(bx,by,bw,bh,horiz)=>{
      box(c,bx,by,bw,bh,'#767b75',2,'#363b39')
      if(horiz){
        line(c,bx,by+4,bx+bw,by+4,'#9da39c',3);line(c,bx,by+bh-4,bx+bw,by+bh-4,'#9da39c',3)
        for(let sx=bx+12;sx<bx+bw-8;sx+=14)line(c,sx,by+6,sx,by+bh-6,'#595e5a',1.2)
      }else{
        line(c,bx+4,by,bx+4,by+bh,'#9da39c',3);line(c,bx+bw-4,by,bx+bw-4,by+bh,'#9da39c',3)
        for(let sy=by+12;sy<by+bh-8;sy+=14)line(c,bx+6,sy,bx+bw-6,sy,'#595e5a',1.2)
      }
    }
    drawBridge(cl-mg-mw-6,cy-54,mg+mw+10,108,true)
    drawBridge(cr-4,cy-54,mg+mw+10,108,true)
    drawBridge(cx-54,ct-mg-mw-6,108,mg+mw+10,false)
    drawBridge(cx-54,cb-4,108,mg+mw+10,false)
  }else{
    // 无护城河城池：夯土护城坡道与浅干壕，官道直接抵近四座城门
    box(c,cl-34,ct-34,(cr-cl)+68,(cb-ct)+68,'rgba(68,62,48,.34)',8,'rgba(126,118,96,.28)')
    box(c,cl-14,ct-14,(cr-cl)+28,(cb-ct)+28,'rgba(44,48,40,.46)',4)
    // 城门外青石引道
    box(c,cl-40,cy-46,44,92,'#5e615a88',2);box(c,cr-4,cy-46,44,92,'#5e615a88',2)
    box(c,cx-46,ct-40,92,44,'#5e615a88',2);box(c,cx-46,cb-4,92,44,'#5e615a88',2)
  }
  // 树木与青石在道路与护城河之上绘制，且按单棵树/单块石的真实轮廓严格避开路面、河道、城墙与全部掩体，绝不重叠。
  const placedRocks=[]
  const cityBoxBlocked=(x1,y1,x2,y2,pad=12)=>{
    if(x2>cl-96-pad&&x1<cr+96+pad&&y2>ct-96-pad&&y1<cb+96+pad)return true
    if(y2>cy-48-pad&&y1<cy+48+pad)return true
    if(x2>cx-46-pad&&x1<cx+46+pad)return true
    if(roadSamples.some(([rx,ry])=>{
      const dx=rx<x1?x1-rx:rx>x2?rx-x2:0,dy=ry<y1?y1-ry:ry>y2?ry-y2:0
      return Math.hypot(dx,dy)<34+pad
    }))return true
    if(covers.some(cv=>x1<cv.x+cv.w/2+pad&&x2>cv.x-cv.w/2-pad&&y1<cv.y+cv.h/2+pad&&y2>cv.y-cv.h/2-pad))return true
    if(placedRocks.some(([ax1,ay1,ax2,ay2])=>x1<ax2+pad&&x2>ax1-pad&&y1<ay2+pad&&y2>ay1-pad))return true
    return false
  }
  for(const [tx,ty,rx,ry,conifer] of [
    [970,625,44,54,true],[970,1075,44,54,true],[2710,625,44,54,true],[2710,1075,44,54,true],
    [1515,295,68,26,false],[2165,295,68,26,false],[1515,1405,68,26,false],[2165,1405,68,26,false],
  ])copse(c,tx,ty,rx,ry,14,45,conifer)
  for(const [kx,ky,kw,kh] of [
    [135,470,52,38],[535,165,48,36],[535,1535,50,36],[960,125,48,34],[2740,125,50,34],
    [960,1575,48,34],[2740,1575,50,36],[3265,480,54,38],[3265,1210,50,36],
  ]){
    if(cityBoxBlocked(kx-kw*.55,ky-kh*.52,kx+kw*.62,ky+kh*.56,14))continue
    placedRocks.push([kx-kw*.55,ky-kh*.52,kx+kw*.62,ky+kh*.56])
    fieldRock(c,kx,ky,kw,kh)
  }
  for(let i=0;i<36;i++){
    const x=120+noise(i+seedSalt,12)*(width-240),y=110+noise(i+seedSalt,31)*(height-220)
    if(!blockedForDecor(x,y,88))copse(c,x,y,62,42,11,40,(i+seedSalt)%3===0,(x1,y1,x2,y2)=>cityBoxBlocked(x1,y1,x2,y2,12))
  }
  // 外围驻防区留下炮弹坑和翻出的土壤，不占用任何新的掩体或行军格。
  for(let i=0;i<55;i++){
    const x=130+noise(i+seedSalt,104)*(width-260),y=90+noise(i+seedSalt,51)*(height-180),r=24+noise(i,72)*39
    if(cityBoxBlocked(x-r,y-r,x+r,y+r))continue
    for(const [size,offset,col] of [[1,0,'#aa8152a8'],[.81,0,'#655034'],[.66,5,'#382e23b0']]){
      brokenPatch(c,x,y-offset,r*size,r*.73*size,i,col)
    }
    placedRocks.push([x-r,y-r,x+r,y+r])
  }
  // 顺城街与十字主街铺错缝青石，内街以深色边石和浅色条石勾出车道。
    box(c,il,it,ir-il,ib-it,'#424e4e')
    for(let i=0;i<37;i++)for(let j=0;j<33;j++){
      const x=il+j*40-(i%2)*20,y=it+i*20
      const main=Math.abs(y+10-cy)<66||Math.abs(x+20-cx)<68
      const palette=main?['#888879','#888679','#818277']:['#656d66','#626962','#5b665f']
      box(c,x,y,39,19,palette[Math.floor(noise(i,j)*3)])
    }
    for(const d of [-1,1]){
      for(const [dist,color,w] of [[62,'#504b3e',9],[60,'#dbbf87',3],[32,'#43372d40',4]]){
        line(c,cx+d*dist,it,cx+d*dist,ib,color,w)
        line(c,il,cy+d*dist,ir,cy+d*dist,color,w)
      }
      for(let i=0;i<12;i++){
        const x=il+50+i*107
        if(Math.abs(x-cx)>72)box(c,x,cy+d*55,12,7,'#d1b781',1)
      }
    }
    // 城内顺城街树仅在无建筑与无街垒重叠的既定林荫掩体位置绘制
    for(const cv of covers){
      if(cv.existingArt&&cv.type==='tree'&&cv.x>il&&cv.x<ir&&cv.y>it&&cv.y<ib){
        copse(c,cv.x,cv.y,22,10,5,34,false)
      }
    }
    for(const [r,color] of [[81,'#474d45'],[77,'#d2b87f'],[73,'#515951']])circle(c,cx,cy,r,color)
    for(let i=0;i<8;i++){
      c.save();c.translate(cx,cy);c.rotate(Math.PI*i/4)
      poly(c,[[-12,-34],[0,-69],[12,-34],[0,-23]],'#ad9565')
      poly(c,[[0,-69],[12,-34],[0,-23]],'#e0c48b')
      c.restore()
    }
    ring(c,cx,cy,29,'#e2cd96',3)
  // 在街面勾勒石阶和临街灯柱，装饰不阻挡通行。
  for(const b of buildings||[]){
    const {x,y,w,h}=b
    for(let i=0;i<3;i++)box(c,x-24+i*2,y+h*.5+i*4,48-i*4,4,'#adac9d',1,'#646862')
    drawSiegeBuilding(c,b)
    if(b.kind==='barracks'||b.kind==='hall'){
      for(const d of [-1,1]){
        const u=x+d*(w*.5-16),v=y+h*.5-5
        box(c,u-6,v-36,12,34,'#843c29',1,'#583426')
        box(c,u-7,v-36,14,3,'#efba64')
        poly(c,[[u-5,v-19],[u,v-26],[u+5,v-19],[u,v-12]],'#f2c375')
      }
    }
  }
  // 城墙内侧的投影与护墙相接，城门保持开口。
  tint(c,il,it,cx-il-63,44,'#08181cc7','#08181c00')
  tint(c,cx+63,it,ir-cx-63,44,'#08181cc7','#08181c00')
  for(const y of [it,cy+62])for(let j=0;j<6;j++)box(c,il+j*5,y,5,cy-it-62,'#08181c'+['a2','88','67','4d','31','14'][j])
  // 四面青砖厚城墙
  const drawWallBar=(x,y,w,h,outSide)=>{
    if(w<=0||h<=0)return
    box(c,x+4,y+8,w+6,h+7,'#151c21aa',1)
    box(c,x,y,w,h,'#818986',0,'#2e3433')
      const vertical=h>w
      for(let row=0;row<3;row++)for(let a=0;a<(vertical?h:w)-20;a+=28){
        const v=a+row%2*9
        box(c,x+(vertical?row*20:v),y+(vertical?v:row*20),vertical?19:26,vertical?26:19,noise(a,row)>.5?'#606e70':'#727d7a')
      }
    if(outSide==='west'||outSide==='east'){
      const inX=outSide==='west'?x+w-12:x,crenX=outSide==='west'?x-4:x+w-7
      box(c,inX,y,12,h,'#484f4e',0)
      for(let py=y+14;py<y+h;py+=18)line(c,x+2,py,x+w-2,py,'#414847',1)
      for(let py=y+8;py<y+h-10;py+=22)box(c,crenX,py,11,13,'#c0c2ac',1,'#363c3b')
    }else{
      const inY=outSide==='north'?y+h-12:y,crenY=outSide==='north'?y-4:y+h-7
      box(c,x,inY,w,12,'#484f4e',0)
      for(let px=x+14;px<x+w;px+=18)line(c,px,y+2,px,y+h-2,'#414847',1)
      for(let px=x+8;px<x+w-10;px+=22)box(c,px,crenY,13,11,'#c0c2ac',1,'#363c3b')
    }
  }
  const [gWest,gNorth,gSouth,gEast]=gates
  drawWallBar(cl,ct,wt,gWest.y-gWest.half-ct,'west');drawWallBar(cl,gWest.y+gWest.half,wt,cb-(gWest.y+gWest.half),'west')
  drawWallBar(cr-wt,ct,wt,gEast.y-gEast.half-ct,'east');drawWallBar(cr-wt,gEast.y+gEast.half,wt,cb-(gEast.y+gEast.half),'east')
  drawWallBar(cl,ct,gNorth.x-gNorth.half-cl,wt,'north');drawWallBar(gNorth.x+gNorth.half,ct,cr-(gNorth.x+gNorth.half),wt,'north')
  drawWallBar(cl,cb-wt,gSouth.x-gSouth.half-cl,wt,'south');drawWallBar(gSouth.x+gSouth.half,cb-wt,cr-(gSouth.x+gSouth.half),wt,'south')
  // 四面城墙外突敌台（马面）：城墙守军据守位置
  const bastions=[
    [cl-16,cy-160-34,wt+16,68],[cl-16,cy+160-34,wt+16,68],
    [cr-wt,cy-160-34,wt+16,68],[cr-wt,cy+160-34,wt+16,68],
    [cx-320-34,ct-16,68,wt+16],[cx+320-34,ct-16,68,wt+16],
    [cx-320-34,cb-wt,68,wt+16],[cx+320-34,cb-wt,68,wt+16],
  ]
  for(const [bx,by,bw,bh] of bastions){
    box(c,bx,by,bw,bh,'#666e6b',2,'#323837')
    cityRoof(c,bx+bw/2,by+bh/2-3,bw-4,bh-23,'jade')
  }
  // 四角重檐角楼
  const towerFlag=siege.defender==='player'?'#d9483b':'#286db6'
  for(const [tx,ty] of [[cl+wt/2,ct+wt/2],[cr-wt/2,ct+wt/2],[cl+wt/2,cb-wt/2],[cr-wt/2,cb-wt/2]]){
    box(c,tx-wt/2-8,ty-wt/2-8,wt+16,wt+16,'#626a67',2,'#2c3231')
    watchTower(c,tx,ty,wt+50,towerFlag)
  }
  const defending=siege.defender==='player'
  text(c,defending?'西关外围':'西关攻城阵地',500,cy-145,18,'rgba(226,219,184,.48)',700,'center')
  text(c,defending?'东关外围':'北郊迂回阵地',defending?2900:cx-260,defending?cy-145:ct-180,15,'rgba(226,219,184,.40)',600,'center')
  if(!defending)text(c,'南郊迂回阵地',cx-260,cb+180,15,'rgba(226,219,184,.40)',600,'center')
  if(hasMoat)text(c,'护城河',cl-mg-mw/2,ct+120,13,'rgba(170,218,232,.55)',600,'center')
  for(const cover of [...(covers||[])].filter(cv=>!cv.existingArt).sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2)))fieldPosition(c,cover)
}
// 只为动态水纹、炊烟和火星逐帧绘制，坐标与模拟时间绑定，暂停时一同停止。
function shimmer(c,x,y,len,phase){
  const flash=Math.sin(phase*Math.PI)
  if(flash<=.04)return
  const r=flash*len
  poly(c,[[x-r,y],[x-2,y-1.5],[x,y-3],[x+2,y-1.5],[x+r,y],[x,y+2]],'#ddfff8b8')
}
function fieldWeather(c,terrain,covers,time){
  const seed=covers[0].variant?.seed
  if(!seed)return
  const layout=fieldLayoutFor(terrain,seed)
  if(layout.river){
    for(let j=1;j<=96;j++){
      const x=1700+(noise(j,19)-.5)*148,y=(noise(j,15)*1700+time*(15+noise(j,29)*21))%1700
      if(layout.river.bridges.some(([a,b])=>y>a-6&&y<b+18))continue
      shimmer(c,x,y,6+noise(j,38)*14,(time*.56+noise(j,52))%1)
    }
  }else if(layout.forest){
    const {clearX:x,clearY:y}=layout.forest
    for(let i=0;i<7;i++){
      const k=(i/7+time*.64)%1
      circle(c,x+Math.sin(7*k+i)*10+14*k,y-18-k*62,3*(1-k),'#ffda6c')
    }
  }else if(layout.village){
    for(const cv of covers){
      if(cv.type!=='house'||cv.label||cv.x%2)continue
      for(let i=0;i<6;i++){
        const k=(i/6+time*.27)%1
        oval(c,cv.x-cv.w*.32+26*k+Math.sin(k*7+time+cv.x)*6,cv.y-cv.h*.35-k*66,5+11*k,6+8*k,'#fff1ce24')
      }
    }
  }
}
function cityLights(c,siege,time){
  const {left,right,top,bottom,hasMoat,cx,cy}=siege
  for(let j=0;hasMoat&&j<44;j++){
    const x=left+noise(j,101)*(right-left),y=j%2?top-34:bottom+34
    if(Math.abs(x-cx)>74&&Math.abs(Math.abs(x-cx)-320)>48)shimmer(c,x,y,12,(time*.4+noise(j,16))%1)
  }
  // 城墙被攻破后显露通道，内开的完好城门没有烟尘。
  for(const g of siege.gates){
    if(!g.breached||g.openedInside)continue
    for(let j=0;j<8;j++){
      const k=(j/8+time*.33)%1
      const x=g.x+(g.x===cx?(j%2?38:-38):Math.sign(g.x-cx)*32)
      const y=g.y+(g.y===cy?(j%2?40:-40):Math.sign(g.y-cy)*32)
      circle(c,x+k*28,y-55*k,7+k*18,'#33261d39')
    }
  }
}
const cityCache=new WeakMap()
export function battleGround(c,left,width,terrain=null,siege=null,arena=null,covers=null,time=0){
  if(covers?.[0]?.field){
    c.save();fieldBackdrop(c,terrain,arena,covers);fieldWeather(c,terrain,covers,time);c.restore()
    return
  }
  const top=arena?arena.y:116,height=arena?arena.h:551,right=left+width,bottom=top+height
  const [topCol,botCol]=BATTLE_PALETTES[terrain]||['#18362f','#1f362a']
  tint(c,left,top,width,height,topCol,botCol)
  c.save()
  c.beginPath();c.rect(left,top,width,height);c.clip()
  if(siege){
    // 静态街区与外围工事只烘培一次，城门与耐久条逐帧更新；移动端按比例降采样降低显存与填充率开销。
    let surface=cityCache.get(siege)
    if(!surface){
      const cache=battleSurface(width,height)
      if(cache){
        cache.layer.translate(-left,-top)
        paintCity(cache.layer,siege,left,top,width,height,covers)
        surface=cache.bitmap
        cityCache.set(siege,surface)
      }
    }
    if(surface)c.drawImage(surface,0,0,surface.width,surface.height,left,top,width,height)
    else paintCity(c,siege,left,top,width,height,covers)
    for(const gate of siege.gates)drawSiegeGate(c,gate,siege,time)
    cityLights(c,siege,time)
    c.restore()
    return
  }
  if(relief===undefined)relief=buildRelief()
  if(relief){c.globalAlpha=terrain==='city'?.32:.51;c.drawImage(relief,left,top,width,height);c.globalAlpha=1}
  const expanded=!!arena?.expanded
  const gridStep=expanded?110:terrain==='city'?60:80,gridCol=terrain==='city'?'#cfd8d218':'#cadcb91a'
  for(let x=Math.ceil(left/gridStep)*gridStep;x<right;x+=gridStep)line(c,x,top,x,bottom,gridCol)
  for(let y=Math.ceil(top/gridStep)*gridStep;y<bottom;y+=gridStep)line(c,left,y,right,y,gridCol)
  const midY=top+height/2
  if(expanded){
    if(terrain==='city'){
      for(const [bx,by,bw,bh] of [[260,180,300,170],[740,180,280,160],[2320,180,320,170],[2800,180,300,170],[280,1340,300,170],[2300,1340,320,170],[2780,1340,300,170]]){
        drawChineseRoof(c,bx+bw/2,by+bh/2,bw,bh,'#7d8686','#394042','#232829')
      }
    }
    const roadCols=terrain==='city'
      ?[[76,'#181d1e70'],[64,'#6c737078'],[52,'#5b615f88'],[30,'#4a4f4e99']]
      :terrain==='mountain'
      ?[[72,'#1c1f1c66'],[62,'#736d5d66'],[52,'#635f5180'],[30,'#48463e99']]
      :[[72,'#14281e66'],[62,'#84735066'],[52,'#786e4e80'],[30,'#4d513b99']]
    c.beginPath();c.moveTo(left-10,midY+120);c.bezierCurveTo(960,midY-180,1520,midY+140,2060,midY+40);c.bezierCurveTo(2580,midY-60,2960,midY-160,right+10,midY-90)
    for(const [w,col] of roadCols){c.lineWidth=w;c.strokeStyle=col;c.stroke()}
    c.lineWidth=2;c.strokeStyle='#e1cd9178';c.setLineDash([14,14]);c.stroke();c.setLineDash([])
    c.restore()
    return
  }
  if(terrain==='village'){
    for(const [fx,fy,fw,fh] of [[120,145,260,110],[960,145,280,105],[150,530,270,105],[980,520,270,115]]){
      box(c,fx,fy,fw,fh,'#5b683822',4,'#93a36426')
      for(let yy=fy+16;yy<fy+fh-8;yy+=18)line(c,fx+10,yy,fx+fw-10,yy,'#9eb06c22',1.5)
    }
  }else if(terrain==='forest'){
    for(let i=0;i<14;i++){
      const tx=left+40+i*112,topR=26+(i*13)%16,botR=24+(i*17)%16
      circle(c,tx,130+(i%3)*12,topR,'rgba(11,28,19,.55)')
      circle(c,tx+28,652-(i%3)*12,botR,'rgba(11,28,19,.55)')
    }
  }else if(terrain==='mountain'){
    c.strokeStyle='rgba(196,204,190,.12)';c.lineWidth=1.5
    for(const [cx,cy,rx,ry] of [[240,150,220,75],[1180,165,240,80],[280,640,250,85],[1120,635,230,75]]){
      c.beginPath();c.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);c.stroke()
      c.beginPath();c.ellipse(cx,cy,rx*.65,ry*.65,0,0,Math.PI*2);c.stroke()
    }
  }else if(terrain==='river'){
    c.beginPath();c.moveTo(645,112);c.bezierCurveTo(705,270,565,450,655,672)
    for(const [w,col] of [[126,'rgba(24,58,76,.48)'],[96,'rgba(33,82,110,.62)'],[62,'rgba(56,121,158,.45)'],[12,'rgba(145,205,235,.26)']]){
      c.lineWidth=w;c.strokeStyle=col;c.stroke()
    }
  }else if(terrain==='city'){
    for(const [bx,by,bw,bh] of [[80,126,180,68],[320,126,150,62],[960,126,190,64],[1190,126,170,68],[90,592,190,66],[1040,594,210,64]]){
      box(c,bx,by,bw,bh,'rgba(36,42,44,.55)',2,'rgba(164,174,170,.22)')
    }
  }
  // 道路是地面纹理，实心标注留给有减伤效果的掩体。
  c.beginPath();c.moveTo(left-5,540);c.lineTo(0,540)
  c.bezierCurveTo(410,365,545,496,818,466);c.bezierCurveTo(1099,446,1237,295,1440,280);c.lineTo(right+5,280)
  const roadCols=terrain==='city'
    ?[[68,'#181d1e70'],[58,'#6c737078'],[48,'#5b615f88'],[28,'#4a4f4e99'],[18,'#6a706d80']]
    :terrain==='mountain'
    ?[[63,'#1c1f1c66'],[56,'#736d5d66'],[50,'#635f5180'],[28,'#48463e99'],[19,'#6a665780']]
    :[[63,'#14281e66'],[56,'#84735066'],[50,'#786e4e80'],[28,'#4d513b99'],[19,'#77704c80']]
  for(const [w,col] of roadCols){
    c.lineWidth=w;c.strokeStyle=col;c.stroke()
  }
  c.lineWidth=1.5;c.strokeStyle='#e1cd9180';c.setLineDash([12,13]);c.stroke();c.setLineDash([])
  if(terrain==='river'){
    // 河道与道路交汇处绘木板浮桥。
    box(c,572,438,118,48,'#6c5133',3,'#3e2c1a')
    for(let bx=584;bx<684;bx+=12)line(c,bx,440,bx,484,'#4a3520',1.5)
    line(c,574,442,688,442,'#8d6d46',2);line(c,574,482,688,482,'#8d6d46',2)
  }
  for(const y of [118,665])for(let x=Math.ceil(left/25)*25;x<right;x+=25){
    const length=x%100===0?10:4
    line(c,x,y,x,y+(y===118?length:-length),'#d7ce9466')
  }
  c.restore()
}

export const UNIT_COLORS={enemy:'#73c6ff',friendly:'#ff897e',selected:'#83ff98'}
export function tacticalMarker(c,unit,hostile,selected,covered,scale=1){
  const {x,y,name,hp,maxHp,onWall,flanked}=unit,alive=hp>0
  const color=!alive?C.muted:hostile?UNIT_COLORS.enemy:selected?UNIT_COLORS.selected:UNIT_COLORS.friendly
  c.save();c.translate(x,y)
  if(scale!==1)c.scale(scale,scale)
  if(!alive)c.globalAlpha=.48
  if(selected&&alive)brackets(c,-23,-17,46,34,color)
  box(c,-17,-11,34,22,!alive?'#383e39':hostile?'#114e9c':selected?'#117336':'#9f262a',3,color)
  for(const d of [-1,1])line(c,-11,d*7,11,-d*7,color,1.8)
  if(flanked&&alive){
    box(c,-26,-54,52,16,'#5a241c',4,C.gold)
    text(c,'遭夹击',0,-46,12,'#ffe49e',700,'center')
  }else if(onWall&&alive){
    box(c,-26,-54,52,16,'#46331b',4,C.gold)
    text(c,'城墙上',0,-46,12,'#ffe7a3',700,'center')
  }else if(covered&&alive){
    box(c,-24,-54,48,16,'#113643',4,C.blue)
    text(c,'掩体中',0,-46,12,'#c5f2ff',700,'center')
  }
  const count=alive?Math.ceil(hp)+'人':'已阵亡'
  const w=Math.max(42,10*count.length+6)
  box(c,-w/2,-36,w,17,'#0e211fe0',4)
  text(c,count,0,-27,13,color,700,'center')
  box(c,-16,13,32,3,'#102019',1)
  if(alive)box(c,-16,13,32*hp/maxHp,3,color,1)
  const labelWidth=Math.min(138,Math.max(44,name.length*13+14))
  box(c,-labelWidth/2,21,labelWidth,20,'#10211ee8',4)
  text(c,name,0,31,14,color,700,'center',labelWidth-6)
  if(alive&&hostile&&unit.patrol){
    const mode=unit.patrol.mode
    const status=unit.routing?'撤退中':mode==='patrol'?(unit.marching?'行军中':'巡逻中'):mode==='sortie'?'侦察中':mode==='support'?'增援中':mode==='search'?'搜索中':'交战中'
    const ink=unit.routing?'#ffd07a':mode==='patrol'?'#b7d2e4':mode==='sortie'?'#ffe18d':mode==='search'?C.gold:mode==='support'?'#8ee9ff':UNIT_COLORS.enemy
    const beside=onWall||covered||flanked
    const sx=beside?labelWidth/2+29:0,sy=beside?31:-46
    box(c,sx-25,sy-9,50,18,unit.routing?'#513314':mode==='support'?'#104881':mode==='sortie'?'#4a3216':'#0b1b2af2',4,ink)
    text(c,status,sx,sy,13,ink,700,'center')
  }
  c.restore()
}
