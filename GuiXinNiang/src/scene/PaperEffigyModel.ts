import * as THREE from 'three';

/**
 * Sculpted slightly oval child-like paper-mache head geometry (preserving clean
 * equirectangular UVs rotated -PI/2 around Y so u = 0.5 faces +Z!).
 */
export function createEffigyHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.122, 28, 22);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ny = v.y / 0.122;
    const isFront = v.x > 0;

    // Gentle child-doll oval proportion
    v.y *= 1.1;
    if (ny < 0.05) {
      const t = Math.min(1, (0.05 - ny) / 1.05);
      v.z *= 1 - t * 0.22;
      v.x *= 1 - t * 0.12;
    } else {
      v.z *= 0.94;
    }

    // Subtle sculpted paper-mache nose bridge & chin
    if (isFront) {
      const center = Math.exp(-Math.pow(v.z / 0.022, 2));
      if (ny > -0.2 && ny < 0.2) {
        const nose = Math.cos(((ny + 0.02) / 0.2) * Math.PI * 0.5);
        v.x += center * Math.max(0, nose) * 0.013;
      }
      if (ny > -0.78 && ny < -0.42) {
        const chin = Math.cos(((ny + 0.6) / 0.18) * Math.PI * 0.5);
        v.x += center * Math.max(0, chin) * 0.006;
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Authentic painted Chinese paper-mache effigy face texture (纸扎童男童女彩绘脸):
 * Strictly maps facial features into u ∈ [0.38, 0.62] so eyes, brows, round red cheeks,
 * nose & tiny cherry lips have realistic human proportions (no wide-set frog distortion!).
 */
export function createPaintedPaperDollFaceTexture(kind: 'girl' | 'boy', haunted = false): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Hair base on back/sides + pale rice-paper skin on front face oval
  ctx.fillStyle = '#110f12';
  ctx.fillRect(0, 0, w, h);

  const skin = ctx.createRadialGradient(w * 0.5, h * 0.52, 20, w * 0.5, h * 0.54, w * 0.27);
  skin.addColorStop(0, '#e6dcd0');
  skin.addColorStop(0.6, '#d6c9bc');
  skin.addColorStop(0.88, '#a6988b');
  skin.addColorStop(1, '#241d1c');
  ctx.fillStyle = skin;
  ctx.fillRect(w * 0.24, h * 0.18, w * 0.52, h * 0.8);

  // Subtle papery grain & under-chin shadow
  const chinShade = ctx.createLinearGradient(0, h * 0.74, 0, h);
  chinShade.addColorStop(0, 'rgba(42, 28, 26, 0)');
  chinShade.addColorStop(1, 'rgba(32, 20, 18, 0.55)');
  ctx.fillStyle = chinShade;
  ctx.fillRect(w * 0.24, h * 0.74, w * 0.52, h * 0.26);

  // 2. Neat painted black ink hairline & bangs
  ctx.fillStyle = '#100e11';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.65, h);
  ctx.quadraticCurveTo(w * 0.635, h * 0.54, w * 0.605, h * 0.36);
  ctx.quadraticCurveTo(w * 0.55, h * 0.27, w * 0.5, h * 0.285);
  ctx.quadraticCurveTo(w * 0.45, h * 0.27, w * 0.395, h * 0.36);
  ctx.quadraticCurveTo(w * 0.365, h * 0.54, w * 0.35, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Girl's delicate center-parted wispy forehead bangs (齐刘海/中分碎发)
  if (kind === 'girl') {
    ctx.strokeStyle = '#0e0c0f';
    ctx.lineCap = 'round';
    for (let i = -5; i <= 5; i++) {
      if (i === 0) continue;
      ctx.lineWidth = 4.5 + Math.abs(i % 2) * 2;
      ctx.beginPath();
      ctx.moveTo(w * (0.5 + i * 0.017), h * 0.26);
      ctx.quadraticCurveTo(
        w * (0.5 + i * 0.019),
        h * 0.32,
        w * (0.5 + i * 0.016),
        h * (0.355 + (Math.abs(i) % 2) * 0.018)
      );
      ctx.stroke();
    }
  }

  // 3. Arched traditional ink-brush eyebrows
  ctx.strokeStyle = '#161113';
  ctx.lineWidth = kind === 'boy' ? 7.5 : 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.415, h * 0.435);
  ctx.quadraticCurveTo(w * 0.452, h * 0.402, w * 0.484, h * 0.428);
  ctx.moveTo(w * 0.585, h * 0.435);
  ctx.quadraticCurveTo(w * 0.548, h * 0.402, w * 0.516, h * 0.428);
  ctx.stroke();

  // 4. Staring painted almond paper-doll eyes (true anatomical u = 0.452 & 0.548!)
  const drawDollEye = (cx: number, cy: number, side: -1 | 1) => {
    if (haunted) {
      const stain = ctx.createRadialGradient(cx, cy, 8, cx, cy, 53);
      stain.addColorStop(0, '#0d0508');
      stain.addColorStop(0.64, 'rgba(43,5,10,0.86)');
      stain.addColorStop(1, 'rgba(82,6,16,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(cx - 55, cy - 55, 110, 110);
      ctx.fillStyle = '#510c15';
      for (let j = -1; j < 2; j++) {
        ctx.beginPath();
        ctx.moveTo(cx + j * 12 - 6, cy);
        ctx.lineTo(cx + j * 12 + 5, cy);
        ctx.lineTo(cx + j * 14 + 2, cy + 179 - 71 * Math.abs(j) - side * 29);
        ctx.fill();
      }
    }
    const ew = haunted ? 32 : 26;
    const eh = haunted ? 42 : 13.5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - ew, cy + side * 2);
    ctx.quadraticCurveTo(cx, cy - eh * 1.15, cx + ew, cy - side * 1.5);
    ctx.quadraticCurveTo(cx, cy + eh * 1.05, cx - ew, cy + side * 2);
    ctx.closePath();
    ctx.fillStyle = haunted ? '#140910' : '#f2ede6';
    ctx.fill();
    ctx.clip();

    // Pitch-black glossy painted iris
    const ig = ctx.createRadialGradient(cx, cy, 2, cx, cy, 13.5);
    ig.addColorStop(0, '#040305');
    ig.addColorStop(0.82, '#140c0e');
    ig.addColorStop(1, '#322220');
    ctx.fillStyle = haunted ? '#ece4d0' : ig;
    ctx.beginPath();
    ctx.arc(cx, cy, haunted ? 6.5 : 13, 0, Math.PI * 2);
    ctx.fill();

    // Eerie glossy paper highlight speck
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(cx + side * 3.5, cy - 3.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp black ink eyelid outline
    ctx.strokeStyle = '#120b0d';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - ew - 2, cy + side * 2);
    ctx.quadraticCurveTo(cx, cy - eh * 1.18, cx + ew + 2, cy - side * 1.5);
    ctx.stroke();

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(38, 24, 26, 0.72)';
    ctx.beginPath();
    ctx.moveTo(cx - ew, cy + side * 2);
    ctx.quadraticCurveTo(cx, cy + eh * 1.08, cx + ew, cy - side * 1.5);
    ctx.stroke();
  };

  drawDollEye(w * 0.452, h * 0.486, -1);
  drawDollEye(w * 0.548, h * 0.486, 1);

  // 5. Iconic Bright Round Crimson Paper-Doll Cheek Rouge (圆圆大红腮红 matching Image 2!)
  for (const cx of [w * 0.422, w * 0.578]) {
    const blush = ctx.createRadialGradient(cx, h * 0.59, 6, cx, h * 0.59, 34);
    blush.addColorStop(0, 'rgba(196, 22, 28, 0.88)');
    blush.addColorStop(0.68, 'rgba(178, 18, 24, 0.72)');
    blush.addColorStop(1, 'rgba(178, 18, 24, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx, h * 0.59, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Subtle painted nose shading & tiny nostrils
  ctx.fillStyle = 'rgba(92, 74, 68, 0.25)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.565, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(46, 30, 28, 0.65)';
  ctx.beginPath();
  ctx.ellipse(w * 0.491, h * 0.568, 3.2, 2.0, 0.25, 0, Math.PI * 2);
  ctx.ellipse(w * 0.509, h * 0.568, 3.2, 2.0, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // 7. Tiny painted crimson cherry bow lips (樱桃小红嘴)
  const ly = h * 0.648;
  ctx.fillStyle = '#b41218';
  ctx.beginPath();
  ctx.moveTo(w * 0.474, ly + 2);
  ctx.quadraticCurveTo(w * 0.49, ly - 11, w * 0.5, ly - 5);
  ctx.quadraticCurveTo(w * 0.51, ly - 11, w * 0.526, ly + 2);
  ctx.quadraticCurveTo(w * 0.5, ly + 16, w * 0.474, ly + 2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(48, 6, 8, 0.8)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(w * 0.476, ly + 1);
  ctx.quadraticCurveTo(w * 0.5, ly + 3.5, w * 0.524, ly + 1);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Red embroidered paper jacket & pleated horse-face skirt texture for 纸扎童女 (Image 2 left!).
 */
function createPaperGirlRobeTexture(part: 'jacket' | 'skirt'): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#a8141a');
  g.addColorStop(0.55, '#8c1015');
  g.addColorStop(1, '#680b0f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle crisp paper folds/pleats
  const folds = part === 'skirt' ? 36 : 18;
  for (let i = 0; i < folds; i++) {
    const x = (i / folds) * w;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(20, 3, 4, 0.28)' : 'rgba(235, 92, 82, 0.09)';
    ctx.fillRect(x, 0, w / folds * 0.5, h);
  }

  // Gold floral jacquard motifs
  ctx.strokeStyle = 'rgba(218, 174, 86, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    const cx = ((i * 97) % 460) + 26;
    const cy = ((i * 151) % 390) + 45;
    ctx.beginPath();
    ctx.arc(cx, cy, 12 + (i % 8), 0, Math.PI * 1.5);
    ctx.stroke();
  }

  // Antique gold embroidered hem trim band
  ctx.fillStyle = 'rgba(214, 170, 82, 0.82)';
  ctx.fillRect(0, h - 38, w, 12);
  ctx.fillRect(0, h - 18, w, 6);

  if (part === 'jacket') {
    // Front center placket & cross-collar gold piping (u = 0.75 faces +Z when rotated PI/2!)
    const fc = w * 0.75;
    ctx.strokeStyle = 'rgba(222, 178, 88, 0.88)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fc - 28, 0);
    ctx.lineTo(fc + 36, h * 0.34);
    ctx.lineTo(fc + 36, h);
    ctx.stroke();
  } else {
    // Iconic vertical front embroidered horse-face skirt panel (马面门幅) at u = 0.75!
    const fc = w * 0.75;
    ctx.fillStyle = '#9c1218';
    ctx.fillRect(fc - 36, 0, 72, h * 0.86);
    ctx.strokeStyle = 'rgba(224, 180, 90, 0.9)';
    ctx.lineWidth = 5;
    ctx.strokeRect(fc - 36, 4, 72, h * 0.84);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Dark charcoal mandarin frog-button jacket & gown texture for 纸扎童男 (Image 2 right!).
 */
function createPaperBoyRobeTexture(withButtons: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a2624');
  g.addColorStop(0.5, '#211d1c');
  g.addColorStop(1, '#161312');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Crisp paper-mache vertical creases & satin sheen
  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * w;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.28)' : 'rgba(135, 122, 110, 0.1)';
    ctx.fillRect(x, 0, 12, h);
  }

  // Subtle dark brocade cloud medallions
  ctx.strokeStyle = 'rgba(110, 98, 86, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const cx = ((i * 113) % 460) + 26;
    const cy = ((i * 167) % 420) + 40;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (withButtons) {
    // Center placket & 4 pairs of traditional Chinese frog buttons (四对中式盘扣) at u = 0.75!
    const fc = w * 0.75;
    ctx.strokeStyle = 'rgba(95, 86, 78, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fc, 0);
    ctx.lineTo(fc, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(155, 140, 122, 0.78)';
    ctx.fillStyle = 'rgba(165, 150, 130, 0.85)';
    ctx.lineWidth = 3.5;
    for (let b = 0; b < 4; b++) {
      const by = h * (0.18 + b * 0.2);
      ctx.beginPath();
      ctx.moveTo(fc - 24, by);
      ctx.lineTo(fc + 24, by);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fc, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds an articulated bent paper-mache arm with forearm extending gently forward,
 * cuffed sleeve & stiff pale 5-fingered paper hand (matching Image 2!).
 */
function createEffigyArm(
  side: -1 | 1,
  sleeveMat: THREE.Material,
  skinMat: THREE.Material,
  cuffTrimMat?: THREE.Material
): THREE.Group {
  const arm = new THREE.Group();
  arm.position.set(side * 0.155, 1.19, 0.0);

  // Rounded shoulder cap smoothly blending arm into sloping bodice shoulder
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), sleeveMat);
  shoulderCap.position.set(side * 0.012, -0.008, 0.0);
  arm.add(shoulderCap);

  // Upper sleeve angling gently outward, downward, and slightly forward (+Z)
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.25, 12), sleeveMat);
  upper.position.set(side * 0.042, -0.125, 0.028);
  upper.rotation.set(-0.22, 0, side * 0.22);
  arm.add(upper);

  // Rounded elbow joint cap
  const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), sleeveMat);
  elbowCap.position.set(side * 0.072, -0.238, 0.056);
  arm.add(elbowCap);

  // Forearm sleeve bending FORWARD (+Z) at the elbow!
  // NOTE: Around +X, negative rotation tilts -Y toward +Z (forward)!
  const forearmGroup = new THREE.Group();
  forearmGroup.position.set(side * 0.072, -0.238, 0.056);
  forearmGroup.rotation.set(-1.12, side * -0.14, side * 0.05);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.23, 12), sleeveMat);
  lower.position.y = -0.11;
  forearmGroup.add(lower);

  if (cuffTrimMat) {
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0075, 6, 14), cuffTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.22;
    forearmGroup.add(cuff);
  }

  // Sculpted pale paper hand with 5 stiff slightly curled fingers reaching forward!
  const hand = new THREE.Group();
  hand.position.set(0, -0.235, 0);

  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), skinMat);
  palm.scale.set(0.7, 1.15, 0.85);
  hand.add(palm);

  for (let f = 0; f < 4; f++) {
    const fz = 0.015 - f * 0.01;
    const len = f === 1 || f === 2 ? 0.044 : 0.036;
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0032, len, 6), skinMat);
    finger.position.set(-side * 0.006, -0.028 - len * 0.4, fz);
    finger.rotation.z = -side * 0.24;
    hand.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0035, 0.032, 6), skinMat);
  thumb.position.set(-side * 0.014, -0.018, 0.022);
  thumb.rotation.set(0.45, 0, -side * 0.35);
  hand.add(thumb);

  forearmGroup.add(hand);
  arm.add(forearmGroup);
  return arm;
}

