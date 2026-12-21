import * as THREE from 'three';
import type { BridePalette } from '../../textures/brideTextures';
import { flowers } from './costume';
import { bead, clamp, cos, lerp, Parts, Point, profile, Side, sin, smoothstep, surface, tau, thread } from './geometry';

// Each pose has identical topology. The three phalanges curl successively
// around the palm, keeping the nail tangent to the last segment.
function fingers(m: BridePalette, side: Side, spread: number, curl: number) {
  const b = new Parts();
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.017;
    const length = [0.067, 0.088, 0.097, 0.089][i];
    const fan = (i - 1.5) * (0.026 + 0.258 * spread);
    const bend = curl * (1.12 - i * 0.085);
    const start: Point = [side * 0.001, -0.068 + 0.004 * Math.abs(i - 2), z];
    const path: Point[] = [start];
    function extend(len: number, angle: number) {
      const [x, y, z0] = path[path.length - 1];
      path.push([x - side * len * sin(angle), y - len * cos(angle) * cos(fan), z0 + len * cos(angle) * sin(fan)]);
    }
    extend(length * 0.45, -0.16 - spread * 0.17 + 0.63 * bend);
    extend(length * 0.32, 0.17 + 1.31 * bend);
    extend(length * 0.23, 0.45 + 1.85 * bend);
    const finger = thread(path, 0.0092, 0.005, 16, 8);
    const tint = new THREE.BufferAttribute(new Float32Array(finger.attributes.position.count * 3), 3);
    for (let k = 0; k < tint.count; k++) {
      const t = finger.attributes.uv.getX(k);
      const shade = 0.93 - 0.55 * t * t - 0.18 * Math.exp(-((t - 0.45) ** 2) / 0.002);
      tint.setXYZ(k, shade, shade * 0.91, shade * 0.96);
    }
    finger.setAttribute('color', tint);
    b.add(m.skin, finger);
    extend(0.023, 0.72 + 1.88 * bend);
    b.add(m.ink, thread(path.slice(-2), 0.0053, 0.00035, 4));
  }
  const thumb: Point[] = [[0, -0.021, 0.017], [-0.014 * side, -0.042, 0.038],
    [-side * (0.018 + 0.016 * spread), -0.055, 0.042 + 0.014 * spread],
    [-side * (0.027 + 0.02 * spread), -0.073 + spread * 0.01, 0.041 + 0.017 * spread - curl * 0.024]];
  b.add(m.skin, thread(thumb, 0.012, 0.0058, 10, 8));
  const [x, y, z] = thumb[3];
  b.add(m.ink, thread([thumb[3], [x - side * 0.005, y - 0.01, z - 0.007]], 0.005, 0.0005, 3));
  return b;
}

function buildHand(wrist: THREE.Group, m: BridePalette, side: Side) {
  const palm = new Parts();
  const sections = [[0, 0.018, 0.018], [0.18, 0.018, 0.023], [0.58, 0.016, 0.036],
    [0.8, 0.014, 0.037], [0.92, 0.01, 0.034], [1, 0.0001, 0.001]];
  palm.add(m.skin, surface(36, 24, (u, v) => {
    const a = tau * u;
    const z = profile(sections, v, 2) * cos(a);
    const ridge = Math.cos(z * 368) * smoothstep(v, 0.48, 0.8);
    const palmSide = Math.max(0, -side * sin(a));
    const arch = palmSide * Math.exp(-((v - 0.5) ** 2) * 18) * cos(z * 115);
    const crease = palmSide * Math.exp(-((v - 0.66 + z * 2.8) ** 2) * 660);
    const x = sin(a) * (profile(sections, v, 1) - 0.0014 * ridge - 0.003 * arch - 0.001 * crease);
    const shade = 0.84 - 0.11 * ridge - 0.24 * arch - 0.2 * crease - 0.24 * smoothstep(v, 0.66, 1);
    return { p: [x, 0.005 - 0.084 * v, z], shade: [shade, 0.94 * shade, 0.98 * shade] };
  }, true));
  palm.attach(wrist);
  const meshes = new Map<THREE.Material, THREE.Mesh>();
  fingers(m, side, 0, 0.08).attach(wrist, (geo, mat) => {
    const mesh = new THREE.Mesh(geo, mat);
    meshes.set(mat, mesh);
    return mesh;
  });
  for (const pose of [fingers(m, side, 1, 0.12), fingers(m, side, 0.65, 0.8)]) {
    pose.build((geo, mat) => {
      const mesh = meshes.get(mat)!;
      const morph = mesh.geometry.morphAttributes;
      (morph.position ??= []).push(geo.attributes.position);
      (morph.normal ??= []).push(geo.attributes.normal);
    });
  }
  for (const mesh of meshes.values()) mesh.updateMorphTargets();
  return [...meshes.values()];
}

