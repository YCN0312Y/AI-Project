// 敌军观察方向与视野提示。只读取战场信息，不修改警戒、发现和射击判定。
export const VISION_MODES=['智能视野','全部视野','仅看朝向']
const colors={patrol:'#92dfff',search:'#ffab65',sortie:'#ffda7e',support:'#84f5ef'}
const watching=e=>e.hp>0&&e.patrol&&e.patrol.mode!=='engaged'

// 选中部队的集火目标优先。其余按接近观察范围的程度排序，避免远处的城墙压住整张地图。
export function nearestWatch(b,previous){
  const selected=b.selectedUnit
  const units=selected?.hp>0?[selected]:b.units.filter(u=>u.hp>0)
  let best=null,score=Infinity
  for(const e of b.enemies){
    if(!watching(e))continue
    if(e===selected?.focusTarget)return e
    const v=b.enemyVision(e)
    for(const unit of units){
      const dx=unit.x-v.x,dy=unit.y-v.y,d=Math.hypot(dx,dy)
      if(d>v.range*1.2||!b.wallSectorMatches(e,unit))continue
      const behind=dx*Math.cos(v.facing)+dy*Math.sin(v.facing)<d*Math.cos(v.halfAngle)
      const rank=d/v.range+(behind ? .26 : 0)-(previous===e ? .08 : 0)
      if(rank<score){score=rank;best=e}
    }
  }
  return best
}

// 门洞开合会令 navVersion 变化。微小位移复用上次轮廓，避免密集巡逻时每帧重复采样。
const profiles=new WeakMap()
function profile(b,e,v){
  const old=profiles.get(e)
  if(old&&old.version===b.navVersion&&old.range===v.range&&old.angle===v.halfAngle&&
    old.close===v.closeRadius&&Math.abs(old.facing-v.facing)<.01&&Math.hypot(old.x-v.x,old.y-v.y)<4)return old.points
  const points=[],sample={x:0,y:0}
  function ray(angle,radius){
    const dx=Math.cos(angle),dy=Math.sin(angle)
    let r=radius
    if(!e.onWall){
      sample.x=v.x+dx*r;sample.y=v.y+dy*r
      if(b.shotBlocked(e,sample,'rifle')){
        let lo=0,hi=r
        while(hi-lo>3){
          const mid=(lo+hi)/2
          sample.x=v.x+dx*mid;sample.y=v.y+dy*mid
          if(b.shotBlocked(e,sample,'rifle'))hi=mid
          else lo=mid
        }
        r=lo
      }
    }
    points.push([v.x+dx*r,v.y+dy*r])
  }
  const start=v.facing-v.halfAngle,end=v.facing+v.halfAngle
  for(let i=0;i<=54;i++)ray(start+(end-start)*i/54,v.range)
  // 敌军近身仍能察觉背后的部队，保留一圈小范围提示。
  for(let i=0;i<=20;i++)ray(end+(Math.PI*2-2*v.halfAngle)*i/20,v.closeRadius)
  profiles.set(e,{version:b.navVersion,x:v.x,y:v.y,range:v.range,angle:v.halfAngle,close:v.closeRadius,facing:v.facing,points})
  return points
}
function trace(c,points){
  c.moveTo(...points[0])
  for(let i=1;i<points.length;i++)c.lineTo(...points[i])
  c.closePath()
}
export function drawGuardFields(c,b,mode,ms,previous){
  if(!b.garrison||b.autoRaidExchange||mode===2)return null
  const focus=mode===1?null:nearestWatch(b,previous)
  if(mode!==1&&!focus)return null
  c.save()
  const a=b.arena
  c.beginPath();c.rect(a.x,a.y,a.w,a.h);c.clip()
  c.beginPath()
  if(mode===1){
    // 各轮廓同向，按非零环绕规则一次填充，相交部分不会重复着色。
    for(const e of b.enemies)if(watching(e))trace(c,profile(b,e,b.enemyVision(e)))
    c.fillStyle='#78ccff31';c.fill()
  }else{
    const v=b.enemyVision(focus),ink=colors[v.mode]||colors.patrol
    trace(c,profile(b,focus,v))
    const g=c.createRadialGradient?.(v.x,v.y,0,v.x,v.y,v.range)
    if(g){
      g.addColorStop(0,ink+'08');g.addColorStop(.7,ink+'1e')
      g.addColorStop(.94,ink+'30');g.addColorStop(1,ink+'50')
    }
    c.fillStyle=g||ink+'24';c.fill()
    c.lineJoin='round';c.lineWidth=1.5*ms;c.strokeStyle=ink+'ac';c.stroke()
  }
  c.restore()
  return focus
}

// 箭尖贴着兵牌边缘转动，不遮挡上方人数、下方血条和番号。
export function guardHeading(c,e,ms,highlight){
  if(!watching(e))return
  const a=e.facing
  if(!Number.isFinite(a))return
  const dx=Math.abs(Math.cos(a)),dy=Math.abs(Math.sin(a))
  const down=Math.sin(a)>.5
  const edge=Math.min(17/dx,(down?6:11)/dy)
  const size=Math.min(1.26,ms)
  // 上下方给人数和血条留空，向下时将箭头收进兵牌。
  const tip=Math.min(12*size,(down?11.5:18)/dy-edge)
  c.save();c.translate(e.x,e.y);c.scale(ms,ms);c.rotate(a);c.translate(edge,0)
  c.beginPath();c.moveTo(tip,0);c.lineTo(-3,-6.6*size);c.lineTo(-.5,0);c.lineTo(-3,6.6*size);c.closePath()
  c.lineJoin='round';c.lineWidth=3.2;c.strokeStyle='#081c2a';c.stroke()
  c.fillStyle=highlight?'#ffdd84':e.patrol.mode==='patrol'?'#d8f5ff':colors[e.patrol.mode]||colors.patrol;c.fill()
  c.restore()
}
