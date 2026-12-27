// 天气只处理地表和环境光。掩体、兵牌和指令由战斗界面在本层之后绘制。
import {box,text,line,circle} from './art.js'
import {fieldLayoutFor} from './covers.js'

const tau=Math.PI*2
function random(i,k){
  let a=Math.imul(i,374761393)+Math.imul(k,668265263)
  a=Math.imul(a^(a>>>13),1274126177)
  return ((a^(a>>>16))>>>0)/4294967296
}
function wash(c,w,h,gradient,stops){
  if(gradient)for(const [pos,color] of stops)gradient.addColorStop(pos,color)
  c.fillStyle=gradient||stops[0][1]
  c.fillRect(0,0,w,h)
}
function halo(c,x,y,r,inner,edge){
  const g=c.createRadialGradient?.(x,y,0,x,y,r)
  if(!g)return
  g.addColorStop(0,inner);g.addColorStop(.38,edge);g.addColorStop(1,edge.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}

// 周期噪声的左右边缘连续，云雾平移时不会出现接缝。只存两张小尺寸透明纹理。
const mistTiles=new Map()
function mistTile(dark){
  if(mistTiles.has(dark))return mistTiles.get(dark)
  const w=384,h=192
  let surface
  try{
    surface=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):
      globalThis.document?.createElement?.('canvas')||globalThis.wx?.createOffscreenCanvas?.({type:'2d',width:w,height:h})
    if(!surface)return null
    surface.width=w;surface.height=h
    const ctx=surface.getContext('2d'),img=ctx?.createImageData?.(w,h)
    if(!img)return null
    const values=new Float32Array(w*h),smooth=t=>t*t*(3-2*t)
    for(const [step,gain] of [[96,.45],[48,.28],[24,.16],[12,.08],[6,.03]]){
      const columns=w/step
      for(let y=0;y<h;y++){
        const v=Math.floor(y/step),fy=smooth(y/step-v)
        const sample=j=>random(j%columns,v+step)*(1-fy)+random(j%columns,v+step+1)*fy
        for(let j=0;j<columns;j++){
          const a=sample(j),b=sample(j+1)
          for(let x=0;x<step;x++)values[y*w+j*step+x]+=(a+(b-a)*smooth(x/step))*gain
        }
      }
    }
    for(let i=0;i<values.length;i++){
      const v=smooth(Math.max(0,Math.min(1,(values[i]-.29)*2.4)))
      img.data[i*4]=dark?15:210+35*v
      img.data[i*4+1]=dark?39:229+22*v
      img.data[i*4+2]=dark?67:235+19*v
      img.data[i*4+3]=v*255
    }
    ctx.putImageData(img,0,0)
  }catch{return null}
  mistTiles.set(dark,surface)
  return surface
}
function drift(c,w,h,offset,opacity,dark=false,flip=false){
  const tile=mistTile(dark)
  if(!tile)return
  c.save()
  if(flip){c.translate(0,h);c.scale(1,-1)}
  c.globalAlpha=opacity
  const span=Math.ceil(Math.max(w,h*2.6)),left=offset%span
  for(let x=left>0?left-span:left;x<w;x+=span)c.drawImage(tile,x,0,span,h)
  c.restore()
}
function clearSky(c,w,h,t,effects){
  wash(c,w,h,c.createLinearGradient?.(0,0,w,h),[[0,'#ffde8590'],[.34,'#ffc74823'],[.64,'#ffdc6b04'],[1,'#142a403d']])
  drift(c,w,h,t*10,.18,true)
  // 从左上穿过云层的阳光，几束光的边缘各自柔化。
  const x=w*.19+Math.sin(t*.15)*38
  wash(c,w,h,c.createLinearGradient?.(x-420,300,x+440,-210),[[0,'#ffed9a00'],[.17,'#ffea971c'],[.20,'#fffcc425'],[.22,'#fffcc402'],[.33,'#fff8b600'],[.36,'#fff8b632'],[.41,'#fffacc20'],[.49,'#fff5b100'],[.55,'#fff9cb12'],[.59,'#fffbd200'],[1,'#fff5ae00']])
  if(!effects)return
  for(let i=1;i<=46;i++){
    const x=(w*random(i,8)+t*12)%(w+20)-10,y=random(i,9)*h+Math.cos(t+i)*10
    c.globalAlpha=.32+.28*Math.sin(t*1.7+i)
    circle(c,x,y,.6+random(i,15)*1.25,'#fff5b3')
  }
  c.globalAlpha=1
}
const battleRain=[[182,520,14,1.15,'#c5def153'],[88,790,24,1.55,'#d8f2ff84'],[28,1040,36,2,'#d6edff72']]
const mapRain=[[158,350,12,1,'#c1deff65'],[96,530,19,1.3,'#d5efff96'],[38,760,27,1.55,'#e0f4ff9c']]
function rain(c,w,h,t,effects,dark){
  if(!dark)wash(c,w,h,c.createLinearGradient?.(0,0,w*.15,h),[[0,'#233950ae'],[.5,'#25435d6e'],[1,'#10293d91']])
  drift(c,w,h,-t*44,.14,false,true)
  if(effects)drawRain(c,w,h,t,battleRain,54)
}
function drawRain(c,w,h,t,layers,splashes){
  const wind=.36+.055*Math.sin(t*1.9)
  c.lineCap='round'
  for(const [count,speed,len,weight,color] of layers){
    c.beginPath()
    const drops=layers===mapRain?Math.round(count*w/1440):count
    for(let i=1;i<=drops;i++){
      const travel=t*speed*(.86+random(i,len)*.28)
      const y=(random(i,speed)*(h+90)+travel)%(h+90)-45
      const x=w+60-(random(i,speed+1)*(w+120)+travel*.36)%(w+120)
      const dy=len*(.7+random(i,speed+2)*.6)
      c.moveTo(x,y);c.lineTo(x-dy*wind,y+dy)
    }
    c.lineWidth=weight;c.strokeStyle=color;c.stroke()
  }
  // 地面水花逐渐散开，避免所有涟漪同时出现。
  for(let i=0;i<splashes;i++){
    const phase=t*1.55+random(i,27),age=phase%1,k=Math.floor(phase)
    const x=w*random(i+87,k),y=h*random(i+287,k),r=1+age*(layers===mapRain?6:10)
    c.globalAlpha=(1-age)*.72;c.strokeStyle='#bce8fa';c.lineWidth=1.2
    c.beginPath();c.ellipse(x,y,r,r*.36,0,.1,5.37);c.stroke()
    if(age<.36)line(c,x-2,y-3,x-4,y-6,'#daf8ff',1.8)
  }
  c.globalAlpha=1
}
function fog(c,w,h,t,dark){
  if(!dark)wash(c,w,h,c.createLinearGradient?.(0,0,0,h),[[0,'#c5dee586'],[.47,'#9baeb529'],[1,'#c2d8d97e']])
  drift(c,w,h,t*19+270,dark?.32:.45)
  drift(c,w,h,-t*9+35,dark?.19:.28,false,true)
}
function night(c,w,h,t){
  // 月光从右上方照入，保留暗部的道路轮廓。
  wash(c,w,h,c.createLinearGradient?.(0,h,w,0),[[0,'#031028cb'],[.52,'#0c2250a8'],[1,'#16436f9c']])
  halo(c,w*.81,-h*.25,h*1.36,'#8edbff47','#77bdff26')
  drift(c,w,h,t*7,.2,true)
}

