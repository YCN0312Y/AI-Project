// Pure physics & game-state engine for 「弹弹珠」 (Street-Fair Marble Pinball).
// Rules:
//   - 5 元 per launch (buy 1 / 5 / 10 / 20 marbles at 5 元 each).
//   - 4 multiplier modes:
//       1倍: 5 random lit holes out of 10 -> landing in a lit hole pays 5 元
//       2倍: 3 random lit holes out of 10 -> landing in a lit hole pays 20 元
//       5倍: 1 random lit hole  out of 10 -> landing in a lit hole pays 50 元
//      10倍: single light stepping sequentially left-to-right (1 -> 2 -> ... -> 10 -> 1) -> pays 100 元
//   - Every launch enters the peg board cleanly (no fake "free rollback / try again").
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const PI = Math.PI;

  const SHOT_PRICE = 5;
  const PACKS = Object.freeze([1, 5, 10, 20]); // 5元 / 25元 / 50元 / 100元
  const SLOTS = 10;
  const SEQ_INTERVAL = 0.20; // 10倍 sequential single light steps left-to-right every 0.20s

  const BALL_R = 2.35;
  const CHUTE_WALL_X = 87;
  const CHUTE_X = 91.5;
  const CHUTE_REST_Y = 101.5;
  const CHUTE_TOP_Y = 33.5;
  const BOARD_W = 100;
  const BOARD_H = 118;
  const ARCH_CX = 50;
  const ARCH_CY = 50;
  const ARCH_R = 46;
  const SLOT_TOP_Y = 99.5;
  const SLOT_SETTLE_Y = 108.2;
  const PLAY_LEFT = 4;
  const PLAY_RIGHT = CHUTE_WALL_X;
  const SLOT_W = (PLAY_RIGHT - PLAY_LEFT) / SLOTS;

  const MODES = Object.freeze([
    Object.freeze({ id: 'x1',  mult: 1,  label: '1倍',  litCount: 5, prize: 5,   sequential: false, color: '#ff4848', shortDesc: '随机5灯 · 奖5元' }),
    Object.freeze({ id: 'x2',  mult: 2,  label: '2倍',  litCount: 3, prize: 20,  sequential: false, color: '#ff8a18', shortDesc: '随机3灯 · 奖20元' }),
    Object.freeze({ id: 'x5',  mult: 5,  label: '5倍',  litCount: 1, prize: 50,  sequential: false, color: '#d946ff', shortDesc: '随机1灯 · 奖50元' }),
    Object.freeze({ id: 'x10', mult: 10, label: '10倍', litCount: 1, prize: 100, sequential: true,  color: '#00d2ff', shortDesc: '顺序单灯 · 奖100元' })
  ]);

  const PEG_COLORS = ['#ff4b5c', '#ffd93d', '#3bf56c', '#38d9ff', '#ff7ae5', '#ff9234'];

  function packCost(count) {
    if (!PACKS.includes(count)) throw new RangeError('Invalid pinball pack: ' + count);
    return count * SHOT_PRICE;
  }

  function buildPegs() {
    const pegs = [];
    const rows = [
      { y: 24.5, xs: [23, 35, 47, 59, 71] },
      { y: 35.5, xs: [7.6, 17.5, 29.0, 40.5, 52.0, 63.5, 75.5] },
      { y: 47.0, xs: [12.5, 23.5, 68.5, 79.5] },
      { y: 59.0, xs: [7.4, 17.5, 28.5, 39.5, 50.5, 61.5, 72.5, 82.0] },
      { y: 72.5, xs: [12.0, 22.5, 33.0, 43.5, 54.5, 65.5, 76.5] },
      { y: 85.5, xs: [7.6, 17.5, 27.5, 38.0, 48.5, 59.0, 69.5, 80.5] }
    ];
    let idx = 0;
    for (const row of rows) {
      for (const x of row.xs) {
        pegs.push({ id: idx, x, y: row.y, r: 1.55, color: PEG_COLORS[idx % PEG_COLORS.length], flash: 0 });
        idx++;
      }
    }
    return pegs;
  }

  const BONE = Object.freeze({
    ax: 38.5, ay: 50.8,
    bx: 52.5, by: 45.2,
    endR: 3.35,
    barR: 2.05
  });

  function buildArchLights() {
    const lights = [];
    const count = 20;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const a = PI + 0.08 - t * (PI + 0.14);
      lights.push({
        x: ARCH_CX + Math.cos(a) * (ARCH_R + 1.6),
        y: ARCH_CY - Math.sin(a) * (ARCH_R + 1.6),
        color: PEG_COLORS[i % PEG_COLORS.length]
      });
    }
    return lights;
  }

  const ARCH_LIGHTS = Object.freeze(buildArchLights());

  function slotCenterX(slotIndex) {
    return PLAY_LEFT + (slotIndex + 0.5) * SLOT_W;
  }

  class PinballGame {
    constructor(random = Math.random) {
      this.random = random;
      this.pegs = buildPegs();
      this.boneFlash = 0;
      this.resetAll();
    }

    resetAll() {
      this.marbles = 0;
      this.cost = 0;
      this.won = 0;
      this.shots = 0;
      this.modeIndex = 0; // default 1倍 (随机5灯 · 奖5元)
      this.seqIndex = 0;
      this.seqTimer = 0;
      this.litArray = this.rollRandomLit(0);
      this.ball = null;
      this.phase = 'idle'; // 'idle' | 'charging' | 'flying'
      this.pull = 0;
      this.lastOutcome = null;
      this.celebrate = 0;
      this.clock = 0;
      for (const peg of this.pegs) peg.flash = 0;
      this.boneFlash = 0;
    }

    get mode() {
      return MODES[this.modeIndex];
    }

    get litSlots() {
      if (this.mode.sequential) return new Set([this.seqIndex]);
      return new Set(this.litArray);
    }

    isSlotLit(idx) {
      if (this.mode.sequential) return idx === this.seqIndex;
      return this.litArray.includes(idx);
    }

    rollRandomLit(modeIndex = this.modeIndex) {
      const mode = MODES[clamp(modeIndex | 0, 0, MODES.length - 1)];
      if (mode.sequential) return [this.seqIndex];
      const pool = Array.from({ length: SLOTS }, (_, i) => i);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      return pool.slice(0, mode.litCount).sort((a, b) => a - b);
    }

    addPack(count) {
      const spent = packCost(count);
      this.marbles += count;
      this.cost += spent;
      return this.serialize();
    }

    selectMode(index) {
      if (this.phase === 'flying') return false;
      const next = ((index % MODES.length) + MODES.length) % MODES.length;
      this.modeIndex = next;
      if (MODES[next].sequential) {
        this.seqIndex = 0;
        this.seqTimer = 0;
        this.litArray = [0];
      } else {
        this.litArray = this.rollRandomLit(next);
      }
      return true;
    }

    cycleMode() {
      return this.selectMode(this.modeIndex + 1);
    }

    shuffleLights() {
      if (this.phase === 'flying' || this.mode.sequential) return false;
      this.litArray = this.rollRandomLit(this.modeIndex);
      return true;
    }

    setPull(amount) {
      if (this.marbles <= 0 || this.phase === 'flying') return false;
      this.pull = clamp(Number(amount) || 0, 0, 1);
      this.phase = this.pull > 0.01 ? 'charging' : 'idle';
      return true;
    }

    // Launch the marble cleanly over the top arch into the peg playfield (every pull scores cleanly; no free rollback!).
    launch(powerOverride = null) {
      if (this.marbles <= 0 || this.phase === 'flying') return null;
      const power = clamp(powerOverride === null ? this.pull : Number(powerOverride) || 0, 0, 1);
      this.pull = 0;
      if (power < 0.04) {
        this.phase = 'idle';
        return null;
      }

      // Calibrated speed range: even gentle pulls clear the top arch onto right-side pegs;
      // medium pulls drop center; full pulls whip all the way across the upper-left curve!
      const jitter = (this.random() - 0.5) * 10;
      const speed = 166 + power * 108 + jitter;
      const marbleHue = Math.floor(this.random() * 6);
      this.ball = {
        x: CHUTE_X,
        y: CHUTE_REST_Y - 0.5,
        vx: 0,
        vy: -speed,
        inField: false,
        stuckTime: 0,
        hue: marbleHue,
        trail: [],
        power
      };
      this.phase = 'flying';
      this.lastOutcome = null;
      return { power, speed };
    }

    serialize() {
      if (this.marbles <= 0 && this.phase !== 'flying') return null;
      return {
        marbles: this.marbles,
        cost: this.cost,
        won: this.won,
        shots: this.shots,
        modeIndex: this.modeIndex,
        litArray: this.litArray.slice(),
        seqIndex: this.seqIndex
      };
    }

    restore(saved) {
      this.resetAll();
      if (!saved || !Number.isSafeInteger(saved.marbles) || saved.marbles <= 0) return false;
      this.marbles = saved.marbles;
      this.cost = Number.isSafeInteger(saved.cost) && saved.cost >= 0 ? saved.cost : saved.marbles * SHOT_PRICE;
      this.won = Number.isSafeInteger(saved.won) && saved.won >= 0 ? saved.won : 0;
      this.shots = Number.isSafeInteger(saved.shots) && saved.shots >= 0 ? saved.shots : 0;
      this.modeIndex = clamp(saved.modeIndex | 0, 0, MODES.length - 1);
      this.seqIndex = clamp(saved.seqIndex | 0, 0, SLOTS - 1);
      if (this.mode.sequential) {
        this.litArray = [this.seqIndex];
      } else if (Array.isArray(saved.litArray) && saved.litArray.length === this.mode.litCount &&
                 new Set(saved.litArray).size===this.mode.litCount && saved.litArray.every(n => Number.isInteger(n) && n >= 0 && n < SLOTS)) {
        this.litArray = saved.litArray.slice();
      } else {
        this.litArray = this.rollRandomLit(this.modeIndex);
      }
      return true;
    }

    step(dt, onEvent = null) {
      dt = Math.min(Math.max(dt, 0), 0.05);
      this.clock += dt;

      // 10倍 mode: single light steps strictly left-to-right (1 -> 2 -> 3 -> ... -> 10 -> 1)!
      if (this.mode.sequential) {
        this.seqTimer += dt;
        while (this.seqTimer >= SEQ_INTERVAL) {
          this.seqTimer -= SEQ_INTERVAL;
          this.seqIndex = (this.seqIndex + 1) % SLOTS;
          this.litArray = [this.seqIndex];
          onEvent?.('seqStep', { slot: this.seqIndex });
        }
      }

      if (this.celebrate > 0) this.celebrate = Math.max(0, this.celebrate - dt);
      if (this.boneFlash > 0) this.boneFlash = Math.max(0, this.boneFlash - dt * 3.8);
      for (const peg of this.pegs) {
        if (peg.flash > 0) peg.flash = Math.max(0, peg.flash - dt * 4.2);
      }

      if (this.phase !== 'flying' || !this.ball) return;

      const SUBSTEPS = 5;
      const h = dt / SUBSTEPS;
      const GRAVITY = 132;
      const b = this.ball;

      for (let s = 0; s < SUBSTEPS; s++) {
        if (this.phase !== 'flying') break;

        b.vy += GRAVITY * h;
        b.vx *= (1 - 0.05 * h);
        b.vy *= (1 - 0.05 * h);
        b.x += b.vx * h;
        b.y += b.vy * h;

        // 1. Semicircular top arch collision
        if (b.y < ARCH_CY) {
          const dx = b.x - ARCH_CX;
          const dy = b.y - ARCH_CY;
          const dist = Math.hypot(dx, dy);
          const maxDist = ARCH_R - BALL_R;
          if (dist > maxDist && dist > 1e-6) {
            const nx = dx / dist;
            const ny = dy / dist;
            b.x = ARCH_CX + nx * maxDist;
            b.y = ARCH_CY + ny * maxDist;
            const vn = b.vx * nx + b.vy * ny;
            if (vn > 0) {
              const rest = b.inField ? 0.55 : 0.14;
              b.vx -= (1 + rest) * vn * nx;
              b.vy -= (1 + rest) * vn * ny;
              const tx = -ny, ty = nx;
              const vt = b.vx * tx + b.vy * ty;
              b.vx -= vt * 0.01 * tx;
              b.vy -= vt * 0.01 * ty;
            }
          }
        }

        // 2. Left & right outer walls
        if (b.y >= ARCH_CY) {
          if (b.x - BALL_R < PLAY_LEFT) {
            b.x = PLAY_LEFT + BALL_R;
            if (b.vx < 0) b.vx = -b.vx * 0.65;
          }
          if (b.x + BALL_R > ARCH_CX + ARCH_R) {
            b.x = ARCH_CX + ARCH_R - BALL_R;
            if (b.vx > 0) b.vx = -b.vx * 0.45;
          }
        }

        // Detect entry from right chute into peg field
        if (!b.inField && b.x < CHUTE_WALL_X - BALL_R - 0.8) {
          b.inField = true;
          b.vx += (this.random() - 0.5) * 9;
          onEvent?.('enterField', { x: b.x, y: b.y });
        }

        // 3. Chute divider rail & one-way flapper once inside playfield
        if (b.inField) {
          if (b.x + BALL_R > CHUTE_WALL_X && b.y > 16) {
            b.x = CHUTE_WALL_X - BALL_R;
            if (b.vx > 0) b.vx = -b.vx * 0.64;
          }
        } else {
          if (b.y >= CHUTE_TOP_Y) {
            if (b.x - BALL_R < CHUTE_WALL_X) {
              b.x = CHUTE_WALL_X + BALL_R;
              if (b.vx < 0) b.vx = -b.vx * 0.3;
            }
          } else {
            this.collideCircle(b, CHUTE_WALL_X, CHUTE_TOP_Y, 0.9, 0.55);
          }
          // Safety booster if extreme jitter ever slows a ball in the chute
          if (b.vy > 0 && b.y > 42) {
            b.vy = -175;
          }
        }

        // 4. Pegs, center bone bumper, and 10 slot dividers
        if (b.inField) {
          for (const peg of this.pegs) {
            const impact = this.collideCircle(b, peg.x, peg.y, peg.r, 0.66);
            if (impact > 4) {
              peg.flash = 1;
              b.vx += (this.random() - 0.5) * 5.2;
              onEvent?.('peg', { x: peg.x, y: peg.y, impact, color: peg.color });
            }
          }

          const hitA = this.collideCircle(b, BONE.ax, BONE.ay, BONE.endR, 0.84, 14);
          const hitB = this.collideCircle(b, BONE.bx, BONE.by, BONE.endR, 0.84, 14);
          const hitBar = this.collideSegment(b, BONE.ax, BONE.ay, BONE.bx, BONE.by, BONE.barR, 0.84, 12);
          const boneImpact = Math.max(hitA, hitB, hitBar);
          if (boneImpact > 4) {
            this.boneFlash = 1;
            onEvent?.('bumper', { x: b.x, y: b.y, impact: boneImpact });
          }

          if (b.y + BALL_R >= SLOT_TOP_Y - 1) {
            for (let i = 1; i < SLOTS; i++) {
              const dxWall = PLAY_LEFT + i * SLOT_W;
              const capHit = this.collideCircle(b, dxWall, SLOT_TOP_Y, 0.48, 0.52);
              if (capHit > 5) onEvent?.('peg', { x: dxWall, y: SLOT_TOP_Y, impact: capHit * 0.7, color: '#ffe066' });
              if (b.y > SLOT_TOP_Y) {
                const dist = Math.abs(b.x - dxWall);
                if (dist < BALL_R + 0.32) {
                  const sign = b.x < dxWall ? -1 : 1;
                  b.x = dxWall + sign * (BALL_R + 0.32);
                  if (b.vx * sign < 0) b.vx = -b.vx * 0.42;
                }
              }
            }
          }

          const spd = Math.hypot(b.vx, b.vy);
          if (spd < 4.5 && b.y < SLOT_TOP_Y + 2) {
            b.stuckTime += h;
            if (b.stuckTime > 0.25) {
              b.vx += (this.random() < 0.5 ? -1 : 1) * 14;
              b.vy -= 8;
              b.stuckTime = 0;
            }
          } else {
            b.stuckTime = 0;
          }

          if (b.y >= SLOT_SETTLE_Y) {
            const slot = clamp(Math.floor((b.x - PLAY_LEFT) / SLOT_W), 0, SLOTS - 1);
            this.resolveLanding(slot, onEvent);
            return;
          }
        }
      }

      if (this.ball) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 9) b.trail.shift();
      }
    }

    collideCircle(b, cx, cy, cr, restitution, boost = 0) {
      const dx = b.x - cx;
      const dy = b.y - cy;
      const minD = BALL_R + cr;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) return 0;
      const d = Math.sqrt(d2) || 1e-4;
      const nx = dx / d;
      const ny = dy / d;
      b.x = cx + nx * minD;
      b.y = cy + ny * minD;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + restitution) * vn * nx;
        b.vy -= (1 + restitution) * vn * ny;
        if (boost > 0) {
          b.vx += nx * boost;
          b.vy += ny * boost;
        }
        return -vn;
      }
      return 0;
    }

    collideSegment(b, ax, ay, bx, by, r, restitution, boost = 0) {
      const abx = bx - ax, aby = by - ay;
      const len2 = abx * abx + aby * aby || 1;
      const t = clamp(((b.x - ax) * abx + (b.y - ay) * aby) / len2, 0, 1);
      return this.collideCircle(b, ax + abx * t, ay + aby * t, r, restitution, boost);
    }

    resolveLanding(slot, onEvent) {
      const hitLit = this.isSlotLit(slot);
      const prize = hitLit ? this.mode.prize : 0;

      // Consume 1 marble; cash prize goes directly to the player's wallet!
      this.marbles = Math.max(0, this.marbles - 1);
      this.shots += 1;
      if (prize > 0) {
        this.won += prize;
        this.celebrate = prize >= 50 ? 2.6 : 1.7;
      }

      const outcome = {
        kind: hitLit ? (prize >= 50 ? 'jackpot' : 'win') : 'miss',
        slot,
        slotNumber: slot + 1,
        lit: hitLit,
        mult: this.mode.mult,
        prize,
        marbles: this.marbles,
        won: this.won,
        modeLabel: this.mode.label
      };
      this.lastOutcome = outcome;
      this.ball = null;
      this.phase = 'idle';

      // Refresh random target lights for next shot (10倍 keeps running sequentially left-to-right)
      if (!this.mode.sequential) {
        this.litArray = this.rollRandomLit(this.modeIndex);
      }
      onEvent?.('land', outcome);
    }
  }

  const api = {
    PinballGame,
    SHOT_PRICE,
    PACKS,
    packCost,
    MODES,
    SLOTS,
    SEQ_INTERVAL,
    BALL_R,
    BOARD_W,
    BOARD_H,
    ARCH_CX,
    ARCH_CY,
    ARCH_R,
    ARCH_LIGHTS,
    CHUTE_WALL_X,
    CHUTE_X,
    CHUTE_REST_Y,
    CHUTE_TOP_Y,
    SLOT_TOP_Y,
    SLOT_SETTLE_Y,
    PLAY_LEFT,
    PLAY_RIGHT,
    SLOT_W,
    BONE,
    slotCenterX
  };

  if (typeof module !== 'undefined') module.exports = api;
  else root.PinballGame = api;
})(globalThis);
