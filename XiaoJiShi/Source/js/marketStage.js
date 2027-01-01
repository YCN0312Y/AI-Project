// 3D stylized orthographic diorama renderer for the 4-stall XiaoJiShi market street.
// Uses ONLY the 18 classes exported by Source/vendor/three.min.js.
(function (T, Toy, MarketToy, Market) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;
  const TILT = 0.56;
  const SIN = Math.sin(TILT), COS = Math.cos(TILT);
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));

  class MarketStage {
    constructor(canvas, fxCanvas, world) {
      this.canvas = canvas;
      this.mural = document.getElementById('marketWall');
      this.fxCanvas = fxCanvas;
      this.fx = fxCanvas.getContext('2d');
      this.world = world;
      this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: false, powerPreference: 'high-performance' });
      this.resolution = new Toy.Resolution(this.gl);
      this.gl.setClearColor(0x000000, 0);

      this.scene = new T.Scene();
      this.camera = new T.OrthographicCamera(-10, 10, 6, -6, 0.5, 160);
      this.camera.rotation.x = -TILT;
      this.tmpVec = new T.Vector3();

      this.mats = MarketToy.createMaterials();
      this.swayLanterns = [];
      this.dustMeshes = [];
      this.stallMats = {};
      this.keepers = [];

      this.buildEnvironment();
      this.buildActors();
      this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    }

    buildEnvironment() {
      const s = this.scene, mats = this.mats, box = MarketToy.boxGeo;

      // 1. Extended sunlit flagstone market promenade covering all 6 stalls
      const street = new T.Mesh(new T.PlaneGeometry(92, 12.4), mats.flagstone);
      street.rotation.x = -PI / 2;
      street.position.set(6, 0, -1.45);
      s.add(street);

      // Sunlit speckled meadow grass extending cleanly across the southern verge
      const meadow = new T.Mesh(new T.PlaneGeometry(94, 18), mats.meadow);
      meadow.rotation.x = -PI / 2;
      meadow.position.set(6, 0.02, 13.6);
      s.add(meadow);

      const kerb = Toy.sculpt('marketKerbWide', (o, p) => {
        p(box(90, 0.14, 0.34), '#d9cab2', 6, 0.07, -2.18, 1, 1, 1, 0, 0, 0, 0.06);
        p(box(90, 0.17, 0.24), '#8b8376', 6, 0.085, -7.57, 1, 1, 1);
        p(box(92, 0.16, 0.42), '#cbb89c', 6, 0.08, 4.65, 1, 1, 1, 0, 0, 0, 0.06);
      });
      s.add(kerb);

      // The mural is projected behind the models by updateCamera. A DOM texture
      // works from file:// without decoding an extra WebGL copy of the painting.

      // 3. The 5 active stalls lined along the sunlit street (each with its own themed 3D boss!)
      this.turtleStall = MarketToy.turtleStall(mats);
      this.turtleStall.root.position.set(-13.2, 0, -4.6);
      s.add(this.turtleStall.root);
      this.stallMats.turtle = this.turtleStall.welcomeMatMat;
      this.keepers.push({ id: 'turtle', keeper: this.turtleStall.keeper, worldX: -16.32, phase: 0.3 });

      this.gooseStall = MarketToy.gooseStall(mats);
      this.gooseStall.root.position.set(-4.4, 0, -4.6);
      s.add(this.gooseStall.root);
      this.stallMats.goose = this.gooseStall.welcomeMatMat;
      this.keepers.push({ id: 'goose', keeper: this.gooseStall.keeper, worldX: -0.92, phase: 1.4 });

      this.lotteryStall = MarketToy.lotteryStall(mats);
      this.lotteryStall.root.position.set(4.4, 0, -4.6);
      s.add(this.lotteryStall.root);
      this.stallMats.lottery = this.lotteryStall.welcomeMatMat;
      this.lotteryStall.lanterns.forEach((m, i) => this.swayLanterns.push({ mesh: m, phase: 0.9 + i * 1.4, x: 4.4 }));
      this.keepers.push({ id: 'lottery', keeper: this.lotteryStall.keeper, worldX: 7.44, phase: 2.6 });

      this.clawStall = MarketToy.clawStall(mats);
      this.clawStall.root.position.set(13.2, 0, -4.6);
      s.add(this.clawStall.root);
      this.stallMats.claw = this.clawStall.welcomeMatMat;
      this.keepers.push({ id: 'claw', keeper: this.clawStall.keeper, worldX: 16.42, phase: 3.9 });

      this.blindStall=MarketToy.blindStall(mats);
      this.blindStall.root.position.set(22,0,-4.6);
      this.stallMats.blind=this.blindStall.welcomeMatMat;
      s.add(this.blindStall.root);
      this.keepers.push({ id: 'blind', keeper: this.blindStall.keeper, worldX: 25.08, phase: 5.1 });

      this.pinballStall = MarketToy.pinballStall(mats);
      this.pinballStall.root.position.set(30.8, 0, -4.6);
      this.stallMats.pinball = this.pinballStall.welcomeMatMat;
      s.add(this.pinballStall.root);
      this.keepers.push({ id: 'pinball', keeper: this.pinballStall.keeper, worldX: 33.9, phase: 6.2 });

      // 4. Flanking Jiangnan Shophouses at the far West & East street ends
      const westHouse = MarketToy.shophouse(0, mats);
      westHouse.root.position.set(-21.2, 0, -3.5);
      westHouse.root.rotation.y = 0.56;
      s.add(westHouse.root);
      this.swayLanterns.push({ mesh: westHouse.lantern, phase: 0.4, x: -21.2 });

      const eastHouse = MarketToy.shophouse(1, mats);
      eastHouse.root.position.set(38.8, 0, -3.5);
      eastHouse.root.rotation.y = -0.56;
      s.add(eastHouse.root);
      this.swayLanterns.push({ mesh: eastHouse.lantern, phase: 2.1, x: 38.8 });

      // 5. Carved lantern posts spacing the 6 stalls
      for (const [x, z, side, phase] of [
        [-9.05, -2.35, 1, 0.2],
        [0.95, -2.35, -1, 1.4],
        [8.75, -2.35, 1, 2.5],
        [17.6, -2.35, -1, 3.1],
        [26.4, -2.35, 1, 4.3]
      ]) {
        const lp = MarketToy.lanternPost(side);
        lp.root.position.set(x, 0, z);
        s.add(lp.root);
        this.swayLanterns.push({ mesh: lp.lantern, phase, x });

        const sh = Toy.shadow();
        sh.rotation.x = -PI / 2;
        sh.position.set(x + 0.14, 0.015, z + 0.06);
        sh.scale.set(0.56, 0.36, 1);
        sh.material.uniforms.strength.value = 0.42;
        s.add(sh);
      }

      // 6. Overhead festive pennant bunting crisscrossing between stalls and shophouses
      s.add(MarketToy.buntingSpan(new T.Vector3(-18.8, 4.7, -3.4), new T.Vector3(-15.7, 3.25, -2.4), 0.52));
      s.add(MarketToy.buntingSpan(new T.Vector3(-10.5, 3.25, -2.4), new T.Vector3(-7.4, 3.25, -2.4), 0.48));
      s.add(MarketToy.buntingSpan(new T.Vector3(-1.4, 3.25, -2.4), new T.Vector3(1.8, 3.25, -2.4), 0.48));
      s.add(MarketToy.buntingSpan(new T.Vector3(7.0, 3.25, -2.4), new T.Vector3(10.4, 3.35, -2.4), 0.48));
      s.add(MarketToy.buntingSpan(new T.Vector3(16.0, 3.35, -2.4), new T.Vector3(19.2, 3.35, -2.4), 0.52));
      s.add(MarketToy.buntingSpan(new T.Vector3(24.8, 3.35, -2.4), new T.Vector3(28.0, 3.35, -2.4), 0.52));

      // 7. Peach Blossom & Jade Green trees framing the long street fair
      const treeSpecs = [
        ['peach', -19.6, -2.75, 1.12, 0.3],
        ['jade', 37.2, -2.75, 1.14, -0.5],
        ['jade', -18.5, -7.2, 1.25, 1.0],
        ['peach', 18.0, -7.2, 1.22, -0.8],
        ['jade', 26.8, -7.1, 1.18, 0.4],
        ['peach', -9.2, -7.05, 1.10, 0.7],
        ['jade', 0.4, -7.05, 1.12, -0.4],
        ['peach', 9.0, -7.05, 1.08, 0.5]
      ];
      for (const [kind, x, z, sc, ry] of treeSpecs) {
        const t = MarketToy.tree(kind);
        t.position.set(x, 0, z);
        t.scale.setScalar(sc);
        t.rotation.y = ry;
        s.add(t);
        const sh = Toy.shadow();
        sh.rotation.x = -PI / 2;
        sh.position.set(x + 0.35, 0.014, z + 0.25);
        sh.scale.set(1.55 * sc, 0.95 * sc, 1);
        sh.material.uniforms.strength.value = 0.32;
        s.add(sh);
      }

      // 8. Street props: vintage cream scooter (west), park bench (east), marigold & hydrangea pots
      const scoot = MarketToy.scooter();
      scoot.position.set(-16.6, 0, 0.85);
      scoot.rotation.y = 0.42;
      scoot.scale.setScalar(1.06);
      s.add(scoot);
      const scootShade = Toy.shadow();
      scootShade.rotation.x = -PI / 2;
      scootShade.position.set(-16.5, 0.015, 0.93);
      scootShade.scale.set(1.08, 0.54, 1);
      scootShade.material.uniforms.strength.value = 0.42;
      s.add(scootShade);

      const parkBench = MarketToy.bench();
      parkBench.position.set(34.2, 0, 1.15);
      parkBench.rotation.y = -0.22;
      s.add(parkBench);
      const benchShade = Toy.shadow();
      benchShade.rotation.x = -PI / 2;
      benchShade.position.set(34.3, 0.015, 1.25);
      benchShade.scale.set(1.18, 0.52, 1);
      benchShade.material.uniforms.strength.value = 0.38;
      s.add(benchShade);

      for (const [kind, x, z] of [
        ['marigold', -19.6, 4.25],
        ['hydrangea', 37.2, 4.25],
        ['marigold', -9.85, -2.55],
        ['hydrangea', -8.25, -2.55],
        ['marigold', 8.22, -2.55],
        ['hydrangea', 9.55, -2.55],
        ['marigold', -11.5, 5.15],
        ['hydrangea', -3.0, 5.15],
        ['marigold', 5.5, 5.15],
        ['hydrangea', 13.0, 5.15],
        ['marigold', 21.8, 5.15],
        ['hydrangea', 30.6, 5.15]
      ]) {
        const pot = MarketToy.flowerPot(kind);
        pot.position.set(x, 0, z);
        s.add(pot);
        const sh = Toy.shadow();
        sh.rotation.x = -PI / 2;
        sh.position.set(x + 0.12, 0.035, z + 0.04);
        sh.scale.set(0.55, 0.36, 1);
        sh.material.uniforms.strength.value = 0.4;
        s.add(sh);
      }

      // 9. Click-to-walk ground ripple & footstep dust pool
      this.rippleMesh = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), mats.ripple);
      this.rippleMesh.rotation.x = -PI / 2;
      this.rippleMesh.position.y = 0.032;
      this.rippleMesh.visible = false;
      s.add(this.rippleMesh);

      const puffGeo = new T.SphereGeometry(0.14, 10, 8);
      for (let i = 0; i < 12; i++) {
        const m = new T.Mesh(puffGeo, mats.makeDustMat());
        m.visible = false;
        s.add(m);
        this.dustMeshes.push(m);
      }
    }

    buildActors() {
      const s = this.scene;
      this.playerRig = MarketToy.player();
      this.playerRig.root.scale.setScalar(1.34);
      s.add(this.playerRig.root, this.playerRig.ground, this.playerRig.contact);

      this.birds = new Toy.Batches(s);
      this.stallFlock = this.world.stallBirds.map(b => {
        const rig = Toy.bird(b.gray);
        rig.tiara.visible = b.crown;
        rig.ground = Toy.shadow();
        rig.ground.rotation.x = -PI / 2;
        this.birds.rigs.add(rig.root, rig.ground);
        return rig;
      });
    }

    resize(w, h) {
      this.w = Math.max(1, w);
      this.h = Math.max(1, h);
      this.aspect = this.w / this.h;
      this.portrait = this.aspect < 0.96;

      if (!this.resolution.resize(this.w,this.h)) return;

      const minHalfW = this.portrait ? 4.95 : 9.6;
      const baseHalfH = this.portrait ? 8.1 : 6.35;
      this.halfH = Math.max(baseHalfH, minHalfW / this.aspect);
      this.halfW = this.halfH * this.aspect;

      Object.assign(this.camera, {
        left: -this.halfW,
        right: this.halfW,
        top: this.halfH,
        bottom: -this.halfH
      });
      this.camera.updateProjectionMatrix();

      const unit = this.w/(2*this.halfW);
      const muralH = unit * 5.2 * COS;
      this.muralTileW = muralH * 3; // Exact 3:1 native tile width -> ~70% less GPU layer VRAM!
      this.mural.style.width = Math.ceil(this.w + this.muralTileW * 2) + 'px';
      this.mural.style.height = muralH + 'px';
      this.wallX = this.wallY = NaN;
      const fxDpr = Toy.fxRatio(this.w,this.h);
      this.fxCanvas.width = this.w * fxDpr;
      this.fxCanvas.height = this.h * fxDpr;
      this.fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
    }

    updateCamera() {
      const { cam } = this.world;
      const limitX = clamp(21.6 - this.halfW * 0.90, 4.0, 17.5);
      const cx = clamp(cam.x, -limitX, limitX + 17.6);
      const cz = cam.z;
      const lookY = this.portrait ? 0.55 : 0.92;
      const lookZ = (this.portrait ? -2.2 : -2.35) + cz * 0.28;
      const dist = 36;

      this.camera.position.set(cx, lookY + dist * SIN, lookZ + dist * COS);
      this.camera.rotation.set(-TILT, 0, 0);
      this.camera.updateMatrixWorld();
      const top = this.project(-29,5.15,-7.65);
      const tileW = this.muralTileW || 1;
      const wx = ((top.x % tileW) + tileW) % tileW - tileW;
      if (wx !== this.wallX || top.y !== this.wallY) {
        this.mural.style.transform = 'translate3d('+wx+'px,'+top.y+'px,0)';
        this.wallX=wx; this.wallY=top.y;
      }
    }

    // Closed-form orthographic ray intersection with ground y=0 and all 5 stall AABBs!
    pick(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

      const ox = this.camera.position.x + ndcX * this.halfW;
      const oy = this.camera.position.y + ndcY * this.halfH * COS;
      const oz = this.camera.position.z + ndcY * this.halfH * SIN;
      const dy = -SIN, dz = -COS;

      let hitStall = null;
      for (const s of Market.STALLS) {
        const b = s.hitBox;
        if (ox >= b.minX && ox <= b.maxX) {
          const ty1 = (4.1 - oy) / dy, ty2 = (0 - oy) / dy;
          const tz1 = (-2.0 - oz) / dz, tz2 = (-7.2 - oz) / dz;
          const tMin = Math.max(Math.min(ty1, ty2), Math.min(tz1, tz2));
          const tMax = Math.min(Math.max(ty1, ty2), Math.max(tz1, tz2));
          if (tMax >= Math.max(0, tMin)) { hitStall = s; break; }
        }
      }

      const t = -oy / dy;
      const worldX = ox;
      const worldZ = oz + t * dz;
      const stall = hitStall || this.world.stallAt(worldX, worldZ);
      return { x: worldX, z: worldZ, stall };
    }

    project(x, y, z) {
      this.tmpVec.set(x, y, z).project(this.camera);
      return {
        x: (this.tmpVec.x * 0.5 + 0.5) * this.w,
        y: (-this.tmpVec.y * 0.5 + 0.5) * this.h,
        visible: this.tmpVec.z >= -1 && this.tmpVec.z <= 1
      };
    }

    updatePlayer() {
      const p = this.world.player, t = this.world.time;
      const rig = this.playerRig;
      const stride = Math.sin(p.step);
      const bounce = Math.abs(stride) * p.walk;

      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.yaw;

      rig.body.position.y = 0.34 + bounce * 0.085 + Math.sin(t * 2.8) * 0.014 * (1 - p.walk);
      rig.body.rotation.x = p.walk * 0.12;
      rig.body.rotation.z = stride * p.walk * 0.065;
      rig.head.rotation.x = -.17;
      rig.head.rotation.z = -stride * p.walk * 0.04;
      rig.head.rotation.y = Math.sin(t * 1.45) * 0.12 * (1 - p.walk);

      const blink = t % 4.1;
      rig.lids.scale.y = blink < 0.13 ? Math.max(0.08, Math.abs(1 - blink / 0.065)) : 1;
      rig.lids.position.y = 0.285 * (1 - rig.lids.scale.y);

      const swing = stride * p.walk * 0.72;
      rig.leftArm.rotation.x = swing;
      rig.rightArm.rotation.x = -swing;
      rig.leftArm.rotation.z = -0.14 - p.walk * 0.1;
      rig.rightArm.rotation.z = 0.14 + p.walk * 0.1;
      rig.leftLeg.rotation.x = -swing * 0.92;
      rig.rightLeg.rotation.x = swing * 0.92;

      rig.ground.position.set(p.x + 0.28, 0.018, p.z + 0.03);
      rig.ground.scale.set(0.92, 0.49, 1);
      rig.ground.material.uniforms.strength.value = 0.40 - bounce * 0.08;

      rig.contact.position.set(p.x, 0.02, p.z);
      rig.contact.scale.set(0.42, 0.26, 1);
      rig.contact.material.uniforms.strength.value = 0.46 - bounce * 0.22;
    }

    updateStallLife() {
      const t = this.world.time;
      const nearbyId = this.world.nearbyStall?.id || null;
      const camX = this.camera.position.x, viewSpan = this.halfW + 6.5;

      // Animate every visible stall boss (gentle breathing idle, lively wave + gaze when player approaches!)
      for (const item of this.keepers) {
        if (!this[item.id + 'Stall'].root.visible || !item.keeper) continue;
        const k = item.keeper;
        const near = nearbyId === item.id;
        const waveRate = near ? 6.2 : 2.3;
        k.body.position.y = 0.37 + Math.sin(t * waveRate + item.phase) * (near ? 0.026 : 0.012);
        k.head.rotation.z = Math.sin(t * 2.1 + item.phase) * 0.06;
        k.head.rotation.y = near
          ? clamp((this.world.player.x - item.worldX) * 0.12, -0.55, 0.55)
          : Math.sin(t * 1.1 + item.phase) * 0.18;
        k.thumbArm.rotation.z = Math.sin(t * (near ? 8.5 : 2.5) + item.phase) * (near ? 0.22 : 0.06);
      }

      // Animate miniature geese only when Goose stall is in view
      this.birds.output.visible = Math.abs(camX + 4.4) < this.halfW + 3.6;
      if (this.birds.output.visible) {
        for (const b of this.world.stallBirds) {
          const rig = this.stallFlock[b.id];
          const step = Math.sin(b.step);
          const wave = b.phase + t * 2.6;
          rig.root.position.set(b.x, 0.12, b.z);
          rig.root.rotation.y = b.yaw;
          rig.root.scale.setScalar(0.84);
          rig.torsoRig.position.y = 0.024 * Math.abs(step) * b.walk + Math.sin(wave) * 0.005;
          rig.torsoRig.rotation.z = 0.06 * step * b.walk;
          rig.head.rotation.y = Math.sin(wave * 0.7) * 0.16;
          rig.head.rotation.x = -0.08 + Math.sin(wave) * 0.05;
          const blink = (t + b.phase * 2.1) % (3.4 + b.id % 3);
          rig.lids.scale.y = blink < 0.13 ? Math.max(0.08, Math.abs(1 - blink / 0.065)) : 1;
          rig.lids.position.y = 0.043 * (1 - rig.lids.scale.y);
          for (const { side, paddle, arm } of rig.limbs) {
            const stride = side * Math.cos(b.step) * b.walk;
            const raise = Math.max(0, side * step) * b.walk;
            paddle.position.set(side * 0.088, raise * 0.065, 0.013 + 0.09 * stride);
            arm.rotation.z = side * (0.05 + 0.04 * Math.sin(wave));
          }
          rig.ground.position.set(b.x + 0.08, 0.132, b.z + 0.04);
          rig.ground.scale.set(0.38, 0.24, 1);
          rig.ground.material.uniforms.strength.value = 0.34;
        }
        this.birds.sync();
      }

      // Gently animate the 4 miniature turtles only when Turtle Racing booth is in view
      if (Math.abs(camX - (-13.2)) < viewSpan) {
        for (const mt of this.turtleStall.miniTurtles) {
          const loop = (t * 0.24 + mt.phase * 0.22) % 1;
          mt.mesh.position.x = -1.75 + loop * 3.25;
          mt.mesh.position.y = mt.trackY + Math.abs(Math.sin(t * 7 + mt.phase)) * 0.03;
          mt.mesh.rotation.z = Math.sin(t * 7 + mt.phase) * 0.05;
        }
      }

      // Animate only visible welcome mat highlight shaders & nearby swaying lanterns
      for (const stall of Market.STALLS) {
        if (!this[stall.id + 'Stall'].root.visible) continue;
        const u = this.stallMats[stall.id].uniforms;
        u.uTime.value = t;
        u.uNear.value += ((nearbyId === stall.id ? 1 : 0) - u.uNear.value) * 0.16;
      }

      for (const { mesh, phase, x } of this.swayLanterns) {
        if (Math.abs(camX - x) > viewSpan) continue;
        mesh.rotation.z = Math.sin(t * 1.65 + phase) * 0.08;
        mesh.rotation.x = Math.cos(t * 1.2 + phase) * 0.04;
      }

      const rip = this.world.ripple;
      if (rip) {
        const k2 = clamp(rip.age / 0.85, 0, 1);
        this.rippleMesh.visible = true;
        this.rippleMesh.position.set(rip.x, 0.032, rip.z);
        this.mats.ripple.uniforms.uProgress.value = k2;
      } else {
        this.rippleMesh.visible = false;
      }

      for (let i = 0; i < this.dustMeshes.length; i++) {
        const d = this.world.dust[i];
        const m = this.dustMeshes[i];
        if (!d) { m.visible = false; continue; }
        const k2 = clamp(d.age / d.life, 0, 1);
        m.visible = true;
        m.position.set(d.x, 0.10 + k2 * 0.26, d.z);
        m.scale.setScalar(0.55 + k2 * 0.85);
        m.material.uniforms.uOpacity.value = (1 - k2) * 0.56;
      }
    }

    drawAtmosphere() {
      const c = this.fx, w = this.w, h = this.h, t = this.world.time;
      if (!this.motion || t-this.lastPetals < 1/24) return;
      this.lastPetals = t;
      c.clearRect(0, 0, w, h);
      const count = this.portrait ? 10 : 18;
      for (let i = 0; i < count; i++) {
        const k = (t * (0.036 + 0.0014 * i) + i * 0.382) % 1;
        const x = w * ((i * 0.618 + k * 0.18 + 0.025 * Math.sin(i + t * 1.2)) % 1);
        const y = h * (k * 0.92 - 0.02);
        const s = h * (0.0042 + 0.0026 * Math.cos(i * 1.8));
        c.fillStyle = i % 3 ? '#ffb5b8' : '#fff8c4';
        c.globalAlpha = 0.86 * clamp((1 - k) * 4.5, 0, 1);
        c.beginPath();
        c.ellipse(x, y, s * 1.5, s * (0.55 + 0.42 * Math.sin(t * 2.8 + i)), t * 1.45 + i, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }

    draw() {
      this.updateCamera();
      for (const stall of Market.STALLS) {
        const model=this[stall.id+'Stall'];
        model.root.visible = Math.abs(this.camera.position.x-stall.x) < this.halfW + 5.1;
      }
      this.updatePlayer();
      this.updateStallLife();
      this.resolution.sample();
      this.gl.render(this.scene, this.camera);
      this.drawAtmosphere();
    }
  }

  window.MarketStage = MarketStage;
})(THREE, Toy, MarketToy, Market);