function nightLights(c,b,t,effects){
  const lamp=(x,y,r=68)=>{
    const k=1+.06*Math.sin(t*5+x)+.025*Math.cos(t*9+y)
    halo(c,x,y,r*k,'#ffab42ba','#ff922d52')
    halo(c,x,y,22*k,'#fff8b4fb','#ffbb52b0')
    circle(c,x,y,4.4,'#fff7c6')
  }
  const windows=(x,y,w)=>{
    halo(c,x,y,w*.85,'#ffab5569','#ff98352b')
    for(const d of [-1,1])for(let i=-1;i<=1;i++){
      c.fillStyle=i===0?'#fff6ac':'#ffc865'
      c.fillRect(x+d*w*.27+i*6-2,y-4,4,8)
    }
  }
  if(b.siege){
    const {buildings,gates,left,right,top,bottom}=b.siege
    for(const {x,y,w,h} of buildings)windows(x,y+h*.32,w*.86)
    for(const {x,y,side,half,breached} of gates){
      if(breached)continue
      const vert=side==='west'||side==='east'
      for(const d of [-1,1])lamp(vert?x:x+d*(half+3),vert?y+d*(half+3):y,115)
    }
    for(const x of [left+30,right-30])for(const y of [top+30,bottom-30])lamp(x,y,125)
  }else if(b.covers?.[0]?.field){
    const layout=fieldLayoutFor(b.terrain,b.covers[0].variant.seed)
    for(const {x,y,w,h,type,label} of b.covers){
      if(type==='house'){
        if(label||random(x,y)>.28)windows(x,y-h*.12,w)
        if(label)for(const d of [-1,1])lamp(x+d*w*.14,y+h*.42,86)
      }
      if(type==='ridge'&&label){
        for(const d of [-1,1])lamp(x+d*(label==='山口哨卡'?54:w*.42),y-30,100)
      }
    }
    if(layout.village){
      const {wellX,wellY}=layout.village
      for(const d of [-1,1])lamp(wellX+d*52,wellY-27,114)
    }
    if(layout.forest||layout.river){
      for(const {x,y,w,h} of layout.structures)windows(x,y+h*.33,w)
      if(layout.forest)lamp(layout.forest.clearX,layout.forest.clearY-8,210)
      if(layout.river)layout.river.bridges.forEach(([top,bottom],i)=>{
        for(const d of [-1,1]){
          const x=1700+d*(i===1?180:158)
          lamp(x,top-2,105)
          if(i===1)lamp(x,bottom-10,105)
        }
        halo(c,1700,bottom+48,126,'#92e4ff57','#6dd3ff1c')
        for(let j=0;j<16;j++){
          const phase=t*2+j*31,rx=1700+Math.sin(phase)*9+random(j,i)*86-43
          const y=bottom+20+j*7
          line(c,rx,y,rx+9+Math.cos(phase)*7,y,'#aadaffa1',2.4)
        }
      })
    }
  }
  if(effects){
    // 同一枪口的多条弹道只照亮一次，手榴弹落地后才亮起。
    const lit=new Set()
    for(const s of b.shots){
      if(s.kind==='melee')continue
      const key=Math.round(s.x)*4096+Math.round(s.y)
      if(lit.has(key))continue
      lit.add(key)
      halo(c,s.x,s.y,78,'#fff3b5c4','#ffa33765')
    }
    for(const f of b.bursts){
      if(f.life>.4)continue
      c.globalAlpha=f.life/.4
      halo(c,f.x,f.y,132,'#ffe88dda','#ff9b4777')
    }
  }
}
export function battleAtmosphere(c,b,cam,view,effects){
  if(!b.weather)return
  const {id}=b.weather,t=effects?b.time:0,{w,h}=view
  c.save()
  if(b.arena?.expanded){
    const a=b.arena
    c.beginPath();c.rect(a.x,a.y,a.w,a.h);c.clip()
  }
  // 天空及雨帘以视口为单位，灯火、爆炸照明跟随世界坐标。
  c.save()
  c.translate(cam.x-w/(2*cam.zoom),cam.y-h/(2*cam.zoom))
  c.scale(1/cam.zoom,1/cam.zoom)
  const sky=b.weather.skyId??id,dark=id==='night'
  if(dark)night(c,w,h,t)
  if(sky==='rain')rain(c,w,h,t,effects,dark)
  else if(sky==='fog')fog(c,w,h,t,dark)
  else if(!dark)clearSky(c,w,h,t,effects)
  c.restore()
  if(id==='night')nightLights(c,b,t,effects)
  c.restore()
}

