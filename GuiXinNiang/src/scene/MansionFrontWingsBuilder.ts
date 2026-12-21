import * as THREE from 'three';
import { DoorId, LAYER_SPIRIT, ParlorCupSlot } from '../types';
import {
  createAltarClothTexture,
  createBloodClueTexture,
  createCoupletTexture,
  createHearthSlabTexture,
  createRiceTexture,
} from '../textures/proceduralTextures';
import {
  createPalaceLanternModel,
  createWallSconceLanternModel,
} from './MansionPropsModels';
import {
  createSlattedWardrobe,
  createWingDoor,
  scalePlaneUVs,
  WingBuildContext,
  WingMaterials,
} from './MansionWingsBuilder';

/**
 * Builds an authentic Republic-era Chinese brick-and-earth cooking stove (砖砌双口大铁锅土灶)
 * with sunken iron woks, round wooden lids, glowing firebox embers, chimney flue & Kitchen God plaque!
 */
function createChineseEarthStoveModel(
  brickMat: THREE.Material,
  darkWoodMat: THREE.Material
): THREE.Group {
  const root = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d1f,
    roughness: 0.56,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });

  const wokInsideDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0f1012,
    roughness: 0.68,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });

  const woodLidMat = new THREE.MeshStandardMaterial({
    color: 0x6b4428,
    roughness: 0.84,
  });

  const sootMat = new THREE.MeshStandardMaterial({
    color: 0x262220,
    roughness: 0.96,
  });

  // Dedicated clean soot-dusted lime hearth slab (never wall wainscoting!)
  const hearthSlabMat = new THREE.MeshStandardMaterial({
    map: createHearthSlabTexture(625),
    roughness: 0.92,
    metalness: 0.04,
  });

  // 1) Lower solid brick stove body (y: 0 .. 0.60) + hollow upper brick walls (y: 0.60 .. 0.84)
  //    so the two sunken iron woks genuinely recess down into real stove cavities!
  const stoveLower = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.6, 2.75), brickMat);
  stoveLower.position.set(0, 0.3, 0);
  // Dark soot pit floor directly beneath the sunken woks
  const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 2.55), sootMat);
  pitFloor.position.set(-0.04, 0.61, 0);
  // Upper perimeter brick apron (y: 0.60 .. 0.84) leaving real open cavities under both woks
  const upperFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 2.75), brickMat);
  upperFront.position.set(-0.485, 0.72, 0);
  const upperBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 2.75), brickMat);
  upperBack.position.set(0.435, 0.72, 0);
  const upperLeft = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.36), brickMat);
  upperLeft.position.set(-0.05, 0.72, -1.195);
  const upperMid = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.62), brickMat);
  upperMid.position.set(-0.05, 0.72, 0);
  const upperRight = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.36), brickMat);
  upperRight.position.set(-0.05, 0.72, 1.195);

  // Clean lime-plaster cooktop slab (y: 0.84 .. 0.90) assembled from 5 flush strips around the 2 real wok openings!
  // Openings: x ∈ [-0.41, +0.25], z ∈ [-1.01, -0.35] and z ∈ [+0.35, +1.01]
  const topY = 0.87;
  const topH = 0.06;
  const slabFront = new THREE.Mesh(new THREE.BoxGeometry(0.21, topH, 2.82), hearthSlabMat);
  slabFront.position.set(-0.515, topY, 0);
  const slabBack = new THREE.Mesh(new THREE.BoxGeometry(0.33, topH, 2.82), hearthSlabMat);
  slabBack.position.set(0.415, topY, 0);
  const slabLeft = new THREE.Mesh(new THREE.BoxGeometry(0.66, topH, 0.4), hearthSlabMat);
  slabLeft.position.set(-0.08, topY, -1.21);
  const slabMid = new THREE.Mesh(new THREE.BoxGeometry(0.66, topH, 0.7), hearthSlabMat);
  slabMid.position.set(-0.08, topY, 0);
  const slabRight = new THREE.Mesh(new THREE.BoxGeometry(0.66, topH, 0.4), hearthSlabMat);
  slabRight.position.set(-0.08, topY, 1.21);

  // Low soot backsplash curb against east wall
  const backsplash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 2.75), sootMat);
  backsplash.position.set(0.48, 1.15, 0);
  root.add(
    stoveLower,
    pitFloor,
    upperFront,
    upperBack,
    upperLeft,
    upperMid,
    upperRight,
    slabFront,
    slabBack,
    slabLeft,
    slabMid,
    slabRight,
    backsplash
  );

  // 2) Twin Sunken Cast-Iron Woks (双口大铁锅) genuinely recessed into the cooktop holes + Round Wooden Lids
  const wokPositions = [-0.68, 0.68];
  wokPositions.forEach((wz, idx) => {
    // Raised iron rim collar resting cleanly on the hearth opening lip
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.032, 10, 24), ironMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(-0.08, 0.905, wz);

    // Concave deep cast-iron wok basin sinking cleanly DOWN into the hollow stove pit (y: 0.67 .. 0.90)
    const wokBowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 22, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      wokInsideDarkMat
    );
    wokBowl.scale.set(1, 0.64, 1);
    wokBowl.position.set(-0.08, 0.905, wz);

    // Twin traditional curved cast-iron wok handles ("锅耳")
    const earGeo = new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI);
    const earL = new THREE.Mesh(earGeo, ironMat);
    earL.position.set(-0.08, 0.92, wz - 0.37);
    earL.rotation.y = Math.PI / 2;
    const earR = new THREE.Mesh(earGeo, ironMat);
    earR.position.set(-0.08, 0.92, wz + 0.37);
    earR.rotation.y = Math.PI / 2;
    root.add(rim, wokBowl, earL, earR);

    // Traditional slatted round wooden wok lid (left lid closed; right lid eerily askew showing the deep black iron wok!)
    const lidGroup = new THREE.Group();
    const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.036, 20), woodLidMat);
    const lidHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.34), darkWoodMat);
    lidHandle.position.y = 0.036;
    lidGroup.add(lidDisc, lidHandle);

    if (idx === 0) {
      lidGroup.position.set(-0.08, 0.938, wz);
    } else {
      // Slightly crooked ajar lid resting on the rim so the concave iron wok basin is clearly visible!
      lidGroup.position.set(-0.02, 0.952, wz + 0.16);
      lidGroup.rotation.set(0.11, 0.35, -0.07);
    }
    root.add(lidGroup);
  });

  // 3) Arched Firebox Mouth (灶膛口) on front face (-X) with Glowing Dying Charcoal Embers!
  const fireboxFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.58), sootMat);
  fireboxFrame.position.set(-0.56, 0.28, 0);
  const fireboxHole = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.34, 0.44),
    new THREE.MeshBasicMaterial({ color: 0x090404 })
  );
  fireboxHole.position.set(-0.57, 0.24, 0);
  // Glowing red-orange embers tucked inside the hearth
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff4414 });
  for (let i = 0; i < 6; i++) {
    const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045 + (i % 3) * 0.012, 0), emberMat);
    ember.position.set(-0.53 + (i % 2) * 0.04, 0.11 + (i % 2) * 0.02, -0.14 + i * 0.055);
    root.add(ember);
  }
  root.add(fireboxFrame, fireboxHole);

  // 4) Brick Chimney Flue rising from rear of stove straight up into the ceiling (y: 0.9 .. 3.5)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.54, 2.65, 0.62), sootMat);
  chimney.position.set(0.32, 2.22, -0.05);
  root.add(chimney);

  // 5) Small Red Paper Kitchen God Shrine Plaque ("灶神") mounted on the chimney front
  const godPlaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.48),
    new THREE.MeshStandardMaterial({
      map: createCoupletTexture('司命灶君'),
      roughness: 0.78,
    })
  );
  godPlaque.rotation.y = -Math.PI / 2;
  godPlaque.position.set(0.04, 1.88, -0.05);
  root.add(godPlaque);

  return root;
}

