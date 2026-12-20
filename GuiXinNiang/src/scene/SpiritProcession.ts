import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createEffigyHeadGeometry, createPaintedPaperDollFaceTexture } from './PaperEffigyModel';
import { LAYER_SPIRIT, LAYER_WORLD } from '../types';

const { PI, sin, cos } = Math;

type GuestArchetype = 'woman_jade' | 'woman_pale' | 'man' | 'elder_man' | 'elder_woman' | 'child';

/**
 * Hand-painted Republic-era / Late-Qing Chinese Wedding Guest silk attire textures,
 * each fading seamlessly into translucent ghostly mist at the floating bottom hem!
 * (Strictly NO bridal red / red veil on guests so only Shen Hongling wears bridal crimson!)
 */
function createGuestRobeTexture(kind: GuestArchetype): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (kind === 'woman_jade') {
    // Antique Republic-era muted jade-teal silk banquet gown (民国湖绿青碧绣花锦袍)
    grad.addColorStop(0.0, 'rgba(32, 74, 72, 0.98)');
    grad.addColorStop(0.36, 'rgba(42, 92, 88, 0.96)');
    grad.addColorStop(0.65, 'rgba(26, 56, 56, 0.88)');
    grad.addColorStop(0.84, 'rgba(14, 30, 32, 0.50)');
    grad.addColorStop(1.0, 'rgba(6, 14, 16, 0.0)');
  } else if (kind === 'woman_pale') {
    grad.addColorStop(0.0, 'rgba(196, 202, 204, 0.95)');
    grad.addColorStop(0.38, 'rgba(162, 170, 174, 0.92)');
    grad.addColorStop(0.66, 'rgba(112, 118, 124, 0.82)');
    grad.addColorStop(0.82, 'rgba(94, 20, 26, 0.48)');
    grad.addColorStop(1.0, 'rgba(18, 6, 8, 0.0)');
  } else if (kind === 'man') {
    // Republic-era deep indigo-charcoal silk Changshan long gown (民国青蓝丝绸长衫)
    grad.addColorStop(0.0, 'rgba(26, 36, 52, 0.98)');
    grad.addColorStop(0.35, 'rgba(34, 46, 66, 0.96)');
    grad.addColorStop(0.66, 'rgba(22, 30, 44, 0.88)');
    grad.addColorStop(0.84, 'rgba(14, 18, 28, 0.48)');
    grad.addColorStop(1.0, 'rgba(6, 8, 12, 0.0)');
  } else if (kind === 'elder_man') {
    // Rich dark burgundy-bronze festive scholar/elder brocade gown (暗绛红团花寿字袍)
    grad.addColorStop(0.0, 'rgba(68, 24, 22, 0.98)');
    grad.addColorStop(0.36, 'rgba(84, 32, 26, 0.96)');
    grad.addColorStop(0.66, 'rgba(52, 18, 16, 0.88)');
    grad.addColorStop(0.84, 'rgba(28, 8, 10, 0.48)');
    grad.addColorStop(1.0, 'rgba(10, 2, 4, 0.0)');
  } else if (kind === 'elder_woman') {
    // Antique plum-aubergine embroidered festive matriarch tunic (酱紫绣花老式喜袄)
    grad.addColorStop(0.0, 'rgba(66, 28, 52, 0.98)');
    grad.addColorStop(0.38, 'rgba(78, 34, 60, 0.95)');
    grad.addColorStop(0.66, 'rgba(46, 20, 38, 0.86)');
    grad.addColorStop(0.84, 'rgba(24, 10, 20, 0.46)');
    grad.addColorStop(1.0, 'rgba(8, 2, 6, 0.0)');
  } else {
    // Child: bright antique festive crimson-vermilion child tunic (孩童大红织锦喜褂)
    grad.addColorStop(0.0, 'rgba(146, 22, 26, 0.98)');
    grad.addColorStop(0.4, 'rgba(164, 28, 30, 0.95)');
    grad.addColorStop(0.68, 'rgba(92, 14, 18, 0.86)');
    grad.addColorStop(0.85, 'rgba(44, 6, 10, 0.45)');
    grad.addColorStop(1.0, 'rgba(12, 0, 2, 0.0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical draped silk fold shading
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    const fg = ctx.createLinearGradient(x, 0, x + 16, 0);
    fg.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
    fg.addColorStop(0.45, 'rgba(255, 244, 232, 0.06)');
    fg.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = fg;
    ctx.fillRect(x, 0, 16, 460);
  }

  // Archetype-specific period tailoring details!
  if (kind === 'man' || kind === 'elder_man') {
    // High Mandarin stand collar + horizontal Chinese frog-buttons (盘扣) down the front center!
    ctx.strokeStyle = kind === 'elder_man' ? 'rgba(210, 168, 86, 0.78)' : 'rgba(168, 178, 192, 0.62)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(128, 210);
    ctx.stroke();
    for (let b = 0; b < 5; b++) {
      const by = 28 + b * 36;
      ctx.beginPath();
      ctx.moveTo(112, by);
      ctx.lineTo(144, by);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(128, by, 3.5, 0, PI * 2);
      ctx.fill();
    }
    // Red silk wedding guest boutonniere flower pinned on left chest (宾客喜花!)
    ctx.fillStyle = 'rgba(182, 16, 24, 0.9)';
    ctx.beginPath();
    ctx.arc(154, 62, 11, 0, PI * 2);
    ctx.fill();
    ctx.fillRect(150, 70, 4, 26);
    ctx.fillRect(156, 70, 4, 22);

    // Elder man: golden circular longevity medallions (团寿纹) woven across robe
    if (kind === 'elder_man') {
      ctx.strokeStyle = 'rgba(208, 164, 78, 0.34)';
      ctx.lineWidth = 2.5;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const cx = 32 + c * 64 + (r % 2) * 28;
          const cy = 190 + r * 74;
          ctx.beginPath();
          ctx.arc(cx, cy, 16, 0, PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, 9, 0, PI * 2);
          ctx.stroke();
        }
      }
    }
  } else if (kind === 'elder_woman') {
    // Traditional diagonal side-fastened auntie/granny jacket trim + delicate plum blossoms
    ctx.strokeStyle = 'rgba(198, 156, 84, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(108, 6);
    ctx.lineTo(164, 54);
    ctx.lineTo(164, 210);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(206, 164, 96, 0.32)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = 36 + c * 62;
        const cy = 175 + r * 68;
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, PI * 2);
        ctx.stroke();
      }
    }
  } else if (kind === 'child') {
    // Festive golden collar trim + traditional Chinese Gold Longevity Lock (长命锁) hanging on chest!
    ctx.strokeStyle = 'rgba(232, 188, 92, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 10, 42, 0.15 * PI, 0.85 * PI);
    ctx.stroke();
    // Longevity lock pendant
    ctx.fillStyle = 'rgba(222, 176, 74, 0.92)';
    ctx.beginPath();
    ctx.roundRect(110, 56, 36, 26, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 18, 22, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(116, 62, 24, 14);
    // Waist sash
    ctx.fillStyle = 'rgba(210, 164, 72, 0.72)';
    ctx.fillRect(0, 152, 256, 18);
  } else {
    // Women: crossed Hanfu lapel + embroidered sash + auspicious cloud motifs (jade-teal or moon-pale)
    ctx.strokeStyle = kind === 'woman_jade' ? 'rgba(204, 184, 124, 0.72)' : 'rgba(62, 68, 76, 0.65)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(92, 0);
    ctx.lineTo(142, 118);
    ctx.moveTo(164, 0);
    ctx.lineTo(126, 86);
    ctx.stroke();
    ctx.fillStyle = kind === 'woman_jade' ? 'rgba(16, 36, 38, 0.84)' : 'rgba(42, 46, 54, 0.72)';
    ctx.fillRect(0, 148, 256, 26);
    ctx.strokeStyle = kind === 'woman_jade' ? 'rgba(196, 178, 118, 0.28)' : 'rgba(72, 18, 22, 0.22)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = 32 + c * 64 + (r % 2) * 28;
        const cy = 215 + r * 58;
        ctx.beginPath();
        ctx.arc(cx, cy, 13, PI * 0.1, PI * 0.9);
        ctx.stroke();
      }
    }
  }

  // Dark dried blood splatter near lower hem on all deceased wedding guests
  ctx.fillStyle = 'rgba(92, 6, 12, 0.34)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(20 + ((i * 53) % 216), 240 + ((i * 67) % 180), 6 + (i % 9), 0, PI * 2);
    ctx.fill();
  }

  // Wispy ragged mist cutouts along the very bottom hem so it dissolves smoothly like smoke!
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
 * Hand-painted eerie corpse-pale faces tailored to EACH guest archetype:
 * - woman: willow brows, smoky phoenix eyes, thin blood tear, crimson cherry lips
 * - man: thick sharp masculine brows, sunken gaunt cheeks, hollow staring eyes, bluish-grey lips
 * - elder_man / elder_woman: pale parchment skin, forehead & laugh-line wrinkles, sunken eyes, thin silver/white brows
 * - child: smooth porcelain child face, unnaturally large pitch-black hollow eyes, eerie faint festive rouge cheeks!
 */
