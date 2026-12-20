import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createEffigyHeadGeometry, createPaintedPaperDollFaceTexture } from './PaperEffigyModel';
import { LAYER_SPIRIT, LAYER_WORLD } from '../types';

const { PI, sin, cos } = Math;

/**
 * Rich hand-painted Chinese spectral silk robe texture with translucent mist-fading hem!
 * - 'crimson': Antique dark-vermilion wedding brocade with faded gold clouds & ink-blood folds
 * - 'pale': Moon-bleached ash-white funeral shroud stained with dark ink & crimson at the fading hem
 */
function createSpectralSilkTexture(variant: 'crimson' | 'pale'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  // Main silk body gradient fading seamlessly into ethereal mist at the bottom hem!
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (variant === 'crimson') {
    grad.addColorStop(0.0, 'rgba(98, 12, 18, 0.98)');
    grad.addColorStop(0.32, 'rgba(128, 16, 22, 0.96)');
    grad.addColorStop(0.62, 'rgba(78, 8, 14, 0.90)');
    grad.addColorStop(0.82, 'rgba(42, 4, 8, 0.56)');
    grad.addColorStop(0.95, 'rgba(20, 2, 4, 0.16)');
    grad.addColorStop(1.0, 'rgba(10, 0, 2, 0.0)');
  } else {
    grad.addColorStop(0.0, 'rgba(196, 202, 204, 0.95)');
    grad.addColorStop(0.35, 'rgba(164, 172, 176, 0.92)');
    grad.addColorStop(0.64, 'rgba(116, 120, 126, 0.84)');
    grad.addColorStop(0.80, 'rgba(98, 22, 28, 0.52)');
    grad.addColorStop(0.94, 'rgba(44, 12, 16, 0.14)');
    grad.addColorStop(1.0, 'rgba(18, 6, 8, 0.0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Vertical pleated silk fold shading (gives rich draped fabric depth)
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    const fg = ctx.createLinearGradient(x, 0, x + 16, 0);
    fg.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
    fg.addColorStop(0.45, 'rgba(255, 240, 230, 0.06)');
    fg.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = fg;
    ctx.fillRect(x, 0, 16, 465);
  }

  // Traditional crossed lapel & embroidered golden / silver trim near chest & waist
  ctx.strokeStyle = variant === 'crimson' ? 'rgba(206, 162, 82, 0.72)' : 'rgba(62, 68, 76, 0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(92, 0);
  ctx.lineTo(142, 118);
  ctx.moveTo(164, 0);
  ctx.lineTo(126, 86);
  ctx.stroke();

  // Waist sash band with embroidered motif
  ctx.fillStyle = variant === 'crimson' ? 'rgba(24, 6, 10, 0.82)' : 'rgba(42, 46, 54, 0.72)';
  ctx.fillRect(0, 148, 256, 26);
  ctx.strokeStyle = variant === 'crimson' ? 'rgba(210, 166, 84, 0.58)' : 'rgba(180, 186, 192, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 151, 256, 20);

  // Subtle traditional auspicious cloud / lotus ink motifs woven across lower skirt
  ctx.strokeStyle = variant === 'crimson' ? 'rgba(202, 152, 74, 0.24)' : 'rgba(72, 18, 22, 0.22)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const cx = 32 + c * 64 + (r % 2) * 28;
      const cy = 215 + r * 58;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, PI * 0.1, PI * 0.9);
      ctx.arc(cx + 12, cy - 3, 9, PI * 0.2, PI * 1.1);
      ctx.stroke();
    }
  }

  // Wispy ragged mist cutouts along the very bottom hem so it dissolves like smoke!
  ctx.globalCompositeOperation = 'destination-out';
  for (let s = 0; s < 14; s++) {
    const sx = s * 19;
    ctx.beginPath();
    ctx.moveTo(sx, 512);
    ctx.quadraticCurveTo(sx + 9, 430 + (s % 3) * 24, sx + 19, 512);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Refined, haunting traditional Chinese female ghost face texture (delicate porcelain beauty
 * turned chillingly pale — willow brows, dark kohl eyes with pale pinprick gaze, faint crimson lips,
 * NO goofy cartoon circles or helmet-covered eyes!).
 */
function createRefinedGhostFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Smooth cool moon-pale porcelain shading
  const skin = ctx.createRadialGradient(128, 122, 16, 128, 128, 122);
  skin.addColorStop(0, '#e6e4de');
  skin.addColorStop(0.55, '#c7c5bf');
  skin.addColorStop(0.86, '#7f7d7d');
  skin.addColorStop(1, '#322f33');
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate arched Chinese willow eyebrows (柳叶眉)
  ctx.strokeStyle = 'rgba(20, 14, 18, 0.85)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(74, 102);
  ctx.quadraticCurveTo(95, 91, 114, 100);
  ctx.moveTo(182, 102);
  ctx.quadraticCurveTo(161, 91, 142, 100);
  ctx.stroke();

  // Sunken smoky kohl phoenix eyes (丹凤眼) with eerie dark shadow & pinprick blood-white stare
  for (const side of [-1, 1]) {
    const ex = 128 + side * 32;
    const ey = 122;

    // Soft smoky bruising beneath each eye
    const under = ctx.createRadialGradient(ex, ey + 4, 4, ex, ey + 4, 24);
    under.addColorStop(0, 'rgba(24, 6, 12, 0.72)');
    under.addColorStop(1, 'rgba(24, 6, 12, 0)');
    ctx.fillStyle = under;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 5, 22, 14, 0, 0, PI * 2);
    ctx.fill();

    // Almond eye contour
    ctx.fillStyle = '#090407';
    ctx.beginPath();
    ctx.moveTo(ex - side * 16, ey + 2);
    ctx.quadraticCurveTo(ex, ey - 10, ex + side * 18, ey - 3);
    ctx.quadraticCurveTo(ex, ey + 9, ex - side * 16, ey + 2);
    ctx.fill();

    // Piercing eerie crimson-white tiny pupil staring forward
    ctx.fillStyle = '#d9212a';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.9, 0, PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0f0';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.2, 0, PI * 2);
    ctx.fill();

    // Faint vertical tear sheen / thin dark blood trace
    const tear = ctx.createLinearGradient(ex, ey + 6, ex, ey + 48);
    tear.addColorStop(0, 'rgba(118, 8, 16, 0.75)');
    tear.addColorStop(1, 'rgba(90, 4, 10, 0)');
    ctx.fillStyle = tear;
    ctx.fillRect(ex - 1.2, ey + 6, 2.4, 42);
  }

  // Subtle nose bridge shadow
  ctx.fillStyle = 'rgba(56, 50, 54, 0.34)';
  ctx.beginPath();
  ctx.ellipse(128, 151, 5, 2.2, 0, 0, PI * 2);
  ctx.fill();

  // Classic petite Chinese crimson cherry lips with eerie subtle upturned corners
  ctx.fillStyle = '#7e0a14';
  ctx.beginPath();
  ctx.moveTo(111, 178);
  ctx.quadraticCurveTo(128, 171, 145, 178);
  ctx.quadraticCurveTo(128, 190, 111, 178);
  ctx.fill();
  ctx.strokeStyle = '#3b0308';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(106, 176);
  ctx.quadraticCurveTo(128, 185, 150, 176);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shared geometry pack for our artistic floating aerial Chinese ghosts (优雅悬空飘浮中式女鬼/游魂):
 * - Elongated, slender, weightless silk body with softly undulating floating bell hem (NO chubby blobs!)
 * - Graceful trailing wide water-sleeves (水袖) & fluttering waist silk ribbons (飘带)
 * - Parted classical hair framing the face cleanly (ZERO helmet-visor bangs covering the eyes!)
 */
