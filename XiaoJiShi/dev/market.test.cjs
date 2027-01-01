const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MarketWorld, STALLS, OBSTACLES, BOUNDS, PLAYER_RADIUS, resolvePoint
} = require('../Source/js/market.js');

function seeded() {
  let seed = 987654321;
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

function advance(world, seconds, input = null, onEnter = null) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) world.step(1 / 60, input, onEnter);
}

function insideObstacle(x, z, r = PLAYER_RADIUS - 1e-3) {
  for (const obs of OBSTACLES) {
    if (obs.type === 'box') {
      const cx = Math.max(obs.minX, Math.min(obs.maxX, x));
      const cz = Math.max(obs.minZ, Math.min(obs.maxZ, z));
      if (Math.hypot(x - cx, z - cz) < r) return true;
    } else {
      if (Math.hypot(x - obs.x, z - obs.z) < obs.r + r) return true;
    }
  }
  return false;
}

test('market exposes all 6 active stalls along the street fair', () => {
  const ids = STALLS.filter(s => s.active).map(s => s.id);
  assert.deepEqual(ids, ['turtle', 'goose', 'lottery', 'claw', 'blind', 'pinball']);
});

test('player spawns on clear sunlit pavement outside all stall triggers and obstacles', () => {
  const w = new MarketWorld(seeded());
  assert.equal(w.nearbyStall, null);
  assert(!insideObstacle(w.player.x, w.player.z));
  assert(w.player.x > BOUNDS.minX && w.player.x < BOUNDS.maxX);
  assert(w.player.z > BOUNDS.minZ && w.player.z < BOUNDS.maxZ);
});

test('directional walking moves smoothly, stays within street bounds, and collides cleanly', () => {
  const w = new MarketWorld(seeded());
  const startX = w.player.x, startZ = w.player.z;

  advance(w, 0.8, { x: 1, z: 0 });
  assert(w.player.x > startX + 2.5);
  assert(Math.abs(w.player.z - startZ) < 0.2);
  assert(!insideObstacle(w.player.x, w.player.z));

  // Push straight north into the goose stall counter
  const goose = STALLS.find(s => s.id === 'goose');
  w.player.x = goose.x; w.player.z = 0.5;
  advance(w, 2.0, { x: 0, z: -1 });
  assert(w.player.z >= goose.box.maxZ + PLAYER_RADIUS - 1e-4);
  assert(!insideObstacle(w.player.x, w.player.z));
  assert.equal(w.nearbyStall?.id, 'goose');

  // Walk all the way to west and south edges
  advance(w, 6.0, { x: -1, z: 0 });
  assert(w.player.x >= BOUNDS.minX + PLAYER_RADIUS - 1e-4);
  assert(!insideObstacle(w.player.x, w.player.z));

  advance(w, 3.0, { x: 0, z: 1 });
  assert(w.player.z <= BOUNDS.maxZ - PLAYER_RADIUS + 1e-4);
  assert(!insideObstacle(w.player.x, w.player.z));
});

test('player can walk to every single one of the 6 stalls and trigger entry cleanly', () => {
  for (const targetId of ['turtle', 'goose', 'lottery', 'claw', 'blind', 'pinball']) {
    const w = new MarketWorld(seeded());
    let entered = null;
    assert(w.walkToStall(targetId, true));
    advance(w, 7.5, null, stall => { entered = stall; });
    assert.equal(entered?.id, targetId, 'expected to reach & enter ' + targetId);
    assert.equal(w.target, null);
    assert.equal(w.autoEnter, null);
  }
});

test('stallAt identifies clicks on all 5 stall footprints', () => {
  const w = new MarketWorld(seeded());
  for (const s of STALLS) {
    assert.equal(w.stallAt(s.x, -3.5)?.id, s.id);
  }
  assert.equal(w.stallAt(0, 3.2), null);
});

test('manual keyboard/joystick input cancels click-to-walk destination immediately', () => {
  const w = new MarketWorld(seeded());
  w.setDestination(8.0, 2.0);
  assert(w.target !== null);
  w.step(1 / 60, { x: -1, z: 0 });
  assert.equal(w.target, null);
  assert(w.player.vx < 0);
});

test('placeNearStall returns the player safely in front of each stall', () => {
  const w = new MarketWorld(seeded());
  for (const s of STALLS) {
    w.placeNearStall(s.id);
    assert(!insideObstacle(w.player.x, w.player.z));
    assert.equal(w.nearbyStall?.id, s.id);
    assert.equal(w.target, null);
  }
});

test('resolvePoint pushes interior coordinates out of solid obstacles', () => {
  const goose = STALLS.find(s => s.id === 'goose');
  const out = resolvePoint(goose.x, -4.5);
  assert(!insideObstacle(out.x, out.z));
  assert(out.z >= goose.box.maxZ + PLAYER_RADIUS - 1e-4);
});

test('stall geese wander continuously inside the miniature paddock bounds', () => {
  const w = new MarketWorld(seeded());
  const goose = STALLS.find(s => s.id === 'goose');
  const before = w.stallBirds.map(b => b.x);
  advance(w, 3.0);
  assert(w.stallBirds.some((b, i) => Math.abs(b.x - before[i]) > 0.1));
  for (const b of w.stallBirds) {
    assert(b.x >= goose.x - 2.35 && b.x <= goose.x + 2.35);
    assert(b.z >= -6.2 && b.z <= -3.6);
  }
});

function loadModels() {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const root = path.join(__dirname, '..');
  const sandbox = {
    Math, Float32Array, Int32Array, Uint16Array, Uint32Array,
    Array, Map, Set, Object, Number, Boolean, String, console,
    matchMedia: () => ({ matches: false })
  };
  sandbox.globalThis = sandbox.window = sandbox.self = sandbox;
  for (const file of [
    'Source/vendor/three.min.js',
    'Source/js/models.js',
    'Source/js/batches.js',
    'Source/js/market.js',
    'Source/js/turtle.js',
    'Source/js/marketModels.js',
    'Source/js/turtleApp.js'
  ]) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox;
}