export function buildArm(parent: THREE.Group, m: BridePalette, side: Side) {
  const arm = new THREE.Group(), b = new Parts();
  arm.position.set(0.148 * side, 1.371, 0);
  parent.add(arm);
  const shoulder = new THREE.Bone(), elbow = new THREE.Bone(), wrist = new THREE.Group();
  arm.add(shoulder);
  shoulder.add(elbow);
  elbow.position.set(side * 0.082, -0.264, 0);
  elbow.add(wrist);
  wrist.position.set(side * 0.078, -0.244, 0.042);
  arm.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([shoulder, elbow]);
  const cloth: THREE.SkinnedMesh[] = [];

  // Bell sleeve: the forward part of the cuff clears the wrist while the
  // back falls under gravity. All edging shares this same folded surface.
  function sleeve(u: number, v: number, lift: number): Point {
    const a = (u - 0.5) * tau;
    const c = cos(a), s = sin(a);
    const cap = smoothstep(v, 0, 0.165);
    const fold = sin(6 * a + 3 * v) + 0.5 * cos(10 * a - 5 * v);
    const flare = clamp(v, 0, 1) ** 2;
    const rx = (0.058 + 0.022 * flare + 0.005 * fold + lift) * cap;
    const rz = (0.067 + 0.06 * flare + 0.009 * fold + lift) * cap;
    const drop = 0.068 * (1 - c) + 0.034 * (1 - side * s);
    return [
      side * (0.133 * v + 0.013 * sin(4.3 * v)) + s * rx,
      0.046 - 0.465 * v - drop * flare + 0.008 * fold * flare,
      0.025 * v + rz * c - 0.043 * flare,
    ];
  }
  function band(start: number, end: number, offset: number, mat: THREE.Material, rows: number) {
    b.add(mat, surface(34, rows, (u, v) => {
      const t = lerp(start, end, v);
      const p = sleeve(u, t, offset);
      const a = (u - 0.5) * tau;
      const lining = mat === m.lining;
      const light = (0.96 + 0.24 * sin(6 * a + 3 * t)) * (1 - 0.49 * smoothstep(-side * sin(a), 0.3, 1))
        * (lining ? 0.12 + 0.64 * smoothstep(t, 0.979, 1.04) : 1);
      return { p, uv: [u, t], shade: light * (0.61 + 0.39 * smoothstep(t, 0.04, 0.37)) };
    }, true));
  }
  band(0, 1, 0, m.silk, 18);
  band(0.909, 1.005, 0.0025, m.sash, 6);
  for (const v of [0.912, 0.986]) band(v, v + 0.008, 0.004, m.gold, 1);
  band(0.82, 1.043, -0.011, m.lining, 6);
  band(1.039, 1.047, -0.008, m.bronze, 1);

  b.attach(arm, (geo, mat) => {
    const { position, uv } = geo.attributes;
    const indices = new Uint16Array(4 * position.count);
    const weights = new Float32Array(4 * position.count);
    const raised = position.clone();
    for (let i = 0; i < position.count; i++) {
      // Use distance along the cloth, not world height. Both rims of the
      // slanted cuff need to follow the wrist by exactly the same amount.
      const u = uv.getX(i), t = uv.getY(i);
      uv.setXY(i, ...flowers(u, t * 0.96));
      const w = smoothstep(t, 0.31, 0.71);
      indices[i * 4 + 1] = 1;
      weights[i * 4] = 1 - w;
      weights[i * 4 + 1] = w;
      const c = cos(tau * (u - 0.5));
      const drop = (1 - c) * 0.5 * t ** 2;
      // The long edge falls below the forearm instead of sliding over the hand.
      raised.setY(i, position.getY(i) + drop * 0.21 - 0.045 * t * t);
      raised.setZ(i, position.getZ(i) - drop * 0.158 + 0.015 * t);
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    const lifted = new THREE.BufferGeometry();
    lifted.setAttribute('position', raised);
    lifted.setIndex(geo.index);
    lifted.computeVertexNormals();
    geo.morphAttributes.position = [raised];
    geo.morphAttributes.normal = [lifted.attributes.normal];
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.bind(skeleton, arm.matrixWorld);
    // The bind-pose bounding sphere doesn't include the fully raised sleeve.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.83);
    cloth.push(mesh);
    return mesh;
  });

  const forearm = new Parts();
  const skin = thread([[0, 0, 0], [0.046 * side, -0.12, 0.018],
    [0.078 * side, -0.244, 0.042]], 0.034, 0.018, 10, 14);
  const shade = new THREE.BufferAttribute(new Float32Array(skin.attributes.position.count * 3), 3);
  for (let i = 0; i < shade.count; i++) {
    const value = 0.22 + 0.64 * smoothstep(skin.attributes.uv.getX(i), 0.24, 0.93);
    shade.setXYZ(i, value, value, value);
  }
  skin.setAttribute('color', shade);
  forearm.add(m.skin, skin);
  const joint = bead([0.078 * side, -0.244, 0.042], 0.0185, 0.019, 0.019, 0, 16);
  const tint = new Float32Array(joint.attributes.position.count * 3).fill(0.815);
  joint.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  forearm.add(m.skin, joint);
  // Pair of red wedding threads, aligned to the tapered wrist.
  for (const inset of [0, 0.006]) {
    const cord = new THREE.TorusGeometry(0.0196 + inset * 0.105, 0.0026, 6, 28);
    cord.rotateX(Math.PI / 2 - 0.18).rotateZ(side * 0.25)
      .translate(side * (0.078 - inset * 0.25), inset - 0.244, 0.042 - inset * 0.19);
    forearm.add(m.garnet, cord);
  }
  forearm.attach(elbow);
  const digits = buildHand(wrist, m, side);

  function pose(reach: number, grasp: number, lean: number, trail: number, drift: number, close = 0, twitch = 0) {
    // At the end of a lunge the elbows bend outward. Both hands stay visible
    // beside the face instead of crossing the camera near plane.
    const extension = reach * (1 - close) * (1 - grasp);
    shoulder.position.z = extension * 0.047;
    shoulder.position.y = twitch * 0.033;
    const upper = 1.21 + lean + 0.26 * grasp + 0.15 * drift - 0.61 * close;
    const lower = 1.87 + lean - 0.11 * grasp + 0.049 * drift + 0.65 * close;
    shoulder.rotation.set(lerp(trail, -upper, reach), -side * reach * (0.163 + 0.155 * grasp - 0.18 * close),
      side * (0.07 * reach + 0.024 * drift), 'YXZ');
    elbow.rotation.x = (upper - lower) * reach;
    elbow.rotation.y = -side * (0.15 + 0.51 * close) * reach;
    wrist.rotation.set(reach * (lower - lean - 2.19 + 0.2 * grasp + 0.09 * drift - (0.74 + 0.19 * grasp) * close),
      -side * reach * (0.6 + 0.16 * grasp - (0.31 + 0.08 * grasp) * close),
      side * (0.11 + 0.12 * reach - 0.12 * grasp * close), 'XYZ');
    for (const mesh of cloth) mesh.morphTargetInfluences![0] = reach;
    for (const mesh of digits) {
      mesh.morphTargetInfluences![0] = reach * (1 - grasp);
      mesh.morphTargetInfluences![1] = reach * grasp + (1 - reach) * twitch * 0.78;
    }
  }
  /**
   * Direct anatomical arm pose for realistic asymmetric actions (e.g. winding up & raking claws
   * diagonally down a closed wooden wardrobe door) while keeping silk sleeve drape natural.
   */
  function poseScratch(
    pitch: number,
    outwardYaw: number,
    roll: number,
    elbowFlex: number,
    wristPitch: number,
    splay: number,
    clawCurl: number,
    shoulderLift = 0,
    palmRoll = 0.84
  ) {
    shoulder.position.z = clamp(pitch / 2.0, 0, 1) * 0.036;
    shoulder.position.y = shoulderLift;
    shoulder.rotation.set(-pitch, side * outwardYaw, side * roll, 'YXZ');
    elbow.rotation.x = -elbowFlex;
    elbow.rotation.y = -side * (0.14 + 0.12 * clamp(outwardYaw, -0.4, 0.5));
    wrist.rotation.set(wristPitch, -side * palmRoll, side * 0.2, 'XYZ');
    const sleeveLift = clamp(pitch / 1.45, 0, 1);
    for (const mesh of cloth) mesh.morphTargetInfluences![0] = sleeveLift;
    for (const mesh of digits) {
      mesh.morphTargetInfluences![0] = clamp(splay, 0, 1);
      mesh.morphTargetInfluences![1] = clamp(clawCurl, 0, 1);
    }
  }

  pose(0, 0, 0, 0, 0);
  return { pose, poseScratch, wrist };
}