interface FloatingGhostAssets {
  bodyGeo: THREE.BufferGeometry;
  sleeveLGeo: THREE.BufferGeometry;
  sleeveRGeo: THREE.BufferGeometry;
  ribbonGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  hairGeo: THREE.BufferGeometry;
  crimsonMat: THREE.MeshStandardMaterial;
  paleMat: THREE.MeshStandardMaterial;
  crimsonVeilMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
}

function createFloatingGhostAssets(): FloatingGhostAssets {
  // 1. Tall, slender, graceful levitating silk gown (height 1.56m, tapering smoothly to narrow waist & misty hem)
  const gownProfile = [
    new THREE.Vector2(0.32, 0.0),   // Wide floating misty hem
    new THREE.Vector2(0.26, 0.24),
    new THREE.Vector2(0.18, 0.56),
    new THREE.Vector2(0.115, 0.88), // Slender waist
    new THREE.Vector2(0.145, 1.18), // Delicate bust/shoulders
    new THREE.Vector2(0.135, 1.32),
    new THREE.Vector2(0.052, 1.38), // Collar base
  ];
  const bodyGeo = new THREE.LatheGeometry(gownProfile, 28);
  const bp = bodyGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const y = bp.getY(i);
    const z = bp.getZ(i);
    const ang = Math.atan2(x, z);
    // Gentle organic vertical silk folds + slight backward drift at the floating hem!
    const hemT = Math.max(0, 1 - y / 0.92);
    const fold = 1 + 0.08 * cos(ang * 10) * hemT;
    const sweepBack = -hemT * hemT * 0.14;
    bp.setXYZ(i, x * fold, y, z * fold * 0.76 + sweepBack);
  }
  bodyGeo.computeVertexNormals();

  // 2. Flowing Wide Water-Sleeves (水袖) hanging & drifting gently backward in mid-air
  const makeSleeve = (side: -1 | 1): THREE.BufferGeometry => {
    const geo = new THREE.CylinderGeometry(0.044, 0.118, 0.74, 14, 5, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); // +0.37 top -> -0.37 bottom
      const t = (0.37 - y) / 0.74; // 0 at shoulder -> 1 at cuff
      const flare = 1 + t * 0.22 * sin(t * PI);
      p.setXYZ(i, p.getX(i) * flare + side * t * 0.04, y, p.getZ(i) * flare - t * t * 0.16);
    }
    geo.translate(0, -0.35, 0);
    geo.computeVertexNormals();
    return geo;
  };
  const sleeveLGeo = makeSleeve(-1);
  const sleeveRGeo = makeSleeve(1);

  // 3. Fluttering silk waist ribbon (飘带)
  const ribbonGeo = new THREE.PlaneGeometry(0.068, 0.92, 1, 8);
  const rp = ribbonGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const y = rp.getY(i);
    const t = (0.46 - y) / 0.92;
    rp.setZ(i, -t * 0.14 + sin(t * PI * 2) * 0.035);
  }
  ribbonGeo.translate(0, -0.46, 0);
  ribbonGeo.computeVertexNormals();

  // 4. Delicate oval head oriented cleanly so face center (u=0.5) points +Z!
  const headGeo = new THREE.SphereGeometry(0.106, 20, 16);
  headGeo.rotateY(-PI / 2);
  headGeo.scale(0.84, 1.08, 0.92);

  // 5. Classical Chinese Parted Long Black Hair + High Bun (中分垂发 + 古风发髻) — leaves the face 100% framed & visible!
  const hairParts: THREE.BufferGeometry[] = [];
  const toFlat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

  // Crown hair sitting cleanly behind the forehead hairline (NEVER dropping over eyes!)
  const backCrown = new THREE.SphereGeometry(0.114, 16, 12, PI * 0.22, PI * 1.56, 0, PI * 0.68);
  backCrown.rotateY(-PI / 2);
  backCrown.scale(0.92, 1.1, 1.0);
  backCrown.translate(0, 0.018, -0.024);
  hairParts.push(toFlat(backCrown));

  // Elegant traditional top hair bun (发髻)
  const bun = new THREE.SphereGeometry(0.056, 12, 10);
  bun.scale(1.05, 0.85, 0.95);
  bun.translate(0, 0.135, -0.032);
  hairParts.push(toFlat(bun));

  // Long flowing hair curtain cascading down the back (open in front!)
  const backVeil = new THREE.CylinderGeometry(0.095, 0.145, 0.72, 14, 4, true, PI * 0.52, PI * 0.96);
  const vp = backVeil.attributes.position;
  for (let i = 0; i < vp.count; i++) {
    const t = (0.36 - vp.getY(i)) / 0.72;
    vp.setZ(i, vp.getZ(i) - t * t * 0.12);
  }
  backVeil.translate(0, -0.34, -0.048);
  backVeil.computeVertexNormals();
  hairParts.push(toFlat(backVeil));

  // Two slender parted side-tresses framing the cheekbones cleanly (leaving eyes & lips 100% clear!)
  for (const s of [-1, 1]) {
    const lock = new THREE.CylinderGeometry(0.018, 0.008, 0.48, 8);
    lock.rotateZ(s * 0.09);
    lock.translate(s * 0.088, -0.21, 0.022);
    hairParts.push(toFlat(lock));
  }

  const hairGeo = mergeGeometries(hairParts);

  const crimsonTex = createSpectralSilkTexture('crimson');
  const paleTex = createSpectralSilkTexture('pale');
  const faceTex = createRefinedGhostFaceTexture();

  const crimsonMat = new THREE.MeshStandardMaterial({
    map: crimsonTex,
    transparent: true,
    opacity: 0.94,
    roughness: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const paleMat = new THREE.MeshStandardMaterial({
    map: paleTex,
    emissive: 0x262e36,
    emissiveIntensity: 0.38,
    transparent: true,
    opacity: 0.9,
    roughness: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const crimsonVeilMat = new THREE.MeshStandardMaterial({
    color: 0x8f0c14,
    emissive: 0x2b0306,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.68,
    roughness: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissiveMap: faceTex,
    emissive: 0x9aa4a8,
    emissiveIntensity: 0.36,
    roughness: 0.68,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x0a0709,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a952,
    emissive: 0x3b2608,
    emissiveIntensity: 0.42,
    roughness: 0.35,
    metalness: 0.8,
  });

  return {
    bodyGeo,
    sleeveLGeo,
    sleeveRGeo,
    ribbonGeo,
    headGeo,
    hairGeo,
    crimsonMat,
    paleMat,
    crimsonVeilMat,
    faceMat,
    hairMat,
    goldMat,
  };
}

interface FloatingGhostRig {
  root: THREE.Group;
  headPivot: THREE.Group;
  sleeveL: THREE.Mesh;
  sleeveR: THREE.Mesh;
  ribbonL: THREE.Mesh;
  ribbonR: THREE.Mesh;
  baseY: number;
  baseRotY: number;
  phase: number;
  bobAmp: number;
  bobSpeed: number;
}

function buildFloatingGhostRig(
  assets: FloatingGhostAssets,
  variant: 'crimson' | 'pale',
  withGauzeVeil: boolean,
  x: number,
  baseY: number,
  z: number,
  baseRotY: number,
  phase: number,
  scale = 1.0
): FloatingGhostRig {
  const root = new THREE.Group();
  root.position.set(x, baseY, z);
  root.rotation.y = baseRotY;
  root.scale.setScalar(scale);

  const silkMat = variant === 'crimson' ? assets.crimsonMat : assets.paleMat;
  const gown = new THREE.Mesh(assets.bodyGeo, silkMat);
  root.add(gown);

  // Slender pale neck joining collar seamlessly to head
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.045, 0.14, 10),
    assets.faceMat
  );
  neck.position.set(0, 1.42, 0.005);
  root.add(neck);

  // Flowing water-sleeves pivoted at shoulders so they drift gracefully in mid-air!
  const sleeveL = new THREE.Mesh(assets.sleeveLGeo, silkMat);
  sleeveL.position.set(-0.145, 1.3, 0.01);
  sleeveL.rotation.z = -0.14;
  const sleeveR = new THREE.Mesh(assets.sleeveRGeo, silkMat);
  sleeveR.position.set(0.145, 1.3, 0.01);
  sleeveR.rotation.z = 0.14;
  root.add(sleeveL, sleeveR);

  // Trailing floating silk waist ribbons (飘带)
  const ribbonL = new THREE.Mesh(assets.ribbonGeo, silkMat);
  ribbonL.position.set(-0.13, 0.92, 0.06);
  ribbonL.rotation.y = 0.25;
  const ribbonR = new THREE.Mesh(assets.ribbonGeo, silkMat);
  ribbonR.position.set(0.13, 0.92, 0.06);
  ribbonR.rotation.y = -0.25;
  root.add(ribbonL, ribbonR);

  // Head pivot with refined painted face + parted classical hair + antique gold hairpin
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.54, 0.01);
  const head = new THREE.Mesh(assets.headGeo, assets.faceMat);
  const hair = new THREE.Mesh(assets.hairGeo, assets.hairMat);
  const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 6), assets.goldMat);
  hairpin.rotation.z = PI / 2 - 0.18;
  hairpin.position.set(0, 0.14, -0.032);
  headPivot.add(head, hair, hairpin);

  // Optional delicate semi-transparent crimson bridal gauze fluttering gently before the face!
  if (withGauzeVeil) {
    const gauze = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), assets.crimsonVeilMat);
    gauze.position.set(0, -0.02, 0.115);
    gauze.rotation.x = -0.08;
    headPivot.add(gauze);
  }

  root.add(headPivot);

  return {
    root,
    headPivot,
    sleeveL,
    sleeveR,
    ribbonL,
    ribbonR,
    baseY,
    baseRotY,
    phase,
    bobAmp: 0.11 + (phase % 3) * 0.025,
    bobSpeed: 1.05 + (phase % 4) * 0.14,
  };
}

