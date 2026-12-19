import * as THREE from 'three';
import type { BridePalette } from '../../textures/brideTextures';
import {
  abs, bead, cos, lerp, Parts, PI, Point, profile, Side, sides, sin, smoothstep, surface, tau, thread,
} from './geometry';

// The right half of the silk atlas carries scattered peonies. Keep the borders
// inside the panel so mipmaps don't pull in the phoenix on the left.
export function flowers(u: number, v: number): [number, number] {
  return [0.515 + 0.47 * u, 0.99 - 0.98 * v];
}

const chest = [
  // y, half-width, front depth, back depth
  [1.075, 0.128, 0.094, 0.092], [1.137, 0.13, 0.103, 0.094],
  [1.19, 0.146, 0.129, 0.101], [1.25, 0.158, 0.148, 0.107],
  [1.29, 0.165, 0.145, 0.111], [1.35, 0.182, 0.117, 0.105],
  [1.386, 0.181, 0.095, 0.091], [1.424, 0.135, 0.076, 0.079],
  [1.464, 0.06, 0.05, 0.06], [1.475, 0.048, 0.045, 0.05],
];

function front(x: number, y: number) {
  const c = Math.sqrt(Math.max(0, 1 - (x / profile(chest, y, 1)) ** 2));
  return profile(chest, y, 2) * c + 0.006 * sin(21 * x) ** 2 * smoothstep(y, 1.12, 1.24) * (1 - smoothstep(y, 1.28, 1.39));
}

function jacket(b: Parts, m: BridePalette) {
  for (const side of sides) {
    b.add(m.silk, surface(34, 23, (u, v) => {
      const a = (u - 0.5) * PI + (side < 0 ? PI : 0), y = lerp(1.475, 1.075, v);
      const fold = sin(16 * a + sin(y * 18) + 10 * y) * sin(PI * v);
      const x = profile(chest, y, 1) * sin(a);
      const z = side === 1 ? front(x, y) : cos(a) * profile(chest, y, 3);
      return {
        p: [x, y, z + 0.002 * fold], uv: flowers(u, v * 0.67),
        shade: (0.94 + 0.18 * fold) * (0.62 + 0.38 * smoothstep(v, 0.1, 0.43)) * (1 - 0.5 * smoothstep(v, 0.76, 0.95)),
      };
    }));
  }

  // Continue the neck down inside the crossed lapels with a single skin surface.
  b.add(m.skin, surface(36, 21, (u, v) => {
    const a = (u - 0.5) * tau, y = lerp(1.564, 1.389, v);
    const t = smoothstep(1.5 - y, 0, 0.039);
    const x = (0.042 + 0.005 * t) * sin(a);
    const z = lerp(0.004 + 0.042 * cos(a), front(x, y) + 0.0039 - 0.004 * sin(a) ** 2,
      t * smoothstep(cos(a), -0.05, 0.62));
    const shade = (0.18 + 0.43 * smoothstep(v, 0.37, 0.82)) * (0.72 + 0.28 * cos(a));
    return { p: [x, y, z], shade };
  }, true));

  // Each strip follows the same bust profile as the jacket. The upper diagonal
  // continues past the crossing and disappears under the belt.
  for (const side of sides) {
    const top = side > 0;
    function lapel(from: number, to: number, rise: number, mat: THREE.Material) {
      b.add(mat, surface(3, 24, (u, v) => {
        const y = lerp(1.471, top ? 1.109 : 1.333, v);
        const t = (1.471 - y) / 0.362;
        const d = lerp(from, to, u);
        const x = side * (0.049 - 0.141 * t ** 1.13 + d * Math.min(1, 0.45 + t * 5));
        const z = front(x, y) + rise + (top ? 0.006 : 0) + 0.009 * (1 - smoothstep(t, 0, 0.25));
        return { p: [x, y, z], uv: flowers(0.34 + u * 0.115, v * 0.59), shade: 0.88 + 0.16 * sin(PI * u) };
      }));
    }
    lapel(-0.027, 0.029, 0.005, m.ink);
    lapel(-0.024, -0.012, 0.0065, m.lining);
    lapel(-0.012, 0.025, 0.0075, m.sash);
    for (const edge of [-0.012, 0.023]) lapel(edge, edge + 0.0026, 0.009, m.gold);
  }
}

