// Walkable market-street simulation for XiaoJiShi (6 interactive stalls).
// Pure logic (no DOM/WebGL) so movement, collisions, and stall selection can be unit-tested.
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;
  const PI = Math.PI, TAU = PI * 2;

  const BOUNDS = Object.freeze({ minX: -18.8, maxX: 36.4, minZ: -2.05, maxZ: 4.1 });
  const PLAYER_RADIUS = 0.46;
  const WALK_SPEED = 5.4;

  // All 6 active stalls lined along the sunlit Jiangnan market street.
  const STALLS = Object.freeze([
    Object.freeze({
      id: 'turtle',
      name: '乌龟赛跑',
      priceText: '押5~50元 · 最高赔5倍',
      greeting: '发令枪响喽！红黄白紫四龟争冠，快来押注！',
      resumeGreeting: '赛道正打得火热，快回来观战！',
      active: true,
      x: -13.2,
      z: -4.6,
      speechX: -16.32,
      speechY: 2.18,
      speechZ: -2.78,
      triggerX: -13.2,
      triggerZ: -1.15,
      triggerRx: 2.75,
      triggerRz: 1.45,
      approachX: -13.2,
      approachZ: -1.15,
      hitBox: Object.freeze({ minX: -17.15, maxX: -10.3, minZ: -7.5, maxZ: -0.2 }),
      box: Object.freeze({ minX: -15.9, maxX: -10.5, minZ: -7.4, maxZ: -2.25 })
    }),
    Object.freeze({
      id: 'goose',
      name: '套大鹅',
      priceText: '白鹅1元 · 灰鹅3元 · 鹅王10元 · 连中加奖',
      greeting: '套圈啦套圈啦！灰鹅3元、鹅王10元，连中还有额外加奖！',
      resumeGreeting: '圈还给你留着呢，接着套！',
      active: true,
      x: -4.4,
      z: -4.6,
      speechX: -0.92,
      speechY: 2.15,
      speechZ: -2.72,
      triggerX: -4.4,
      triggerZ: -1.15,
      triggerRx: 2.95,
      triggerRz: 1.45,
      approachX: -4.4,
      approachZ: -1.15,
      hitBox: Object.freeze({ minX: -7.9, maxX: 0.25, minZ: -7.5, maxZ: -0.2 }),
      box: Object.freeze({ minX: -7.65, maxX: 0.15, minZ: -7.4, maxZ: -2.25 })
    }),
    Object.freeze({
      id: 'lottery',
      name: '刮刮乐',
      priceText: '20/50/100/200元 · 最高2000元',
      greeting: '八款红火刮刮乐上架啦，最高能刮2000元！',
      resumeGreeting: '上回的刮刮乐还给你留着呢，接着刮！',
      active: true,
      x: 4.4,
      z: -4.6,
      speechX: 7.44,
      speechY: 2.18,
      speechZ: -2.72,
      triggerX: 4.4,
      triggerZ: -1.15,
      triggerRx: 2.75,
      triggerRz: 1.45,
      approachX: 4.4,
      approachZ: -1.15,
      hitBox: Object.freeze({ minX: 1.5, maxX: 7.95, minZ: -7.5, maxZ: -0.2 }),
      box: Object.freeze({ minX: 1.7, maxX: 7.1, minZ: -7.4, maxZ: -2.25 })
    }),
    Object.freeze({
      id: 'claw',
      name: '抓娃娃',
      priceText: '5元/次 · 皇冠金鹅25元',
      greeting: '满柜软萌娃娃等你抓，皇冠金鹅25元哦！',
      resumeGreeting: '机台还留着次数呢，快来接着抓！',
      active: true,
      x: 13.2,
      z: -4.6,
      speechX: 16.42,
      speechY: 2.18,
      speechZ: -2.75,
      triggerX: 13.2,
      triggerZ: -1.15,
      triggerRx: 2.85,
      triggerRz: 1.45,
      approachX: 13.2,
      approachZ: -1.15,
      hitBox: Object.freeze({ minX: 10.1, maxX: 17.0, minZ: -7.5, maxZ: -0.2 }),
      box: Object.freeze({ minX: 10.3, maxX: 16.1, minZ: -7.4, maxZ: -2.25 })
    }),
    Object.freeze({
      id:'blind', name:'开盲盒', active:true, priceText:'江南小伙伴 · 每盒10元',
      greeting:'江南小伙伴到啦！四种包装，十块钱一盒。', resumeGreeting:'你挑好的盲盒还封着呢，快来拆！',
      x:22, z:-4.6, speechX:25.08, speechY:2.18, speechZ:-2.74,
      triggerX:22, triggerZ:-1.15, triggerRx:2.8, triggerRz:1.45,
      approachX:22, approachZ:-1.15,
      hitBox:Object.freeze({minX:19.1,maxX:25.75,minZ:-7.5,maxZ:-.2}),
      box:Object.freeze({minX:19.3,maxX:24.7,minZ:-7.4,maxZ:-2.25})
    }),
    Object.freeze({
      id:'pinball', name:'弹弹珠', active:true, priceText:'5元/次 · 1/2/5/10倍最高奖100元',
      greeting:'童年弹弹珠来咯！5元一弹，10倍顺序走灯直奖100元！', resumeGreeting:'童年弹弹珠来咯！5元一弹，10倍顺序走灯直奖100元！',
      x:30.8, z:-4.6, speechX:33.9, speechY:2.18, speechZ:-2.74,
      triggerX:30.8, triggerZ:-1.15, triggerRx:2.8, triggerRz:1.45,
      approachX:30.8, approachZ:-1.15,
      hitBox:Object.freeze({minX:27.9,maxX:34.55,minZ:-7.5,maxZ:-.2}),
      box:Object.freeze({minX:28.1,maxX:33.5,minZ:-7.4,maxZ:-2.25})
    })
  ]);

  const PLOTS = Object.freeze([]);

  const OBSTACLES = Object.freeze([
    ...STALLS.map(s => Object.freeze({ type: 'box', ...s.box })),
    // Lantern posts separating the stalls
    Object.freeze({ type: 'circle', x: -9.05, z: -2.35, r: 0.42 }),
    Object.freeze({ type: 'circle', x: 0.95, z: -2.35, r: 0.42 }),
    Object.freeze({ type: 'circle', x: 8.75, z: -2.35, r: 0.42 }),
    Object.freeze({ type: 'circle', x: 17.6, z: -2.35, r: 0.42 }),
    Object.freeze({ type: 'circle', x: 26.4, z: -2.35, r: 0.42 }),
    // Flanking trees, scooter, bench, and corner flower pots (placed with clean walk clearance)
    Object.freeze({ type: 'circle', x: -19.6, z: -2.75, r: 0.72 }),
    Object.freeze({ type: 'circle', x: 37.2, z: -2.75, r: 0.72 }),
    Object.freeze({ type: 'circle', x: -16.6, z: 0.85, r: 0.82 }),
    Object.freeze({ type: 'box', minX: 33.2, maxX: 35.2, minZ: 0.65, maxZ: 1.7 }),
    Object.freeze({ type: 'circle', x: -19.6, z: 4.25, r: 0.62 }),
    Object.freeze({ type: 'circle', x: 37.2, z: 4.25, r: 0.62 })
  ]);

  function angleLerp(a, b, t) {
    let diff = ((b - a + PI) % TAU + TAU) % TAU - PI;
    return a + diff * t;
  }

  function resolvePoint(x, z, r = PLAYER_RADIUS) {
    let px = clamp(x, BOUNDS.minX + r, BOUNDS.maxX - r);
    let pz = clamp(z, BOUNDS.minZ + r, BOUNDS.maxZ - r);
    for (let pass = 0; pass < 3; pass++) {
      for (const obs of OBSTACLES) {
        if (obs.type === 'box') {
          const cx = clamp(px, obs.minX, obs.maxX);
          const cz = clamp(pz, obs.minZ, obs.maxZ);
          const dx = px - cx, dz = pz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              px = cx + (dx / d) * r;
              pz = cz + (dz / d) * r;
            } else {
              const dl = Math.abs(px - obs.minX), dr = Math.abs(obs.maxX - px);
              const dt = Math.abs(pz - obs.minZ), db = Math.abs(obs.maxZ - pz);
              const m = Math.min(dl, dr, dt, db);
              if (m === db) pz = obs.maxZ + r;
              else if (m === dt) pz = obs.minZ - r;
              else if (m === dl) px = obs.minX - r;
              else px = obs.maxX + r;
            }
          }
        } else {
          const dx = px - obs.x, dz = pz - obs.z;
          const minD = obs.r + r;
          const d2 = dx * dx + dz * dz;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2) || 1e-4;
            px = obs.x + (dx / d) * minD;
            pz = obs.z + (dz / d) * minD;
          }
        }
      }
      px = clamp(px, BOUNDS.minX + r, BOUNDS.maxX - r);
      pz = clamp(pz, BOUNDS.minZ + r, BOUNDS.maxZ - r);
    }
    return { x: px, z: pz };
  }

  class MarketWorld {
    constructor(random = Math.random) {
      this.random = random;
      this.reset();
    }

    reset() {
      this.time = 0;
      this.player = {
        x: -0.4,
        z: 2.05,
        vx: 0,
        vz: 0,
        yaw: 0.25,
        walk: 0,
        step: 0,
        moving: false
      };
      this.cam = { x: 0, z: 0 };
      this.target = null;
      this.autoEnter = null;
      this.stuckTime = 0;
      this.nearbyStall = this.detectStall();
      this.dust = [];
      this.dustTimer = 0;
      this.ripple = null;
      const gooseX = -4.4;
      this.stallBirds = Array.from({ length: 6 }, (_, id) => {
        const col = id % 3, row = Math.floor(id / 3);
        const homeX = gooseX + (col - 1) * 1.45 + (row ? 0.32 : -0.22);
        const homeZ = -5.65 + row * 1.42;
        return {
          id,
          gray: id === 1 || id === 4,
          crown: id === 2,
          homeX,
          homeZ,
          x: homeX,
          z: homeZ,
          yaw: (id % 2 ? 1 : -1) * 0.85,
          dir: id % 2 ? 1 : -1,
          phase: id * 1.67,
          step: id * 4.3,
          walk: 1,
          pause: 0,
          wait: 0.8 + this.random() * 2.5,
          speed: 0.55 + (id % 3) * 0.14
        };
      });
    }

    placeNearStall(stallId) {
      const stall = STALLS.find(s => s.id === stallId);
      if (!stall) return;
      const p = resolvePoint(stall.approachX, stall.approachZ + 0.55);
      this.player.x = p.x;
      this.player.z = p.z;
      this.player.vx = 0;
      this.player.vz = 0;
      this.player.walk = 0;
      this.player.moving = false;
      this.player.yaw = 0.22;
      this.target = null;
      this.autoEnter = null;
      this.stuckTime = 0;
      this.cam.x = p.x;
      this.nearbyStall = this.detectStall();
    }

    stallAt(x, z) {
      for (const s of STALLS) {
        if (!s.active) continue;
        const b = s.hitBox;
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return s;
      }
      return null;
    }

    detectStall() {
      const { x, z } = this.player;
      let best = null, bestD = 1;
      for (const s of STALLS) {
        if (!s.active) continue;
        const dx = (x - s.triggerX) / s.triggerRx;
        const dz = (z - s.triggerZ) / s.triggerRz;
        const d = dx * dx + dz * dz;
        if (d <= bestD) { bestD = d; best = s; }
      }
      return best;
    }

    setDestination(x, z, autoEnterStallId = null) {
      const p = resolvePoint(x, z);
      this.target = { x: p.x, z: p.z };
      this.autoEnter = autoEnterStallId;
      this.stuckTime = 0;
      this.ripple = { x: p.x, z: p.z, age: 0 };
      return p;
    }

    walkToStall(stallId, autoEnter = true) {
      const stall = STALLS.find(s => s.id === stallId && s.active);
      if (!stall) return false;
      if (autoEnter && this.nearbyStall?.id === stall.id) {
        this.target = null;
        this.autoEnter = stall.id;
        return true;
      }
      this.setDestination(stall.approachX, stall.approachZ, autoEnter ? stall.id : null);
      return true;
    }

    clearDestination() {
      this.target = null;
      this.autoEnter = null;
      this.stuckTime = 0;
    }

    updateBirds(dt) {
      const gooseX = -4.4;
      for (const b of this.stallBirds) {
        b.wait -= dt;
        if (b.wait <= 0) {
          b.pause = 0.4 + this.random() * 1.1;
          b.wait = 1.9 + this.random() * 3.1;
        }
        b.pause -= dt;
        b.walk = mix(b.walk, b.pause > 0 ? 0 : 1, Math.min(1, dt * 8));
        const targetYaw = b.dir * (b.pause > 0.1 ? 0.35 : 1.15) + 0.18 * Math.sin(this.time * 1.4 + b.phase);
        b.yaw = mix(b.yaw, targetYaw, Math.min(1, dt * 5));
        const move = b.walk * b.speed * dt;
        b.x += Math.sin(b.yaw) * move;
        if ((b.x - b.homeX) * b.dir > 0.65 || Math.abs(b.x - gooseX) > 2.35) {
          b.dir *= -1;
        }
        b.x = clamp(b.x, gooseX - 2.35, gooseX + 2.35);
        b.z = b.homeZ + Math.cos(this.time * 0.9 + b.phase) * 0.18;
        b.step += move * 11 + dt * 0.4;
      }
    }

    step(dt, input = null, onEnter = null) {
      const stepDt = clamp(dt, 0, 0.08);
      this.time += stepDt;
      const p = this.player;

      if (this.autoEnter && this.nearbyStall?.id === this.autoEnter) {
        const chosen = this.nearbyStall;
        this.clearDestination();
        p.vx = p.vz = 0;
        p.moving = false;
        onEnter?.(chosen);
        return;
      }

      let mx = input?.x || 0;
      let mz = input?.z || 0;
      const inputLen = Math.hypot(mx, mz);

      if (inputLen > 0.05) {
        this.clearDestination();
        const scale = Math.min(1, inputLen);
        mx = (mx / inputLen) * scale;
        mz = (mz / inputLen) * scale;
      } else if (this.target) {
        const dx = this.target.x - p.x;
        const dz = this.target.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.18) {
          this.target = null;
          mx = mz = 0;
        } else {
          const throttle = clamp(dist / 0.55, 0.35, 1);
          mx = (dx / dist) * throttle;
          mz = (dz / dist) * throttle;
        }
      } else {
        mx = mz = 0;
      }

      const prevX = p.x, prevZ = p.z;
      const targetVx = mx * WALK_SPEED;
      const targetVz = mz * WALK_SPEED;
      const blend = Math.min(1, stepDt * (mx || mz ? 15 : 13));
      p.vx = mix(p.vx, targetVx, blend);
      p.vz = mix(p.vz, targetVz, blend);

      const resolved = resolvePoint(p.x + p.vx * stepDt, p.z + p.vz * stepDt);
      p.x = resolved.x;
      p.z = resolved.z;

      const moved = Math.hypot(p.x - prevX, p.z - prevZ);
      const actualSpeed = stepDt > 1e-5 ? moved / stepDt : 0;
      p.moving = actualSpeed > 0.25;
      p.walk = mix(p.walk, clamp(actualSpeed / WALK_SPEED, 0, 1), Math.min(1, stepDt * 12));

      if (this.target) {
        if (actualSpeed < 0.25) {
          this.stuckTime += stepDt;
          if (this.stuckTime > 0.45) this.clearDestination();
        } else {
          this.stuckTime = 0;
        }
      }

      if (Math.hypot(p.vx, p.vz) > 0.22) {
        const desiredYaw = Math.atan2(p.vx, p.vz);
        p.yaw = angleLerp(p.yaw, desiredYaw, Math.min(1, stepDt * 13));
      }
      if (p.walk > 0.04) {
        p.step += stepDt * (3.2 + p.walk * 9.8);
      }

      if (p.moving) {
        this.dustTimer -= stepDt;
        if (this.dustTimer <= 0) {
          this.dustTimer = 0.20;
          this.dust.push({
            x: p.x - Math.sin(p.yaw) * 0.16 + (this.random() - 0.5) * 0.2,
            z: p.z - Math.cos(p.yaw) * 0.16 + (this.random() - 0.5) * 0.16,
            age: 0,
            life: 0.48
          });
        }
      } else {
        this.dustTimer = Math.min(this.dustTimer, 0.06);
      }
      for (const d of this.dust) d.age += stepDt;
      this.dust = this.dust.filter(d => d.age < d.life);

      if (this.ripple) {
        this.ripple.age += stepDt;
        if (this.ripple.age > 0.85) this.ripple = null;
      }

      this.cam.x = mix(this.cam.x, p.x, Math.min(1, stepDt * 5.2));
      this.cam.z = mix(this.cam.z, clamp(p.z * 0.22, -0.5, 0.8), Math.min(1, stepDt * 4.5));

      this.updateBirds(stepDt);
      this.nearbyStall = this.detectStall();

      if (this.autoEnter && this.nearbyStall?.id === this.autoEnter) {
        const chosen = this.nearbyStall;
        this.clearDestination();
        p.vx = p.vz = 0;
        p.moving = false;
        onEnter?.(chosen);
      }
    }
  }

  const api = { MarketWorld, STALLS, PLOTS, OBSTACLES, BOUNDS, PLAYER_RADIUS, WALK_SPEED, resolvePoint };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Market = api;
})(globalThis);
