// The playfield shares its peg and rail coordinates with the fixed-step solver.
(function(T,PG){
  'use strict';
  const PI=Math.PI, box=MarketToy.boxGeo;
  const brass='#ffbf45', cream='#fff2cb', red='#e54730', teal='#117573';
  const colors=[red,'#079b9e','#ec7644','#368bd5','#b8539a'];
  const X=x=>x-50, Y=y=>59-y;
  function body(name,build){
    return Toy.sculpt(name,(oval,p)=>{
      function bar(color,x,y,z,w,h,d,rot=0) {
        p(box(w,h,d),color,X(x),Y(y),z,1,1,1,0,0,rot,.44);
      }
      function disc(color,x,y,z,r,h) {
        p(new T.CylinderGeometry(r,r,h,24),color,X(x),Y(y),z,1,1,1,PI/2,0,0,.55);
      }
      function dome(color,x,y,z,r,h=r,shine=.7){
        oval(color,X(x),Y(y),z,r,r,h,0,0,0,shine);
      }
      function line(color,x1,y1,x2,y2,z,w,d) {
        bar(color,(x1+x2)/2,(y1+y2)/2,z,Math.hypot(x1-x2,y2-y1)+.13,w,d,Math.atan2(y1-y2,x2-x1));
      }
      function rail(color,r,angle,z,w,d) {
        const count=Math.ceil(angle*19);
        const point=i=>[PG.ARCH_CX+Math.cos(i*angle/count)*r,PG.ARCH_CY-Math.sin(i*angle/count)*r];
        for(let i=0;i<count;i++) line(color,...point(i),...point(i+1),z,w,d);
      }
      build({bar,disc,dome,line,rail});
    });
  }
  function cabinet(pegs){
    return body('marbleTable',({bar,disc,dome,line,rail})=>{
      // Stepped enamel case, heavy brass rim and a recessed cream bed.
      bar('#582f27',50,58,-7.9,108,122,6);
      bar('#b64b22',50,58,-5.3,108,122,4);
      bar(brass,50,58,-3.3,108,122,2);
      bar(teal,50,58,-1.85,106,120,2.2);
      bar('#ffe6af',50,58,-.55,100,116,1.1);
      bar('#fff5d2',46,68,-.26,80,67,.6);
      for(const x of [0,100]){
        bar('#0a5155',x,58,1.1,5.6,119,5);
        bar(brass,x,58,3.75,1.15,119,.45);
        for(const y of [2,114]){
          disc('#924320',x,y,4,1.63,.46);
          disc('#ffe4a2',x,y,4.4,1.16,.54);
          bar('#a76a28',x,y,4.71,1.5,.25,.11,.68);
        }
      }
      for(const y of [.1,116.8]) bar(brass,50,y,1.1,103,2.8,3.5);
      // Curved return chute and arch lights.
      rail('#895435',46,PI,1.42,2.35,3.15);
      rail(brass,46,PI,3.08,1.7,.56);
      rail('#fdeab2',45.48,PI,3.44,.45,.23);
      for(let i=0;i<21;i++) {
        const a=PI*(i+.5)/21;
        const x=50+46*Math.cos(a),y=50-46*Math.sin(a);
        disc('#ac6228',x,y,3.5,1.36,.54);
        dome([red,'#ffed84','#40ede1'][i%3],x,y,3.88,1.06,.83);
      }
      for(const x of [3,87,97]){
        bar('#8e5223',x,79,1.45,2,59,3);
        bar(brass,x,79,3.2,1.84,59,.54);
        bar(cream,x-.54,79,3.56,.42,59,.23);
      }
      bar(brass,87,42,1.45,1.4,17,3);
      bar('#936848',91.55,81,.12,6.72,62,.2);
      for(let j=0;j<4;j++) for(const sign of [-1,1]){
        line('#ffe593',92,83-j*8,92+sign*1.95,85-j*8,.37,.74,.25);
      }
      // Enamel pegs have metal collars, soft contact shading and candy caps.
      const {ax,ay,bx,by,endR,barR}=PG.BONE;
      line(teal,ax,ay,bx,by,1.48,barR*2,2.8);
      line(cream,ax,ay,bx,by,3,barR*1.26,.4);
      [...pegs,{x:ax,y:ay,big:true,r:endR},{x:bx,y:by,big:true,r:endR}].forEach(({x,y,r,big},i)=>{
        const c=big?red:colors[i%colors.length];
        dome('#e3c087',x+.43,y+.69,.085,r*1.42,.055,.01);
        disc('#915433',x,y,.22,r*1.24,.3);
        disc(brass,x,y,.48,r*1.15,.33);
        disc(c,x,y,1.6,r,2.1);
        dome(big?'#ff6a34':c,x,y,2.58,r,r*.54);
        if(big) {
          disc('#ffdd6c',x,y,4.08,1.91,.44);
          dome(cream,x,y,4.36,1.16,.45);
        }
      });
      for(let i=0;i<=PG.SLOTS;i++){
        const x=PG.PLAY_LEFT+PG.SLOT_W*i;
        bar('#8d4c25',x,107,1,.83,15,2);
        bar('#ffc161',x,107,2.2,.85,15,.53);
        disc(cream,x,PG.SLOT_TOP_Y,2.21,.53,.61);
        if(i===PG.SLOTS)break;
        const sx=PG.slotCenterX(i),y=PG.SLOT_SETTLE_Y;
        disc('#c37524',sx,y,.22,3.73,.34);
        disc('#ffde8d',sx,y,.45,3.48,.23);
        disc('#241729',sx,y,.62,3,.14);
        bar('#143737',sx,114,.95,PG.SLOT_W-.58,5.42,1.68);
      }
    });
  }

  class PinballStage {
    constructor(canvas,labels,game) {
      this.canvas=canvas;
      this.gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,stencil:false,powerPreference:'high-performance'});
      this.resolution=new Toy.Resolution(this.gl);
      this.gl.setClearColor(0,0);
      this.scene=new T.Scene();
      const cam=this.camera=new T.OrthographicCamera(-60,60,60,-60,1,900);
      cam.isOrthographicCamera=false;cam.isPerspectiveCamera=true;
      const angle=.42,dist=382;
      cam.position.set(0,-Math.sin(angle)*dist,Math.cos(angle)*dist);
      cam.rotation.x=angle;
      cam.updateMatrixWorld();
      const plate=this.plate=new T.Group();
      this.scene.add(plate);
      plate.add(cabinet(game.pegs));
      this.ball=Toy.sculpt('marble',(o)=>{
        o('#006cbb',0,0,0,2.35,2.35,2.35,0,0,0,1.6);
        o('#81eeff',.53,-.58,1.65,.88,.52,.32,0,0,.45);
        o('#ffffff',-.76,.68,1.77,.52,.48,.35);
      });
      this.shadow=Toy.shadow();this.shadow.scale.set(3.4,3.4,1);
      this.spring=Toy.sculpt('marbleSpring',(o,p)=>{
        for(let i=0;i<9;i++){
          p(box(5.2,.84,.8),'#ced6da',0,i+.6,0,1,1,1,0,0,i%2?.24:-.24,.71);
        }
      });
      this.spring.position.set(X(92),Y(116),1.8);
      this.head=Toy.sculpt('marblePiston',(o,p)=>{
        p(box(6.88,2.33,3.55),red,0,0,0,1,1,1,0,0,0,.62);
        p(box(6.9,.46,3.56),cream,0,.77,0,1,1,1);
      });
      plate.add(this.ball,this.shadow,this.spring,this.head);
      this.labels=Array.from({length:PG.SLOTS},(_,i)=>{
        const el=document.createElement('div');
        el.textContent=String(i+1);
        labels.appendChild(el);return el;
      });
      this.point=new T.Vector3();
    }
    project(x,y){
      const p=this.point.set(X(x),Y(y),2.5).project(this.camera);
      return {x:(p.x+1)*50,y:(1-p.y)*59};
    }
    resize(){
      const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
      if(!w || !h) return;
      this.restY=null;
      this.resolution.resize(w,h);
      const half=61/382,hw=56/382;
      this.camera.projectionMatrix.makePerspective(-hw,hw,half-.004,-half-.004,1,900);
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      this.labels.forEach((el,i)=>{
        const pt=new T.Vector3(X(PG.slotCenterX(i)),Y(114),2.04).project(this.camera);
        el.style.left=(pt.x+1)*50+'%';
        el.style.top=(1-pt.y)*50+'%';
      });
    }
    draw(g){
      this.labels.forEach((el,i)=>{
        const lit=g.isSlotLit(i);
        if(lit!==el.classList.contains('lit')){
          el.classList.toggle('lit',lit);
          el.setAttribute('aria-label',(i+1)+'号'+(lit?'亮灯':'未亮灯'));
        }
      });
      const y=PG.CHUTE_REST_Y+6*g.pull;
      if(!g.ball && this.restY===y && this.stock===!!g.marbles)return;
      this.stock=!!g.marbles;this.restY=g.ball?null:y;
      this.head.position.set(X(PG.CHUTE_X),Y(y+3.4),1.94);
      this.spring.scale.y=(116-y-3.4)/9;
      const b=g.ball||(g.marbles?{x:PG.CHUTE_X,y}:null);
      this.ball.visible=!!b;
      this.shadow.visible=!!b && b.y<104;
      if(b){
        this.ball.position.set(X(b.x),Y(b.y),PG.BALL_R);
        this.shadow.position.set(X(b.x+.44),Y(b.y+.65),.49);
      }
      this.resolution.sample();
      this.gl.render(this.scene,this.camera);
    }
  }
  window.PinballStage=PinballStage;
})(THREE,PinballGame);
