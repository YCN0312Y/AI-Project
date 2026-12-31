// Distances are in screen fractions. Only the last forward stroke counts.
(function(root){
  'use strict';
  const WINDOW=105, GRACE=82, MIN_SPEED=.34;
  function canGrab(game,x,y) {
    const r=game.handRadius;
    const dx=(x-game.w*.5)/r, dy=(y-game.h*game.handY)/r;
    return (dx/1.33)**2+(dy/.95)**2<=1 || (dx>.12 && dx<1.25 && dy>.29 && dy<1.34);
  }
  class Flick {
    constructor(game,event) {
      this.id=event.pointerId;
      this.w=game.w;
      this.h=game.h;
      this.x=event.clientX;
      this.y=event.clientY;
      this.samples=[{x:0,y:0,t:event.timeStamp}];
      this.bottom=0;
      this.lastMove=event.timeStamp;
    }
    push(event) {
      const x=(event.clientX-this.x)/this.w;
      const y=(this.y-event.clientY)/this.h;
      const t=event.timeStamp;
      const list=this.samples, prev=list.at(-1);
      if(t<prev.t) return;
      if(Math.abs(y-prev.y)>.0008) this.lastMove=t;
      this.bottom=Math.min(this.bottom,y);
      if(t===prev.t && list.length>1) list.pop();
      list.push({x,y,t});
      while(list.length>2 && list[1].t<t-WINDOW-GRACE) list.shift();
    }
    pose() {
      const {x,y}=this.samples.at(-1);
      return {side:.078*Math.tanh(4*x),lift:.075*Math.tanh(5*y)};
    }
    velocity() {
      const list=this.samples, end=list.at(-1);
      const idle=end.t-this.lastMove;
      if(list.length<2 || idle>GRACE || end.y-this.bottom<.047 || end.y<.023) return null;
      const until=end.t-Math.min(28,idle);
      const start=Math.max(list[0].t,until-WINDOW);
      let i=1;
      while(i<list.length-1 && list[i].t<start) i++;
      const a=list[i-1], b=list[i];
      const blend=(start-a.t)/Math.max(1,b.t-a.t);
      const dx=end.x-(a.x+(b.x-a.x)*blend);
      const dy=end.y-(a.y+(b.y-a.y)*blend);
      // Reject tiny jitter after a pause and a release during a backswing.
      if(dy<.026 || list.some(p=>p.t>=until-55 && p.y>end.y+.009)) return null;
      const speed=1000*dy/Math.max(50,until-start);
      if(speed<MIN_SPEED) return null;
      return {speed,slope:dx/dy};
    }
  }
  const api={Flick,canGrab,MIN_SPEED};
  if(typeof module!=='undefined') module.exports=api;
  else root.ThrowInput=api;
})(globalThis);