// 在地图视口坐标中绘制，缩放时雨滴大小不变。旗帜、部队和文字在此层之后绘制。
export function mapAtmosphere(c,v,clock,time=0,effects=true){
  const {w,h}=v,{hour,weather:{isNight,skyId}}=clock
  c.save();c.translate(v.x,v.y)
  if(isNight)wash(c,w,h,c.createLinearGradient?.(0,h,w,0),[[0,'#06102b9c'],[1,'#21487a54']])
  else if(skyId==='clear'&&(hour<8||hour>=16)){
    const start=hour<8?0:w
    wash(c,w,h,c.createLinearGradient?.(start,0,w-start,h),[[0,'#ffbf6638'],[1,'#ef934400']])
  }
  if(skyId==='rain'){
    wash(c,w,h,c.createLinearGradient?.(0,0,0,h),[[0,'#25456266'],[1,'#30567726']])
    if(effects)drawRain(c,w,h,time,mapRain,26)
  }
  if(skyId==='fog'){
    wash(c,w,h,c.createLinearGradient?.(0,0,0,h),[[0,'#b0c8cc55'],[.5,'#c3dbda11'],[1,'#c0d5d439']])
    drift(c,w,h,time*3,.22)
  }
  c.restore()
}

const palettes={
  clear:['#2f3021','#a78c48','#ffdc82'],
  rain:['#162f3c','#427d96','#8edaff'],
  fog:['#253638','#68918c','#cef2e9'],
  night:['#192941','#546e9e','#c6d8ff']
}
export function weatherBadge(c,w,clock=null,map=false,rate=''){
  const [bg,rim,ink]=palettes[w.id]
  const symbol=w.skyId==='rain'||w.skyId==='fog'?w.skyId:w.id
  const width=map?166:178,mid=clock?(map?54:45):24
  c.save();c.translate(map?602:1056,map?14:clock?13:22)
  box(c,0,0,width,map?76:clock?90:72,bg,7,rim)
  if(clock)text(c,clock.time,rate?43:width/2,map?21:18,21,'#fff5e1',700,'center')
  if(rate){
    const accent=rate==='暂停'?'#ffca78':rate==='快速'?'#ffd978':ink
    const tag=rate==='暂停'?'⏸ 暂停':rate==='快速'?'⏩ 快速':'▶ '+rate
    box(c,81,7,79,28,'#091c1fe0',5,rim)
    text(c,tag,113,21,14,accent,700,'center',54)
    line(c,146,19,150,24,accent,2);line(c,150,24,154,19,accent,2)
  }
  c.lineCap='round'
  c.save();c.translate(clock?28:59,mid)
  if(symbol==='clear'){
    circle(c,0,0,6,ink)
    for(let i=0;i<8;i++){c.rotate(tau/8);line(c,9,0,12,0,ink,2)}
  }else if(symbol==='night'){
    circle(c,-2,0,10,ink);circle(c,2,-3,9,bg)
    for(const [x,y,r] of [[6,0,3],[10,-7,1.6]]){
      line(c,x-r,y,x+r,y,ink,1.4);line(c,x,y-r,x,y+r,ink,1.4)
    }
  }else{
    const y=symbol==='fog'?-6:-5
    circle(c,-7,y+2,5,ink);circle(c,-1,y,7,ink);circle(c,7,y+2,5,ink)
    box(c,-7,y+2,14,5,ink)
    if(symbol==='fog'){
      line(c,-12,4,7,4,ink,2);line(c,-8,9,12,9,ink,2)
    }else for(const x of [-7,0,7])line(c,x,5,x-3,11,ink,2)
  }
  c.restore()
  text(c,w.name,clock?48:83,mid,clock?17:19,ink,700,'left',width-50)
  if(!map)text(c,w.desc,89,clock?72:52,14,'#e1e9df',500,'center',166)
  c.restore()
}