/**
 * Procedural Chinese ink landscape & calligraphy hanging wall scroll texture (中堂山水字画).
 */
function createHangingScrollArtTexture(): THREE.CanvasTexture {
  const w = 384;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Aged silk-brocade mounting border
  ctx.fillStyle = '#8b7a5e';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#cfc3a8';
  ctx.fillRect(28, 36, w - 56, h - 72);

  // Subtle damp aging stains
  for (let i = 0; i < 12; i++) {
    const gx = 40 + ((i * 83) % (w - 80));
    const gy = 50 + ((i * 117) % (h - 100));
    const r = 24 + (i % 4) * 18;
    const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
    g.addColorStop(0, 'rgba(92, 72, 48, 0.22)');
    g.addColorStop(1, 'rgba(92, 72, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  }

  // Ink-wash misty mountains (水墨山水)
  ctx.fillStyle = 'rgba(32, 36, 38, 0.42)';
  ctx.beginPath();
  ctx.moveTo(28, h - 76);
  ctx.quadraticCurveTo(110, 210, 195, 290);
  ctx.quadraticCurveTo(275, 165, w - 28, 285);
  ctx.lineTo(w - 28, h - 36);
  ctx.lineTo(28, h - 36);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(20, 24, 26, 0.68)';
  ctx.beginPath();
  ctx.moveTo(28, h - 36);
  ctx.quadraticCurveTo(95, 295, 175, 360);
  ctx.quadraticCurveTo(245, 270, w - 28, 345);
  ctx.lineTo(w - 28, h - 36);
  ctx.closePath();
  ctx.fill();

  // Pine branch silhouette & bold calligraphy title + vermilion seal
  ctx.fillStyle = '#1c1816';
  ctx.font = 'bold 34px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ['松', '鹤', '延', '年'].forEach((ch, idx) => {
    ctx.fillText(ch, w - 72, 95 + idx * 40);
  });
  ctx.fillStyle = '#a8181c';
  ctx.fillRect(w - 82, 248, 20, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a traditional Chinese carved Taishi wooden armchair (雕花太师椅) that can be
 * placed upright, pushed askew, or knocked completely flat on its side!
 */
function createTaishiChairModel(woodMat: THREE.Material, redMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // Seat slab & 4 square legs with stretchers
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.5), woodMat);
  seat.position.y = 0.47;
  g.add(seat);

  for (const lx of [-0.23, 0.23]) {
    for (const lz of [-0.21, 0.21]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.47, 0.048), woodMat);
      leg.position.set(lx, 0.235, lz);
      g.add(leg);
    }
  }
  // Lower foot stretcher bars
  for (const lz of [-0.21, 0.21]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.032, 0.032), woodMat);
    bar.position.set(0, 0.14, lz);
    g.add(bar);
  }
  // Tall carved backrest + splat panel
  for (const lx of [-0.23, 0.23]) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.58, 0.048), woodMat);
    stile.position.set(lx, 0.78, -0.21);
    g.add(stile);
  }
  const topCrest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.065, 0.055), woodMat);
  topCrest.position.set(0, 1.07, -0.21);
  const backSplat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.025), redMat);
  backSplat.position.set(0, 0.76, -0.21);
  // Armrests on left & right
  for (const lx of [-0.23, 0.23]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.46), woodMat);
    arm.position.set(lx, 0.69, 0.0);
    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), woodMat);
    armPost.position.set(lx, 0.58, 0.19);
    g.add(arm, armPost);
  }

  g.add(topCrest, backSplat);
  return g;
}

/**
 * Builds a traditional square Chinese Eight-Immortal Banquet Table (八仙桌).
 */
function createEightImmortalTable(woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.065, 1.36), woodMat);
  top.position.y = 0.81;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.22), woodMat);
  apron.position.y = 0.72;
  g.add(top, apron);

  for (const lx of [-0.58, 0.58]) {
    for (const lz of [-0.58, 0.58]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.8, 0.085), woodMat);
      leg.position.set(lx, 0.4, lz);
      g.add(leg);
    }
  }
  return g;
}

export interface V20FrontPuzzleHandles {
  parlorCupFlames: Record<ParlorCupSlot, THREE.Mesh>;
  parlorNumeralMeshes: Record<ParlorCupSlot, THREE.Mesh>;
  parlorSequence: ParlorCupSlot[];
  parlorKeyGlow: THREE.Mesh;
  parlorIncenseFlame: THREE.Mesh;
  tinderGroup: THREE.Group;
  crankGroup: THREE.Group;
}

