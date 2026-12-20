import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createEffigyHeadGeometry, createPaintedPaperDollFaceTexture } from './PaperEffigyModel';
import { LAYER_SPIRIT } from '../types';
import { thread } from '../entities/bride/geometry';

const { PI, sin, cos } = Math;

// One folded robe, shared across the entire wedding procession.
function paperRobe() {
  const parts: THREE.BufferGeometry[] = [];
  function piece(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, roll = 0) {
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    g.setAttribute('color', colors);
    parts.push(g.rotateZ(roll).translate(x, y, z));
  }
  const skirt = new THREE.CylinderGeometry(0.123, 0.212, 0.84, 32, 2);
  const p = skirt.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const fold = 1 + 0.065 * cos(Math.atan2(p.getX(i), p.getZ(i)) * 16);
    p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold * 0.79);
  }
  skirt.computeVertexNormals();
  piece(skirt, 0x43121c, 0, 0.47, 0);
  piece(new THREE.CylinderGeometry(0.154, 0.13, 0.45, 12).scale(1, 1, 0.79), 0x922025, 0, 1.07, 0);
  piece(new THREE.CylinderGeometry(0.143, 0.145, 0.059, 16).scale(1, 1, 0.84), 0x160d12, 0, 0.88, 0);
  piece(new THREE.CylinderGeometry(0.055, 0.05, 0.13, 10), 0xc2ae96, 0, 1.31, 0);
  for (const s of [-1, 1]) {
    piece(new THREE.BoxGeometry(0.024, 0.28, 0.015), 0xc1975e, 0.03 * s, 1.165, 0.119, -s * 0.54);
    piece(new THREE.CylinderGeometry(0.066, 0.092, 0.51, 10), 0x771620, s * 0.171, 1.02, 0.036, s * 0.098);
    piece(new THREE.CylinderGeometry(0.094, 0.096, 0.03, 10), 0xbb874c, s * 0.195, 0.775, 0.036, s * 0.098);
    piece(new THREE.SphereGeometry(0.04, 8, 6).scale(0.7, 2, 1), 0xd7c5ac, s * 0.19, 0.713, 0.04);
    piece(new THREE.BoxGeometry(0.1, 0.071, 0.19), 0x160e13, s * 0.087, 0.04, 0.054);
  }
  return mergeGeometries(parts);
}

/**
 * Single merged pale spectral clawing hand geometry (palm + 5 crooked thin fingers)
 * used for InstancedMesh / room horrors reaching out from beds, rice vat, tables & well!
 */
function createGhostHandGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const palm = new THREE.BoxGeometry(0.082, 0.092, 0.028);
  palm.translate(0, 0.046, 0);
  parts.push(palm);
  const wrist = new THREE.CylinderGeometry(0.026, 0.034, 0.16, 7);
  wrist.translate(0, -0.07, 0);
  parts.push(wrist);
  const fingerOffsets = [-0.036, -0.014, 0.008, 0.029, 0.044];
  const fingerLens = [0.068, 0.096, 0.106, 0.094, 0.076];
  const fingerSpread = [-0.46, -0.14, 0.04, 0.18, 0.36];
  for (let i = 0; i < 5; i++) {
    const f = new THREE.CylinderGeometry(0.0045, 0.0095, fingerLens[i], 6);
    f.rotateX(0.32 + (i % 2) * 0.16);
    f.rotateZ(fingerSpread[i]);
    f.translate(fingerOffsets[i], 0.088 + fingerLens[i] * 0.42, 0.016);
    parts.push(f);
  }
  return mergeGeometries(parts);
}

