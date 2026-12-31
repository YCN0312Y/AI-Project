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
      this.fxCanvas = fxCanvas;
      this.fx = fxCanvas.getContext('2d');
      this.world = world;
      this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      this.gl.setClearColor(0x000000, 0);

      this.scene = new T.Scene();
      this.camera = new T.OrthographicCamera(-10, 10, 6, -6, 0.5, 160);
      this.camera.rotation.x = -TILT;
      this.tmpVec = new T.Vector3();

      this.mats = MarketToy.createMaterials();
      this.swayLanterns = [];
      this.dustMeshes = [];
      this.stallMats = {};

      this.buildEnvironment();
      this.buildActors();
      this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    }

    buildEnvironment() {
      const s = this.scene, mats = this.mats, box = MarketToy.boxGeo;

      // 1. Extended sunlit flagstone market promenade covering all 4 stalls
      const street = new T.Mesh(new T.PlaneGeometry(54, 13.5), mats.flagstone);
      street.rotation.x = -PI / 2;
      street.position.set(0, 0, -2.0);
      s.add(street);

      // Sunlit speckled meadow grass extending cleanly across the southern verge
      const meadow = new T.Mesh(new T.PlaneGeometry(56, 18), mats.meadow);
      meadow.rotation.x = -PI / 2;
      meadow.position.set(0, 0.02, 13.6);
      s.add(meadow);

      const kerb = Toy.sculpt('marketKerbWide', (o, p) => {
        p(box(52, 0.14, 0.34), '#d9cab2', 0, 0.07, -2.18, 1, 1, 1, 0, 0, 0, 0.06);
        p(box(52, 0.08, 5.85), '#e4d8c3', 0, 0.04, -5.22, 1, 1, 1, 0, 0, 0, 0.05);
        p(box(54, 0.16, 0.42), '#cbb89c', 0, 0.08, 4.65, 1, 1, 1, 0, 0, 0, 0.06);
      });
      s.add(kerb);

      // 2. Continuous Jiangnan Cultural Wall spanning all 4 stalls (42 units wide)
      const wallFace = new T.Mesh(new T.PlaneGeometry(42, 4.3), mats.mural);
      wallFace.position.set(0, 2.22, -7.65);
      s.add(wallFace);

      const wallCap = Toy.sculpt('marketWallCapWide', (o, p) => {
        p(box(42.2, 4.35, 0.46), '#f2e4c8', 0, 2.22, -7.90, 1, 1, 1, 0, 0, 0, 0.04);
        p(box(42.6, 0.24, 0.92), '#485d73', 0, 4.46, -7.75, 1, 1, 1, 0, 0, 0, 0.2);
        p(box(42.8, 0.22, 0.34), '#5e768e', 0, 4.76, -7.85, 1, 1, 1, 0, 0, 0, 0.24);
        for (let i = -38; i <= 38; i++) {
          o(i % 2 ? '#546b82' : '#405468', i * 0.54, 4.34, -7.30, 0.26, 0.13, 0.18, 0, 0, 0, 0.22);
        }
      });
      s.add(wallCap);

      // 3. The 4 active stalls lined along the sunlit street!
      this.turtleStall = MarketToy.turtleStall(mats);
      this.turtleStall.root.position.set(-13.2, 0, -4.6);
      s.add(this.turtleStall.root);
      this.stallMats.turtle = this.turtleStall.welcomeMatMat;

      this.gooseStall = MarketToy.gooseStall(mats);
      this.gooseStall.root.position.set(-4.4, 0, -4.6);
      s.add(this.gooseStall.root);
      this.stallMats.goose = this.gooseStall.welcomeMatMat;

      this.lotteryStall = MarketToy.lotteryStall(mats);
      this.lotteryStall.root.position.set(4.4, 0, -4.6);
      s.add(this.lotteryStall.root);
      this.stallMats.lottery = this.lotteryStall.welcomeMatMat;
      this.lotteryStall.lanterns.forEach((m, i) => this.swayLanterns.push({ mesh: m, phase: 0.9 + i * 1.4 }));

      this.clawStall = MarketToy.clawStall(mats);
      this.clawStall.root.position.set(13.2, 0, -4.6);
      s.add(this.clawStall.root);
      this.stallMats.claw = this.clawStall.welcomeMatMat;

      // 4. Flanking Jiangnan Shophouses at the far West & East street ends
      const westHouse = MarketToy.shophouse(0, mats);
      westHouse.root.position.set(-21.2, 0, -3.5);
      westHouse.root.rotation.y = 0.56;
      s.add(westHouse.root);
      this.swayLanterns.push({ mesh: westHouse.lantern, phase: 0.4 });

      const eastHouse = MarketToy.shophouse(1, mats);
      eastHouse.root.position.set(21.2, 0, -3.5);
      eastHouse.root.rotation.y = -0.56;
      s.add(eastHouse.root);
      this.swayLanterns.push({ mesh: eastHouse.lantern, phase: 2.1 });

      // 5. Carved lantern posts spacing the 4 stalls
      for (const [x, z, side, phase] of [
        [-9.05, -2.35, 1, 0.2],
        [0.95, -2.35, -1, 1.4],
        [8.75, -2.35, 1, 2.5]
      ]) {
        const lp = MarketToy.lanternPost(side);
        lp.root.position.set(x, 0, z);
        s.add(lp.root);
        this.swayLanterns.push({ mesh: lp.lantern, phase });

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
      s.add(MarketToy.buntingSpan(new T.Vector3(16.0, 3.35, -2.4), new T.Vector3(18.8, 4.7, -3.4), 0.52));

      // 7. Peach Blossom & Jade Green trees framing the long street fair
      const treeSpecs = [
        ['peach', -19.6, -2.75, 1.12, 0.3],
        ['jade', 19.6, -2.75, 1.14, -0.5],
        ['jade', -18.5, -7.2, 1.25, 1.0],
        ['peach', 18.5, -7.2, 1.24, -0.8],
        ['peach', -9.2, -7.9, 1.10, 0.7],
        ['jade', 0.4, -7.9, 1.12, -0.4],
        ['peach', 9.0, -7.9, 1.08, 0.5]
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
      parkBench.position.set(16.6, 0, 1.15);
      parkBench.rotation.y = -0.22;
      s.add(parkBench);
      const benchShade = Toy.shadow();
      benchShade.rotation.x = -PI / 2;
      benchShade.position.set(16.7, 0.015, 1.25);
      benchShade.scale.set(1.18, 0.52, 1);
      benchShade.material.uniforms.strength.value = 0.38;
      s.add(benchShade);

      for (const [kind, x, z] of [
        ['marigold', -19.6, 4.25],
        ['hydrangea', 19.6, 4.25],
        ['marigold', -9.85, -2.55],
        ['hydrangea', -8.25, -2.55],
        ['marigold', 8.05, -2.55],
        ['hydrangea', 9.55, -2.55],
        ['marigold', -11.5, 5.15],
        ['hydrangea', -3.0, 5.15],
        ['marigold', 5.5, 5.15],
        ['hydrangea', 13.0, 5.15]
      ]) {
        const pot = MarketToy.flowerPot(kind);
        pot.position.set(x, 0, z);
        s.add(pot);
        const sh = Toy.shadow();
        sh.rotation.x = -PI / 2;
        sh.position.set(x + 0.08, 0.015, z + 0.05);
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
      this.playerRig.root.scale.setScalar(1.24);
      s.add(this.playerRig.root, this.playerRig.ground, this.playerRig.contact);

      this.stallFlock = this.world.stallBirds.map(b => {
        const rig = Toy.bird(b.gray);
        rig.tiara.visible = b.crown;
        rig.ground = Toy.shadow();
        rig.ground.rotation.x = -PI / 2;
        s.add(rig.root, rig.ground);
        return rig;
      });
    }

    resize(w, h) {
      this.w = Math.max(1, w);
      this.h = Math.max(1, h);
      this.aspect = this.w / this.h;
      this.portrait = this.aspect < 0.96;

      const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1800000 / (this.w * this.h)));
      this.gl.setPixelRatio(dpr);
      this.gl.setSize(this.w, this.h, false);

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

      const fxDpr = Math.min(1.5, window.devicePixelRatio || 1);
      this.fxCanvas.width = this.w * fxDpr;
      this.fxCanvas.height = this.h * fxDpr;
      this.fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
    }

    updateCamera() {
      const { cam } = this.world;
      const limitX = clamp(21.6 - this.halfW * 0.90, 4.0, 17.5);
      const cx = clamp(cam.x, -limitX, limitX);
      const cz = cam.z;
      const lookY = this.portrait ? 0.55 : 0.92;
      const lookZ = (this.portrait ? -2.2 : -2.35) + cz * 0.28;
      const dist = 36;

      this.camera.position.set(cx, lookY + dist * SIN, lookZ + dist * COS);
      this.camera.rotation.set(-TILT, 0, 0);
      this.camera.updateMatrixWorld();
    }

    // Closed-form orthographic ray intersection with ground y=0 and all 4 stall AABBs!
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

      rig.ground.position.set(p.x + 0.16, 0.018, p.z + 0.08);
      rig.ground.scale.set(0.68, 0.42, 1);
      rig.ground.material.uniforms.strength.value = 0.40 - bounce * 0.08;

      rig.contact.position.set(p.x, 0.02, p.z);
      rig.contact.scale.set(0.42, 0.26, 1);
      rig.contact.material.uniforms.strength.value = 0.46 - bounce * 0.22;
    }

    updateStallLife() {
      const t = this.world.time;
      const nearbyId = this.world.nearbyStall?.id || null;
      const nearGoose = nearbyId === 'goose';
      const camX = this.camera.position.x, viewSpan = this.halfW + 6.5;

      // Animate Grandpa Vendor & miniature geese only when Goose stall is in view
      if (Math.abs(camX - (-4.4)) < viewSpan) {
        const k = this.gooseStall.keeper;
        const waveRate = nearGoose ? 6.2 : 2.3;
        k.body.position.y = 0.37 + Math.sin(t * waveRate) * (nearGoose ? 0.026 : 0.012);
        k.head.rotation.z = Math.sin(t * 2.1) * 0.06;
        k.head.rotation.y = nearGoose
          ? clamp((this.world.player.x - (-0.92)) * 0.12, -0.55, 0.35)
          : Math.sin(t * 1.1) * 0.18;
        k.thumbArm.rotation.z = Math.sin(t * (nearGoose ? 8.5 : 2.5)) * (nearGoose ? 0.18 : 0.05);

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
      }

      // Gently animate the 4 miniature turtles only when Turtle Racing booth is in view
      if (Math.abs(camX - (-13.2)) < viewSpan) {
        for (const mt of this.turtleStall.miniTurtles) {
          const loop = (t * 0.24 + mt.phase * 0.22) % 1;
          mt.mesh.position.x = -1.75 + loop * 3.25;
          mt.mesh.position.y = 0.19 + Math.abs(Math.sin(t * 7 + mt.phase)) * 0.03;
          mt.mesh.rotation.z = Math.sin(t * 7 + mt.phase) * 0.05;
        }
      }

      // Animate all 4 welcome mat highlight shaders independently
      for (const id of Object.keys(this.stallMats)) {
        const u = this.stallMats[id].uniforms;
        u.uTime.value = t;
        u.uNear.value += ((nearbyId === id ? 1 : 0) - u.uNear.value) * 0.16;
      }

      for (const { mesh, phase } of this.swayLanterns) {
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
      c.clearRect(0, 0, w, h);
      if (!this.motion) return;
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
      this.updatePlayer();
      this.updateStallLife();
      this.gl.render(this.scene, this.camera);
      this.drawAtmosphere();
    }
  }

  window.MarketStage = MarketStage;
})(THREE, Toy, MarketToy, Market);
