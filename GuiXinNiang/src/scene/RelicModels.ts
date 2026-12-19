import * as THREE from 'three';

/**
 * Procedural 512x512 embroidered crimson silk shoe vamp texture (金线牡丹凤纹红绣面).
 */
function createEmbroideredShoeTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich crimson satin base with subtle woven sheen
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#a81219');
  g.addColorStop(0.5, '#8c0d14');
  g.addColorStop(1, '#5d080d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal silk weave threads
  ctx.strokeStyle = 'rgba(255, 140, 120, 0.06)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Golden embroidered peony & vine scroll patterns along sides & toe
  const drawPeony = (cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = 'rgba(222, 178, 92, 0.72)';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, r * 0.24, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f2d07a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    // Embroidered green-gold leaves
    ctx.strokeStyle = 'rgba(205, 165, 82, 0.85)';
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.6);
      ctx.quadraticCurveTo(s * r * 1.1, r * 0.3, s * r * 1.35, -r * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawPeony(w * 0.5, h * 0.34, 44);
  drawPeony(w * 0.22, h * 0.52, 32);
  drawPeony(w * 0.78, h * 0.52, 32);

  // Gold-thread decorative border near sole & collar
  ctx.strokeStyle = 'rgba(226, 184, 96, 0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 12, w - 16, h - 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 512x384 crimson gold-flecked Marriage Betrothal Scroll texture (大红洒金合婚庚帖).
 */
function createBetrothalScrollTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich crimson xuan-paper background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#9e1116');
  bg.addColorStop(0.5, '#b6161c');
  bg.addColorStop(1, '#840d12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Antique gold leaf flecks (洒金红纸)
  for (let i = 0; i < 110; i++) {
    const gx = ((i * 73) % 490) + 11;
    const gy = ((i * 137) % 360) + 12;
    const gs = 2 + (i % 5);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(244, 206, 114, 0.52)' : 'rgba(210, 162, 72, 0.35)';
    ctx.fillRect(gx, gy, gs, gs * 0.8);
  }

  // Ornate double antique-gold frame border + corner cloud frets
  ctx.strokeStyle = '#e5be6c';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Corner gold medallions
  for (const [cx, cy] of [
    [42, 42],
    [w - 42, 42],
    [42, h - 42],
    [w - 42, h - 42],
  ]) {
    ctx.strokeStyle = '#e5be6c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle vertical ruled red-gold columns
  ctx.strokeStyle = 'rgba(232, 188, 96, 0.36)';
  ctx.lineWidth = 1.5;
  for (let x = 96; x <= w - 96; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x, h - 42);
    ctx.stroke();
  }

  // Center large golden "囍" watermark
  ctx.fillStyle = 'rgba(235, 192, 96, 0.16)';
  ctx.font = 'bold 148px "Songti SC", "STSong", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('囍', w * 0.5, h * 0.52);

  // Crisp traditional vertical brush calligraphy (合婚庚帖 · 永结同心 · 沈氏红绫)
  const columns = [
    { x: w * 0.78, chars: ['合', '婚', '庚', '帖'], size: 42, color: '#f5d484' },
    { x: w * 0.58, chars: ['沈', '门', '红', '绫', '良', '缘'], size: 28, color: '#1b0708' },
    { x: w * 0.41, chars: ['吉', '时', '已', '定', '永', '结'], size: 28, color: '#1b0708' },
    { x: w * 0.24, chars: ['白', '首', '不', '离'], size: 32, color: '#f2ca74' },
  ];
  for (const col of columns) {
    ctx.fillStyle = col.color;
    ctx.font = `bold ${col.size}px "KaiTi", "STKaiti", "Songti SC", serif`;
    const step = (h - 115) / col.chars.length;
    col.chars.forEach((ch, idx) => {
      ctx.fillText(ch, col.x, 76 + idx * step + step * 0.35);
    });
  }

  // Vermilion square seal stamp at bottom-left
  ctx.strokeStyle = '#ff3b30';
  ctx.lineWidth = 3;
  ctx.strokeRect(58, h - 102, 42, 42);
  ctx.fillStyle = '#ff3b30';
  ctx.font = 'bold 24px "Songti SC", serif';
  ctx.fillText('印', 79, h - 81);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 256x256 carved cinnabar-jade seal plinth texture (朱砂雕纹印台).
 */
function createSealPlinthTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#8e1318');
  g.addColorStop(0.5, '#6e0d12');
  g.addColorStop(1, '#4a080c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Antique gold inlaid cloud-fret (回纹) frame
  ctx.strokeStyle = '#dfba68';
  ctx.lineWidth = 7;
  ctx.strokeRect(12, 12, s - 24, s - 24);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, s - 48, s - 48);

  // Carved seal-script character "囍 / 破煞"
  ctx.fillStyle = '#f0cc78';
  ctx.font = 'bold 96px "Songti SC", "STSong", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('囍', s * 0.5, s * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1. 红绳铜钥匙 (Antique Chinese Brass Key with Braided Crimson Cord & Tassel)
 * - Ornate beveled cloud-scroll/coin-hole bow, collared cylindrical shaft, stepped ward bit,
 *   crimson Chinese knot, golden bead, and silk tassel.
 */
export function createRedStringCopperKeyModel(): THREE.Group {
  const root = new THREE.Group();

  const antiqueBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd6a84f,
    emissive: 0x3b2608,
    emissiveIntensity: 0.65,
    metalness: 0.78,
    roughness: 0.32,
  });

  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x8f6626,
    emissive: 0x241604,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.42,
  });

  const redCordMat = new THREE.MeshStandardMaterial({
    color: 0xc9141b,
    emissive: 0x450508,
    emissiveIntensity: 0.55,
    roughness: 0.74,
  });

  const keyBody = new THREE.Group();
  // Tilt slightly so the ornate key lies naturally at an appealing angle on the dowry chest
  keyBody.rotation.set(0.32, 0.35, -0.18);

  // Ornate cloud-scroll / antique-coin bow handle (如意铜钱钥匙柄)
  const bowOuter = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 10, 24), antiqueBrassMat);
  bowOuter.position.set(0, 0.085, 0);
  const bowInner = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 8, 20), darkBronzeMat);
  bowInner.position.set(0, 0.085, 0);

  // Four decorative ruyi cloud-scroll lobes around the bow
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lobe = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0045, 6, 12), antiqueBrassMat);
    lobe.position.set(Math.cos(a) * 0.056, 0.085 + Math.sin(a) * 0.056, 0);
    keyBody.add(lobe);
  }
  // Top crown pearl finial on the bow
  const bowFinial = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), antiqueBrassMat);
  bowFinial.position.set(0, 0.146, 0);

  // Tapered cylindrical key shaft with 3 turned decorative brass collar rings
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.19, 12), antiqueBrassMat);
  shaft.position.set(0, -0.055, 0);
  const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), darkBronzeMat);
  tipCap.position.set(0, -0.15, 0);

  for (const cy of [0.025, 0.008, -0.042]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0042, 8, 16), darkBronzeMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, cy, 0);
    keyBody.add(collar);
  }

  // Stepped traditional Chinese notched ward bit (古式阶梯雕齿片)
  const bitMain = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.009), antiqueBrassMat);
  bitMain.position.set(0.028, -0.115, 0);
  const bitTooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.011), darkBronzeMat);
  bitTooth1.position.set(0.044, -0.132, 0);
  const bitTooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.014, 0.011), darkBronzeMat);
  bitTooth2.position.set(0.042, -0.098, 0);
  const bitNotchBar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.012), antiqueBrassMat);
  bitNotchBar.position.set(0.018, -0.115, 0);

  keyBody.add(bowOuter, bowInner, bowFinial, shaft, tipCap, bitMain, bitTooth1, bitTooth2, bitNotchBar);

  // Braided Crimson Silk Cord (盘结红绳) tied through the bow eye & draping gracefully with tassel!
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.042, 0.095, 0.006),
    new THREE.Vector3(-0.075, 0.088, 0.015),
    new THREE.Vector3(-0.098, 0.045, 0.012),
    new THREE.Vector3(-0.088, -0.015, 0.008),
    new THREE.Vector3(-0.105, -0.075, 0.012),
  ]);
  const cordLoop = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 18, 0.0048, 8, false), redCordMat);

  // Traditional Chinese Knot (盘长结) + Golden Bead + Crimson Silk Tassel
  const knotCenter = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.012), redCordMat);
  knotCenter.position.set(-0.095, 0.025, 0.012);
  knotCenter.rotation.z = Math.PI / 4;
  for (const [kx, ky] of [
    [-0.095, 0.044],
    [-0.095, 0.006],
    [-0.114, 0.025],
    [-0.076, 0.025],
  ]) {
    const knotEar = new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.0028, 6, 10), redCordMat);
    knotEar.position.set(kx, ky, 0.012);
    keyBody.add(knotEar);
  }

  const goldBead = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), antiqueBrassMat);
  goldBead.position.set(-0.105, -0.078, 0.012);

  // Layered silk tassel skirt
  const tasselCap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.018, 10), antiqueBrassMat);
  tasselCap.position.set(-0.105, -0.094, 0.012);
  const tasselFringe = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.075, 12, 1, true), redCordMat);
  tasselFringe.position.set(-0.105, -0.138, 0.012);

  keyBody.add(cordLoop, knotCenter, goldBead, tasselCap, tasselFringe);
  root.add(keyBody);

  return root;
}

