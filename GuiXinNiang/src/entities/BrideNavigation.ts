import type { AABB } from '../types';

type Point = { x: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

// Clip the whole movement segment against each rectangle. Checking just the
// endpoint would miss a thin wall or a diagonal cut across a door jamb.
function clear(a: Point, b: Point, boxes: AABB[]): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (const box of boxes) {
    if (Math.max(a.x, b.x) < box.minX || Math.min(a.x, b.x) > box.maxX ||
        Math.max(a.z, b.z) < box.minZ || Math.min(a.z, b.z) > box.maxZ) continue;
    let enter = 0, exit = 1;
    if (dx !== 0) {
      const t1 = (box.minX - a.x) / dx, t2 = (box.maxX - a.x) / dx;
      enter = Math.max(enter, Math.min(t1, t2));
      exit = Math.min(exit, Math.max(t1, t2));
    }
    if (dz !== 0) {
      const t1 = (box.minZ - a.z) / dz, t2 = (box.maxZ - a.z) / dz;
      enter = Math.max(enter, Math.min(t1, t2));
      exit = Math.min(exit, Math.max(t1, t2));
    }
    if (enter <= exit) return false;
  }
  return true;
}

/** The mansion is static apart from its passable doors. Connect visible
 * corners once so all AI states can route through the same actual openings. */
export class BrideNavigation {
  private readonly padded: AABB[];
  private readonly corners: Point[] = [];
  private readonly costs: number[][];
  private readonly toGoal: Float64Array;

  constructor(private readonly obstacles: AABB[]) {
    const r = 0.33; // Just inside the player's 0.34 m collision clearance.
    this.padded = obstacles.map(b => ({
      minX: b.minX - r, maxX: b.maxX + r, minZ: b.minZ - r, maxZ: b.maxZ + r,
    }));
    // Aim slightly wide on turns to leave room for her forward-reaching hands.
    const turnMargin = 0.14;
    for (const b of this.padded) {
      for (const x of [b.minX - turnMargin, b.maxX + turnMargin]) {
        for (const z of [b.minZ - turnMargin, b.maxZ + turnMargin]) {
          const p = { x, z };
          if (clear(p, p, this.padded)) this.corners.push(p);
        }
      }
    }
    const n = this.corners.length;
    this.toGoal = new Float64Array(n);
    this.costs = this.corners.map(a => this.corners.map(b =>
      clear(a, b, this.padded) ? distance(a, b) : Infinity
    ));
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        if (this.costs[i][k] === Infinity) continue;
        for (let j = 0; j < n; j++) {
          this.costs[i][j] = Math.min(this.costs[i][j], this.costs[i][k] + this.costs[k][j]);
        }
      }
    }
  }

  // Vision and grabs use the real surfaces, without the extra walking clearance.
  public hasSight(a: Point, b: Point): boolean {
    return clear(a, b, this.obstacles);
  }

  public next(from: Point, goal: Point): Point | null {
    if (clear(from, goal, this.padded)) return goal;
    for (let i = 0; i < this.corners.length; i++) {
      const p = this.corners[i];
      this.toGoal[i] = clear(p, goal, this.padded) ? distance(p, goal) : Infinity;
    }

    let next: Point | null = null, best = Infinity;
    for (let i = 0; i < this.corners.length; i++) {
      const p = this.corners[i];
      const first = distance(from, p);
      if (first < 1e-6 || first >= best || !clear(from, p, this.padded)) continue;
      for (let j = 0; j < this.corners.length; j++) {
        const total = first + this.costs[i][j] + this.toGoal[j];
        if (total < best) {
          best = total;
          next = p;
        }
      }
    }
    return next;
  }

  // Measure the evacuation head start along a walkable path into the backyard.
  public pointAlong(from: Point, goal: Point, remaining: number): Point {
    let p = from;
    for (let i = 0; i <= this.corners.length; i++) {
      const next = this.next(p, goal);
      if (!next) break;
      const length = distance(p, next);
      if (length > remaining) {
        const t = remaining / length;
        return { x: p.x + (next.x - p.x) * t, z: p.z + (next.z - p.z) * t };
      }
      if (next === goal) return goal;
      remaining -= length;
      p = next;
    }
    return p;
  }
}