function skirt(b: Parts, m: BridePalette) {
  // Different hems on the inner pleated skirt, side gores and pointed over-panels.
  for (const layer of ['lining', 'gore', 'panel']) {
    const inner = layer === 'lining', panel = layer === 'panel';
    for (const side of sides) {
      const offset = (side === 1 ? 0 : PI) + (panel ? 0 : PI / 2);
      function sample(u: number, v: number): { p: Point; uv: [number, number]; shade: Point } {
        const h = 2 * u - 1;
        const arc = inner ? PI / 2 : panel ? lerp(0.595, 0.443, v) : lerp(1.28, 1.19, v);
        const a = offset + h * arc;
        const fray = sin(51 * a) * 0.008 + sin(19 * a) * 0.011 + sin(97 * a) * 0.007;
        const hem = inner ? 0.113 + fray : panel ? 0.251 + 0.064 * abs(h) : 0.336 + fray;
        const y = lerp(1.094, hem, v);
        const t = (1.094 - y) / 0.97;
        const pleat = sin(17 * a + 1.5 * sin(a * 4) + 0.6 * t) + 0.46 * cos(29 * a - t) + 0.25 * sin(37 * a);
        const wave = panel ? 0.23 * pleat : pleat;
        const flare = t ** 0.75;
        const drape = (inner ? -0.02 : panel ? 0.019 : 0) * smoothstep(t, 0, 0.23);
        const f = drape + wave * (0.003 + 0.009 * flare);
        const rx = 0.129 + 0.148 * flare + f, rz = 0.093 + 0.112 * flare + f;
        const dirt = smoothstep(v + 0.047 * sin(24 * a) + 0.022 * cos(53 * a), inner ? 0.72 : panel ? 0.94 : 0.83, 1.04);
        const seam = panel ? 0.92 + 0.08 * cos(h * 9) : 1 - 0.48 * smoothstep(abs(h), 0.82, 0.98);
        const light = (inner ? 0.43 : panel ? 1.25 : 1) * (0.91 + 0.27 * wave) * seam * (0.58 + 0.42 * smoothstep(v, 0.05, 0.22));
        return {
          p: [rx * sin(a), y, rz * cos(a)],
          uv: panel ? [0.006 + u * 0.488, 0.996 - 0.99 * v] : flowers(u, v),
          shade: [light * (1 - 0.78 * dirt), 1.36 * light * (1 - 0.28 * dirt), 1.48 * light * (1 - 0.18 * dirt)],
        };
      }
      b.add(m.silk, surface(panel ? 22 : 70, 16, sample));
      if (panel) {
        // Piped edging gives the embroidered panel its own shadow line.
        for (const u of [0, 1]) {
          const points = Array.from({ length: 13 }, (_, i) => sample(u, i / 12).p);
          b.add(m.ink, thread(points, 0.004, 0.004, 16));
          b.add(m.bronze, thread(points.map(([x,y,z]) => [x, y, z + side * 0.004]), 0.0015, 0.0015, 16));
        }
        const bottom = Array.from({ length: 13 }, (_, i) => sample(i / 12, 1).p);
        b.add(m.ink, thread(bottom, 0.005, 0.005, 18));
      } else {
        // Narrow pieces of unravelled hem catch the light from the side.
        for (let i = 1; i < 14; i++) {
          const a = i / 14;
          b.add(m.sash, surface(2, 3, (u, v) => {
            const [x, y, z] = sample(a + (u - 0.5) * 0.023 * (1 - v), 1).p;
            return { p: [x + 0.005 * sin(i) * v, y + 0.014 - v * (0.026 + 0.024 * cos(i * 13) ** 4), z],
              shade: 0.42, uv: flowers(a, v) };
          }));
        }
      }
    }
  }
}

