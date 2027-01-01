(function (T, Toy, Toss) {
  'use strict';
  const {paints, RINGS, mix, clamp, COOLDOWN} = Toss;
  const PI = Math.PI, tilt = .365, sin = Math.sin(tilt), cos = Math.cos(tilt);
  const sat = x => clamp(x,0,1);

  class Stage {
    constructor(canvas, round) {
      this.canvas = canvas;
      this.round = round;
      this.gl = new T.WebGLRenderer({canvas, alpha:true, antialias:true, stencil:false, powerPreference:'high-performance'});
      this.resolution = new Toy.Resolution(this.gl);
      const world = this.world = new T.Scene();
      this.camera = new T.OrthographicCamera(-1,1,1,-1,.1,40000);
      this.camera.position.set(0,10000 * sin,10000 * cos);
      this.camera.rotation.x = -tilt;
      this.actors = new Toy.Batches(world);
      this.rails = new Toy.Batches(world);
      this.flock = round.birds.map(b => {
        const rig = Toy.bird(b.gray);
        rig.ground = Toy.shadow(); rig.contact = Toy.shadow();
        this.actors.rigs.add(rig.root,rig.ground,rig.contact);
        return rig;
      });
      this.rings=[];
      this.ringBase=0;
      this.stackShade = Toy.shadow();
      this.hand = Toy.hand();
      this.actors.rigs.add(this.stackShade);
      world.add(this.hand.root);
      this.offset=new T.Vector3();
      this.resize();
    }
    resize() {
      const {w,h} = this.round;
      if (!this.resolution.resize(w,h)) return;
      Object.assign(this.camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
      this.camera.updateProjectionMatrix();
      this.buildFence();
    }
    buildFence() {
      const fence=this.rails.rigs;
      fence.clear();
      const g=this.round,{w,h,grassTop,portrait}=g;
      const u=Math.min(h,w*1.48), front=portrait?.79:.80;
      const spans=clamp(Math.round(w/(u*.215)),4,12);
      const sides=portrait?6:4, up=new T.Vector3(0,1,0);
      const point=(x,z)=>{
        const inset=g.penInset(z);
        const px=w*mix(inset,1-inset,x), ground=h*mix(grassTop,front,z);
        const height=u*mix(.045,.032,z);
        const post=Toy.fencePost(),shade=Toy.shadow();
        this.place(post,px,ground,ground);
        post.scale.set(u*.047,height,u*.047);
        this.shade(shade,px+.006*u,ground,.028*u,.006*u,.62);
        fence.add(post,shade);
        return {base:post.position,height};
      };
      const edge=(from,to)=>{
        for(const fraction of [.31,.7]) {
          const a=from.base.clone(),b=to.base.clone();
          a.y+=fraction*from.height; b.y+=fraction*to.height;
          const delta=b.clone().sub(a);
          const rail=Toy.fenceRail(),r=u*(fraction>.5?.005:.004);
          rail.position.lerpVectors(a,b,.5);
          rail.scale.set(r,delta.length(),r);
          rail.quaternion.setFromUnitVectors(up,delta.normalize());
          fence.add(rail);
        }
      };
      const corners=[];
      for(const z of [0,1]){
        let last=point(0,z);
        corners.push(last);
        for(let j=1;j<=spans;j++){
          const post=point(j/spans,z);
          edge(last,post); last=post;
        }
        corners.push(last);
      }
      for(const side of [0,1]){
        let last=corners[side];
        for(let j=1;j<=sides;j++){
          const post=j===sides?corners[2+side]:point(side,j/sides);
          edge(last,post); last=post;
        }
      }
      this.rails.sync();
    }
    // Objects share a ground plane. Lift by the difference between the
    // projected ground point and screen point to preserve true depth testing.
    place(obj,x,y,floor) {
      obj.position.set(x - this.round.w/2,(floor-y)/cos,(floor-this.round.h/2)/sin);
    }
    shade(mesh,x,y,rx,ry,opacity,contact=0) {
      this.place(mesh,x,y-.3,y);
      mesh.rotation.x = -PI/2;
      mesh.scale.set(rx, ry/sin,1);
      mesh.material.uniforms.strength.value = opacity;
      mesh.material.uniforms.contact.value = contact;
    }
    bird(b) {
      const {w,h,time} = this.round;
      const {root,torsoRig,head,lids,limbs,ground,contact,tiara} = this.flock[b.id];
      root.visible = ground.visible = contact.visible = b.active && b.fade > .001;
      if (!root.visible) return;
      const wave = b.phase + time * 2.8, step = Math.sin(b.step);
      const caught = b.caught >= 0, hop = caught ? Math.sin(sat(b.caught/.55)*PI) : 0;
      tiara.visible=this.round.crownId===b.id;
      if (tiara.visible) {
        const k=sat((6.5-this.round.crownTime)*4.5);
        const size=1.14*k+.16*Math.sin(k*PI);
        tiara.scale.setScalar(size);
        tiara.position.y=.18*(1-size)+.027*(1-k);
      }
      const length = b.size * h * b.fade, x = b.x*w, y = b.y*h;
      this.place(root, x, y - hop*.18*length, y);
      root.rotation.y = b.yaw;
      root.scale.setScalar(length);
      torsoRig.position.y = .025 * Math.abs(step) * b.walk + Math.sin(wave)*.006;
      torsoRig.rotation.z = .062 * step * b.walk;
      torsoRig.rotation.x = Math.sin(b.step * 2) * .019 - hop * .18;
      head.rotation.y = Math.sin(wave*.7)*.17 - b.yaw*.22;
      head.rotation.x = -.085 + Math.sin(wave)*.05 + Math.cos(b.step)*.041 - hop * .25;
      head.rotation.z = Math.cos(wave*.57)*.11;
      const blink = (time+b.phase*2.1) % (3.54 + b.id % 3);
      lids.scale.y = blink < .14 ? Math.max(.06, Math.abs(1 - blink/.07)) : 1;
      lids.position.y = .043 * (1-lids.scale.y);
      for (const {side,paddle,arm} of limbs) {
        const stride = side*Math.cos(b.step) * b.walk;
        const raise = Math.max(0,side*step)*b.walk;
        paddle.position.set(side*.088,raise*.068, .013 + .095*stride);
        paddle.rotation.y = side * .17;
        paddle.rotation.x = raise*.34 - .4*hop;
        arm.rotation.z = side * (.05 + .045*Math.sin(wave) + hop*(1.4+.5*Math.sin(time*28)));
        arm.rotation.y = -side * (.055 + .06*Math.sin(wave) + hop*.58);
        arm.rotation.x = .04 * stride + hop*1.2;
      }
      const spread = Math.abs(Math.sin(b.yaw));
      this.shade(ground,x+length*.195,y-length*.044,length*(.57+spread*.11),length*.155,.355-.09*hop);
      this.shade(contact,x,y,length*(.34+.08*spread),length*.081,.58-hop*.4);
    }
    ringPose(r, x, y, floor, radius, angle, roll, spin) {
      r.visible = true;
      this.place(r,x,y,floor);
      r.scale.setScalar(radius);
      r.rotation.set(angle,roll,spin,'YXZ');
    }
    ringFor(id) {
      const index=id-this.ringBase;
      if (!this.rings[index]) {
        const ring=Toy.hoop(paints[id%paints.length],index>=RINGS,true);
        ring.ground=Toy.shadow();
        ring.ground.visible=false;
        this.actors.rigs.add(ring,ring.ground);
        this.rings[index]=ring;
      }
      return this.rings[index];
    }
    shot(shot) {
      const g = this.round, {w,h} = g, r = this.ringFor(shot.id), a = shot.age-shot.duration;
      const {target,spin,side} = shot;
      const density=sat((g.shots.length-12)/88);
      if (a < 0 || (!shot.hit && shot.age < shot.groundTime)) {
        const t=sat(shot.age/shot.duration);
        const {x,y,floor,radius}=g.path(shot,shot.age);
        const fan=shot.origin.fan;
        const tiltRing=mix(-1.33+.22*fan,-1.57,t)+.17*Math.sin(t*PI*3)*Math.sin(t*PI);
        const bank=(.13*side+shot.lateral*.38)*Math.sin(t*PI)+.12*fan*(1-t);
        this.ringPose(r,x,y,floor,radius,tiltRing,bank,mix(.4+.64*fan,spin,t)+Math.max(0,a)*5);
        r.ground.visible=true;
        // Hoops overlap heavily just after a bulk release. Limit the combined shade.
        const alpha=.151/(1+density*14*(1-t)**2+density*1.6);
        this.shade(r.ground,x,floor,radius*1.32,radius*.43,alpha);
      } else if (shot.hit) {
        const b = shot.hit, n = g.neck(b), drop = sat(a/.185);
        const s = h * b.size * b.fade;
        const x = mix(target.x,n.x,drop) * w, floor = h*b.y + s*.068*Math.cos(b.yaw);
        const y = mix(target.y,n.y,drop) * h + s * (.026 * drop - .03*Math.sin(PI*drop));
        this.ringPose(r,x,y,floor,s*mix(.435,.31,drop),-1.57+.092*Math.sin(14*a),0,spin+a*3);
      } else {
        const {x,y,floor,radius,elapsed,drift,bounce}=g.landed(shot);
        const angle=-1.57+Math.sin(elapsed*16)*.8*Math.exp(-elapsed*3);
        this.ringPose(r,x,y,floor,radius,angle,.45*side*Math.sin(elapsed*14)*Math.exp(-elapsed*3.2),
          spin+5*(shot.groundTime-shot.duration)+drift*5);
        r.ground.visible=true;
        this.shade(r.ground,x+.045*radius,floor,radius*1.35,radius*1.35*sin,
          .155/(1+density*2),.47*(1-sat(bounce*3))/(1+density*.8));
      }
    }
    poseHand(x,y,radius,open,angle) {
      const {root}=this.hand;
      root.visible=true;
      this.place(root,x,y,this.round.h*.966);
      // Anchor the grasp to a point 0.45 radii right of the hoop's center.
      this.offset.set(.45*radius,-.893*radius,0).applyAxisAngle(Stage.axis,-1.33);
      root.position.add(this.offset);
      root.rotation.set(-tilt,0,angle);
      root.scale.setScalar(radius);
      this.hand.open(open);
    }
    held(pose) {
      const g = this.round, {w,h,handRadius,portrait} = g;
      const remaining=g.purchased?g.remaining:RINGS;
      // Recycle meshes behind the oldest visible shot in whole colour cycles.
      // A refill can extend a round beyond 100 without reusing a live hoop.
      const oldest=g.shots[0]?.id ?? g.used;
      this.ringBase=oldest-oldest%paints.length;
      for (const ring of this.rings) if (ring) ring.visible = ring.ground.visible = false;
      const inHand=Math.min(g.perThrow,remaining);
      const reserve=remaining-inHand;
      this.stackShade.visible = reserve>0;
      const id = g.used;
      const shot=g.shots.find(s=>s.age<.237);
      const a=shot?shot.age:COOLDOWN;
      this.hand.root.visible=false;
      if (a<.237) {
        const k=sat(a/.237), lift=Math.sin(k*PI);
        const origin=shot.origin;
        const x=origin.x*w+handRadius*shot.lateral*.93*lift;
        const y=origin.y*h+handRadius*(3.6*k**3-(.56+.42*shot.power)*lift);
        this.poseHand(x,y,handRadius,sat(a/.083),.305+(.2-shot.lateral*.13)*lift);
      } else if (remaining > 0) {
        const recover=(1-sat((a-.237)/(COOLDOWN-.237)))**2;
        const grip=g.grip(pose);
        const x=w*grip.x+handRadius*.4*recover;
        const y=h*grip.y+handRadius*3.9*recover;
        // A compressed bundle in the palm keeps the individual bands legible.
        const visible=Math.min(inHand,RINGS);
        for(let j=0;j<visible;j++){
          const i=Math.round(j*(inHand-1)/Math.max(1,visible-1));
          const p=g.heldRing(grip,i,inHand);
          this.ringPose(this.ringFor(id+i),x+(p.x-grip.x)*w,y+(p.y-grip.y)*h,
            h*.966-handRadius*.1*p.fan,handRadius,-1.33+.22*p.fan,.12*p.fan,.4+.64*p.fan);
        }
        this.poseHand(x,y,handRadius,0,.305-(grip.x-.5)*1.4);
        const r=this.ringFor(id);
        r.ground.visible = true;
        this.shade(r.ground,x,h*.926,handRadius*1.27,handRadius*.34,.516);
      }
      if (reserve > 0) {
        const count = Math.min(11,reserve,Math.round(2+reserve*.38));
        const rad = handRadius * (portrait ? .67 : .63);
        const x = w*.5 + Math.min(w*.315,Math.max(w*.24,handRadius*2.83));
        const y = (portrait ? .89 : .915)*h;
        this.shade(this.stackShade,x+rad*.07,y,rad*1.32,rad*.5,.604);
        for (let i=0;i<count;i++) {
          const r = this.ringFor(id+inHand+count-1-i);
          this.ringPose(r,x+rad*.045*Math.sin(i*2.2),y-rad*(.08+i*.138), y,rad,
            -1.57+.013*Math.sin(i),0,.137+i*.48);
        }
      }
    }
    draw(pose) {
      this.held(pose);
      this.round.birds.forEach(b => this.bird(b));
      this.round.shots.forEach(shot => this.shot(shot));
      this.resolution.sample();
      this.actors.sync();
      this.gl.render(this.world,this.camera);
    }
  }
  Stage.axis=new T.Vector3(1,0,0);
  window.Stage = Stage;
})(THREE,Toy,Toss);
