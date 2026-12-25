// 战区图的地貌只由世界坐标决定，拖动、缩放和刷新不会改变纹理。
import {C,box,text,line,circle,poly,icon,brackets,controlRegions} from './art.js'
import { RIVER_BRIDGES,FIELD_STRUCTURES,fieldLayoutFor,fieldStructuresFor,riverBridgesFor,siegeRingRoadSamples } from './covers.js'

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
function watchTower(c,x,y,size){
  c.save();c.translate(x,y);c.scale(size/100,size/100)
  box(c,-48,-36,96,89,'#1c2729a8',4)
  box(c,-46,-40,92,86,'#838981',3,'#292f30')
  cityRoof(c,0,5,100,60)
  for(const u of [-35,-20,20,35])box(c,u-3,-6,6,31,'#b24928',1,'#582a19')
  cityRoof(c,0,-14,76,46,'amber')
  for(const u of [-37,37])lantern(c,u,29)
  mapFlag(c,15,-21,'#286db6',46)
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
    // 紧凑中式坊屋/临街铺面（按建筑尺寸自适应比例绘制）
    const roofCol=kind==='granary'?'amber':kind==='shops'?'clay':kind==='academy'?'jade':'slate'
    if(w>=185){
      const cw=(w-22)/2
      for(const u of [-1,1]){
        cityRoof(c,x+u*(cw/2+3),y-4,cw,h-26,u<0?roofCol:kind==='shops'?'slate':'clay')
      }
    }else{
      cityRoof(c,x,y-4,w-16,h-24,roofCol)
    }
    for(const u of [-Math.min(26,w*.22),Math.min(26,w*.22)])lantern(c,x+u,t+h-8)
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
function drawSiegeGate(c,gate,siege){
  const {x,y,side,half,hp,maxHp,breached,name}=gate,t=siege.wallThick,vert=side==='west'||side==='east'
  c.save()
  // 城门采用双层结构：下方为砖券门洞与包铁木门（供地面进城），上方为贯通城墙马道与女墙垛口（城墙守军可直接从门顶通道走过）。
  if(vert){
    const outEdge=side==='west'?x-t/2:x+t/2,inEdge=side==='west'?x+t/2:x-t/2
    const dir=side==='west'?-1:1
    // 下层门洞内/外拱口阴影（体现通道位于城门上方、门洞在下）
    box(c,inEdge+(dir>0?-10:0),y-half+12,10,half*2-24,breached?'#1e2524':'#252b2a',1,'#3c4342')
    if(!breached){
      // 下层外侧包铁木门（微突出外沿，清晰可辨门扉与铜钉）
      const doorX=side==='west'?outEdge-8:outEdge-6
      box(c,doorX,y-half+10,14,half*2-20,'#6e3c22',2,'#2c160b')
      for(let gy=y-half+22;gy<y+half-14;gy+=18)line(c,doorX+2,gy,doorX+12,gy,'#363c3c',2.5)
      circle(c,doorX+7,y-10,3.5,'#e0be6f');circle(c,doorX+7,y+10,3.5,'#e0be6f')
    }else{
      // 城门攻破或从城内打开后，下方门洞敞开（攻破保留碎石木屑，内开为干净通道），上方马道依然可通行
      const rubX=side==='west'?outEdge-10:outEdge-4
      box(c,rubX,y-half+12,14,half*2-24,'#1c2322',1)
      if(!gate.openedInside)for(const [ox,oy,rw,rh,col] of [[dir*10,-28,16,10,'#5e432b'],[dir*14,24,18,11,'#543b26'],[-dir*10,-16,14,9,'#69706d'],[-dir*12,18,15,9,'#5d6360']]){
        box(c,x+ox-rw/2,y+oy-rh/2,rw,rh,col,2,'#242827')
      }
    }
    // 上层贯通城门通道（石砌券顶马道 + 外侧女墙垛口 + 内侧护墙，与上下城墙无缝连通）
    const deckW=t-10,deckX=side==='west'?x-t/2+8:x-t/2+2
    box(c,deckX,y-half,deckW,half*2,'#66706d',0,'#323938')
    box(c,side==='west'?deckX+deckW-10:deckX,y-half,10,half*2,'#4c5453',0)
    // 通道青石横条与中心过道线
    for(let py=y-half+12;py<y+half;py+=16)line(c,deckX+2,py,deckX+deckW-2,py,'#495250',1.2)
    line(c,deckX+deckW/2,y-half+4,deckX+deckW/2,y+half-4,'rgba(222,216,184,.28)',1.5)
    // 门顶外侧垛口
    const crenX=side==='west'?deckX-4:deckX+deckW-6
    for(let py=y-half+8;py<y+half-10;py+=22)box(c,crenX,py,10,13,'#818b87',1,'#363c3b')
    // 城门两侧角亭/门楼耳房
    const gx=side==='west'?x+4:x-4
    cityRoof(c,gx,y-half-22,t+14,30,'clay')
    cityRoof(c,gx,y+half+22,t+14,30,'clay')
  }else{
    const outEdge=side==='north'?y-t/2:y+t/2,inEdge=side==='north'?y+t/2:y-t/2
    const dir=side==='north'?-1:1
    box(c,x-half+12,inEdge+(dir>0?-10:0),half*2-24,10,breached?'#1e2524':'#252b2a',1,'#3c4342')
    if(!breached){
      const doorY=side==='north'?outEdge-8:outEdge-6
      box(c,x-half+10,doorY,half*2-20,14,'#6e3c22',2,'#2c160b')
      for(let gx=x-half+22;gx<x+half-14;gx+=18)line(c,gx,doorY+2,gx,doorY+12,'#363c3c',2.5)
      circle(c,x-10,doorY+7,3.5,'#e0be6f');circle(c,x+10,doorY+7,3.5,'#e0be6f')
    }else{
      const rubY=side==='north'?outEdge-10:outEdge-4
      box(c,x-half+12,rubY,half*2-24,14,'#1c2322',1)
      if(!gate.openedInside)for(const [ox,oy,rw,rh,col] of [[-28,dir*10,10,16,'#5e432b'],[24,dir*14,11,18,'#543b26'],[-16,-dir*10,9,14,'#69706d'],[18,-dir*12,9,15,'#5d6360']]){
        box(c,x+ox-rw/2,y+oy-rh/2,rw,rh,col,2,'#242827')
      }
    }
    const deckH=t-10,deckY=side==='north'?y-t/2+8:y-t/2+2
    box(c,x-half,deckY,half*2,deckH,'#66706d',0,'#323938')
    box(c,x-half,side==='north'?deckY+deckH-10:deckY,half*2,10,'#4c5453',0)
    for(let px=x-half+12;px<x+half;px+=16)line(c,px,deckY+2,px,deckY+deckH-2,'#495250',1.2)
    line(c,x-half+4,deckY+deckH/2,x+half-4,deckY+deckH/2,'rgba(222,216,184,.28)',1.5)
    const crenY=side==='north'?deckY-4:deckY+deckH-6
    for(let px=x-half+8;px<x+half-10;px+=22)box(c,px,crenY,13,10,'#818b87',1,'#363c3b')
    const gy=side==='north'?y+4:y-4
    cityRoof(c,x-half-22,gy,30,t+14,'clay')
    cityRoof(c,x+half+22,gy,30,t+14,'clay')
  }
  for(const d of [-1,1])lantern(c,vert?x:x+d*(half+3),vert?y+d*(half+3):y)
  c.restore()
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
    const {x,y,side,hp,maxHp,breached,name}=gate
    if(!breached){
      const ratio=Math.max(0,hp/maxHp)
      const bx=side==='west'?x-145:side==='east'?x+145:x
      const by=side==='north'?y-101:side==='south'?y+101:y-48
      box(c,bx-76,by-19,152,38,'#111a19ee',4,C.gold)
      text(c,`${name} ${Math.ceil(hp)}/${maxHp}`,bx,by-4,18,'#ffe7a8',700,'center')
      box(c,bx-56,by+10,112,4,'#2d3433',2);box(c,bx-56,by+10,112*ratio,4,'#64bafd',2)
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
    const scale=isCompactDevice()?.55:.85
    const bw=Math.max(1,Math.round(w*scale)),bh=Math.max(1,Math.round(h*scale))
    const bitmap=typeof OffscreenCanvas==='function'?new OffscreenCanvas(bw,bh):globalThis.document?.createElement?.('canvas')
    if(bitmap){bitmap.width=bw;bitmap.height=bh}
    const layer=bitmap?.getContext?.('2d')
    if(layer){
      layer.scale(scale,scale)
      paintField(layer,terrain,covers)
      surface=bitmap
      fieldCache.set(covers,surface)
    }
  }
  if(surface)c.drawImage(surface,0,0,surface.width,surface.height,0,0,w,h)
  else paintField(c,terrain,covers)
  // 标识在原画布上绘制，缩放时地名仍然清晰。标识中心也是可直接点选的掩体点。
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
function track(c,points,w){
  c.save();c.lineCap='round';c.lineJoin='round'
  c.beginPath();c.moveTo(...points[0])
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i],[a,b]=points[i+1]
    c.quadraticCurveTo(x,y,(x+a)/2,(y+b)/2)
  }
  c.lineTo(...points[points.length-1])
  for(const [s,col] of [[1.32,'#342b1b35'],[1.14,'#89734895'],[1,'#95805a'],[.62,'#776343'],[.5,'#ad9468'],[.35,'#8a754e']]){
    c.strokeStyle=col;c.lineWidth=w*s;c.stroke()
  }
  c.restore()
}
function copse(c,x,y,rx,ry,n,size,conifers=false){
  const trees=[]
  for(let i=0;i<n;i++){
    const angle=i*2.4,r=Math.sqrt((i+.4)/n)
    const a=x+Math.cos(angle)*r*rx,b=y+Math.sin(angle)*r*ry,s=size*(.55+noise(i,x)*.63)
    trees.push([a,b,s])
    oval(c,a+s*.19,b+s*.18,s*.56,s*.43,'#071e1980')
  }
  for(const [a,b,s] of trees.sort((u,v)=>u[1]-v[1])){
    const light=noise(Math.round(a),Math.round(b))
    if(conifers&&light>.48){pine(c,a,b+s*.39,s*1.22,light>.78?'#8a995a':'#578259');continue}
    circle(c,a,b,s*.44,'#102f29')
    for(let j=0;j<6;j++){
      const px=a+(j===5?0:Math.cos(j*1.26)*s*.24),py=b+(j===5?-.1:Math.sin(j*1.26)*.2)*s
      circle(c,px,py,s*.24,light>.5?'#344f2c':'#1c482f')
      circle(c,px-s*.045,py-s*.079,s*.195,light>.75?'#758944':light>.45?'#4c733d':'#356441')
      circle(c,px-s*.1,py-s*.14,s*.096,light>.5?'#b6ba5c75':'#81a45f70')
    }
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
function paintField(c,terrain,covers){
  const variant=covers?.[0]?.variant,seed=variant?.seed,nOff=variant?.noiseOffset||0
  const layout=seed?fieldLayoutFor(terrain,seed):null
  const palette={village:['#4f603b','#384d34'],forest:['#183e30','#395234'],mountain:['#474d48','#625f4d'],river:['#40583a','#2d4c3d']}
  tint(c,0,0,3400,1700,...palette[terrain])
  if(relief===undefined)relief=buildRelief()
  if(relief){c.globalAlpha=.35;c.drawImage(relief,0,0,3400,1700);c.globalAlpha=1}
  for(let i=0;i<420;i++){
    oval(c,noise(i+nOff,6)*3400,noise(i+nOff,7)*1700,30+noise(i+nOff,3)*140,noise(i+nOff,8)*80,i%2?'#c4bb6410':'#0e242314')
  }
  if(terrain==='village'){
    if(layout?.village){
      const {wellX,wellY,roads,paddies:fields,copses}=layout.village
      for(const p of fields)paddies(c,...p)
      for(const road of roads)track(c,road.pts,road.w)
      oval(c,wellX,wellY+42,192,146,'#655734')
      oval(c,wellX,wellY+36,182,140,'#988353')
      for(let i=0;i<7;i++)for(let j=0;j<7;j++){
        if(Math.hypot(i-3,j-3)<3.6)box(c,wellX-162+i*46,wellY-88+j*34,44,32,(i+j)%3?'#817963':'#726e5d',3)
      }
      oval(c,wellX+8,wellY+56,57,44,'#2f2f23')
      for(const [r,col] of [[50,'#cdc69e'],[38,'#544d3d'],[26,'#21424c']])circle(c,wellX,wellY+36,r,col)
      for(const dx of [-45,45])line(c,wellX+dx,wellY+41,wellX+dx,wellY-41,'#53381d',10)
      drawChineseRoof(c,wellX,wellY-38,124,48)
      for(const p of copses)copse(c,...p)
    }else villageScene(c,false)
  }
  if(terrain==='forest'){
    if(layout?.forest){
      const {clearX,clearY,roads,groves}=layout.forest
      for(const y of [30,1660])for(let i=0;i<9;i++)copse(c,170+i*393,y,330,155+noise(i+nOff,y)*150,40,130,true)
      for(const [gx,gy,rx,ry] of groves)copse(c,gx,gy,rx,ry,32,108,true)
      for(const road of roads)track(c,road.pts,road.w)
      oval(c,clearX,clearY+3,250,192,'#635731')
      oval(c,clearX-2,clearY-1,228,178,'#897042')
      for(let i=0;i<36;i++){
        const x=clearX-185+noise(i+nOff,25)*370,y=clearY-100+noise(i+nOff,45)*190
        circle(c,x,y,10,'#39291d');circle(c,x-2,y-4,8,'#bc9050')
      }
      for(const {x,y,w,h} of layout.structures){
        box(c,x-68,y-45,145,97,'#30261d8f')
        drawChineseRoof(c,x,y,w,h,'#cfa765','#7a4b29','#452d20')
      }
    }else forestScene(c,false)
  }
  if(terrain==='mountain'){
    if(layout?.mountain){
      const {ridges,roads}=layout.mountain
      for(const [x,y,rx,ry] of ridges){
        for(let j=0;j<10;j++){
          const r=1.2-j*.08,points=[]
          for(let i=0;i<40;i++){
            const a=i*Math.PI/20,k=r*(.94+.08*Math.sin(6*a+y)+noise(i+nOff,x)*.1)
            points.push([x+rx*Math.cos(a)*k,y+ry*Math.sin(a)*k])
          }
          poly(c,points,j%2?'#252f3060':'#77776a50')
          c.strokeStyle='#c2bb884c';c.lineWidth=2;c.stroke()
        }
        for(let i=0;i<14;i++)fieldRock(c,x+(noise(i+nOff,x)-.5)*rx*1.4,y+(noise(i+nOff,y)-.5)*ry,75+noise(i,77)*170,60+noise(i,13)*110)
        for(let i=0;i<5;i++)peak(c,x+rx*(i-2)*.26,y+ry*(.4*noise(i+nOff,8)-.1),rx*(.18+noise(i,34)*.14))
      }
      for(let i=0;i<360;i++){
        const x=noise(i+nOff,6)*3400,y=noise(i+nOff,117)*1700,s=8+noise(i,12)*30
        fieldRock(c,x,y,s,s*.75)
      }
      for(const road of roads)track(c,road.pts,road.w)
    }else mountainScene(c)
  }
  if(terrain==='river'){
    const bridges=layout?.bridges||riverBridgesFor(seed)
    const phase=layout?.river?.phase||0
    const pY1=variant?.flipY?1220:100,pY2=variant?.flipY?120:1290
    paddies(c,55,pY1,590,370,-.05,2)
    paddies(c,2680,pY2,780,390,-.08,2)
    for(const d of [-1,1]){
      const bank=points=>points.map(([x,y])=>[1700+d*x,y])
      const [b1,b2,b3]=bridges.map(([t,b])=>(t+b)/2)
      track(c,bank([[1240,b2],[820,b1],[520,b1],[0,b1]]),54)
      track(c,bank([[1160,b2],[820,b3],[540,b3],[0,b3]]),60)
      track(c,bank([[430,-40],[380,b1],[510,b2],[350,b3],[520+d*180,1750]]),44)
      track(c,bank([[1760,b2+(d<0?-60:60)],[1240,b2],[860,b2],[540,b2],[0,b2]]),86)
      for(let i=0;i<6;i++){
        const wx=540+noise(i+nOff+d*11,41)*1020,wy=120+noise(i+nOff+d*17,53)*1460
        copse(c,1700+d*wx,wy,195,105,18,92,true)
      }
    }
    for(const {x,y,w,h} of fieldStructuresFor('river',seed))drawChineseRoof(c,x,y,w,h,'#cfb277','#896434')
    const bankX=(y,d)=>1700+d*(87+14*Math.sin(y/83+d+phase)+9*Math.cos(y/34+d+phase)+noise(y,12)*11)
    for(const [size,col] of [[95,'#2b4031a6'],[73,'#8e8354'],[54,'#c3ae78'],[37,'#66a495'],[21,'#4d9794'],[0,'#2c7784'],[-22,'#22576f']]){
      const edge=[]
      for(const d of [-1,1])for(let i=0;i<=1700;i+=10){
        const y=d===1?1700-i:i
        edge.push([bankX(y,d)+size*d,y])
      }
      poly(c,edge,col)
    }
    for(let i=0;i<460;i++){
      const y=noise(i+nOff,10)*1700,x=1700+(noise(i+nOff,83)-.5)*148
      line(c,x,y,x+Math.sin(y/84)*7,y+noise(i,60)*60,'#b0f1e03d',2+noise(i,30)*4)
      if(i%5===0){const d=i%2?-1:1;fieldRock(c,bankX(y,d)+d*53,y,12+noise(i,96)*30,20)}
    }
    bridges.forEach(([top,bottom],index)=>{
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
  for(const cover of covers)fieldPosition(c,cover)
  for(let i=0;i<12500;i++){
    const x=noise(i,37)*3400,y=noise(i,38)*1700
    line(c,x,y,x+2+noise(i,19)*9,y+noise(i,27)*4,i%2?'#ffe89e20':'#09191727',1+noise(i,18)*3)
  }
  for(let x=50;x<3400;x+=110)line(c,x,0,x,1700,'#f3f3cc0d',2)
  for(let y=25;y<1700;y+=110)line(c,0,y,3400,y,'#f3f3cc0d',2)
  for(const y of [0,1700])tint(c,0,y?y-166:y,3400,166,y?'#0b191900':'#0b1919ab',y?'#0b1919ab':'#0b191900')
}
function paddies(c,x,y,w,h,angle,rows){
  c.save();c.translate(x,y);c.rotate(angle)
  const cw=w/3,ch=h/rows
  for(let i=0;i<3;i++)for(let j=0;j<rows;j++){
    const a=cw*i,b=ch*j,gold=noise(x+i,y+j)>.52
    box(c,a,b,cw-5,ch-5,'#3d4426',5,'#92834b')
    box(c,a+6,b+6,cw-17,ch-17,gold?'#887038':'#546830',3)
    for(let t=14;t<ch-16;t+=14){
      line(c,a+9,b+t,a+cw-15,b+t,gold?'#c2a650':'#869847',6)
      line(c,a+9,b+t+5,a+cw-15,b+t+5,'#282c1a8a',3)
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
  const l=-w/2,t=-h/2
  box(c,l+9,t+15,w,h,'#14180f94',5)
  box(c,l,t,w,h,'#5b422a',4)
  box(c,l+6,t+6,w-12,h-12,'#b1a077',3)
  box(c,l+16,t+16,w-32,h-32,'#846d48')
  const hut=(x,y,bw,bh)=>{
    box(c,x-bw/2+8,y,bw-16,bh*.86,'#402b1f')
    box(c,x-bw/2+11,y,bw-22,bh*.79,'#bc9866')
    box(c,x-10,y+bh*.35,20,bh*.5,'#472d1d')
    for(const side of [-1,1])box(c,x+side*bw*.27-9,y+bh*.46,18,17,'#493522',1,'#e8c78b')
    if(name==='粮仓')drawChineseRoof(c,x,y,bw,bh,'#d7b56a','#987035','#614729')
    else drawChineseRoof(c,x,y,bw,bh,'#a7afa3','#4e6265','#262c2c')
    line(c,x-bw/2,y-bh*.42,x+bw/2,y-bh*.42,'#e6e6bf44',6)
  }
  hut(0,t+h*.16,w*.96,h*.38)
  if(name==='祠堂')hut(0,t+21,w*.76,h*.28)
  for(const d of [-1,1]){
    hut(d*w*.375,h*.11,w*.24,h*.27)
    box(c,d*w*.29-w*.225,-t-16,w*.45,16,'#ac9362',2)
    box(c,d*47-6,-t-24,12,24,'#693f21')
    circle(c,d*47,-t-10,8,'#c84f29')
  }
  drawChineseRoof(c,0,-t-14,110,36)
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
  oval(c,6,12,w*.56,h*.52,'#14211677')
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
        drawChineseRoof(c,roof.x-x,roof.y-y,roof.w,roof.h)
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
    copse(c,0,0,w*.36,h*.35,10,type==='tree'?105:53,true)
    if(name.endsWith('林哨')){
      for(const d of [-1,1])line(c,d*50,-30,d*64,67,'#b5844b',13)
      drawChineseRoof(c,0,-34,144,101,'#dfba84','#965831')
    }
  }
  if(type==='stump'){
    for(const [a,b] of [[-29,-18],[28,-14],[1,20]]){
      for(const [r,col] of [[30,'#402f22'],[25,'#805433'],[20,'#e1b679'],[14,'#956b3d'],[11,'#c59957']])circle(c,a,b,r,col)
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
    for(const [s,col] of [[1,'#442c1c'],[.9,'#dca662'],[.76,'#624126']]){
      poly(c,[[-1,0],[-.65,-1],[.65,-1],[1,0],[.65,1],[-.65,1]].map(([a,b])=>[a*l*s,b*t*s]),col)
    }
    for(let j=-2;j<=2;j++)line(c,j*w*.13,t*.81,j*w*.13,-t*.81,'#b78853',10)
  }
  c.restore()
}

function paintCity(c,siege,left,top,width,height,covers=[]){
  const right=left+width,bottom=top+height
  const {left:cl,right:cr,top:ct,bottom:cb,wallThick:wt,innerLeft:il,innerRight:ir,innerTop:it,innerBottom:ib,cx,cy,gates,buildings,hasMoat}=siege
  // 真实图层层次：1) 地面与土坡 -> 2) 官道与环城路 -> 3) 护城河与石桥 -> 4) 严格避开道路/护城河/掩体的树木与石块 -> 5) 城内街区、建筑与城墙。
  tint(c,left,top,width,height,'#385340','#2b4235')
  if(relief===undefined)relief=buildRelief()
  if(relief){c.globalAlpha=.30;c.drawImage(relief,left,top,width,height);c.globalAlpha=1}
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
  // 树木与青石在道路与护城河之上绘制，且严格避开路面、河道与掩体工事，绝不重叠。
  for(const [tx,ty,rx,ry,conifer] of [
    [970,625,44,54,true],[970,1075,44,54,true],[2710,625,44,54,true],[2710,1075,44,54,true],
    [1515,295,68,26,false],[2165,295,68,26,false],[1515,1405,68,26,false],[2165,1405,68,26,false],
  ])copse(c,tx,ty,rx,ry,14,45,conifer)
  for(const [kx,ky,kw,kh] of [
    [135,470,52,38],[535,165,48,36],[535,1535,50,36],[960,125,48,34],[2740,125,50,34],
    [960,1575,48,34],[2740,1575,50,36],[3265,480,54,38],[3265,1210,50,36],
  ])if(!blockedForDecor(kx,ky,48))fieldRock(c,kx,ky,kw,kh)
  for(let i=0;i<36;i++){
    const x=120+noise(i+seedSalt,12)*(width-240),y=110+noise(i+seedSalt,31)*(height-220)
    if(!blockedForDecor(x,y,105))copse(c,x,y,68,46,12,42,(i+seedSalt)%3===0)
  }
  // 顺城街与十字主街铺错缝青石，街心铺铜色八角纹。
    box(c,il,it,ir-il,ib-it,'#424e4e')
    for(let i=0;i<37;i++)for(let j=0;j<33;j++){
      const x=il+j*40-(i%2)*20,y=it+i*20
      const main=Math.abs(y+10-cy)<66||Math.abs(x+20-cx)<68
      const palette=main?['#888879','#888679','#818277']:['#656d66','#626962','#5b665f']
      box(c,x,y,39,19,palette[Math.floor(noise(i,j)*3)])
    }
    for(const d of [-1,1]){
      line(c,cx+d*66,it,cx+d*66,ib,'#d8c79988',4)
      line(c,il,cy+d*66,ir,cy+d*66,'#d8c79988',4)
      for(const b of buildings)copse(c,b.x+d*65,b.y+Math.sign(b.y-cy)*120,24,9,4,36)
    }
    for(const [r,color] of [[81,'#474d45'],[77,'#d2b87f'],[73,'#515951']])circle(c,cx,cy,r,color)
    for(let i=0;i<8;i++){
      c.save();c.translate(cx,cy);c.rotate(Math.PI*i/4)
      poly(c,[[-12,-34],[0,-69],[12,-34],[0,-23]],'#ad9565')
      poly(c,[[0,-69],[12,-34],[0,-23]],'#e0c48b')
      c.restore()
    }
    ring(c,cx,cy,29,'#e2cd96',3)
  // 城内八大实体街区建筑
  for(const b of buildings||[])drawSiegeBuilding(c,b)
  // 四面青砖厚城墙（外侧女墙垛口 + 宽阔马道 + 内侧护墙 + 马面敌台）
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
  for(const [tx,ty] of [[cl+wt/2,ct+wt/2],[cr-wt/2,ct+wt/2],[cl+wt/2,cb-wt/2],[cr-wt/2,cb-wt/2]]){
    box(c,tx-wt/2-8,ty-wt/2-8,wt+16,wt+16,'#626a67',2,'#2c3231')
    watchTower(c,tx,ty,wt+50)
  }
  text(c,'西关攻城阵地',500,cy-145,18,'rgba(226,219,184,.48)',700,'center')
  text(c,'北郊迂回阵地',cx-260,ct-180,15,'rgba(226,219,184,.40)',600,'center')
  text(c,'南郊迂回阵地',cx-260,cb+180,15,'rgba(226,219,184,.40)',600,'center')
  if(hasMoat)text(c,'护城河',cl-mg-mw/2,ct+120,13,'rgba(170,218,232,.55)',600,'center')
  for(const cover of covers||[])if(!cover.existingArt)fieldPosition(c,cover)
}
const cityCache=new WeakMap()
export function battleGround(c,left,width,terrain=null,siege=null,arena=null,covers=null){
  if(covers?.[0]?.field){
    c.save();fieldBackdrop(c,terrain,arena,covers);c.restore()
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
      const scale=isCompactDevice()?.55:.85
      const bw=Math.max(1,Math.round(width*scale)),bh=Math.max(1,Math.round(height*scale))
      const bitmap=typeof OffscreenCanvas==='function'?new OffscreenCanvas(bw,bh):globalThis.document?.createElement?.('canvas')
      if(bitmap){bitmap.width=bw;bitmap.height=bh}
      const layer=bitmap?.getContext?.('2d')
      if(layer){
        layer.scale(scale,scale);layer.translate(-left,-top)
        paintCity(layer,siege,left,top,width,height,covers)
        surface=bitmap
        cityCache.set(siege,surface)
      }
    }
    if(surface)c.drawImage(surface,0,0,surface.width,surface.height,left,top,width,height)
    else paintCity(c,siege,left,top,width,height,covers)
    for(const gate of siege.gates)drawSiegeGate(c,gate,siege)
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
    const status=mode==='patrol'?'巡逻中':mode==='support'?'增援中':mode==='search'?'搜索中':'交战中'
    const ink=mode==='patrol'?'#b7d2e4':mode==='search'?C.gold:mode==='support'?'#8ee9ff':UNIT_COLORS.enemy
    const beside=onWall||covered||flanked
    const sx=beside?labelWidth/2+29:0,sy=beside?31:-46
    box(c,sx-25,sy-9,50,18,mode==='support'?'#104881':'#0b1b2af2',4,ink)
    text(c,status,sx,sy,13,ink,700,'center')
  }
  c.restore()
}
