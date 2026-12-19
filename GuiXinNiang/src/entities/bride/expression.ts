import { MathUtils } from 'three';
import type { buildFace } from './face';

export type Expression = 'idle' | 'listen' | 'hunt' | 'chase' | 'caught';
const { damp, lerp, smoothstep } = MathUtils;
const { sin } = Math;

// The eyes find the target before the smile catches up. Keep these clocks
// separate from navigation and cloth so a locked close-up can still emote.
export class BrideExpression {
  private time = 0;
  private blinkAt = 1.42;
  private smile = 0;
  private jaw = 0;
  private brow = 0;
  private lids = 0;
  private smirk = 0;
  private x = 0;
  private y = 0;

  constructor(private readonly face: ReturnType<typeof buildFace>) {}

  still(grinning: boolean): void {
    this.time = 0;
    this.blinkAt = 1.42;
    this.smile = grinning ? 1 : 0;
    this.lids = grinning ? -0.2 : 0;
    this.jaw = this.brow = this.smirk = this.x = this.y = 0;
    this.face.pose(this.smile, 0, this.lids, 0, 0, 0, 0);
  }

  // Gaze offsets are in atlas pixels. Negative lids widen the eyes.
  update(dt: number, mood: Expression, lookX: number, lookY: number, voice: number, closeTime = 0) {
    this.time += dt;
    const t = this.time;
    const caught = mood === 'caught';
    const chasing = mood === 'chase';
    const listening = mood === 'listen';
    const fixed = caught || chasing || mood === 'hunt';
    const breath = sin(2.75 * t + 0.63 * sin(t * 1.38));
    const bite = smoothstep(closeTime, 0.16, 0.36) * (1 - smoothstep(closeTime, 0.49, 0.8));

    // Long stares punctuated by a short blink with a slower release.
    const elapsed = t - this.blinkAt;
    if (elapsed >= 0.29) this.blinkAt = t + 3.4 + 1.25 * sin(t * 1.76);
    const blink = caught ? 0 : smoothstep(elapsed, 0, 0.082) * (1 - smoothstep(elapsed, 0.11, 0.28));
    const glance = Math.tanh(7 * sin(t * 2.13 + 0.7 * sin(1.2 * t))) * sin(t * 1.27);
    this.x = damp(this.x, lookX + (fixed ? 1.4 : 17) * glance, 26, dt);
    this.y = damp(this.y, lookY + (fixed ? 0.7 : 3.3) * sin(1.84 * t), 18, dt);
    const lid = caught ? -0.34 + bite * 0.22 : fixed ? -0.24 + voice * 0.4
      : listening ? 0.33 + breath * 0.08 : 0.08 + breath * 0.06;
    this.lids = damp(this.lids, lid, 12, dt);
    const brow = caught ? 0.52 - bite : listening ? 0.53 : fixed ? -0.46 + 0.72 * voice : 0.06 + 0.42 * voice;
    this.brow = damp(this.brow, brow + breath * 0.12, 7, dt);

    const smile = caught ? 1 : chasing ? 0.85 + 0.15 * voice + 0.06 * breath
      : fixed ? 0.56 : listening ? 0.19 : 0;
    const grinStart = Math.max(0, smile - this.smile);
    this.smirk = damp(this.smirk, grinStart + 0.21 * sin(2.24 * t) + (listening ? 0.45 : 0), 9, dt);
    this.smile = damp(this.smile, Math.min(1, smile), caught ? 11 : chasing ? 3.5 : 2.5, dt);
    const jaw = caught ? 0.09 + 0.86 * bite : chasing ? 0.065 + 0.72 * voice
      : fixed ? 0.065 : 0.014 + 0.55 * voice;
    this.jaw = damp(this.jaw, jaw + 0.025 * breath, voice > this.jaw ? 29 : 15, dt);
    this.face.pose(this.smile, Math.max(0, this.jaw), lerp(this.lids, 1, blink),
      this.brow, this.smirk, this.x, this.y);
  }
}
