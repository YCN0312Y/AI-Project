// Pure simulation for the XiaoJiShi 3D Arcade Claw Machine stall ("抓娃娃").
// Features: 18 plushies, probabilistic Crowned Golden Goose spawns (25%), realistic grab difficulty,
// and per-toy 3D cradle hangDrop / gripJaw geometry so big toys never clip through the claw prongs or cable.
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;

  const PACKS = Object.freeze([1, 5]);
  const PRICES = Object.freeze({ 1: 5, 5: 20 });
  const cost = count => PRICES[count] ?? null;

  const BOUNDS = Object.freeze({ minX: -1.65, maxX: 1.65, minZ: -1.15, maxZ: 1.05 });
  const CHUTE = Object.freeze({ x: -1.48, z: 0.92 });
  const CEIL_Y = 2.62;
  const DROP_Y = 0.80;
  const MOVE_SPEED = 1.95;
  const CROWN_SPAWN_CHANCE = 0.25; // 25% chance per showcase/restock (NOT guaranteed every 5元 play!)

  // hangDrop keeps head & ears cleanly BELOW clawHub; gripJaw keeps curved prongs OUTSIDE torso radius (zero clipping!)
  const PLUSH_TYPES = Object.freeze([
    Object.freeze({ kind: 'whiteGoose', name: '小白鹅',   value: 8,  radius: 0.32, weight: 1.02, hangDrop: 0.82, gripJaw: 0.32 }),
    Object.freeze({ kind: 'grayGoose',  name: '灰大鹅',   value: 8,  radius: 0.32, weight: 1.04, hangDrop: 0.82, gripJaw: 0.32 }),
    Object.freeze({ kind: 'pinkBear',   name: '草莓小熊', value: 8,  radius: 0.34, weight: 1.12, hangDrop: 0.94, gripJaw: 0.44 }),
    Object.freeze({ kind: 'creamBunny', name: '奶油小兔', value: 10, radius: 0.33, weight: 1.06, hangDrop: 1.10, gripJaw: 0.38 }),
    Object.freeze({ kind: 'luckyCat',   name: '招财橘猫', value: 12, radius: 0.35, weight: 1.18, hangDrop: 0.94, gripJaw: 0.44 }),
    Object.freeze({ kind: 'crownGoose', name: '皇冠金鹅', value: 25, radius: 0.34, weight: 1.38, hangDrop: 0.88, gripJaw: 0.34 })
  ]);

  const TYPE_MAP = Object.fromEntries(PLUSH_TYPES.map(t => [t.kind, t]));
  const REGULAR_KINDS = Object.freeze(['whiteGoose', 'grayGoose', 'pinkBear', 'creamBunny', 'luckyCat']);

  // 18 plushy pile positions arranged cleanly across front/mid/back rows (avoiding the left-front drop chute!)
  const PILE_SLOTS = Object.freeze([
    // Front row (z ~ 0.62..0.85, x >= -0.62 so chute stays unobstructed)
    [-0.56, 0.72], [0.06, 0.78], [0.68, 0.72], [1.34, 0.74],
    // Front-mid row (z ~ 0.14..0.34)
    [-0.78, 0.16], [-0.14, 0.24], [0.48, 0.22], [1.08, 0.26], [1.56, 0.16],
    // Back-mid row (z ~ -0.34..-0.48)
    [-1.44, -0.32], [-0.84, -0.40], [-0.22, -0.36], [0.40, -0.42], [1.02, -0.36], [1.54, -0.44],
    // Back row (z ~ -0.92..-1.02)
    [-1.32, -0.94], [-0.46, -0.96], [0.42, -0.96], [1.28, -0.94]
  ].slice(0, 18));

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

    makePlush(kind, x, y, z, state = 'pile') {
      const spec = TYPE_MAP[kind];
      return {
        id: this.nextId++,
        kind: spec.kind,
        name: spec.name,
        value: spec.value,
        radius: spec.radius,
        weight: spec.weight,
        hangDrop: spec.hangDrop,
        gripJaw: spec.gripJaw,
        x, y, z,
        yaw: (this.random() - 0.5) * 1.15,
        tiltX: 0,
        tiltZ: 0,
        vy: 0,
        state
      };
    }

    populatePlushies() {
      // Roll probabilistic Crowned Golden Goose spawn (25% chance — NOT guaranteed every 5元 play!)
      const spawnCrown = this.random() < CROWN_SPAWN_CHANCE;
      const crownSlot = spawnCrown ? Math.floor(this.random() * 8) + 4 : -1; // mid rows so it feels special
      const baseCycle = [
        'pinkBear', 'whiteGoose', 'creamBunny', 'luckyCat', 'grayGoose',
        'whiteGoose', 'pinkBear', 'luckyCat', 'creamBunny', 'grayGoose',
        'pinkBear', 'whiteGoose', 'creamBunny', 'luckyCat', 'grayGoose',
        'creamBunny', 'pinkBear', 'whiteGoose'
      ];
      this.plushies = PILE_SLOTS.map(([sx, sz], i) => {
        const kind = i === crownSlot ? 'crownGoose' : baseCycle[i % baseCycle.length];
        return this.makePlush(
          kind,
          clamp(sx + (this.random() - 0.5) * 0.10, -1.56, 1.62),
          0,
          clamp(sz + (this.random() - 0.5) * 0.08, -1.06, 0.86),
          'pile'
        );
      });
    }

    restockIfLow() {
      const active = this.plushies.filter(p => p.state === 'pile');
      if (active.length >= 13) return;
      const hasCrown = active.some(p => p.kind === 'crownGoose');
      const kind = !hasCrown && this.random() < CROWN_SPAWN_CHANCE
        ? 'crownGoose'
        : REGULAR_KINDS[Math.floor(this.random() * REGULAR_KINDS.length)];
      // Find a clean spot away from chute and not stacked directly inside another plushie
      let x = mix(-0.7, 1.45, this.random());
      let z = mix(-0.95, 0.62, this.random());
      if (x < -0.82 && z > 0.30) x = mix(0.0, 1.4, this.random());
      this.plushies.push(this.makePlush(kind, x, 0.45, z, 'falling'));
    }

    drop(onEvent) {
      if (!this.purchased || this.phase !== 'aiming' || this.plays <= 0 || this.done) return false;
      this.plushies = this.plushies.filter(p => p.state !== 'tray');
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
      // Tighter real-arcade alignment tolerance & lowered solid-hold probability
      const grabRange = best ? best.radius + 0.14 : 0;
      if (!best || bestDist > grabRange) return null;

      const norm = bestDist / grabRange; // 0 = dead center, 1 = outer rim
      const holdChance = clamp((0.56 - norm * 0.46) / best.weight, 0.08, 0.48);
      const roll = this.random();
      this.held = best;
      best.state = 'held';
      best.tiltX = (this.claw.z - best.z) * 0.38;
      best.tiltZ = (best.x - this.claw.x) * 0.38;

      if (roll <= holdChance) {
        this.slipY = Infinity; // Solid cradle all the way to the chute!
      } else {
        // Dramatic mid-lift slip!
        this.slipY = 1.45 + this.random() * 0.92;
      }
      return best;
    }

    step(dt, input = null, onEvent = null) {
      if (this.done) return;
      const stepDt = clamp(dt, 0, 0.08);
      this.time += stepDt;
      const c = this.claw;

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
          const slide = clamp(-p.y / 1.21, 0, 1);
          p.z = CHUTE.z + 0.63 * slide;
          p.tiltX = 0.13 * slide;
          p.tiltZ = -0.17 * slide;
          p.yaw *= 1 - slide;
          if (p.y <= -1.21) {
            p.y = -1.21;
            p.vy = 1.02;
            p.state = 'tray';
          }
        } else if (p.state === 'tray' && (p.y > -1.21 || p.vy > 0)) {
          p.vy -= 10 * stepDt;
          p.y = Math.max(-1.21, p.y + p.vy * stepDt);
        }
      }

      if (this.phase === 'aiming') {
        const ix = clamp(input?.x || 0, -1, 1);
        const iz = clamp(input?.z || 0, -1, 1);
        const len = Math.hypot(ix, iz);
        const mx = len > 1 ? ix / len : ix;
        const mz = len > 1 ? iz / len : iz;
        c.x = clamp(c.x + mx * MOVE_SPEED * stepDt, BOUNDS.minX, BOUNDS.maxX);
        c.z = clamp(c.z + mz * MOVE_SPEED * stepDt, BOUNDS.minZ, BOUNDS.maxZ);
        c.y = mix(c.y, CEIL_Y, Math.min(1, stepDt * 10));
        c.jaw = mix(c.jaw, 0.28, Math.min(1, stepDt * 8));
        c.swayX = mix(c.swayX, -mx * 0.14, Math.min(1, stepDt * 9));
        c.swayZ = mix(c.swayZ, mz * 0.14, Math.min(1, stepDt * 9));
        return;
      }

      c.swayX = mix(c.swayX, 0, Math.min(1, stepDt * 7));
      c.swayZ = mix(c.swayZ, 0, Math.min(1, stepDt * 7));

      if (this.phase === 'dropping') {
        c.jaw = mix(c.jaw, 1.0, Math.min(1, stepDt * 10));
        c.y = Math.max(DROP_Y, c.y - 2.65 * stepDt);
        if (c.y <= DROP_Y + 0.005) {
          this.phase = 'closing';
          this.phaseTimer = 0;
          this.evaluateGrab();
          onEvent?.('grab', { held: this.held });
        }
      } else if (this.phase === 'closing') {
        this.phaseTimer += stepDt;
        const targetJaw = this.held ? this.held.gripJaw : 0.08;
        c.jaw = mix(c.jaw, targetJaw, Math.min(1, stepDt * 12));
        if (this.held) {
          this.held.x = mix(this.held.x, c.x, Math.min(1, stepDt * 10));
          this.held.z = mix(this.held.z, c.z, Math.min(1, stepDt * 10));
          this.held.y = Math.max(0, c.y - this.held.hangDrop);
        }
        if (this.phaseTimer >= 0.34) {
          this.phase = 'lifting';
          this.phaseTimer = 0;
        }
      } else if (this.phase === 'lifting') {
        c.y = Math.min(CEIL_Y, c.y + 1.85 * stepDt);
        if (this.held) {
          c.jaw = mix(c.jaw, this.held.gripJaw, Math.min(1, stepDt * 10));
          this.held.x = c.x;
          this.held.z = c.z;
          this.held.y = Math.max(0, c.y - this.held.hangDrop);
          if (Number.isFinite(this.slipY)) {
            this.held.tiltZ = Math.sin(this.time * 24) * 0.22;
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
            prize.x = CHUTE.x; prize.z = CHUTE.z;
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
          this.held.y = Math.max(0, c.y - this.held.hangDrop);
        }
      } else if (this.phase === 'releasing') {
        this.phaseTimer += stepDt;
        c.jaw = mix(c.jaw, 0.95, Math.min(1, stepDt * 12));
        const hasPrize = this.plushies.some(p => p.state === 'chute' || p.state === 'tray');
        if (this.phaseTimer >= (hasPrize ? (this.plays ? 1.05 : 1.8) : 0.52)) {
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

  const api = {
    ClawMachine, PACKS, PRICES, PLUSH_TYPES, BOUNDS, CHUTE,
    CEIL_Y, DROP_Y, CROWN_SPAWN_CHANCE, cost
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.ClawGame = api;
})(globalThis);
