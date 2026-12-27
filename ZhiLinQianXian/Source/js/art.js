import {controlRegionGeometry} from './control-regions.js'

export const C={paper:'#0d1d1b',panel:'#152923',raised:'#213931',ink:'#f3efdd',muted:'#adc0af',line:'#425d4f',olive:'#bdd994',gold:'#edc67e',red:'#ff896b',blue:'#88c6d4'}
export function brackets(c,x,y,w,h,color=C.olive){
  for(const [px,py,sx,sy] of [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]]){
    line(c,px,py,px+sx*15,py,color,2);line(c,px,py,px,py+sy*15,color,2)
  }
}
export function box(c,x,y,w,h,fill,r=0,stroke){
  c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();
  if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke()}
}
export function text(c,value,x,y,size=16,color=C.ink,weight=400,align='left',maxWidth){
  c.font=`${weight} ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;if(maxWidth)c.fillText(String(value),x,y,maxWidth);else c.fillText(String(value),x,y)
}
export function line(c,x,y,x2,y2,color=C.line,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()}
export function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
export function poly(c,points,color){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
export function commandMap(c,x,y,w,h,labels=true){
  box(c,x,y,w,h,'#1c2d25',2,C.line)
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
  const p=(u,v)=>[x+w*u,y+h*v]
  for(const [points,color] of [
    [[[0,0],[.34,0],[.42,.22],[.30,.48],[.11,.55],[0,.33]],'#283a2b'],
    [[[.22,.40],[.44,.21],[.66,.31],[.73,.59],[.59,.91],[.33,1],[.17,.76]],'#24392d'],
    [[[.70,0],[1,0],[1,.72],[.87,.66],[.79,.37]],'#3b3429'],
    [[[0,.75],[.20,.68],[.30,1],[0,1]],'#303e2d']
  ])poly(c,points.map(([u,v])=>p(u,v)),color)
  for(let gx=x;gx<x+w;gx+=48)line(c,gx,y,gx,y+h,'#304136')
  for(let gy=y;gy<y+h;gy+=48)line(c,x,gy,x+w,gy,'#304136')
  c.globalAlpha=.55
  for(const [u,v,scale] of [[.12,.18,1],[.50,.18,1.2],[.82,.83,1.1]]){
    for(let ring=0;ring<6;ring++){
      c.beginPath()
      for(let i=0;i<=40;i++){
        const a=i/40*Math.PI*2,r=(28+ring*14)*scale*(1+.12*Math.sin(a*3+ring*.3)),px=x+w*u+Math.cos(a)*r*1.5,py=y+h*v+Math.sin(a)*r*.55
        if(i)c.lineTo(px,py);else c.moveTo(px,py)
      }
      c.strokeStyle='#697354';c.lineWidth=1;c.stroke()
    }
  }
  c.globalAlpha=1
  const river=()=>{c.beginPath();c.moveTo(x+w*.39,y-20);c.bezierCurveTo(x+w*.29,y+h*.24,x+w*.66,y+h*.50,x+w*.53,y+h+.2*h)}
  river();c.strokeStyle='#284747';c.lineWidth=18;c.stroke()
  river();c.strokeStyle='#52716b';c.lineWidth=3;c.stroke()
  c.setLineDash([7,7]);c.beginPath();c.moveTo(x+w*.87,y+h*.12);c.lineTo(x+w*.83,y+h*.36);c.lineTo(x+w*.90,y+h*.65);c.lineTo(x+w*.86,y+h*.9);c.strokeStyle='#96705a';c.lineWidth=2;c.stroke();c.setLineDash([])
  if(labels){
    text(c,'驻地区',x+w*.15,y+h*.17,15,'#809175',600)
    text(c,'河谷地带',x+w*.48,y+h*.40,13,'#91aaa0')
    text(c,'前线区域',x+w*.89,y+h*.92,13,'#b59073',600)
  }
  c.restore();brackets(c,x,y,w,h,C.olive)
}
let controlGeometryKey='',controlGeometry
export function controlRegions(c,sites,landmarks){
  let key=String(landmarks.length)
  for(const s of sites)key+=`|${s.id}:${s.x},${s.y}`
  if(key!==controlGeometryKey){controlGeometry=controlRegionGeometry(sites,undefined,landmarks);controlGeometryKey=key}
  // 同向复合路径只填一次：连接处不会颜色叠深，也不会出现内部边界。
  c.save();c.beginPath()
  for(const points of controlGeometry.polygons){
    points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath()
  }
  c.fillStyle='rgba(151,48,40,.34)';c.fill()
  c.beginPath()
  for(const [a,b] of controlGeometry.boundary){c.moveTo(a.x,a.y);c.lineTo(b.x,b.y)}
  c.strokeStyle='#fb9272';c.lineWidth=4;c.lineCap='round';c.stroke();c.restore()
}
export function regionRoads(c,roads,location,view){
  const visible=[]
  for(const road of roads){
    const from=location(road.from),to=road.end||location(road.to)
    if(view){
      const [x1,y1,x2,y2]=road.controls,margin=32
      if(Math.max(from.x,to.x,x1,x2)<view.x-margin||Math.min(from.x,to.x,x1,x2)>view.x+view.w+margin||
         Math.max(from.y,to.y,y1,y2)<view.y-margin||Math.min(from.y,to.y,y1,y2)>view.y+view.h+margin)continue
    }
    visible.push({road,from,to})
  }
  if(!visible.length)return
  c.save();c.lineCap='round';c.lineJoin='round'
  // 全部道路统一加宽、全局分层绘制，确保缩放时始终清晰醒目且路口自然融合无断痕。
  for(const [color,width] of [['rgba(10,20,15,.48)',30],['#242d23',24],['#b49a68',18],['#e2ce98',8.5]]){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    for(const {road,from,to} of visible){c.moveTo(from.x,from.y);c.bezierCurveTo(...road.controls,to.x,to.y)}
    c.stroke()
  }
  c.restore()
}
export function icon(c,type,x,y,size=28,color=C.ink){
  c.save();c.translate(x,y);c.scale(size/28,size/28);c.strokeStyle=color;c.fillStyle=color;c.lineWidth=1.8;c.lineJoin='round';c.lineCap='round';
  const path=points=>{c.beginPath();points.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.stroke()}
  if(type==='warehouse'){path([[-11,-4],[0,-12],[11,-4],[11,11],[-11,11],[-11,-4]]);path([[-6,11],[-6,1],[6,1],[6,11]]);path([[-6,5],[6,5]])}
  else if(type==='shop'){path([[-10,-5],[-8,-11],[8,-11],[11,-5],[-10,-5],[-10,11],[10,11],[10,-5]]);path([[-3,11],[-3,3],[4,3],[4,11]]);path([[-11,-1],[11,-1]])}
  else if(type==='formation'){box(c,-5,-12,10,7,null,1,color);path([[0,-5],[0,0],[-9,0],[-9,5]]);path([[0,0],[9,0],[9,5]]);box(c,-14,5,10,7,null,1,color);box(c,4,5,10,7,null,1,color)}
  else if(type==='army'){c.beginPath();c.arc(0,-5,7,Math.PI,Math.PI*2);c.stroke();path([[-9,-4],[9,-4]]);path([[-5,-2],[-4,4],[0,7],[4,4],[5,-2]]);path([[-11,13],[-10,8],[-5,6],[0,11],[5,6],[10,8],[11,13]])}
  else if(type==='tasks'){path([[-8,-11],[8,-11],[8,12],[-8,12],[-8,-11]]);path([[-4,-4],[-1,-1],[5,-7]]);path([[-4,5],[4,5]])}
  else if(type==='settings'){for(let i=0;i<8;i++){const a=i*Math.PI/4;line(c,Math.cos(a)*8,Math.sin(a)*8,Math.cos(a)*12,Math.sin(a)*12,color,3)}c.beginPath();c.arc(0,0,8,0,Math.PI*2);c.stroke();circle(c,0,0,3,color)}
  else if(type==='ammo'){for(const dx of [-7,0,7]){path([[dx-2,10],[dx-2,-5],[dx,-11],[dx+2,-5],[dx+2,10],[dx-2,10]]);line(c,dx-2,5,dx+2,5,color)}}
  else if(type==='shell'){path([[-6,11],[-6,-4],[0,-13],[6,-4],[6,11],[-6,11]]);line(c,-9,11,9,11,color,3);line(c,-6,4,6,4,color,2)}
  else if(type==='grenade'){c.rotate(.82);box(c,-5,-14,10,11,null,1,color);box(c,-2,-3,4,16,null,1,color);line(c,-5,-11,5,-11,color);line(c,-3,11,3,11,color)}
  else if(type==='target'){c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.stroke();line(c,-14,0,14,0,color);line(c,0,-14,0,14,color);circle(c,0,0,3,color)}
  else if(type==='lock'){box(c,-8,-1,16,13,null,2,color);c.beginPath();c.arc(0,-1,5,Math.PI,Math.PI*2);c.stroke();circle(c,0,5,1.5,color)}
  else if(type==='flag'){path([[-8,13],[-8,-12],[10,-12],[5,-5],[10,1],[-8,1]])}
  else if(type==='village'){path([[-12,0],[-4,-7],[4,0],[4,11],[-12,11],[-12,0]]);path([[1,-4],[6,-10],[13,-3],[13,8],[7,8]]);path([[-7,11],[-7,4],[-2,4],[-2,11]])}
  else if(type==='city'){path([[-13,12],[-13,-11],[-8,-11],[-8,-5],[-3,-5],[-3,-11],[3,-11],[3,-5],[8,-5],[8,-11],[13,-11],[13,12],[-13,12]]);path([[-4,12],[-4,4],[0,1],[4,4],[4,12]]);path([[-8,-1],[-8,3]]);path([[8,-1],[8,3]])}
  else if(type==='mountain'){path([[-13,10],[-3,-12],[7,10],[-13,10]]);path([[2,-1],[8,-8],[14,10],[7,10]]);path([[-7,-3],[-3,-1],[0,-4]])}
  else if(type==='forest'){for(const dx of [-7,6]){path([[dx,12],[dx,5]]);path([[dx,-12],[dx-6,0],[dx-3,0],[dx-8,7],[dx+8,7],[dx+3,0],[dx+6,0],[dx,-12]])}}
  else if(type==='river'){for(const dy of [-8,0,8]){c.beginPath();c.moveTo(-13,dy);c.bezierCurveTo(-5,dy-7,5,dy+7,13,dy);c.stroke()}}
  else if(type==='fish'){
    c.beginPath();c.moveTo(-8,0);c.bezierCurveTo(-2,-9,8,-9,13,0);c.bezierCurveTo(8,9,-2,9,-8,0);c.stroke()
    path([[-8,0],[-14,-6],[-14,6],[-8,0]]);circle(c,8,-2,1.3,color)
  }
  else if(type==='coin'){c.beginPath();c.arc(0,0,11,0,Math.PI*2);c.stroke();text(c,'G',0,1,14,color,700,'center')}
  else if(type==='grain'){path([[-8,12],[-9,-3],[-5,-7],[5,-7],[9,-3],[8,12],[-8,12]]);path([[-6,-7],[-8,-12],[7,-12],[5,-7]]);path([[0,7],[0,-3]]);path([[0,2],[-4,-1]]);path([[0,5],[4,1]])}
  else if(type==='corn'){c.beginPath();c.ellipse(0,-1,6,12,.3,0,Math.PI*2);c.stroke();path([[-9,4],[0,12],[10,1]]);for(const y of [-7,-2,3])line(c,-3,y,4,y,color)}
  else if(type==='meat'){c.beginPath();c.ellipse(0,0,12,8,-.4,0,Math.PI*2);c.stroke();circle(c,4,-1,3,color);path([[-8,2],[-2,-3],[2,5]])}
  else if(type==='salt'){box(c,-8,-8,16,20,null,2,color);box(c,-6,-12,12,4,null,1,color);text(c,'盐',0,2,11,color,600,'center')}
  else if(type==='oil'){path([[-4,-12],[4,-12],[4,-6],[9,-3],[9,12],[-9,12],[-9,-3],[-4,-6],[-4,-12]]);path([[-5,1],[5,1]]);path([[0,2],[-3,7],[0,10],[3,7],[0,2]])}
  else if(type==='egg'){c.beginPath();c.ellipse(-4,2,6,10,-.25,0,Math.PI*2);c.stroke();c.beginPath();c.ellipse(6,-1,6,10,.25,0,Math.PI*2);c.stroke()}
  else if(type==='arrow'){path([[-10,0],[10,0],[4,-6]]);path([[10,0],[4,6]])}
  else if(type==='close'){path([[-7,-7],[7,7]]);path([[7,-7],[-7,7]])}
  else if(type==='kitchen'){path([[-13,-3],[13,-3],[10,10],[-10,10],[-13,-3]]);line(c,13,0,19,0,color,2);path([[-8,-3],[-8,-8],[8,-8],[8,-3]]);path([[-6,13],[-3,17],[0,13],[3,17],[6,13]])}
  else if(type==='meal'){path([[-12,1],[12,1],[8,13],[-8,13],[-12,1]]);line(c,-14,1,14,1,color,2);path([[-5,-3],[-8,-8],[-4,-12]]);path([[1,-3],[-1,-8],[3,-12]])}
  else if(type==='shield'){path([[-10,-9],[0,-13],[10,-9],[9,3],[0,13],[-9,3],[-10,-9]]);path([[-4,0],[0,5],[5,-5]])}
  else if(type==='armory'){
    path([[-13,11],[-13,-2],[-6,-7],[-6,-2],[1,-7],[1,-2],[6,-2],[6,11],[-13,11]])
    path([[6,11],[6,-10],[11,-10],[11,11],[6,11]])
    path([[8,-12],[10,-14],[13,-13]])
    box(c,-10,3,4,4,null,0,color)
    box(c,-3,3,5,8,null,0,color)
  }
  c.restore()
}
// 战场掩体：沙袋工事 / 木箱堆 / 石堆 / 残墙 / 灌丛。
export function coverArt(c,cover){
  const {w,h,type}=cover
  c.save();c.translate(cover.x,cover.y)
  c.fillStyle='rgba(8,15,10,.32)';c.beginPath();c.ellipse(0,h/2+2,w/2+2,4.5,0,0,Math.PI*2);c.fill()
  if(type==='sandbag'){
    for(let row=0;row<2;row++){
      const count=row?2:3,sw=17,sh=9,yy=-h/2+row*9
      for(let i=0;i<count;i++){
        const xx=-w/2+1+i*sw+(row?sw/2:0)
        box(c,xx,yy,sw-1,sh,'#8d875d',4,'#57543a')
        line(c,xx+4,yy+3,xx+sw-6,yy+3,'#ada776',1)
      }
    }
  }else if(type==='crate'){
    box(c,-w/2,-h/2+4,22,h-4,'#7b5a36',2,'#4b3320')
    box(c,w/2-14,-h/2,14,16,'#6f5130',2,'#4b3320')
    line(c,-w/2+3,-h/2+7,w/2-14,h/2-1,'#9d7849',1.5)
    line(c,-w/2+3,h/2-1,w/2-14,-h/2+7,'#9d7849',1.5)
    line(c,w/2-12,-h/2+4,w/2-2,h/2-4,'#9d7849',1.5)
  }else if(type==='rock'){
    poly(c,[[-w/2,h/2],[-w/2+4,-h/4],[-w/4,-h/2],[w/4,-h/2+2],[w/2-3,-h/4],[w/2,h/2]],'#6e7466')
    poly(c,[[-w/2+5,-h/4],[-w/4+2,-h/2+2],[2,-h/2+6],[-6,-h/4+2]],'#8b917f')
    circle(c,w/6,h/6,7,'#5c6255');circle(c,-w/5,h/3,5,'#7d8372')
  }else if(type==='wall'){
    box(c,-w/2,-h/2,w,h,'#807e6a',1,'#4b4a3b')
    for(let i=1;i<4;i++)line(c,-w/2+i*(w/4),-h/2+2,-w/2+i*(w/4),h/2-2,'#4f4e3f',1)
    line(c,-w/2,-1,-w/2+w*.35,-1,'#4f4e3f',1);line(c,-w/2+w*.55,3,w/2,3,'#4f4e3f',1)
    poly(c,[[-w/2-6,h/2-2],[-w/2-3,-3],[-w/2+2,h/2-2]],'#6f6d5c')
  }else if(type==='house'){
    box(c,-w/2+4,-2,w-8,h/2+2,'#8d7a55',1,'#4d4029')
    poly(c,[[-w/2,0],[0,-h/2],[w/2,0],[w/2-5,3],[-w/2+5,3]],'#525d58')
    line(c,-w/2+6,-1,0,-h/2+2,'#7c8982',1.5);line(c,0,-h/2+2,w/2-6,-1,'#3a433f',1.5)
    box(c,-6,5,12,h/2-5,'#483621',1,'#2d2013')
    box(c,-w/2+10,6,9,7,'#323c38',1,'#5c4c33');box(c,w/2-19,6,9,7,'#323c38',1,'#5c4c33')
  }else if(type==='haystack'){
    poly(c,[[-w/2+2,h/2],[-w/2+7,-2],[0,-h/2],[w/2-7,-2],[w/2-2,h/2]],'#b59a4b')
    poly(c,[[0,-h/2],[w/2-7,-2],[w/2-2,h/2],[2,h/2]],'#8e7634')
    line(c,-w/2+8,2,w/2-8,2,'#614f26',2)
    for(let i=-2;i<=2;i++)line(c,i*6,-h/2+8,i*7,h/2-2,'#cbb265',1)
  }else if(type==='fence'){
    line(c,-w/2, -3,w/2,-3,'#7d5d38',3);line(c,-w/2,4,w/2,4,'#694d2d',3)
    for(let i=0;i<5;i++){
      const px=-w/2+5+i*((w-10)/4)
      box(c,px-2.5,-h/2,5,h,'#89673e',1,'#4a351e')
    }
  }else if(type==='tree'){
    box(c,-5,2,10,h/2-2,'#5e4328',1,'#392715')
    for(const [dx,dy,r,col] of [[-12,-2,13,'#2a4b32'],[11,-1,12,'#26452e'],[0,-11,14,'#36603e'],[-4,2,11,'#315738'],[5,-6,10,'#427049']])circle(c,dx,dy,r,col)
    circle(c,-6,-12,4.5,'#578a5d')
  }else if(type==='log'){
    box(c,-w/2+2,-h/2+2,w-6,h-4,'#6f5032',5,'#3f2b19')
    line(c,-w/2+8,-2,w/2-10,-2,'#8d6844',2);line(c,-w/2+10,4,w/2-12,4,'#533a22',1.5)
    circle(c,w/2-5,0,h/2-2,'#bfa374');circle(c,w/2-5,0,h/2-5,'#876843');circle(c,w/2-5,0,2,'#593f24')
  }else if(type==='stump'){
    poly(c,[[-w/2+2,h/2],[-w/2+7,-h/4],[w/2-7,-h/4],[w/2-2,h/2]],'#66492d')
    line(c,-6,-2,-8,h/2-2,'#46301b',2);line(c,5,-1,7,h/2-2,'#46301b',2)
    c.fillStyle='#b99b6a';c.beginPath();c.ellipse(0,-h/4,w/2-6,6,0,0,Math.PI*2);c.fill()
    c.strokeStyle='#7a5c38';c.lineWidth=1.2;c.beginPath();c.ellipse(0,-h/4,w/2-11,3.2,0,0,Math.PI*2);c.stroke()
  }else if(type==='boulder'){
    poly(c,[[-w/2,h/2],[-w/2+3,-h/5],[-w/5,-h/2],[w/5,-h/2+2],[w/2-2,-h/6],[w/2,h/2]],'#616864')
    poly(c,[[-w/2+5,-h/5],[-w/5+1,-h/2+2],[w/7,-h/2+4],[0,-2],[-w/4,2]],'#878f8a')
    poly(c,[[w/7,-h/2+4],[w/2-2,-h/6],[w/2,h/2],[2,h/2]],'#484e4b')
    line(c,-4,-4,10,8,'#3a403d',1.5)
  }else if(type==='ridge'){
    poly(c,[[-w/2,h/2],[-w/2+8,-h/2+3],[w/2-8,-h/2],[w/2,h/2]],'#6a634b')
    poly(c,[[-w/2+8,-h/2+3],[w/2-8,-h/2],[w/2-12,0],[-w/2+10,2]],'#8e8667')
    line(c,-w/2+10,-h/2+3,w/2-10,-h/2+1,'#ada480',1.5)
  }else if(type==='reeds'){
    c.fillStyle='#364b3a';c.beginPath();c.ellipse(0,h/2-2,w/2-2,5,0,0,Math.PI*2);c.fill()
    for(const [dx,topY,lean,col] of [[-16,-14,-4,'#7a9050'],[-9,-17,-2,'#96a057'],[-2,-15,1,'#7d9250'],[6,-18,3,'#a3a159'],[13,-13,5,'#7f9452'],[18,-10,6,'#929e57']]){
      line(c,dx,h/2-2,dx+lean,topY,col,2);circle(c,dx+lean,topY,2.2,'#cfc384')
    }
  }else if(type==='boat'){
    poly(c,[[-w/2,2],[-w/3,-h/2+2],[w/3,-h/2+2],[w/2,2],[w/3,h/2-1],[-w/3,h/2-1]],'#725233')
    poly(c,[[-w/2+4,1],[-w/3+2,-h/2+4],[w/3-2,-h/2+4],[w/2-4,1]],'#8c6742')
    line(c,-w/2+3,1,w/2-3,1,'#47311d',2)
    for(let i=-1;i<=1;i++)line(c,i*12,-h/2+4,i*12,h/2-2,'#4f3720',1.4)
  }else if(type==='bunker'){
    poly(c,[[-w/2,h/2],[-w/2+6,-h/2+4],[w/2-6,-h/2+4],[w/2,h/2]],'#6b706b')
    box(c,-w/2+4,-h/2+1,w-8,8,'#858b84',2,'#464b46')
    box(c,-16,-3,32,6,'#161c1a',1,'#3a403d')
    line(c,-w/2+6,8,w/2-6,8,'#4f544f',1);line(c,0,8,0,h/2-2,'#4f544f',1)
  }else if(type==='barricade'){
    box(c,-w/2+4,0,w-8,h/2,'#847d57',3,'#4f4b34')
    box(c,-w/2+8,-h/2+5,w-16,9,'#7d5d38',1,'#4a351e')
    for(const sx of [-w/2+6,w/2-6]){line(c,sx-5,-h/2,sx+5,h/2,'#a07d4f',2.5);line(c,sx+5,-h/2,sx-5,h/2,'#6e5231',2.5)}
  }else{
    for(const [dx,dy,r,color] of [[-w/4,h/8,11,'#36553a'],[0,-h/4,12,'#3f6244'],[w/4,h/10,10,'#36553a'],[-2,h/6,9,'#44684a']])circle(c,dx,dy,r,color)
    circle(c,-w/5,-h/5,5,'#4d7352');circle(c,w/6,-h/8,4,'#4d7352')
  }
  c.restore()
}
export function tank(c,x,y,s,color,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);box(c,-22,-15,44,30,'#263a31',5);box(c,-19,-18,38,7,'#1f302a',2);box(c,-19,11,38,7,'#1f302a',2);box(c,-19,-11,38,22,color,3);box(c,-9,-9,21,18,'#94a071',4);box(c,3,-3,33,6,'#b1b593',1);line(c,-16,-7,-9,-7,'#c0c4a0');c.restore()
}
// 侧视军械插画，按同一中心点缩放。木质、发蓝钢和黄铜分别着色。
const gunInk='#101918',brass='#e7b769'
function gunPart(c,points,fill,stroke=gunInk,width=1.4){
  poly(c,points,fill)
  c.strokeStyle=stroke;c.lineWidth=width;c.stroke()
}
function metal(c,x,y,w,h,r=1,green=false){
  const g=c.createLinearGradient?.(x,y,x,y+h)
  const palette=green?['#d1ce96','#8c9b65','#535f3a','#313d2c']:['#e4e3ce','#99acac','#4e646a','#233339']
  if(g)for(const [i,t] of [0,.26,.6,1].entries())g.addColorStop(t,palette[i])
  box(c,x,y,w,h,g||palette[1],r,gunInk)
}
function rivet(c,x,y){
  circle(c,x,y,1.6,gunInk);circle(c,x-.25,y-.3,1,brass)
}
function trigger(c,x,y){
  c.save();c.translate(x,y)
  c.beginPath();c.moveTo(-6,0);c.bezierCurveTo(-6,11,8,10,8,0)
  c.lineWidth=2.7;c.strokeStyle=gunInk;c.stroke()
  c.lineWidth=1.25;c.strokeStyle='#adb3a4';c.stroke()
  c.beginPath();c.moveTo(-1,0);c.quadraticCurveTo(-2,3,1,5)
  c.lineWidth=1.7;c.strokeStyle=brass;c.stroke()
  c.restore()
}
function stock(c,sniper){
  gunPart(c,[[-85,-2],[-61,-4],[-44,0],[-32,-3],[-18,-3],[-18,5],[-42,7],[-57,16],[-85,19]],sniper?'#82452e':'#995831')
  poly(c,[[-83,0],[-61,-3],[-45,1],[-34,-2],[-23,-2],[-24,2],[-45,4],[-62,1],[-83,5]],'#dd9855')
  poly(c,[[-83,15],[-60,12],[-45,5],[-36,6],[-56,15],[-83,18]],'#603420')
  for(let i=0;i<3;i++){
    c.beginPath();c.moveTo(-80,6+i*4);c.bezierCurveTo(-67,7+i*2,-64,2+i*5,-51,5+i*1.5)
    c.strokeStyle=i===1?'#713a24':'#c5844b';c.lineWidth=1;c.stroke()
  }
  metal(c,-86,-2,4,21)
  if(sniper)gunPart(c,[[-79,-3],[-74,-7],[-57,-7],[-50,-1],[-61,1],[-79,1]],'#b07143')
  rivet(c,-74,9);rivet(c,-44,3)
}
function longGun(c,sniper){
  stock(c,sniper)
  trigger(c,-31,6)
  metal(c,-24,2,14,sniper?11:6)
  metal(c,-4,-6,89,6)
  metal(c,81,-7,5,8)
  const end=sniper?31:56
  gunPart(c,[[-34,0],[-7,-2],[2,-6],[end-3,-6],[end,-1],[end,4],[-36,7]],sniper?'#95472b':'#b16b39')
  line(c,-28,2,end-3,0,'#f2b664',1.6)
  line(c,-23,5,end-4,2,'#75381e',1.5)
  metal(c,-37,-8,34,9,2);metal(c,-32,-10,23,4)
  line(c,-30,-5,-11,-5,'#cbd3ca',1)
  line(c,-33,-5,-39,3,gunInk,4);line(c,-33,-5,-39,3,'#c5cfbd',2)
  circle(c,-39,4,3,gunInk);circle(c,-39,3.6,2,'#acb9ac')
  for(const a of [6,end-5])metal(c,a,-7,5,12)
  if(sniper){
    for(const a of [-27,-2])metal(c,a,-18,5,11)
    metal(c,-39,-23,57,9,3);metal(c,-42,-25,13,13,2)
    metal(c,-16,-26,8,5);metal(c,11,-26,17,15,2)
    box(c,24,-24,3,11,'#66c0c8',1);line(c,25,-23,25,-19,'#c9faff',1)
    for(const a of [-26,-4,13])box(c,a,-23,2,9,brass)
    line(c,37,-3,78,-3,'#afc4c9',1)
  }else{
    metal(c,-2,-10,12,4);metal(c,74,-12,4,7)
    line(c,55,4,76,4,'#c4b694',1.6)
    for(const a of [-48,48])rivet(c,a,3)
  }
}
function pistol(c){
  // 老式长管手枪，深色木握把和方形机匣。
  metal(c,5,-24,52,8);metal(c,52,-25,7,10);metal(c,51,-30,4,6)
  metal(c,-48,-25,12,8);metal(c,-41,-30,6,7)
  gunPart(c,[[-38,-21],[-14,-17],[-20,3],[-28,30],[-26,35],[-52,35],[-54,30],[-43,2],[-34,-8]],'#314145')
  gunPart(c,[[-37,-1],[-24,0],[-31,30],[-49,30]],'#a35b32')
  poly(c,[[-36,0],[-31,0],[-43,29],[-48,29]],'#d7944e')
  for(let j=0;j<6;j++)line(c,-36-j*1.6,4+j*4,-27-j*1.1,4+j*4,'#67331f',1.6)
  rivet(c,-37,15);metal(c,-52,31,26,4,2)
  c.save();c.translate(-14,-3);c.scale(1.45,1.6);trigger(c,0,0);c.restore()
  metal(c,-4,-11,20,24,2);box(c,-1,-6,13,15,'#354748',1)
  metal(c,-6,10,24,4)
  metal(c,-40,-25,59,11,2);metal(c,-37,-15,54,13)
  box(c,-34,-13,25,8,'#233437',2,'#89958c')
  for(let i=0;i<5;i++)line(c,-35+i*3,-23,-36+i*3,-17,'#263a3e',1.5)
  rivet(c,-29,-9);rivet(c,-14,-9);metal(c,-18,-29,15,4)
}
function machineGun(c){
  gunPart(c,[[-84,-4],[-59,-6],[-42,-2],[-29,-3],[-28,6],[-51,6],[-64,12],[-84,14]],'#9d582e')
  poly(c,[[-81,-2],[-61,-4],[-44,0],[-52,2],[-80,4]],'#d99855')
  metal(c,-85,-4,4,18);line(c,-75,9,-57,4,'#66371e',2)
  gunPart(c,[[-41,5],[-28,5],[-34,24],[-47,24]],'#a05b31')
  line(c,-39,8,-43,21,'#efb468',1.7);trigger(c,-23,7)
  for(const foot of [32,68]){
    line(c,49,2,foot,31,gunInk,5);line(c,49,2,foot,31,'#aab9b0',2.6)
    metal(c,foot-4,29,9,4)
  }
  metal(c,14,-6,69,8);metal(c,71,-8,14,12)
  metal(c,16,-8,42,12)
  for(let i=0;i<9;i++)box(c,20+i*4,-5,2,7,'#122427',1)
  metal(c,45,-9,7,17);rivet(c,48,5);metal(c,62,-15,4,10)
  gunPart(c,[[-12,-8],[-11,-32],[5,-32],[7,-25],[8,-9]],'#647676')
  for(let i=0;i<3;i++)line(c,-8+i*5,-29,-7+i*5,-11,'#2c3a3d',2)
  metal(c,-42,-9,59,17,2);box(c,-37,-4,45,9,'#354649',1)
  for(let i=0;i<4;i++)rivet(c,-31+i*11,0)
  metal(c,10,-10,7,20);metal(c,15,5,21,6)
  line(c,-39,-7,-16,-7,'#e3e2c2',1)
}
function mortar(c){
  gunPart(c,[[-52,29],[-43,22],[-9,22],[1,29],[-2,35],[-52,35]],'#52604b')
  metal(c,-53,29,55,6,2,true)
  for(const a of [-45,-8])rivet(c,a,32)
  c.save();c.translate(-29,26);c.rotate(-1.08)
  metal(c,-4,-9,71,18,3,true)
  metal(c,2,-10,13,20,2);metal(c,60,-11,10,22,1)
  box(c,67,-8,3,16,gunInk,1);metal(c,34,-11,7,22)
  line(c,16,-5,32,-5,'#ece2ac',2)
  c.restore()
  for(const a of [4,46]){
    line(c,25,1,a,33,gunInk,7);line(c,25,1,a,33,'#83967a',4)
    metal(c,a-5,31,12,4)
  }
  metal(c,-10,-10,38,7);metal(c,19,-15,9,19,2,true)
  circle(c,24,-6,6,gunInk);circle(c,24,-6,4,brass);circle(c,24,-6,2,'#4c4736')
  line(c,14,17,36,17,'#a5aa89',2)
}
export function weaponArt(c,id,x,y,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);c.lineJoin='round';c.lineCap='round'
  if(id==='mortar')mortar(c)
  else if(id==='pistol'){c.rotate(-.12);pistol(c)}
  else if(id==='machinegun'){c.rotate(-.09);machineGun(c)}
  else{c.rotate(-.2);longGun(c,id==='sniper')}
  c.restore()
}

export function displayPlate(c,x,y,w,h){
  const bg=c.createLinearGradient?.(x,y,x+w,y+h)
  if(bg){bg.addColorStop(0,'#344840');bg.addColorStop(.55,'#1c302d');bg.addColorStop(1,'#11231f')}
  box(c,x,y,w,h,bg||C.panel,5,'#65715d')
  for(let i=20;i<w;i+=20)line(c,x+i,y+2,x+i,y+h-2,'#e5cd870d')
  for(let i=21;i<h;i+=21)line(c,x+2,y+i,x+w-2,y+i,'#e5cd870d')
  for(const a of [7,w-7])for(const b of [7,h-7])rivet(c,x+a,y+b)
}
export function weaponPlate(c,id,x,y){
  displayPlate(c,x,y,180,84)
  weaponArt(c,id,x+90,y+42,.94)
}
function bunker(c,x,y,s,color){
  c.save();c.translate(x,y);c.scale(s,s);poly(c,[[-42,-10],[10,-30],[49,-8],[-3,13]],'#c0c2a6');poly(c,[[-42,-10],[-3,13],[-3,39],[-42,16]],color);poly(c,[[-3,13],[49,-8],[49,18],[-3,39]],'#53614d');box(c,9,13,22,7,'#273b32');line(c,-32,6,-15,16,'#354535',5);c.restore()
}
export function cardArt(c,mode,x,y,w,h){
  c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();c.scale(w/400,h/300)
  const pal=mode==='campaign'?['#344631','#425735','#243c2c']:mode==='recruitment'?['#4a4933','#696141','#393e2b']:['#253e42','#385758','#243e47']
  box(c,0,0,400,300,pal[0]);
  for(let j=0;j<5;j++){c.strokeStyle='rgba(255,255,240,.24)';c.lineWidth=1;c.beginPath();for(let i=0;i<440;i+=8){const py=50+j*48+Math.sin(i/68+j)*24;i?c.lineTo(i,py):c.moveTo(i,py)}c.stroke()}
  poly(c,[[0,150],[100,85],[220,150],[310,100],[400,140],[400,300],[0,300]],pal[1]);
  poly(c,[[0,260],[120,200],[210,240],[330,170],[400,220],[400,300],[0,300]],pal[2]);
  if(mode==='campaign'){
    commandMap(c,0,0,400,300,false)
    const sites=[[49,213],[128,156],[205,204],[282,104],[349,141]]
    c.save();c.setLineDash([5,5]);c.strokeStyle='#c1b080';c.lineWidth=3;c.beginPath();sites.forEach(([px,py],i)=>i?c.lineTo(px,py):c.moveTo(px,py));c.stroke();c.restore()
    sites.forEach(([px,py],i)=>{
      circle(c,px,py,13,'#102219');c.beginPath();c.arc(px,py,13,0,Math.PI*2);c.strokeStyle=i===sites.length-1?C.gold:C.olive;c.lineWidth=2;c.stroke()
      circle(c,px,py,4,i===sites.length-1?C.gold:C.olive)
    })
    line(c,365,42,365,75,C.olive,2);poly(c,[[365,31],[359,45],[371,45]],C.olive);text(c,'N',365,19,12,C.olive,700,'center')
  }else if(mode==='recruitment'){
    poly(c,[[0,251],[150,179],[400,210],[400,258],[155,224],[25,300]],'#8e8056')
    box(c,21,110,102,75,'#7f805c',2);poly(c,[[9,112],[71,66],[135,112]],'#b8b18a')
    box(c,60,137,24,48,'#3e4a36',1);box(c,29,125,20,20,'#b0b78c',1)
    line(c,172,46,172,192,'#c1c39b',4);poly(c,[[174,48],[223,61],[174,83]],'#d6b365')
    line(c,235,118,235,216,'#9b9f79',5);line(c,354,118,354,216,'#9b9f79',5)
    box(c,222,84,143,75,'#c4be97',3,'#d8d2aa');box(c,229,91,129,61,'#3e5037',1)
    text(c,'报名处',294,120,30,'#e4dfba',700,'center')
    box(c,220,193,151,12,'#c0ad7e',2);box(c,230,204,10,39,'#7f805c',1);box(c,351,204,10,39,'#7f805c',1)
    box(c,263,184,32,9,'#ddd4af',1);line(c,271,188,287,188,'#8c946d')
    for(let i=0;i<5;i++){
      const x=54+i*35,y=238-i*10
      box(c,x-10,y-4,21,29,i%2?'#9ba77b':'#7d9466',4)
      circle(c,x,y-16,10,'#c5b38d');line(c,x-5,y+24,x-7,y+37,'#43553b',5);line(c,x+5,y+24,x+8,y+37,'#43553b',5)
    }
    icon(c,'army',321,177,39,'#9fb982')
  }else if(mode==='base'){
    // 根据地插画包含操场、农田与营房。
    poly(c,[[0,190],[400,145],[400,300],[0,300]],'#526641')
    for(let i=0;i<6;i++)line(c,8+i*27,300,130+i*27,191,'#a7a46a',5)
    box(c,220,109,140,89,'#8b9470',2);poly(c,[[207,111],[289,63],[374,111]],'#bcc29b')
    box(c,272,146,30,52,'#354b39',1);box(c,234,132,24,22,'#b9c7a3',1);box(c,316,132,24,22,'#b9c7a3',1)
    line(c,190,62,190,204,'#b6c49b',4);poly(c,[[192,63],[238,77],[192,95]],'#b95e43')
    for(let i=0;i<3;i++)icon(c,'army',244+i*45,243,31,'#c5d2a9')
  }else{
    box(c,0,117,400,183,'#486352');poly(c,[[0,143],[400,107],[400,137],[0,174]],'#82987a')
    for(let i=0;i<3;i++){
      const x=190+i*77,y=102+i*13
      line(c,x,y+35,x,y+105,'#b1b996',5);box(c,x-20,y-20,40,66,'#c8c9aa',6)
      circle(c,x,y+12,15,'#4c6454');circle(c,x,y+12,8,'#b4c4ae');circle(c,x,y+12,3,'#4c6454')
      text(c,`${i+1}00 M`,x,y+128,10,'#b9c8b3',600,'center')
    }
    for(let i=0;i<6;i++){const x=40+(i%3)*37,y=205+Math.floor(i/3)*42;circle(c,x,y+6,12,'#263e30');circle(c,x,y,10,'#93ac78');line(c,x+3,y,x+24,y-3,'#c1cbb0',4)}
    c.setLineDash([4,6]);line(c,8,178,390,146,'#b8c4a0',2);c.setLineDash([])
  }
  // 侦察屏的暗角、扫描纹理和目标标记。
  const shade=c.createLinearGradient(0,0,0,300);shade.addColorStop(0,'rgba(6,17,11,.12)');shade.addColorStop(.6,'rgba(6,17,11,.08)');shade.addColorStop(1,'rgba(6,17,11,.72)');box(c,0,0,400,300,shade)
  for(let py=0;py<300;py+=4)line(c,0,py,400,py,'rgba(4,15,9,.11)')
  for(let px=0;px<400;px+=50)line(c,px,0,px,300,'rgba(190,215,165,.07)')
  if(mode!=='recruitment'&&mode!=='campaign'){brackets(c,232,90,70,69,'#cbd5a5');circle(c,267,124,2,'#e0bb6a')}
  for(let i=0;i<9;i++)line(c,12+i*45,289,12+i*45,294,'#96aa7f',1)
  text(c,mode==='campaign'?'N 35° 42′ / E 108° 56′':mode==='recruitment'?'VILLAGE / VOLUNTEER ENLISTMENT':'BASE AREA / COMMAND CENTER',66,282,9,'#c6d1b9',600)
  c.restore()
}
export function background(c){
  box(c,0,0,1440,810,C.paper)
  // 固定迷彩块与战术坐标网格，不增加持续动画开销。
  for(let i=0;i<16;i++){const x=(i*263)%1440,y=(i*197)%810;poly(c,[[x,y],[x+110,y-25],[x+205,y+65],[x+150,y+122],[x+15,y+90]],i%2?'#152019':'#182119')}
  for(let x=0;x<1440;x+=40)line(c,x,106,x,810,'rgba(142,165,119,.06)')
  for(let y=106;y<810;y+=40)line(c,0,y,1440,y,'rgba(142,165,119,.06)')
  c.save();c.globalAlpha=.25
  for(let i=0;i<6;i++){c.strokeStyle='#799264';c.lineWidth=1;c.beginPath();c.arc(1250,179,35+i*27,0,Math.PI*2);c.stroke()}
  line(c,1040,179,1440,179,'#799264');line(c,1250,106,1250,360,'#799264')
  c.restore();box(c,0,0,1440,106,'#111a15');line(c,0,106,1440,106,C.line)
  box(c,0,104,410,2,C.olive)
  for(let x=48;x<1392;x+=12)line(c,x,793,x+5,788,'#526148',2)
}