test('turtles share a body, with identical ribbon shapes and different ribbon colors', () => {
  const { TurtleGame, TurtleToy, MarketToy } = loadModels();
  const rigs = TurtleGame.TURTLES.map(spec => TurtleToy.makeTurtle(spec));
  const first = rigs[0];
  for (const rig of rigs.slice(1)) {
    assert.equal(rig.shellRig.children[0].geometry, first.shellRig.children[0].geometry);
    assert.equal(rig.headRig.children[0].geometry, first.headRig.children[0].geometry);
    assert.equal(rig.lids.geometry, first.lids.geometry);
    assert(rig.legs.every(l => l.leg.children[0].geometry === first.legs[0].leg.children[0].geometry));
    const ribbon = rig.headRig.children[2].geometry.attributes;
    const other = first.headRig.children[2].geometry.attributes;
    assert.deepEqual(ribbon.position.array, other.position.array);
    assert.notDeepEqual(ribbon.tint.array, other.tint.array);
  }
  const { miniTurtles } = MarketToy.turtleStall(MarketToy.createMaterials());
  assert.equal(miniTurtles.length, 4);
  for (const mini of miniTurtles.slice(1)) {
    const attrs = mini.mesh.geometry.attributes;
    assert.deepEqual(attrs.position.array, miniTurtles[0].mesh.geometry.attributes.position.array);
    assert.notDeepEqual(attrs.tint.array, miniTurtles[0].mesh.geometry.attributes.tint.array);
  }
});

test('all 6 3D market stalls and models build cleanly with the bundled three.min.js', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname,'..');
  const sandbox = loadModels();
  const mats = sandbox.MarketToy.createMaterials();
  assert(mats.flagstone && mats.turf && mats.meadow && mats.turtleAwning && mats.lotteryAwning && mats.clawAwning && mats.pinballAwning && mats.glass);
  assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/id="marketWall"/);
  assert.match(fs.readFileSync(path.join(root,'Source/game.css'),'utf8'),/#marketWall\s*\{[^}]*var\(--mural-art\)/);
  assert(sandbox.MarketToy.player().root);
  assert(sandbox.MarketToy.vendor().root);
  for (const fn of ['gooseStall', 'turtleStall', 'lotteryStall', 'clawStall', 'blindStall', 'pinballStall']) {
    const built = sandbox.MarketToy[fn](mats);
    assert(built.root, fn + ' missing root');
    assert(built.keeper?.root && built.keeper?.body && built.keeper?.head && built.keeper?.thumbArm, fn + ' missing animated keeper');
  }
  assert(sandbox.MarketToy.tree('peach'));
  assert(sandbox.MarketToy.tree('jade'));
  assert(sandbox.MarketToy.lanternPost(1).root);
  assert(sandbox.MarketToy.shophouse(0, mats).root);
  assert(sandbox.MarketToy.scooter());
  assert(sandbox.MarketToy.bench());
  assert(sandbox.MarketToy.flowerPot('marigold'));
  assert(sandbox.MarketToy.buntingSpan(
    new sandbox.THREE.Vector3(0, 4, 0),
    new sandbox.THREE.Vector3(4, 4, 0)
  ));
});

test('batched hoops retain colour and transform across capacity boundaries and reuse', () => {
  const {THREE, Toy} = loadModels();
  const batches = new Toy.Batches(new THREE.Scene());
  const rings = Array.from({length:205}, (_,i)=>{
    const ring = Toy.hoop(i%2 ? '#ff0000' : '#00ff00',true,true);
    ring.position.set(i,1,2);
    batches.rigs.add(ring);
    return ring;
  });
  function check(expected) {
    batches.sync();
    let n=0;
    for (const mesh of batches.output.children) {
      if (!mesh.visible) continue;
      const g=mesh.geometry, poses=g.attributes.pose;
      assert(g.instanceCount<=poses.count);
      for (let i=0;i<g.instanceCount;i++) {
        const source=expected[n++], start=i*16;
        assert.equal(poses.array[start+12],source.position.x);
        assert.equal(poses.array[start+3],source.userData.dye[0]);
        assert.equal(poses.array[start+7],source.userData.dye[1]);
      }
    }
    assert.equal(n,expected.length);
  }
  check(rings);
  const allocated=batches.output.children.length;
  for (const ring of rings) ring.visible=false;
  check([]);
  rings[179].visible=true;
  check([rings[179]]);
  for (const ring of rings) ring.visible=true;
  check(rings);
  assert.equal(batches.output.children.length,allocated);
});

test('3D quality ignores isolated long frames, drops under sustained load, then recovers', () => {
  const env=loadModels();
  let time=500;
  env.performance={now:()=>time};
  env.devicePixelRatio=1;
  const changes=[];
  const gl={setDrawingBufferSize:(w,h,dpr)=>changes.push({w,h,dpr})};
  const res=new env.Toy.Resolution(gl);
  res.resize(1280,720);
  assert.equal(res.resize(1280,720),false);
  function frames(n,ms) {
    for(let i=0;i<n;i++) { time+=ms; res.sample(); }
  }
  frames(12,34);
  frames(120,16);
  assert.equal(changes.length,1);
  frames(170,34);
  assert.equal(changes.length,3);
  assert(changes[2].dpr>=.7 && changes[2].dpr<changes[1].dpr);
  frames(1000,16);
  assert.equal(changes.at(-1).dpr,1);
  assert(changes.every(c=>c.w===1280 && c.h===720));
});
