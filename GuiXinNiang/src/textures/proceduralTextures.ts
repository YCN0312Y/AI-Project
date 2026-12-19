import * as THREE from 'three';

/**
 * Deterministic pseudo-random helper so procedural textures look consistent
 * across reloads and devices.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Aged dark Chinese wood planks texture (floorboards, doors, wardrobe, beams).
 */
export function createWoodTexture(
  baseColor = '#2c1d15',
  grainColor = '#170e09',
  planks = 5,
  seed = 101
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  const plankWidth = size / planks;

  for (let p = 0; p < planks; p++) {
    const x0 = p * plankWidth;
    // Slight per-plank tonal variation
    const shade = Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = shade > 0 ? `rgba(255,220,190,${shade / 260})` : `rgba(0,0,0,${-shade / 160})`;
    ctx.fillRect(x0, 0, plankWidth, size);

    // Longitudinal wood grain streaks
    for (let i = 0; i < 65; i++) {
      const gx = x0 + rand() * plankWidth;
      const alpha = 0.08 + rand() * 0.2;
      ctx.strokeStyle = grainColor;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 0.6 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      const drift = (rand() - 0.5) * 6;
      ctx.bezierCurveTo(gx + drift, size * 0.33, gx - drift, size * 0.66, gx, size);
      ctx.stroke();
    }

    // Occasional dark wood knot
    if (rand() > 0.45) {
      const kx = x0 + plankWidth * (0.25 + rand() * 0.5);
      const ky = rand() * size;
      const kr = 4 + rand() * 8;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = grainColor;
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 0.5, kr * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Plank seam
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = '#090503';
    ctx.fillRect(x0, 0, 2.5, size);
  }

  // Subtle grime & dust patches
  ctx.globalAlpha = 1;
  for (let i = 0; i < 35; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 45;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(10, 8, 6, 0.24)');
    g.addColorStop(1, 'rgba(10, 8, 6, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return finalizeTexture(canvas);
}

/**
 * Weathered Chinese red lacquer wood (pillars, gate panels, red threshold).
 */
export function createRedLacquerTexture(seed = 202): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#5a1312');
  grad.addColorStop(0.5, '#6e1917');
  grad.addColorStop(1, '#410c0b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical lacquer brushstrokes
  for (let i = 0; i < 120; i++) {
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(130, 32, 24, 0.16)' : 'rgba(24, 5, 5, 0.22)';
    ctx.lineWidth = 1 + rand() * 2;
    const x = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 4, size);
    ctx.stroke();
  }

  // Peeling/chipped aged dark spots
  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 3 + rand() * 14;
    const h = 6 + rand() * 24;
    ctx.fillStyle = `rgba(22, 12, 10, ${0.18 + rand() * 0.3})`;
    ctx.fillRect(x, y, w, h);
  }

  return finalizeTexture(canvas);
}

/**
 * Orderly, 100% seamlessly tileable Republic-era grey-blue brick wall texture (规整青砖墙).
 * Every brick straddling x=0 / x=size uses identical deterministic color & bevel so zero seams appear!
 */
export function createBrickWallTexture(seed = 303): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean recessed grey mortar joints
  ctx.fillStyle = '#24292b';
  ctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;

  // Deterministic brick hash so wrapped bricks at c = -1 and c = cols - 1 match 100% identically!
  const brickHash = (r: number, c: number) => {
    const wc = ((c % cols) + cols) % cols;
    const wr = ((r % rows) + rows) % rows;
    const h = Math.sin(wr * 127.1 + wc * 311.7 + seed * 19.3) * 43758.5453;
    return h - Math.floor(h);
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const h1 = brickHash(r, c);
      const h2 = brickHash(r + 17, c + 31);

      const baseLum = 56 + Math.floor(h1 * 18);
      const blueTint = 6 + Math.floor(h2 * 7);
      ctx.fillStyle = `rgb(${baseLum}, ${baseLum + 3}, ${baseLum + blueTint})`;
      ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

      // Subtle crisp top-edge highlight & bottom mortar shadow for clean masonry depth
      ctx.fillStyle = 'rgba(195, 208, 212, 0.09)';
      ctx.fillRect(bx + 2, by + 2, colW - 4, 3);
      ctx.fillStyle = 'rgba(10, 14, 16, 0.22)';
      ctx.fillRect(bx + 2, by + rowH - 5, colW - 4, 3);
    }
  }

  // Ultra-fine seamlessly tiled stone micro-grain (wrapped horizontally & vertically -> ZERO seams!)
  const rand = mulberry32(seed + 99);
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 26;
    const dark = rand() > 0.45;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + rad < 0 || px - rad > size || py + rad < 0 || py - rad > size) continue;
        const g = ctx.createRadialGradient(px, py, 1, px, py, rad);
        g.addColorStop(0, dark ? 'rgba(16, 22, 24, 0.14)' : 'rgba(170, 182, 186, 0.06)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
  }

  return finalizeTexture(canvas);
}

