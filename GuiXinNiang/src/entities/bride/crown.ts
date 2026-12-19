import * as THREE from 'three';
import type { BridePalette } from '../../textures/brideTextures';
import { bead, cos, Parts, Point, Side, sides, sin, surface, tau, thread } from './geometry';

function tassels(parent: THREE.Group, m: BridePalette, side: Side) {
  const joint = new THREE.Group();
  joint.position.set(0.165 * side, 1.68, 0.01);
  parent.add(joint);
  const b = new Parts();
  b.add(m.bronze, thread([[0, 0, 0], [0, -0.04, 0]], 0.0016));
  b.add(m.gold, bead([0, -0.034, 0], 0.012, 0.008, 0.01));
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.012, z = -i * 0.005;
    const length = i === 0 ? 0.178 : 0.158 + i * 0.005;
    b.add(m.sash, thread([[x * 0.4, -0.035, z], [x, -0.077, z], [x * 1.28, -length, z]], 0.0017));
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      b.add(k % 2 ? m.garnet : m.gold, bead([x * (0.83 + t * 0.5), -0.055 - t * (length - 0.055), z], 0.0036));
    }
    b.add(m.gold, bead([1.28 * x, -length, z], 0.0046));
    b.add(m.garnet, bead([1.28 * x, -length - 0.01, z], 0.005, 0.011, 0.005));
  }
  b.attach(joint);
  return joint;
}

export function buildCrown(rest: THREE.Group, b: Parts, m: BridePalette) {
  // A curved comb, with a raised edge and a row of individually set pearls.
  for (const band of [0, 1, 2]) {
    b.add(band === 0 ? m.bronze : m.gold, surface(44, 4, (u, v) => {
      const a = (u - 0.5) * 3.36;
      const r = band === 0 ? 0.11 : 0.112;
      const y = 1.652 + 0.042 * cos(a) + (band === 0 ? v * 0.036 : 0.032 * (band - 1) + v * 0.005);
      return { p: [r * sin(a), y, (r + 0.003) * cos(a)] };
    }));
  }
  for (let i = -15; i <= 15; i++) {
    const a = i * 0.098;
    b.add(i % 3 ? m.gold : m.garnet, bead([0.113 * sin(a), 1.662 + 0.042 * cos(a), 0.117 * cos(a)], 0.0041));
  }

  function flower([x, y, z]: Point, r: number) {
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8;
      b.add(i % 2 ? m.bronze : m.gold,
        bead([x + 0.73 * r * sin(a), y + 0.73 * r * cos(a), z], r * 0.24, r * 0.5, r * 0.24, -a));
    }
    b.add(m.gold, bead([x, y, z + 0.002], r * 0.61, r * 0.63, r * 0.33));
    b.add(m.garnet, bead([x, y, z + 0.005], r * 0.39, r * 0.48, r * 0.35));
  }

  // Openwork plume with two curled gold wires and a leaf-shaped centre.
  function plume([x, y, z]: Point, dx: number, dy: number, dz: number, w: number) {
    const length = Math.hypot(dx, dy);
    for (const s of sides) {
      const path: Point[] = [];
      for (let i = 0; i <= 9; i++) {
        const t = i / 9, f = (s * sin(t * Math.PI) ** 1.6 + 0.38 * sin(t * tau)) * w / length;
        path.push([x + t * dx + dy * f, y + t * dy - dx * f, z + t * dz + 0.01 * sin(t * Math.PI)]);
      }
      b.add(m.gold, thread(path, 0.0031, 0.0015, 9, 4));
    }
    b.add(m.bronze, thread([[x, y, z], [x + dx * 0.6, y + dy * 0.6, z + 0.008 + dz * 0.6],
      [x + dx, y + dy, z + dz]], 0.006, 0.0005, 6));
    b.add(m.gold, bead([x + dx * 0.65, y + dy * 0.65, z + dz * 0.65 + 0.01], w * 0.39, w * 0.62, w * 0.32, -Math.atan2(dx, dy)));
  }

  // Central diadem and comb wires connect the tiers behind the flower settings.
  for (const side of sides) {
    b.add(m.bronze, thread([[0, 1.812, 0.068], [side * 0.046, 1.747, 0.101],
      [side * 0.086, 1.723, 0.076], [side * 0.115, 1.676, 0.026]], 0.004));
    b.add(m.gold, thread([[0, 1.751, 0.123], [side * 0.054, 1.731, 0.114],
      [side * 0.089, 1.709, 0.078], [side * 0.104, 1.681, 0.048]], 0.002));
    for (let i = 0; i < 6; i++) {
      const a = 0.14 + i * 0.19;
      b.add(m.gold, bead([side * 0.115 * sin(a), 1.68 + 0.042 * cos(a), 0.12 * cos(a)], 0.0036));
    }
  }
  plume([0, 1.747, 0.107], 0, 0.115, -0.069, 0.018);
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const a = j * 0.32;
      const x = 0.1 * sin(a) * s, y = 1.692 + 0.026 * cos(a), z = 0.115 * cos(a);
      plume([x, y, z], s * (0.048 + j * 0.006), 0.112 - j * 0.018, -0.056, 0.015);
      plume([x, y, z + 0.009], s * (0.026 + j * 0.012), 0.074 - 0.012 * j, -0.023, 0.012);
      if (j) flower([x, y + 0.006, z + 0.015], 0.017);
    }
    b.add(m.bronze, thread([[s * 0.079, 1.671, 0.066], [s * 0.125, 1.666, 0.033], [s * 0.165, 1.68, 0.01]], 0.005, 0.0027));
    plume([s * 0.106, 1.67, 0.034], s * 0.077, 0.038, -0.03, 0.012);
    flower([0.144 * s, 1.687, 0.022], 0.016);
    flower([0.045 * s, 1.76, 0.1], 0.013);
    b.add(m.gold, thread([[0, 1.777, 0.094], [0.023 * s, 1.795, 0.083],
      [0.016 * s, 1.81, 0.075], [0.011 * s, 1.801, 0.08]], 0.003, 0.0014, 12));
  }
  flower([0, 1.724, 0.129], 0.027);
  flower([0, 1.771, 0.107], 0.019);
  b.add(m.garnet, bead([0, 1.693, 0.12], 0.006, 0.011, 0.006));
  return [tassels(rest, m, -1), tassels(rest, m, 1)];
}
