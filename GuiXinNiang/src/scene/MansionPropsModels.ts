import * as THREE from 'three';

/**
 * Weathered mossy bluestone masonry texture for the Backyard Ancient Well (01 院子古井).
 */
function createMossyWellStoneTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#333b3c';
  ctx.fillRect(0, 0, w, h);

  const rows = 5;
  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 7;
    const colW = w / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = 52 + ((r * 13 + c * 29) % 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 8})`;
      ctx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);

      // Subtle bevel highlight
      ctx.fillStyle = 'rgba(180, 198, 200, 0.12)';
      ctx.fillRect(bx + 3, by + 3, colW - 6, 4);
    }
  }

  // Damp dark moss patches creeping up from base & between mortar joints
  for (let i = 0; i < 42; i++) {
    const mx = ((i * 83) % w);
    const my = h * 0.45 + ((i * 59) % (h * 0.55));
    const mr = 14 + (i % 24);
    const g = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    g.addColorStop(0, 'rgba(42, 68, 38, 0.72)');
    g.addColorStop(1, 'rgba(42, 68, 38, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Openwork carved Chinese fretwork & Wan-zi (回纹/万字) wood lattice valance texture
 * for the Thousand-Craft Canopy Bed (03 喜房千工床) — delicate antique mahogany woodcarving!
 */
function createCarvedBedLatticeTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const darkWood = '#4a1c12';
  const hiWood = '#783422';

  // Outer carved rosewood cornice frame
  ctx.strokeStyle = darkWood;
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, w - 22, h - 22);
  ctx.strokeStyle = hiWood;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // 4 refined symmetrical Chinese lattice window bays with Wan-zi / cloud key-fret patterns
  const bays = 4;
  const pad = 26;
  const bayW = (w - pad * 2) / bays;

  for (let i = 0; i < bays; i++) {
    const x0 = pad + i * bayW;
    const x1 = x0 + bayW;
    const cx = (x0 + x1) * 0.5;
    const cy = h * 0.5;

    // Vertical divider mullions
    ctx.strokeStyle = darkWood;
    ctx.lineWidth = 14;
    ctx.strokeRect(x0 + 6, 22, bayW - 12, h - 44);

    // Delicate inner Chinese rectangular key-fret & ice-ray lattice bars
    const drawLatticePass = (color: string, lw: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = 'square';

      // Inner nested frame
      ctx.strokeRect(x0 + 26, 42, bayW - 52, h - 84);
      // Central diamond cartouche
      ctx.beginPath();
      ctx.moveTo(cx, 44);
      ctx.lineTo(x1 - 30, cy);
      ctx.lineTo(cx, h - 44);
      ctx.lineTo(x0 + 30, cy);
      ctx.closePath();
      ctx.stroke();

      // Corner stepped Chinese frets (回纹角花)
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const rx = cx + sx * (bayW * 0.34);
          const ry = cy + sy * 62;
          ctx.beginPath();
          ctx.moveTo(rx, ry - sy * 22);
          ctx.lineTo(rx - sx * 26, ry - sy * 22);
          ctx.lineTo(rx - sx * 26, ry);
          ctx.stroke();
        }
      }

      // Delicate central longevity square (方胜/回字纹)
      ctx.strokeRect(cx - 26, cy - 26, 52, 52);
      ctx.strokeRect(cx - 12, cy - 12, 24, 24);
    };

    drawLatticePass(darkWood, 9);
    drawLatticePass(hiWood, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dark eerie moonlit well water texture with subtle concentric ripples & pale lunar shimmer.
 */
function createWellWaterTexture(): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  // Deep cold teal-black subterranean well water gradient
  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, s * 0.5);
  bg.addColorStop(0, '#132830');
  bg.addColorStop(0.55, '#0a1920');
  bg.addColorStop(0.88, '#050c10');
  bg.addColorStop(1, '#020507');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Subtle concentric water ripples radiating from the hanging rope
  for (let r = 34; r < s * 0.46; r += 26) {
    const alpha = Math.max(0.05, 0.28 - (r / (s * 0.5)) * 0.22);
    ctx.strokeStyle = `rgba(148, 202, 218, ${alpha})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Pale ghostly moon reflection shimmering on the dark water surface!
  const moonRefl = ctx.createRadialGradient(cx - 48, cy - 42, 4, cx - 48, cy - 42, 68);
  moonRefl.addColorStop(0, 'rgba(218, 238, 248, 0.58)');
  moonRefl.addColorStop(0.42, 'rgba(155, 198, 216, 0.25)');
  moonRefl.addColorStop(1, 'rgba(120, 165, 185, 0)');
  ctx.fillStyle = moonRefl;
  ctx.beginPath();
  ctx.arc(cx - 48, cy - 42, 68, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Starry deep-midnight sky dome gradient texture for outdoor sky overhead.
 */
function createStarryNightSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#070e18'); // Zenith deep midnight indigo
  sky.addColorStop(0.36, '#0d1b28'); // Upper night sky
  sky.addColorStop(0.55, '#172936'); // Misty horizon glow
  sky.addColorStop(1, '#0b141a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle wispy night cloud bands
  for (let i = 0; i < 28; i++) {
    const cx = ((i * 157) % w);
    const cy = h * (0.14 + ((i * 73) % 36) * 0.01);
    const rx = 65 + (i % 5) * 32;
    const ry = 14 + (i % 3) * 10;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(115, 152, 174, 0.09)');
    cg.addColorStop(1, 'rgba(115, 152, 174, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp subtle twinkling stars across upper hemisphere
  for (let i = 0; i < 240; i++) {
    const sx = ((i * 263 + 17) % w);
    const sy = ((i * 109 + 23) % Math.floor(h * 0.48));
    const r = i % 9 === 0 ? 1.7 : 0.9;
    const a = 0.28 + (i % 7) * 0.09;
    ctx.fillStyle = `rgba(225, 240, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Embroidered gold-on-crimson silk bridal quilt & valance texture (金凤牡丹大红喜被).
 */
function createBridalQuiltTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#961218');
  g.addColorStop(0.5, '#7c0e14');
  g.addColorStop(1, '#58090e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Double gold brocade border
  ctx.strokeStyle = '#d9ae54';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Embroidered golden peony medallions across the quilt
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cx = 106 + c * 150;
      const cy = 106 + r * 150;
      ctx.strokeStyle = 'rgba(222, 178, 86, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(218, 172, 78, 0.42)';
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 14, 7, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ecc872';
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tall crimson Dragon-Phoenix Wedding Candle texture (大红金绘龙凤喜烛, 04 拜天地烛台).
 */
function createDragonCandleTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#d81c22');
  g.addColorStop(0.5, '#b61318');
  g.addColorStop(1, '#7c0a0e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle melted wax drips near top
  ctx.fillStyle = 'rgba(245, 70, 62, 0.55)';
  for (let i = 0; i < 9; i++) {
    const dx = 18 + i * 27;
    const len = 35 + ((i * 43) % 75);
    ctx.beginPath();
    ctx.roundRect(dx, 0, 9, len, 4);
    ctx.fill();
  }

  // Painted golden dragon/phoenix & "囍" motif wrapping around candle shaft
  ctx.strokeStyle = '#f0ca6e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(28, h * 0.22);
  ctx.bezierCurveTo(180, h * 0.34, 48, h * 0.56, 220, h * 0.72);
  ctx.stroke();

  ctx.fillStyle = '#f2cc70';
  ctx.font = 'bold 72px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('囍', w * 0.5, h * 0.48);

  ctx.strokeStyle = '#dfb556';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.88);
  ctx.lineTo(w, h * 0.88);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Luminous cratered pale-silver Full Moon texture for the outdoor night sky!
 */
function createFullMoonTexture(): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, s, s);
  const cx = s / 2;
  const cy = s / 2;

  // Wide atmospheric silver-blue moon halo
  const halo = ctx.createRadialGradient(cx, cy, s * 0.16, cx, cy, s * 0.5);
  halo.addColorStop(0, 'rgba(225, 240, 250, 0.92)');
  halo.addColorStop(0.38, 'rgba(170, 206, 224, 0.46)');
  halo.addColorStop(0.7, 'rgba(110, 152, 174, 0.14)');
  halo.addColorStop(1, 'rgba(80, 120, 140, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, s, s);

  // Crisp luminous moon disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.21, 0, Math.PI * 2);
  ctx.clip();

  const disc = ctx.createRadialGradient(cx - 18, cy - 18, 10, cx, cy, s * 0.22);
  disc.addColorStop(0, '#fcfef8');
  disc.addColorStop(0.75, '#e2eef2');
  disc.addColorStop(1, '#b6cdd6');
  ctx.fillStyle = disc;
  ctx.fillRect(0, 0, s, s);

  // Soft lunar maria / craters
  const craters = [
    [-28, -22, 26],
    [24, -12, 32],
    [-14, 24, 28],
    [34, 28, 18],
    [-42, 12, 16],
    [4, -36, 18],
  ];
  for (const [ox, oy, r] of craters) {
    const cg = ctx.createRadialGradient(cx + ox, cy + oy, 2, cx + ox, cy + oy, r);
    cg.addColorStop(0, 'rgba(112, 132, 142, 0.34)');
    cg.addColorStop(1, 'rgba(112, 132, 142, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Grainy grey-brown incense ash & sandy soil texture for the bronze incense tripod (香炉香灰土).
 */
function createIncenseAshSoilTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, s * 0.5);
  g.addColorStop(0, '#7c7368');
  g.addColorStop(0.55, '#62594f');
  g.addColorStop(1, '#3e3730');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Fine sandy ash grains & burnt incense charcoal specks
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % s;
    const y = (i * 139) % s;
    const r = 1 + (i % 3);
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(28, 22, 18, 0.55)'
        : i % 3 === 0
          ? 'rgba(182, 172, 158, 0.42)'
          : 'rgba(110, 96, 82, 0.45)';
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 01. 院子古井 (Courtyard Ancient Stone Well with Deep Hollow Shaft, Glistening Moonlit Water,
 *     A-Frame Timber Windlass, Half Plank Lid & Wooden Bucket)
 */
export function createAncientWellModel(
  darkWoodMat: THREE.Material,
  stoneMat: THREE.Material
): THREE.Group {
  const root = new THREE.Group();

  const mossyTex = createMossyWellStoneTexture();
  mossyTex.repeat.set(3.2, 1.0);
  const wellStoneMat = new THREE.MeshStandardMaterial({
    map: mossyTex,
    roughness: 0.88,
    metalness: 0.04,
  });

  const innerShaftTex = createMossyWellStoneTexture();
  innerShaftTex.wrapT = THREE.RepeatWrapping;
  innerShaftTex.repeat.set(3.0, 2.2);
  const innerShaftMat = new THREE.MeshStandardMaterial({
    map: innerShaftTex,
    color: 0x5c6866,
    roughness: 0.92,
    side: THREE.BackSide,
  });

  const waterTex = createWellWaterTexture();
  const wellWaterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    emissive: 0x1a3542,
    emissiveMap: waterTex,
    emissiveIntensity: 0.72,
    roughness: 0.12,
    metalness: 0.58,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0x8e7754,
    roughness: 0.94,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.58,
    metalness: 0.72,
  });

  // 1) OPEN-ENDED mossy stone outer curb + hollow deep stone shaft + recessed moonlit water!
  const curb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.9, 0.78, 18, 1, true),
    wellStoneMat
  );
  curb.position.y = 0.39;

  // Inner hollow stone shaft descending well below the rim (y: 0.78 down to -0.85)
  const innerShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 1.63, 18, 1, true),
    innerShaftMat
  );
  innerShaft.position.y = -0.035;

  // Heavy beveled circular stone well rim sitting cleanly around the hollow mouth
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.095, 10, 22), stoneMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.78;

  // Recessed glistening dark moonlit well water surface (0.62m below rim — clearly visible depth!)
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 22), wellWaterMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.y = 0.16;
  waterDisc.name = 'well-water';
  root.add(curb, innerShaft, rim, waterDisc);

  // 2) Half-covering weathered wooden plank lid resting across rear half of well mouth (Panel 01!)
  for (let i = 0; i < 3; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.045, 0.22), darkWoodMat);
    plank.position.set(0, 0.885, -0.52 + i * 0.25);
    plank.rotation.y = (i - 1) * 0.025;
    root.add(plank);
  }
  // Cross-batten holding the lid planks
  for (const bx of [-0.45, 0.45]) {
    const batten = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.74), darkWoodMat);
    batten.position.set(bx, 0.92, -0.27);
    root.add(batten);
  }

  // 3) Sturdy A-Frame Timber Windlass Pulley Stand (人字撑木辘轳架 matching Panel 01!)
  for (const sx of [-1, 1]) {
    const postX = sx * 1.02;
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.38, 0.13), darkWoodMat);
    upright.position.set(postX, 1.19, 0);

    // Front & back angled A-frame diagonal braces
    for (const sz of [-1, 1]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.48, 0.1), darkWoodMat);
      brace.position.set(postX, 1.15, sz * 0.42);
      brace.rotation.x = -sz * 0.34;
      root.add(brace);
    }

    // Horizontal side tie beam between A-frame legs
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.05), darkWoodMat);
    tie.position.set(postX, 1.68, 0);
    root.add(upright, tie);
  }

  // Top crossbeam
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.14, 0.16), darkWoodMat);
  topBeam.position.set(0, 2.28, 0);
  root.add(topBeam);

  // Wooden Windlass Drum wrapped in thick coiled hemp rope + iron crank handle!
  const drumY = 1.82;
  const drumShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.26, 10), darkWoodMat);
  drumShaft.rotation.z = Math.PI / 2;
  drumShaft.position.set(0, drumY, 0);

  const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.95, 14), darkWoodMat);
  drumBody.rotation.z = Math.PI / 2;
  drumBody.position.set(0, drumY, 0);

  // Thick coiled rope rings around the windlass drum
  for (let r = -5; r <= 5; r++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 6, 16), ropeMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(r * 0.036, drumY, 0);
    root.add(coil);
  }

  // Iron crank handle on right end
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), ironMat);
  crankArm.position.set(1.16, drumY - 0.14, 0);
  const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), darkWoodMat);
  crankGrip.rotation.z = Math.PI / 2;
  crankGrip.position.set(1.25, drumY - 0.28, 0);

  // Hanging rope descending all the way down into the dark well water!
  const hangRope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.72, 8), ropeMat);
  hangRope.position.set(0, 0.96, 0.12);

  root.add(drumShaft, drumBody, crankArm, crankGrip, hangRope);

  // 4) Weathered Wooden Stave Water Bucket with Iron Hoops sitting beside well (DOUBLE-SIDED so interior is solid!)
  const bucket = new THREE.Group();
  bucket.position.set(0.86, 0, 0.88);
  const bucketWoodMat = (darkWoodMat as THREE.MeshStandardMaterial).clone();
  bucketWoodMat.side = THREE.DoubleSide;
  const bucketBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.17, 0.42, 14, 1, true),
    bucketWoodMat
  );
  bucketBody.position.y = 0.21;
  const bucketBase = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), bucketWoodMat);
  bucketBase.rotation.x = -Math.PI / 2;
  bucketBase.position.y = 0.025;
  const hoop1 = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.011, 6, 16), ironMat);
  hoop1.rotation.x = Math.PI / 2;
  hoop1.position.y = 0.32;
  const hoop2 = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.011, 6, 16), ironMat);
  hoop2.rotation.x = Math.PI / 2;
  hoop2.position.y = 0.11;
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.008, 6, 16, Math.PI), ironMat);
  bail.position.y = 0.42;
  bail.rotation.x = 0.45;
  bucket.add(bucketBody, bucketBase, hoop1, hoop2, bail);
  root.add(bucket);

  return root;
}

/**
 * 02. 闺房梳妆台 (Ornate Carved Rosewood Stepped Vanity, Oval Brass Mirror,
 *     Red Candle, Open Jewelry Box, Rouge Compacts & Crimson Silk Cloth)
 * Positioned at local origin (0, 0, 0) with tabletop surface at y = 0.84, facing -Z into West Wing!
 */
export function createDressingVanityModel(brassMat: THREE.Material): THREE.Group {
  const root = new THREE.Group();

  const rosewoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c281b,
    emissive: 0x1e0c07,
    emissiveIntensity: 0.52,
    roughness: 0.62,
    metalness: 0.08,
  });

  const lacquerRedMat = new THREE.MeshStandardMaterial({
    color: 0xa6151c,
    emissive: 0x2a0507,
    emissiveIntensity: 0.4,
    roughness: 0.52,
  });

  const antiqueBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd8b25c,
    emissive: 0x45300c,
    emissiveIntensity: 0.55,
    roughness: 0.36,
    metalness: 0.78,
  });

  // 1) Four carved legs + decorative drawer cabinet apron + beveled tabletop (y = 0.84)
  for (const lx of [-0.7, 0.7]) {
    for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.82, 0.068), rosewoodMat);
      leg.position.set(lx, 0.41, lz);
      root.add(leg);
    }
  }
  const drawerBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.52), rosewoodMat);
  drawerBody.position.set(0, 0.69, 0);
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.055, 0.6), rosewoodMat);
  tabletop.position.set(0, 0.815, 0);
  root.add(drawerBody, tabletop);

  // 3 front carved drawer fronts with brass drop-pulls (facing -Z into the room!)
  for (const dx of [-0.44, 0, 0.44]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.02), rosewoodMat);
    panel.position.set(dx, 0.69, -0.265);
    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 6, 12), antiqueBrassMat);
    pull.position.set(dx, 0.69, -0.282);
    root.add(panel, pull);
  }

  // 2) Raised Stepped Side Jewelry-Drawer Tiers along back edge (z = +0.16, Panel 02!)
  const backTier = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.12, 0.2), rosewoodMat);
  backTier.position.set(0, 0.9, 0.18);
  root.add(backTier);
  for (const sx of [-0.52, 0.52]) {
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.18), rosewoodMat);
    upperBox.position.set(sx, 1.02, 0.18);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), antiqueBrassMat);
    knob.position.set(sx, 1.02, 0.082);
    root.add(upperBox, knob);
  }

  // 3) Ornate Oval Antique Brass Mirror on Carved Cradle Stand (Panel 02 center!)
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 1.24, 0.18);
  for (const mx of [-0.26, 0.26]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 0.045), rosewoodMat);
    post.position.set(mx, -0.14, 0);
    mirrorGroup.add(post);
  }
  const ovalFrame = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 10, 26), antiqueBrassMat);
  ovalFrame.scale.set(0.88, 1.18, 1.0);
  const ovalGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.23, 24),
    new THREE.MeshStandardMaterial({
      color: 0x76898f,
      emissive: 0x162228,
      roughness: 0.16,
      metalness: 0.88,
      side: THREE.DoubleSide,
    })
  );
  ovalGlass.scale.set(0.88, 1.18, 1.0);
  ovalGlass.position.z = -0.004;
  mirrorGroup.add(ovalFrame, ovalGlass);
  root.add(mirrorGroup);

  // 4) Boudoir Props (leaving center x ∈ [-0.22, +0.22], z ≈ -0.06 completely clear for Shoe 1!)
  // Left brass candlestick + tall red candle + warm flame
  const cX = -0.58;
  const cZ = -0.08;
  const holderBase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.062, 0.12, 12), antiqueBrassMat);
  holderBase.position.set(cX, 0.9, cZ);
  const holderPan = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.04, 0.025, 12), antiqueBrassMat);
  holderPan.position.set(cX, 0.96, cZ);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.22, 10), lacquerRedMat);
  candle.position.set(cX, 1.08, cZ);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.02, 0.08, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb838 })
  );
  flame.position.set(cX, 1.23, cZ);
  root.add(holderBase, holderPan, candle, flame);

  // Right open red lacquered jewelry box (朱漆首饰盒) + scattered rouge compacts & crimson silk cloth!
  const jBoxBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.12), lacquerRedMat);
  jBoxBase.position.set(0.42, 0.875, -0.02);
  jBoxBase.rotation.y = 0.22;
  const jBoxLid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), lacquerRedMat);
  jBoxLid.position.set(0.44, 0.945, 0.035);
  jBoxLid.rotation.set(-1.15, 0.22, 0);
  root.add(jBoxBase, jBoxLid);

  // Round porcelain rouge compacts & wooden comb
  const compactMat = new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.45 });
  const compact1 = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 12), compactMat);
  compact1.position.set(-0.34, 0.855, -0.1);
  const compact2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12), lacquerRedMat);
  compact2.position.set(-0.26, 0.852, -0.16);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.008, 0.042), brassMat);
  comb.position.set(0.28, 0.848, -0.16);
  comb.rotation.y = -0.35;
  // Crumpled crimson silk scarf draped over right edge
  const silk = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.34), lacquerRedMat);
  silk.position.set(0.62, 0.848, -0.08);
  silk.rotation.y = 0.18;
  root.add(compact1, compact2, comb, silk);

  return root;
}

/**
 * 03. 喜房千工床 (Carved Chinese Wedding Canopy Bed with Openwork Lattice Valance,
 *     Gold-Fringed Crimson Swag Curtains, Embroidered Gold-Red Quilt & Stacked Pillows)
 * Preserves the EXACT under-bed hiding clearance (y < 0.65) and footprint for `west-bed`!
 */
export function createCanopyBedModel(): THREE.Group {
  const root = new THREE.Group();

  const bedWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c2619,
    emissive: 0x1e0c07,
    emissiveIntensity: 0.52,
    roughness: 0.65,
    metalness: 0.06,
  });

  const latticeTex = createCarvedBedLatticeTexture();
  const latticeMat = new THREE.MeshStandardMaterial({
    map: latticeTex,
    emissive: 0x240d07,
    emissiveMap: latticeTex,
    emissiveIntensity: 0.55,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  const quiltTex = createBridalQuiltTexture();
  const quiltMat = new THREE.MeshStandardMaterial({
    map: quiltTex,
    emissive: 0x2a0507,
    emissiveMap: quiltTex,
    emissiveIntensity: 0.45,
    roughness: 0.72,
  });

  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0x861016,
    emissive: 0x240406,
    emissiveIntensity: 0.42,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdcb358,
    emissive: 0x3b2708,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.55,
  });

  // 1) Carved platform frame & 4 sturdy bed legs (keeping open space underneath for west-bed hiding!)
  const platform = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.14, 2.34), bedWoodMat);
  platform.position.y = 0.72;
  const goldSkirtTrim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.025, 2.36), goldTrimMat);
  goldSkirtTrim.position.y = 0.66;
  root.add(platform, goldSkirtTrim);

  // 4 carved canopy corner posts + rear/side headboard railings
  for (const [px, pz] of [
    [-0.98, -1.1],
    [0.98, -1.1],
    [-0.98, 1.1],
    [0.98, 1.1],
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.52, 0.11), bedWoodMat);
    post.position.set(px, 1.26, pz);
    root.add(post);
  }

  // Carved back & side railing panels around the mattress
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 2.18), bedWoodMat);
  backPanel.position.set(-0.98, 1.12, 0);
  const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.48, 0.06), bedWoodMat);
  sideRailL.position.set(0, 1.02, -1.1);
  const sideRailR = sideRailL.clone();
  sideRailR.position.z = 1.1;
  root.add(backPanel, sideRailL, sideRailR);

  // 2) Embroidered Gold-on-Red Silk Mattress, Quilt & Stacked Bridal Pillows (ZERO UV STRETCHING!)
  // Top face uses embroidered gold-peony quilt texture; thin vertical sides use solid crimson brocade silk!
  const silkSideMat = new THREE.MeshStandardMaterial({
    color: 0x7c0e14,
    emissive: 0x220406,
    emissiveIntensity: 0.4,
    roughness: 0.74,
  });
  const quiltBoxMats = [
    silkSideMat, // +X
    silkSideMat, // -X
    quiltMat, // +Y (Top face — crisp unstretched circular peonies!)
    silkSideMat, // -Y
    silkSideMat, // +Z
    silkSideMat, // -Z
  ];

  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.18, 2.08), quiltBoxMats);
  mattress.position.set(0, 0.88, 0);
  const foldedQuilt = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.11, 1.48), quiltBoxMats);
  foldedQuilt.position.set(0.12, 1.02, 0.18);
  root.add(mattress, foldedQuilt);

  // Pair of stacked red-and-gold embroidered bridal pillows at headboard (pillowy beveled profile, zero stretch!)
  const pillowQuiltTex = createBridalQuiltTexture();
  pillowQuiltTex.repeat.set(0.55, 0.35);
  const pillowTopMat = new THREE.MeshStandardMaterial({
    map: pillowQuiltTex,
    emissive: 0x260507,
    emissiveMap: pillowQuiltTex,
    emissiveIntensity: 0.42,
    roughness: 0.74,
  });
  const pillowMats = [
    silkSideMat,
    silkSideMat,
    pillowTopMat,
    silkSideMat,
    silkSideMat,
    silkSideMat,
  ];
  for (const [py, pz] of [
    [1.03, -0.78],
    [1.14, -0.76],
    [1.03, -0.34],
  ]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.34), pillowMats);
    pillow.position.set(-0.46, py, pz);
    root.add(pillow);
  }

  // 3) Ornate Openwork Carved Roof Cornice & Lattice Valance Frieze (千工床精致回纹镂空顶檐)
  const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.12, 2.44), bedWoodMat);
  roofFrame.position.y = 2.48;
  const frontLattice = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.44), latticeMat);
  frontLattice.rotation.y = Math.PI / 2;
  frontLattice.position.set(0.99, 2.22, 0);
  const sideLatticeL = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 0.44), latticeMat);
  sideLatticeL.position.set(0, 2.22, -1.1);
  const sideLatticeR = sideLatticeL.clone();
  sideLatticeR.position.z = 1.1;
  root.add(roofFrame, frontLattice, sideLatticeL, sideLatticeR);

  // 4) Sculpted Pleated Draped Crimson Bed Curtains with Golden Tie-Cords & Swags (NOT PVC pipes!)
  for (const sz of [-0.62, 0.0, 0.62]) {
    const swagCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0.96, 2.02, sz - 0.34),
      new THREE.Vector3(1.01, 1.72, sz),
      new THREE.Vector3(0.96, 2.02, sz + 0.34)
    );
    const swag = new THREE.Mesh(new THREE.TubeGeometry(swagCurve, 14, 0.048, 10, false), curtainMat);
    swag.scale.set(0.55, 1.0, 1.0);
    const goldEdge = new THREE.Mesh(new THREE.TubeGeometry(swagCurve, 14, 0.011, 6, false), goldTrimMat);
    goldEdge.position.y = -0.048;
    root.add(swag, goldEdge);
  }

  // Sculpted pinched-waist pleated silk side curtains (hour-glass gathered drape + snug gold cord!)
  const createGatheredCurtainGeo = (): THREE.BufferGeometry => {
    const segY = 14;
    const segR = 24;
    const geo = new THREE.CylinderGeometry(0.11, 0.145, 1.38, segR, segY, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i); // -0.69 .. +0.69
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const baseR = Math.hypot(x, z);
      // Graceful waist pinch at y = -0.14 where the gold tie cord gathers the silk!
      const pinchDist = (y + 0.14) / 0.34;
      const waistFactor = 1.0 - 0.44 * Math.exp(-pinchDist * pinchDist);
      // Soft vertical cloth pleats around circumference
      const pleat = 1.0 + Math.sin(ang * 10) * 0.11;
      const newR = baseR * waistFactor * pleat;
      pos.setX(i, Math.cos(ang) * newR);
      pos.setZ(i, Math.sin(ang) * newR);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const gatheredCurtainGeo = createGatheredCurtainGeo();

  for (const side of [-1, 1]) {
    const drape = new THREE.Mesh(gatheredCurtainGeo, curtainMat);
    drape.position.set(0.93, 1.44, side * 0.94);
    const tieCord = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 18), goldTrimMat);
    tieCord.rotation.x = Math.PI / 2;
    tieCord.position.set(0.93, 1.3, side * 0.94);
    root.add(drape, tieCord);
  }

  return root;
}

/**
 * 04. 拜天地烛台与三足铜香炉 (Ornate Turned-Bronze Dragon-Phoenix Candlesticks,
 *     Gold-Painted Tall Red Bridal Candles, 3-Legged Bronze Incense Tripod & Nuptial Goblets)
 */
export function createCeremonialAltarProps(tableTopY: number, tableZ: number): {
  group: THREE.Group;
  flameL: THREE.Mesh;
  flameR: THREE.Mesh;
} {
  const group = new THREE.Group();

  const antiqueBronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc8a14d,
    emissive: 0x3b2809,
    emissiveIntensity: 0.48,
    roughness: 0.38,
    metalness: 0.78,
  });

  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x6f572b,
    emissive: 0x221706,
    emissiveIntensity: 0.38,
    roughness: 0.48,
    metalness: 0.72,
  });

  const candleTex = createDragonCandleTexture();
  const candleMat = new THREE.MeshStandardMaterial({
    map: candleTex,
    emissive: 0x3b0608,
    emissiveMap: candleTex,
    emissiveIntensity: 0.45,
    roughness: 0.48,
  });

  // 1) Pair of Ornate Turned-Bronze Dragon-Ear Candlesticks + Tall Dragon-Phoenix Candles (Panel 04!)
  const standProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.105, 0.0),
    new THREE.Vector2(0.088, 0.055),
    new THREE.Vector2(0.042, 0.1),
    new THREE.Vector2(0.058, 0.145), // Mid knop
    new THREE.Vector2(0.032, 0.19),
    new THREE.Vector2(0.092, 0.235), // Wide drip tray
    new THREE.Vector2(0.082, 0.255),
    new THREE.Vector2(0.042, 0.255),
  ];
  const standGeo = new THREE.LatheGeometry(standProfile, 18);

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffb636,
    transparent: true,
    opacity: 0.95,
  });
  const flameGeo = new THREE.ConeGeometry(0.026, 0.11, 10);

  const flames: THREE.Mesh[] = [];
  for (const cx of [-0.54, 0.54]) {
    const stand = new THREE.Mesh(standGeo, antiqueBronzeMat);
    stand.position.set(cx, tableTopY, tableZ);

    // Ornate scrolled dragon-ear handles flanking the bronze candlestick stem
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 6, 12, Math.PI * 1.4), antiqueBronzeMat);
      ear.position.set(cx + s * 0.068, tableTopY + 0.14, tableZ);
      ear.rotation.z = s * -0.4;
      group.add(ear);
    }

    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.36, 14), candleMat);
    candle.position.set(cx, tableTopY + 0.43, tableZ);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(cx, tableTopY + 0.66, tableZ);
    flames.push(flame);

    group.add(stand, candle, flame);
  }

  // 2) Three-Legged Twin-Ear Bronze Incense Tripod (三足双耳古铜香炉 + 三炷燃香, Panel 04 center!)
  const censerGroup = new THREE.Group();
  censerGroup.position.set(0, tableTopY, tableZ - 0.02);

  const censerProfile = [
    new THREE.Vector2(0.01, 0.05),
    new THREE.Vector2(0.095, 0.055),
    new THREE.Vector2(0.118, 0.115),
    new THREE.Vector2(0.092, 0.175),
    new THREE.Vector2(0.105, 0.195),
    new THREE.Vector2(0.088, 0.195),
    new THREE.Vector2(0.082, 0.172),
  ];
  const censerBody = new THREE.Mesh(new THREE.LatheGeometry(censerProfile, 18), darkBronzeMat);
  censerGroup.add(censerBody);

  // Mounded grainy incense ash / soil surface inside the bronze tripod so the 3 incense sticks plant into real soil!
  const ashSoilTex = createIncenseAshSoilTexture();
  const ashSoilMat = new THREE.MeshStandardMaterial({
    map: ashSoilTex,
    roughness: 0.96,
    metalness: 0.02,
  });
  const ashMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.084, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    ashSoilMat
  );
  ashMound.scale.set(1.0, 0.28, 1.0);
  ashMound.position.y = 0.172;
  censerGroup.add(ashMound);

  // 3 tripod legs
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.08, 8), darkBronzeMat);
    leg.position.set(Math.cos(ang) * 0.068, 0.04, Math.sin(ang) * 0.068);
    censerGroup.add(leg);
  }

  // Twin arched bronze handles on left & right of censer rim
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0085, 6, 12, Math.PI), antiqueBronzeMat);
    ear.position.set(s * 0.105, 0.185, 0);
    ear.rotation.z = -s * 0.35;
    censerGroup.add(ear);
  }

  // 3 lit incense sticks with glowing red ember tips
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x8f7450, roughness: 0.9 });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff4518 });
  for (const [ix, tilt] of [
    [-0.022, 0.08],
    [0, 0],
    [0.022, -0.08],
  ]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.24, 5), stickMat);
    stick.position.set(ix, 0.27, 0);
    stick.rotation.z = tilt;
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), emberMat);
    ember.position.set(ix - tilt * 0.12, 0.39, 0);
    censerGroup.add(stick, ember);
  }
  group.add(censerGroup);

  // 3) Lacquered Offering Tray + Twin Golden Nuptial Wine Goblets (合卺双金爵酒杯)
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.018, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x3b1510, roughness: 0.65 })
  );
  tray.position.set(-0.24, tableTopY + 0.01, tableZ + 0.11);
  group.add(tray);

  for (const gx of [-0.29, -0.19]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.022, 0.055, 10), antiqueBronzeMat);
    stem.position.set(gx, tableTopY + 0.045, tableZ + 0.11);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.014, 0.045, 10), antiqueBronzeMat);
    bowl.position.set(gx, tableTopY + 0.088, tableZ + 0.11);
    group.add(stem, bowl);
  }

  return { group, flameL: flames[0], flameR: flames[1] };
}

/**
 * Creates a true distant starry night sky dome (radius 54m) + ONE high luminous Full Moon
 * suspended majestically in the sky far outside all mansion walls (zero wall clipping!).
 */
export function createMoonlitNightSkyDome(): THREE.Group {
  const skyGroup = new THREE.Group();
  skyGroup.position.set(0, 0, -7);

  const domeTex = createStarryNightSkyTexture();
  const domeMat = new THREE.MeshBasicMaterial({
    map: domeTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(54, 28, 18), domeMat);
  skyGroup.add(dome);

  // ONE real Full Moon hanging high in the night sky (visible from BOTH Front Courtyard & Backyard!)
  const moonTex = createFullMoonTexture();
  const moonMat = new THREE.MeshBasicMaterial({
    map: moonTex,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 9.8), moonMat);
  // Placed high overhead in the open starry sky (~65° from front courtyard, ~74° from backyard -> zero wall clipping!)
  moon.position.set(-6, 39, -3);
  moon.lookAt(0, 1.6, 0);
  skyGroup.add(moon);

  return skyGroup;
}

/**
 * Ornate Traditional Chinese Hexagonal Palace Hanging Lantern (古式六角雕花红纱宫灯)
 * rigged with a ceiling pivot + crooked loose-ring cage so it sways & flickers precariously!
 */
export function createPalaceLanternModel(): THREE.Group {
  const g = new THREE.Group();

  const frameWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b1810,
    roughness: 0.65,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfa44e,
    emissive: 0x3a2608,
    emissiveIntensity: 0.45,
    roughness: 0.4,
    metalness: 0.72,
  });
  const silkGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff9852,
    emissive: 0xff5a22,
    emissiveIntensity: 1.85,
    roughness: 0.75,
  });
  const tasselMat = new THREE.MeshStandardMaterial({
    color: 0xa6141a,
    emissive: 0x2e0506,
    roughness: 0.85,
  });

  // Loose ceiling iron mounting plate & hook ring (fixed to ceiling)
  const mountPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.03, 8), frameWoodMat);
  mountPlate.position.y = -0.015;
  mountPlate.rotation.z = 0.08; // Slightly pried loose from the ceiling beam!
  const mountRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12), brassMat);
  mountRing.position.y = -0.036;
  g.add(mountPlate, mountRing);

  // Precariously swinging pendulum pivot suspended from the ceiling ring
  const swayPivot = new THREE.Group();
  swayPivot.position.y = -0.036;

  // Hanging chain/rod from ceiling ring down to lantern canopy
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.46, 6), brassMat);
  rod.position.y = -0.23;

  // Slightly lopsided lantern cage (like one hanging wire slipped crooked!)
  const cageGroup = new THREE.Group();
  cageGroup.position.y = -0.46;
  cageGroup.rotation.set(-0.06, 0, 0.11);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 6), frameWoodMat);
  crown.position.y = -0.06;
  const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.34, 6), silkGlowMat);
  globe.position.y = -0.28;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.36, 0.018), frameWoodMat);
    rib.position.set(Math.cos(a) * 0.168, -0.28, Math.sin(a) * 0.168);
    cageGroup.add(rib);
  }
  const botRim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.06, 6), frameWoodMat);
  botRim.position.y = -0.48;
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), brassMat);
  bead.position.y = -0.53;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 8), tasselMat);
  tassel.position.y = -0.66;
  tassel.rotation.z = -0.07;

  cageGroup.add(crown, globe, botRim, bead, tassel);
  swayPivot.add(rod, cageGroup);
  g.add(swayPivot);

  g.userData.swayPivot = swayPivot;
  g.userData.glowMat = silkGlowMat;
  g.userData.baseEmissive = 1.85;
  g.userData.cordLen = 0.74;
  g.userData.lampKind = 'palace';
  return g;
}

/**
 * Traditional Antique Chinese Wall-Mounted Bracket Lantern (古式木挑臂红纱壁灯)
 * with slightly drooping loose bracket + precariously dangling swinging lantern!
 */
export function createWallSconceLanternModel(): THREE.Group {
  const g = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x38170f, roughness: 0.68 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfa44e,
    emissive: 0x352207,
    emissiveIntensity: 0.4,
    roughness: 0.4,
    metalness: 0.72,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffa65e,
    emissive: 0xff6228,
    emissiveIntensity: 1.75,
    roughness: 0.72,
  });
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0x9e1318, roughness: 0.85 });

  // Wall backplate & slightly drooping wooden bracket arm (loose old wall nails!)
  const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.035), woodMat);
  backplate.rotation.z = 0.06;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.32), woodMat);
  arm.position.set(0, 0.09, 0.16);
  arm.rotation.x = 0.085; // Noticeably sagging downward as if about to give way!
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.22), woodMat);
  strut.position.set(0, 0.0, 0.1);
  strut.rotation.x = -0.74;

  // Dangling lantern pivot suspended from the sagging tip of the bracket arm
  const swayPivot = new THREE.Group();
  swayPivot.position.set(0, 0.075, 0.295);

  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), brassMat);
  hook.position.set(0, -0.045, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.07, 6), woodMat);
  cap.position.set(0, -0.105, 0);
  cap.rotation.z = -0.08;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.22, 6), glowMat);
  body.position.set(0, -0.245, 0);
  body.rotation.z = -0.08;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.04, 6), woodMat);
  base.position.set(0, -0.365, 0);
  base.rotation.z = -0.08;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.14, 6), tasselMat);
  tassel.position.set(0, -0.455, 0);

  swayPivot.add(hook, cap, body, base, tassel);
  g.add(backplate, arm, strut, swayPivot);

  g.userData.swayPivot = swayPivot;
  g.userData.glowMat = glowMat;
  g.userData.baseEmissive = 1.75;
  g.userData.cordLen = 0.28;
  g.userData.lampKind = 'sconce';
  return g;
}
