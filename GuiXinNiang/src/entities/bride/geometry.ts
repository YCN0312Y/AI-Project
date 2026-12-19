import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Point = [number, number, number];
export type Side = -1 | 1;
export const sides = [-1, 1] as const;
export const { sin, cos, abs, PI } = Math;
export const { lerp, smoothstep, clamp } = THREE.MathUtils;
export const tau = PI * 2;

// Row profiles are in metres, ordered by increasing height or distance.
export function profile(rows: number[][], y: number, col: number): number {
  const i = rows.findIndex(row => y <= row[0]);
  if (i < 0) return rows[rows.length - 1][col];
  if (!i) return rows[0][col];
  const a = rows[i - 1], b = rows[i];
  return lerp(a[col], b[col], (y - a[0]) / (b[0] - a[0]));
}

type Sample = {
  p: Point;
  uv?: [number, number];
  shade?: number | Point;
};

// u runs clockwise from the back around +Z, v down the garment.
// Duplicated UV seam vertices share their normals on closed sections.
export function surface(cols: number, rows: number, sample: (u: number, v: number) => Sample, closed = false) {
  const xyz: number[] = [], uv: number[] = [], color: number[] = [], faces: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows;
      const s = sample(u, v);
      xyz.push(...s.p);
      uv.push(...(s.uv ?? [u, 1 - v]));
      const shade = s.shade ?? 1;
      if (typeof shade === 'number') color.push(shade, shade, shade);
      else color.push(...shade);
      if (j < rows && i < cols) {
        const a = j * (cols + 1) + i, b = a + cols + 1;
        faces.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  if (closed) {
    const n = geo.attributes.normal;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < n.count; i += cols + 1) {
      a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, i + cols)).normalize();
      n.setXYZ(i, a.x, a.y, a.z);
      n.setXYZ(i + cols, a.x, a.y, a.z);
    }
  }
  return geo;
}

export function bead([x, y, z]: Point, rx: number, ry = rx, rz = rx, tilt = 0, segments = 6) {
  return new THREE.SphereGeometry(1, segments, Math.max(4, segments / 2))
    .scale(rx, ry, rz).rotateZ(tilt).translate(x, y, z);
}

export function thread(path: Point[], radius: number, endRadius = radius, steps = path.length * 2, sides = 5) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, steps, radius, sides);
  if (endRadius !== radius) {
    const { position: p, normal: n, uv } = geo.attributes;
    const point = new THREE.Vector3(), dir = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i)
        .addScaledVector(dir.fromBufferAttribute(n, i), (endRadius - radius) * uv.getX(i));
      p.setXYZ(i, point.x, point.y, point.z);
    }
  }
  return geo;
}

// Batch static details per joint, so beads and individual locks don't each cost a draw call.
export class Parts {
  private readonly batches = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(mat: THREE.Material, geo: THREE.BufferGeometry) {
    if (!this.batches.has(mat)) this.batches.set(mat, []);
    this.batches.get(mat)!.push(geo);
  }

  attach(parent: THREE.Object3D, createMesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(geo, mat)) {
    this.build((geo, mat) => parent.add(createMesh(geo, mat)));
  }

  build(emit: (geo: THREE.BufferGeometry, mat: THREE.Material) => void) {
    for (const [mat, batch] of this.batches) {
      for (const geo of batch) {
        if (mat.vertexColors && !geo.hasAttribute('color')) {
          geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
        }
      }
      const merged = batch.length === 1 ? batch[0] : mergeGeometries(batch);
      emit(merged, mat);
    }
    this.batches.clear();
  }
}