/**
 * 2. 沾血红绣鞋 (Sculpted Pair of Traditional Chinese Upturned-Toe Embroidered Bridal Shoes)
 * - Anatomical tapered cloth sole, curved embroidered crimson silk vamp, graceful upturned pointed toe,
 *   hollow dark interior shoe opening with gold brocade trim & silk vamp bow.
 */
export function createEmbroideredBridalShoePairModel(): THREE.Group {
  const pairGroup = new THREE.Group();

  const vampTex = createEmbroideredShoeTexture();
  const vampMat = new THREE.MeshStandardMaterial({
    map: vampTex,
    emissive: 0x260406,
    emissiveIntensity: 0.35,
    roughness: 0.56,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xded6c7,
    roughness: 0.88,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x240507,
    roughness: 0.92,
  });

  const goldPipingMat = new THREE.MeshStandardMaterial({
    color: 0xd9b056,
    emissive: 0x2c1e06,
    emissiveIntensity: 0.3,
    metalness: 0.65,
    roughness: 0.38,
  });

  const buildSingleBridalShoe = (mirrorX: -1 | 1): THREE.Group => {
    const shoe = new THREE.Group();

    // 1) Anatomical feminine sole shape (narrow heel -> slender arch -> tapered pointed toe)
    const soleShape = new THREE.Shape();
    soleShape.moveTo(0, -0.105); // Heel back
    soleShape.bezierCurveTo(0.034, -0.105, 0.036, -0.045, 0.026, -0.005); // Right arch waist
    soleShape.bezierCurveTo(0.042, 0.038, 0.036, 0.088, 0, 0.132); // Pointed toe tip
    soleShape.bezierCurveTo(-0.036, 0.088, -0.042, 0.038, -0.026, -0.005); // Left arch waist
    soleShape.bezierCurveTo(-0.036, -0.045, -0.034, -0.105, 0, -0.105);

    const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    soleGeo.rotateX(Math.PI / 2);
    const soleMesh = new THREE.Mesh(soleGeo, soleMat);
    soleMesh.position.y = 0.018;
    shoe.add(soleMesh);

    // 2) Sculpted curved embroidered crimson vamp shell wrapping around sole
    const vampGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.046,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.005,
      bevelSegments: 3,
    });
    vampGeo.rotateX(Math.PI / 2);
    const vampMesh = new THREE.Mesh(vampGeo, vampMat);
    vampMesh.position.y = 0.064;
    vampMesh.scale.set(0.95, 1.0, 0.96);
    shoe.add(vampMesh);

    // 3) Graceful curved upturned pointed bridal toe (翘头鞋尖)
    const toeCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.038, 0.098),
      new THREE.Vector3(0, 0.044, 0.142),
      new THREE.Vector3(0, 0.072, 0.158)
    );
    const toeCap = new THREE.Mesh(new THREE.TubeGeometry(toeCurve, 10, 0.022, 10, false), vampMat);
    // Taper toe vertices cleanly into an upturned pointed tip
    const pos = toeCap.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp((z - 0.098) / 0.065, 0, 1);
      const shrink = 1 - t * 0.78;
      pos.setX(i, pos.getX(i) * shrink);
      pos.setY(i, 0.038 + (pos.getY(i) - 0.038) * (1 - t * 0.35) + t * 0.022);
    }
    toeCap.geometry.computeVertexNormals();
    shoe.add(toeCap);

    // 4) Recessed dark hollow shoe opening (真实鞋口凹槽) + antique-gold brocade collar piping
    const opening = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.024, 0.012, 16), interiorMat);
    opening.scale.set(0.95, 1.0, 1.95);
    opening.position.set(0, 0.074, -0.022);

    const collarRim = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0055, 8, 22), goldPipingMat);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.scale.set(0.94, 1.85, 1.0);
    collarRim.position.set(0, 0.075, -0.022);

    // Raised curved heel counter behind opening
    const heelCounter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.035, 0.048, 14, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      vampMat
    );
    heelCounter.position.set(0, 0.062, -0.072);

    // Delicate golden floral button & crimson silk bow at vamp front
    const bowPearl = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), goldPipingMat);
    bowPearl.position.set(0, 0.078, 0.048);
    const bowWingL = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), vampMat);
    bowWingL.scale.set(1.4, 0.55, 0.8);
    bowWingL.position.set(-0.014, 0.076, 0.044);
    const bowWingR = bowWingL.clone();
    bowWingR.position.x = 0.014;

    shoe.add(opening, collarRim, heelCounter, bowPearl, bowWingL, bowWingR);
    shoe.scale.x = mirrorX;
    return shoe;
  };

  const leftShoe = buildSingleBridalShoe(1);
  leftShoe.position.set(-0.068, 0, 0.01);
  leftShoe.rotation.y = 0.14;

  const rightShoe = buildSingleBridalShoe(-1);
  rightShoe.position.set(0.068, 0, -0.012);
  rightShoe.rotation.y = -0.18;

  pairGroup.add(leftShoe, rightShoe);
  return pairGroup;
}