function createGuestFaceTexture(kind: 'woman' | 'man' | 'elder_man' | 'elder_woman' | 'child'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const skin = ctx.createRadialGradient(128, 122, 16, 128, 128, 122);
  if (kind === 'elder_man' || kind === 'elder_woman') {
    skin.addColorStop(0, '#d9d3c5');
    skin.addColorStop(0.55, '#b6b0a2');
    skin.addColorStop(0.86, '#756f68');
    skin.addColorStop(1, '#312c2b');
  } else if (kind === 'man') {
    skin.addColorStop(0, '#d2d4d2');
    skin.addColorStop(0.55, '#aeb3b3');
    skin.addColorStop(0.86, '#6e7377');
    skin.addColorStop(1, '#2b2d33');
  } else if (kind === 'child') {
    skin.addColorStop(0, '#eceae4');
    skin.addColorStop(0.58, '#d0cec9');
    skin.addColorStop(0.88, '#8a8889');
    skin.addColorStop(1, '#383438');
  } else {
    skin.addColorStop(0, '#e6e4de');
    skin.addColorStop(0.55, '#c7c5bf');
    skin.addColorStop(0.86, '#7f7d7d');
    skin.addColorStop(1, '#322f33');
  }
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 256, 256);

  // Wrinkles & gaunt shadows for elders & men
  if (kind === 'elder_man' || kind === 'elder_woman') {
    ctx.strokeStyle = 'rgba(62, 52, 46, 0.45)';
    ctx.lineWidth = 2;
    // Forehead creases
    for (const fy of [74, 83]) {
      ctx.beginPath();
      ctx.moveTo(86, fy);
      ctx.quadraticCurveTo(128, fy - 4, 170, fy);
      ctx.stroke();
    }
    // Deep nasolabial folds
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128 + side * 16, 142);
      ctx.quadraticCurveTo(128 + side * 32, 166, 128 + side * 24, 192);
      ctx.stroke();
    }
  } else if (kind === 'man') {
    // Gaunt sunken cheekbone hollow shading
    for (const side of [-1, 1]) {
      const ch = ctx.createRadialGradient(128 + side * 42, 154, 4, 128 + side * 42, 154, 24);
      ch.addColorStop(0, 'rgba(42, 46, 54, 0.45)');
      ch.addColorStop(1, 'rgba(42, 46, 54, 0)');
      ctx.fillStyle = ch;
      ctx.beginPath();
      ctx.ellipse(128 + side * 42, 154, 18, 22, 0, 0, PI * 2);
      ctx.fill();
    }
  } else if (kind === 'child') {
    // Eerie Chinese paper-doll / festive red rouge blush circles on corpse-pale cheeks!
    for (const side of [-1, 1]) {
      const blush = ctx.createRadialGradient(128 + side * 44, 148, 2, 128 + side * 44, 148, 22);
      blush.addColorStop(0, 'rgba(176, 22, 32, 0.56)');
      blush.addColorStop(1, 'rgba(176, 22, 32, 0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(128 + side * 44, 148, 22, 0, PI * 2);
      ctx.fill();
    }
  }

  // Eyebrows tailored to age & gender
  ctx.lineCap = 'round';
  if (kind === 'man') {
    ctx.strokeStyle = 'rgba(16, 14, 18, 0.92)';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(72, 102);
    ctx.lineTo(116, 106);
    ctx.moveTo(184, 102);
    ctx.lineTo(140, 106);
    ctx.stroke();
  } else if (kind === 'elder_man') {
    // Bushy pale silver-white elder eyebrows
    ctx.strokeStyle = 'rgba(218, 218, 214, 0.88)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(70, 104);
    ctx.quadraticCurveTo(94, 96, 116, 105);
    ctx.moveTo(186, 104);
    ctx.quadraticCurveTo(162, 96, 140, 105);
    ctx.stroke();
  } else if (kind === 'elder_woman') {
    ctx.strokeStyle = 'rgba(165, 162, 160, 0.78)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(76, 102);
    ctx.quadraticCurveTo(96, 94, 114, 102);
    ctx.moveTo(180, 102);
    ctx.quadraticCurveTo(160, 94, 142, 102);
    ctx.stroke();
  } else if (kind === 'child') {
    ctx.strokeStyle = 'rgba(28, 22, 26, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(82, 98);
    ctx.quadraticCurveTo(98, 92, 112, 98);
    ctx.moveTo(174, 98);
    ctx.quadraticCurveTo(158, 92, 144, 98);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(20, 14, 18, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(74, 102);
    ctx.quadraticCurveTo(95, 91, 114, 100);
    ctx.moveTo(182, 102);
    ctx.quadraticCurveTo(161, 91, 142, 100);
    ctx.stroke();
  }

  // Hollow haunted eyes
  for (const side of [-1, 1]) {
    const ex = 128 + side * 32;
    const ey = kind === 'child' ? 124 : 122;

    const under = ctx.createRadialGradient(ex, ey + 4, 4, ex, ey + 4, 24);
    under.addColorStop(0, 'rgba(22, 6, 12, 0.74)');
    under.addColorStop(1, 'rgba(22, 6, 12, 0)');
    ctx.fillStyle = under;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 5, 22, 15, 0, 0, PI * 2);
    ctx.fill();

    ctx.fillStyle = '#070306';
    if (kind === 'child') {
      // Unnaturally wide pitch-black child ghost eyes!
      ctx.beginPath();
      ctx.ellipse(ex, ey, 16, 14, 0, 0, PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(ex - side * 16, ey + 2);
      ctx.quadraticCurveTo(ex, ey - 10, ex + side * 18, ey - 2);
      ctx.quadraticCurveTo(ex, ey + 9, ex - side * 16, ey + 2);
      ctx.fill();
    }

    // Eerie crimson-white staring pinprick pupil
    ctx.fillStyle = '#d9212a';
    ctx.beginPath();
    ctx.arc(ex, ey, kind === 'child' ? 3.5 : 2.8, 0, PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0f0';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.3, 0, PI * 2);
    ctx.fill();

    // Subtle dark tear / blood stain below eyes
    const tear = ctx.createLinearGradient(ex, ey + 8, ex, ey + 44);
    tear.addColorStop(0, 'rgba(105, 8, 16, 0.72)');
    tear.addColorStop(1, 'rgba(80, 4, 10, 0)');
    ctx.fillStyle = tear;
    ctx.fillRect(ex - 1.2, ey + 8, 2.4, 36);
  }

  // Nose shadow
  ctx.fillStyle = 'rgba(54, 48, 52, 0.36)';
  ctx.beginPath();
  ctx.ellipse(128, 151, 5.5, 2.4, 0, 0, PI * 2);
  ctx.fill();

  // Mouth tailored to archetype
  if (kind === 'man' || kind === 'elder_man') {
    // Pale corpse-grey grim straight/slight eerie smirk
    ctx.strokeStyle = '#3a2c32';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(104, 180);
    ctx.quadraticCurveTo(128, 188, 152, 180);
    ctx.stroke();
  } else if (kind === 'child') {
    // Small eerie upturned doll smile
    ctx.strokeStyle = '#6c0a14';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(110, 176);
    ctx.quadraticCurveTo(128, 192, 146, 176);
    ctx.stroke();
  } else if (kind === 'elder_woman') {
    // Gaunt dark withered lips in frozen eerie grin
    ctx.strokeStyle = '#4e141c';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(104, 178);
    ctx.quadraticCurveTo(128, 194, 152, 178);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#7e0a14';
    ctx.beginPath();
    ctx.moveTo(111, 178);
    ctx.quadraticCurveTo(128, 171, 145, 178);
    ctx.quadraticCurveTo(128, 190, 111, 178);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface FloatingGuestAssets {
  slenderBodyGeo: THREE.BufferGeometry;
  broadBodyGeo: THREE.BufferGeometry;
  sleeveLGeo: THREE.BufferGeometry;
  sleeveRGeo: THREE.BufferGeometry;
  ribbonGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  womanHairGeo: THREE.BufferGeometry;
  elderWomanHairGeo: THREE.BufferGeometry;
  childHairGeo: THREE.BufferGeometry;
  manHairCapGeo: THREE.BufferGeometry;
  skullcapGeo: THREE.BufferGeometry;
  beardGeo: THREE.BufferGeometry;
  robeMats: Record<GuestArchetype, THREE.MeshStandardMaterial>;
  faceMats: Record<'woman' | 'man' | 'elder_man' | 'elder_woman' | 'child', THREE.MeshStandardMaterial>;
  blackHairMat: THREE.MeshStandardMaterial;
  silverHairMat: THREE.MeshStandardMaterial;
  capSilkMat: THREE.MeshStandardMaterial;
  redSilkMat: THREE.MeshStandardMaterial;
  crimsonVeilMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  jadeMat: THREE.MeshStandardMaterial;
}

function createFloatingGuestAssets(): FloatingGuestAssets {
  const toFlat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

  const buildGown = (waistR: number, shoulderR: number, hemR: number): THREE.BufferGeometry => {
    const profile = [
      new THREE.Vector2(hemR, 0.0),
      new THREE.Vector2(hemR * 0.82, 0.24),
      new THREE.Vector2(hemR * 0.6, 0.56),
      new THREE.Vector2(waistR, 0.88),
      new THREE.Vector2(shoulderR, 1.18),
      new THREE.Vector2(shoulderR * 0.94, 1.32),
      new THREE.Vector2(0.056, 1.38),
    ];
    const geo = new THREE.LatheGeometry(profile, 24);
    const bp = geo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const y = bp.getY(i);
      const z = bp.getZ(i);
      const ang = Math.atan2(x, z);
      const hemT = Math.max(0, 1 - y / 0.92);
      const fold = 1 + 0.075 * cos(ang * 10) * hemT;
      const sweepBack = -hemT * hemT * 0.14;
      bp.setXYZ(i, x * fold, y, z * fold * 0.78 + sweepBack);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const slenderBodyGeo = buildGown(0.115, 0.145, 0.31);
  const broadBodyGeo = buildGown(0.148, 0.186, 0.29);

  const makeSleeve = (side: -1 | 1): THREE.BufferGeometry => {
    const geo = new THREE.CylinderGeometry(0.044, 0.108, 0.72, 12, 5, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const t = (0.36 - y) / 0.72;
      const flare = 1 + t * 0.2 * sin(t * PI);
      p.setXYZ(i, p.getX(i) * flare + side * t * 0.035, y, p.getZ(i) * flare - t * t * 0.14);
    }
    geo.translate(0, -0.34, 0);
    geo.computeVertexNormals();
    return geo;
  };
  const sleeveLGeo = makeSleeve(-1);
  const sleeveRGeo = makeSleeve(1);

  const ribbonGeo = new THREE.PlaneGeometry(0.064, 0.88, 1, 8);
  const rp = ribbonGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const t = (0.44 - rp.getY(i)) / 0.88;
    rp.setZ(i, -t * 0.14 + sin(t * PI * 2) * 0.032);
  }
  ribbonGeo.translate(0, -0.44, 0);
  ribbonGeo.computeVertexNormals();

  // Head oriented cleanly so face center (u=0.5) faces +Z!
  const headGeo = new THREE.SphereGeometry(0.106, 20, 16);
  headGeo.rotateY(-PI / 2);
  headGeo.scale(0.84, 1.08, 0.92);

  // 1) Woman parted long flowing hair + high bun
  const womanParts: THREE.BufferGeometry[] = [];
  const wCrown = new THREE.SphereGeometry(0.114, 14, 10, PI * 0.22, PI * 1.56, 0, PI * 0.68);
  wCrown.rotateY(-PI / 2);
  wCrown.scale(0.92, 1.1, 1.0);
  wCrown.translate(0, 0.018, -0.024);
  womanParts.push(toFlat(wCrown));
  const wBun = new THREE.SphereGeometry(0.056, 10, 8);
  wBun.scale(1.05, 0.85, 0.95);
  wBun.translate(0, 0.135, -0.032);
  womanParts.push(toFlat(wBun));
  const wBack = new THREE.CylinderGeometry(0.095, 0.142, 0.7, 12, 4, true, PI * 0.52, PI * 0.96);
  wBack.translate(0, -0.34, -0.048);
  womanParts.push(toFlat(wBack));
  for (const s of [-1, 1]) {
    const lock = new THREE.CylinderGeometry(0.017, 0.008, 0.46, 7);
    lock.rotateZ(s * 0.09);
    lock.translate(s * 0.088, -0.2, 0.022);
    womanParts.push(toFlat(lock));
  }
  const womanHairGeo = mergeGeometries(womanParts);

  // 2) Elder Woman silver combed-back hair + low traditional granny bun (发髻)
  const ewParts: THREE.BufferGeometry[] = [];
  const ewCrown = new THREE.SphereGeometry(0.112, 14, 10, PI * 0.2, PI * 1.6, 0, PI * 0.72);
  ewCrown.rotateY(-PI / 2);
  ewCrown.scale(0.9, 1.08, 0.98);
  ewCrown.translate(0, 0.015, -0.02);
  ewParts.push(toFlat(ewCrown));
  const ewBun = new THREE.SphereGeometry(0.062, 10, 8);
  ewBun.scale(1.15, 0.9, 0.85);
  ewBun.translate(0, 0.01, -0.118); // Classic low bun at nape!
  ewParts.push(toFlat(ewBun));
  const elderWomanHairGeo = mergeGeometries(ewParts);

  // 3) Child traditional double side-buns (双丫髻) + cropped bangs clear of eyes
  const chParts: THREE.BufferGeometry[] = [];
  const chCrown = new THREE.SphereGeometry(0.114, 14, 10, PI * 0.22, PI * 1.56, 0, PI * 0.66);
  chCrown.rotateY(-PI / 2);
  chCrown.scale(0.9, 1.06, 0.98);
  chCrown.translate(0, 0.02, -0.02);
  chParts.push(toFlat(chCrown));
  for (const s of [-1, 1]) {
    const sideBun = new THREE.SphereGeometry(0.052, 10, 8);
    sideBun.translate(s * 0.112, 0.095, -0.01);
    chParts.push(toFlat(sideBun));
  }
  const childHairGeo = mergeGeometries(chParts);

  // 4) Man / Elder Man short cropped back hair + traditional Chinese Silk Skullcap (瓜皮帽)
  const manHairCapGeo = new THREE.SphereGeometry(0.11, 14, 10, PI * 0.28, PI * 1.44, PI * 0.24, PI * 0.56);
  manHairCapGeo.rotateY(-PI / 2);
  manHairCapGeo.scale(0.89, 1.06, 0.96);
  manHairCapGeo.translate(0, 0.008, -0.018);

  const capParts: THREE.BufferGeometry[] = [];
  const capDome = new THREE.SphereGeometry(0.116, 16, 10, 0, PI * 2, 0, PI * 0.44);
  capDome.scale(0.92, 0.96, 0.98);
  capDome.translate(0, 0.044, -0.004);
  capParts.push(toFlat(capDome));
  const capRim = new THREE.CylinderGeometry(0.106, 0.109, 0.032, 16);
  capRim.scale(0.92, 1, 0.98);
  capRim.translate(0, 0.058, -0.004);
  capParts.push(toFlat(capRim));
  const skullcapGeo = mergeGeometries(capParts);

  // 5) Long flowing white-silver elder goatee & mustache (长白胡须)
  const beardParts: THREE.BufferGeometry[] = [];
  const goatee = new THREE.ConeGeometry(0.042, 0.28, 9);
  goatee.rotateX(PI);
  goatee.scale(1.15, 1, 0.45);
  goatee.translate(0, -0.2, 0.088);
  beardParts.push(toFlat(goatee));
  for (const s of [-1, 1]) {
    const stache = new THREE.ConeGeometry(0.015, 0.085, 6);
    stache.rotateZ(s * 1.15);
    stache.translate(s * 0.036, -0.056, 0.095);
    beardParts.push(toFlat(stache));
  }
  const beardGeo = mergeGeometries(beardParts);

  const makeRobeMat = (kind: GuestArchetype, emissiveHex = 0x000000, emissiveInt = 0) =>
    new THREE.MeshStandardMaterial({
      map: createGuestRobeTexture(kind),
      emissive: emissiveHex,
      emissiveIntensity: emissiveInt,
      transparent: true,
      opacity: kind === 'woman_pale' ? 0.9 : 0.95,
      roughness: 0.74,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

  const makeFaceMat = (kind: 'woman' | 'man' | 'elder_man' | 'elder_woman' | 'child') => {
    const tex = createGuestFaceTexture(kind);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0x9aa4a8,
      emissiveIntensity: 0.36,
      roughness: 0.68,
    });
  };

  return {
    slenderBodyGeo,
    broadBodyGeo,
    sleeveLGeo,
    sleeveRGeo,
    ribbonGeo,
    headGeo,
    womanHairGeo,
    elderWomanHairGeo,
    childHairGeo,
    manHairCapGeo,
    skullcapGeo,
    beardGeo,
    robeMats: {
      woman_jade: makeRobeMat('woman_jade', 0x0e2424, 0.28),
      woman_pale: makeRobeMat('woman_pale', 0x262e36, 0.36),
      man: makeRobeMat('man', 0x101824, 0.25),
      elder_man: makeRobeMat('elder_man', 0x200a0a, 0.22),
      elder_woman: makeRobeMat('elder_woman', 0x1c0c18, 0.24),
      child: makeRobeMat('child', 0x2a080a, 0.28),
    },
    faceMats: {
      woman: makeFaceMat('woman'),
      man: makeFaceMat('man'),
      elder_man: makeFaceMat('elder_man'),
      elder_woman: makeFaceMat('elder_woman'),
      child: makeFaceMat('child'),
    },
    blackHairMat: new THREE.MeshStandardMaterial({ color: 0x0a0709, roughness: 0.92, side: THREE.DoubleSide }),
    silverHairMat: new THREE.MeshStandardMaterial({ color: 0xbebcb8, roughness: 0.88, side: THREE.DoubleSide }),
    capSilkMat: new THREE.MeshStandardMaterial({ color: 0x16141a, roughness: 0.62 }),
    redSilkMat: new THREE.MeshStandardMaterial({ color: 0xa8121a, roughness: 0.65 }),
    crimsonVeilMat: new THREE.MeshStandardMaterial({
      color: 0x8f0c14,
      emissive: 0x2b0306,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.66,
      roughness: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    goldMat: new THREE.MeshStandardMaterial({
      color: 0xd4a952,
      emissive: 0x3b2608,
      emissiveIntensity: 0.42,
      roughness: 0.35,
      metalness: 0.8,
    }),
    jadeMat: new THREE.MeshStandardMaterial({ color: 0x4b876a, roughness: 0.32, metalness: 0.15 }),
  };
}

interface FloatingGhostRig {
  root: THREE.Group;
  headPivot: THREE.Group;
  sleeveL: THREE.Mesh;
  sleeveR: THREE.Mesh;
  ribbonL?: THREE.Mesh;
  ribbonR?: THREE.Mesh;
  baseY: number;
  baseRotY: number;
  phase: number;
  bobAmp: number;
  bobSpeed: number;
  hunchX: number;
  seated?: boolean;
}

function buildFloatingWeddingGuestRig(
  assets: FloatingGuestAssets,
  archetype: GuestArchetype,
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

  const isMale = archetype === 'man' || archetype === 'elder_man';
  const isElder = archetype === 'elder_man' || archetype === 'elder_woman';
  const isChild = archetype === 'child';

  const silkMat = assets.robeMats[archetype];
  const faceKey =
    archetype === 'woman_jade' || archetype === 'woman_pale' ? 'woman' : archetype;
  const faceMat = assets.faceMats[faceKey];

  const gown = new THREE.Mesh(isMale ? assets.broadBodyGeo : assets.slenderBodyGeo, silkMat);
  root.add(gown);

  // Connected pale neck column
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.14, 10), faceMat);
  neck.position.set(0, 1.42, 0.005);
  root.add(neck);

  // Flowing period sleeves pivoted at shoulders
  const shoulderX = isMale ? 0.185 : 0.148;
  const sleeveL = new THREE.Mesh(assets.sleeveLGeo, silkMat);
  sleeveL.position.set(-shoulderX, 1.3, 0.01);
  sleeveL.rotation.z = -0.14;
  const sleeveR = new THREE.Mesh(assets.sleeveRGeo, silkMat);
  sleeveR.position.set(shoulderX, 1.3, 0.01);
  sleeveR.rotation.z = 0.14;
  root.add(sleeveL, sleeveR);

  // Flowing waist ribbons for women & children
  let ribbonL: THREE.Mesh | undefined;
  let ribbonR: THREE.Mesh | undefined;
  if (!isMale) {
    ribbonL = new THREE.Mesh(assets.ribbonGeo, silkMat);
    ribbonL.position.set(-0.13, 0.92, 0.06);
    ribbonL.rotation.y = 0.25;
    ribbonR = new THREE.Mesh(assets.ribbonGeo, silkMat);
    ribbonR.position.set(0.13, 0.92, 0.06);
    ribbonR.rotation.y = -0.25;
    root.add(ribbonL, ribbonR);
  }

  // Head pivot with archetype-accurate hair, hat, beard, ornaments!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.54, isElder ? 0.032 : 0.01);
  const head = new THREE.Mesh(assets.headGeo, faceMat);
  if (isChild) {
    head.scale.set(1.12, 1.06, 1.12); // Slightly rounder child proportion!
  }
  headPivot.add(head);

  if (archetype === 'man' || archetype === 'elder_man') {
    const hair = new THREE.Mesh(
      assets.manHairCapGeo,
      archetype === 'elder_man' ? assets.silverHairMat : assets.blackHairMat
    );
    const cap = new THREE.Mesh(assets.skullcapGeo, assets.capSilkMat);
    const capKnot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), assets.redSilkMat);
    capKnot.position.set(0, 0.146, -0.004);
    headPivot.add(hair, cap, capKnot);

    if (archetype === 'elder_man') {
      const beard = new THREE.Mesh(assets.beardGeo, assets.silverHairMat);
      headPivot.add(beard);
    }
  } else if (archetype === 'elder_woman') {
    const hair = new THREE.Mesh(assets.elderWomanHairGeo, assets.silverHairMat);
    // Traditional dark silk forehead headband (抹额) + jade ornament on brow
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.097, 0.099, 0.026, 16, 1, true),
      assets.capSilkMat
    );
    band.scale.set(0.9, 1, 0.96);
    band.position.set(0, 0.068, 0.002);
    const jadePin = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), assets.jadeMat);
    jadePin.position.set(0, 0.068, 0.095);
    headPivot.add(hair, band, jadePin);
  } else if (archetype === 'child') {
    const hair = new THREE.Mesh(assets.childHairGeo, assets.blackHairMat);
    headPivot.add(hair);
    // Festive crimson silk ribbon bows tied around both child side-buns!
    for (const s of [-1, 1]) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 6, 12), assets.redSilkMat);
      tie.position.set(s * 0.095, 0.088, -0.008);
      tie.rotation.y = s * 0.7;
      headPivot.add(tie);
    }
  } else {
    const hair = new THREE.Mesh(assets.womanHairGeo, assets.blackHairMat);
    const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 6), assets.goldMat);
    hairpin.rotation.z = PI / 2 - 0.18;
    hairpin.position.set(0, 0.14, -0.032);
    headPivot.add(hair, hairpin);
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
    bobAmp: isChild ? 0.16 : 0.11 + (phase % 3) * 0.022,
    bobSpeed: isChild ? 1.48 : 1.0 + (phase % 4) * 0.14,
    hunchX: isElder ? 0.13 : 0.05,
  };
}

