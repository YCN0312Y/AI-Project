import * as THREE from 'three';
import type { BridePalette } from '../../textures/brideTextures';
import { abs, cos, lerp, Parts, PI, Point, profile, sides, sin, smoothstep, surface, tau, thread } from './geometry';
import { buildCrown } from './crown';
import { buildFace } from './face';
export { eyeY } from './face';

// Head, hair and headdress share the costume's rest coordinates. Only the pivot
// is local to the neck, so the chin doesn't swing around the base of the collar.
export const pivotY = 1.528;

function hair(b: Parts, m: BridePalette) {
  // Scalp with a centre part, low at the temples and long at the nape.
  b.add(m.hair, surface(104, 18, (u, v) => {
    const a = (u - 0.5) * tau;
    const fringe = 1.687 - 0.035 * sin(a) ** 2 - 0.007 * Math.exp(-abs(a * 6))
      + 0.0013 * sin(31 * a);
    const y = lerp(1.754, lerp(1.37, fringe, smoothstep(cos(a), -0.12, 0.69)), v);
    const r = Math.sqrt(Math.max(0, 1 - (Math.max(0, y - 1.624) / 0.13) ** 2));
    const w = 0.094 * r + 0.013 * smoothstep(1.6 - y, 0, 0.15);
    return { p: [w * sin(a), y, 0.115 * r * cos(a) - 0.003], shade: 0.6 + 0.23 * sin(a * 31 + v * 3) };
  }, true));

  // Fine locks pinned under the crown. Separate curved strands stand clear
  // of the moving eyelids and sweep over the nose as the head turns.
  for (const i of [-1, 0, 1, 2]) {
    const dx = i * 0.0011;
    const sweep = i === -1 ? -0.004 : 0;
    const strand: Point[] = [
      [-0.014 + 3 * dx, 1.705, 0.092], [0.001 + dx + sweep, 1.669, 0.108],
      [0.008 + 2 * dx + sweep, 1.636, 0.11], [0.012 + dx, 1.614, 0.108],
      [0.009 + dx * 0.65, 1.593, 0.114], [0.002 - dx * 1.5, 1.577, 0.121],
      [-0.013 - dx, 1.558, 0.124], [-0.034 + 3 * dx, 1.541 - 0.01 * i, 0.108],
      [-0.049 + dx, 1.514, 0.084],
    ];
    const length = [7, 9, 8, 5][i + 1];
    b.add(m.hair, thread(strand.slice(0, length), i === 0 ? 0.0011 : 0.00041, 0.00007, 36, 4));
  }
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = 0.04 + 0.004 * sin(2 * i + s);
      b.add(m.hair, thread([
        [s * 0.011, 1.696, 0.1], [s * (0.021 + 0.004 * i), 1.654, 0.102],
        [s * (x + 0.009), 1.613, 0.091], [s * (0.053 + 0.001 * i), 1.577, 0.089],
        [s * (x + 0.016 + 0.006 * sin(i)), 1.534, 0.077],
        [s * (x + 0.015), 1.475 + 0.017 * i, 0.064],
      ], i % 2 ? 0.00052 : 0.00086, 0.00008, 25, 4));
    }
    // Curved locks with ridged strand highlights, tapering into separated ends.
    function lock(knots: Point[], width: number, tilt: number, phase: number) {
      const line = new THREE.CatmullRomCurve3(knots.map(([x, y, z]) => new THREE.Vector3(s * x, y, z)));
      b.add(m.hair, surface(9, 20, (u, v) => {
        const p = line.getPoint(v);
        const taper = (1 - v ** 2) ** 0.78;
        const w = (2 * u - 1) * width * taper;
        const bulge = width * 0.46 * sin(u * PI) * taper;
        const angle = tilt + 0.24 * sin(v * 5 + phase);
        return {
          p: [p.x + s * (w * cos(angle) + bulge * sin(angle)), p.y, p.z - w * sin(angle) + bulge * cos(angle)],
          shade: (1.05 + 0.6 * sin(u * 27 + phase) + 0.3 * sin(u * 15)) * (0.77 + 0.31 * sin(v * 17)),
        };
      }));
    }
    lock([[0.019, 1.709, 0.091], [0.061, 1.658, 0.083], [0.081, 1.585, 0.047],
      [0.077, 1.466, 0.072], [0.094, 1.336, 0.12], [0.103, 1.285, 0.134], [0.087, 1.198 + 0.026 * s, 0.148]], 0.02, 0.49, s);
    lock([[0.076, 1.676, 0.04], [0.092, 1.543, 0.01], [0.09, 1.423, 0.051],
      [0.111, 1.333, 0.105], [0.115, 1.285, 0.115]], 0.032, 1.06, 1);
    lock([[0.068, 1.71, -0.023], [0.089, 1.53, -0.061], [0.096, 1.448, -0.08],
      [0.083, 1.34, -0.112], [0.057, 1.22, -0.122]], 0.053, 2.4, 3);
    for (let i = 0; i < 10; i++) {
      const dx = (i - 3) * 0.0033;
      const wave = sin(i * 9 + s) * 0.014;
      const path: Point[] = [
        [0.006 + 0.003 * i, 1.707, 0.097], [0.039 + dx, 1.665, 0.098],
        [0.066 + dx, 1.606 + wave, 0.075 - dx], [0.072 + dx, 1.524, 0.061 - dx],
        [0.076 + dx + wave, 1.443, 0.084], [0.087 + wave + dx, 1.35, 0.123],
        [0.089 + dx - wave, 1.285, 0.142], [0.082 + dx + 1.5 * wave, 1.215 + wave * 4.5, 0.15],
      ];
      b.add(m.hair, thread(path.slice(0, i === 0 ? 4 : 8).map(([x,y,z]) => [s * x, y, z]),
        i % 3 ? 0.0013 : 0.0034, 0.00018, 21, 4));
    }
  }
}

