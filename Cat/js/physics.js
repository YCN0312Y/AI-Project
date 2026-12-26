(function (global) {
  'use strict';

  /**
   * Dual-UV Thin-Plate Spline Correspondence & Biomechanical Physics Engine
   *
   * Natural Feline Roll-Over ("撒娇侧倒翻身"):
   * - Staggered spine wave: head & shoulders lead -> ribcage follows -> hips & paws follow
   * - Gentle C-curve side-crouch arc + instinctive happy eye-squint during roll
   * - Viscoelastic cushion landing bounce when settling onto back or rising to sit
   * - Zero 2D pancake squashing, zero double-vision ghosting!
   */

  const IMG_ASPECT = 1.5;
  const NUM_KELVIN = 8;

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function falloff(d, r0, r1) { return 1 - smooth01((d - r0) / Math.max(1e-5, r1 - r0)); }
  function toStage(pt) { return [(pt[0] - 0.5) * IMG_ASPECT, 0.5 - pt[1]]; }

  function buildPose(src) {
    return {
      head:  { c: toStage(src.head.c), rx: src.head.rx * IMG_ASPECT, ry: src.head.ry },
      neck:  toStage(src.neck),
      face:  { c: toStage(src.face.c), rx: src.face.rx * IMG_ASPECT, ry: src.face.ry },
      mouth: toStage(src.mouth),
      ears:  src.ears.map((e) => ({ base: toStage(e.base), r: e.r })),
      chest: { c: toStage(src.chest.c), r: src.chest.r },
      body:  { c: toStage(src.body.c), rx: src.body.rx * IMG_ASPECT, ry: src.body.ry },
      tail:  { pts: src.tail.pts.map(toStage), r: src.tail.r },
      paws:  src.paws.map((p) => ({ c: toStage(p.c), r: p.r }))
    };
  }

  function distToSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const t = clamp(((px - ax) * vx + (py - ay) * vy) / Math.max(1e-6, vx * vx + vy * vy), 0, 1);
    const qx = ax + vx * t - px, qy = ay + vy * t - py;
    return { d: Math.hypot(qx, qy), t };
  }

  class CatPhysics {
    constructor(layout) {
      this.sit = buildPose(layout.sit);
      this.belly = buildPose(layout.belly);
      this.rawLayout = layout;
      this.time = 0;

      this.sizeScale = 1.0;
      this.chonkScale = 1.0;
      this.furLengthUser = 1.0;
      this.softness = 1.0;

      // Natural Roll-Over choreography state
      this.isBellyUp = false;
      this.rollMix = 0.0;        // Smooth 0..1 progress
      this.rollPhase = 0.0;      // Raw linear timer 0..1
      this.landingBounce = 0.0;  // Damped cushion settle bounce velocity/disp
      this.landingVel = 0.0;

      this.bloomTimer = 0;
      this.pawBloom = [0, 0, 0, 0];
      this.knead = [0, 0, 0, 0];
      this.pendingBloom = false;
      this.pendingBloomDur = 3.2;

      this.shakeTime = -1;

      this.head = { tilt: 0, vTilt: 0, lift: 0, vLift: 0 };
      this.ears = [
        { ang: 0, v: 0, timer: 3.5 },
        { ang: 0, v: 0, timer: 6.0 }
      ];
      this.tail = { ang: 0, v: 0, drag: 0, vDrag: 0 };

      this.eyeClose = 0;
      this.blinkTimer = 3.0;
      this.blinkPhase = 0;

      this.kelvin = [];
      for (let i = 0; i < NUM_KELVIN; i++) {
        this.kelvin.push({ cx: 0, cy: 0, dx: 0, dy: 0, vx: 0, vy: 0, r: 0.075 });
      }
      this.activeK = -1;

      this.pointer = { active: false, hover: false, isTouch: false, x: 0, y: -0.7 };
      this.hand = {
        x: 0.2, y: -0.7, smoothVx: 0, smoothVy: 0, speed: 0,
        visible: 0, pressure: 0, angle: 0.3, zone: 'none'
      };
      this.fingerBuf = new Float32Array(20);

      this.petEnergy = 0;
      this.purrIntensity = 0.2;
      this.onReflexMeow = null;

      this._frame = null;
      this._prepareFrame();
    }

    pose() { return this.rollMix < 0.5 ? this.sit : this.belly; }

    setCustomization({ size, chonk, softness, furLength }) {
      if (typeof size === 'number') this.sizeScale = size;
      if (typeof chonk === 'number') this.chonkScale = chonk;
      if (typeof softness === 'number') this.softness = softness;
      if (typeof furLength === 'number') this.furLengthUser = furLength;
    }

    setSoftness(s) { this.softness = s; }

    toggleRollOver() {
      this.isBellyUp = !this.isBellyUp;
      this.kelvin.forEach((k) => { k.dx = k.dy = k.vx = k.vy = 0; });
      if (!this.isBellyUp) {
        this.bloomTimer = 0;
        this.pendingBloom = false;
      }
      return this.isBellyUp;
    }

    triggerPawBloom(duration) {
      if (!this.isBellyUp) {
        this.toggleRollOver();
        this.pendingBloom = true;
        this.pendingBloomDur = duration || 3.2;
        return;
      }
      this.bloomTimer = Math.max(this.bloomTimer, duration || 3.2);
    }

    triggerShimmyShake() { this.shakeTime = 0; }

    hitZone(x, y) {
      const P = this.pose();
      if (this.rollMix > 0.5) {
        for (let i = 0; i < P.paws.length; i++) {
          if (Math.hypot(x - P.paws[i].c[0], y - P.paws[i].c[1]) < P.paws[i].r) return { zone: 'paw', idx: i };
        }
      }
      const h = P.head;
      if (Math.hypot((x - h.c[0]) / h.rx, (y - h.c[1]) / h.ry) < 1.0) {
        return y < h.c[1] - h.ry * 0.35 ? { zone: 'chin' } : { zone: 'head' };
      }
      const t = P.tail.pts;
      for (let i = 0; i < t.length - 1; i++) {
        if (distToSeg(x, y, t[i][0], t[i][1], t[i + 1][0], t[i + 1][1]).d < P.tail.r) return { zone: 'tail' };
      }
      if (this.rollMix <= 0.5) {
        for (let i = 0; i < P.paws.length; i++) {
          if (Math.hypot(x - P.paws[i].c[0], y - P.paws[i].c[1]) < P.paws[i].r) return { zone: 'paw', idx: i };
        }
      }
      const b = P.body;
      if (Math.hypot((x - b.c[0]) / b.rx, (y - b.c[1]) / b.ry) < 1.0) return { zone: 'body' };
      return { zone: 'none' };
    }

    setPointer(x, y, active, hover, isTouch) {
      const wasShown = this.pointer.active || this.pointer.hover;
      const justPressed = active && !this.pointer.active;
      this.pointer.x = x; this.pointer.y = y;
      this.pointer.active = active; this.pointer.hover = hover; this.pointer.isTouch = !!isTouch;

      if (!wasShown && (active || hover)) {
        this.hand.x = x + 0.12;
        this.hand.y = Math.min(y - 0.25, -0.6);
      }
      if (justPressed && Math.abs(this.rollPhase - (this.isBellyUp ? 1 : 0)) < 0.08) {
        const P = this.pose();
        const hit = this.hitZone(x, y);
        if (Math.hypot(x - P.mouth[0], y - P.mouth[1]) < 0.048 && this.onReflexMeow) this.onReflexMeow(0);
        if (hit.zone === 'paw') {
          if (this.rollMix > 0.5) {
            this.pawBloom[hit.idx] = Math.max(this.pawBloom[hit.idx], 0.01);
            this._pokePaw = { idx: hit.idx, t: 1.4 };
          }
          if (this.onReflexMeow) this.onReflexMeow(3);
        }
      }
    }

    step(rawDt) {
      const dt = clamp(rawDt, 0.001, 0.033);
      this.time += dt;
      const soft = this.softness;

      // ---------- Natural 3-Stage Roll-Over Choreography (~0.88s) ----------
      const prevPhase = this.rollPhase;
      const goal = this.isBellyUp ? 1.0 : 0.0;
      if (Math.abs(goal - this.rollPhase) > 1e-4) {
        const speed = 1.14; // ~0.88s full cuddle-roll
        if (this.rollPhase < goal) {
          this.rollPhase = Math.min(1.0, this.rollPhase + dt * speed);
          // Trigger soft viscoelastic landing bounce right as shoulders/back hit the floor!
          if (prevPhase < 0.84 && this.rollPhase >= 0.84) {
            this.landingVel -= 0.26 * soft;
          }
        } else {
          this.rollPhase = Math.max(0.0, this.rollPhase - dt * speed);
          if (prevPhase > 0.16 && this.rollPhase <= 0.16) {
            this.landingVel += 0.22 * soft;
          }
        }
      }

      // Asymmetric feline easing: gentle crouch anticipation -> smooth gravity flop -> soft settle
      const p = this.rollPhase;
      this.rollMix = smooth01(smooth01(p) * 0.45 + p * 0.55);

      // Integrate cushion landing bounce (damped plush soft-body jiggle!)
      this.landingVel = (this.landingVel - this.landingBounce * 145.0 * dt) * Math.exp(-8.5 * dt);
      this.landingBounce += this.landingVel * dt;

      if (this.pendingBloom && this.rollMix > 0.90) {
        this.pendingBloom = false;
        this.bloomTimer = Math.max(this.bloomTimer, this.pendingBloomDur || 3.2);
      }

      const P = this.pose();
      const isRolling = this.rollPhase > 0.02 && this.rollPhase < 0.98;

      // ---------- Shake ----------
      if (this.shakeTime >= 0) {
        this.shakeTime += dt;
        if (this.shakeTime > 0.9) this.shakeTime = -1;
      }

      // ---------- Hand kinematics ----------
      const wantHand = this.pointer.active || (this.pointer.hover && !this.pointer.isTouch);
      const H = this.hand;
      H.visible += ((wantHand ? 1 : 0) - H.visible) * Math.min(1, dt * (wantHand ? 12 : 6));
      const tx = wantHand ? this.pointer.x : H.x + 0.1;
      const ty = wantHand ? this.pointer.y : -0.75;
      const px = H.x, py = H.y;
      const follow = 1 - Math.exp(-(this.pointer.active ? 26 : 18) * dt);
      H.x += (tx - H.x) * follow;
      H.y += (ty - H.y) * follow;
      const ivx = (H.x - px) / dt, ivy = (H.y - py) / dt;
      H.smoothVx += (ivx - H.smoothVx) * Math.min(1, dt * 14);
      H.smoothVy += (ivy - H.smoothVy) * Math.min(1, dt * 14);
      H.speed = Math.hypot(H.smoothVx, H.smoothVy);
      const shoulderX = 0.42 + H.x * 0.3;
      const rawAng = Math.atan2(shoulderX - H.x, H.y + 0.95) * 0.75 - H.smoothVx * 0.04;
      H.angle += (clamp(rawAng, -0.2, 0.7) - H.angle) * Math.min(1, dt * 12);

      const hit = this.hitZone(H.x, H.y);
      const onCat = hit.zone !== 'none' && !isRolling;
      const engage = this.pointer.active ? 1 : (this.pointer.hover && !this.pointer.isTouch ? 0.35 : 0);
      H.pressure += ((onCat ? engage : 0) - H.pressure) * Math.min(1, dt * 15);
      H.zone = H.pressure > 0.08 ? hit.zone : 'none';

      // ---------- Bliss / purr ----------
      if (H.pressure > 0.08) {
        this.petEnergy = Math.min(1, this.petEnergy + dt * (0.35 + Math.min(1.5, H.speed) * 0.6) * H.pressure);
      } else {
        this.petEnergy = Math.max(0, this.petEnergy - dt * 0.15);
      }
      this.purrIntensity += ((0.2 + 0.8 * this.petEnergy) - this.purrIntensity) * Math.min(1, dt * 3);

      // ---------- Eyes: blink + bliss squint + natural cuddle-roll blink! ----------
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) { this.blinkTimer = 3 + Math.random() * 4.5; this.blinkPhase = 1; }
      if (this.blinkPhase > 0) this.blinkPhase = Math.max(0, this.blinkPhase - dt * 5);
      const blink = Math.sin(this.blinkPhase * Math.PI);
      const rollSquint = Math.sin(this.rollPhase * Math.PI) * 0.98; // Instinctive relaxed squint mid-roll!
      const squint = clamp(this.petEnergy * 1.1 - 0.15 + ((H.zone === 'head' || H.zone === 'chin') ? 0.45 : 0), 0, 1);
      this.eyeClose += (Math.max(blink, Math.max(squint, rollSquint)) - this.eyeClose) * Math.min(1, dt * 13);

      // ---------- Head nuzzle / chin lift ----------
      let tTilt = 0, tLift = 0;
      if (H.pressure > 0.02 && (H.zone === 'head' || H.zone === 'chin')) {
        const w = H.pressure;
        tTilt = clamp(-(H.x - P.head.c[0]) * 1.6 - H.smoothVx * 0.12, -0.2, 0.2) * w;
        if (H.zone === 'chin') tLift = 0.012 * w;
      }
      this.head.vTilt = (this.head.vTilt + (tTilt - this.head.tilt) * 40 * dt) * Math.exp(-8 * dt);
      this.head.tilt += this.head.vTilt * dt;
      this.head.vLift = (this.head.vLift + (tLift - this.head.lift) * 40 * dt) * Math.exp(-8 * dt);
      this.head.lift += this.head.vLift * dt;

      // ---------- Ears: twitch + flatten under hand ----------
      for (let e = 0; e < 2; e++) {
        const ear = this.ears[e];
        const base = P.ears[e].base;
        const side = base[0] < P.head.c[0] ? 1 : -1;
        ear.timer -= dt;
        if (ear.timer <= 0) { ear.timer = 3 + Math.random() * 6; ear.v += side * 1.6; }
        let target = 0;
        if (H.visible > 0.2 && !isRolling) {
          const d = Math.hypot(H.x - base[0], H.y - (base[1] + P.ears[e].r * 0.6));
          if (d < P.ears[e].r * 1.8) target = side * 0.32 * (1 - d / (P.ears[e].r * 1.8)) * Math.max(H.pressure, 0.4);
        }
        ear.v = (ear.v + (target - ear.ang) * 60 * dt) * Math.exp(-9 * dt);
        ear.ang += ear.v * dt;
      }

      // ---------- Tail: lazy wag + hand drag ----------
      {
        const T = this.tail;
        const wagAmp = 0.05 + this.petEnergy * 0.05;
        const wag = Math.sin(this.time * (1.3 + this.petEnergy)) * wagAmp;
        let tDrag = 0;
        if (H.zone === 'tail' && H.pressure > 0.05) {
          const b = P.tail.pts[0];
          const rx = H.x - b[0], ry = H.y - b[1];
          const r2 = Math.max(0.01, rx * rx + ry * ry);
          tDrag = clamp((rx * H.smoothVy - ry * H.smoothVx) / r2 * 0.06, -0.35, 0.35);
        }
        T.vDrag = (T.vDrag + (tDrag - T.drag) * 30 * dt) * Math.exp(-6 * dt);
        T.drag += T.vDrag * dt;
        T.v = (T.v + (wag - T.ang) * 20 * dt) * Math.exp(-5 * dt);
        T.ang += T.v * dt;
      }

      // ---------- Paw bloom (belly-up) + kneading ----------
      if (this.bloomTimer > 0) this.bloomTimer = Math.max(0, this.bloomTimer - dt);
      if (this._pokePaw) {
        this._pokePaw.t -= dt;
        if (this._pokePaw.t <= 0) this._pokePaw = null;
      }
      const autoBloom = this.rollMix > 0.85 && this.petEnergy > 0.75 && H.zone === 'body';
      if (autoBloom) this.bloomTimer = Math.max(this.bloomTimer, 0.6);
      const bloomOn = this.bloomTimer > 0 && this.rollMix > 0.75;
      for (let i = 0; i < 4; i++) {
        const phase = this.time * 4.2 + (i % 2 ? Math.PI : 0) + (i >= 2 ? 0.9 : 0);
        const kn = Math.max(0, Math.sin(phase));
        let target = bloomOn ? (0.55 + 0.45 * kn) : 0;
        if (this._pokePaw && this._pokePaw.idx === i && this.rollMix > 0.75) target = 1;
        this.pawBloom[i] += (target - this.pawBloom[i]) * Math.min(1, dt * 12);
        this.knead[i] = bloomOn ? kn : this.knead[i] * Math.exp(-6 * dt);
      }

      // ---------- Viscoelastic skin kernels ----------
      if (H.pressure > 0.05 && onCat) {
        let k = this.activeK >= 0 ? this.kelvin[this.activeK] : null;
        if (!k || Math.hypot(H.x - (k.cx + k.dx), H.y - (k.cy + k.dy)) > 0.05) {
          this.activeK = (this.activeK + 1) % NUM_KELVIN;
          k = this.kelvin[this.activeK];
          k.cx = H.x; k.cy = H.y; k.dx = 0; k.dy = 0; k.vx = 0; k.vy = 0;
          k.r = 0.075;
        }
        const maxStretch = 0.028 * soft;
        let gx = H.x - k.cx, gy = H.y - k.cy;
        const gl = Math.hypot(gx, gy);
        if (gl > maxStretch) { gx *= maxStretch / gl; gy *= maxStretch / gl; }
        k.vx += (gx * H.pressure - k.dx) * 220 * dt;
        k.vy += (gy * H.pressure - k.dy) * 220 * dt;
      } else {
        this.activeK = -1;
      }
      const kOmega = 150 / (0.5 + 0.5 * soft);
      const kDamp = Math.exp(-7.5 * dt);
      for (let i = 0; i < NUM_KELVIN; i++) {
        const k = this.kelvin[i];
        if (i !== this.activeK) {
          k.vx -= k.dx * kOmega * dt;
          k.vy -= k.dy * kOmega * dt;
        }
        k.vx *= kDamp; k.vy *= kDamp;
        k.dx += k.vx * dt; k.dy += k.vy * dt;
      }

      this._prepareFrame();
    }

    _prepareFrame() {
      const P = this.pose();
      const t = this.time;
      const breath = Math.sin(t * (2.1 - this.petEnergy * 0.3));
      let shakeEnv = 0;
      if (this.shakeTime >= 0) shakeEnv = Math.sin((this.shakeTime / 0.9) * Math.PI);

      const hd = this.hand;
      const ca = Math.cos(hd.angle), sa = Math.sin(hd.angle);
      const fOff = [
        [-0.058, 0.022, 0.018],
        [-0.036, 0.084, 0.017],
        [-0.011, 0.098, 0.018],
        [ 0.013, 0.090, 0.017],
        [ 0.034, 0.068, 0.015]
      ];
      for (let f = 0; f < 5; f++) {
        this.fingerBuf[f * 4 + 0] = hd.x + ca * fOff[f][0] - sa * fOff[f][1];
        this.fingerBuf[f * 4 + 1] = hd.y + sa * fOff[f][0] + ca * fOff[f][1];
        this.fingerBuf[f * 4 + 2] = fOff[f][2];
        this.fingerBuf[f * 4 + 3] = 1.0;
      }

      this._frame = {
        P,
        rollPhase: this.rollPhase,
        rollMix: this.rollMix,
        landingBounce: this.landingBounce,
        size: this.sizeScale,
        chonk: this.chonkScale,
        headTilt: this.head.tilt + (shakeEnv ? Math.sin(this.shakeTime * 46) * shakeEnv * 0.1 : 0),
        headLift: this.head.lift,
        breath: breath * 0.012 + Math.sin(t * 163.0) * 0.0012 * this.purrIntensity,
        earAng: [this.ears[0].ang, this.ears[1].ang],
        tailAng: this.tail.ang + this.tail.drag,
        knead: this.knead.slice(),
        shakeEnv,
        shakeT: this.shakeTime,
        press: hd.pressure * (this.pointer.active ? 1 : 0.3),
        hx: hd.x, hy: hd.y,
        kelvin: this.kelvin
      };
    }

    /**
     * Dual-Pose Staggered-Spine Correspondence Displacement!
     * Given a vertex's rest stage position in Sitting (sx0, sy0) and TPS-matched Belly-Up (sx1, sy1),
     * computes its live stage position (out[0], out[1]) and local blend weight out[2].
     */
    displaceDual(sx0, sy0, sx1, sy1, vTop, out) {
      const F = this._frame;
      const rp = F.rollPhase;

      // 1. Staggered Spine Wave ("头肩先倾倒 -> 胸腹跟进 -> 臀爪最后舒展")!
      let localT;
      if (rp <= 0.0001) {
        localT = 0.0;
      } else if (rp >= 0.9999) {
        localT = 1.0;
      } else {
        // Head (vTop ~ 0.15) leads by +0.11, Hips/Paws (vTop ~ 0.85) lag by -0.11!
        const spineLead = (0.50 - vTop) * 0.28;
        localT = smooth01(clamp(rp * 1.22 - 0.11 + spineLead, 0.0, 1.0));
      }

      // Base TPS-correspondence interpolated position (guarantees 100% unwarped endpoints at 0 and 1!)
      let x = sx0 + (sx1 - sx0) * localT;
      let y = sy0 + (sy1 - sy0) * localT;

      const edgeX = 0.5 * IMG_ASPECT - Math.abs(x);
      const edgeY = 0.5 - Math.abs(y);
      const borderPin = smooth01(Math.min(edgeX, edgeY) / 0.075);
      if (borderPin <= 0.0001) {
        out[0] = x;
        out[1] = y;
        out[2] = smooth01(F.rollMix);
        return;
      }

      const P = F.P;
      const head = P.head;
      const body = P.body;
      const dHead = Math.hypot((x - head.c[0]) / head.rx, (y - head.c[1]) / head.ry);
      const wHead = falloff(dHead, 0.85, 1.45);
      const dBody = Math.hypot((x - body.c[0]) / body.rx, (y - body.c[1]) / body.ry);
      const wCat = Math.max(wHead, falloff(dBody, 0.9, 1.42));

      let nx = x, ny = y;

      // 2. Natural Cuddle-Flop C-Arc & Playful Roll Tilt (NO horizontal pancake squashing!)
      const midArc = Math.sin(localT * Math.PI);
      if (midArc > 0.001 && wCat > 0.001) {
        // Gently dips down into a soft crouch & arcs slightly left onto its side as it rolls!
        nx -= 0.038 * midArc * wCat;
        ny -= 0.024 * midArc * wCat;
        // Soft playful ~11-degree side-roll curl around chest center
        const rollCurl = -0.19 * midArc * wCat;
        const cr = Math.cos(rollCurl), sr = Math.sin(rollCurl);
        const rx = nx - body.c[0], ry = ny - body.c[1];
        nx = body.c[0] + rx * cr - ry * sr;
        ny = body.c[1] + rx * sr + ry * cr;
      }

      // 3. Viscoelastic Cushion Landing Bounce (plush belly & paws settle softly on arrival!)
      if (Math.abs(F.landingBounce) > 1e-4 && wCat > 0.001) {
        ny += F.landingBounce * 0.28 * wCat;
        nx += (nx - body.c[0]) * (-F.landingBounce * 0.45) * wCat; // Poisson soft puff on landing!
      }

      // 4. Customization sliders (Chonk & Size)
      if (Math.abs(F.chonk - 1.0) > 0.002) {
        const wTorso = falloff(dBody, 0.75, 1.35) * (1.0 - wHead * 0.65);
        nx += (x - body.c[0]) * (F.chonk - 1.0) * 0.65 * wTorso;
      }
      if (Math.abs(F.size - 1.0) > 0.002) {
        nx += (x - body.c[0]) * (F.size - 1.0) * 0.75 * wCat;
        ny += (y - body.c[1]) * (F.size - 1.0) * 0.75 * wCat;
      }

      // 5. Breathing & Purr Micro-Vibration
      const ch = P.chest;
      const wCh = falloff(Math.hypot(x - ch.c[0], y - ch.c[1]), ch.r * 0.3, ch.r * 1.4) * (1 - wHead * 0.8);
      nx += (x - ch.c[0]) * F.breath * wCh;
      ny += (y - ch.c[1]) * F.breath * wCh;

      // 6. Kneading paws
      for (let i = 0; i < P.paws.length; i++) {
        if (F.knead[i] <= 0.001) continue;
        const pw = P.paws[i];
        const w = falloff(Math.hypot(x - pw.c[0], y - pw.c[1]), pw.r * 0.5, pw.r * 1.3);
        ny += F.knead[i] * 0.011 * w;
      }

      // 7. Ears twitch & fold
      for (let e = 0; e < 2; e++) {
        const a = F.earAng[e];
        if (Math.abs(a) < 1e-4) continue;
        const eb = P.ears[e];
        const w = falloff(Math.hypot(x - eb.base[0], y - (eb.base[1] + eb.r * 0.5)), eb.r * 0.55, eb.r * 1.15);
        if (w <= 0) continue;
        const ang = a * w;
        const rx = nx - eb.base[0], ry = ny - eb.base[1];
        const c = Math.cos(ang), s = Math.sin(ang);
        nx = eb.base[0] + rx * c - ry * s;
        ny = eb.base[1] + rx * s + ry * c;
      }

      // 8. Head nuzzle tilt & chin lift
      if (wHead > 0 && (Math.abs(F.headTilt) > 1e-4 || Math.abs(F.headLift) > 1e-4)) {
        const ang = F.headTilt * wHead;
        const rx = nx - P.neck[0], ry = ny - P.neck[1];
        const c = Math.cos(ang), s = Math.sin(ang);
        nx = P.neck[0] + rx * c - ry * s;
        ny = P.neck[1] + rx * s + ry * c + F.headLift * wHead;
      }

      // 9. Tail wag & drag (attenuated mid-roll)
      const poseSettled = 1.0 - midArc;
      if (poseSettled > 0.05) {
        const tp = P.tail.pts;
        let best = 1e9, bestT = 0, seg = 0;
        for (let i = 0; i < tp.length - 1; i++) {
          const r = distToSeg(x, y, tp[i][0], tp[i][1], tp[i + 1][0], tp[i + 1][1]);
          if (r.d < best) { best = r.d; bestT = r.t; seg = i; }
        }
        const w = falloff(best, P.tail.r * 0.8, P.tail.r * 1.6) * poseSettled;
        if (w > 0) {
          const along = (seg + bestT) / (tp.length - 1);
          const ang = F.tailAng * w * smooth01(along * 1.3);
          const b = tp[0];
          const rx = nx - b[0], ry = ny - b[1];
          const c = Math.cos(ang), s = Math.sin(ang);
          nx = b[0] + rx * c - ry * s;
          ny = b[1] + rx * s + ry * c;
        }
      }

      // 10. Viscoelastic skin pull & rebound kernels
      const K = F.kelvin;
      for (let i = 0; i < K.length; i++) {
        const k = K[i];
        if (Math.abs(k.dx) + Math.abs(k.dy) < 1e-5) continue;
        const rx = x - k.cx, ry = y - k.cy;
        const e2 = k.r * k.r;
        const q = e2 / (rx * rx + ry * ry + e2);
        const w = q * Math.sqrt(q) * wCat;
        nx += k.dx * w;
        ny += k.dy * w;
      }

      // 11. Palm pressure bulge
      if (F.press > 0.02) {
        const rx = x - F.hx, ry = y - F.hy;
        const g = Math.exp(-(rx * rx + ry * ry) / 0.0045);
        nx += rx * g * 0.22 * F.press * wCat;
        ny += ry * g * 0.22 * F.press * wCat;
      }

      // 12. Shimmy shake
      if (F.shakeEnv > 0) {
        nx += Math.sin(F.shakeT * 46 - y * 9) * F.shakeEnv * 0.012 * wCat;
      }

      out[0] = x + (nx - x) * borderPin;
      out[1] = y + (ny - y) * borderPin;
      out[2] = localT;
    }
  }

  global.CatPhysics = CatPhysics;
  global.CAT_IMG_ASPECT = IMG_ASPECT;
})(window);
