import {box,circle,line,poly,displayPlate} from './art.js'

// 同一套 80 × 64 插画用于商品卡、仓库和小尺寸选择项。
const ink='#182520',cream='#fff0c2',honey='#e9aa4b'
function shade(c,x,w,...colors){
  const g=c.createLinearGradient?.(x,0,x+w,0)
  if(!g)return colors[1]
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function oval(c,x,y,rx,ry,color,angle=0,border){
  c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2)
  c.fillStyle=color;c.fill()
  if(border){c.strokeStyle=border;c.lineWidth=1.4;c.stroke()}
}
function shape(c,points,fill){
  poly(c,points,fill);c.strokeStyle=ink;c.lineWidth=1.4;c.stroke()
}
function cartridges(c){
  const brass=shade(c,-32,42,'#864e22','#f3c571','#80532c')
  box(c,-35,-12,46,34,'#475736',3,ink)
  box(c,-33,-8,42,28,'#788451',1)
  box(c,-36,-16,48,9,'#96a066',2,ink)
  line(c,-32,-14,7,-14,'#d6d6a2',1.5)
  for(const a of [-30,1])box(c,a,-13,5,13,brass,1,ink)
  box(c,-21,-1,14,14,'#454f34',2)
  for(let i=0;i<3;i++)line(c,-18+i*4,2,-18+i*4,10,cream,2)
  for(const [x,y] of [[9,-5],[20,-2],[31,0]]){
    c.save();c.translate(x,y);c.rotate(.13)
    const casing=shade(c,-5,10,'#955e23','#ffe9a3','#d7953a','#925120')
    shape(c,[[-3,-11],[-3,-18],[0,-26],[3,-18],[3,-11]],'#c67343')
    line(c,-1,-15,-1,-20,'#fdbb86',1)
    shape(c,[[-3,-12],[3,-12],[3,-6],[5,-3],[5,20],[-5,20],[-5,-3],[-3,-6]],casing)
    box(c,-5.5,20,11,4,casing,1,ink);c.restore()
  }
}
function shell(c){
  c.rotate(.72)
  const enamel=shade(c,-12,24,'#414d38','#b9c384','#7b854d','#37412f')
  metalTail(c)
  c.beginPath();c.moveTo(-5,-25);c.bezierCurveTo(-18,-8,-13,8,-5,16)
  c.lineTo(5,16);c.bezierCurveTo(13,8,18,-8,5,-25);c.closePath()
  c.fillStyle=enamel;c.fill();c.strokeStyle=ink;c.lineWidth=1.6;c.stroke()
  box(c,-12,-9,24,4,'#e6b75b',1,ink)
  box(c,-11,4,22,3,'#384536',1)
  box(c,-5,-30,10,7,'#aaa994',2,ink)
  line(c,-2,-29,-2,-25,cream,2)
}
function metalTail(c){
  box(c,-4,13,8,20,'#909983',1,ink)
  for(const a of [-1,1])shape(c,[[a*3,18],[a*11,25],[a*11,34],[a*3,33]],'#74825d')
  line(c,-1,17,-1,31,'#d8d5ae',1.7)
}
function grenade(c){
  // 抗战题材的木柄手榴弹，斜放以保留小图中的长柄轮廓。
  c.translate(-2,2);c.rotate(.96)
  const wood=shade(c,-6,12,'#85502b','#f4c27c','#cd8444','#764022')
  const iron=shade(c,-11,22,'#354040','#8e9991','#56625f','#384340','#252d2d')
  shape(c,[[-6,-6],[-4.6,7],[-5.5,28],[-6.5,33],[6.5,33],[5.5,28],[4.6,7],[6,-6]],wood)
  line(c,-2,1,-3,23,'#ffd897',1.3)
  line(c,2,7,1,17,'#9c5a2b',1)
  line(c,3,21,2,30,'#8b4924',1)
  box(c,-6.5,31,13,6,iron,1.6,ink)
  line(c,-5,32,4,32,'#b2b9a3',1)
  box(c,-7,-11,14,10,iron,2,ink)
  box(c,-7,-4,14,3,'#b88950',1,ink)
  shape(c,[[-8,-35],[8,-35],[11,-32],[11,-12],[8,-8],[-8,-8],[-11,-12],[-11,-32]],iron)
  oval(c,0,-34,9.5,2.4,'#727e77',0,ink)
  line(c,-8,-34,4,-35,'#c4c5ad',1.2)
  for(const y of [-30,-14]){
    box(c,-11.5,y,23,3,iron,1,ink)
    line(c,-10,y,-1,y,'#b6bcab',1)
  }
  line(c,-6,-25,-6,-17,'#a7afa1',1.3)
  line(c,5,-18,7,-20,'#798077',1)
}
function grain(c){
  for(let i=-2;i<=2;i++){
    c.save();c.translate(0,12);c.rotate(i*.32)
    line(c,0,13,0,-34,'#bf8737',2.4)
    for(let k=0;k<4;k++)for(const a of [-1,1]){
      oval(c,a*3,-9-k*6,2.8,5,k%2?honey:'#ffda76',a*.6,'#905c27')
    }
    oval(c,0,-34,3,6,'#f3bf53',0,'#915d28')
    c.restore()
  }
  box(c,-8,6,16,6,'#b94f2f',2,ink);line(c,-6,8,6,8,'#fcac69',1.4)
}
function rice(c){
  const cloth=shade(c,-25,50,'#a46a37','#eed19a','#d7a461','#8a592f')
  shape(c,[[-19,-15],[18,-15],[26,10],[23,22],[14,25],[-16,25],[-26,20],[-26,9]],cloth)
  oval(c,0,-13,22,9,'#956434',0,ink)
  oval(c,0,-15,19,8,'#dfd6b4')
  for(let i=0;i<30;i++)oval(c,Math.sin(i*6.9)*16,-17+Math.cos(i*11)*4,3,1.6,i%3?'#fff9db':'#c1bd9e',i)
  for(const x of [-20,19])line(c,x,6,x*.8,-4,'#875929',1.5)
  oval(c,0,9,11,11,'#ac442c')
  for(const a of [0,Math.PI/4,Math.PI/2,-Math.PI/4])line(c,-Math.cos(a)*7,9-Math.sin(a)*7,Math.cos(a)*7,9+Math.sin(a)*7,'#fff0c2',1.7)
}
function corn(c,cooked=false){
  c.save();c.rotate(cooked?1.32:.73)
  oval(c,0,-2,13,26,'#99531e',0,ink)
  for(let i=0;i<8;i++){
    const w=i===0||i===7?3:5
    for(let j=-2;j<=2;j++)oval(c,j*w,i*6-23,w*.46,2.6,j<0?'#ffe78a':j===2?'#df8620':'#f9bd32')
  }
  if(!cooked){
    shape(c,[[1,27],[-15,12],[-19,-13],[-9,-3],[0,15]],'#86a84c')
    shape(c,[[-5,26],[6,4],[19,-8],[13,14],[4,29]],'#587934')
    line(c,1,24,13,4,'#a3bc5c',2)
  }
  c.restore()
}
function pork(c){
  c.rotate(-.3)
  oval(c,0,0,31,20,'#b34c39',0,ink)
  oval(c,0,-3,30,18,'#ffcf9f')
  oval(c,-3,-4,23,14,'#d8624b')
  oval(c,11,-4,8,7,'#ffe3b5');circle(c,11,-4,3,'#a2523c')
  for(let i=0;i<3;i++)line(c,-20+i*7,-11,-15+i*7,3,'#ff9d77',2)
}
function salt(c){
  box(c,-17,-16,34,42,'#aed1ce',6,ink);box(c,-13,-13,21,36,'#deeee2',4)
  box(c,-18,-24,36,11,'#538692',3,ink)
  for(let i=-12;i<=12;i+=6)line(c,i,-22,i,-16,'#9ac4c0',2)
  box(c,-17,-3,34,21,'#3b7480')
  c.fillStyle='#fff6d9';c.font='bold 17px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('盐',0,7)
}
function oil(c){
  oval(c,12,2,11,12,'#bb832f',0,ink);oval(c,13,1,6,7,'#2b4038')
  shape(c,[[-12,-25],[3,-25],[3,-14],[14,-5],[14,22],[9,26],[-19,26],[-22,22],[-22,-6],[-12,-14]],shade(c,-22,36,'#bc7326','#ffe793','#d99528','#824820'))
  box(c,-14,-27,19,7,'#a54a2b',1,ink)
  box(c,-21,0,34,20,'#ffe9b3',2)
  oval(c,-4,12,5,5,'#ac6220');poly(c,[[-4,2],[-9,12],[1,12]],'#ac6220')
  line(c,-16,-5,-16,17,'#fff8c9',2.4)
}
function eggs(c){
  oval(c,0,11,30,14,'#996334',0,ink)
  for(const [x,y,color] of [[-13,-3,'#cb8f58'],[12,-6,'#e3ad69'],[0,3,'#ffdfac']]){
    oval(c,x,y,11,15,color,x*.025,'#744224')
    oval(c,x-3,y-6,3,5,'#fff1c6',.3)
  }
  shape(c,[[-30,8],[0,14],[30,8],[21,23],[-19,23]],'#ac6d2e')
  line(c,-24,14,22,18,'#e2ae55',2)
  for(let i=-2;i<=2;i++)line(c,i*10,12,i*8,22,'#724620',1.4)
}
function fish(c,cooked=false){
  const back=cooked?'#b35a28':'#468697',belly=cooked?'#f7b567':'#c6dcd4'
  c.save();c.rotate(-.22)
  shape(c,[[-9,-9],[-3,-19],[9,-11],[14,-8]],back)
  shape(c,[[-18,0],[-34,-13],[-31,0],[-34,12]],back)
  oval(c,5,0,26,13,back,0,ink)
  oval(c,6,5,23,7,belly)
  for(let i=0;i<3;i++)line(c,-9+i*7,-7,-5+i*7,3,cooked?'#70341d':'#82b8bb',2.5)
  circle(c,20,-3,4,cream);circle(c,21,-3,2.5,ink)
  c.restore()
}
function dish(c,id){
  oval(c,0,12,34,14,'#476962',0,ink)
  oval(c,0,9,35,14,'#e1dfbe',0,ink)
  oval(c,0,9,30,10,'#84a7a0')
  if(id==='cookedEgg'){
    for(const [x,y] of [[-11,5],[1,0],[12,7],[-6,11]])oval(c,x,y,15,8,'#fff6d6')
    oval(c,2,2,10,8,'#df8727');oval(c,1,0,9,6,'#ffbd30');oval(c,-3,-2,3,2,cream)
  }else if(id==='cookedMillet'){
    for(let i=0;i<3;i++){
      const y=9-6*i
      oval(c,0,y,25,9,'#ba6327',0,ink);oval(c,0,y-3,24,8,'#f5c66e')
    }
    for(let i=0;i<8;i++)oval(c,Math.sin(i*3)*18,-6+Math.cos(i)*5,2.3,1.2,'#a65724')
  }else if(id==='cookedPork'){
    for(let i=0;i<4;i++){
      const x=-23+i*11,y=i%2?-2:1
      box(c,x,y,14,15,'#934423',3,ink)
      box(c,x+1,y+3,12,4,'#f6bd79',1)
      oval(c,x+7,y,7,3,'#d77339')
    }
  }else if(id==='cookedRice'){
    oval(c,0,4,24,14,'#e8b75d')
    for(let i=0;i<44;i++)oval(c,Math.sin(i*4.1)*20,Math.cos(i*.4)*7+1,2.7,1.4,i%3?'#ffe6a0':'#bb682d',i)
    shape(c,[[-25,7],[25,7],[14,21],[-14,21]],'#48777c')
    line(c,-20,11,20,11,'#a6cebd',2)
  }else if(id==='cookedFish')fish(c,true)
  else corn(c,true)
  for(const x of [-10,3,15]){
    c.strokeStyle='#fcf0caac';c.lineWidth=2;c.beginPath();c.moveTo(x,-13)
    c.bezierCurveTo(x+5,-19,x-6,-20,x,-27);c.stroke()
  }
}
function ore(c){
  for(const [x,y,s] of [[4,-5,1],[-15,10,.7],[15,14,.63]]){
    c.save();c.translate(x,y);c.scale(s,s)
    shape(c,[[-22,8],[-14,-12],[1,-17],[18,-9],[22,11],[3,17]],'#5e7077')
    poly(c,[[-22,8],[-14,-12],[1,-17],[-6,2]],'#a1b3b6')
    poly(c,[[1,-17],[17,-9],[-6,2]],'#d5dbcc')
    poly(c,[[17,-9],[22,11],[2,17],[4,4]],'#36494e')
    line(c,-6,2,2,14,'#c28346',3);line(c,3,4,12,-2,'#de9959',2)
    c.restore()
  }
}
function wood(c){
  for(const [x,y] of [[-20,14],[0,18],[-10,-3]]){
    const a=x+31,b=y-14
    oval(c,a,b,10,10,'#a57242',0,ink)
    shape(c,[[x-4,y-9],[a-4,b-9],[a+5,b+9],[x+5,y+9]],'#8e522c')
    line(c,x+1,y-6,a+1,b-6,'#d49452',3);line(c,x+5,y+4,a+5,b+4,'#57301a',3)
    oval(c,x,y,10,10,'#edbd7a',0,ink);oval(c,x,y,6,6,'#bc7741')
    circle(c,x,y,4,'#e9b770');circle(c,x,y,2,'#86522c')
  }
}
function hay(c){
  c.rotate(-.4)
  for(let i=0;i<12;i++){
    const y=-15+i*2.7
    line(c,-27+i%3*3,y,26-i%4*2,y,[honey,'#b5823c','#ffe193'][i%3],3.5)
  }
  for(const x of [-11,11]){box(c,x-3,-16,6,33,'#744028',2,ink);line(c,x,-14,x,13,'#c8733e',2)}
}
function coins(c){
  for(const x of [-10,10])for(let i=0;i<4;i++){
    const y=18-i*6-(x<0?9:0)
    oval(c,x,y,14,6,'#ca7825',0,ink);oval(c,x,y-3,14,5,'#fbd46c')
  }
}
const art={bullets:cartridges,mortarAmmo:shell,grenades:grenade,millet:grain,rice,corn,pork,salt,oil,eggs,fish,ore,wood,grass:hay,coins}
export function supplyArt(c,id,x,y,size){
  c.save();c.translate(x,y);c.scale(size/64,size/64)
  c.lineJoin='round';c.lineCap='round'
  oval(c,0,24,27,4,'#07191380')
  if(id.startsWith('cooked'))dish(c,id)
  else art[id]?.(c)
  c.restore()
}
export function supplyPlate(c,id,x,y,w,h){
  displayPlate(c,x,y,w,h)
  supplyArt(c,id,x+w/2,y+h/2,Math.min(h-3,w*.79))
}
