import * as THREE from 'three';
import { DoorId, LAYER_SPIRIT } from '../types';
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

/**
 * Builds a ransacked, chaotic Chinese Wedding Reception / Guest Parlor (凌乱喜宴会客厅)
 * inside the open West Hall merged directly with the Main Corridor!
 */
function buildChaoticGuestParlor(ctx: WingBuildContext, mats: WingMaterials): void {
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

  // 1. Main Banquet Eight-Immortal Table (歪斜主宾八仙桌 + 喜宴残席) at (-4.9, 0, -2.5)
  const mainTable = createEightImmortalTable(parlorWoodMat);
  mainTable.position.set(-4.9, 0, -2.5);
  mainTable.rotation.y = 0.16; // Slightly shoved askew during panic!

  // Crooked red embroidered runner draped askew across the banquet table
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.46),
    new THREE.MeshStandardMaterial({ map: createAltarClothTexture(), roughness: 0.78, side: THREE.DoubleSide })
  );
  cloth.rotation.x = -Math.PI / 2;
  cloth.rotation.z = 0.18;
  cloth.position.set(0.06, 0.848, 0.08);
  mainTable.add(cloth);

  // Cluttered spilled feast dishes: knocked-over wine jugs, scattered bowls, cups, chopsticks & crooked candle!
  const jug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.18, 10), redWineMat);
  jug1.position.set(-0.22, 0.89, 0.12);
  jug1.rotation.set(Math.PI / 2, 0.4, 0.65); // Knocked sideways!
  const jug2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.18, 10), redWineMat);
  jug2.position.set(0.32, 0.93, -0.24);
  // Dark spilled wine puddle near knocked jug
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 14),
    new THREE.MeshStandardMaterial({ color: 0x2a0406, roughness: 0.18, metalness: 0.3 })
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-0.14, 0.85, 0.24);
  mainTable.add(jug1, jug2, puddle);

  // Scattered bowls & cups (some upright, some overturned!)
  const bowlGeo = new THREE.CylinderGeometry(0.075, 0.04, 0.05, 12);
  for (const [bx, bz, flipped] of [
    [-0.38, -0.32, false],
    [0.18, 0.34, true],
    [0.44, 0.05, false],
    [-0.08, -0.42, true],
    [-0.45, 0.28, false],
  ] as [number, number, boolean][]) {
    const bowl = new THREE.Mesh(bowlGeo, porcelainMat);
    bowl.position.set(bx, 0.868, bz);
    if (flipped) bowl.rotation.x = Math.PI;
    mainTable.add(bowl);
  }

  // Scattered chopsticks & tilted red candle
  for (let c = 0; c < 6; c++) {
    const chop = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.24, 5), mats.darkWoodMat);
    chop.rotation.set(Math.PI / 2, 0, (c * 1.1) % Math.PI);
    chop.position.set(-0.3 + c * 0.12, 0.85, -0.18 + ((c * 19) % 5) * 0.1);
    mainTable.add(chop);
  }
  const crookedCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.22, 8), redWineMat);
  crookedCandle.position.set(0.05, 0.93, -0.04);
  crookedCandle.rotation.set(0.35, 0, -0.25);
  mainTable.add(crookedCandle);

  ctx.scene.add(mainTable);
  ctx.colliders.push({
    id: 'parlor-main-table',
    minX: -5.65,
    maxX: -4.15,
    minZ: -3.25,
    maxZ: -1.75,
    maxY: 0.84,
  });

  // 2. Chaotic Taishi Chairs around Main Banquet Table (some shoved back, one TOPPLED FLAT on its side!)
  const chairSpecs: { x: number; z: number; rotY: number; toppled?: boolean }[] = [
    { x: -4.8, z: -3.85, rotY: 0.42 }, // Shoved back north
    { x: -3.55, z: -2.2, rotY: -1.15, toppled: true }, // Knocked sideways onto the floor!
    { x: -5.25, z: -1.15, rotY: 2.72 }, // Pushed askew south
    { x: -6.15, z: -2.85, rotY: 1.92 }, // Angled west
  ];
  chairSpecs.forEach((cs, idx) => {
    const ch = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
    if (cs.toppled) {
      // Toppled flat onto its side!
      ch.position.set(cs.x, 0.27, cs.z);
      ch.rotation.set(0, cs.rotY, Math.PI / 2);
    } else {
      ch.position.set(cs.x, 0, cs.z);
      ch.rotation.y = cs.rotY;
    }
    ctx.scene.add(ch);
    ctx.colliders.push({
      id: `parlor-chair-${idx}`,
      minX: cs.x - 0.34,
      maxX: cs.x + 0.34,
      minZ: cs.z - 0.34,
      maxZ: cs.z + 0.34,
      maxY: cs.toppled ? 0.42 : 0.5,
    });
  });

  // 3. Front Reception Tea Table + Pair of Taishi Chairs (1 upright, 1 toppled!) at (-5.2, 0, +1.55)
  const teaTable = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.68), parlorWoodMat);
  teaTable.position.set(-5.2, 0.28, 1.55);
  teaTable.rotation.y = -0.18;
  // Spilled teacup & teapot on tea table
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), blueVaseMat);
  teapot.scale.set(1, 0.78, 1);
  teapot.position.set(-5.05, 0.62, 1.48);
  const spilledCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.025, 0.048, 10), porcelainMat);
  spilledCup.position.set(-5.42, 0.59, 1.66);
  spilledCup.rotation.z = Math.PI / 2;
  ctx.scene.add(teaTable, teapot, spilledCup);
  ctx.colliders.push({
    id: 'parlor-tea-table',
    minX: -5.7,
    maxX: -4.7,
    minZ: 1.15,
    maxZ: 1.95,
    maxY: 0.56,
  });

  const teaChairL = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
  teaChairL.position.set(-6.35, 0, 1.65);
  teaChairL.rotation.y = 1.32;
  const teaChairR = createTaishiChairModel(parlorWoodMat, mats.redLacquerMat);
  teaChairR.position.set(-4.05, 0.27, 1.85);
  teaChairR.rotation.set(Math.PI / 2, -0.5, 0.35); // Toppled backward onto floor!
  ctx.scene.add(teaChairL, teaChairR);

  // 4. Long Reception Console Table (西墙条案), Crooked Wall Scroll & Toppled Shattered Vase!
  ctx.addBox(0.62, 0.88, 2.55, parlorWoodMat, -7.65, 0.44, -2.5, {
    colliderId: 'parlor-console-table',
  });
  // Crooked Chinese ink landscape hanging scroll above console table (倾斜中堂字画!)
  const scrollArt = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.58),
    new THREE.MeshStandardMaterial({ map: createHangingScrollArtTexture(), roughness: 0.82 })
  );
  scrollArt.rotation.y = Math.PI / 2;
  scrollArt.rotation.x = 0.14; // Noticeably crooked as if knocked askew!
  scrollArt.position.set(-8.04, 2.02, -2.5);
  ctx.scene.add(scrollArt);

  // Crooked antique couplets flanking the scroll
  const pCoup1 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 1.35),
    new THREE.MeshStandardMaterial({ map: createCoupletTexture('高朋满座贺良宵'), roughness: 0.82 })
  );
  pCoup1.rotation.y = Math.PI / 2;
  pCoup1.rotation.x = -0.06;
  pCoup1.position.set(-8.04, 1.98, -3.55);
  const pCoup2 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 1.35),
    new THREE.MeshStandardMaterial({ map: createCoupletTexture('红烛摇风醉故人'), roughness: 0.82 })
  );
  pCoup2.rotation.y = Math.PI / 2;
  pCoup2.rotation.x = 0.09;
  pCoup2.position.set(-8.04, 1.92, -1.45);
  ctx.scene.add(pCoup1, pCoup2);

  // Toppled blue-and-white porcelain vase on console + shattered ceramic shards on floor below!
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.36, 12), blueVaseMat);
  vase.position.set(-7.58, 0.99, -1.75);
  vase.rotation.set(0.35, 0.4, Math.PI / 2);
  ctx.scene.add(vase);

  for (let s = 0; s < 14; s++) {
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(0.04 + (s % 3) * 0.015, 0.014, 3),
      s % 2 === 0 ? blueVaseMat : porcelainMat
    );
    shard.position.set(
      -6.95 + Math.sin(s * 2.7) * 0.42,
      0.01,
      -1.7 + Math.cos(s * 3.1) * 0.48
    );
    shard.rotation.y = s * 0.9;
    ctx.scene.add(shard);
  }

  // 5. Knocked-Askew Wooden Bench & Leaning Half-Toppled Vintage Screen in North-West Corner
  const bench = new THREE.Group();
  bench.position.set(-3.45, 0, -5.85);
  bench.rotation.y = -0.52;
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
    minX: -4.05,
    maxX: -2.85,
    minZ: -6.35,
    maxZ: -5.35,
    maxY: 0.48,
  });

  // Leaning wooden divider panel tucked into far NW corner (-7.55, 0, -7.8)
  const fallenPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 1.32), parlorWoodMat);
  fallenPanel.position.set(-7.62, 0.94, -7.65);
  fallenPanel.rotation.set(0.08, 0.42, -0.22);
  ctx.scene.add(fallenPanel);

  // 6. Hideable Antique Carved Wardrobe against West Wing South Wall (-6.15, 0, -8.12, facing +Z!)
  createSlattedWardrobe(ctx, mats, {
    id: 'parlor-wardrobe',
    name: '会客厅老木衣柜',
    cx: -6.15,
    cz: -8.12,
    facing: '+z',
  });

  // 7. Messy Floor Clutter: Scattered Joss Paper, Torn Crimson Silk Ribbons, Rolled Wine Bottles & Bowls!
  const paperGeo = new THREE.PlaneGeometry(0.16, 0.2);
  for (let i = 0; i < 34; i++) {
    const px = -7.5 + ((i * 1.73) % 5.1);
    const pz = -7.2 + ((i * 2.91) % 10.2);
    const slip = new THREE.Mesh(paperGeo, i % 4 === 0 ? silkScrapMat : paperYellowMat);
    slip.rotation.x = -Math.PI / 2;
    slip.rotation.z = (i * 1.37) % (Math.PI * 2);
    slip.position.set(px, 0.012 + (i % 3) * 0.002, pz);
    ctx.scene.add(slip);
  }

  // Scattered overturned bowls & rolled wine bottles across the parlor floor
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
      ctx.scene.add(bot);
    } else {
      const bw = new THREE.Mesh(bowlGeo, porcelainMat);
      bw.position.set(fx, 0.03, fz);
      bw.rotation.set(Math.PI * 0.85, fz, 0.2);
      ctx.scene.add(bw);
    }
  }

  // Interactive narrative clue on the ransacked banquet table
  ctx.interactables.push({
    id: 'clue-parlor-feast',
    type: 'clue',
    label: '查看凌乱喜宴残席',
    position: new THREE.Vector3(-4.9, 0.95, -2.5),
    radius: 2.3,
    message: '满地碎瓷、倒地的太师椅与打翻的喜酒……当年宾客似乎在拜堂那一刻仓皇四散而逃。',
  });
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
): void {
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

  // Two traditional hanging hexagonal palace lanterns illuminating the spacious merged West Parlor (non-shadow!)
  for (const lz of [-5.2, 0.4]) {
    const hallLantern = createPalaceLanternModel();
    hallLantern.position.set(-5.0, wallH, lz);
    ctx.scene.add(hallLantern);

    const hallLight = new THREE.PointLight(0xff6b38, 5.8, 14.5, 1.35);
    hallLight.position.set(-5.0, 2.72, lz);
    hallLight.castShadow = false;
    ctx.scene.add(hallLight);
    ctx.extraLights.push({
      light: hallLight,
      baseColor: new THREE.Color(0xff6b38),
      baseIntensity: 5.8,
    });
  }

  // Furnish the open merged West Hall as a chaotic ransacked Chinese Wedding Guest Parlor (凌乱喜宴会客厅)!
  buildChaoticGuestParlor(ctx, mats);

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

  const kitLight = new THREE.PointLight(0xff743a, 6.4, 15.0, 1.32);
  kitLight.position.set(5.1, 2.74, -1.3);
  kitLight.castShadow = false;
  ctx.scene.add(kitLight);
  ctx.extraLights.push({
    light: kitLight,
    baseColor: new THREE.Color(0xff743a),
    baseIntensity: 6.4,
  });

  const kitSconce = createWallSconceLanternModel();
  kitSconce.position.set(8.05, 2.4, 1.85);
  kitSconce.rotation.y = -Math.PI / 2;
  ctx.scene.add(kitSconce);

  const stoveGlow = new THREE.PointLight(0xff5a22, 2.8, 6.5, 1.5);
  stoveGlow.position.set(6.5, 0.85, -1.2);
  stoveGlow.castShadow = false;
  ctx.scene.add(stoveGlow);
  ctx.extraLights.push({
    light: stoveGlow,
    baseColor: new THREE.Color(0xff5a22),
    baseIntensity: 2.8,
  });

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
    message: '灶膛里残留着暗红余烬，右侧木锅盖微微掀开，铁锅内弥漫出一股浓烈的铁锈与腥甜味……',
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
}