function veil() {
  const shape = [
    // v, height, lateral radius, depth, z offset
    [0, 1.763, 0.001, 0.001, -0.018], [0.04, 1.76, 0.049, 0.064, -0.018],
    [0.10, 1.735, 0.083, 0.101, -0.016], [0.18, 1.684, 0.114, 0.126, -0.015],
    [0.29, 1.613, 0.121, 0.14, -0.013], [0.46, 1.508, 0.143, 0.154, -0.011],
    [0.64, 1.408, 0.197, 0.164, -0.009], [0.8, 1.31, 0.228, 0.175, -0.006],
    [1, 1.176, 0.265, 0.187, -0.005],
  ];
  return surface(84, 22, (u, v) => {
    const h = 2 * u - 1;
    const a = PI + h * (2.14 + 0.1 * v);
    const fold = (sin(39 * h + v * 1.5) + 0.46 * cos(68 * h - 2 * v)) * smoothstep(v, 0.03, 1);
    const fray = 0.006 * sin(65 * h) + 0.007 * cos(39 * h) + 0.004 * sin(114 * h);
    const t = v - v ** 3 * (0.33 * abs(h) ** 0.67 + fray);
    const r = 0.014 * fold;
    const edge = smoothstep(v, 0.86, 1);
    return {
      p: [(profile(shape, t, 2) + r) * sin(a), profile(shape, t, 1) + edge * fray,
        profile(shape, t, 4) + (profile(shape, t, 3) + r) * cos(a)],
      uv: [0.52 + 0.47 * u, 0.99 - 0.97 * v],
      shade: (0.89 + 0.21 * fold) * (1 - 0.62 * edge) * (abs(h) > 0.98 ? 0.67 : 1),
    };
  });
}

export function buildPortrait(root: THREE.Group, m: BridePalette) {
  const joint = new THREE.Group();
  joint.position.y = pivotY;
  root.add(joint);
  const rest = new THREE.Group();
  rest.position.y = -pivotY;
  joint.add(rest);
  const b = new Parts();
  const face = buildFace(rest, m);
  const [left, right] = buildCrown(rest, b, m);
  b.attach(rest);

  // The crown pins the upper fabric. Below the jaw the weight transfers to
  // the shoulders, so a sudden head tilt doesn't swing the hem through the chest.
  const pin = new THREE.Bone(), drape = new THREE.Bone();
  drape.position.y = pivotY;
  joint.add(pin);
  root.add(drape);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([drape, pin]);
  hair(b, m);
  b.add(m.veil, veil());
  b.attach(root, (geo, mat) => {
    const pos = geo.attributes.position;
    const indices = new Uint16Array(pos.count * 4);
    const weights = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const t = smoothstep(pos.getY(i), 1.39, 1.565);
      indices[4 * i + 1] = 1;
      weights[4 * i] = 1 - t;
      weights[4 * i + 1] = t;
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.bind(skeleton);
    return mesh;
  });
  return { joint, drape, left, right, face };
}