/**
 * 3. 合婚庚帖 (Partially Unrolled Crimson & Gold-Flecked Traditional Marriage Scroll)
 * - Curved calligraphy parchment with gold borders, flanking rosewood scroll rollers with
 *   turned golden endcaps, and draped crimson silk binding ribbon.
 */
export function createMarriageScrollModel(): THREE.Group {
  const root = new THREE.Group();

  const scrollTex = createBetrothalScrollTexture();
  const paperMat = new THREE.MeshStandardMaterial({
    map: scrollTex,
    emissive: 0x360808,
    emissiveMap: scrollTex,
    emissiveIntensity: 0.42,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });

  const rosewoodMat = new THREE.MeshStandardMaterial({
    color: 0x2c120d,
    roughness: 0.48,
    metalness: 0.12,
  });

  const goldCapMat = new THREE.MeshStandardMaterial({
    color: 0xdcb358,
    emissive: 0x332107,
    emissiveIntensity: 0.4,
    metalness: 0.78,
    roughness: 0.3,
  });

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xb81219,
    emissive: 0x350406,
    emissiveIntensity: 0.4,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const scrollAssembly = new THREE.Group();
  scrollAssembly.rotation.set(0.45, -Math.PI / 2, 0.08);

  // Gently arched open betrothal scroll sheet
  const sheetGeo = new THREE.PlaneGeometry(0.28, 0.21, 16, 4);
  const pos = sheetGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = x / 0.14; // -1 .. +1
    // Gentle paper arch lifting slightly in the center & curling into the rollers at edges
    const z = Math.cos(nx * Math.PI * 0.5) * 0.022;
    pos.setZ(i, z);
  }
  sheetGeo.computeVertexNormals();
  const sheet = new THREE.Mesh(sheetGeo, paperMat);
  scrollAssembly.add(sheet);

  // Flanking rosewood scroll rollers + rolled paper volume + antique gold finial endcaps
  for (const side of [-1, 1]) {
    const rx = side * 0.148;
    const rolledPaper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.218, 14),
      ribbonMat
    );
    rolledPaper.position.set(rx, 0, -0.006);

    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.268, 12),
      rosewoodMat
    );
    rod.position.set(rx, 0, -0.006);

    for (const endY of [-0.142, 0.142]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.024, 12), goldCapMat);
      cap.position.set(rx, endY, -0.006);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), goldCapMat);
      knob.position.set(rx, endY + Math.sign(endY) * 0.014, -0.006);
      scrollAssembly.add(cap, knob);
    }

    scrollAssembly.add(rolledPaper, rod);
  }

  // Crimson silk tie ribbon curled gracefully off the right roller
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.148, -0.02, 0.012),
    new THREE.Vector3(0.185, -0.06, 0.024),
    new THREE.Vector3(0.165, -0.12, 0.016),
    new THREE.Vector3(0.205, -0.175, 0.008),
  ]);
  const tieRibbon = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 14, 0.0055, 6, false), ribbonMat);
  scrollAssembly.add(tieRibbon);

  root.add(scrollAssembly);
  return root;
}

