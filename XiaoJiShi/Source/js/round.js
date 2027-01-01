// Simulation coordinates are fractions of the screen, measured down from the top.
// Rendering and collision use the same projected neck position, including turns.
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;
  const RINGS = 20, PRICE = 10, NORMAL = 1, GRAY = 3, ROYAL = 10, COOLDOWN = .39;
  const streakBonus = streak => streak >= 2 ? Math.min(3, streak - 1) : 0;
  const PACKS=Object.freeze([RINGS,50,100]), MAX_RINGS=PACKS.at(-1);
  const cost=count=>PACKS.includes(count) ? count*PRICE/RINGS : null;
  // Two 50 packs (or one 100) can be counted as five 20 packs.
  const validTotal=n=>Number.isSafeInteger(n) && PACKS.some(size=>n>=size && (n-size)%RINGS===0);
  const validCount=(count,left)=>Number.isInteger(count) && count>=1 && count<=left && count<=MAX_RINGS;
  const THROW_COUNTS=Object.freeze([1,5,10,20,50,100]);
  const GRAVITY=2.6, RELEASE_FLOOR=.918, HOOP_RADIUS=.435;
  const paints = ['#ffb00a', '#1fd8d3', '#ff4935', '#6987ff', '#ff68a4', '#87d745'];

  class Round {
    constructor(w, h, random = Math.random) {
      this.random = random;
      this.resize(w, h);
      this.reset();
    }
    resize(w, h) {
      this.w = w; this.h = h;
      this.aspect = w / h;
      this.portrait = this.aspect <= .92;
      this.handY = this.portrait ? .855 : .85;
      this.handRadius = Math.min(.115 * w, .115 * h);
      // Back seam of the grass in streetPhone.png / street.png, after CSS scaling.
      this.grassTop = this.portrait ? .308 : .364;
      this.top = this.portrait ? .383 : .432;
      this.bottom = this.portrait ? .737 : .735;
      this.body = Math.min(this.portrait ? .112 : .151, .208 * this.aspect);
      if (this.birds) this.layout();
    }
    newPack(total=RINGS) {
      if (!PACKS.includes(total)) throw new RangeError('Invalid pack size');
      return {total,lastPack:total,remaining:total,perThrow:1,caught:0,royal:0,score:0,streak:0,
        crownAfter:4+Math.floor(this.random()*10),crownId:-1,crownTime:0};
    }
    snapshot() {
      const {total,lastPack,remaining,perThrow,caught,royal,score,streak,crownAfter,crownId,crownTime}=this;
      return {total,lastPack,remaining,perThrow,caught,royal,score,streak,crownAfter,crownId,crownTime};
    }
    reset(pack=null) {
      this.time = 0;
      this.purchased = Boolean(pack);
      Object.assign(this,pack || {remaining:0,caught:0,royal:0,streak:0,
        crownAfter:-1,crownId:-1,crownTime:0});
      this.total=pack?.total ?? RINGS;
      this.lastPack=PACKS.includes(pack?.lastPack) ? pack.lastPack : PACKS.includes(this.total) ? this.total : RINGS;
      // Legacy balances already include the former 5 / 20 payouts.
      this.score=pack?.score ?? (this.caught-this.royal)*5+this.royal*20;
      this.perThrow=validCount(pack?.perThrow,this.remaining) ? pack.perThrow : 1;
      this.shots = [];
      this.cooldown = 0;
      this.finishAt = Infinity;
      this.done = false;
      this.birds = Array.from({length: 14}, (_, id) => ({
        id, gray: [1,4,6,9,11].includes(id), cycle: id * 2.17, phase: id * 1.378, yaw: 0,
        step: id * 7.3, caught: -1, fade: 1
      }));
      this.layout();
    }
    layout() {
      const rows = this.portrait ? [4, 3, 4, 3] :
        this.aspect > 1.55 ? [5, 5, 4] : [4, 4, 3];
      let id = 0;
      this.birds.forEach(b => { b.active = false; });
      rows.forEach((count, row) => {
        const depth = row / (rows.length - 1);
        const margin = this.portrait ? .050 : .079 - depth * .026;
        const pitch = (1 - margin * 2) / count;
        for (let col = 0; col < count; col++, id++) {
          const b = this.birds[id];
          b.active = true; b.depth = depth;
          b.size = this.body * mix(.80, 1.14, depth) * (1 + Math.sin(b.phase) * .034);
          b.homeX = margin + (col + .5) * pitch;
          b.homeY = mix(this.top, this.bottom, depth);
          b.radius = Math.min(pitch * .80, Math.max(.064, (pitch - .75 * b.size / this.aspect) * 1.26));
          b.x = b.homeX + b.radius * Math.sin(b.cycle)*.37;
          b.y = b.homeY + .013 * Math.cos(b.phase);
          b.dir = (Math.cos(b.cycle) > 0 ? 1 : -1);
          b.yaw = b.dir * (.48 + .94 * Math.abs(Math.cos(b.phase)));
          b.speed = (.46 + .37 * (Math.sin(b.phase * 4) + 1) / 2) * (this.portrait ? .84 : 1);
          b.pause = 0;
          b.walk = 1;
          b.wait = .6 + this.random() * 3.8;
          b.tilt = .72 + this.random() * .69;
        }
      });
    }
    get used() { return this.purchased ? this.total-this.remaining : 0; }
    get spent() { return this.purchased ? this.total*(PRICE/RINGS) : 0; }
    get maxThrow() { return Math.min(MAX_RINGS,this.remaining); }
    refill(count,pay) {
      if (!this.purchased || this.done || !PACKS.includes(count) || !validTotal(this.total+count)) return false;
      const extra={total:this.total+count,remaining:this.remaining+count,lastPack:count};
      if (this.crownAfter<0) extra.crownAfter=this.used+4+Math.floor(this.random()*10);
      // Debit and persist together before altering the live round. Keep the flock,
      // any throws already in flight, and the selected throw size intact.
      if (!pay(cost(count),{...this.snapshot(),...extra})) return false;
      Object.assign(this,extra);
      this.finishAt=Infinity;
      return true;
    }
    selectCount(count) {
      if (!this.purchased || this.done || !validCount(count,this.remaining)) return false;
      this.perThrow=count;
      return true;
    }
    updateCrown(dt) {
      if (this.crownId>=0) {
        const owner=this.birds[this.crownId];
        if (owner.caught>=0) {
          if (owner.fade===0) { this.crownId=-1; this.crownTime=0; }
          return;
        }
        this.crownTime=Math.max(0,this.crownTime-dt);
        if (!owner.active || this.crownTime===0) this.crownId=-1;
      }
      if (this.crownAfter<0 || this.used<this.crownAfter || this.crownId>=0) return;
      const candidates=this.birds.filter(b=>b.active && b.fade===1 && b.caught<0 && b.id<11 && b.depth>.2);
      if (!candidates.length) return;
      this.crownId=candidates[Math.floor(this.random()*candidates.length)].id;
      // At most one king on the field. Skip intervals crossed by a big throw.
      const next=Math.ceil(this.used/RINGS)*RINGS;
      this.crownAfter=next<this.total ? Math.min(this.total,next+4+Math.floor(this.random()*10)) : -1;
      this.crownTime=6.5;
    }
    neck(b) {
      const lift = b.caught < 0 ? 0 : Math.sin(clamp(b.caught / .55, 0, 1) * Math.PI) * .18;
      const size = b.size * b.fade;
      return {
        x: b.x + (.18 * Math.sin(b.yaw) - .019 * Math.sin(b.step)) * size / this.aspect,
        y: b.y - (.615 - .065 * Math.cos(b.yaw) + lift) * size
      };
    }
    grip(pose) {
      return {x:.5+(pose?.side||0), y:this.handY-(pose?.lift||0)-.003*Math.sin(this.time*3.2)};
    }
    sizeAt(floor) {
      return this.body*mix(.8,1.14,clamp((floor-this.top)/(this.bottom-this.top),0,1));
    }
    backLimit(size) {
      // Leave room for the projected far rim, tube and contact shadow.
      return this.grassTop+.59*HOOP_RADIUS*size;
    }
    flight({speed,slope},origin,spreadX=0,spreadZ=0,fan=0) {
      // A compressed response keeps the back row controllable even on fast flicks.
      const strength=clamp((this.portrait?1.29:1.22)*(speed-.3)/(speed+1.75),0,.83);
      // At full strength spread the bundle toward the player instead of
      // pinning all the farther hoops against the same line at the rail.
      const wide=clamp((strength-.48)/.35,0,1);
      const power=clamp(strength+spreadZ*(1-.2*wide)-.26*fan*wide,0,.87);
      const intended=.32+.44*power, up=.54+.50*power;
      const height=RELEASE_FLOOR-origin.y;
      const descendingAt=z=>(up+Math.sqrt(Math.max(0,up*up+2*GRAVITY*(height-z))))/GRAVITY;
      // Limit range at release, so even a hard flick descends all the way
      // to the grass with continuous velocity. Ease into the range limit.
      const farSize=this.sizeAt(this.top), farTime=descendingAt(.034*farSize);
      const range=RELEASE_FLOOR-this.backLimit(farSize);
      const spare=range-intended*farTime, knee=.032;
      const forward=spare>=knee ? intended : (range-knee*Math.exp(spare/knee-1))/farTime;
      const lateral=clamp(slope*(forward+.085)+spreadX,-1.13,1.13);
      // Solve for the descending pass through neck height. Perspective changes
      // the height with distance. No bird positions enter this calculation.
      let duration=descendingAt(.58*this.body);
      for(let i=0;i<4;i++) {
        duration=descendingAt(.58*this.sizeAt(RELEASE_FLOOR-forward*duration));
      }
      const size=this.sizeAt(RELEASE_FLOOR-forward*duration);
      const groundTime=descendingAt(.034*size);
      const flight={origin,forward,lateral,up,duration,size,groundTime,power};
      const p=this.path(flight,duration);
      flight.target={x:p.x/this.w,y:p.y/this.h};
      return flight;
    }
    lateralAt(shot,seconds) {
      const edge=(this.portrait?.042:.051)+1.09*HOOP_RADIUS*shot.size/this.aspect;
      const offset=shot.origin.x-.5+shot.lateral*seconds;
      const over=Math.abs(offset)-(.5-edge);
      // A wide throw clears the side and leaves the screen. Grazing the
      // trim near touchdown instead gives a small rebound onto the turf.
      const end=shot.origin.x-.5+shot.lateral*shot.groundTime;
      if (over<=0 || Math.abs(end)>.5+edge) return .5+offset;
      return .5+Math.sign(offset)*(.5-edge-.28*over);
    }
    path(shot,seconds) {
      const {origin,forward,up,duration,size}=shot;
      const floor=RELEASE_FLOOR-forward*seconds;
      const height=RELEASE_FLOOR-origin.y+up*seconds-.5*GRAVITY*seconds*seconds;
      const shrink=1-(1-clamp(seconds/duration,0,1))**1.6;
      return {x:this.lateralAt(shot,seconds)*this.w,y:(floor-height)*this.h,
        floor:floor*this.h, radius:mix(this.handRadius,HOOP_RADIUS*size*this.h,shrink)};
    }
    landed(shot) {
      const land=this.path(shot,shot.groundTime);
      const elapsed=Math.max(0,shot.age-shot.groundTime);
      const drift=.088*(1-Math.exp(-elapsed*6));
      const bounce=Math.abs(Math.sin(elapsed*16))*Math.exp(-elapsed*4.65);
      const radius=land.radius*(1-clamp((shot.age-shot.duration-3.72)/.38,0,1)**2);
      const x=this.lateralAt(shot,shot.groundTime+drift*.56)*this.w;
      // The back rail absorbs the slide and returns a little of its momentum.
      // Recheck the current artwork edge after a phone orientation change.
      const back=this.backLimit(shot.size)*this.h;
      const gap=Math.max(0,land.floor-back)-shot.forward*this.h*drift*.45;
      const floor=back+Math.max(gap,-.28*gap);
      const y=floor-radius*(.034+.32*bounce)/HOOP_RADIUS;
      return {x,y,floor,radius,elapsed,drift,bounce};
    }
    closest(target) {
      let result = null, best = 1;
      for (const b of this.birds) {
        if (!b.active || b.caught >= 0 || b.fade < .75) continue;
        const n = this.neck(b);
        const dx = (n.x - target.x) * this.aspect / (.354 * b.size);
        const dy = (n.y - target.y) / (.277 * b.size);
        const d = dx * dx + dy * dy;
        if (d < best) { best = d; result = b; }
      }
      return result;
    }
    // The hand and the first flight frame use the same fanned-out grip.
    heldRing(origin,i,count) {
      const fan=i/Math.max(1,count-1)*Math.sqrt(Math.min(1,(count-1)/(RINGS-1)));
      const x=origin.x-.23*fan*this.handRadius/this.w;
      const y=origin.y-.225*fan*this.handRadius/this.h;
      return {x,y,fan};
    }
    launch(impulse,origin=this.grip(null)) {
      if (!this.purchased || this.remaining === 0 || this.cooldown > 0 || this.done) return false;
      if (!impulse || !Number.isFinite(impulse.speed) || impulse.speed<=0 || !Number.isFinite(impulse.slope)) return false;
      const count=this.perThrow;
      if (!validCount(count,this.remaining)) return false;
      // All hoops leave on this frame. Keep the lead hoop on the player's
      // stroke, then spread the others in velocity space without looking at birds.
      const phase=count===1 ? 0 : this.random()*Math.PI*2;
      for(let i=0;i<count;i++){
        const angle=phase+i*2.39996323;
        const radius=Math.sqrt(i/(Math.max(RINGS,count)-1));
        const start=this.heldRing(origin,i,count);
        const flight=this.flight(impulse,start,.52*radius*Math.cos(angle),.32*radius*Math.sin(angle),radius);
        this.shots.push({
          ...flight, id:this.used+i, age:0, resolved:false, hit:null,
          spin:.4+flight.duration*(7+flight.power*6+radius*4*Math.cos(angle)),
          side:Math.sign(flight.lateral)||1
        });
      }
      this.cooldown = COOLDOWN;
      this.remaining-=count;
      if(this.remaining<count) this.perThrow=1;
      return true;
    }
    updateBird(b, dt) {
      if (b.caught >= 0) {
        b.caught += dt;
        if (b.caught > .58) b.fade = Math.max(0, 1 - (b.caught - .58) * 4.2);
        if (b.caught > 1.75) {
          b.caught = -1;
          b.dir *= -1;
          b.x = b.homeX - b.dir * b.radius * .65;
          b.yaw = b.dir * 1.3;
        }
        return;
      }
      b.fade = Math.min(1, b.fade + dt * 3.8);
      b.wait -= dt;
      if (b.wait <= 0) {
        b.pause = .34 + this.random() * 1.12;
        b.wait = 2.1 + this.random() * 3.8;
        b.tilt = .62 + this.random() * .81;
      }
      b.pause -= dt;
      b.walk = mix(b.walk, b.pause > 0 ? 0 : 1, Math.min(1, 10 * dt));
      const yaw = b.dir * (b.pause > .15 ? .14 : b.tilt) + .13 * Math.cos(this.time * 1.6 + b.phase);
      b.yaw = mix(b.yaw, yaw, Math.min(1, 5.8 * dt));
      const move = b.walk * b.speed * dt;
      b.x += Math.sin(b.yaw) * move * b.size / this.aspect;
      const limit = this.penInset(b.depth)+.52*b.size/this.aspect;
      if ((b.x - b.homeX) * b.dir > b.radius || b.dir*(b.x-.5) > .495-limit) {
        b.dir *= -1;
        b.tilt = .83 + this.random() * .65;
      }
      b.x = clamp(b.x, limit, 1 - limit);
      b.step += 12.5 * move + .38 * dt;
      b.cycle += dt * (.72 + b.speed * .7);
      b.y = b.homeY + (this.portrait ? .013 : .017) * Math.cos(b.cycle + b.phase);
    }
    penInset(depth) {
      return mix(this.portrait?.039:.046,.012,clamp(depth,0,1));
    }
    step(dt, onEvent) {
      if (this.done) return;
      this.time += dt;
      this.cooldown = Math.max(0, this.cooldown - dt);
      for (const b of this.birds) if (b.active) this.updateBird(b, dt);
      if (this.purchased) this.updateCrown(dt);
      // Let neighbouring birds yield to each other without piling up at a turn.
      let prev;
      for (const b of this.birds) {
        if (!b.active || b.caught >= 0) continue;
        if (prev && prev.depth === b.depth) {
          const gap = (.469 * (prev.size + b.size)) / this.aspect;
          const overlap = gap - (b.x - prev.x);
          if (overlap > 0) {
            prev.x -= overlap * .5; b.x += overlap * .5;
            prev.dir = -1; b.dir = 1;
          }
        }
        prev = b;
      }
      for (const b of this.birds) if (b.active && b.caught<0) {
        const edge=this.penInset(b.depth)+.52*b.size/this.aspect;
        b.x=clamp(b.x,edge,1-edge);
      }
      for (const shot of this.shots) {
        shot.age += dt;
        if (shot.resolved || shot.age < shot.duration) continue;
        shot.resolved = true;
        const hit = this.closest(shot.target);
        if (hit) {
          shot.hit = hit;
          const royal = hit.id===this.crownId;
          const base = royal ? ROYAL : hit.gray ? GRAY : NORMAL;
          this.streak++;
          const bonus = streakBonus(this.streak);
          shot.baseReward = base;
          shot.streakBonus = bonus;
          shot.reward = base + bonus;
          this.score += shot.reward;
          if (royal) { this.royal++; this.crownTime=0; }
          hit.caught = 0;
          this.caught++;
        } else this.streak = 0;
        onEvent?.(hit ? 'hit' : 'miss', shot);
      }
      let kept=0;
      for (const shot of this.shots) {
        if (shot.age - shot.duration < (shot.hit ? .82 : 4.1)) this.shots[kept++]=shot;
      }
      this.shots.length=kept;
      if (this.purchased && !this.remaining && this.shots.every(s => s.resolved)) {
        this.finishAt = Math.min(this.finishAt, this.time + 1.14);
        if (this.time >= this.finishAt) { this.done = true; onEvent?.('done'); }
      }
    }
  }
  const api = {Round, paints, clamp, mix, RINGS, PRICE, NORMAL, GRAY, ROYAL, streakBonus, COOLDOWN, THROW_COUNTS, PACKS, MAX_RINGS, cost,validTotal};
  if (typeof module !== 'undefined') module.exports = api;
  else root.Toss = api;
})(globalThis);