/**
 * Orderly, dignified Republic-era Chinese Mansion Interior Wall texture (规整老宅护墙裙+白灰粉墙).
 * Mapped vertically 1:1 from floor (y=0m -> canvas bottom) to ceiling (y=3.5m -> canvas top),
 * and 100% seamlessly tileable horizontally (wrapS every 2.4m):
 * - 0.00m..0.14m: Dark rosewood baseboard skirting (踢脚线)
 * - 0.14m..1.05m: Orderly framed wooden wainscoting dado + chair-rail molding (规整木护墙裙)
 * - 1.05m..3.38m: Clean, subtle weathered grey-ivory lime plaster (细腻做旧灰白墙面, zero blotches!)
 * - 3.38m..3.50m: Clean dark timber ceiling cornice strip (顶角线)
 */
export function createPlasterWallTexture(seed = 404): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  // Canvas Y coordinates corresponding to 3.5m wall height (v=1 at top y=0, v=0 at floor y=h)
  const corniceH = Math.round(h * (0.12 / 3.5)); // Top 3.4%
  const dadoTopY = Math.round(h * (1 - 1.05 / 3.5)); // y = 1.05m above floor (~70% down canvas)
  const skirtTopY = Math.round(h * (1 - 0.14 / 3.5)); // y = 0.14m above floor (~96% down canvas)

  // 1. Clean warm grey-ivory lime plaster upper wall (y: corniceH .. dadoTopY)
  const plasterGrad = ctx.createLinearGradient(0, corniceH, 0, dadoTopY);
  plasterGrad.addColorStop(0, '#5a554a'); // Subtle ceiling shadow
  plasterGrad.addColorStop(0.12, '#736d60');
  plasterGrad.addColorStop(0.65, '#6c665a');
  plasterGrad.addColorStop(0.92, '#605b50');
  plasterGrad.addColorStop(1, '#4c473e'); // Soft shadow right above dado rail
  ctx.fillStyle = plasterGrad;
  ctx.fillRect(0, 0, w, dadoTopY);

  // Subtle seamlessly-wrapped plaster trowel mottle (NO polka dots, NO abrupt vertical cutoffs!)
  for (let i = 0; i < 85; i++) {
    const x = rand() * w;
    const y = corniceH + 8 + rand() * (dadoTopY - corniceH - 16);
    const rx = 22 + rand() * 52;
    const ry = 14 + rand() * 34;
    const light = rand() > 0.5;
    for (const ox of [-w, 0, w]) {
      const px = x + ox;
      if (px + rx < 0 || px - rx > w) continue;
      ctx.save();
      ctx.translate(px, y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      g.addColorStop(0, light ? 'rgba(175, 168, 152, 0.065)' : 'rgba(28, 25, 22, 0.085)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Fine subtle horizontal plaster lime-brush grain
  for (let i = 0; i < 140; i++) {
    const y = corniceH + rand() * (dadoTopY - corniceH);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(200, 194, 178, 0.03)' : 'rgba(20, 18, 15, 0.035)';
    ctx.fillRect(0, y, w, 1 + rand() * 1.5);
  }

  // Subtle vertical architectural plaster pilasters / subtle panel lines (every 128px = 0.6m)
  ctx.strokeStyle = 'rgba(35, 31, 26, 0.14)';
  ctx.lineWidth = 2;
  for (let px = 0; px <= w; px += 256) {
    ctx.beginPath();
    ctx.moveTo(px, corniceH);
    ctx.lineTo(px, dadoTopY);
    ctx.stroke();
  }

  // 2. Orderly Carved Wooden Wainscoting Dado (护墙板墙裙, y: dadoTopY .. skirtTopY)
  const dadoGrad = ctx.createLinearGradient(0, dadoTopY, 0, skirtTopY);
  dadoGrad.addColorStop(0, '#3a2016');
  dadoGrad.addColorStop(0.5, '#301a12');
  dadoGrad.addColorStop(1, '#24130d');
  ctx.fillStyle = dadoGrad;
  ctx.fillRect(0, dadoTopY, w, skirtTopY - dadoTopY);

  // 4 evenly spaced recessed wooden wainscoting panels per 2.4m tile (100% seamlessly repeating!)
  const panelCount = 4;
  const panelStep = w / panelCount;
  const padX = 12;
  const padTop = 18;
  const padBot = 12;
  const innerH = skirtTopY - dadoTopY - padTop - padBot;

  for (let p = 0; p < panelCount; p++) {
    const px = p * panelStep + padX;
    const pw = panelStep - padX * 2;
    const py = dadoTopY + padTop;

    // Recessed inner panel tone
    ctx.fillStyle = '#27140d';
    ctx.fillRect(px, py, pw, innerH);
    // Crisp beveled molding frame
    ctx.strokeStyle = 'rgba(18, 8, 5, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px, py, pw, innerH);
    ctx.strokeStyle = 'rgba(128, 76, 48, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 3, py + 3, pw - 6, innerH - 6);
  }

  // Crisp protruding carved wood Dado Chair-Rail Molding (护墙压条) at y = 1.05m
  ctx.fillStyle = '#472619';
  ctx.fillRect(0, dadoTopY - 4, w, 12);
  ctx.fillStyle = 'rgba(165, 108, 72, 0.38)';
  ctx.fillRect(0, dadoTopY - 4, w, 2.5);
  ctx.fillStyle = 'rgba(14, 6, 4, 0.82)';
  ctx.fillRect(0, dadoTopY + 8, w, 3);

  // 3. Dark Rosewood Baseboard Skirting (踢脚线, bottom 0.14m)
  ctx.fillStyle = '#1e100a';
  ctx.fillRect(0, skirtTopY, w, h - skirtTopY);
  ctx.fillStyle = 'rgba(130, 82, 54, 0.32)';
  ctx.fillRect(0, skirtTopY, w, 2);

  // 4. Clean Dark Timber Ceiling Cornice Molding (顶角线, top 0.12m)
  ctx.fillStyle = '#23130d';
  ctx.fillRect(0, 0, w, corniceH);
  ctx.fillStyle = 'rgba(132, 82, 52, 0.28)';
  ctx.fillRect(0, corniceH - 3, w, 2);

  const tex = finalizeTexture(canvas);
  tex.wrapT = THREE.ClampToEdgeWrapping; // Prevents top/bottom bleeding at floor/ceiling edges!
  return tex;
}

/**
 * Damp bluestone courtyard slabs texture (青石板).
 */
export function createStoneFloorTexture(seed = 505): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = '#1b2022';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const x = c * step;
      const y = r * step;
      const lum = 36 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${lum}, ${lum + 5}, ${lum + 9})`;
      ctx.fillRect(x + 3, y + 3, step - 6, step - 6);

      // Speckles
      for (let k = 0; k < 40; k++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(x + 4 + rand() * (step - 8), y + 4 + rand() * (step - 8), 3, 3);
      }
    }
  }

  // Mossy cracks
  for (let i = 0; i < 16; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 32;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, 'rgba(18, 32, 24, 0.35)');
    g.addColorStop(1, 'rgba(18, 32, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  return finalizeTexture(canvas);
}

/**
 * Red Chinese paper lantern texture with vertical bamboo ribs & calligraphy.
 */
export function createLanternPaperTexture(character = '囍'): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#780b0b');
  grad.addColorStop(0.25, '#c91815');
  grad.addColorStop(0.5, '#e62418');
  grad.addColorStop(0.75, '#c21512');
  grad.addColorStop(1, '#660808');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Horizontal subtle ribs
  ctx.strokeStyle = 'rgba(60, 4, 4, 0.38)';
  ctx.lineWidth = 2;
  for (let y = 18; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Vertical bamboo ribs
  ctx.strokeStyle = 'rgba(40, 4, 4, 0.55)';
  ctx.lineWidth = 3;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Gold decorative trim bands
  ctx.fillStyle = 'rgba(196, 152, 62, 0.75)';
  ctx.fillRect(0, 8, w, 6);
  ctx.fillRect(0, h - 14, w, 6);

  // Traditional ink calligraphy printed on both sides of the lantern
  ctx.fillStyle = 'rgba(20, 4, 4, 0.88)';
  ctx.font = 'bold 112px "KaiTi", "STKaiti", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(character, w * 0.25, h * 0.52);
  ctx.fillText(character, w * 0.75, h * 0.52);

  return finalizeTexture(canvas);
}

/**
 * Carved dark-lacquer mansion gate plaque (牌匾).
 */
export function createPlaqueTexture(text = '沈  府'): THREE.CanvasTexture {
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#140c0a';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#8b6a30';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, w - 44, h - 44);

  ctx.fillStyle = '#b99346';
  ctx.font = 'bold 92px "KaiTi", "STKaiti", "FangSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 4);

  // Aged dust overlay
  ctx.fillStyle = 'rgba(12, 10, 8, 0.26)';
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Translucent yellowed window paper texture (糊窗纸).
 */
export function createWindowPaperTexture(seed = 606): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = '#8c8a7c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 35;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(62, 54, 42, 0.25)');
    g.addColorStop(1, 'rgba(62, 54, 42, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return finalizeTexture(canvas);
}

/**
 * Faded red paper-cut "囍" emblem for doors & pillars.
 */
export function createDoubleHappinessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Diamond red paper background with gold border
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#9e1316';
  ctx.fillRect(-82, -82, 164, 164);
  ctx.strokeStyle = '#c89b46';
  ctx.lineWidth = 5;
  ctx.strokeRect(-74, -74, 148, 148);
  ctx.restore();

  ctx.fillStyle = '#e5bd67';
  ctx.font = 'bold 116px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('囍', size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Vertical traditional Chinese red wedding couplet (大红婚联).
 */
export function createCoupletTexture(text: string): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#8d1114');
  grad.addColorStop(0.5, '#a8161a');
  grad.addColorStop(1, '#6d0b0e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gold ink decorative border
  ctx.strokeStyle = 'rgba(208, 166, 82, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Faint gold flecks on traditional xuan paper (洒金红纸)
  const rand = mulberry32(text.charCodeAt(0) * 97 + text.length);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = `rgba(225, 185, 92, ${0.15 + rand() * 0.28})`;
    ctx.fillRect(14 + rand() * (w - 28), 14 + rand() * (h - 28), 3 + rand() * 4, 3 + rand() * 4);
  }

  // Vertical black ink brush calligraphy
  ctx.fillStyle = '#140808';
  const chars = Array.from(text);
  const stepY = (h - 60) / Math.max(1, chars.length);
  const fontSize = Math.min(54, Math.floor(stepY * 0.82));
  ctx.font = `bold ${fontSize}px "KaiTi", "STKaiti", "Songti SC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  chars.forEach((ch, idx) => {
    ctx.fillText(ch, w / 2, 34 + stepY * (idx + 0.5));
  });

  // Aged grime vignette
  const grime = ctx.createLinearGradient(0, h * 0.75, 0, h);
  grime.addColorStop(0, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(15,8,8,0.45)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, h * 0.75, w, h * 0.25);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Horizontal red wedding banner (婚联横批).
 */