/**
 * Builds a realistic Chinese Paper-Mache Attendant (纸扎童女 / 纸扎童男)
 * faithfully matching Image 2's proportions, painted rouge cheeks, headwear & costumes!
 */
export function createPaperEffigyModel(kind: 'girl' | 'boy'): THREE.Group {
  const root = new THREE.Group();

  const faceTex = createPaintedPaperDollFaceTexture(kind);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissive: 0x261f1c,
    emissiveMap: faceTex,
    emissiveIntensity: 0.32,
    roughness: 0.78,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xdccfc2,
    emissive: 0x221b18,
    emissiveIntensity: 0.28,
    roughness: 0.8,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x121014,
    roughness: 0.72,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd2a852,
    emissive: 0x382508,
    emissiveIntensity: 0.32,
    roughness: 0.45,
    metalness: 0.65,
  });

  const flowerRedMat = new THREE.MeshStandardMaterial({
    color: 0xb8141c,
    emissive: 0x350406,
    emissiveIntensity: 0.35,
    roughness: 0.65,
  });

  // =========================================================================
  // 1. Sculpted Head, Neck, Ears & Gender-Specific Traditional Headwear
  // =========================================================================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.11, 12), skinMat);
  neck.position.set(0, 1.31, 0);
  root.add(neck);

  const head = new THREE.Mesh(createEffigyHeadGeometry(), faceMat);
  head.rotation.y = -Math.PI / 2; // Aligns u = 0.5 painted face along +Z!
  head.position.set(0, 1.44, 0.008);
  root.add(head);

  // Small sculpted paper ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.75);
    ear.position.set(s * 0.112, 1.435, -0.005);
    root.add(ear);
  }

  if (kind === 'girl') {
    // Twin side hair buns (双丫髻) + crimson silk peony hair flowers & tiny gold pins!
    for (const s of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), hairMat);
      bun.position.set(s * 0.115, 1.505, -0.02);

      // Peony rosette tucked in front of each bun
      const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.032, 0), flowerRedMat);
      flower.position.set(s * 0.118, 1.525, 0.022);
      const centerPearl = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), goldMat);
      centerPearl.position.set(s * 0.125, 1.528, 0.044);
      // Tiny dangling pearl drop
      const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.055, 5), goldMat);
      drop.position.set(s * 0.125, 1.465, 0.025);
      root.add(bun, flower, centerPearl, drop);
    }
  } else {
    // Boy's traditional black satin melon-rind skullcap (瓜皮帽) + crimson crown knot (红帽结)!
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x1b1817,
      emissive: 0x0c0a09,
      emissiveIntensity: 0.35,
      roughness: 0.62,
    });
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.126, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      capMat
    );
    capDome.scale.set(0.98, 0.92, 1.02);
    capDome.position.set(0, 1.485, 0.002);

    const capBrim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.014, 8, 22), capMat);
    capBrim.rotation.x = Math.PI / 2;
    capBrim.position.set(0, 1.495, 0.002);

    const redKnot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), flowerRedMat);
    redKnot.position.set(0, 1.605, 0.002);

    root.add(capDome, capBrim, redKnot);
  }

  // =========================================================================
  // 2. Sculpted Traditional Costume & Articulated Arms (Image 2!)
  // =========================================================================
  if (kind === 'girl') {
    const jacketTex = createPaperGirlRobeTexture('jacket');
    const skirtTex = createPaperGirlRobeTexture('skirt');

    const jacketMat = new THREE.MeshStandardMaterial({
      map: jacketTex,
      emissive: 0x2a0608,
      emissiveMap: jacketTex,
      emissiveIntensity: 0.38,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const skirtMat = new THREE.MeshStandardMaterial({
      map: skirtTex,
      emissive: 0x260507,
      emissiveMap: skirtTex,
      emissiveIntensity: 0.35,
      roughness: 0.76,
      side: THREE.DoubleSide,
    });

    // Pleated horse-face crimson skirt (y: 0.05 .. 0.84)
    const skirtPts = [
      new THREE.Vector2(0.28, 0.05),
      new THREE.Vector2(0.23, 0.38),
      new THREE.Vector2(0.17, 0.74),
      new THREE.Vector2(0.145, 0.86),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 24), skirtMat);
    skirt.scale.set(1.04, 1.0, 0.88);
    skirt.rotation.y = Math.PI / 2;

    // Fitted crimson jacket with mandarin stand collar & sloping shoulders (y: 0.76 .. 1.32)
    const jacketPts = [
      new THREE.Vector2(0.195, 0.76),
      new THREE.Vector2(0.165, 0.92),
      new THREE.Vector2(0.162, 1.12),
      new THREE.Vector2(0.158, 1.21),
      new THREE.Vector2(0.088, 1.275),
      new THREE.Vector2(0.058, 1.32),
    ];
    const jacket = new THREE.Mesh(new THREE.LatheGeometry(jacketPts, 22), jacketMat);
    jacket.scale.set(1.08, 1.0, 0.84);
    jacket.rotation.y = Math.PI / 2;

    // Mandarin stand collar rim
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.066, 0.052, 16), jacketMat);
    collar.position.y = 1.305;

    // Subtle red cloth shoes peeking under skirt
    const shoeGeo = new THREE.BoxGeometry(0.065, 0.045, 0.13);
    for (const sx of [-0.075, 0.075]) {
      const shoe = new THREE.Mesh(shoeGeo, flowerRedMat);
      shoe.position.set(sx, 0.025, 0.04);
      root.add(shoe);
    }

    root.add(
      skirt,
      jacket,
      collar,
      createEffigyArm(-1, jacketMat, skinMat, goldMat),
      createEffigyArm(1, jacketMat, skinMat, goldMat)
    );
  } else {
    const jacketTex = createPaperBoyRobeTexture(true);
    const gownTex = createPaperBoyRobeTexture(false);

    const jacketMat = new THREE.MeshStandardMaterial({
      map: jacketTex,
      emissive: 0x161311,
      emissiveMap: jacketTex,
      emissiveIntensity: 0.45,
      roughness: 0.76,
      side: THREE.DoubleSide,
    });
    const gownMat = new THREE.MeshStandardMaterial({
      map: gownTex,
      emissive: 0x13100e,
      emissiveMap: gownTex,
      emissiveIntensity: 0.42,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });

    // Long charcoal pleated gown (y: 0.05 .. 0.86)
    const gownPts = [
      new THREE.Vector2(0.25, 0.05),
      new THREE.Vector2(0.215, 0.4),
      new THREE.Vector2(0.175, 0.74),
      new THREE.Vector2(0.155, 0.88),
    ];
    const gown = new THREE.Mesh(new THREE.LatheGeometry(gownPts, 22), gownMat);
    gown.scale.set(1.04, 1.0, 0.86);
    gown.rotation.y = Math.PI / 2;

    // Fitted mandarin-collar frog-button jacket (马褂, y: 0.74 .. 1.32)
    const jacketPts = [
      new THREE.Vector2(0.19, 0.74),
      new THREE.Vector2(0.178, 0.94),
      new THREE.Vector2(0.172, 1.13),
      new THREE.Vector2(0.168, 1.22),
      new THREE.Vector2(0.095, 1.28),
      new THREE.Vector2(0.06, 1.325),
    ];
    const jacket = new THREE.Mesh(new THREE.LatheGeometry(jacketPts, 22), jacketMat);
    jacket.scale.set(1.08, 1.0, 0.84);
    jacket.rotation.y = Math.PI / 2;

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.054, 16), jacketMat);
    collar.position.y = 1.31;

    // Dark cloth shoes peeking beneath gown hem
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1716, roughness: 0.88 });
    const shoeGeo = new THREE.BoxGeometry(0.072, 0.048, 0.14);
    for (const sx of [-0.08, 0.08]) {
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(sx, 0.025, 0.045);
      root.add(shoe);
    }

    root.add(
      gown,
      jacket,
      collar,
      createEffigyArm(-1, jacketMat, skinMat),
      createEffigyArm(1, jacketMat, skinMat)
    );
  }

  return root;
}