function belt(b: Parts, m: BridePalette) {
  for (const [mid, half, tilt, extra] of [[1.085, 0.053, 0, 0], [1.095, 0.017, 0.014, 0.004], [1.068, 0.014, -0.01, 0.008]]) {
    for (const trim of [false, true]) {
      b.add(trim ? m.bronze : m.sash, surface(36, trim ? 1 : 5, (u, v) => {
        const a = (u - 0.5) * tau, t = trim ? v * (0.003 / half) : v;
        const y = mid + (1 - 2 * t) * half + tilt * sin(a) + 0.004 * cos(3 * a);
        const f = 0.004 * sin(t * PI) + 0.11 * abs(1.085 - y) + extra + (trim ? 0.002 : 0);
        return {
          p: [(0.14 + f) * sin(a), y, (0.119 + f) * cos(a)],
          uv: flowers(u, 0.58 + t * 0.19), shade: 0.52 + 0.44 * sin(PI * t),
        };
      }, true));
    }
  }
  b.add(m.sash, bead([-0.068, 1.087, 0.13], 0.023, 0.019, 0.018, -0.23, 14));
  for (const side of sides) {
    b.add(m.sash, surface(8, 14, (u, v) => {
      const width = 0.024 + 0.017 * sin(v * PI * 0.77);
      const x = -0.068 + side * (0.01 + sin(v * 2.3) * 0.029) + width * (u - 0.5);
      const y = 1.086 - v * (side > 0 ? 0.146 : 0.195) + 0.01 * u * v * side;
      return { p: [x, y, 0.138 + 0.02 * sin(v * 1.9) + 0.005 * sin(u * 8 + v)], uv: flowers(u * 0.16, v * 0.4), shade: 0.8 + 0.34 * sin(u * 8 + v) };
    }));
  }

  // Gilt pendant, raised rim, cinnabar inset and silk fringe.
  b.add(m.bronze, thread([[0.096, 1.095, 0.105], [0.106, 1.015, 0.122], [0.11, 0.972, 0.137]], 0.004));
  for (const inset of [false, true]) {
    b.add(inset ? m.gold : m.bronze, surface(20, 12, (u, v) => {
      const a = tau * u, t = v * PI;
      const radius = sin(t) ** 0.3;
      const y = cos(t) * (inset ? 0.056 : 0.063);
      return { p: [0.11 - y * 0.07 + radius * sin(a) * (inset ? 0.022 : 0.028),
        0.925 + y, (inset ? 0.146 : 0.14) - 0.1 * y + 0.01 * radius * cos(a)], shade: 0.76 };
    }, true));
  }
  for (let i = -2; i <= 2; i++) {
    b.add(m.bronze, bead([0.11 - i * 0.0012, 0.925 + i * 0.017, 0.155 - i * 0.0017], 0.009, 0.005, 0.002, i * 0.9));
    b.add(m.sash, thread([[0.113, 0.868, 0.146], [0.117, 0.813, 0.16], [0.119 + i * 0.006, 0.705 + i * i * 0.004, 0.169]], 0.0026, 0.0036));
  }
  b.add(m.garnet, bead([0.114, 0.842, 0.158], 0.009));
}

function shoes(b: Parts, m: BridePalette, side: Side) {
  const x = side * 0.092;
  b.add(m.skin, surface(14, 6, (u, v) => {
    const a = u * tau, r = 0.037 - v * 0.008;
    return { p: [x + sin(a) * r, 0.214 - v * 0.18, cos(a) * r + 0.02 * v], shade: 0.24 + 0.38 * v };
  }, true));
  for (const sole of [true, false]) {
    b.add(sole ? m.ink : m.sash, surface(20, sole ? 2 : 8, (u, v) => {
      const a = (u - 0.5) * tau;
      const r = sole ? 1 : Math.sqrt(1 - (1 - v) ** 2);
      const z = 0.046 + 0.113 * cos(a) * r;
      const toe = smoothstep(z, 0.08, 0.165);
      const y = sole ? 0.019 - v * 0.016 : 0.018 + (1 - v) * (0.059 - 0.019 * toe);
      return {
        p: [x + r * sin(a) * (0.045 + 0.007 * cos(a)) + side * 0.24 * z, y + 0.008 * toe, z],
        uv: flowers(0.2 + 0.5 * u, 0.42 + 0.26 * v), shade: 0.69 + 0.31 * (1 - v),
      };
    }, true));
  }
}

export function buildCostume(root: THREE.Group, m: BridePalette) {
  const b = new Parts();
  jacket(b, m);
  belt(b, m);
  b.attach(root);

  // Keep the top of the skirt pinned under the sash. The lower cloth can lag
  // a turn without dragging the shoulders or the navigation root with it.
  const train = new THREE.Group();
  train.position.y = 1.085;
  root.add(train);
  const hems: THREE.Mesh[] = [];
  skirt(b, m);
  b.attach(train, (geo, mat) => {
    geo.translate(0, -train.position.y, 0);
    const pos = geo.attributes.position;
    // Two quadrature waves. All layers and piping use the same displacement.
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = [0, PI / 2].map(phase => {
      const delta = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
      for (let i = 0; i < pos.count; i++) {
        const depth = Math.max(0, -pos.getY(i));
        const a = phase - 5 * depth + pos.getX(i) * 6 + pos.getZ(i) * 3;
        const w = depth ** 2;
        delta.setXYZ(i, 0.033 * w * sin(a), 0.016 * w * cos(a), 0.043 * w * cos(a));
      }
      return delta;
    });
    // Air catches the free hem most strongly during a forward surge.
    const lift = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const weight = Math.max(0, -pos.getY(i)) ** 3;
      lift.setXYZ(i, 0, 0.06 * weight, -0.105 * weight);
    }
    geo.morphAttributes.position.push(lift);
    const mesh = new THREE.Mesh(geo, mat);
    hems.push(mesh);
    return mesh;
  });
  const ankles = new THREE.Group();
  ankles.position.y = 0.075 - train.position.y;
  train.add(ankles);
  for (const side of sides) shoes(b, m, side);
  b.attach(ankles, (geo, mat) => new THREE.Mesh(geo.translate(0, -0.075, 0), mat));
  return { train, ankles, hems };
}