export function createBloodNumeralTexture(char: '一' | '二' | '三'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(130, 6, 12, 0.55)');
  g.addColorStop(1, 'rgba(40, 0, 4, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(218, 166, 74, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ff2830';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 72px "STKaiti", "SimSun", serif';
  ctx.fillText(char, 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Dual-World Guest Parlor (会客厅):
 * - FAKE UNVEILED ILLUSION (`ctx.illusionGroup`): Spotless, neat, dignified Chinese wedding banquet hall
 *   with straight aligned tables, tidy upright Taishi chairs, crisp scroll/couplets & intact porcelain!
 * - TRUE REALITY UNDER RED VEIL / AFTER 3/3 SUBMIT (`ctx.realityChaosGroup`): Ransacked, chaotic aftermath
 *   with toppled chairs, overturned bowls, blood-wine spills, shattered porcelain shards & scattered joss paper!
 */
function buildChaoticGuestParlor(
  ctx: WingBuildContext,
  mats: WingMaterials
): Omit<V20FrontPuzzleHandles, 'parlorSequence' | 'tinderGroup' | 'crankGroup'> {
  const parlorWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4f2418,
    emissive: 0x180a05,
    emissiveIntensity: 0.45,
    roughness: 0.68,
  });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.36 });
  const blueVaseMat = new THREE.MeshStandardMaterial({
    color: 0x3b6378,
    roughness: 0.32,
    metalness: 0.12,
  });
  const redWineMat = new THREE.MeshStandardMaterial({ color: 0xa41418, roughness: 0.38 });
  const paperYellowMat = new THREE.MeshStandardMaterial({
    color: 0xcab068,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const silkScrapMat = new THREE.MeshStandardMaterial({
    color: 0x9c1218,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const altarClothMat = new THREE.MeshStandardMaterial({
    map: createAltarClothTexture(),
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const bowlGeo = new THREE.CylinderGeometry(0.075, 0.04, 0.05, 12);

  // =========================================================================
  // 1. SHARED STRUCTURAL TABLES & COLLIDERS (cleanly aligned in both worlds)
  // =========================================================================
  const mainTable = createEightImmortalTable(parlorWoodMat);
  mainTable.position.set(-4.9, 0, -2.5);
  ctx.scene.add(mainTable);
  ctx.colliders.push({
    id: 'parlor-main-table',
    minX: -5.65,
    maxX: -4.15,
    minZ: -3.25,
    maxZ: -1.75,
    maxY: 0.84,
  });

  const teaTable = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.68), parlorWoodMat);
  teaTable.position.set(-5.2, 0.28, 1.55);
  ctx.scene.add(teaTable);
  ctx.colliders.push({
    id: 'parlor-tea-table',
    minX: -5.7,
    maxX: -4.7,
    minZ: 1.15,
    maxZ: 1.95,
    maxY: 0.56,
  });

  ctx.addBox(0.62, 0.88, 2.55, parlorWoodMat, -7.65, 0.44, -2.5, {
    colliderId: 'parlor-console-table',
  });

  // Straight neat wooden bench along north parlor area
  const bench = new THREE.Group();
  bench.position.set(-3.45, 0, -5.85);
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.055, 0.32), parlorWoodMat);
  benchSeat.position.y = 0.46;
  const bLegL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.28), parlorWoodMat);
  bLegL.position.set(-0.52, 0.23, 0);
  const bLegR = bLegL.clone();
  bLegR.position.x = 0.52;
  bench.add(benchSeat, bLegL, bLegR);
  ctx.scene.add(bench);
  ctx.colliders.push({
    id: 'parlor-bench',
    minX: -4.16,
    maxX: -2.74,
    minZ: -6.05,
    maxZ: -5.65,
    maxY: 0.48,
  });

  // Hideable Antique Carved Wardrobe against West Wing South Wall (-6.15, 0, -8.12, facing +Z!)
  createSlattedWardrobe(ctx, mats, {
    id: 'parlor-wardrobe',
    name: '会客厅老木衣柜',
    cx: -6.15,
    cz: -8.12,
    facing: '+z',
  });

  // Shared colliders for the 4 banquet chairs (consistent in both illusion & reality)
  const chairColliderPositions: [number, number][] = [
    [-4.9, -3.72],
    [-3.68, -2.5],
    [-4.9, -1.28],
    [-6.12, -2.5],
  ];
  chairColliderPositions.forEach(([cx, cz], idx) => {
    ctx.colliders.push({
      id: `parlor-chair-${idx}`,
      minX: cx - 0.32,
      maxX: cx + 0.32,
      minZ: cz - 0.32,
      maxZ: cz + 0.32,
      maxY: 0.48,
    });
  });

  // =========================================================================
  // 2. FAKE CLEAN & TIDY ILLUSION PROPS (`ctx.illusionGroup` — Unveiled only!)
  // =========================================================================
  const neatCloth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.38), altarClothMat);
  neatCloth.rotation.x = -Math.PI / 2;
  neatCloth.position.set(-4.9, 0.848, -2.5);
  ctx.illusionGroup.add(neatCloth);

  // Neat upright wedding wine jugs, 4 symmetrical upright bowls & centered upright candle
  for (const [jx, jz] of [
    [-5.06, -2.56],
    [-4.74, -2.44],
  ]) {
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.18, 10), redWineMat);
    jug.position.set(jx, 0.935, jz);
    ctx.illusionGroup.add(jug);
  }
  for (const [bx, bz] of [
    [-4.9, -2.96],
    [-4.44, -2.5],
    [-4.9, -2.04],
    [-5.36, -2.5],
  ]) {
    const bowl = new THREE.Mesh(bowlGeo, porcelainMat);
    bowl.position.set(bx, 0.87, bz);
    ctx.illusionGroup.add(bowl);
  }
  const neatCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.22, 8), redWineMat);
  neatCandle.position.set(-4.9, 0.955, -2.5);
  ctx.illusionGroup.add(neatCandle);

  // 4 Neat symmetrical upright Taishi chairs squared cleanly around the banquet table
  const neatChairs: [number, number, number][] = [
    [-4.9, -3.72, 0],
    [-3.68, -2.5, -Math.PI / 2],
    [-4.9, -1.28, Math.PI],
    [-6.12, -2.5, Math.PI / 2],
  ];
  for (const [cx, cz, ry] of neatChairs) {
    const ch = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    ctx.illusionGroup.add(ch);
  }

  // Neat tea service & 2 upright chairs flanking the front tea table
  const neatTeapot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), blueVaseMat);
  neatTeapot.scale.set(1, 0.78, 1);
  neatTeapot.position.set(-5.2, 0.62, 1.55);
  const neatCupL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.025, 0.048, 10), porcelainMat);
  neatCupL.position.set(-5.42, 0.585, 1.55);
  const neatCupR = neatCupL.clone();
  neatCupR.position.set(-4.98, 0.585, 1.55);
  ctx.illusionGroup.add(neatTeapot, neatCupL, neatCupR);

  const neatTeaChairL = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
  neatTeaChairL.position.set(-6.12, 0, 1.55);
  neatTeaChairL.rotation.y = Math.PI / 2;
  const neatTeaChairR = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
  neatTeaChairR.position.set(-4.28, 0, 1.55);
  neatTeaChairR.rotation.y = -Math.PI / 2;
  ctx.illusionGroup.add(neatTeaChairL, neatTeaChairR);

  // Perfectly straight landscape wall scroll, aligned festive couplets & intact upright vases on console
  const scrollMat = new THREE.MeshStandardMaterial({ map: createHangingScrollArtTexture(), roughness: 0.82 });
  const neatScroll = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.58), scrollMat);
  neatScroll.rotation.y = Math.PI / 2;
  neatScroll.position.set(-8.04, 2.02, -2.5);
  const coupMat1 = new THREE.MeshStandardMaterial({ map: createCoupletTexture('高朋满座贺良宵'), roughness: 0.82 });
  const coupMat2 = new THREE.MeshStandardMaterial({ map: createCoupletTexture('红烛摇风醉故人'), roughness: 0.82 });
  const neatCoup1 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.35), coupMat1);
  neatCoup1.rotation.y = Math.PI / 2;
  neatCoup1.position.set(-8.04, 1.98, -3.55);
  const neatCoup2 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.35), coupMat2);
  neatCoup2.rotation.y = Math.PI / 2;
  neatCoup2.position.set(-8.04, 1.98, -1.45);
  const neatVase1 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.36, 12), blueVaseMat);
  neatVase1.position.set(-7.62, 1.06, -1.75);
  const neatVase2 = neatVase1.clone();
  neatVase2.position.set(-7.62, 1.06, -3.25);
  // Upright standing wooden screen in NW corner
  const neatScreen = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 1.32), parlorWoodMat);
  neatScreen.position.set(-7.68, 0.96, -7.65);
  neatScreen.rotation.y = 0.28;
  ctx.illusionGroup.add(neatScroll, neatCoup1, neatCoup2, neatVase1, neatVase2, neatScreen);

  // =========================================================================
  // 3. TRUE CHAOTIC RANSACKED REALITY (`ctx.realityChaosGroup` — Veil / 3/3!)
  // =========================================================================
  const chaosCloth = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.46), altarClothMat);
  chaosCloth.rotation.x = -Math.PI / 2;
  chaosCloth.rotation.z = 0.24;
  chaosCloth.position.set(-4.84, 0.848, -2.42);
  ctx.realityChaosGroup.add(chaosCloth);

  const knockedJug = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.18, 10), redWineMat);
  knockedJug.position.set(-5.12, 0.89, -2.38);
  knockedJug.rotation.set(Math.PI / 2, 0.4, 0.65);
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b0306, roughness: 0.18, metalness: 0.3 })
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-5.04, 0.851, -2.26);
  ctx.realityChaosGroup.add(knockedJug, puddle);

  for (const [bx, bz, flipped] of [
    [-5.28, -2.82, false],
    [-4.72, -2.16, true],
    [-4.46, -2.45, false],
    [-4.98, -2.92, true],
    [-5.35, -2.22, true],
  ] as [number, number, boolean][]) {
    const bowl = new THREE.Mesh(bowlGeo, porcelainMat);
    bowl.position.set(bx, 0.868, bz);
    if (flipped) bowl.rotation.x = Math.PI;
    ctx.realityChaosGroup.add(bowl);
  }
  for (let c = 0; c < 6; c++) {
    const chop = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.24, 5), mats.darkWoodMat);
    chop.rotation.set(Math.PI / 2, 0, (c * 1.1) % Math.PI);
    chop.position.set(-5.2 + c * 0.12, 0.85, -2.68 + ((c * 19) % 5) * 0.1);
    ctx.realityChaosGroup.add(chop);
  }
  const crookedCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.22, 8), redWineMat);
  crookedCandle.position.set(-4.85, 0.91, -2.54);
  crookedCandle.rotation.set(0.55, 0, -0.45);
  ctx.realityChaosGroup.add(crookedCandle);

  // Chaotic shoved & toppled Taishi chairs around the banquet & tea tables!
  const chaosChairSpecs: { x: number; z: number; rotY: number; toppled?: boolean }[] = [
    { x: -4.8, z: -3.85, rotY: 0.42 },
    { x: -3.55, z: -2.2, rotY: -1.15, toppled: true },
    { x: -5.25, z: -1.15, rotY: 2.72 },
    { x: -6.15, z: -2.85, rotY: 1.92 },
  ];
  for (const cs of chaosChairSpecs) {
    const ch = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
    if (cs.toppled) {
      ch.position.set(cs.x, 0.27, cs.z);
      ch.rotation.set(0, cs.rotY, Math.PI / 2);
    } else {
      ch.position.set(cs.x, 0, cs.z);
      ch.rotation.y = cs.rotY;
    }
    ctx.realityChaosGroup.add(ch);
  }

  const chaosTeapot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), blueVaseMat);
  chaosTeapot.scale.set(1, 0.78, 1);
  chaosTeapot.position.set(-5.05, 0.62, 1.48);
  const spilledCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.025, 0.048, 10), porcelainMat);
  spilledCup.position.set(-5.42, 0.59, 1.66);
  spilledCup.rotation.z = Math.PI / 2;
  const chaosTeaChairL = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
  chaosTeaChairL.position.set(-6.35, 0, 1.65);
  chaosTeaChairL.rotation.y = 1.32;
  const chaosTeaChairR = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
  chaosTeaChairR.position.set(-4.05, 0.27, 1.85);
  chaosTeaChairR.rotation.set(Math.PI / 2, -0.5, 0.35);
  ctx.realityChaosGroup.add(chaosTeapot, spilledCup, chaosTeaChairL, chaosTeaChairR);

  // Crooked couplets, knocked-over vase, 14 shattered porcelain shards & leaning broken screen
  const cCoup1 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.35), coupMat1);
  cCoup1.rotation.y = Math.PI / 2;
  cCoup1.rotation.x = -0.14;
  cCoup1.position.set(-8.04, 1.94, -3.55);
  const cCoup2 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.35), coupMat2);
  cCoup2.rotation.y = Math.PI / 2;
  cCoup2.rotation.x = 0.16;
  cCoup2.position.set(-8.04, 1.88, -1.45);
  const knockedVase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.36, 12), blueVaseMat);
  knockedVase.position.set(-7.58, 0.99, -1.75);
  knockedVase.rotation.set(0.35, 0.4, Math.PI / 2);
  const fallenPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 1.32), parlorWoodMat);
  fallenPanel.position.set(-7.62, 0.94, -7.65);
  fallenPanel.rotation.set(0.08, 0.42, -0.24);
  ctx.realityChaosGroup.add(cCoup1, cCoup2, knockedVase, fallenPanel);

  for (let s = 0; s < 14; s++) {
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(0.04 + (s % 3) * 0.015, 0.014, 3),
      s % 2 === 0 ? blueVaseMat : porcelainMat
    );
    shard.position.set(-6.95 + Math.sin(s * 2.7) * 0.42, 0.01, -1.7 + Math.cos(s * 3.1) * 0.48);
    shard.rotation.y = s * 0.9;
    ctx.realityChaosGroup.add(shard);
  }

  // Scattered joss paper, torn crimson silk ribbons, rolled wine bottles & overturned bowls on floor (Chaos reality only!)
  const paperGeo = new THREE.PlaneGeometry(0.16, 0.2);
  for (let i = 0; i < 42; i++) {
    const px = -7.5 + ((i * 1.73) % 5.1);
    const pz = -7.2 + ((i * 2.91) % 10.2);
    const slip = new THREE.Mesh(paperGeo, i % 3 === 0 ? silkScrapMat : paperYellowMat);
    slip.rotation.x = -Math.PI / 2;
    slip.rotation.z = (i * 1.37) % (Math.PI * 2);
    slip.position.set(px, 0.012 + (i % 3) * 0.002, pz);
    ctx.realityChaosGroup.add(slip);
  }

  for (const [fx, fz, isBottle] of [
    [-3.85, -0.85, true],
    [-6.45, -4.4, false],
    [-4.35, -4.7, true],
    [-6.1, 0.15, false],
    [-3.3, 1.05, false],
  ] as [number, number, boolean][]) {
    if (isBottle) {
      const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.18, 10), redWineMat);
      bot.position.set(fx, 0.048, fz);
      bot.rotation.set(Math.PI / 2, 0, fx * 2.1);
      ctx.realityChaosGroup.add(bot);
    } else {
      const bw = new THREE.Mesh(bowlGeo, porcelainMat);
      bw.position.set(fx, 0.03, fz);
      bw.rotation.set(Math.PI * 0.85, fz, 0.2);
      ctx.realityChaosGroup.add(bw);
    }
  }

  ctx.interactables.push({
    id: 'clue-parlor-feast',
    type: 'clue',
    label: '查看会客厅八仙喜桌',
    position: new THREE.Vector3(-4.9, 0.95, -2.5),
    radius: 2.3,
    message: '表面看似杯盘整齐的喜宴，披上红盖头后三处铜爵上浮现血字「一、二、三」——按序敬酒可开西墙条案暗格！',
  });

  // =========================================================================
  // 4. V2.0 DUAL-WORLD PARLOR 3-GOBLET RITUAL (一 → 二 → 三 -> unlocks Brass Key!)
  // =========================================================================
  const gobletCoords: Record<ParlorCupSlot, { pos: [number, number, number]; label: string }> = {
    banquet: { pos: [-4.9, 0.85, -2.5], label: '敬酒【八仙桌铜爵】' },
    tea: { pos: [-5.2, 0.56, 1.55], label: '敬茶【南茶桌铜爵】' },
    console: { pos: [-7.48, 0.88, -2.5], label: '敬香【西条案铜爵】' },
  };
  const parlorCupFlames = {} as Record<ParlorCupSlot, THREE.Mesh>;
  const parlorNumeralMeshes = {} as Record<ParlorCupSlot, THREE.Mesh>;
  const gobletFlameMat = new THREE.MeshBasicMaterial({ color: 0xff9b38 });

  (['banquet', 'tea', 'console'] as ParlorCupSlot[]).forEach((slot) => {
    const [gx, gy, gz] = gobletCoords[slot].pos;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.042, 0.11, 10), mats.brassMat);
    stem.position.set(gx, gy + 0.055, gz);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.026, 0.085, 12), mats.brassMat);
    cup.position.set(gx, gy + 0.14, gz);
    ctx.scene.add(stem, cup);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 8), gobletFlameMat);
    flame.position.set(gx, gy + 0.25, gz);
    flame.visible = false;
    ctx.scene.add(flame);
    parlorCupFlames[slot] = flame;

    const numMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.38),
      new THREE.MeshBasicMaterial({
        map: createBloodNumeralTexture('一'),
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    numMesh.position.set(gx, gy + 0.54, gz);
    numMesh.layers.set(LAYER_SPIRIT);
    ctx.scene.add(numMesh);
    parlorNumeralMeshes[slot] = numMesh;

    ctx.interactables.push({
      id: `parlor-cup-${slot}`,
      type: 'parlor-cup',
      parlorCupSlot: slot,
      label: gobletCoords[slot].label,
      position: new THREE.Vector3(gx, gy + 0.24, gz),
      radius: 2.35,
      object: flame,
    });
  });

  // Glowing secret compartment halo on West Console (-7.52, 0.895, -2.05) where Brass Key appears once solved!
  const parlorKeyGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.26, 20),
    new THREE.MeshBasicMaterial({
      color: 0xffd268,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  parlorKeyGlow.rotation.x = -Math.PI / 2;
  parlorKeyGlow.position.set(-7.52, 0.895, -2.05);
  parlorKeyGlow.visible = false;
  ctx.scene.add(parlorKeyGlow);

  // Calming Sandalwood Incense Burner #1 on Guest Parlor Tea Table edge (-4.88, 0.56, 1.72) — 1-time -45% assimilation!
  const incBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.06, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0x4b7468, roughness: 0.45, metalness: 0.2 })
  );
  incBowl.position.set(-4.88, 0.6, 1.72);
  const incStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.18, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b4728 })
  );
  incStick.position.set(-4.88, 0.7, 1.72);
  const parlorIncenseFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x7ef2c2 })
  );
  parlorIncenseFlame.position.set(-4.88, 0.8, 1.72);
  ctx.scene.add(incBowl, incStick, parlorIncenseFlame);

  ctx.interactables.push({
    id: 'calming-incense-parlor',
    type: 'calming-incense',
    label: '嗅闻【安神镇魂香】（大幅降低同化值）',
    position: new THREE.Vector3(-4.88, 0.76, 1.72),
    radius: 2.2,
    object: parlorIncenseFlame,
  });

  return {
    parlorCupFlames,
    parlorNumeralMeshes,
    parlorKeyGlow,
    parlorIncenseFlame,
  };
}