export function createHorizontalBannerTexture(text: string): THREE.CanvasTexture {
  const w = 384;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#991316';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(214, 170, 86, 0.75)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#140808';
  ctx.font = 'bold 58px "KaiTi", "STKaiti", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Embroidered crimson wedding runner carpet (大红金边喜毯) for the corridor floor.
 */
export function createWeddingCarpetTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(818);

  // Deep crimson wool base
  ctx.fillStyle = '#6c0d11';
  ctx.fillRect(0, 0, w, h);

  // Woven fabric texture
  for (let y = 0; y < h; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,140,120,0.04)';
    ctx.fillRect(0, y, w, 2);
  }

  // Double gold brocade side borders
  ctx.fillStyle = '#b48a3e';
  ctx.fillRect(10, 0, 8, h);
  ctx.fillRect(24, 0, 3, h);
  ctx.fillRect(w - 18, 0, 8, h);
  ctx.fillRect(w - 27, 0, 3, h);

  // Repeating traditional Chinese meander fret (回纹) along borders
  ctx.strokeStyle = 'rgba(218, 174, 86, 0.55)';
  ctx.lineWidth = 2;
  for (let y = 16; y < h; y += 32) {
    ctx.strokeRect(32, y, 10, 18);
    ctx.strokeRect(w - 42, y, 10, 18);
  }

  // Subtle repeating gold medallion "囍" down the center
  ctx.strokeStyle = 'rgba(206, 158, 72, 0.35)';
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(206, 158, 72, 0.28)';
  ctx.font = 'bold 58px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const cy of [128, 384]) {
    ctx.beginPath();
    ctx.arc(w / 2, cy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillText('囍', w / 2, cy + 3);
  }

  // Aged footsteps & dust smudges so it looks haunted, not brand new
  for (let i = 0; i < 32; i++) {
    const x = 30 + rand() * (w - 60);
    const y = rand() * h;
    const r = 14 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(14, 10, 10, 0.34)');
    g.addColorStop(1, 'rgba(14, 10, 10, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return finalizeTexture(canvas, 1, 7);
}

/**
 * Embroidered red silk altar cloth (大红绣金桌围) for the wedding offering table.
 */
export function createAltarClothTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#8f1014');
  grad.addColorStop(0.7, '#6f0a0e');
  grad.addColorStop(1, '#480508');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gold embroidered border & tassels bottom hem
  ctx.strokeStyle = '#d1a44c';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, w - 32, h - 42);
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, w - 52, h - 62);

  // Center golden circle & "囍"
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.45, 64, 0, Math.PI * 2);
  ctx.strokeStyle = '#dfb55c';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#e6bd64';
  ctx.font = 'bold 88px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('囍', w / 2, h * 0.46 + 4);

  // Bottom golden fringe strokes
  ctx.fillStyle = '#c89b44';
  for (let x = 14; x < w - 14; x += 10) {
    ctx.fillRect(x, h - 22, 4, 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Traditional red wedding dowry chest front texture (描金红木嫁妆箱).
 */
export function createDowryChestTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c1012';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#2a0606';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.strokeStyle = '#c29743';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Center brass lockplate
  ctx.fillStyle = '#b48a3b';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.42, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3b0909';
  ctx.font = 'bold 28px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('囍', w / 2, h * 0.42 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hidden underworld blood-character clues rendered on transparent Canvas.
 * Placed strictly on LAYER_SPIRIT (Camera Layer 1) so they only appear when
 * wearing the Red Bridal Veil!
 */
export function createBloodClueTexture(
  lines: string[],
  options: { withHandprint?: boolean; seed?: number; fontSize?: number } = {}
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(options.seed ?? 777);

  ctx.clearRect(0, 0, w, h);

  // Faint crimson smudge halo behind writing
  for (let i = 0; i < 16; i++) {
    const x = 140 + rand() * (w - 280);
    const y = 100 + rand() * (h - 200);
    const r = 45 + rand() * 110;
    const g = ctx.createRadialGradient(x, y, 5, x, y, r);
    g.addColorStop(0, 'rgba(135, 8, 12, 0.22)');
    g.addColorStop(1, 'rgba(135, 8, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const fontSize = options.fontSize ?? 102;
  ctx.font = `900 ${fontSize}px "KaiTi", "STKaiti", "Songti SC", "SimSun", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineHeight = fontSize * 1.28;
  const startY = h / 2 - ((lines.length - 1) * lineHeight) / 2;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;

    // Slight uneven jagged brush double-pass
    ctx.shadowColor = 'rgba(210, 14, 18, 0.72)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#9e060b';
    ctx.fillText(line, w / 2 + (rand() - 0.5) * 4, y + (rand() - 0.5) * 4);

    ctx.shadowBlur = 4;
    ctx.fillStyle = '#d41218';
    ctx.fillText(line, w / 2, y);

    // Blood drips falling down from characters
    ctx.shadowBlur = 0;
    const textWidth = ctx.measureText(line).width;
    const drips = Math.max(5, Math.floor(line.length * 2.2));
    for (let d = 0; d < drips; d++) {
      const dx = w / 2 - textWidth * 0.46 + rand() * textWidth * 0.92;
      const dy = y + fontSize * 0.22 + rand() * 10;
      const dripLen = 28 + rand() * 115;
      const dripW = 2.5 + rand() * 5.5;

      const dg = ctx.createLinearGradient(dx, dy, dx, dy + dripLen);
      dg.addColorStop(0, 'rgba(180, 10, 14, 0.92)');
      dg.addColorStop(0.7, 'rgba(130, 5, 8, 0.75)');
      dg.addColorStop(1, 'rgba(90, 2, 4, 0.15)');

      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.roundRect(dx - dripW / 2, dy, dripW, dripLen, dripW / 2);
      ctx.fill();

      // Blood droplet bulb at tip
      ctx.beginPath();
      ctx.arc(dx, dy + dripLen, dripW * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Blood splatters
  for (let s = 0; s < 55; s++) {
    const sx = 80 + rand() * (w - 160);
    const sy = 60 + rand() * (h - 120);
    const sr = 1.5 + rand() * 5.5;
    ctx.fillStyle = `rgba(175, 10, 14, ${0.35 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional eerie smeared bloody palm print
  if (options.withHandprint) {
    ctx.save();
    ctx.translate(w * 0.84, h * 0.56);
    ctx.rotate(-0.18);
    ctx.fillStyle = 'rgba(155, 8, 12, 0.72)';
    // Palm
    ctx.beginPath();
    ctx.ellipse(0, 18, 34, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    // 5 fingers
    const fingers = [
      { x: -34, y: -12, rx: 8, ry: 24, rot: -0.45 },
      { x: -18, y: -42, rx: 8, ry: 32, rot: -0.14 },
      { x: 0, y: -48, rx: 8, ry: 36, rot: 0 },
      { x: 18, y: -42, rx: 8, ry: 32, rot: 0.14 },
      { x: 34, y: -26, rx: 7, ry: 25, rot: 0.28 },
    ];
    for (const f of fingers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, f.rx, f.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/**
 * Eerie Chinese paper effigy face texture (纸人惨白面容 + 腮红圆点 + 细描眉眼).
 */
export function createPaperEffigyFaceTexture(seed = 909): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = '#ddd8cc';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(90,82,70,0.08)' : 'rgba(255,255,255,0.12)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  ctx.fillStyle = '#141316';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, 0);
  ctx.lineTo(size, size * 0.34);
  ctx.quadraticCurveTo(size * 0.5, size * 0.14, 0, size * 0.34);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#18161a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size * 0.25, size * 0.38);
  ctx.quadraticCurveTo(size * 0.36, size * 0.32, size * 0.45, size * 0.39);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.75, size * 0.38);
  ctx.quadraticCurveTo(size * 0.64, size * 0.32, size * 0.55, size * 0.39);
  ctx.stroke();

  for (const cx of [size * 0.36, size * 0.64]) {
    ctx.fillStyle = '#121014';
    ctx.beginPath();
    ctx.ellipse(cx, size * 0.46, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4d0c5';
    ctx.beginPath();
    ctx.arc(cx + 3, size * 0.45, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const cx of [size * 0.27, size * 0.73]) {
    const g = ctx.createRadialGradient(cx, size * 0.59, 4, cx, size * 0.59, 26);
    g.addColorStop(0, 'rgba(205, 32, 38, 0.85)');
    g.addColorStop(0.65, 'rgba(195, 26, 32, 0.48)');
    g.addColorStop(1, 'rgba(195, 26, 32, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, size * 0.59, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#a8141a';
  ctx.beginPath();
  ctx.moveTo(size * 0.42, size * 0.72);
  ctx.quadraticCurveTo(size * 0.5, size * 0.68, size * 0.58, size * 0.72);
  ctx.quadraticCurveTo(size * 0.5, size * 0.78, size * 0.42, size * 0.72);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Translucent dark-crimson seal barrier texture for the Red Threshold (阴风锁门结界).
 */
export function createBarrierSealTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(110, 8, 14, 0.16)');
  g.addColorStop(0.45, 'rgba(165, 12, 20, 0.34)');
  g.addColorStop(1, 'rgba(95, 4, 10, 0.58)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(235, 48, 56, 0.62)';
  ctx.lineWidth = 3;
  for (let x = 64; x < w; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(w / 2, h * 0.48, 96, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 58, 66, 0.75)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 62, 70, 0.72)';
  ctx.font = 'bold 104px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('封', w / 2, h * 0.48 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Warm yellow Taoist protective talisman paper ("敕令 · 避煞") pasted on hideable wooden wardrobes
 * so players immediately recognize safe hiding cabinets in the dark fog!
 */
export function createWardrobeTalismanTexture(): THREE.CanvasTexture {
  const w = 192;
  const h = 448;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Aged glowing yellow talisman paper
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#efd078');
  g.addColorStop(0.5, '#e2b956');
  g.addColorStop(1, '#c7973c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper border
  ctx.strokeStyle = '#9e1c14';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Top "敕令" header
  ctx.fillStyle = '#b41212';
  ctx.font = 'bold 42px "KaiTi", "STKaiti", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('敕令', w / 2, 58);

  // Traditional swirling Taoist brush strokes
  ctx.strokeStyle = '#a81010';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 92);
  ctx.bezierCurveTo(w * 0.82, 118, w * 0.18, 152, w * 0.52, 178);
  ctx.bezierCurveTo(w * 0.82, 204, w * 0.2, 234, w * 0.5, 258);
  ctx.stroke();

  // Bold "避煞" characters
  ctx.font = 'bold 58px "KaiTi", "STKaiti", "Songti SC", serif';
  ctx.fillText('避', w / 2, 315);
  ctx.fillText('煞', w / 2, 386);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Granular raw white rice grains texture for the kitchen ceramic rice vat (大米缸).
 */
export function createRiceTexture(seed = 612): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  // Warm raw rice bed base
  ctx.fillStyle = '#ddd5c2';
  ctx.fillRect(0, 0, size, size);

  const tones = ['#f7f3e8', '#fffdf6', '#ece5d3', '#e2dac6', '#f2ecdc'];
  // Dense layered oval rice grains with micro drop shadows
  for (let i = 0; i < 2400; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const rx = 3.2 + rand() * 2.2;
    const ry = 7.5 + rand() * 3.8;
    const rot = rand() * Math.PI;

    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rot);

    ctx.fillStyle = 'rgba(115, 102, 82, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1.0, 1.3, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.22, -ry * 0.22, rx * 0.32, ry * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const rimShade = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.22,
    size * 0.5,
    size * 0.5,
    size * 0.52
  );
  rimShade.addColorStop(0, 'rgba(255, 252, 240, 0.06)');
  rimShade.addColorStop(0.75, 'rgba(65, 50, 34, 0.08)');
  rimShade.addColorStop(1, 'rgba(34, 22, 14, 0.55)');
  ctx.fillStyle = rimShade;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Clean soot-dusted lime & stone hearth cooktop slab texture for the kitchen stove (灶台台面).
 */
export function createHearthSlabTexture(seed = 625): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = '#8b8376';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(42, 36, 32, 0.14)' : 'rgba(220, 212, 198, 0.12)';
    ctx.fillRect(x, y, r, r);
  }

  for (let i = 0; i < 8; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 32;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(38, 32, 28, 0.16)');
    g.addColorStop(1, 'rgba(38, 32, 28, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return finalizeTexture(canvas, 2, 1, true);
}