/**
 * 4. 破煞喜印 (Carved Cinnabar-Jade Square Exorcism Seal with Sculpted Beast Knob & Red Tassel)
 * - Two-tiered beveled cinnabar plinth with gold seal-script inscriptions, sculpted arched
 *   auspicious beast knob (瑞兽印钮), and red silk tassel threaded through the knob arch!
 */
export function createExorcismSealModel(): THREE.Group {
  const root = new THREE.Group();

  const plinthTex = createSealPlinthTexture();
  const sideMat = new THREE.MeshStandardMaterial({
    map: plinthTex,
    emissive: 0x3b080a,
    emissiveMap: plinthTex,
    emissiveIntensity: 0.55,
    roughness: 0.36,
    metalness: 0.18,
  });

  const cinnabarJadeMat = new THREE.MeshStandardMaterial({
    color: 0x9c161c,
    emissive: 0x3a0709,
    emissiveIntensity: 0.5,
    roughness: 0.32,
    metalness: 0.14,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe0b75c,
    emissive: 0x3a2607,
    emissiveIntensity: 0.52,
    metalness: 0.78,
    roughness: 0.28,
  });

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xd4161e,
    emissive: 0x480508,
    emissiveIntensity: 0.5,
    roughness: 0.72,
  });

  // Lower square seal stamp base (印体底座)
  const lowerPlinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.135, 0.088, 0.135),
    [sideMat, sideMat, cinnabarJadeMat, cinnabarJadeMat, sideMat, sideMat]
  );
  lowerPlinth.position.y = 0.044;

  // Gold-inlaid collar step & beveled upper platform (阶梯印台)
  const goldCollar = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.012, 0.142), goldTrimMat);
  goldCollar.position.y = 0.092;

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.022, 0.114), cinnabarJadeMat);
  upperDeck.position.y = 0.108;

  // Sculpted Archaic Auspicious Beast Arch Knob (雕兽拱形印钮)
  const beastGroup = new THREE.Group();
  beastGroup.position.y = 0.118;

  // Arched dragon-beast spine creating a true hollow eye for the silk tassel cord
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.004, -0.042),
    new THREE.Vector3(0, 0.052, -0.025),
    new THREE.Vector3(0, 0.068, 0.002),
    new THREE.Vector3(0, 0.056, 0.028),
    new THREE.Vector3(0, 0.012, 0.042),
  ]);
  const beastArch = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 18, 0.016, 10, false), goldTrimMat);

  // Beast head, snout, twin horns & mane ridges
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), goldTrimMat);
  head.scale.set(0.92, 0.85, 1.25);
  head.position.set(0, 0.052, 0.032);
  for (const sx of [-0.012, 0.012]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.022, 6), goldTrimMat);
    horn.position.set(sx, 0.072, 0.024);
    horn.rotation.set(-0.45, 0, -Math.sign(sx) * 0.25);
    beastGroup.add(horn);
  }
  // Curled archaic tail at rear
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.005, 6, 12, Math.PI * 1.4), goldTrimMat);
  tail.rotation.y = Math.PI / 2;
  tail.position.set(0, 0.028, -0.044);

  beastGroup.add(beastArch, head, tail);

  // Crimson silk cord threaded cleanly through the hollow arch under the beast knob + tassel!
  const sealCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.025, 0.145, 0),
    new THREE.Vector3(0.022, 0.145, 0),
    new THREE.Vector3(0.072, 0.125, 0.025),
    new THREE.Vector3(0.095, 0.075, 0.045),
    new THREE.Vector3(0.098, 0.015, 0.048),
  ]);
  const sealCord = new THREE.Mesh(new THREE.TubeGeometry(sealCordCurve, 16, 0.0045, 8, false), cordMat);
  const sealBead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), goldTrimMat);
  sealBead.position.set(0.098, 0.01, 0.048);
  const sealTassel = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.068, 10, 1, true), cordMat);
  sealTassel.position.set(0.098, -0.028, 0.048);

  root.add(lowerPlinth, goldCollar, upperDeck, beastGroup, sealCord, sealBead, sealTassel);
  return root;
}