/**
 * Builds the Front Wing Layout:
 * - Zone A (X ∈ [-8.2, -1.85], Z ∈ [-8.8, +3.8]): COMPLETELY OPEN EMPTY HALL merged seamlessly
 *   with the Main Corridor (left corridor wall deleted!) — clean floor, ceiling, perimeter walls & warm palace lantern!
 * - Zone B (X ∈ [+1.85, +8.2], Z ∈ [-6.4, +3.8]): Old Republic-era Chinese Kitchen (民国老式灶房)
 *   with brick twin-wok stove, firewood pile, butcher chopping table + cleaver, water vat, pantry rack & hideable wardrobe!
 */
export function buildFrontWingExpansion(
  ctx: WingBuildContext,
  mats: WingMaterials
): V20FrontPuzzleHandles {
  const wallH = 3.5;
  const doorH = 2.45;

  // =========================================================================
  // ZONE A — EMPTY OPEN WEST HALL MERGED DIRECTLY WITH MAIN CORRIDOR
  // X ∈ [-8.2, -1.85] (6.35m), Z ∈ [-8.8, +3.8] (12.6m)
  // =========================================================================
  const westW = 6.35;
  const westD = 12.6;
  const westCX = -5.025;
  const westCZ = -2.5;

  // Continuous hardwood floor & ceiling flush with Main Corridor (zero dividing wall!)
  const aFloorGeo = new THREE.PlaneGeometry(westW, westD);
  scalePlaneUVs(aFloorGeo, westW, westD, 2.0);
  const aFloor = new THREE.Mesh(aFloorGeo, mats.floorWoodMat);
  aFloor.rotation.x = -Math.PI / 2;
  aFloor.position.set(westCX, 0, westCZ);
  aFloor.receiveShadow = true;
  ctx.scene.add(aFloor);

  const aCeilGeo = new THREE.PlaneGeometry(westW, westD);
  scalePlaneUVs(aCeilGeo, westW, westD, 1.6);
  const aCeil = new THREE.Mesh(aCeilGeo, mats.darkWoodMat);
  aCeil.rotation.x = Math.PI / 2;
  aCeil.position.set(westCX, wallH, westCZ);
  ctx.scene.add(aCeil);

  // Dual-face front boundary wall (+Z exterior brick, -Z interior plaster!)
  const frontWallDualMats = [
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,   // +Z exterior
    mats.plasterMat, // -Z interior
  ];

  // Outer West Perimeter Wall (x = -8.2: -X exterior brick, +X interior plaster) & Front South Wall (z = +3.8)
  const westOuterDualMats = [
    mats.plasterMat, // +X interior
    mats.brickMat,   // -X exterior
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
  ];
  ctx.addBox(0.24, wallH, westD + 0.24, westOuterDualMats, -8.2, wallH / 2, westCZ, {
    colliderId: 'zone-a-wall-west',
    occluder: true,
  });
  ctx.addBox(3.945, wallH, 0.44, frontWallDualMats, -6.228, wallH / 2, 3.8, {
    colliderId: 'zone-a-wall-front',
    occluder: true,
  });

  // Two hanging hexagonal palace lanterns sharing 1 central warm PointLight (cuts PBR shader light count!)
  for (const lz of [-5.2, 0.4]) {
    const hallLantern = createPalaceLanternModel();
    hallLantern.position.set(-5.0, wallH, lz);
    ctx.scene.add(hallLantern);
  }
  const hallLight = new THREE.PointLight(0xff6b38, 8.0, 18.5, 1.25);
  hallLight.position.set(-5.0, 2.74, -2.4);
  hallLight.castShadow = false;
  ctx.scene.add(hallLight);
  ctx.extraLights.push({
    light: hallLight,
    baseColor: new THREE.Color(0xff6b38),
    baseIntensity: 8.0,
  });

  // Furnish the open merged West Hall as Dual-World Reception Parlor + 3-Goblet Ritual!
  const parlorHandles = buildChaoticGuestParlor(ctx, mats);

  // =========================================================================
  // ZONE B — REPUBLIC-ERA CHINESE OLD KITCHEN (民国老式灶房)
  // X ∈ [+1.85, +8.2] (6.35m), Z ∈ [-6.4, +3.8] (10.2m)
  // =========================================================================
  const kitW = 6.35;
  const kitD = 10.2;
  const kitCX = 5.025;
  const kitCZ = -1.3;

  // Kitchen bluestone-tiled floor (easier to wash than wood, authentic old Chinese kitchen!) & timber ceiling
  const kFloorGeo = new THREE.PlaneGeometry(kitW, kitD);
  scalePlaneUVs(kFloorGeo, kitW, kitD, 2.2);
  const kFloor = new THREE.Mesh(kFloorGeo, mats.stoneMat);
  kFloor.rotation.x = -Math.PI / 2;
  kFloor.position.set(kitCX, 0, kitCZ);
  kFloor.receiveShadow = true;
  ctx.scene.add(kFloor);

  const kCeilGeo = new THREE.PlaneGeometry(kitW, kitD);
  scalePlaneUVs(kCeilGeo, kitW, kitD, 1.6);
  const kCeil = new THREE.Mesh(kCeilGeo, mats.darkWoodMat);
  kCeil.rotation.x = Math.PI / 2;
  kCeil.position.set(kitCX, wallH, kitCZ);
  ctx.scene.add(kCeil);

  // Outer East wall (x = +8.2: +X exterior brick, -X interior plaster) & Front South wall (z = +3.8)
  const eastOuterDualMats = [
    mats.brickMat,   // +X exterior
    mats.plasterMat, // -X interior
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
  ];
  ctx.addBox(0.24, wallH, kitD + 0.24, eastOuterDualMats, 8.2, wallH / 2, kitCZ, {
    colliderId: 'zone-b-wall-east',
    occluder: true,
  });
  ctx.addBox(3.945, wallH, 0.44, frontWallDualMats, 6.228, wallH / 2, 3.8, {
    colliderId: 'zone-b-wall-front',
    occluder: true,
  });

  // Door 1: Main Corridor -> 老灶房 (X = +1.92, Z ∈ [-2.35, -0.85], openable!)
  createWingDoor(ctx, mats, {
    id: 'kitchen-door' as DoorId,
    pivotPos: new THREE.Vector3(1.92, 0, -2.35),
    axis: 'z',
    leafDir: 1,
    width: 1.48,
    height: doorH,
    openAngle: -1.54,
    isLocked: false,
    label: '推开老灶房木门',
    lockedHint: '',
  });

  // Door 2: 老灶房 -> 东厢房 (Z = -6.4, X ∈ [+2.65, +4.15], swings INTO Kitchen so it never blocks east-door!)
  createWingDoor(ctx, mats, {
    id: 'kitchen-east-door' as DoorId,
    pivotPos: new THREE.Vector3(2.66, 0, -6.4),
    axis: 'x',
    leafDir: 1,
    width: 1.48,
    height: doorH,
    openAngle: -1.54,
    isLocked: false,
    label: '推开通往东厢房的木门',
    lockedHint: '',
  });

  // Lighting: Hanging Hexagonal Palace Lantern + Warm Stove Wall Sconce (non-shadow!)
  const kitLantern = createPalaceLanternModel();
  kitLantern.position.set(5.1, wallH, -1.3);
  ctx.scene.add(kitLantern);

  const kitLight = new THREE.PointLight(0xff743a, 7.6, 16.5, 1.28);
  kitLight.position.set(5.35, 2.74, -1.3);
  kitLight.castShadow = false;
  ctx.scene.add(kitLight);
  ctx.extraLights.push({
    light: kitLight,
    baseColor: new THREE.Color(0xff743a),
    baseIntensity: 7.6,
  });

  const kitSconce = createWallSconceLanternModel();
  kitSconce.position.set(8.05, 2.4, 1.85);
  kitSconce.rotation.y = -Math.PI / 2;
  ctx.scene.add(kitSconce);

  // 1. Centerpiece Brick Earth Stove with Twin Iron Woks (东墙大土灶台) at (7.48, 0, -1.2)
  const stove = createChineseEarthStoveModel(mats.brickMat, mats.darkWoodMat);
  stove.position.set(7.48, 0, -1.2);
  ctx.scene.add(stove);

  ctx.colliders.push({
    id: 'kitchen-stove',
    minX: 6.85,
    maxX: 8.15,
    minZ: -2.65,
    maxZ: 0.25,
    maxY: 0.9,
  });

  ctx.interactables.push({
    id: 'clue-kitchen-stove',
    type: 'clue',
    label: '查看双口大铁锅土灶',
    position: new THREE.Vector3(6.8, 1.05, -1.2),
    radius: 2.25,
    message: '灶膛里残留着暗红阴火余烬，正好可以引燃【引魂火折子】；右侧铁锅内弥漫着浓烈腥甜味……',
  });

  // V2.0 Kitchen Tool #1: 【引魂火折子】 nestled at stove firebox mouth (6.72, 0.44, -1.2) — required for East Candles!
  const tinderGroup = new THREE.Group();
  tinderGroup.position.set(6.72, 0.44, -1.2);
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x7c4e28, roughness: 0.78 })
  );
  tube.rotation.z = Math.PI / 2 - 0.18;
  const emberTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff6b24 })
  );
  emberTip.position.set(-0.1, 0.02, 0);
  const tinderHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.15, 16),
    new THREE.MeshBasicMaterial({ color: 0xff7b28, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  tinderHalo.rotation.x = -Math.PI / 2;
  tinderHalo.position.y = -0.02;
  tinderGroup.add(tube, emberTip, tinderHalo);
  ctx.scene.add(tinderGroup);

  ctx.interactables.push({
    id: 'kitchen-tinder',
    type: 'kitchen-tinder',
    label: '灶膛取【引魂火折子】（会发出铁锅声响！）',
    position: new THREE.Vector3(6.72, 0.62, -1.2),
    radius: 2.35,
    object: tinderGroup,
    collected: false,
  });

  // 2. Stacked Firewood Pile (柴火垛) beside the stove firebox (X = 7.42, Z = 1.45)
  const logMat = new THREE.MeshStandardMaterial({ color: 0x523420, roughness: 0.94 });
  const logGeo = new THREE.CylinderGeometry(0.062, 0.068, 0.82, 8);
  logGeo.rotateZ(Math.PI / 2);
  for (let row = 0; row < 4; row++) {
    const count = 6 - row;
    for (let i = 0; i < count; i++) {
      const log = new THREE.Mesh(logGeo, logMat);
      log.position.set(
        7.52 + ((row + i) % 2) * 0.03,
        0.07 + row * 0.115,
        1.05 + (row * 0.07) + i * 0.145
      );
      log.rotation.y = ((i % 3) - 1) * 0.06;
      ctx.scene.add(log);
    }
  }
  ctx.colliders.push({
    id: 'kitchen-firewood',
    minX: 7.05,
    maxX: 8.05,
    minZ: 0.92,
    maxZ: 2.05,
    maxY: 0.5,
  });

  // 3. Large Glazed Earthenware Rice Vat (大米缸) brimming with granular white rice in North-East corner (7.38, 0, -4.65)
  const vatMat = new THREE.MeshStandardMaterial({
    color: 0x3b261b,
    roughness: 0.42,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const vatProfile = [
    new THREE.Vector2(0.01, 0.01),
    new THREE.Vector2(0.32, 0.01),
    new THREE.Vector2(0.46, 0.45),
    new THREE.Vector2(0.42, 0.78),
    new THREE.Vector2(0.45, 0.85),
    new THREE.Vector2(0.39, 0.85),
  ];
  const riceVat = new THREE.Mesh(new THREE.LatheGeometry(vatProfile, 18), vatMat);
  riceVat.position.set(7.38, 0, -4.65);

  // Gently mounded pearly-white rice grains inside the earthenware vat
  const riceMat = new THREE.MeshStandardMaterial({
    map: createRiceTexture(612),
    roughness: 0.88,
    metalness: 0.02,
  });
  const riceMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.405, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
    riceMat
  );
  riceMound.scale.set(1, 0.24, 1);
  riceMound.position.set(7.38, 0.71, -4.65);

  // Small wooden rice scoop / bamboo measure (木米瓢) nestled half-buried in the rice pile
  const scoopMat = new THREE.MeshStandardMaterial({ color: 0x8e6438, roughness: 0.82, side: THREE.DoubleSide });
  const scoopGroup = new THREE.Group();
  const scoopCup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.08, 12, 1, true), scoopMat);
  const scoopBottom = new THREE.Mesh(new THREE.CircleGeometry(0.056, 12), scoopMat);
  scoopBottom.rotation.x = Math.PI / 2;
  scoopBottom.position.y = -0.04;
  const scoopHandle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.16), scoopMat);
  scoopHandle.position.set(0, 0.02, 0.11);
  scoopGroup.add(scoopCup, scoopBottom, scoopHandle);
  scoopGroup.position.set(7.31, 0.81, -4.61);
  scoopGroup.rotation.set(0.32, 0.65, -0.22);

  ctx.scene.add(riceVat, riceMound, scoopGroup);

  // V2.0 Kitchen Tool #2: 【古井辘轳摇把】 half-buried in the rice vat (ONLY visible/grabbable under Red Veil!)
  const crankGroup = new THREE.Group();
  crankGroup.position.set(7.38, 0.88, -4.65);
  const ironCrankMat = new THREE.MeshStandardMaterial({
    color: 0x7c3424,
    emissive: 0x4a0b0e,
    emissiveIntensity: 0.65,
    roughness: 0.48,
    metalness: 0.72,
  });
  const cBar1 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.28, 0.036), ironCrankMat);
  cBar1.rotation.z = 0.25;
  const cBar2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.036), ironCrankMat);
  cBar2.position.set(0.08, 0.13, 0);
  const cGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), mats.redLacquerMat);
  cGrip.position.set(0.18, 0.2, 0);
  crankGroup.add(cBar1, cBar2, cGrip);
  crankGroup.layers.set(LAYER_SPIRIT);
  crankGroup.traverse((o) => o.layers.set(LAYER_SPIRIT));
  ctx.scene.add(crankGroup);

  ctx.interactables.push({
    id: 'kitchen-crank',
    type: 'kitchen-crank',
    label: '从米缸鬼手中抢【古井辘轳摇把】',
    position: new THREE.Vector3(7.38, 0.96, -4.65),
    radius: 2.35,
    requiresVeil: true,
    object: crankGroup,
    collected: false,
  });

  ctx.colliders.push({
    id: 'kitchen-water-vat',
    minX: 6.88,
    maxX: 7.88,
    minZ: -5.15,
    maxZ: -4.15,
    maxY: 0.85,
  });

  // 4. Heavy Wooden Kitchen Chopping Table (案桌) + Round Tree-Stump Chopping Block & Iron Cleaver!
  ctx.addBox(1.05, 0.82, 1.85, mats.darkWoodMat, 4.75, 0.41, -1.65, {
    colliderId: 'kitchen-chopping-table',
  });
  // Thick round wooden chopping block (圆木墩砧板)
  const blockMat = new THREE.MeshStandardMaterial({ color: 0x8a613c, roughness: 0.88 });
  const chopBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.12, 16), blockMat);
  chopBlock.position.set(4.78, 0.88, -1.45);
  // Eerie Chinese Iron Cleaver (菜刀) planted at an angle into the chopping block!
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x7e878c, roughness: 0.3, metalness: 0.86 });
  const cleaverGroup = new THREE.Group();
  cleaverGroup.position.set(4.78, 0.99, -1.42);
  cleaverGroup.rotation.set(0.28, 0.4, -0.35);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.11, 0.21), bladeMat);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.12, 8), mats.darkWoodMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0.025, 0.155);
  cleaverGroup.add(blade, handle);

  // Stacked ceramic bowls on the chopping table
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0xc8c0b4, roughness: 0.45 });
  for (const [bx, bz, by] of [
    [4.62, -2.18, 0.86],
    [4.62, -2.18, 0.91],
    [4.9, -2.05, 0.86],
  ]) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.045, 0.055, 12), bowlMat);
    bowl.position.set(bx, by, bz);
    ctx.scene.add(bowl);
  }
  ctx.scene.add(chopBlock, cleaverGroup);

  // 5. Wooden Pantry Cupboard & Ceramic Jars against South-East Wall (7.52, 0, 2.85)
  ctx.addBox(0.68, 1.85, 1.45, mats.darkWoodMat, 7.58, 0.925, 2.85, {
    colliderId: 'kitchen-pantry-rack',
  });
  const jarMat = new THREE.MeshStandardMaterial({ color: 0x4a3122, roughness: 0.48 });
  for (const jz of [2.45, 2.85, 3.25]) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.13, 0.28, 12), jarMat);
    jar.position.set(7.55, 1.99, jz);
    ctx.scene.add(jar);
  }

  // 6. Hideable Antique Carved Wooden Wardrobe in Kitchen (against South wall, facing -Z!)
  createSlattedWardrobe(ctx, mats, {
    id: 'kitchen-wardrobe',
    name: '灶房老木衣柜',
    cx: 4.95,
    cz: 3.12,
    facing: '-z',
  });

  // 7. Layer-1 Blood Clue on Kitchen West Wall (north of doorway)
  const kitchenClueTex = createBloodClueTexture(['灶冷无烟', '莫掀锅盖'], { seed: 773 });
  const kitchenClue = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.95),
    new THREE.MeshBasicMaterial({
      map: kitchenClueTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  kitchenClue.position.set(2.14, 1.82, -4.45);
  kitchenClue.rotation.y = Math.PI / 2;
  kitchenClue.layers.set(LAYER_SPIRIT);
  ctx.scene.add(kitchenClue);
  ctx.spiritPulseMeshes.push(kitchenClue);

  return {
    ...parlorHandles,
    parlorSequence: ['banquet', 'tea', 'console'],
    tinderGroup,
    crankGroup,
  };
}
