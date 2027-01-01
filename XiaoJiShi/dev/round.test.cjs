const test = require('node:test');
const assert = require('node:assert/strict');
const { Round, RINGS, PRICE, NORMAL, GRAY, ROYAL, streakBonus, PACKS, THROW_COUNTS, cost, validTotal } = require('../Source/js/round.js');
const { Wallet, START } = require('../Source/js/wallet.js');
const { Flick,canGrab } = require('../Source/js/flick.js');
function paid(...args) {
  const g=new Round(...args);
  g.reset(g.newPack());
  return g;
}
function seeded() {
  let seed=12345678;
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}
function advance(g,seconds,events=[]) {
  for (let i=0;i<Math.round(seconds*100);i++) g.step(.01, e=>events.push(e));
  return events;
}
function aimed(g,id) {
  // Test fixture only. Estimate the launch speed for a hit in an independent copy.
  const b=g.birds[id];
  let target=g.neck(b);
  const origin=g.grip({lift:.056});
  let flight,speed;
  for (let i=0;i<5;i++) {
    let lo=.35, hi=5;
    for(let j=0;j<14;j++) {
      speed=(lo+hi)/2;
      flight=g.flight({speed,slope:0},origin);
      if (flight.target.y>target.y) lo=speed;
      else hi=speed;
    }
    const copy=Object.assign(Object.create(Round.prototype),structuredClone({...g,random:undefined}));
    copy.random=()=>.5;
    advance(copy,Math.ceil(flight.duration*100)/100);
    target=copy.neck(copy.birds[id]);
  }
  return g.launch({speed,slope:(target.x-origin.x)/flight.duration/(flight.forward+.085)},origin);
}
const miss={speed:3.5,slope:-1.8};
function stroke(g,events,x=.5,y=.85) {
  const sample=(t,dx,dy)=>({clientX:(x+dx)*g.w,clientY:(y-dy)*g.h,timeStamp:t});
  const f=new Flick(g,sample(0,0,0));
  for (const [t,dx,dy] of events) f.push(sample(t,dx,dy));
  return f;
}
test('the ring and gripping hand are interactive, the geese and desk corners are not',()=>{
  for (const [w,h] of [[1440,900],[390,844]]) {
    const g=paid(w,h);
    assert(canGrab(g,.5*w,.85*h));
    assert(canGrab(g,.5*w+.61*g.handRadius,g.handY*h+.82*g.handRadius));
    assert(!canGrab(g,.5*w,.53*h));
    assert(!canGrab(g,.8*w,.85*h));
  }
});
test('taps, slow drags, reversals, and holding still never spend a ring',()=>{
  const g=paid(1440,900);
  for(const seq of [
    [[41,0,0]], [[20,.004,.012]], [[100,.3,.01]], [[88,0,-.13]],
    [[400,0,.1],[800,0,.2]], [[106,0,.2],[300,0,.2]],
    [[60,0,.24],[87,0,.17]], [[130,.1,.2],[200,.05,.006]]
  ]) {
    assert(!g.launch(stroke(g,seq).velocity()));
    assert.equal(g.remaining,20);
  }
});
test('same release point, three different speeds reach different rows on desktop and phone',()=>{
  for (const [w,h] of [[1440,900],[390,844]]) {
    const g=paid(w,h);
    const out=[.49,1.65,3.6].map(speed=>{
      const f=stroke(g,Array.from({length:10},(_,i)=>[20*(i+1)/speed,0,.02*(i+1)]));
      return g.flight(f.velocity(),g.grip(f.pose()));
    });
    assert(out[0].target.y>.61);
    assert(out[1].target.y>.46 && out[1].target.y<.54);
    assert(out[2].target.y<.38);
    assert(out[0].duration<out[1].duration && out[1].duration<out[2].duration);
    assert(out.every(p=>p.target.x===.5));
  }
});
test('direction follows the last swing, not absolute screen position',()=>{
  const g=paid(1440,900);
  const left=stroke(g,[[200,.16,.03],[305,0,.2]]);
  const right=stroke(g,[[200,-.16,.03],[305,0,.2]]);
  const regrab=stroke(g,[[200,-.16,.03],[305,0,.2]],.54,.84);
  assert(g.flight(left.velocity(),g.grip(left.pose())).target.x<.2);
  assert(g.flight(right.velocity(),g.grip(right.pose())).target.x>.8);
  assert(Math.abs(regrab.velocity().slope-right.velocity().slope)<.00001);
  assert(Math.abs(regrab.velocity().speed-right.velocity().speed)<.00001);
});
test('pausing before a flick is fine, pausing after it cancels',()=>{
  const g=paid(390,844);
  assert(stroke(g,[[1500,0,0],[1550,0,.08],[1600,0,.15],[1612,0,.15]]).velocity());
  assert(!stroke(g,[[50,0,.08],[100,0,.15],[300,0,.15]]).velocity());
});
test('no free throws before purchase and no automatic charge or game over',()=>{
  const g=new Round(1440,900,seeded());
  assert.deepEqual(advance(g,45),[]);
  assert.equal(g.remaining,0);
  assert.equal(g.crownId,-1);
  assert.equal(g.done,false);
  assert(!g.launch(miss));
});
test('buying a pack debits ten coins once, payments and remaining rings survive reload',()=>{
  const storage={getItem(){return this.data;},setItem(key,value){this.data=value;}};
  const w=new Wallet(storage),g=new Round(1440,900,()=>.5);
  assert.equal(w.balance,START);
  assert(w.buy('goose',PRICE,g.newPack()));
  assert(!w.buy('goose',PRICE,g.newPack()));
  assert.equal(w.balance,START-PRICE);
  g.reset(w.stalls.goose);
  assert.equal(g.remaining,20);
  assert(aimed(g,1));
  for(let i=0;i<110;i++) g.step(.01,(e,s)=>{
    if(e==='hit') w.award('goose',s.reward,g.snapshot());
  });
  const restored=new Wallet(storage);
  assert.equal(restored.balance,START-PRICE+GRAY); // bird[1] is a gray goose -> 3元!
  g.reset(restored.stalls.goose);
  assert.equal(g.remaining,19);
  assert.equal(g.score,GRAY);
  assert(!restored.buy('goose',10,g.newPack()));
});
test('balance never goes negative, even for empty wallets and repeat visits',()=>{
  const store={getItem(){return this.data;},setItem(k,v){this.data=v;}};
  const w=new Wallet(store);
  for(let i=0;i<START/PRICE;i++) {
    assert(w.buy('goose',PRICE,{}));
    w.save('goose',null);
  }
  assert(!w.buy('goose',10,{}));
  assert.equal(new Wallet(store).balance,0);
});
test('one crown per pack, crown pays 10, gray goose pays 3, white pays 1, and streak adds bonus',()=>{
  const g=paid(1440,900,()=>.5);
  assert.equal(g.crownId,-1);
  const count=g.crownAfter;
  for(let i=0;i<count;i++){ assert(g.launch(miss));advance(g,1); }
  assert(g.crownId>=0);
  const id=g.crownId;
  const before=g.score;
  assert(aimed(g,id)); advance(g,1);
  assert.equal(ROYAL,10); assert.equal(GRAY,3); assert.equal(NORMAL,1);
  assert.equal(g.royal,1);
  assert.equal(g.score,before+ROYAL);
  advance(g,3); assert.equal(g.crownId,-1);
  assert(aimed(g,id)); advance(g,1);
  const baseId = g.birds[id].gray ? GRAY : NORMAL;
  assert.equal(g.score,before+ROYAL+baseId+streakBonus(2));
  assert.equal(g.crownId,-1);
});
test('a neglected crown expires and cannot respawn on reload',()=>{
  const g=paid(390,844,()=>.5);
  g.remaining=20-g.crownAfter;
  advance(g,.1); assert(g.crownId>=0);
  const saved=g.snapshot();
  g.reset(saved);
  assert.equal(g.crownId,saved.crownId);
  advance(g,6.6);
  assert.equal(g.crownId,-1);
  g.reset(g.snapshot()); advance(g,1);
  assert.equal(g.crownId,-1);
});
test('one throw consumes one ring and follows gravity through neck height to the ground',()=>{
  const g=paid(1440,900,seeded());
  assert.equal(g.remaining,20);
  assert(g.launch({speed:1.5,slope:-.6},g.grip({lift:.06})));
  assert(!g.launch(miss));
  assert.equal(g.remaining,19);
  const shot=g.shots[0];
  const p=g.path(shot,shot.duration);
  assert.equal(p.x/g.w,shot.target.x);
  assert.equal(p.y/g.h,shot.target.y);
  assert(g.path(shot,shot.duration-.04).y<p.y);
  assert(shot.groundTime>shot.duration);
  assert(g.path(shot,shot.groundTime).y>p.y);
  advance(g,.41);
  assert(g.launch(miss));
});
test('scoring occurs on the downward pass, each captured goose counts once',()=>{
  const g=paid(1440,900,()=>.5);
  assert(aimed(g,0));
  advance(g,.42);
  assert.equal(g.score,0);
  assert(aimed(g,0));
  assert.deepEqual(advance(g,1),['hit','miss']);
  assert.equal(g.score,1);
  assert.equal(g.caught,1);
  assert.equal(g.streak,0);
  assert(!('bestStreak' in g.snapshot()));
  advance(g,2);
  assert.equal(g.birds[0].caught,-1);
  assert.equal(g.birds[0].fade,1);
});
test('a miss is not converted to a hit by geese walking over a fallen ring',()=>{
  const g=paid(1440,900,seeded());
  g.launch(miss);
  assert.deepEqual(advance(g,5.1),['miss']);
  assert.equal(g.shots.length,0);
  assert.equal(g.score,0);
});
test('the hoop stays on the neck while a caught goose shrinks away',()=>{
  const g=paid(1440,900,()=>.5);
  assert(aimed(g,0));
  const shot=g.shots[0];
  advance(g,shot.duration+.7);
  const b=shot.hit;
  assert(b.fade>0 && b.fade<.65);
  const neck=g.neck(b);
  const ratio=(b.y-neck.y)/(b.size*b.fade);
  assert(ratio>.54 && ratio<.69);
  assert(Math.abs(neck.x-b.x)*g.aspect <= .2*b.size*b.fade);
});
test('misses touch down continuously and stay inside the grass after sliding',()=>{
  for (const [w,h] of [[1440,900],[2560,1080],[390,844],[768,1024],[320,568]]) {
    const g=paid(w,h,seeded());
    const back=g.portrait?.308:.364, front=g.portrait?.79:.80;
    for (const count of [1,5,10,20]) for (const speed of [.34,1.6,3.6,15]) {
      for (const slope of [-.69,0,.69]) for (const lift of [0,.075]) {
        g.reset(g.newPack());
        g.selectCount(count);
        g.launch({speed,slope},g.grip({lift}));
        for (const shot of g.shots) {
          const contact=g.path(shot,shot.groundTime);
          shot.age=shot.groundTime;
          const start=g.landed(shot);
          assert(Math.hypot(start.x-contact.x,start.y-contact.y)<1e-6);
          for (const t of [0,.05,.15,.37,.65,1,2,3.95]) {
            shot.age=shot.groundTime+t;
            const p=g.landed(shot);
            assert(p.floor-.58*p.radius>=back*h);
            assert(p.floor+.45*p.radius<=front*h);
            const halfWidth=1.082*p.radius;
            assert(p.x+halfWidth<=0 || p.x-halfWidth>=w ||
              (p.x-halfWidth>0 && p.x+halfWidth<w));
            if (t>=1) assert(p.floor-p.y<=.09*p.radius+1e-6);
          }
        }
      }
    }
  }
});
test('turning a phone after landing keeps missed hoops on the new grass',()=>{
  const g=paid(390,844,seeded());
  g.selectCount(10);
  g.launch({speed:12,slope:0},g.grip({lift:.075}));
  advance(g,1.8);
  g.resize(844,390);
  assert(g.shots.length>0);
  for (const s of g.shots) {
    const p=g.landed(s);
    assert(p.y-.44*p.radius>=.364*g.h);
  }
});
test('last shot is scored before results, no extra rings, reset is complete',()=>{
  const g=paid(390,844,()=>.5), events=[];
  for(let i=0;i<RINGS-1;i++) {
    assert(g.launch(miss));
    advance(g,.4,events);
  }
  advance(g,1,events);
  const before=g.score;
  assert.equal(g.crownId,7);
  assert(aimed(g,7));
  assert.equal(g.remaining,0);
  assert(!g.launch(miss));
  assert(!g.done);
  advance(g,3,events);
  assert.equal(g.score,before+ROYAL);
  assert.equal(g.done,true);
  assert.equal(events.length,21);
  assert.deepEqual(events.slice(-2),['hit','done']);
  g.reset();
  assert.deepEqual([g.done,g.score,g.remaining,g.streak,g.shots.length],[false,0,0,0,0]);
});
test('all 20 rings can score, including the last ring',()=>{
  const g=paid(1366,768,()=>.5);
  let expected=0;
  for (let i=0;i<RINGS;i++){
    const targetId = i%11;
    const willBeCrown = g.crownId === targetId;
    assert(aimed(g,targetId));
    const shot = g.shots.at(-1);
    advance(g,1.12);
    expected += shot.reward;
    assert(shot.reward >= (willBeCrown ? ROYAL : g.birds[targetId].gray ? GRAY : NORMAL));
  }
  advance(g,1);
  assert.equal(g.streak,20);
  assert.equal(g.score,expected);
  assert.equal(g.done,true);
});
test('resizing does not consume rings or erase points',()=>{
  const g=paid(1366,768,()=>.5);
  assert(aimed(g,4));
  advance(g,1);
  g.resize(390,844);
  assert.equal(g.score,GRAY); // bird[4] is gray -> 3元!
  assert.equal(g.remaining,19);
  g.resize(1024,768);
  assert.equal(g.remaining,19);
  assert.equal(g.score,GRAY);
});
test('the default is one and only available throw counts are selectable',()=>{
  assert.deepEqual(THROW_COUNTS,[1,5,10,20,50,100]);
  const g=paid(1440,900,seeded());
  assert.equal(g.perThrow,1);
  for (const bad of [0,-1,21,25,5.2,'10',NaN]) assert(!g.selectCount(bad));
  for (const count of [2,3,5,10,12,20,1]) {
    assert(g.selectCount(count));
    assert.equal(g.remaining,20);
    assert.equal(g.shots.length,0);
  }
  g.reset();
  assert(!g.selectCount(20));
});
test('the three packages keep the same price per hoop and charge once',()=>{
  assert.deepEqual(PACKS,[20,50,100]);
  const g=new Round(1440,900,seeded());
  for (const [count,price] of [[20,10],[50,25],[100,50]]){
    const wallet=new Wallet({getItem:()=>null,setItem(){}});
    const pack=g.newPack(count);
    assert.equal(cost(count),price);
    assert(wallet.buy('goose',cost(count),pack));
    assert(!wallet.buy('goose',cost(count),pack));
    assert.equal(wallet.balance,START-price);
    g.reset(pack);
    assert.equal(g.remaining,count);
    assert.equal(g.used,0);
    for(let n=1;n<=count;n++) assert(g.selectCount(n));
    assert(!g.selectCount(count+1));
    assert.equal(g.remaining,count);
  }
  for(const n of [-20,0,10,101,NaN,'100']) assert.throws(()=>g.newPack(n),RangeError);
});
test('refills persist cumulative cost, remaining stock and throw selection without restarting',()=>{
  const db={getItem(){return this.data;},setItem(k,v){this.data=v;}};
  const wallet=new Wallet(db),g=new Round(1440,900,()=>.5);
  const pay=(price,state)=>wallet.refill('goose',price,state);
  assert(!g.refill(100,pay));
  assert(!wallet.refill('goose',10,g.newPack()));
  assert(wallet.buy('goose',10,g.newPack()));
  g.reset(wallet.stalls.goose);
  g.selectCount(7);
  g.launch({speed:1.6,slope:0});
  advance(g,.2);
  const bird=g.birds[0],flight=g.shots[0],time=g.time;
  assert(g.refill(100,pay));
  assert.equal(g.total,120);
  assert.equal(g.remaining,113);
  assert.equal(g.maxThrow,100);
  assert(!g.selectCount(101));
  assert.equal(g.perThrow,7);
  assert.equal(g.used,7);
  assert.equal(g.time,time);
  assert.equal(g.shots[0],flight);
  assert.equal(g.birds[0],bird);
  assert.equal(g.spent,60);
  assert.equal(wallet.balance,START-60);
  const reload=new Wallet(db),restored=paid(390,844);
  assert(validTotal(reload.stalls.goose.total));
  restored.reset(reload.stalls.goose);
  assert.deepEqual(restored.snapshot(),g.snapshot());
  assert.equal(reload.balance,START-60);
  assert(g.refill(50,pay));
  assert.equal(wallet.balance,START-85);
  wallet.balance=15; wallet.persist();
  const prior=g.snapshot();
  for(const n of [50,100,5,0,-1,'20',21]) assert(!g.refill(n,pay));
  assert.deepEqual(g.snapshot(),prior);
  assert.equal(wallet.balance,15);
  assert.deepEqual(new Wallet(db).stalls.goose,prior);
});
test('a refill before the results cancels only that pending settlement',()=>{
  const g=paid(1440,900,()=>.5);
  const events=[];
  g.selectCount(20);
  g.launch({speed:1.8,slope:0});
  advance(g,1.2,events);
  assert(Number.isFinite(g.finishAt));
  const {score,caught,royal}=g;
  assert(g.refill(50,()=>true));
  assert.equal(g.finishAt,Infinity);
  assert.deepEqual([g.score,g.caught,g.royal],[score,caught,royal]);
  assert.equal(g.lastPack,50);
  assert(g.crownAfter>g.used);
  advance(g,3,events);
  assert(!g.done);
  g.selectCount(50);
  g.launch({speed:1.8,slope:0});
  advance(g,3,events);
  assert(g.done);
  assert.equal(events.filter(e=>e==='done').length,1);
  assert.equal(events.length,71);
  assert.equal(g.spent,35);
  assert(!g.refill(20,()=>true));
});
test('a 100-hoop custom burst resolves every id, with only one payment per goose',()=>{
  const g=new Round(1440,900,seeded());
  g.reset(g.newPack(100));
  assert(g.selectCount(100));
  assert(g.launch({speed:1.8,slope:0},g.grip({lift:.052})));
  assert.equal(g.shots.length,100);
  assert.equal(g.used,100);
  assert.equal(g.remaining,0);
  assert(g.shots.every((s,i)=>s.id===i && s.age===0 && s.origin.fan<=1));
  assert.equal(new Set(g.shots.map(s=>s.target.x)).size,100);
  const ids=new Set(), geese=new Set();
  let sum=0,finished=0;
  for(let n=0;n<300;n++) g.step(.01,(type,shot)=>{
    if(type==='done'){
      assert.equal(ids.size,100); finished++;return;
    }
    assert(!ids.has(shot.id));
    ids.add(shot.id);
    if(type==='hit'){
      assert(!geese.has(shot.hit.id));
      geese.add(shot.hit.id);
      assert([NORMAL,GRAY,ROYAL].includes(shot.baseReward));
      assert.equal(shot.reward, shot.baseReward + shot.streakBonus);
      sum+=shot.reward;
    }
  });
  assert(sum>0);
  assert.equal(g.score,sum);
  assert.equal(finished,1);
});
test('custom count and large package survive reload, with no reuse of shot ids',()=>{
  const g=new Round(390,844,seeded());
  g.reset(g.newPack(100));
  g.selectCount(37);
  assert(g.launch(miss));
  advance(g,1);
  const restored=new Round(390,844,seeded());
  restored.reset(g.snapshot());
  assert.equal(restored.total,100);
  assert.equal(restored.remaining,63);
  assert.equal(restored.perThrow,37);
  assert(!restored.selectCount(64));
  assert(restored.launch(miss));
  assert.equal(restored.shots[0].id,37);
  assert.equal(restored.remaining,26);
  assert.equal(restored.perThrow,1);
});
test('a legacy 20-ring pack keeps earnings already paid, then adds the new reward',()=>{
  const g=paid(1440,900,()=>.5);
  const old={...g.snapshot(),caught:3,royal:1,remaining:14,crownAfter:-1};
  delete old.total;
  delete old.score;
  g.reset(old);
  assert.equal(g.total,20);
  assert.equal(g.remaining,14);
  assert.equal(g.score,30);
  assert(aimed(g,1));
  advance(g,1);
  assert.equal(g.score,30+GRAY); // bird[1] is gray -> 3元
  g.reset(g.snapshot());
  assert.equal(g.score,30+GRAY);
});
test('a long game can produce another king after the first expires',()=>{
  const g=new Round(1440,900,()=>.5);
  g.reset(g.newPack(100));
  g.selectCount(10);
  assert(g.launch(miss));
  advance(g,.1);
  assert(g.crownId>=0);
  assert(g.crownAfter>20 && g.crownAfter<=33);
  advance(g,7);
  assert.equal(g.crownId,-1);
  g.selectCount(20);
  assert(g.launch(miss));
  advance(g,.1);
  assert(g.crownId>=0);
});
for (const count of [5,10,20]) {
  test(count+' hoops leave the hand together and use different trajectories',()=>{
    const g=paid(390,844,seeded());
    assert(g.selectCount(count));
    assert(!g.launch(null));
    assert.equal(g.remaining,20);
    const origin=g.grip({side:.025,lift:.046});
    const impulse={speed:1.61,slope:.16};
    const lead=g.flight(impulse,origin);
    assert(g.launch(impulse,origin));
    assert.equal(g.remaining,20-count);
    assert.equal(g.shots.length,count);
    assert(g.shots.every(s=>s.age===0 && !s.resolved));
    assert.deepEqual(g.shots[0].target,lead.target);
    assert.equal(new Set(g.shots.map(s=>s.id)).size,count);
    assert.equal(new Set(g.shots.map(s=>s.target.x)).size,count);
    assert(!g.launch(impulse,origin));
    const hits=new Set();
    let sum=0, resolved=0, finished=0;
    for (let i=0;i<300;i++) g.step(.01,(event,shot)=>{
      if(event==='done'){
        assert.equal(resolved,count);
        finished++;
        return;
      }
      resolved++;
      if (event==='hit') {
        assert(!hits.has(shot.hit.id));
        hits.add(shot.hit.id);
        sum+=shot.reward;
      }
    });
    assert.equal(resolved,count);
    assert.equal(g.caught,hits.size);
    assert.equal(g.score,sum);
    assert.equal(finished,count===20?1:0);
  });
}
test('batch selection survives reload, insufficient stock reverts to one, old saves still work',()=>{
  const g=paid(1280,720,seeded());
  g.selectCount(5);
  assert(g.launch(miss));
  advance(g,1);
  const pack=g.snapshot();
  g.reset(pack);
  assert.equal(g.perThrow,5);
  assert.equal(g.remaining,15);
  assert(!g.selectCount(20));
  assert.equal(g.perThrow,5);
  assert(g.selectCount(10));
  assert(g.launch(miss));
  assert.equal(g.remaining,5);
  assert.equal(g.perThrow,1);
  assert(!g.selectCount(10));
  advance(g,.45);
  assert(g.selectCount(5));
  assert(g.launch(miss));
  assert.equal(g.remaining,0);
  assert.equal(new Set(g.shots.map(s=>s.id)).size,15);
  assert(!g.launch(miss));
  advance(g,2.5);
  assert(g.done);
  delete pack.perThrow;
  g.reset(pack);
  assert.equal(g.remaining,15);
  assert.equal(g.perThrow,1);
});
for(const [width,height] of [[320,568],[390,844],[768,1024],[1440,900],[2560,1080]]) {
  test('neck targets remain reachable at '+width+'×'+height,()=>{
    const g=new Round(width,height,seeded());
    for (let j=0;j<800;j++) {
      advance(g,.08);
      for(const b of g.birds) if (b.active) {
        const n=g.neck(b);
        assert(n.x>0 && n.x<1 && n.y>.2 && n.y<.78);
        assert.equal(g.closest(n),b);
        const origin=g.grip({lift:.062});
        assert(n.y>=g.flight({speed:5,slope:0},origin).target.y-.277*b.size);
        assert(n.y<=g.flight({speed:.35,slope:0},g.grip({lift:.02})).target.y+.277*b.size);
      }
    }
  });
}