/**
 * Single merged pale spectral clawing hand geometry (palm + 5 crooked thin fingers)
 * used for InstancedMesh horrors reaching out from beds, rice vat, tables & well!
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

function createCursedBloodScrawlTexture(lines: string[], big = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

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

  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2400; i++) {
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFuneralBannerTexture(chars: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#cfc8bc');
  bg.addColorStop(0.62, '#b3a799');
  bg.addColorStop(0.86, '#6e1116');
  bg.addColorStop(1, '#360407');
  ctx.fillStyle = bg;
  ctx.fillRect(8, 0, 112, 504);

  ctx.strokeStyle = '#1b1414';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 10, 100, 480);

  if (chars.length > 0) {
    ctx.fillStyle = '#150809';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyphs = [...chars];
    const step = Math.min(115, 350 / Math.max(1, glyphs.length));
    ctx.font = `900 ${glyphs.length <= 2 ? 72 : 58}px "STKaiti", "SimSun", serif`;
    glyphs.forEach((ch, idx) => {
      ctx.fillText(ch, 64, 92 + idx * step);
    });
  }

  ctx.fillStyle = 'rgba(130, 8, 12, 0.58)';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.arc(24 + ((i * 41) % 80), 220 + ((i * 73) % 260), 4 + (i % 7), 0, PI * 2);
    ctx.fill();
  }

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

function createMirrorGhostFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 320);

  const hairGrad = ctx.createRadialGradient(128, 152, 42, 128, 158, 128);
  hairGrad.addColorStop(0, 'rgba(12, 3, 5, 0.2)');
  hairGrad.addColorStop(0.55, 'rgba(8, 2, 4, 0.94)');
  hairGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hairGrad;
  ctx.fillRect(0, 0, 256, 320);

  const faceGrad = ctx.createRadialGradient(128, 146, 12, 128, 156, 82);
  faceGrad.addColorStop(0, '#e3e4df');
  faceGrad.addColorStop(0.65, '#aeb3ae');
  faceGrad.addColorStop(1, 'rgba(42, 46, 46, 0)');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(128, 152, 66, 86, 0, 0, PI * 2);
  ctx.fill();

  for (const ex of [98, 158]) {
    ctx.fillStyle = '#070204';
    ctx.beginPath();
    ctx.ellipse(ex, 134, 17, 13, ex < 128 ? 0.14 : -0.14, 0, PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff262e';
    ctx.beginPath();
    ctx.arc(ex, 134, 3.6, 0, PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffeaea';
    ctx.beginPath();
    ctx.arc(ex, 134, 1.5, 0, PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(132, 6, 12, 0.9)';
    ctx.fillRect(ex - 2.5, 145, 5, 62);
    ctx.fillRect(ex + 3, 148, 2.5, 44);
  }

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
    ctx.beginPath();
    ctx.ellipse(0, 24, 15, 18, 0, 0, PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -10, 19, 24, 0, 0, PI * 2);
    ctx.fill();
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
  private readonly floatingGhosts: FloatingGhostRig[] = [];
  private elapsed = 0;
  private realityRevealed = false;
  private readonly lanternFaces: THREE.Mesh[] = [];
  private readonly swayingBanners: { obj: THREE.Object3D; phase: number; baseRotY: number }[] = [];
  private readonly ashInstanced: THREE.InstancedMesh;
  private readonly ashScraps: FloatingPaperScrap[] = [];
  private readonly ashDummy = new THREE.Object3D();
  private readonly cornerEyeMats: THREE.MeshBasicMaterial[] = [];
  private readonly mirrorGhostMesh: THREE.Mesh;

  constructor(scene: THREE.Scene, lamps: THREE.Group[]) {
    const ghostAssets = createFloatingGhostAssets();

    // 1. ALL Spirit-World Ghosts FLOAT EERILY IN MID-AIR across every room!
    //    Zero grounded blobs, zero door-swing clipping, graceful mist-fading silk robes & parted hair!
    const ghostSpecs: [
      'crimson' | 'pale',
      boolean, // with translucent red bridal gauze veil
      number,  // x
      number,  // baseY (floating off the floor!)
      number,  // z
      number,  // baseRotY
      number,  // scale
    ][] = [
      // Guest Parlor (会客厅): 3 elegant floating ghosts hovering eerily above the banquet & tea area
      ['crimson', true, -4.9, 0.96, -2.5, 0.55, 1.04],   // Hovering right above the ransacked banquet table!
      ['pale', false, -6.55, 0.82, 1.25, 1.15, 0.98],    // Floating above the tea corner
      ['pale', false, -3.55, 0.72, -5.2, -0.65, 0.96],   // Floating near NW parlor bench

      // Main Corridor (主长廊): 4 tall spectral ghosts hovering strictly along solid non-door wall bays
      ['crimson', true, 1.32, 0.68, -6.35, -1.45, 1.0],
      ['pale', false, -1.32, 0.76, -9.55, 1.45, 0.98],
      ['crimson', false, 1.32, 0.72, -13.15, -1.45, 1.0],
      ['pale', false, -1.32, 0.82, -14.45, 1.35, 0.98],

      // West Wing (闺房): 1 crimson-veiled ghost hovering silently above the wedding canopy bed!
      ['crimson', true, -6.1, 1.08, -11.35, PI / 2, 1.02],

      // East Wing (纸扎偏厅): 2 pale floating shroud spirits hovering high in the dark corners
      ['pale', false, 3.45, 0.95, -14.35, 0.65, 1.0],
      ['crimson', false, 6.45, 0.88, -14.45, -0.55, 0.96],

      // Backyard Ancient Well (后院枯井): 1 pale long-haired water-ghost rising out of the well!
      ['pale', false, 0.0, 0.76, -19.2, 0, 1.06],
    ];

    ghostSpecs.forEach(([variant, gauze, x, y, z, rotY, scale], idx) => {
      const rig = buildFloatingGhostRig(ghostAssets, variant, gauze, x, y, z, rotY, idx * 1.41, scale);
      this.floatingGhosts.push(rig);
      this.group.add(rig.root);
    });

    // 2. Haunted Pale Faces Pressing Inside Corridor Lanterns
    const lanternHeadGeo = createEffigyHeadGeometry().rotateY(-PI / 2);
    const paint = createPaintedPaperDollFaceTexture('girl', true);
    const lanternSkin = new THREE.MeshBasicMaterial({
      map: paint,
      color: 0xc34132,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    for (const pivot of lamps) {
      const mask = new THREE.Mesh(lanternHeadGeo, lanternSkin);
      mask.position.set(0, -0.85, 0);
      mask.scale.set(1.55, 1.55, 1.1);
      mask.layers.set(LAYER_SPIRIT);
      pivot.add(mask);
      this.lanternFaces.push(mask);
    }

    // 3. Bloody Handprints strictly on SOLID wall sections (zero doorway overlap!)
    const handprintTex = handprints();
    const stains = new THREE.MeshBasicMaterial({
      map: handprintTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    for (const [x, y, z, w, rotY] of [
      [1.815, 1.49, -3.65, 1.9, -PI / 2],
      [1.815, 1.49, -13.8, 2.0, -PI / 2],
      [-1.815, 1.49, -9.55, 1.32, PI / 2],
      [-1.815, 1.49, -14.0, 1.8, PI / 2],
      [-8.04, 1.52, -13.6, 2.2, PI / 2],
      [-3.15, 1.55, -8.96, 1.8, PI],
      [8.04, 1.54, -14.1, 2.0, -PI / 2],
      [8.04, 1.48, -7.8, 1.8, -PI / 2],
      [8.04, 1.55, 1.6, 2.0, -PI / 2],
      [5.5, 1.48, 3.55, 2.1, PI],
      [-8.04, 1.54, 0.55, 2.1, PI / 2],
      [-5.2, 1.52, -8.64, 2.0, 0],
    ] as [number, number, number, number, number][]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.56), stains);
      plane.rotation.y = rotY;
      plane.position.set(x, y, z);
      this.group.add(plane);
    }

    // 4. Altar Haunting (Spirit Tablets & Red Coin Threads)
    this.hauntAltar();

    // 5. FULL-MANSION ROOM HORRORS (West Mirror, Blood Scrawls, Footprints, Clawing Hands, Banners, Blood Moon)
    this.mirrorGhostMesh = this.hauntAllRooms(ghostAssets);

    // 6. Drifting Underworld Joss Paper & Blood Ash Particles across ALL rooms (1 InstancedMesh = 1 draw call!)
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

  private hauntAllRooms(ghostAssets: FloatingGhostAssets): THREE.Mesh {
    // A. West Wing Haunted Vanity Mirror Face (-4.7, 1.24, -9.035 facing -Z into room!)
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

    // B. Cursed Dripping Blood Calligraphy Walls — verified 100% on SOLID wall spans (zero floating over doors!)
    const wallScrawls: [number, number, number, number, number, number, string[], boolean][] = [
      [-8.05, 2.02, -10.5, 1.85, 1.7, PI / 2, ['陪 葬', '别 走'], true],
      [-7.02, 1.98, -15.64, 1.65, 1.48, 0, ['镜 中 有 人'], false],
      [8.05, 2.04, -11.4, 2.0, 1.8, -PI / 2, ['纸 人 活 了', '莫 回 头'], false],
      [7.02, 1.95, -15.64, 1.65, 1.48, 0, ['冥 婚 大 吉'], false],
      [8.05, 2.05, -3.55, 1.85, 1.65, -PI / 2, ['替 身', '祭 灶'], true],
      [2.05, 1.85, 1.35, 1.68, 1.45, PI / 2, ['锅 里 有 人'], false],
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
      [-4.65, -11.4, -PI / 2, 1.2],
      [6.1, -1.2, PI / 2, 1.15],
      [5.4, -11.4, PI / 2, 1.25],
      [-4.9, -4.4, 0, 1.15],
    ] as [number, number, number, number][]) {
      const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.9 * scaleY), footprintsMat);
      trail.rotation.x = -PI / 2;
      trail.rotation.z = rotZ;
      trail.position.set(x, 0.016, z);
      this.group.add(trail);
    }

    // D. Pale Spectral Clawing Hands (ONE InstancedMesh across the entire mansion = 1 draw call!)
    const handGeo = createGhostHandGeometry();
    const handMat = new THREE.MeshStandardMaterial({
      color: 0xd0d4cf,
      emissive: 0x3b1216,
      emissiveIntensity: 0.55,
      roughness: 0.78,
    });
    const handTransforms: [number, number, number, number, number, number, number][] = [
      [-5.82, 0.07, -12.05, 0.25, 0.2, -1.35, 1.15],
      [-5.78, 0.06, -11.6, -0.18, -0.35, -1.42, 1.22],
      [-5.84, 0.07, -11.15, 0.3, 0.15, -1.38, 1.1],
      [-5.8, 0.06, -10.72, -0.22, 0.4, -1.44, 1.18],
      [7.28, 0.84, -4.72, 0.18, 0.4, 0.16, 1.25],
      [7.46, 0.9, -4.58, -0.24, -0.6, -0.14, 1.32],
      [7.35, 0.82, -4.52, 0.12, 2.2, 0.22, 1.15],
      [7.42, 0.92, -0.58, 0.22, -1.1, 0.18, 1.18],
      [7.52, 0.88, -0.44, -0.18, 1.4, -0.2, 1.12],
      [-4.2, 0.06, -2.85, 0.2, 0.4, -1.4, 1.15],
      [-4.22, 0.06, -2.18, -0.15, -0.3, -1.45, 1.2],
      [-5.15, 0.06, -1.78, 1.42, 0.1, 0.2, 1.15],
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

    // E. Blood Pools saturating Kitchen Rice Vat & Twin Woks + Drowned Ghost Face peeking UP from open wok!
    const bloodPoolMat = new THREE.MeshBasicMaterial({
      color: 0x5c0307,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const vatBlood = new THREE.Mesh(new THREE.CircleGeometry(0.39, 16), bloodPoolMat);
    vatBlood.rotation.x = -PI / 2;
    vatBlood.position.set(7.38, 0.825, -4.65);
    this.group.add(vatBlood);
    for (const wz of [-1.88, -0.52]) {
      const wokBlood = new THREE.Mesh(new THREE.CircleGeometry(0.41, 16), bloodPoolMat);
      wokBlood.rotation.x = -PI / 2;
      wokBlood.position.set(7.48, 0.875, wz);
      this.group.add(wokBlood);
    }
    const wokHead = new THREE.Mesh(ghostAssets.headGeo, ghostAssets.faceMat);
    wokHead.position.set(7.45, 0.84, -0.52);
    wokHead.rotation.set(-PI / 2.1, -PI / 2, 0);
    wokHead.scale.setScalar(0.92);
    this.group.add(wokHead);

    // F. East Wing Haunted Paper Effigies: Glowing Crimson Pupils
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

    // G. Hanging Tattered Chinese White Funeral Banners (front calligraphy, blank stained reverse!)
    const bannerFrontMats = [
      new THREE.MeshBasicMaterial({
        map: createFuneralBannerTexture('奠'),
        transparent: true,
        opacity: 0.9,
        side: THREE.FrontSide,
        depthWrite: false,
      }),
      new THREE.MeshBasicMaterial({
        map: createFuneralBannerTexture('冥婚'),
        transparent: true,
        opacity: 0.9,
        side: THREE.FrontSide,
        depthWrite: false,
      }),
      new THREE.MeshBasicMaterial({
        map: createFuneralBannerTexture('招魂'),
        transparent: true,
        opacity: 0.9,
        side: THREE.FrontSide,
        depthWrite: false,
      }),
    ];
    const bannerBackMat = new THREE.MeshBasicMaterial({
      map: createFuneralBannerTexture(''),
      transparent: true,
      opacity: 0.9,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    const bannerGeo = new THREE.PlaneGeometry(0.42, 1.55);
    bannerGeo.translate(0, -0.78, 0);

    const bannerSpots: [number, number, number, number, number][] = [
      [-6.1, 3.45, -10.1, 0.35, 0],
      [-3.5, 3.45, -13.9, -0.5, 1],
      [3.4, 3.45, -10.2, -0.3, 0],
      [6.2, 3.45, -13.6, 0.45, 2],
      [5.0, 3.45, -8.2, 0.1, 1],
      [4.2, 3.45, -3.8, 0.4, 2],
      [5.8, 3.45, 1.4, -0.35, 0],
      [-4.9, 3.45, -2.5, 0.2, 1],
      [-6.5, 3.45, -5.8, 0.6, 0],
      [-3.5, 3.45, 1.2, -0.4, 2],
      [-0.85, 3.45, -6.2, 0.15, 0],
      [0.85, 3.45, -11.4, -0.2, 1],
      [-3.2, 3.35, -16.18, 0, 2],
      [0.0, 3.35, -16.18, 0, 0],
      [3.2, 3.35, -16.18, 0, 1],
    ];
    bannerSpots.forEach(([x, y, z, rotY, matIdx], idx) => {
      const bannerPivot = new THREE.Group();
      bannerPivot.position.set(x, y, z);
      bannerPivot.rotation.y = rotY;
      const frontMesh = new THREE.Mesh(bannerGeo, bannerFrontMats[matIdx]);
      frontMesh.position.z = 0.002;
      const backMesh = new THREE.Mesh(bannerGeo, bannerBackMat);
      backMesh.rotation.y = PI;
      backMesh.position.z = -0.002;
      bannerPivot.add(frontMesh, backMesh);
      this.group.add(bannerPivot);
      this.swayingBanners.push({ obj: bannerPivot, phase: idx * 1.13, baseRotY: rotY });
    });

    // H. Blinking Crimson-Pale Staring Eyes Lurking in Dark Upper Corners across the Mansion!
    const cornerEyeGeo = new THREE.CircleGeometry(0.022, 8);
    const cornerSpots: [number, number, number, number][] = [
      [-7.92, 2.95, -15.4, PI / 4],
      [-7.92, 2.9, -8.95, 3 * PI / 4],
      [7.92, 2.95, -15.4, -PI / 4],
      [7.92, 2.9, 3.45, -3 * PI / 4],
      [-7.92, 2.95, 3.4, 3 * PI / 4],
      [1.72, 3.05, -15.4, -PI / 4],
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

    // I. Giant Blood-Red Full Moon in the Sky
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

  public setRealityRevealed(revealed: boolean): void {
    this.realityRevealed = revealed;
    const targetLayer = revealed ? LAYER_WORLD : LAYER_SPIRIT;
    this.group.traverse((o) => o.layers.set(targetLayer));
    for (const face of this.lanternFaces) {
      face.layers.set(targetLayer);
    }
    if (revealed) {
      this.group.visible = true;
    }
  }

  reset() {
    this.group.visible = false;
    this.setRealityRevealed(false);
  }

  update(dt: number, wearing: boolean, eye: THREE.Vector3, _escape: boolean) {
    const showSpiritWorld = wearing || this.realityRevealed;
    this.group.visible = showSpiritWorld;
    if (!showSpiritWorld) return;

    this.elapsed += dt;
    const t = this.elapsed;

    for (const face of this.lanternFaces) {
      face.position.z = eye.z > face.parent!.position.z ? 0.123 : -0.123;
      face.rotation.y = face.position.z > 0 ? 0 : PI;
      face.rotation.x = 0.25;
    }

    // Animate ALL floating aerial Chinese ghosts: weightless levitation, drifting sleeves/ribbons & eerie gaze!
    for (const g of this.floatingGhosts) {
      const bob = sin(t * g.bobSpeed + g.phase) * g.bobAmp;
      g.root.position.y = g.baseY + bob;
      // Gentle ethereal hover sway
      g.root.rotation.z = sin(t * 0.72 + g.phase) * 0.045;
      g.root.rotation.x = 0.06 + cos(t * 0.65 + g.phase) * 0.035;

      // Slowly turn body slightly toward player while head locks eerily onto the player's eyes!
      const dx = eye.x - g.root.position.x;
      const dz = eye.z - g.root.position.z;
      const targetYaw = Math.atan2(dx, dz);
      const yawDiff = Math.atan2(sin(targetYaw - g.root.rotation.y), cos(targetYaw - g.root.rotation.y));
      g.root.rotation.y += yawDiff * Math.min(1, dt * 1.15);

      g.headPivot.lookAt(eye.x, eye.y - 0.06, eye.z);
      g.headPivot.rotateZ(sin(t * 0.85 + g.phase) * 0.14);

      // Weightless trailing water-sleeves & waist silk ribbons fluttering softly in the draft
      const flutter = sin(t * 1.9 + g.phase);
      g.sleeveL.rotation.x = 0.14 + flutter * 0.08;
      g.sleeveR.rotation.x = 0.14 - flutter * 0.08;
      g.ribbonL.rotation.x = 0.12 + sin(t * 2.3 + g.phase) * 0.14;
      g.ribbonR.rotation.x = 0.12 + cos(t * 2.1 + g.phase) * 0.14;
    }

    this.mirrorGhostMesh.rotation.z = sin(t * 1.15) * 0.09;
    const mMat = this.mirrorGhostMesh.material as THREE.MeshBasicMaterial;
    mMat.opacity = 0.78 + 0.2 * sin(t * 2.6);

    for (const b of this.swayingBanners) {
      b.obj.rotation.x = sin(t * 1.35 + b.phase) * 0.12;
      b.obj.rotation.z = cos(t * 0.92 + b.phase * 1.4) * 0.08;
      b.obj.rotation.y = b.baseRotY + sin(t * 0.55 + b.phase) * 0.14;
    }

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

    for (let i = 0; i < this.cornerEyeMats.length; i++) {
      const blinkWave = sin(t * 0.65 + i * 2.3);
      const blink = blinkWave > 0.92 ? 0.06 : 0.65 + 0.3 * sin(t * 2.4 + i);
      this.cornerEyeMats[i].opacity = blink;
    }
  }
}