/**
 * Builds a graceful, non-floating female guest sitting calmly ON the West Wing wedding bed quilt
 * (head safely at y ≈ 1.82, well below the 2.0m canopy lattice valance — NO red veil, NO floating!).
 */
function buildSeatedBedGuestRig(
  assets: FloatingGuestAssets,
  x: number,
  seatY: number,
  z: number,
  rotY: number
): FloatingGhostRig {
  const root = new THREE.Group();
  root.position.set(x, seatY, z);
  root.rotation.y = rotY;

  const silkMat = new THREE.MeshStandardMaterial({
    color: 0x265452, // Muted antique jade-teal silk (distinct from the crimson bed & Ghost Bride!)
    emissive: 0x0b1c1c,
    emissiveIntensity: 0.32,
    roughness: 0.74,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc2aa6c, roughness: 0.55 });

  // Spread seated pleated skirt resting neatly on the quilt + slender seated torso
  const torsoProfile = [
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.24, 0.12),
    new THREE.Vector2(0.14, 0.24),
    new THREE.Vector2(0.12, 0.36),
    new THREE.Vector2(0.15, 0.54),
    new THREE.Vector2(0.135, 0.64),
    new THREE.Vector2(0.05, 0.69),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 22).scale(1, 1, 0.8), silkMat);
  root.add(torso);

  // Draped folded lap & tucked knees sitting naturally on the bed edge
  for (const s of [-1, 1]) {
    const lap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10).scale(0.95, 0.72, 1.65), silkMat);
    lap.position.set(s * 0.095, 0.075, 0.18);
    root.add(lap);
  }
  // Waist sash & neck
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.126, 0.132, 0.055, 16).scale(1, 1, 0.82), trimMat);
  sash.position.set(0, 0.34, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.11, 10), assets.faceMats.woman);
  neck.position.set(0, 0.72, 0.01);
  root.add(sash, neck);

  // Graceful seated draped sleeves resting softly over the lap
  const makeSeatedSleeve = (side: -1 | 1): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, 0.58, 0.0),
      new THREE.Vector3(side * 0.19, 0.42, 0.04),
      new THREE.Vector3(side * 0.17, 0.22, 0.12),
      new THREE.Vector3(side * 0.08, 0.15, 0.22),
    ]);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.056, 10), silkMat);
  };
  const sleeveL = makeSeatedSleeve(-1);
  const sleeveR = makeSeatedSleeve(1);
  root.add(sleeveL, sleeveR);

  // Refined head pivot + parted black hair + antique gold hairpin (NO red veil!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.81, 0.02);
  const head = new THREE.Mesh(assets.headGeo, assets.faceMats.woman);
  const hair = new THREE.Mesh(assets.womanHairGeo, assets.blackHairMat);
  const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 6), assets.goldMat);
  hairpin.rotation.z = PI / 2 - 0.18;
  hairpin.position.set(0, 0.14, -0.032);
  headPivot.add(head, hair, hairpin);
  root.add(headPivot);

  return {
    root,
    headPivot,
    sleeveL,
    sleeveR,
    baseY: seatY,
    baseRotY: rotY,
    phase: 2.7,
    bobAmp: 0,
    bobSpeed: 0,
    hunchX: 0.04,
    seated: true,
  };
}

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
    const guestAssets = createFloatingGuestAssets();

    // 1. ALL DECEASED WEDDING GUESTS — men, elders, grandmothers, jade-silk women & children —
    //    NO red bridal veil / red bridal robes on guests (only Shen Hongling wears bridal crimson!).
    const guestSpecs: [
      GuestArchetype,
      number, // x
      number, // baseY (floating off the floor!)
      number, // z
      number, // baseRotY
      number, // scale
    ][] = [
      // Guest Parlor (会客厅 — 死去的喜宴宾客一家老小悬空浮在残席上方!):
      ['elder_man', -4.9, 0.96, -3.25, 0.12, 1.02],    // 沈府长辈老太爷
      ['elder_woman', -6.45, 0.84, 1.35, 1.15, 0.92],  // 赴宴老太太
      ['man', -3.55, 0.82, -2.25, -1.15, 1.05],        // 民国长衫男宾
      ['child', -4.95, 1.18, -1.55, 0.25, 0.64],       // 赴宴孩童

      // Main Corridor (主长廊 — 观礼遇害宾客，严格避开门洞!):
      ['man', 1.32, 0.70, -6.35, -1.45, 1.04],         // 长衫男宾
      ['woman_jade', -1.32, 0.78, -9.55, 1.45, 0.98],  // 湖绿绣花锦袍女宾 (无红纱!)
      ['elder_man', 1.32, 0.74, -13.15, -1.45, 1.0],   // 白须老太爷
      ['child', -1.26, 1.12, -14.35, 1.25, 0.62],      // 喜堂旁悬空小鬼童

      // West Wing (西厢房 — 暗角悬空老太太; 床上女宾改用下方坐姿模型!)
      ['elder_woman', -3.35, 0.86, -14.15, -0.5, 0.9], // 闺房暗角老太太

      // East Wing (东厢房 — 偏厅长衫男宾与孩童):
      ['man', 3.45, 0.92, -14.35, 0.65, 1.03],         // 长衫男宾
      ['child', 6.35, 1.20, -14.35, -0.55, 0.64],      // 偏厅高处浮空孩童

      // Backyard Ancient Well (后院枯井 — 投井/溺亡素衣女宾):
      ['woman_pale', 0.0, 0.76, -19.2, 0, 1.04],       // 井口升起的素衣女鬼
    ];

    guestSpecs.forEach(([archetype, x, y, z, rotY, scale], idx) => {
      const rig = buildFloatingWeddingGuestRig(
        guestAssets,
        archetype,
        x,
        y,
        z,
        rotY,
        idx * 1.37,
        scale
      );
      this.floatingGhosts.push(rig);
      this.group.add(rig.root);
    });

    // West Wing Canopy Bed: Seated jade-silk female guest sitting calmly ON the bed quilt (does NOT float!)
    const bedSeatedRig = buildSeatedBedGuestRig(guestAssets, -6.55, 1.04, -11.35, PI / 2);
    this.floatingGhosts.push(bedSeatedRig);
    this.group.add(bedSeatedRig.root);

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

    // 3. Bloody Handprints strictly on SOLID wall sections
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

    // 5. FULL-MANSION ROOM HORRORS
    this.mirrorGhostMesh = this.hauntAllRooms(guestAssets);

    // 6. Drifting Underworld Joss Paper & Blood Ash Particles across ALL rooms (1 InstancedMesh!)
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

  private hauntAllRooms(guestAssets: FloatingGuestAssets): THREE.Mesh {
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

    const wallScrawls: [number, number, number, number, number, number, string[], boolean][] = [
      [-8.05, 2.02, -10.5, 1.85, 1.7, PI / 2, ['陪 葬', '别 走'], true],
      [-7.02, 1.98, -15.64, 1.65, 1.48, 0, ['镜 中 有 人'], false],
      // Placed on East Wing corridor-side solid wall (well clear of east-door & East Altar candle mnemonic!)
      [2.05, 2.04, -12.4, 2.0, 1.8, PI / 2, ['纸 人 活 了', '莫 回 头'], false],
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
    const wokHead = new THREE.Mesh(guestAssets.headGeo, guestAssets.faceMats.man);
    wokHead.position.set(7.45, 0.84, -0.52);
    wokHead.rotation.set(-PI / 2.1, -PI / 2, 0);
    wokHead.scale.setScalar(0.92);
    this.group.add(wokHead);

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

    // Animate all deceased wedding guests: floating guests bob & turn, seated bed guest sits still and turns head!
    for (const g of this.floatingGhosts) {
      if (g.seated) {
        g.root.position.y = g.baseY;
        g.root.rotation.set(0.03 + sin(t * 0.9) * 0.015, g.baseRotY, 0);
        g.headPivot.lookAt(eye.x, eye.y - 0.06, eye.z);
        g.headPivot.rotateZ(sin(t * 0.75 + g.phase) * 0.11);
        continue;
      }

      const bob = sin(t * g.bobSpeed + g.phase) * g.bobAmp;
      g.root.position.y = g.baseY + bob;
      g.root.rotation.z = sin(t * 0.72 + g.phase) * 0.045;
      g.root.rotation.x = g.hunchX + cos(t * 0.65 + g.phase) * 0.032;

      const dx = eye.x - g.root.position.x;
      const dz = eye.z - g.root.position.z;
      const targetYaw = Math.atan2(dx, dz);
      const yawDiff = Math.atan2(sin(targetYaw - g.root.rotation.y), cos(targetYaw - g.root.rotation.y));
      g.root.rotation.y += yawDiff * Math.min(1, dt * 1.15);

      g.headPivot.lookAt(eye.x, eye.y - 0.06, eye.z);
      g.headPivot.rotateZ(sin(t * 0.85 + g.phase) * 0.14);

      const flutter = sin(t * 1.9 + g.phase);
      g.sleeveL.rotation.x = 0.14 + flutter * 0.08;
      g.sleeveR.rotation.x = 0.14 - flutter * 0.08;
      if (g.ribbonL && g.ribbonR) {
        g.ribbonL.rotation.x = 0.12 + sin(t * 2.3 + g.phase) * 0.14;
        g.ribbonR.rotation.x = 0.12 + cos(t * 2.1 + g.phase) * 0.14;
      }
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