function handprints() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 384;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#7c0408';
  for (let i = 0; i < 12; i++) {
    c.save();
    c.translate(53 + 534 * ((i * 0.618) % 1), 122 + 64 * (1 + sin(i * 4.6)));
    c.rotate(0.68 * sin(i * 5.4));
    c.scale(i % 2 ? 0.9 : -0.8, 0.88);
    c.beginPath();
    c.ellipse(0, 0, 28, 34, -0.23, 0, PI * 2);
    c.fill();
    for (let j = 0; j < 5; j++) {
      c.save();
      c.translate(j * 12 - 25, j === 0 ? 7 : -17);
      c.rotate(j === 0 ? -0.83 : (j - 2) * 0.21);
      c.beginPath();
      c.ellipse(0, -24, 5, j === 0 ? 25 : 35 - 6 * Math.abs(j - 2), 0, 0, PI * 2);
      c.fill();
      c.restore();
    }
    c.restore();
    c.fillRect(53 + 534 * ((i * 0.618) % 1), 122 + 64 * (1 + sin(i * 4.6)), 2.5, 68 + 52 * sin(i * 3));
  }
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 12000; i++) {
    c.fillRect(Math.random() * 640, Math.random() * 384, 1 + Math.random() * 2, Math.random() * 4);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/**
 * Jagged dripping blood calligraphy scrawled directly onto room walls (only visible under Red Veil).
 */
function createCursedBloodScrawlTexture(lines: string[], big = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Dark blood smear halo behind the strokes
  const grad = ctx.createRadialGradient(256, 240, 20, 256, 240, 230);
  grad.addColorStop(0, 'rgba(95, 4, 8, 0.34)');
  grad.addColorStop(1, 'rgba(50, 0, 4, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = big ? 132 : 84;
  ctx.font = `900 ${fontSize}px "STKaiti", "KaiTi", "SimSun", serif`;

  lines.forEach((line, idx) => {
    const y = lines.length === 1 ? 235 : 130 + idx * (big ? 155 : 112);
    ctx.save();
    ctx.translate(256 + (idx % 2 === 0 ? -10 : 12), y);
    ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.065);
    ctx.shadowColor = 'rgba(20, 0, 2, 0.9)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#9c070c';
    ctx.fillText(line, 0, 0);
    ctx.fillStyle = '#d41219';
    ctx.fillText(line, 2, -1);
    ctx.restore();

    // Long fresh blood drips running straight down from the characters
    for (let d = 0; d < 10; d++) {
      const dx = 95 + d * 35 + Math.sin(idx * 5 + d * 2.1) * 14;
      const len = 45 + ((d * 37 + idx * 53) % 135);
      const w = 2 + (d % 3);
      ctx.fillStyle = 'rgba(138, 6, 12, 0.85)';
      ctx.fillRect(dx, y + 18, w, len);
      ctx.beginPath();
      ctx.arc(dx + w * 0.5, y + 18 + len, w * 1.15, 0, PI * 2);
      ctx.fill();
    }
  });

  // Scratchy distress grain
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2400; i++) {
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tattered Chinese white-and-blood funeral mourning banner (白幡 / 招魂幡) swaying from rafters!
 */
function createFuneralBannerTexture(chars: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Aged ghostly off-white funeral cloth stained dark crimson at the frayed bottom
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#cfc8bc');
  bg.addColorStop(0.62, '#b3a799');
  bg.addColorStop(0.86, '#6e1116');
  bg.addColorStop(1, '#360407');
  ctx.fillStyle = bg;
  ctx.fillRect(8, 0, 112, 504);

  // Dark funeral mourning border
  ctx.strokeStyle = '#1b1414';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 10, 100, 480);

  // Vertical calligraphy characters
  ctx.fillStyle = '#150809';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const glyphs = [...chars];
  const step = Math.min(115, 350 / Math.max(1, glyphs.length));
  ctx.font = `900 ${glyphs.length <= 2 ? 72 : 58}px "STKaiti", "SimSun", serif`;
  glyphs.forEach((ch, idx) => {
    ctx.fillText(ch, 64, 92 + idx * step);
  });

  // Blood splatter across the bottom half
  ctx.fillStyle = 'rgba(130, 8, 12, 0.58)';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.arc(24 + ((i * 41) % 80), 220 + ((i * 73) % 260), 4 + (i % 7), 0, PI * 2);
    ctx.fill();
  }

  // Torn frayed bottom strips
  ctx.globalCompositeOperation = 'destination-out';
  for (let s = 0; s < 7; s++) {
    ctx.beginPath();
    ctx.moveTo(14 + s * 16, 512);
    ctx.lineTo(22 + s * 16, 445 + (s % 3) * 18);
    ctx.lineTo(30 + s * 16, 512);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ghostly staring blood-tear reflection face for the West Wing bronze mirror & cursed scroll!
 */
function createMirrorGhostFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 320);

  // Pitch-black tangled hair shroud framing the oval mirror
  const hairGrad = ctx.createRadialGradient(128, 152, 42, 128, 158, 128);
  hairGrad.addColorStop(0, 'rgba(12, 3, 5, 0.2)');
  hairGrad.addColorStop(0.55, 'rgba(8, 2, 4, 0.94)');
  hairGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hairGrad;
  ctx.fillRect(0, 0, 256, 320);

  // Corpse-pale oval face emerging from the mirror glass
  const faceGrad = ctx.createRadialGradient(128, 146, 12, 128, 156, 82);
  faceGrad.addColorStop(0, '#e3e4df');
  faceGrad.addColorStop(0.65, '#aeb3ae');
  faceGrad.addColorStop(1, 'rgba(42, 46, 46, 0)');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(128, 152, 66, 86, 0, 0, PI * 2);
  ctx.fill();

  // Deep hollowed black eye sockets with tiny glowing blood-red pinprick pupils
  for (const ex of [98, 158]) {
    ctx.fillStyle = '#070204';
    ctx.beginPath();
    ctx.ellipse(ex, 134, 17, 13, ex < 128 ? 0.14 : -0.14, 0, PI * 2);
    ctx.fill();

    // Pinprick blood-white iris staring directly out of the glass
    ctx.fillStyle = '#ff262e';
    ctx.beginPath();
    ctx.arc(ex, 134, 3.6, 0, PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffeaea';
    ctx.beginPath();
    ctx.arc(ex, 134, 1.5, 0, PI * 2);
    ctx.fill();

    // Long vertical streaks of dark blood tears
    ctx.fillStyle = 'rgba(132, 6, 12, 0.9)';
    ctx.fillRect(ex - 2.5, 145, 5, 62);
    ctx.fillRect(ex + 3, 148, 2.5, 44);
  }

  // Wide eerie upturned crimson grin
  ctx.strokeStyle = '#6a0308';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(92, 192);
  ctx.quadraticCurveTo(128, 224, 164, 192);
  ctx.stroke();

  ctx.fillStyle = '#180204';
  ctx.beginPath();
  ctx.moveTo(98, 194);
  ctx.quadraticCurveTo(128, 219, 158, 194);
  ctx.quadraticCurveTo(128, 203, 98, 194);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Trail of fresh crimson bloody footprints across wood floors.
 */
function createBloodyFootprintsTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  ctx.fillStyle = '#7e050a';
  const steps = [
    [92, 440, -0.08],
    [164, 345, 0.08],
    [96, 250, -0.05],
    [162, 155, 0.06],
    [102, 68, -0.04],
  ];
  for (const [fx, fy, rot] of steps) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rot);
    // Heel
    ctx.beginPath();
    ctx.ellipse(0, 24, 15, 18, 0, 0, PI * 2);
    ctx.fill();
    // Forefoot
    ctx.beginPath();
    ctx.ellipse(0, -10, 19, 24, 0, 0, PI * 2);
    ctx.fill();
    // Toes
    for (let t = 0; t < 5; t++) {
      ctx.beginPath();
      ctx.arc(-14 + t * 7.2, -37 + Math.abs(t - 1.5) * 2.2, t === 0 ? 4.4 : 3.1, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 3200; i++) {
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 1.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Giant Blood-Red Full Moon texture visible overhead only under the Red Veil!
 */
function createBloodMoonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const halo = ctx.createRadialGradient(128, 128, 36, 128, 128, 126);
  halo.addColorStop(0, 'rgba(255, 42, 42, 0.96)');
  halo.addColorStop(0.45, 'rgba(185, 10, 16, 0.88)');
  halo.addColorStop(0.68, 'rgba(110, 4, 10, 0.42)');
  halo.addColorStop(1, 'rgba(40, 0, 4, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  // Dark lunar craters stained like blood clots
  ctx.fillStyle = 'rgba(72, 2, 6, 0.45)';
  for (const [cx, cy, r] of [
    [108, 114, 24],
    [148, 138, 19],
    [118, 152, 15],
    [140, 96, 14],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface FloatingPaperScrap {
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  radius: number;
}

export class SpiritProcession {
  private readonly group = new THREE.Group();
  private readonly heads: THREE.InstancedMesh;
  private readonly poses: THREE.Object3D[] = [];
  private readonly stray = new THREE.Group();
  private wears = 0;
  private worn = false;
  private linger = 0;
  private elapsed = 0;
  private readonly lanternFaces: THREE.Mesh[] = [];
  private readonly trackingHeads: THREE.Object3D[] = [];
  private readonly swayingBanners: { obj: THREE.Object3D; phase: number; baseRotY: number }[] = [];
  private readonly ashInstanced: THREE.InstancedMesh;
  private readonly ashScraps: FloatingPaperScrap[] = [];
  private readonly ashDummy = new THREE.Object3D();
  private readonly cornerEyeMats: THREE.MeshBasicMaterial[] = [];
  private readonly mirrorGhostMesh: THREE.Mesh;

  constructor(scene: THREE.Scene, lamps: THREE.Group[]) {
    const headGeo = createEffigyHeadGeometry().rotateY(-PI / 2);
    const paint = createPaintedPaperDollFaceTexture('girl', true);
    const headMat = new THREE.MeshStandardMaterial({
      map: paint,
      emissiveMap: paint,
      emissive: 0xb6bec1,
      emissiveIntensity: 0.46,
    });
    const robeGeo = paperRobe();
    const robeMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      flatShading: true,
    });

    // 1. Main Corridor Silent Wedding Mourners Lining Both Walls
    const row = [0.03, -2.36, -6.64, -8.99, -12.7, -14.6];
    const bodies = new THREE.InstancedMesh(robeGeo, robeMat, row.length * 2);
    this.heads = new THREE.InstancedMesh(headGeo, headMat, bodies.count);
    this.group.add(bodies, this.heads);
    for (const z of row) {
      for (const s of [-1, 1]) {
        const pose = new THREE.Object3D();
        pose.position.set(s * 1.41, 0, z);
        pose.rotation.y = -s * 1.36;
        pose.updateMatrix();
        bodies.setMatrixAt(this.poses.length, pose.matrix);
        pose.position.y = 1.445;
        pose.rotation.order = 'YXZ';
        this.poses.push(pose);
      }
    }

    // A single witness briefly stays in the ordinary world after the second unveiling.
    this.stray.add(new THREE.Mesh(robeGeo, robeMat));
    const face = new THREE.Mesh(headGeo, headMat);
    face.position.y = 1.445;
    this.stray.add(face);
    this.stray.visible = false;
    scene.add(this.stray);

    // 2. Haunted Pale Paper-Doll Faces Pressing Inside Corridor Lanterns
    const lanternSkin = new THREE.MeshBasicMaterial({
      map: paint,
      color: 0xc34132,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    for (const pivot of lamps) {
      const mask = new THREE.Mesh(headGeo, lanternSkin);
      mask.position.set(0, -0.85, 0);
      mask.scale.set(1.55, 1.55, 1.1);
      mask.layers.set(LAYER_SPIRIT);
      pivot.add(mask);
      this.lanternFaces.push(mask);
    }

    // 3. Bloody Handprints Across Main Corridor + Side Rooms!
    const handprintTex = handprints();
    const stains = new THREE.MeshBasicMaterial({
      map: handprintTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    for (const [x, y, z, w, rotY] of [
      [1.815, 1.49, -3.48, 2.1, -PI / 2],
      [1.815, 1.49, -13.8, 2.1, -PI / 2],
      [-1.815, 1.49, -9.62, 1.46, PI / 2],
      [-1.815, 1.49, -14.0, 1.8, PI / 2],
      // West Wing (闺房) smeared walls
      [-8.04, 1.52, -13.6, 2.2, PI / 2],
      [-3.2, 1.55, -8.96, 1.9, PI],
      // East Wing (纸扎偏厅) smeared walls
      [8.04, 1.54, -14.1, 2.1, -PI / 2],
      [8.04, 1.48, -7.8, 1.9, -PI / 2],
      // Kitchen (老灶房) smeared walls
      [8.04, 1.55, 1.6, 2.0, -PI / 2],
      [5.5, 1.48, 3.55, 2.1, PI],
      // Reception Parlor (会客厅) smeared walls
      [-8.04, 1.54, 0.55, 2.1, PI / 2],
      [-5.2, 1.52, -8.64, 2.0, 0],
    ] as [number, number, number, number, number][]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.56), stains);
      plane.rotation.y = rotY;
      plane.position.set(x, y, z);
      this.group.add(plane);
    }

    // 4. Seated Slumped Silhouettes (West Bed, Tea Chair + 2 Banquet Guests in Parlor!)
    const seatedSpecs: [number, number, number, number, boolean][] = [
      [-6.75, 1.07, -11.38, -PI / 2, true], // West Wing bride silhouette on canopy bed
      [-6.35, 0.53, 1.65, 1.32, false],     // Tea chair elder silhouette
      [-4.9, 0.46, -1.45, PI, false],       // Parlor banquet ghost guest (south of table)
      [-3.82, 0.46, -2.55, -PI / 2, true],  // Parlor banquet ghost guest (east of table)
    ];
    for (const [x, y, z, angle, longHair] of seatedSpecs) {
      const figure = new THREE.Group();
      figure.position.set(x, y, z);
      figure.rotation.y = angle;
      const silk = new THREE.MeshStandardMaterial({
        color: longHair ? 0x74121a : 0x222431,
        roughness: 0.72,
      });
      const robe = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.29, 0),
            new THREE.Vector2(0.2, 0.16),
            new THREE.Vector2(0.15, 0.27),
            new THREE.Vector2(0.195, 0.55),
            new THREE.Vector2(0.16, 0.6),
            new THREE.Vector2(0.068, 0.66),
          ],
          18
        ).scale(1, 1, 0.76),
        silk
      );
      for (const side of [-1, 1]) {
        const sleeve = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(0.13 * side, 0.529, 0),
              new THREE.Vector3(0.205 * side, 0.425, 0),
              new THREE.Vector3(0.23 * side, 0.19, 0.05),
              new THREE.Vector3(0.135 * side, 0.139, 0.255),
            ]),
            10,
            0.078,
            8
          ),
          silk
        );
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8).scale(1, 0.94, 1.5), silk);
        knee.position.set(0.104 * side, 0.048, 0.24);
        figure.add(sleeve, knee);
      }

      const skullPivot = new THREE.Group();
      skullPivot.position.set(0, 0.743, 0.054);
      const skull = new THREE.Mesh(headGeo, headMat);
      skull.rotation.x = 0.28;
      skullPivot.add(skull);

      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.159, 14, 10).scale(1, longHair ? 2.34 : 1, 0.83),
        new THREE.MeshStandardMaterial({ color: longHair ? 0x100b11 : 0x514e4b })
      );
      hair.position.set(0, longHair ? -0.22 : 0.02, -0.135);
      skullPivot.add(hair);

      if (longHair && y > 1) {
        const locks = [];
        for (let i = -7; i <= 7; i++) {
          const dx = i * 0.017;
          locks.push(
            thread(
              [
                [dx * 0.65, 0.113, -0.134],
                [dx, -0.033, -0.239 + dx * dx * 3],
                [dx * 1.12, -0.323, -0.256 + 0.012 * sin(i * 5)],
                [dx * 1.35 + 0.012 * sin(i), -0.661 + 0.064 * sin(i * 4), -0.283],
              ],
              0.022,
              0.0008,
              14,
              5
            )
          );
        }
        skullPivot.add(new THREE.Mesh(mergeGeometries(locks), hair.material));
      }

      figure.add(robe, skullPivot);
      this.group.add(figure);
      // Banquet ghost guests turn their necks to stare silently at the player!
      if (y < 0.5) {
        this.trackingHeads.push(skullPivot);
      }
    }

    // 5. Altar Haunting (Spirit Tablets & Red Coin Threads)
    this.hauntAltar();

    // 6. FULL-MANSION ROOM HORRORS (West Wing, East Wing, Kitchen, Parlor, Backyard Well!)
    this.mirrorGhostMesh = this.hauntAllRooms(headGeo, headMat);

    // 7. Drifting Underworld Joss Paper & Blood Ash Particles across ALL rooms (1 InstancedMesh = 1 draw call!)
    const scrapGeo = new THREE.PlaneGeometry(0.11, 0.14);
    const scrapMat = new THREE.MeshBasicMaterial({
      color: 0xd9c2a8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const scrapCount = 72;
    this.ashInstanced = new THREE.InstancedMesh(scrapGeo, scrapMat, scrapCount);
    const cWhite = new THREE.Color(0xdccbb8);
    const cBlood = new THREE.Color(0xa61018);
    for (let i = 0; i < scrapCount; i++) {
      const scrap: FloatingPaperScrap = {
        x: -7.5 + ((i * 2.317) % 15.0),
        y: 0.35 + ((i * 0.731) % 2.95),
        z: -19.5 + ((i * 3.173) % 22.8),
        phase: i * 1.37,
        speed: 0.24 + (i % 5) * 0.07,
        radius: 0.22 + (i % 4) * 0.11,
      };
      this.ashScraps.push(scrap);
      this.ashInstanced.setColorAt(i, i % 3 === 0 ? cBlood : cWhite);
    }
    if (this.ashInstanced.instanceColor) this.ashInstanced.instanceColor.needsUpdate = true;
    this.group.add(this.ashInstanced);

    this.group.traverse((o) => o.layers.set(LAYER_SPIRIT));
    this.group.visible = false;
    scene.add(this.group);
  }

  private hauntAltar() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x231110 });
    const cord = new THREE.MeshBasicMaterial({ color: 0xa7151a });
    const coins = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.018, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xcdb485, side: THREE.DoubleSide }),
      36
    );
    const coin = new THREE.Object3D();
    let index = 0;
    for (const side of [-1, 1]) {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 384;
      const c = canvas.getContext('2d')!;
      c.fillStyle = '#130a0a';
      c.fillRect(0, 0, 96, 384);
      c.lineWidth = 4;
      c.strokeStyle = c.fillStyle = '#bf985d';
      c.strokeRect(5, 5, 86, 374);
      c.textAlign = 'center';
      c.font = 'bold 48px SimSun, serif';
      [...(side < 0 ? '沈紅綾之靈位' : '無名氏之靈位')].forEach((ch, i) => c.fillText(ch, 48, 58 + i * 56));
      const ink = new THREE.CanvasTexture(canvas);
      ink.colorSpace = THREE.SRGBColorSpace;
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.74), new THREE.MeshBasicMaterial({ map: ink }));
      plaque.position.set(side * 0.41, 1.38, -15.62);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.2), wood);
      foot.position.set(side * 0.41, 0.97, -15.66);
      this.group.add(plaque, foot);
      for (let i = 0; i < 6; i++) {
        const x = side * (0.78 + i * 0.16);
        const z = -15.48 + 0.56 * sin(i * 4);
        const len = 1.45 + 0.71 * cos(i * 4 + side);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, len, 5), cord);
        rope.position.set(x, 3.45 - len * 0.5, z);
        this.group.add(rope);
        for (let k = 0; k < 3; k++) {
          coin.position.set(x, 3.45 - len + k * 0.19, z + 0.01);
          coin.rotation.set(0.21 * sin(i), 0.53 * cos(k + i), i);
          coin.updateMatrix();
          coins.setMatrixAt(index++, coin.matrix);
        }
      }
    }
    this.group.add(coins);
  }

  /**
   * Transforms EVERY room (West Wing, East Wing, Kitchen, Guest Parlor, Backyard Well, Sky)
   * into a spine-chilling Chinese folklore nightmare when wearing the Red Veil!
   */
  private hauntAllRooms(headGeo: THREE.BufferGeometry, headMat: THREE.Material): THREE.Mesh {
    // A. West Wing Haunted Vanity Mirror Face (-4.7, 1.24, -9.04 facing -Z into room!)
    const mirrorGhostMat = new THREE.MeshBasicMaterial({
      map: createMirrorGhostFaceTexture(),
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const mirrorGhost = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.5), mirrorGhostMat);
    mirrorGhost.position.set(-4.7, 1.24, -9.035);
    mirrorGhost.rotation.y = PI;
    this.group.add(mirrorGhost);

    // B. Cursed Dripping Blood Calligraphy Walls across ALL 4 side rooms!
    const wallScrawls: [number, number, number, number, number, number, string[], boolean][] = [
      // West Wing (闺房)
      [-8.05, 2.02, -10.5, 1.85, 1.7, PI / 2, ['陪 葬', '别 走'], true],
      [-5.1, 1.98, -15.64, 1.65, 1.55, 0, ['镜 中 有 人'], false],
      // East Wing (纸扎偏厅)
      [8.05, 2.04, -11.4, 2.0, 1.8, -PI / 2, ['纸 人 活 了', '莫 回 头'], false],
      [4.5, 1.95, -15.64, 1.65, 1.5, 0, ['冥 婚 大 吉'], false],
      // Kitchen (老灶房)
      [8.05, 2.05, -3.55, 1.85, 1.65, -PI / 2, ['替 身', '祭 灶'], true],
      [2.05, 1.85, 1.2, 1.75, 1.5, PI / 2, ['锅 里 有 人'], false],
      // Guest Parlor (会客厅) — cursed blood scroll directly replacing the crooked wall painting!
      [-8.01, 2.02, -2.5, 1.24, 1.62, PI / 2, ['冥 婚', '入 席'], true],
    ];
    for (const [x, y, z, w, h, rotY, textLines, big] of wallScrawls) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          map: createCursedBloodScrawlTexture(textLines, big),
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      );
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      this.group.add(mesh);
    }

    // C. Bloody Footprints crawling out from under West Bed, Kitchen Stove & Parlor Table!
    const footprintsMat = new THREE.MeshBasicMaterial({
      map: createBloodyFootprintsTexture(),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    for (const [x, z, rotZ, scaleY] of [
      [-4.65, -11.4, -PI / 2, 1.2],   // Out from under West canopy bed toward corridor door!
      [6.1, -1.2, PI / 2, 1.15],      // Out from Kitchen twin-wok stove!
      [5.4, -11.4, PI / 2, 1.25],     // From East Wing paper effigies toward room center!
      [-4.9, -4.4, 0, 1.15],          // Across Reception Parlor floor!
    ] as [number, number, number, number][]) {
      const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.9 * scaleY), footprintsMat);
      trail.rotation.x = -PI / 2;
      trail.rotation.z = rotZ;
      trail.position.set(x, 0.016, z);
      this.group.add(trail);
    }

    // D. Pale Spectral Clawing Hands (ONE InstancedMesh across the entire mansion = 1 draw call!)
    //    Reaching out from: West Bed bottom, Kitchen Rice Vat, Kitchen Open Wok, Parlor Table, Backyard Well!
    const handGeo = createGhostHandGeometry();
    const handMat = new THREE.MeshStandardMaterial({
      color: 0xd0d4cf,
      emissive: 0x3b1216,
      emissiveIntensity: 0.55,
      roughness: 0.78,
    });
    const handTransforms: [number, number, number, number, number, number, number][] = [
      // 4 hands clawing out from under West Canopy Bed (facing +X)
      [-5.82, 0.07, -12.05, 0.25, 0.2, -1.35, 1.15],
      [-5.78, 0.06, -11.6, -0.18, -0.35, -1.42, 1.22],
      [-5.84, 0.07, -11.15, 0.3, 0.15, -1.38, 1.1],
      [-5.8, 0.06, -10.72, -0.22, 0.4, -1.44, 1.18],
      // 3 pale hands thrusting straight UP out of the Kitchen Rice Vat (7.38, 0.80, -4.65)!
      [7.28, 0.84, -4.72, 0.18, 0.4, 0.16, 1.25],
      [7.46, 0.9, -4.58, -0.24, -0.6, -0.14, 1.32],
      [7.35, 0.82, -4.52, 0.12, 2.2, 0.22, 1.15],
      // 2 hands reaching out of Kitchen open right wok (7.48, 0.87, -0.52)
      [7.42, 0.92, -0.58, 0.22, -1.1, 0.18, 1.18],
      [7.52, 0.88, -0.44, -0.18, 1.4, -0.2, 1.12],
      // 3 hands crawling out from under Parlor Banquet Table (-4.9, 0, -2.5)
      [-4.2, 0.06, -2.85, 0.2, 0.4, -1.4, 1.15],
      [-4.22, 0.06, -2.18, -0.15, -0.3, -1.45, 1.2],
      [-5.15, 0.06, -1.78, 1.42, 0.1, 0.2, 1.15],
      // 6 pale clawing hands gripping & climbing OVER the Backyard Stone Well rim (0, 0.86, -19.35)!
      [-0.62, 0.9, -19.35, 0.25, PI / 2, -0.48, 1.3],
      [0.62, 0.9, -19.35, 0.22, -PI / 2, 0.45, 1.3],
      [-0.36, 0.92, -18.78, -0.42, 0.4, 0.18, 1.28],
      [0.36, 0.91, -18.78, -0.46, -0.4, -0.18, 1.32],
      [-0.28, 0.89, -19.9, 0.44, PI - 0.3, 0.15, 1.24],
      [0.32, 0.9, -19.88, 0.42, PI + 0.3, -0.15, 1.26],
    ];
    const handInstances = new THREE.InstancedMesh(handGeo, handMat, handTransforms.length);
    const dummy = new THREE.Object3D();
    handTransforms.forEach(([x, y, z, rx, ry, rz, s], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      handInstances.setMatrixAt(idx, dummy.matrix);
    });
    handInstances.instanceMatrix.needsUpdate = true;
    this.group.add(handInstances);

    // E. Blood Pools saturating Kitchen Rice Vat & Twin Woks + Drowned Ghost Face in Wok & Backyard Well!
    const bloodPoolMat = new THREE.MeshBasicMaterial({
      color: 0x5c0307,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    // Blood pool over rice vat
    const vatBlood = new THREE.Mesh(new THREE.CircleGeometry(0.39, 16), bloodPoolMat);
    vatBlood.rotation.x = -PI / 2;
    vatBlood.position.set(7.38, 0.825, -4.65);
    this.group.add(vatBlood);
    // Blood pools inside both kitchen iron woks
    for (const wz of [-1.88, -0.52]) {
      const wokBlood = new THREE.Mesh(new THREE.CircleGeometry(0.41, 16), bloodPoolMat);
      wokBlood.rotation.x = -PI / 2;
      wokBlood.position.set(7.48, 0.875, wz);
      this.group.add(wokBlood);
    }
    // Drowned staring pale face peeking UP out of the open right wok!
    const wokHead = new THREE.Mesh(headGeo, headMat);
    wokHead.position.set(7.45, 0.84, -0.52);
    wokHead.rotation.set(-PI / 2.2, -PI / 2, 0);
    wokHead.scale.setScalar(0.88);
    this.group.add(wokHead);

    // Sunken pale long-haired ghost head peeking OVER the Backyard Well opening staring at you!
    const wellGhostPivot = new THREE.Group();
    wellGhostPivot.position.set(0, 0.96, -19.12);
    const wellSkull = new THREE.Mesh(headGeo, headMat);
    wellSkull.scale.setScalar(1.22);
    const wellHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10).scale(1.15, 2.2, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x090507, roughness: 0.95 })
    );
    wellHair.position.set(0, -0.14, -0.09);
    wellGhostPivot.add(wellSkull, wellHair);
    this.group.add(wellGhostPivot);
    this.trackingHeads.push(wellGhostPivot);

    // F. East Wing Haunted Paper Effigies: Glowing Crimson Pupils + 3 Floating Disembodied Paper Heads!
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xff1620 });
    const pupilGeo = new THREE.SphereGeometry(0.015, 8, 8);
    for (const [ex, ey, ez] of [
      [6.82, 1.54, -9.84],
      [6.82, 1.54, -9.76],
      [6.82, 1.54, -13.04],
      [6.82, 1.54, -12.96],
    ]) {
      const eye = new THREE.Mesh(pupilGeo, pupilMat);
      eye.position.set(ex, ey, ez);
      this.group.add(eye);
    }
    // 3 eerie floating pale paper heads hovering in East Wing shadows — all rotate to track the player!
    for (const [hx, hy, hz] of [
      [3.35, 2.55, -14.65],
      [7.25, 2.68, -7.45],
      [6.4, 2.38, -14.85],
    ]) {
      const floatHead = new THREE.Group();
      floatHead.position.set(hx, hy, hz);
      const hm = new THREE.Mesh(headGeo, headMat);
      hm.scale.setScalar(1.18);
      floatHead.add(hm);
      this.group.add(floatHead);
      this.trackingHeads.push(floatHead);
    }

    // G. Hanging Tattered Chinese White Funeral Banners (白幡 / 招魂幡) swaying from ceilings across ALL rooms!
    const bannerTexA = createFuneralBannerTexture('奠');
    const bannerTexB = createFuneralBannerTexture('冥婚');
    const bannerTexC = createFuneralBannerTexture('招魂');
    const bannerMatA = new THREE.MeshBasicMaterial({
      map: bannerTexA,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bannerMatB = new THREE.MeshBasicMaterial({
      map: bannerTexB,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bannerMatC = new THREE.MeshBasicMaterial({
      map: bannerTexC,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bannerMats = [bannerMatA, bannerMatB, bannerMatC];
    const bannerGeo = new THREE.PlaneGeometry(0.42, 1.55);
    bannerGeo.translate(0, -0.78, 0);

    const bannerSpots: [number, number, number, number, number][] = [
      // West Wing (闺房)
      [-6.1, 3.45, -10.1, 0.35, 0],
      [-3.5, 3.45, -13.9, -0.5, 1],
      // East Wing (纸扎偏厅)
      [3.4, 3.45, -10.2, -0.3, 0],
      [6.2, 3.45, -13.6, 0.45, 2],
      [5.0, 3.45, -8.2, 0.1, 1],
      // Kitchen (老灶房)
      [4.2, 3.45, -3.8, 0.4, 2],
      [5.8, 3.45, 1.4, -0.35, 0],
      // Guest Parlor (会客厅)
      [-4.9, 3.45, -2.5, 0.2, 1],
      [-6.5, 3.45, -5.8, 0.6, 0],
      [-3.5, 3.45, 1.2, -0.4, 2],
      // Main Corridor overhead
      [-0.85, 3.45, -6.2, 0.15, 0],
      [0.85, 3.45, -11.4, -0.2, 1],
      // Backyard eaves
      [-3.2, 3.35, -16.18, 0, 2],
      [0.0, 3.35, -16.18, 0, 0],
      [3.2, 3.35, -16.18, 0, 1],
    ];
    bannerSpots.forEach(([x, y, z, rotY, matIdx], idx) => {
      const banner = new THREE.Mesh(bannerGeo, bannerMats[matIdx]);
      banner.position.set(x, y, z);
      banner.rotation.y = rotY;
      this.group.add(banner);
      this.swayingBanners.push({ obj: banner, phase: idx * 1.13, baseRotY: rotY });
    });

    // H. Blinking Crimson-Pale Staring Eyes Lurking in Dark Upper Corners across the Mansion!
    const cornerEyeGeo = new THREE.CircleGeometry(0.022, 8);
    const cornerSpots: [number, number, number, number][] = [
      [-7.92, 2.95, -15.4, PI / 4],    // West Wing NW dark corner
      [-7.92, 2.9, -8.95, 3 * PI / 4], // West Wing SW dark corner
      [7.92, 2.95, -15.4, -PI / 4],    // East Wing NE dark corner
      [7.92, 2.9, 3.45, -3 * PI / 4],  // Kitchen SE dark corner
      [-7.92, 2.95, 3.4, 3 * PI / 4],  // Parlor SW dark corner
      [1.72, 3.05, -15.4, -PI / 4],    // Main Corridor rear dark corner
    ];
    for (const [cx, cy, cz, rotY] of cornerSpots) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff2830,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.cornerEyeMats.push(mat);
      const pair = new THREE.Group();
      pair.position.set(cx, cy, cz);
      pair.rotation.y = rotY;
      const eL = new THREE.Mesh(cornerEyeGeo, mat);
      eL.position.x = -0.055;
      const eR = new THREE.Mesh(cornerEyeGeo, mat);
      eR.position.x = 0.055;
      pair.add(eL, eR);
      this.group.add(pair);
    }

    // I. Giant Blood-Red Full Moon in the Sky (replaces silver moon visually under the Red Veil!)
    const bloodMoon = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 11.6),
      new THREE.MeshBasicMaterial({
        map: createBloodMoonTexture(),
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        fog: false,
      })
    );
    bloodMoon.position.set(-6, 39, -10);
    bloodMoon.lookAt(0, 1.6, -7);
    this.group.add(bloodMoon);

    return mirrorGhost;
  }

  reset() {
    this.wears = this.linger = 0;
    this.worn = this.group.visible = this.stray.visible = false;
  }

  update(dt: number, wearing: boolean, eye: THREE.Vector3, escape: boolean) {
    if (wearing && !this.worn) this.wears++;
    if (!wearing && this.worn && this.wears === 2 && !escape) {
      const witness = this.poses.reduce((best, p) =>
        p.position.distanceToSquared(eye) < best.position.distanceToSquared(eye) ? p : best
      );
      this.stray.position.set(witness.position.x, 0, witness.position.z);
      this.stray.rotation.y = witness.rotation.y;
      this.linger = 2.4;
    }
    this.worn = this.group.visible = wearing;
    this.linger = wearing || escape ? 0 : Math.max(0, this.linger - dt);
    this.stray.visible = this.linger > 0;
    if (!wearing) return;

    this.elapsed += dt;
    const t = this.elapsed;

    for (const face of this.lanternFaces) {
      face.position.z = eye.z > face.parent!.position.z ? 0.123 : -0.123;
      face.rotation.y = face.position.z > 0 ? 0 : PI;
      face.rotation.x = 0.25;
    }

    // Main corridor paper mourners turn their heads to track the player
    this.poses.forEach((p, i) => {
      const dx = eye.x - p.position.x;
      const dz = eye.z - p.position.z;
      const watch = this.wears > 1 || escape;
      p.rotation.set(
        watch ? -Math.atan2(eye.y - p.position.y, Math.hypot(dx, dz)) : 0.91,
        watch ? Math.atan2(dx, dz) : -Math.sign(p.position.x) * 1.36,
        watch ? 0.21 * sin(i * 5.7) : 0
      );
      p.updateMatrix();
      this.heads.setMatrixAt(i, p.matrix);
    });
    this.heads.instanceMatrix.needsUpdate = true;

    // Floating East Wing paper heads, Backyard Well ghost & Parlor Banquet guests slowly stare straight at you!
    const tmpWorld = new THREE.Vector3();
    for (let i = 0; i < this.trackingHeads.length; i++) {
      const head = this.trackingHeads[i];
      head.getWorldPosition(tmpWorld);
      head.lookAt(eye.x, eye.y - 0.08, eye.z);
      head.rotateZ(sin(t * 0.9 + i * 2.1) * 0.18);
    }

    // Haunted mirror face subtly breathes & tilts creepily when you look at the vanity!
    this.mirrorGhostMesh.rotation.z = sin(t * 1.15) * 0.09;
    const mMat = this.mirrorGhostMesh.material as THREE.MeshBasicMaterial;
    mMat.opacity = 0.78 + 0.2 * sin(t * 2.6);

    // Hanging funeral white banners sway eerily in the underworld draft
    for (const b of this.swayingBanners) {
      b.obj.rotation.x = sin(t * 1.35 + b.phase) * 0.12;
      b.obj.rotation.z = cos(t * 0.92 + b.phase * 1.4) * 0.08;
      b.obj.rotation.y = b.baseRotY + sin(t * 0.55 + b.phase) * 0.14;
    }

    // Drifting underworld joss paper & blood-ash scraps spiraling through the air
    for (let i = 0; i < this.ashScraps.length; i++) {
      const s = this.ashScraps[i];
      let y = s.y - ((t * s.speed + s.phase) % 3.1);
      if (y < 0.12) y += 3.1;
      this.ashDummy.position.set(
        s.x + sin(t * 0.9 + s.phase) * s.radius,
        y,
        s.z + cos(t * 0.75 + s.phase) * s.radius
      );
      this.ashDummy.rotation.set(t * 1.2 + s.phase, t * 0.85 + s.phase, sin(t + s.phase));
      this.ashDummy.updateMatrix();
      this.ashInstanced.setMatrixAt(i, this.ashDummy.matrix);
    }
    this.ashInstanced.instanceMatrix.needsUpdate = true;

    // Corner lurking ghost eyes blink erratically in the dark
    for (let i = 0; i < this.cornerEyeMats.length; i++) {
      const blinkWave = sin(t * 0.65 + i * 2.3);
      const blink = blinkWave > 0.92 ? 0.06 : 0.65 + 0.3 * sin(t * 2.4 + i);
      this.cornerEyeMats[i].opacity = blink;
    }
  }
}
