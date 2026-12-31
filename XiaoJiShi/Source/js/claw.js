// Pure simulation for the XiaoJiShi 3D Arcade Claw Machine stall ("抓娃娃").
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;

  const PACKS = Object.freeze([1, 5]);
  const PRICES = Object.freeze({ 1: 5, 5: 20 });
  const cost = count => PRICES[count] ?? null;

  const BOUNDS = Object.freeze({ minX: -1.65, maxX: 1.65, minZ: -1.15, maxZ: 1.05 });
  const CHUTE = Object.freeze({ x: -1.48, z: 0.92 });
  const CEIL_Y = 2.45;
  const MOVE_SPEED = 1.95;

  const PLUSH_TYPES = Object.freeze([
    Object.freeze({ kind: 'whiteGoose', name: '小白鹅', value: 8, radius: 0.34, weight: 1.0 }),
    Object.freeze({ kind: 'grayGoose', name: '灰大鹅', value: 8, radius: 0.34, weight: 1.0 }),
    Object.freeze({ kind: 'pinkBear', name: '草莓小熊', value: 8, radius: 0.35, weight: 1.05 }),
    Object.freeze({ kind: 'creamBunny', name: '奶油小兔', value: 10, radius: 0.34, weight: 0.95 }),
    Object.freeze({ kind: 'luckyCat', name: '招财橘猫', value: 12, radius: 0.36, weight: 1.1 }),
    Object.freeze({ kind: 'crownGoose', name: '皇冠金鹅', value: 25, radius: 0.36, weight: 1.25 })
  ]);

  const TYPE_MAP = Object.fromEntries(PLUSH_TYPES.map(t => [t.kind, t]));

  class ClawMachine {
    constructor(random = Math.random) {
      this.random = random;
      this.reset();
    }

    newPack(plays = 1) {
      if (!PACKS.includes(plays)) throw new RangeError('Invalid claw pack');
      return {
        total: plays,
        spent: cost(plays),
        lastPack: plays,
        plays,
        score: 0,
        caught: 0,
        catches: []
      };
    }

    snapshot() {
      const { total, spent, lastPack, plays, score, caught, catches } = this;
      return { total, spent, lastPack, plays, score, caught, catches };
    }

    reset(pack = null) {
      this.time = 0;
      this.purchased = Boolean(pack);
      Object.assign(this, pack ? { ...pack, catches: [...(pack.catches || [])] } : {
        total: 1, spent: 0, lastPack: 1, plays: 0, score: 0, caught: 0, catches: []
      });
      this.phase = this.purchased && this.plays > 0 ? 'aiming' : 'ready';
      this.phaseTimer = 0;
      this.done = false;
      this.claw = { x: 0, y: CEIL_Y, z: 0, jaw: 0.25, swayX: 0, swayZ: 0 };
      this.held = null;
      this.slipY = Infinity;
      this.nextId = 1;
      this.plushies = [];
      this.populatePlushies();
    }

    populatePlushies() {
      const slots = [
        [-0.35, 0.55], [0.52, 0.62], [1.28, 0.48],
        [-1.12, -0.08], [-0.22, -0.02], [0.68, -0.06], [1.34, -0.22],
        [-1.18, -0.78], [-0.36, -0.82], [0.46, -0.84], [1.24, -0.82]
      ];
      const kinds = [
        'whiteGoose', 'pinkBear', 'creamBunny',
        'luckyCat', 'crownGoose', 'whiteGoose', 'grayGoose',
        'pinkBear', 'creamBunny', 'luckyCat', 'grayGoose'
      ];
      this.plushies = slots.map(([sx, sz], i) => {
        const spec = TYPE_MAP[kinds[i % kinds.length]];
        return {
          id: this.nextId++,
          kind: spec.kind,
          name: spec.name,
          value: spec.value,
          radius: spec.radius,
          weight: spec.weight,
          x: sx + (this.random() - 0.5) * 0.12,
          y: 0,
          z: sz + (this.random() - 0.5) * 0.10,
          yaw: (this.random() - 0.5) * 1.1,
          tiltX: 0,
          tiltZ: 0,
          vy: 0,
          state: 'pile' // 'pile' | 'held' | 'falling' | 'chute' | 'removed'
        };
      });
    }

    restockIfLow() {
      const active = this.plushies.filter(p => p.state === 'pile');
      if (active.length >= 7) return;
      const hasCrown = active.some(p => p.kind === 'crownGoose');
      const candidates = ['whiteGoose', 'grayGoose', 'pinkBear', 'creamBunny', 'luckyCat'];
      const kind = !hasCrown && this.random() < 0.35
        ? 'crownGoose'
        : candidates[Math.floor(this.random() * candidates.length)];
      const spec = TYPE_MAP[kind];
      // Find a clear spot away from chute
      const x = mix(-0.8, 1.3, this.random());
      const z = mix(-0.85, 0.55, this.random());
      this.plushies.push({
        id: this.nextId++,
        kind: spec.kind,
        name: spec.name,
        value: spec.value,
        radius: spec.radius,
        weight: spec.weight,
        x, y: 0.4, z,
        yaw: (this.random() - 0.5) * 1.2,
        tiltX: 0, tiltZ: 0, vy: 0,
        state: 'falling'
      });
    }

    drop(onEvent) {
      if (!this.purchased || this.phase !== 'aiming' || this.plays <= 0 || this.done) return false;
      this.plays--;
      this.phase = 'dropping';
      this.phaseTimer = 0;
      this.held = null;
      this.slipY = Infinity;
      onEvent?.('drop');
      return true;
    }

    evaluateGrab() {
      let best = null, bestDist = Infinity;
      for (const p of this.plushies) {
        if (p.state !== 'pile') continue;
        const d = Math.hypot(p.x - this.claw.x, p.z - this.claw.z);
        if (d < bestDist) { bestDist = d; best = p; }
      }
      if (!best || bestDist > best.radius + 0.24) return null;

      // Center precision determines grab strength!
      const norm = bestDist / (best.radius + 0.24); // 0 = dead center, 1 = far edge
      const holdChance = clamp((0.90 - norm * 0.58) / best.weight, 0.12, 0.88);
      const roll = this.random();
      this.held = best;
      best.state = 'held';
      best.tiltX = (this.claw.z - best.z) * 0.7;
      best.tiltZ = (best.x - this.claw.x) * 0.7;

      if (roll <= holdChance) {
        this.slipY = Infinity; // Solid grab all the way to the prize chute!
      } else {
        // Dramatic mid-lift slip!
        this.slipY = 1.15 + this.random() * 0.95;
      }
      return best;
    }

    step(dt, input = null, onEvent = null) {
      if (this.done) return;
      const stepDt = clamp(dt, 0, 0.08);
      this.time += stepDt;
      const c = this.claw;

      // Update any falling plushies settling back onto the floor or dropping down the chute
      for (const p of this.plushies) {
        if (p.state === 'falling') {
          p.vy -= 9.5 * stepDt;
          p.y += p.vy * stepDt;
          if (p.y <= 0) {
            p.y = 0; p.vy = 0; p.tiltX *= 0.4; p.tiltZ *= 0.4; p.state = 'pile';
          }
        } else if (p.state === 'chute') {
          p.vy -= 11.5 * stepDt;
          p.y += p.vy * stepDt;
          if (p.y < -0.9) p.state = 'removed';
        }
      }
      this.plushies = this.plushies.filter(p => p.state !== 'removed');

      if (this.phase === 'aiming') {
        const ix = clamp(input?.x || 0, -1, 1);
        const iz = clamp(input?.z || 0, -1, 1);
        const len = Math.hypot(ix, iz);
        const mx = len > 1 ? ix / len : ix;
        const mz = len > 1 ? iz / len : iz;
        c.x = clamp(c.x + mx * MOVE_SPEED * stepDt, BOUNDS.minX, BOUNDS.maxX);
        c.z = clamp(c.z + mz * MOVE_SPEED * stepDt, BOUNDS.minZ, BOUNDS.maxZ);
        c.y = mix(c.y, CEIL_Y, Math.min(1, stepDt * 10));
        c.jaw = mix(c.jaw, 0.25, Math.min(1, stepDt * 8));
        c.swayX = mix(c.swayX, -mx * 0.14, Math.min(1, stepDt * 9));
        c.swayZ = mix(c.swayZ, mz * 0.14, Math.min(1, stepDt * 9));
        return;
      }

      c.swayX = mix(c.swayX, 0, Math.min(1, stepDt * 7));
      c.swayZ = mix(c.swayZ, 0, Math.min(1, stepDt * 7));

      if (this.phase === 'dropping') {
        c.jaw = mix(c.jaw, 1.0, Math.min(1, stepDt * 10));
        c.y = Math.max(0.56, c.y - 2.65 * stepDt);
        if (c.y <= 0.565) {
          this.phase = 'closing';
          this.phaseTimer = 0;
          this.evaluateGrab();
          onEvent?.('grab', { held: this.held });
        }
      } else if (this.phase === 'closing') {
        this.phaseTimer += stepDt;
        c.jaw = mix(c.jaw, this.held ? 0.22 : 0.06, Math.min(1, stepDt * 12));
        if (this.held) {
          this.held.x = mix(this.held.x, c.x, Math.min(1, stepDt * 10));
          this.held.z = mix(this.held.z, c.z, Math.min(1, stepDt * 10));
          this.held.y = Math.max(0, c.y - 0.52);
        }
        if (this.phaseTimer >= 0.34) {
          this.phase = 'lifting';
          this.phaseTimer = 0;
        }
      } else if (this.phase === 'lifting') {
        c.y = Math.min(CEIL_Y, c.y + 1.85 * stepDt);
        if (this.held) {
          this.held.x = c.x;
          this.held.z = c.z;
          this.held.y = Math.max(0, c.y - 0.50);
          if (Number.isFinite(this.slipY)) {
            this.held.tiltZ = Math.sin(this.time * 24) * 0.24;
          }
          if (c.y >= this.slipY) {
            const slipped = this.held;
            slipped.state = 'falling';
            slipped.vy = -0.3;
            this.held = null;
            this.slipY = Infinity;
            onEvent?.('slip', { plush: slipped });
          }
        }
        if (c.y >= CEIL_Y - 0.01) {
          this.phase = 'carrying';
          this.phaseTimer = 0;
        }
      } else if (this.phase === 'carrying') {
        const dx = CHUTE.x - c.x, dz = CHUTE.z - c.z;
        const dist = Math.hypot(dx, dz);
        const step = 2.35 * stepDt;
        if (dist <= step) {
          c.x = CHUTE.x; c.z = CHUTE.z;
          this.phase = 'releasing';
          this.phaseTimer = 0;
          if (this.held) {
            const prize = this.held;
            prize.state = 'chute';
            prize.vy = -0.6;
            this.held = null;
            this.score += prize.value;
            this.caught++;
            this.catches.push(prize.name);
            onEvent?.('catch', { plush: prize });
          } else {
            onEvent?.('empty');
          }
        } else {
          c.x += (dx / dist) * step;
          c.z += (dz / dist) * step;
        }
        if (this.held) {
          this.held.x = c.x;
          this.held.z = c.z;
          this.held.y = c.y - 0.50;
        }
      } else if (this.phase === 'releasing') {
        this.phaseTimer += stepDt;
        c.jaw = mix(c.jaw, 0.95, Math.min(1, stepDt * 12));
        if (this.phaseTimer >= 0.52) {
          this.restockIfLow();
          if (this.plays > 0) {
            this.phase = 'aiming';
            onEvent?.('next');
          } else {
            this.done = true;
            this.phase = 'done';
            onEvent?.('done');
          }
        }
      }
    }
  }

  const api = { ClawMachine, PACKS, PRICES, PLUSH_TYPES, BOUNDS, CHUTE, CEIL_Y, cost };
  if (typeof module !== 'undefined') module.exports = api;
  else root.ClawGame = api;
})(globalThis);
