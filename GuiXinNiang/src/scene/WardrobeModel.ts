import * as THREE from 'three';
import { mergeGroupMeshesLocal } from './SceneOptimizer';

/**
 * Rich warm reddish-walnut antique wood grain Canvas texture (老红木/花梨木纹).
 */
function createAntiqueRosewoodTexture(withVerticalPlanks = false): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, w, 0);
  base.addColorStop(0, '#5a2a1d');
  base.addColorStop(0.35, '#6c3424');
  base.addColorStop(0.7, '#542519');
  base.addColorStop(1, '#632f20');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Fine organic vertical wood grain streaks
  for (let i = 0; i < 160; i++) {
    const x = (i / 160) * w + Math.sin(i * 3.7) * 4;
    const alpha = 0.08 + (i % 5) * 0.03;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(148, 76, 48, ${alpha})` : `rgba(26, 9, 5, ${alpha * 1.4})`;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + Math.sin(i * 1.3) * 8,
      h * 0.33,
      x - Math.cos(i * 1.9) * 8,
      h * 0.66,
      x + Math.sin(i * 2.1) * 4,
      h
    );
    ctx.stroke();
  }

  // Plank seams for interior/back tongue-and-groove boards (matching view 03 & 04!)
  if (withVerticalPlanks) {
    const planks = 6;
    for (let p = 1; p < planks; p++) {
      const px = (p / planks) * w;
      ctx.fillStyle = 'rgba(18, 6, 4, 0.72)';
      ctx.fillRect(px - 2, 0, 4, h);
      ctx.fillStyle = 'rgba(165, 92, 60, 0.22)';
      ctx.fillRect(px + 2, 0, 2, h);
    }
  }

  // Soft edge vignette for carved depth
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18, 6, 3, 0.35)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-detail carved lower door panel texture: recessed mitered frame, corner Chinese
 * key-fret (回纹) moldings, and central carved cloud-peony relief medallion (matching view 01!).
 */
function createCarvedLowerDoorTexture(): THREE.CanvasTexture {
  const w = 384;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base wood tone
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#622e20');
  bg.addColorStop(0.5, '#542519');
  bg.addColorStop(1, '#441d13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Vertical wood grain
  for (let i = 0; i < 90; i++) {
    const x = (i / 90) * w;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(22, 8, 4, 0.16)' : 'rgba(145, 74, 46, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + Math.sin(i) * 4, h);
    ctx.stroke();
  }

  // Deep beveled recessed panel border
  ctx.strokeStyle = 'rgba(20, 7, 4, 0.85)';
  ctx.lineWidth = 12;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.strokeStyle = 'rgba(165, 92, 58, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Corner Chinese key-fret (回纹角花) reliefs
  const drawCornerFret = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = 'rgba(155, 84, 52, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 48);
    ctx.lineTo(0, 0);
    ctx.lineTo(48, 0);
    ctx.moveTo(14, 34);
    ctx.lineTo(14, 14);
    ctx.lineTo(34, 14);
    ctx.lineTo(34, 24);
    ctx.lineTo(24, 24);
    ctx.stroke();
    ctx.restore();
  };
  drawCornerFret(34, 34, 1, 1);
  drawCornerFret(w - 34, 34, -1, 1);
  drawCornerFret(34, h - 34, 1, -1);
  drawCornerFret(w - 34, h - 34, -1, -1);

  // Central carved vertical auspicious cloud-scroll medallion (雕花如意纹)
  const cx = w / 2;
  const cy = h / 2;
  ctx.save();
  ctx.translate(cx, cy);

  // Shadow pass for 3D bas-relief depth
  const drawMedallionPaths = (ox: number, oy: number, stroke: string, fill: string, lw: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';

    // Outer scalloped ogee diamond/cloud cartouche
    ctx.beginPath();
    ctx.moveTo(0, -145);
    ctx.bezierCurveTo(64, -110, 96, -54, 78, 0);
    ctx.bezierCurveTo(96, 54, 64, 110, 0, 145);
    ctx.bezierCurveTo(-64, 110, -96, 54, -78, 0);
    ctx.bezierCurveTo(-96, -54, -64, -110, 0, -145);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner scrolled ruyi/peony flourishes
    for (const sy of [-1, 1]) {
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, sy * 22);
        ctx.bezierCurveTo(sx * 46, sy * 16, sx * 56, sy * 64, sx * 22, sy * 88);
        ctx.bezierCurveTo(sx * 6, sy * 98, sx * 24, sy * 114, 0, sy * 124);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx * 28, sy * 46, 12, 0, Math.PI * 1.4);
        ctx.stroke();
      }
    }

    // Center lotus boss
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawMedallionPaths(4, 5, 'rgba(18, 6, 3, 0.82)', 'rgba(34, 13, 8, 0.52)', 7);
  drawMedallionPaths(0, 0, 'rgba(156, 85, 52, 0.72)', 'rgba(98, 46, 31, 0.45)', 5);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Carved horizontal relief frieze texture (顶部/中腰雕花绦环板) matching view 01!
 */
function createCarvedFriezeTexture(): THREE.CanvasTexture {
  const w = 384;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#55261a';
  ctx.fillRect(0, 0, w, h);

  // Recessed frame shadow & highlight
  ctx.strokeStyle = 'rgba(20, 7, 4, 0.85)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(158, 86, 54, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Symmetrical carved cloud/bat scroll relief across horizontal frieze
  const drawScroll = (ox: number, oy: number, color: string, lw: number) => {
    ctx.save();
    ctx.translate(w / 2 + ox, h / 2 + oy);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(sx * 36, -34, sx * 76, -28, sx * 96, 0);
      ctx.bezierCurveTo(sx * 116, 26, sx * 140, 14, sx * 144, -8);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(sx * 24, 6);
      ctx.quadraticCurveTo(sx * 52, 30, sx * 82, 12);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  drawScroll(3, 4, 'rgba(20, 7, 4, 0.8)', 7);
  drawScroll(0, 0, 'rgba(158, 88, 54, 0.72)', 4.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Shared cached textures & materials so all 4 wardrobes share minimal GPU memory!
let sharedWardrobeMats: {
  woodMat: THREE.MeshStandardMaterial;
  plankMat: THREE.MeshStandardMaterial;
  lowerDoorMat: THREE.MeshStandardMaterial;
  friezeMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  darkBrassMat: THREE.MeshStandardMaterial;
} | null = null;

function getWardrobeMaterials() {
  if (sharedWardrobeMats) return sharedWardrobeMats;

  const woodTex = createAntiqueRosewoodTexture(false);
  const plankTex = createAntiqueRosewoodTexture(true);
  const lowerDoorTex = createCarvedLowerDoorTexture();
  const friezeTex = createCarvedFriezeTexture();

  // Warm reddish-walnut with subtle warm ambient lift so every carving reads clearly in the dark mansion!
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    emissive: 0x2a130b,
    emissiveMap: woodTex,
    emissiveIntensity: 0.62,
    roughness: 0.68,
    metalness: 0.06,
  });

  const plankMat = new THREE.MeshStandardMaterial({
    map: plankTex,
    emissive: 0x220f08,
    emissiveMap: plankTex,
    emissiveIntensity: 0.55,
    roughness: 0.74,
    metalness: 0.05,
  });

  const lowerDoorMat = new THREE.MeshStandardMaterial({
    map: lowerDoorTex,
    emissive: 0x2b130b,
    emissiveMap: lowerDoorTex,
    emissiveIntensity: 0.66,
    roughness: 0.64,
    metalness: 0.07,
  });

  const friezeMat = new THREE.MeshStandardMaterial({
    map: friezeTex,
    emissive: 0x2b130b,
    emissiveMap: friezeTex,
    emissiveIntensity: 0.66,
    roughness: 0.64,
    metalness: 0.07,
  });

  // Aged tarnished antique brass hardware (包角、合页、云纹大圆铜面叶、拉手、横插销)
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4b163,
    emissive: 0x4a3510,
    emissiveIntensity: 0.78,
    roughness: 0.36,
    metalness: 0.78,
  });

  const darkBrassMat = new THREE.MeshStandardMaterial({
    color: 0x997938,
    emissive: 0x302108,
    emissiveIntensity: 0.55,
    roughness: 0.44,
    metalness: 0.74,
  });

  sharedWardrobeMats = { woodMat, plankMat, lowerDoorMat, friezeMat, brassMat, darkBrassMat };
  return sharedWardrobeMats;
}

/**
 * Builds an L-shaped scalloped antique-brass corner bracket (如意包角) flush on a cabinet corner
 * with zero coplanar overlap between horizontal, vertical & side-wrap arms!
 */
function createBrassCornerBracket(
  brassMat: THREE.Material,
  darkBrassMat: THREE.Material,
  dirY: 1 | -1,
  dirZ: 1 | -1
): THREE.Group {
  const g = new THREE.Group();
  const armLen = 0.145;
  const armW = 0.044;
  const t = 0.012;

  // Horizontal arm along Z (covers the corner square itself)
  const hArm = new THREE.Mesh(new THREE.BoxGeometry(t, armW, armLen), brassMat);
  hArm.position.set(0, 0, dirZ * (armLen / 2 - armW / 2));
  // Vertical arm starts cleanly right after hArm (zero overlapping corner box!)
  const vLen = armLen - armW;
  const vArm = new THREE.Mesh(new THREE.BoxGeometry(t, vLen, armW), brassMat);
  vArm.position.set(0, dirY * (armW / 2 + vLen / 2), 0);

  // Side wrap along +X (offset outward by 1mm on side face so never coplanar with wood or front arms)
  const sideZ = -dirZ * (armW / 2 + 0.004);
  const sideWrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, armW, t), brassMat);
  sideWrap.position.set(0.056, 0, sideZ);
  const sideVert = new THREE.Mesh(new THREE.BoxGeometry(armW, vLen, t), brassMat);
  sideVert.position.set(0.023, dirY * (armW / 2 + vLen / 2), sideZ);

  // Decorative brass rivet studs
  const rivetGeo = new THREE.SphereGeometry(0.007, 6, 6);
  for (const [ry, rz] of [
    [0, 0],
    [dirY * 0.088, 0],
    [0, dirZ * 0.088],
  ]) {
    const r = new THREE.Mesh(rivetGeo, darkBrassMat);
    r.position.set(-t * 0.65, ry, rz);
    g.add(r);
  }

  g.add(vArm, hArm, sideWrap, sideVert);
  return g;
}

/**
 * Builds a museum-grade Antique Chinese Carved Wooden Hiding Wardrobe (藏匿老木柜)
 * strictly matching the 4-view reference sheet:
 * - Local model faces -X (matching Main Corridor & Wing Wardrobe orientation)
 * - Tiered stepped cornice + carved frieze + 4 raised legs with scalloped apron
 * - 4-tier door panels (top carved transom, genuine see-through lattice peeking window,
 *   middle carved frieze, lower carved medallion panel)
 * - Split scalloped circular brass lockplate + twin ring pulls + horizontal sliding bolt + 4 hinges + 4 corner brackets
 * - Full interior: planked back wall, upper shelf, wooden coat bar & 5 curved brass coat hooks!
 */
/**
 * Generates dense, realistic multi-slash raw-wood claw gouges (密布木头本色爪痕，无血爪印)
 * showing 5 frantic diagonal & criss-crossing claw strikes tearing through dark rosewood lacquer.
 */
function createWoodClawScratchTexture(mirror: boolean, denseTop = true): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  // Dense layered claw gouges (primary 4-finger diagonal slash + second overlapping steeper frantic slash!)
  const claws = denseTop
    ? [
        // Primary deep 4-claw rake
        { x0: 66, y0: 26, x1: 234, y1: 222, width: 13, bend: 20 },
        { x0: 122, y0: 16, x1: 294, y1: 234, width: 16, bend: 24 },
        { x0: 184, y0: 18, x1: 350, y1: 230, width: 15, bend: 22 },
        { x0: 244, y0: 30, x1: 402, y1: 218, width: 12, bend: 18 },
        // Secondary overlapping furious slashes from repeated 5-hit clawing!
        { x0: 152, y0: 22, x1: 256, y1: 236, width: 11, bend: -14 },
        { x0: 214, y0: 14, x1: 320, y1: 240, width: 13, bend: -16 },
        { x0: 278, y0: 18, x1: 382, y1: 232, width: 12, bend: -12 },
        { x0: 338, y0: 34, x1: 442, y1: 214, width: 10, bend: -10 },
      ]
    : [
        // Middle waist panel: trailing claws dragging off the lower edge of the upper slash
        { x0: 74, y0: 18, x1: 196, y1: 216, width: 12, bend: 14 },
        { x0: 136, y0: 12, x1: 262, y1: 228, width: 14, bend: 18 },
        { x0: 202, y0: 14, x1: 324, y1: 224, width: 13, bend: 16 },
        { x0: 268, y0: 26, x1: 380, y1: 206, width: 10, bend: 12 },
        { x0: 168, y0: 20, x1: 244, y1: 218, width: 9, bend: -10 },
        { x0: 232, y0: 16, x1: 312, y1: 220, width: 10, bend: -12 },
      ];

  const evalQuad = (
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    t: number
  ) => {
    const it = 1 - t;
    return {
      x: it * it * x0 + 2 * it * t * cx + t * t * x1,
      y: it * it * y0 + 2 * it * t * cy + t * t * y1,
    };
  };

  for (const claw of claws) {
    const cx = (claw.x0 + claw.x1) * 0.5 + claw.bend;
    const cy = (claw.y0 + claw.y1) * 0.5 - 8;
    const steps = 38;

    // 1) Dark chipped lacquer trough shadow around the gouge
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const taper = Math.sin(t0 * Math.PI) ** 0.72;
      const p0 = evalQuad(claw.x0, claw.y0, cx, cy, claw.x1, claw.y1, t0);
      const p1 = evalQuad(claw.x0, claw.y0, cx, cy, claw.x1, claw.y1, t1);

      ctx.strokeStyle = 'rgba(24, 9, 4, 0.88)';
      ctx.lineWidth = Math.max(1.2, claw.width * 1.38 * taper);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // 2) Warm medium raw-wood inner groove
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const taper = Math.sin(t0 * Math.PI) ** 0.78;
      const p0 = evalQuad(claw.x0, claw.y0, cx, cy, claw.x1, claw.y1, t0);
      const p1 = evalQuad(claw.x0, claw.y0, cx, cy, claw.x1, claw.y1, t1);

      ctx.strokeStyle = 'rgba(182, 134, 84, 0.96)';
      ctx.lineWidth = Math.max(0.8, claw.width * 0.92 * taper);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // 3) Bright freshly splintered pale inner cedar-wood core + fibrous wood splinters
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const taper = Math.sin(t0 * Math.PI) ** 0.95;
      const p0 = evalQuad(claw.x0, claw.y0, cx, cy, claw.x1, claw.y1, t0);
      const p1 = evalQuad(claw.x0, claw.y0, cx, cy, claw.x1, claw.y1, t1);

      ctx.strokeStyle = 'rgba(232, 198, 150, 0.95)';
      ctx.lineWidth = Math.max(0.5, claw.width * 0.44 * taper);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x - 1, p0.y - 0.5);
      ctx.lineTo(p1.x - 1, p1.y - 0.5);
      ctx.stroke();

      if (i % 5 === 2 && taper > 0.45) {
        ctx.strokeStyle = 'rgba(210, 168, 116, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p0.x + (i % 2 === 0 ? 9 : -8), p0.y + 10);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedClawScratchMats: {
  topL: THREE.MeshStandardMaterial;
  topR: THREE.MeshStandardMaterial;
  midL: THREE.MeshStandardMaterial;
  midR: THREE.MeshStandardMaterial;
} | null = null;

function getWardrobeClawScratchMaterials() {
  if (cachedClawScratchMats) return cachedClawScratchMats;
  const makeMat = (mirror: boolean, denseTop: boolean) => {
    const tex = createWoodClawScratchTexture(mirror, denseTop);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0x3d2a16,
      emissiveMap: tex,
      emissiveIntensity: 0.48,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.98,
      side: THREE.FrontSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  };
  cachedClawScratchMats = {
    topL: makeMat(false, true),
    topR: makeMat(true, true),
    midL: makeMat(false, false),
    midR: makeMat(true, false),
  };
  return cachedClawScratchMats;
}

export function createAntiqueWardrobeModel(): {
  group: THREE.Group;
  doorPivotLeft: THREE.Group;
  doorPivotRight: THREE.Group;
  bloodMarks: THREE.Mesh[];
} {
  const { woodMat, plankMat, lowerDoorMat, friezeMat, brassMat, darkBrassMat } =
    getWardrobeMaterials();

  const depth = 0.92;
  const width = 1.36;
  const heightY = 2.3;
  const legH = 0.17;
  const bodyBottomY = legH;
  const bodyTopY = heightY - 0.12;
  const bodyH = bodyTopY - bodyBottomY;
  const panelT = 0.055;
  const frontX = -depth / 2 + 0.03;

  const group = new THREE.Group();

  // =========================================================================
  // 1. Cabinet Carcass: 4 Raised Legs, Scalloped Apron, Planked Back, Sides & Stepped Cornice
  // =========================================================================
  // 4 sturdy corner legs (height 0.17m)
  const legGeo = new THREE.BoxGeometry(0.09, legH, 0.09);
  for (const lx of [-depth / 2 + 0.05, depth / 2 - 0.05]) {
    for (const lz of [-width / 2 + 0.05, width / 2 - 0.05]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, legH / 2, lz);
      group.add(leg);
    }
  }

  // Carved scalloped apron rails under the cabinet base (front & sides, matching view 01 & 02!)
  const frontApron = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.075, width - 0.14), friezeMat);
  frontApron.position.set(-depth / 2 + 0.05, legH - 0.035, 0);
  const apronDropL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.16), woodMat);
  apronDropL.position.set(-depth / 2 + 0.05, legH - 0.085, -width / 2 + 0.16);
  const apronDropR = apronDropL.clone();
  apronDropR.position.z = width / 2 - 0.16;
  group.add(frontApron, apronDropL, apronDropR);

  // Side aprons
  for (const sz of [-width / 2 + 0.05, width / 2 - 0.05]) {
    const sApron = new THREE.Mesh(new THREE.BoxGeometry(depth - 0.14, 0.068, 0.04), woodMat);
    sApron.position.set(0, legH - 0.032, sz);
    group.add(sApron);
  }

  // Cabinet floor deck
  const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(depth - 0.02, 0.06, width - 0.02), plankMat);
  floorDeck.position.set(0, bodyBottomY + 0.03, 0);
  group.add(floorDeck);

  // Planked back wall + 3 exterior/interior horizontal battens (matching views 03 & 04!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(panelT, bodyH, width), plankMat);
  backWall.position.set(depth / 2 - panelT / 2, bodyBottomY + bodyH / 2, 0);
  group.add(backWall);

  for (const frac of [0.26, 0.54, 0.78]) {
    const batten = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, width - 0.08), woodMat);
    batten.position.set(depth / 2 + 0.01, bodyBottomY + bodyH * frac, 0);
    group.add(batten);
  }

  // Framed side panels (inset center board + outer stiles matching view 02!)
  for (const sideSign of [-1, 1]) {
    const sz = sideSign * (width / 2 - panelT / 2);
    const sideCore = new THREE.Mesh(new THREE.BoxGeometry(depth - 0.04, bodyH, panelT * 0.75), woodMat);
    sideCore.position.set(0, bodyBottomY + bodyH / 2, sz);
    // Front & back vertical side posts
    const postF = new THREE.Mesh(new THREE.BoxGeometry(0.085, bodyH, panelT + 0.014), woodMat);
    postF.position.set(-depth / 2 + 0.042, bodyBottomY + bodyH / 2, sz);
    const postB = postF.clone();
    postB.position.x = depth / 2 - 0.042;
    group.add(sideCore, postF, postB);
  }

  // Front top & bottom cabinet frame rails (trimmed cleanly between left & right side posts — ZERO overlap!)
  const clearInnerW = width - panelT * 2 - 0.02;
  const topRailFrame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.075, clearInnerW), woodMat);
  topRailFrame.position.set(-depth / 2 + 0.038, bodyTopY - 0.035, 0);
  const botRailFrame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.065, clearInnerW), woodMat);
  botRailFrame.position.set(-depth / 2 + 0.038, bodyBottomY + 0.032, 0);
  group.add(topRailFrame, botRailFrame);

  // Tiered stepped overhanging crown cornice + carved frieze (matching views 01-04!)
  const corniceFrieze = new THREE.Mesh(
    new THREE.BoxGeometry(depth + 0.04, 0.075, width + 0.04),
    friezeMat
  );
  corniceFrieze.position.set(-0.01, bodyTopY + 0.035, 0);
  const corniceMid = new THREE.Mesh(
    new THREE.BoxGeometry(depth + 0.1, 0.04, width + 0.1),
    woodMat
  );
  corniceMid.position.set(-0.02, bodyTopY + 0.085, 0);
  const corniceCap = new THREE.Mesh(
    new THREE.BoxGeometry(depth + 0.16, 0.042, width + 0.16),
    woodMat
  );
  corniceCap.position.set(-0.025, bodyTopY + 0.122, 0);
  group.add(corniceFrieze, corniceMid, corniceCap);

  // 4 Ornate L-shaped Antique Brass Corner Brackets (top-left, top-right, bottom-left, bottom-right!)
  const cornerRows: [number, 1 | -1][] = [
    [bodyTopY - 0.022, -1],
    [bodyBottomY + 0.022, 1],
  ];
  const cornerCols: [number, 1 | -1][] = [
    [-width / 2 + 0.022, 1],
    [width / 2 - 0.022, -1],
  ];
  for (const [by, dirY] of cornerRows) {
    for (const [bz, dirZ] of cornerCols) {
      const bracket = createBrassCornerBracket(brassMat, darkBrassMat, dirY, dirZ);
      bracket.position.set(-depth / 2 - 0.002, by, bz);
      group.add(bracket);
    }
  }

  // =========================================================================
  // 2. Authentic Interior Details (View 04: Upper Shelf, Coat Rod & 5 Brass Hooks)
  // =========================================================================
  const shelfY = bodyTopY - 0.34;
  const interiorShelf = new THREE.Mesh(
    new THREE.BoxGeometry(depth - 0.14, 0.038, width - 0.12),
    woodMat
  );
  interiorShelf.position.set(0.03, shelfY, 0);
  group.add(interiorShelf);

  const coatRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, width - 0.14, 10),
    woodMat
  );
  coatRod.rotation.x = Math.PI / 2;
  coatRod.position.set(0.08, shelfY - 0.11, 0);
  group.add(coatRod);

  // 5 curved antique brass coat hooks along the interior back rail
  const hookRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, width - 0.14), woodMat);
  hookRail.position.set(depth / 2 - 0.07, shelfY - 0.12, 0);
  group.add(hookRail);

  for (let i = -2; i <= 2; i++) {
    const hz = i * 0.21;
    const hookCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(depth / 2 - 0.08, shelfY - 0.12, hz),
      new THREE.Vector3(depth / 2 - 0.14, shelfY - 0.19, hz),
      new THREE.Vector3(depth / 2 - 0.17, shelfY - 0.14, hz)
    );
    const hook = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 8, 0.0055, 6, false), darkBrassMat);
    group.add(hook);
  }

  // =========================================================================
  // 3. 4-Tier Carved Double Doors with Genuine Peeking Lattice & Split Brass Lockplate
  // =========================================================================
  const doorW = (width - panelT * 2 - 0.03) / 2;
  const doorH = bodyH - 0.13;

  const makeOrnateDoor = (sideSign: 1 | -1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(frontX, bodyBottomY + 0.065, sideSign * (width / 2 - panelT - 0.008));

    const dir = -sideSign; // Points inward toward cabinet center seam
    const frameT = 0.044;
    const stileW = 0.066;
    const innerW = doorW - stileW * 2;
    const midZ = dir * (doorW / 2);

    // Outer & inner vertical door stiles
    const outerStile = new THREE.Mesh(new THREE.BoxGeometry(frameT, doorH, stileW), woodMat);
    outerStile.position.set(0, doorH / 2, dir * (stileW / 2));
    const innerStile = new THREE.Mesh(new THREE.BoxGeometry(frameT, doorH, stileW), woodMat);
    innerStile.position.set(0, doorH / 2, dir * (doorW - stileW / 2));
    pivot.add(outerStile, innerStile);

    // Horizontal dividing rails trimmed strictly BETWEEN outerStile & innerStile (ZERO corner Z-fighting!)
    const railFracs = [0.028, 0.445, 0.585, 0.835, 0.972];
    for (const rf of railFracs) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(frameT, 0.056, innerW), woodMat);
      rail.position.set(0, doorH * rf, midZ);
      pivot.add(rail);
    }

    // Tier 1 (Top Transom Carved Frieze Panel: 0.835 .. 0.972)
    const topPanelH = doorH * 0.115;
    const topPanel = new THREE.Mesh(new THREE.BoxGeometry(0.022, topPanelH, innerW), friezeMat);
    topPanel.position.set(0.005, doorH * 0.903, midZ);
    pivot.add(topPanel);

    // Tier 2 (Genuine Openwork Chinese Peeking Lattice Window: 0.585 .. 0.835)
    const winH = doorH * 0.22;
    const winCY = doorH * 0.71;
    // 5 crisp vertical wooden mullions (leaving real transparent peeking gaps!)
    for (let m = 1; m <= 5; m++) {
      const mz = dir * (stileW + innerW * (m / 6));
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.022, winH, 0.02), woodMat);
      mullion.position.set(0, winCY, mz);
      pivot.add(mullion);
    }
    // Two delicate horizontal lattice cross-bars (top & bottom fret bars matching View 01!)
    for (const barOff of [-winH * 0.34, winH * 0.34]) {
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, innerW), woodMat);
      crossBar.position.set(0, winCY + barOff, midZ);
      pivot.add(crossBar);
    }

    // Tier 3 (Middle Waist Carved Frieze Panel: 0.445 .. 0.585)
    const midPanelH = doorH * 0.115;
    const midPanel = new THREE.Mesh(new THREE.BoxGeometry(0.022, midPanelH, innerW), friezeMat);
    midPanel.position.set(0.005, doorH * 0.515, midZ);
    pivot.add(midPanel);

    // Tier 4 (Large Recessed Lower Carved Medallion Panel: 0.028 .. 0.445)
    const botPanelH = doorH * 0.388;
    const botPanel = new THREE.Mesh(new THREE.BoxGeometry(0.022, botPanelH, innerW), lowerDoorMat);
    botPanel.position.set(0.005, doorH * 0.236, midZ);
    pivot.add(botPanel);

    // 2 Ornate Antique Brass Hinges on outer door edge (upper & lower, matching View 01!)
    for (const hyFrac of [0.15, 0.84]) {
      const hingeLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.088, 0.072), brassMat);
      hingeLeaf.position.set(-frameT / 2 - 0.004, doorH * hyFrac, dir * 0.036);
      const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.096, 8), darkBrassMat);
      hingePin.position.set(-frameT / 2 - 0.006, doorH * hyFrac, 0);
      pivot.add(hingeLeaf, hingePin);
    }

    // Half of the Iconic Scalloped Circular Brass Lockplate (vertical split along meeting seam!)
    // After rotateZ(PI/2), y' = r*sin(theta), z' = r*cos(theta):
    // - Left door (sideSign = -1, dir = +1) extends in -Z from seam -> cos(theta) <= 0 -> [PI/2 .. 3PI/2]
    // - Right door (sideSign = +1, dir = -1) extends in +Z from seam -> cos(theta) >= 0 -> [-PI/2 .. +PI/2]
    const lockY = doorH * 0.515;
    const seamZ = dir * (doorW - 0.002);
    const halfPlateGeo = new THREE.CylinderGeometry(
      0.106,
      0.106,
      0.012,
      20,
      1,
      false,
      sideSign === -1 ? Math.PI / 2 : -Math.PI / 2,
      Math.PI
    );
    halfPlateGeo.rotateZ(Math.PI / 2);
    const halfPlate = new THREE.Mesh(halfPlateGeo, brassMat);
    halfPlate.position.set(-frameT / 2 - 0.008, lockY, seamZ);

    // Raised decorative scalloped border boss + hanging brass ring pull
    const pullBoss = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), darkBrassMat);
    pullBoss.position.set(-frameT / 2 - 0.018, lockY + 0.005, seamZ - dir * 0.044);
    const pullRing = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0075, 8, 16), brassMat);
    pullRing.rotation.y = Math.PI / 2;
    pullRing.position.set(-frameT / 2 - 0.023, lockY - 0.034, seamZ - dir * 0.044);
    pivot.add(halfPlate, pullBoss, pullRing);

    // Horizontal Antique Brass Sliding Bolt Latch below the circular lockplate (clean 6mm seam clearance!)
    const latchY = doorH * 0.39;
    const boltPlate = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.044, 0.076), darkBrassMat);
    boltPlate.position.set(-frameT / 2 - 0.008, latchY, seamZ - dir * 0.044);
    const boltKeeper = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.018), brassMat);
    boltKeeper.position.set(-frameT / 2 - 0.016, latchY, seamZ - dir * 0.036);
    pivot.add(boltPlate, boltKeeper);

    if (sideSign === -1) {
      // Sliding bolt rod mounted on left door spanning cleanly in front of both keepers
      const boltRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), brassMat);
      boltRod.rotation.x = Math.PI / 2;
      boltRod.position.set(-frameT / 2 - 0.019, latchY, seamZ - dir * 0.005);
      const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), brassMat);
      boltKnob.position.set(-frameT / 2 - 0.028, latchY, seamZ - dir * 0.068);
      pivot.add(boltRod, boltKnob);
    }

    return pivot;
  };

  const doorPivotLeft = makeOrnateDoor(-1);
  const doorPivotRight = makeOrnateDoor(1);
  // Batch the ~35 tiny door trim/slat/brass meshes per door into ~5 merged meshes (zero visual change!)
  mergeGroupMeshesLocal(doorPivotLeft);
  mergeGroupMeshesLocal(doorPivotRight);

  // Attach hidden raw-wood claw gouges strictly on UPPER & MIDDLE solid wooden panels where
  // her claws actually strike and drag (ZERO marks on the bottom panel, ZERO floating over lattice!)
  const { topL, topR, midL, midR } = getWardrobeClawScratchMaterials();
  const innerPanelW = doorW - 0.066 * 2;
  const topPanelH = doorH * 0.115;
  const midPanelH = doorH * 0.115;

  const clawMarks: THREE.Mesh[] = [];
  const addClawPanel = (
    pivot: THREE.Group,
    mat: THREE.MeshStandardMaterial,
    w: number,
    h: number,
    y: number,
    z: number
  ) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.y = -Math.PI / 2;
    m.position.set(-0.0075, y, z);
    m.visible = false;
    pivot.add(m);
    clawMarks.push(m);
  };

  // [0] Left Top dense multi-slash gouges (right above the lattice window)
  addClawPanel(doorPivotLeft, topL, innerPanelW * 0.92, topPanelH * 0.92, doorH * 0.903, doorW / 2);
  // [1] Right Top dense multi-slash gouges (right above the lattice window)
  addClawPanel(doorPivotRight, topR, innerPanelW * 0.92, topPanelH * 0.92, doorH * 0.903, -doorW / 2);
  // [2] Left Middle solid waist panel (cleanly outside the center circular brass lockplate!)
  addClawPanel(doorPivotLeft, midL, innerPanelW * 0.72, midPanelH * 0.88, doorH * 0.515, 0.255);
  // [3] Right Middle solid waist panel (cleanly outside the center circular brass lockplate!)
  addClawPanel(doorPivotRight, midR, innerPanelW * 0.72, midPanelH * 0.88, doorH * 0.515, -0.255);

  group.add(doorPivotLeft, doorPivotRight);

  return { group, doorPivotLeft, doorPivotRight, bloodMarks: clawMarks };
}
