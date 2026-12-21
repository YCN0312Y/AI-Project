import * as THREE from 'three';
import {
  AABB,
  CandleSlot,
  DoorId,
  HidingSpot,
  Interactable,
  LAYER_SPIRIT,
  WingDoorState,
} from '../types';
import {
  createAltarClothTexture,
  createBloodClueTexture,
  createPlaqueTexture,
} from '../textures/proceduralTextures';
import {
  createAncientWellModel,
  createCanopyBedModel,
  createDressingVanityModel,
  createPalaceLanternModel,
  createWallSconceLanternModel,
} from './MansionPropsModels';
import { createPaperEffigyModel } from './PaperEffigyModel';
import {
  createEmbroideredBridalShoePairModel,
  createExorcismSealModel,
  createMarriageScrollModel,
} from './RelicModels';
import { createAntiqueWardrobeModel } from './WardrobeModel';

export interface WingMaterials {
  floorWoodMat: THREE.Material;
  darkWoodMat: THREE.Material;
  redLacquerMat: THREE.Material;
  brickMat: THREE.Material;
  plasterMat: THREE.Material;
  stoneMat: THREE.Material;
  brassMat: THREE.Material;
}

export interface WingBuildContext {
  scene: THREE.Scene;
  /** Neat, tidy props visible ONLY in the fake unveiled illusion (hidden under Red Veil or after 3/3 reveal) */
  illusionGroup: THREE.Group;
  /** Chaotic, ransacked, messy props visible ONLY in the true reality (under Red Veil or permanently after 3/3 reveal) */
  realityChaosGroup: THREE.Group;
  colliders: AABB[];
  interactables: Interactable[];
  wallOccluders: THREE.Object3D[];
  hidingSpots: HidingSpot[];
  wingDoors: Map<DoorId, WingDoorState>;
  extraLights: { light: THREE.PointLight; baseColor: THREE.Color; baseIntensity: number }[];
  spiritRelicVisuals: { obj: THREE.Object3D; baseY: number; phase: number }[];
  spiritPulseMeshes: THREE.Mesh[];
  addBox: (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    opts?: {
      castShadow?: boolean;
      receiveShadow?: boolean;
      colliderId?: string;
      colliderMaxY?: number;
      occluder?: boolean;
    }
  ) => THREE.Mesh;
}

export interface ShoePuzzleVisual {
  shoeGroup: THREE.Group;
  bloodAura: THREE.Group;
  smokePuff: THREE.Mesh;
  smokeTimer: number;
}

export interface V13PuzzleHandles {
  shoes: ShoePuzzleVisual[];
  trueShoeIndex: number;
  candleFlames: Record<CandleSlot, THREE.Mesh>;
  candleSequence: CandleSlot[];
  candleMnemonicMesh: THREE.Mesh;
  eastScrollGroup: THREE.Group;
  eastScrollInteractable: Interactable;
  eastAltarGlow: THREE.Mesh;
  backyardSealGroup: THREE.Group;
  wellSealInteractable: Interactable;
  wellWinchInteractable: Interactable;
  wellBucketGroup: THREE.Group;
  wellCrankMesh: THREE.Group;
  backyardIncenseFlame: THREE.Mesh;
  westMirrorClueInteractable: Interactable;
}

export const CANDLE_MNEMONICS: { order: CandleSlot[]; lines: string[]; hint: string }[] = [
  {
    order: ['left', 'right', 'center'],
    lines: ['先敬西烛', '再敬东烛', '末敬中堂'],
    hint: '先敬西烛（左），再敬东烛（右），末敬中堂（中）',
  },
  {
    order: ['center', 'left', 'right'],
    lines: ['先敬中堂', '再敬西烛', '末敬东烛'],
    hint: '先敬中堂（中），再敬西烛（左），末敬东烛（右）',
  },
  {
    order: ['right', 'center', 'left'],
    lines: ['先敬东烛', '再敬中堂', '末敬西烛'],
    hint: '先敬东烛（右），再敬中堂（中），末敬西烛（左）',
  },
];

function setSpiritLayerRecursive(obj: THREE.Object3D): void {
  obj.layers.set(LAYER_SPIRIT);
  obj.traverse((c) => c.layers.set(LAYER_SPIRIT));
}

export function scalePlaneUVs(geo: THREE.PlaneGeometry, w: number, h: number, tileSize: number): void {
  const uv = geo.attributes.uv;
  const sx = w / tileSize;
  const sy = h / tileSize;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  }
  uv.needsUpdate = true;
}

/**
 * Builds the ornate antique Chinese carved wooden hiding wardrobe (藏匿老木柜)
 * matching the 4-view reference design sheet.
 */
export function buildVisibleWardrobeMesh(): {
  group: THREE.Group;
  doorPivotLeft: THREE.Group;
  doorPivotRight: THREE.Group;
  bloodMarks: THREE.Mesh[];
} {
  return createAntiqueWardrobeModel();
}

export function createSlattedWardrobe(
  ctx: WingBuildContext,
  mats: WingMaterials,
  params: {
    id: string;
    name: string;
    cx: number;
    cz: number;
    facing: '+x' | '-x' | '+z' | '-z';
    interactRadius?: number;
  }
): void {
  void mats;
  const depth = 0.92;
  const width = 1.36;

  const { group, doorPivotLeft, doorPivotRight, bloodMarks } = buildVisibleWardrobeMesh();
  group.position.set(params.cx, 0, params.cz);

  // Local wardrobe model faces -X (matching main corridor wardrobe). Rotate whole group to target facing!
  const rotY =
    params.facing === '-x'
      ? 0
      : params.facing === '+x'
        ? Math.PI
        : params.facing === '+z'
          ? Math.PI / 2
          : -Math.PI / 2;
  group.rotation.y = rotY;
  ctx.scene.add(group);

  // World-space collider & anchor vectors from facing direction
  const isFacingX = params.facing === '+x' || params.facing === '-x';
  const halfX = (isFacingX ? depth : width) / 2;
  const halfZ = (isFacingX ? width : depth) / 2;
  ctx.colliders.push({
    id: `collider-${params.id}`,
    minX: params.cx - halfX,
    maxX: params.cx + halfX,
    minZ: params.cz - halfZ,
    maxZ: params.cz + halfZ,
  });

  const dirVec =
    params.facing === '+x'
      ? new THREE.Vector3(1, 0, 0)
      : params.facing === '-x'
        ? new THREE.Vector3(-1, 0, 0)
        : params.facing === '+z'
          ? new THREE.Vector3(0, 0, 1)
          : new THREE.Vector3(0, 0, -1);

  const lookYaw =
    params.facing === '+x'
      ? -Math.PI / 2
      : params.facing === '-x'
        ? Math.PI / 2
        : params.facing === '+z'
          ? Math.PI
          : 0;

  const insidePos = new THREE.Vector3(
    params.cx - dirVec.x * 0.05,
    1.48,
    params.cz - dirVec.z * 0.05
  );
  const outsidePos = new THREE.Vector3(
    params.cx + dirVec.x * (depth / 2 + 0.62),
    1.62,
    params.cz + dirVec.z * (depth / 2 + 0.62)
  );
  const interactPos = new THREE.Vector3(
    params.cx + dirVec.x * (depth / 2 + 0.1),
    1.35,
    params.cz + dirVec.z * (depth / 2 + 0.1)
  );

  ctx.hidingSpots.push({
    id: params.id,
    name: params.name,
    insidePos,
    outsidePos,
    lookYaw,
    maxYawDelta: 0.64,
    isInside: false,
    peekHint: `你躲进了${params.name}，透过百叶门缝向外张望……鬼新娘靠近时请按住【屏息】！`,
    doorPivotLeft,
    doorPivotRight,
    doorOpenAmount: 0,
    rattleAmount: 0,
    bloodMarks,
  });

  ctx.interactables.push({
    id: `hide-${params.id}`,
    type: 'hide',
    hideSpotId: params.id,
    label: `躲进${params.name}`,
    position: interactPos,
    radius: params.interactRadius ?? 2.2,
    object: group,
  });
}

export function createWingDoor(
  ctx: WingBuildContext,
  mats: WingMaterials,
  params: {
    id: DoorId;
    pivotPos: THREE.Vector3;
    axis: 'x' | 'z';
    leafDir: 1 | -1;
    width: number;
    height: number;
    openAngle: number;
    isLocked: boolean;
    label: string;
    lockedHint: string;
  }
): void {
  const pivot = new THREE.Group();
  pivot.position.copy(params.pivotPos);

  const thick = 0.09;
  const leafGeo =
    params.axis === 'z'
      ? new THREE.BoxGeometry(thick, params.height, params.width)
      : new THREE.BoxGeometry(params.width, params.height, thick);

  const leaf = new THREE.Mesh(leafGeo, mats.redLacquerMat);
  if (params.axis === 'z') {
    leaf.position.set(0, params.height / 2, params.leafDir * (params.width / 2));
  } else {
    leaf.position.set(params.leafDir * (params.width / 2), params.height / 2, 0);
  }
  leaf.receiveShadow = true;
  pivot.add(leaf);

  // Brass door ring on both sides
  const ringGeo = new THREE.TorusGeometry(0.055, 0.012, 6, 14);
  const ringA = new THREE.Mesh(ringGeo, mats.brassMat);
  const ringB = new THREE.Mesh(ringGeo, mats.brassMat);
  if (params.axis === 'z') {
    ringA.rotation.y = Math.PI / 2;
    ringB.rotation.y = Math.PI / 2;
    ringA.position.set(0.06, 1.25, params.leafDir * (params.width * 0.78));
    ringB.position.set(-0.06, 1.25, params.leafDir * (params.width * 0.78));
  } else {
    ringA.position.set(params.leafDir * (params.width * 0.78), 1.25, 0.06);
    ringB.position.set(params.leafDir * (params.width * 0.78), 1.25, -0.06);
  }
  pivot.add(ringA, ringB);
  ctx.scene.add(pivot);

  // Door collider (disabled when door is opened)
  const center = params.pivotPos.clone();
  if (params.axis === 'z') {
    center.z += params.leafDir * (params.width / 2);
  } else {
    center.x += params.leafDir * (params.width / 2);
  }

  const collider: AABB =
    params.axis === 'z'
      ? {
          id: `door-${params.id}`,
          minX: center.x - 0.14,
          maxX: center.x + 0.14,
          minZ: center.z - params.width / 2,
          maxZ: center.z + params.width / 2,
          disabled: false,
        }
      : {
          id: `door-${params.id}`,
          minX: center.x - params.width / 2,
          maxX: center.x + params.width / 2,
          minZ: center.z - 0.14,
          maxZ: center.z + 0.14,
          disabled: false,
        };
  ctx.colliders.push(collider);

  ctx.wingDoors.set(params.id, {
    id: params.id,
    pivot,
    leafMesh: leaf,
    collider,
    isLocked: params.isLocked,
    isOpen: false,
    openAngle: params.openAngle,
    lockedHint: params.lockedHint,
  });

  ctx.interactables.push({
    id: `door-interact-${params.id}`,
    type: 'wing-door',
    doorId: params.id,
    label: params.label,
    position: new THREE.Vector3(center.x, 1.32, center.z),
    radius: 2.05,
  });
}

/**
 * Builds the entire V1.3 Loop-Shaped Expansion:
 * - West Wing (闺房: canopy bed hiding spot, vanity mirror, 3 true/fake shoes puzzle, back side-door)
 * - East Wing (纸扎偏厅: 2 paper effigies, folding screen hiding spot, 3-candle altar puzzle + blood mnemonic, back door)
 * - Backyard Dark Corridor (后院暗廊: dry well, stone pedestal + Relic 3/3 破煞喜印, connecting both wings!)
 */
export function buildMansionWings(
  ctx: WingBuildContext,
  mats: WingMaterials
): V13PuzzleHandles {
  const wallH = 3.5;
  const doorH = 2.45;

  // =========================================================================
  // 1. WEST WING — 闺房 (x ∈ [-8.2, -1.85], z ∈ [-15.8, -8.8])
  // =========================================================================
  const westW = 6.35;
  const westD = 7.0;
  const westCX = -5.025;
  const westCZ = -12.3;

  const westFloorGeo = new THREE.PlaneGeometry(westW, westD);
  scalePlaneUVs(westFloorGeo, westW, westD, 2.0);
  const westFloor = new THREE.Mesh(westFloorGeo, mats.floorWoodMat);
  westFloor.rotation.x = -Math.PI / 2;
  westFloor.position.set(westCX, 0, westCZ);
  westFloor.receiveShadow = true;
  ctx.scene.add(westFloor);

  const westCeilGeo = new THREE.PlaneGeometry(westW, westD);
  scalePlaneUVs(westCeilGeo, westW, westD, 1.6);
  const westCeil = new THREE.Mesh(westCeilGeo, mats.darkWoodMat);
  westCeil.rotation.x = Math.PI / 2;
  westCeil.position.set(westCX, wallH, westCZ);
  ctx.scene.add(westCeil);

  // West outer wall (x = -8.2), South wall (z = -8.8 — flush into corridor wall at x = -1.97!)
  ctx.addBox(0.24, wallH, westD + 0.24, mats.plasterMat, -8.2, wallH / 2, westCZ, {
    colliderId: 'west-wall-outer',
    occluder: true,
  });
  ctx.addBox(6.23, wallH, 0.24, mats.plasterMat, -5.085, wallH / 2, -8.8, {
    colliderId: 'west-wall-south',
    occluder: true,
  });
  // Dual-face exterior/interior wall facing Backyard (-Z = exterior bluestone brick; +Z = interior plaster!)
  const rearWallDualMats = [
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
    mats.brickMat,
    mats.plasterMat, // +Z inside West/East Wing
    mats.brickMat,   // -Z outside in Backyard!
  ];

  // West North wall (z = -15.8) split around back side-door x ∈ [-5.75, -4.25],
  // right segment meets corridor left wall flush at x = -1.97 (zero vertical gap!)
  ctx.addBox(2.45, wallH, 0.26, rearWallDualMats, -6.975, wallH / 2, -15.8, {
    colliderId: 'west-wall-north-l',
    occluder: true,
  });
  ctx.addBox(2.28, wallH, 0.26, rearWallDualMats, -3.11, wallH / 2, -15.8, {
    colliderId: 'west-wall-north-r',
    occluder: true,
  });
  ctx.addBox(1.5, wallH - doorH, 0.26, rearWallDualMats, -5.0, doorH + (wallH - doorH) / 2, -15.8, {
    occluder: true,
  });
  // Full timber & red-lacquer doorframe around West Wing -> Backyard side door
  ctx.addBox(0.1, doorH, 0.3, mats.darkWoodMat, -5.75, doorH / 2, -15.8);
  ctx.addBox(0.1, doorH, 0.3, mats.darkWoodMat, -4.25, doorH / 2, -15.8);
  ctx.addBox(1.68, 0.12, 0.32, mats.redLacquerMat, -5.0, doorH + 0.04, -15.8);

  // Main corridor -> West Wing door (x = -1.9, z ∈ [-11.95, -10.45], locked by 红绳铜钥匙!)
  createWingDoor(ctx, mats, {
    id: 'west-door',
    pivotPos: new THREE.Vector3(-1.92, 0, -11.95),
    axis: 'z',
    leafDir: 1,
    width: 1.48,
    height: doorH,
    openAngle: 1.54, // Swings cleanly ~88° inward into West Wing (-X)
    isLocked: true,
    label: '开启西厢房木门',
    lockedHint: '西厢房木门落了铜锁，先在主长廊前半段披红盖头找【红绳铜钥匙】吧。',
  });

  // West Wing -> Backyard side door (z = -15.8, x ∈ [-5.75, -4.25], latched from backyard!)
  createWingDoor(ctx, mats, {
    id: 'west-back-door',
    pivotPos: new THREE.Vector3(-5.74, 0, -15.8),
    axis: 'x',
    leafDir: 1,
    width: 1.48,
    height: doorH,
    openAngle: 1.54,
    isLocked: true,
    label: '推开西厢房后侧门',
    lockedHint: '后侧门从后院里面插上了木闩，需先从东厢房绕进后院取得喜印才能打通。',
  });

  // West Wing Traditional Hanging Hexagonal Palace Lantern + Warm Boudoir Wall Sconce (non-shadow!)
  const westLantern = createPalaceLanternModel();
  westLantern.position.set(-4.85, wallH, -12.0);
  ctx.scene.add(westLantern);

  const westLight = new THREE.PointLight(0xff6b38, 7.6, 16.5, 1.28);
  westLight.position.set(-4.85, 2.72, -11.6);
  westLight.castShadow = false;
  ctx.scene.add(westLight);
  ctx.extraLights.push({
    light: westLight,
    baseColor: new THREE.Color(0xff6b38),
    baseIntensity: 7.6,
  });

  // Wall-mounted antique bracket lantern near West Wing vanity & south wall (emissive glow, no redundant PointLight)
  const westSconce = createWallSconceLanternModel();
  westSconce.position.set(-2.95, 2.38, -8.94);
  westSconce.rotation.y = Math.PI; // Faces -Z into room
  ctx.scene.add(westSconce);

  // 03. Carved Thousand-Craft Wedding Canopy Bed (喜房千工床 — Hiding Spot #2: west-bed!)
  const bedCX = -6.95;
  const bedCZ = -11.4;
  const canopyBed = createCanopyBedModel();
  canopyBed.position.set(bedCX, 0, bedCZ);
  ctx.scene.add(canopyBed);
  ctx.colliders.push({
    id: 'west-bed-body',
    minX: bedCX - 1.04,
    maxX: bedCX + 1.04,
    minZ: bedCZ - 1.16,
    maxZ: bedCZ + 1.16,
    maxY: 0.56,
  });

  ctx.hidingSpots.push({
    id: 'west-bed',
    name: '雕花床底',
    insidePos: new THREE.Vector3(-6.75, 0.56, -11.4),
    outsidePos: new THREE.Vector3(-5.2, 1.62, -11.4),
    lookYaw: -Math.PI / 2, // Facing +X toward West Wing room & doorway
    maxYawDelta: 0.72,
    isInside: false,
    peekHint: '你钻进了雕花木床底，透过暗红床幔向外观察……鬼新娘靠近时请按住【屏息】！',
    doorOpenAmount: 0,
  });
  ctx.interactables.push({
    id: 'hide-west-bed',
    type: 'hide',
    hideSpotId: 'west-bed',
    label: '躲进雕花床底',
    position: new THREE.Vector3(-5.85, 0.75, -11.4),
    radius: 2.15,
  });

  // Hideable Slatted Wooden Wardrobe in West Wing (against west wall north of bed, facing +X)
  createSlattedWardrobe(ctx, mats, {
    id: 'west-wardrobe',
    name: '西厢房木衣柜',
    cx: -7.58,
    cz: -14.25,
    facing: '+x',
  });

  // Wooden footstool beside bed (for Shoe 0, jumpable!)
  ctx.addBox(0.45, 0.36, 0.68, mats.darkWoodMat, -5.52, 0.18, -11.4, {
    colliderId: 'west-footstool',
  });

  // 02. Ornate Carved Rosewood Stepped Vanity & Oval Brass Mirror (闺房梳妆台, for Shoe 1)
  const vanity = createDressingVanityModel(mats.brassMat);
  vanity.position.set(-4.7, 0, -9.2);
  ctx.scene.add(vanity);

  const westMirrorClueInteractable: Interactable = {
    id: 'west-mirror-clue',
    type: 'clue',
    label: '照铜镜辨真鞋方位',
    position: new THREE.Vector3(-4.7, 1.24, -9.15),
    radius: 2.1,
    requiresVeil: true,
    message: '铜镜中的血泪鬼影缓缓抬手，指向了西厢房的一处角落……',
  };
  ctx.interactables.push(westMirrorClueInteractable);
  ctx.colliders.push({
    id: 'west-vanity',
    minX: -4.7 - 0.78,
    maxX: -4.7 + 0.78,
    minZ: -9.2 - 0.3,
    maxZ: -9.2 + 0.3,
    maxY: 0.84,
  });

  // Carved side chest near north-east corner of West Wing (for Shoe 2)
  ctx.addBox(0.86, 0.56, 0.62, mats.redLacquerMat, -3.0, 0.28, -14.4, {
    colliderId: 'west-chest',
  });

  // Blood hint on West Wing south-west wall (Layer 1) explaining the 3-shoes puzzle!
  const westClueTex = createBloodClueTexture(['三双绣鞋', '唯沾血者真'], { seed: 711 });
  const westClueMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.95),
    new THREE.MeshBasicMaterial({
      map: westClueTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  westClueMesh.position.set(-8.04, 1.85, -14.0);
  westClueMesh.rotation.y = Math.PI / 2;
  westClueMesh.layers.set(LAYER_SPIRIT);
  ctx.scene.add(westClueMesh);
  ctx.spiritPulseMeshes.push(westClueMesh);

  // Build 3 identical sculpted pairs of Traditional Chinese Embroidered Bridal Shoes (only 1 true pair emits blood-mist on Layer 1!)
  const shoeCoords: [number, number, number, string][] = [
    [-5.52, 0.365, -11.4, '床脚凳上的红绣鞋'],
    [-4.7, 0.845, -9.24, '梳妆台上的红绣鞋'],
    [-3.0, 0.565, -14.4, '红木箱上的红绣鞋'],
  ];

  const bloodAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff1e2a,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x0d0b0e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shoes: ShoePuzzleVisual[] = [];
  shoeCoords.forEach(([sx, sy, sz, shoeName], idx) => {
    const shoeGroup = createEmbroideredBridalShoePairModel();
    shoeGroup.position.set(sx, sy, sz);

    // Spirit-layer blood-mist aura (visible ONLY on true shoe & ONLY under Red Veil Layer 1!)
    const bloodAura = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.2, 24), bloodAuraMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.008;
    // Delicate curling crimson spirit wisps rising from the true blood-stained bridal shoes
    for (let wIdx = 0; wIdx < 3; wIdx++) {
      const ang = (wIdx / 3) * Math.PI * 2;
      const wCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(Math.cos(ang) * 0.09, 0.03, Math.sin(ang) * 0.09),
        new THREE.Vector3(Math.cos(ang + 0.6) * 0.13, 0.16, Math.sin(ang + 0.6) * 0.13),
        new THREE.Vector3(Math.cos(ang + 1.2) * 0.05, 0.28, Math.sin(ang + 1.2) * 0.05)
      );
      const wisp = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 10, 0.006, 6, false), bloodAuraMat);
      bloodAura.add(wisp);
    }
    bloodAura.add(ring);
    setSpiritLayerRecursive(bloodAura);
    bloodAura.visible = false;
    shoeGroup.add(bloodAura);

    // Black smoke puff sphere for fake-shoe vanish effect
    const smokePuff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), smokeMat.clone());
    smokePuff.position.set(sx, sy + 0.12, sz);
    smokePuff.visible = false;

    ctx.scene.add(shoeGroup, smokePuff);
    shoes.push({ shoeGroup, bloodAura, smokePuff, smokeTimer: 0 });

    ctx.interactables.push({
      id: `west-shoe-${idx}`,
      type: 'shoe-puzzle',
      shoeIndex: idx,
      label: `拿取${shoeName}`,
      position: new THREE.Vector3(sx, sy + 0.08, sz),
      radius: 2.1,
      object: shoeGroup,
    });
  });

  // =========================================================================
  // 2. EAST WING — 纸扎偏厅 (x ∈ [+1.85, +8.2], z ∈ [-15.8, -6.4])
  // =========================================================================
  const eastW = 6.35;
  const eastD = 9.4;
  const eastCX = 5.025;
  const eastCZ = -11.1;

  const eastFloorGeo = new THREE.PlaneGeometry(eastW, eastD);
  scalePlaneUVs(eastFloorGeo, eastW, eastD, 2.0);
  const eastFloor = new THREE.Mesh(eastFloorGeo, mats.floorWoodMat);
  eastFloor.rotation.x = -Math.PI / 2;
  eastFloor.position.set(eastCX, 0, eastCZ);
  eastFloor.receiveShadow = true;
  ctx.scene.add(eastFloor);

  const eastCeilGeo = new THREE.PlaneGeometry(eastW, eastD);
  scalePlaneUVs(eastCeilGeo, eastW, eastD, 1.6);
  const eastCeil = new THREE.Mesh(eastCeilGeo, mats.darkWoodMat);
  eastCeil.rotation.x = Math.PI / 2;
  eastCeil.position.set(eastCX, wallH, eastCZ);
  ctx.scene.add(eastCeil);

  // East outer wall (x = +8.2), South wall (z = -6.4) split cleanly around Kitchen->East doorway X ∈ [+2.65, +4.15]
  // meeting corridor right wall flush at x = +1.97!
  ctx.addBox(0.24, wallH, eastD + 0.24, mats.plasterMat, 8.2, wallH / 2, eastCZ, {
    colliderId: 'east-wall-outer',
    occluder: true,
  });
  ctx.addBox(0.68, wallH, 0.24, mats.plasterMat, 2.31, wallH / 2, -6.4, {
    colliderId: 'east-wall-south-l',
    occluder: true,
  });
  ctx.addBox(4.05, wallH, 0.24, mats.plasterMat, 6.175, wallH / 2, -6.4, {
    colliderId: 'east-wall-south-r',
    occluder: true,
  });
  ctx.addBox(1.5, wallH - doorH, 0.24, mats.plasterMat, 3.4, doorH + (wallH - doorH) / 2, -6.4, {
    occluder: true,
  });
  // Full timber & red-lacquer doorframe around Kitchen <-> East Wing doorway (z = -6.4) + dual directional plaques
  ctx.addBox(0.1, doorH, 0.28, mats.darkWoodMat, 2.65, doorH / 2, -6.4);
  ctx.addBox(0.1, doorH, 0.28, mats.darkWoodMat, 4.15, doorH / 2, -6.4);
  ctx.addBox(1.68, 0.12, 0.3, mats.redLacquerMat, 3.4, doorH + 0.04, -6.4);

  const makeRoomPlaque = (title: string): THREE.Mesh => {
    const tex = createPlaqueTexture(title);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0x4a3516),
      emissiveMap: tex,
      emissiveIntensity: 0.55,
      roughness: 0.55,
      metalness: 0.22,
    });
    return new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 0.05), mat);
  };
  const eastFromKitPlaque = makeRoomPlaque('东  厢  房');
  eastFromKitPlaque.position.set(3.4, 2.86, -6.24);
  const kitFromEastPlaque = makeRoomPlaque('老  灶  房');
  kitFromEastPlaque.position.set(3.4, 2.86, -6.56);
  kitFromEastPlaque.rotation.y = Math.PI;
  ctx.scene.add(eastFromKitPlaque, kitFromEastPlaque);

  // East North wall (z = -15.8) split around back door x ∈ [+4.25, +5.75] (brick outside, plaster inside, flush to x = +1.97!)
  ctx.addBox(2.28, wallH, 0.26, rearWallDualMats, 3.11, wallH / 2, -15.8, {
    colliderId: 'east-wall-north-l',
    occluder: true,
  });
  ctx.addBox(2.45, wallH, 0.26, rearWallDualMats, 6.975, wallH / 2, -15.8, {
    colliderId: 'east-wall-north-r',
    occluder: true,
  });
  ctx.addBox(1.5, wallH - doorH, 0.26, rearWallDualMats, 5.0, doorH + (wallH - doorH) / 2, -15.8, {
    occluder: true,
  });
  // Full timber & red-lacquer doorframe around East Wing -> Backyard rear door
  ctx.addBox(0.1, doorH, 0.3, mats.darkWoodMat, 4.25, doorH / 2, -15.8);
  ctx.addBox(0.1, doorH, 0.3, mats.darkWoodMat, 5.75, doorH / 2, -15.8);
  ctx.addBox(1.68, 0.12, 0.32, mats.redLacquerMat, 5.0, doorH + 0.04, -15.8);

  // Main corridor -> East Wing door (x = +1.92, z ∈ [-8.75, -7.25], openable!)
  createWingDoor(ctx, mats, {
    id: 'east-door',
    pivotPos: new THREE.Vector3(1.92, 0, -8.75),
    axis: 'z',
    leafDir: 1,
    width: 1.48,
    height: doorH,
    openAngle: -1.54, // Swings cleanly ~88° inward into East Wing (+X)
    isLocked: false,
    label: '推开东厢房木门',
    lockedHint: '',
  });

  // East Wing -> Backyard back door (z = -15.8, x ∈ [+4.25, +5.75], unlocked by 3-candle puzzle!)
  createWingDoor(ctx, mats, {
    id: 'east-back-door',
    pivotPos: new THREE.Vector3(4.26, 0, -15.8),
    axis: 'x',
    leafDir: 1,
    width: 1.48,
    height: doorH,
    openAngle: 1.54,
    isLocked: true,
    label: '推开东厢房后门',
    lockedHint: '后门被阴风锁死，先按墙上血字口诀点燃供案三盏红烛破开偏厅封印！',
  });

  // East Wing Traditional Hanging Hexagonal Palace Lantern + Wall Sconce (non-shadow!)
  const eastLantern = createPalaceLanternModel();
  eastLantern.position.set(5.1, wallH, -11.4);
  ctx.scene.add(eastLantern);

  const eastLight = new THREE.PointLight(0xff6236, 7.8, 16.5, 1.28);
  eastLight.position.set(5.1, 2.72, -11.0);
  eastLight.castShadow = false;
  ctx.scene.add(eastLight);
  ctx.extraLights.push({
    light: eastLight,
    baseColor: new THREE.Color(0xff6236),
    baseIntensity: 7.8,
  });

  // Wall-mounted antique lantern near East Wing entrance & wardrobe (emissive glow, no redundant PointLight)
  const eastSconce = createWallSconceLanternModel();
  eastSconce.position.set(8.05, 2.38, -8.1);
  eastSconce.rotation.y = -Math.PI / 2; // Faces -X into room
  ctx.scene.add(eastSconce);

  // 2 Realistic Traditional Paper-Mache Attendants (纸扎童男童女) flanking the East Wing altar
  const placePaperEffigy = (x: number, z: number, kind: 'girl' | 'boy', idSuffix: string) => {
    const g = createPaperEffigyModel(kind);
    g.position.set(x, 0, z);
    g.rotation.y = -Math.PI / 2; // Facing -X into the East Hall
    ctx.scene.add(g);
    ctx.colliders.push({
      id: `paper-effigy-${idSuffix}`,
      minX: x - 0.32,
      maxX: x + 0.32,
      minZ: z - 0.32,
      maxZ: z + 0.32,
    });
  };

  placePaperEffigy(6.95, -9.8, 'boy', 'boy'); // Right of altar: dark-gown paper boy attendant (童男)
  placePaperEffigy(6.95, -13.0, 'girl', 'girl'); // Left of altar: red-robe paper girl attendant (童女)

  // Hideable Antique Carved Wooden Wardrobe in East Wing (against south wall, facing -Z into hall)
  createSlattedWardrobe(ctx, mats, {
    id: 'east-wardrobe',
    name: '东厢房木衣柜',
    cx: 5.75,
    cz: -7.02,
    facing: '-z',
  });

  // =========================================================================
  // Rich East Wing Paper-Craft & Ritual Parlor Furnishings (纸扎偏厅陈设)
  // =========================================================================
  const eastWoodMat = new THREE.MeshStandardMaterial({
    color: 0x452216,
    emissive: 0x150804,
    emissiveIntensity: 0.4,
    roughness: 0.72,
  });
  const jossPaperMat = new THREE.MeshStandardMaterial({
    color: 0xd0b464,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const whitePaperMat = new THREE.MeshStandardMaterial({
    color: 0xdfd9cc,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.4 });
  const urnMat = new THREE.MeshStandardMaterial({ color: 0x3b5868, roughness: 0.38, metalness: 0.1 });
  const ironBasinMat = new THREE.MeshStandardMaterial({
    color: 0x222426,
    roughness: 0.62,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });

  // A) Faded Crimson Ceremonial Carpet centered in the East Hall
  const eastRug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.8),
    new THREE.MeshStandardMaterial({
      map: createAltarClothTexture(),
      roughness: 0.92,
      color: 0xb89c94,
    })
  );
  eastRug.rotation.x = -Math.PI / 2;
  eastRug.position.set(4.85, 0.008, -11.4);
  eastRug.receiveShadow = true;
  ctx.scene.add(eastRug);

  // B) Central Ritual Square Table (偏厅祭仪八仙方桌) + 2 Wooden Benches + Offering Bowls & White Tallow Candles
  const eastTblX = 4.65;
  const eastTblZ = -11.4;
  const eastTblGroup = new THREE.Group();
  eastTblGroup.position.set(eastTblX, 0, eastTblZ);
  const etTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 1.18), eastWoodMat);
  etTop.position.y = 0.8;
  const etApron = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.11, 1.06), eastWoodMat);
  etApron.position.y = 0.715;
  eastTblGroup.add(etTop, etApron);
  for (const lx of [-0.5, 0.5]) {
    for (const lz of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.79, 0.08), eastWoodMat);
      leg.position.set(lx, 0.395, lz);
      eastTblGroup.add(leg);
    }
  }
  const etCloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshStandardMaterial({ map: createAltarClothTexture(), roughness: 0.85 })
  );
  etCloth.rotation.x = -Math.PI / 2;
  etCloth.position.y = 0.835;
  eastTblGroup.add(etCloth);
  // 3 ceramic offering bowls + tall white funerary candles + stacked joss paper on central table
  for (const bz of [-0.26, 0, 0.26]) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.04, 0.055, 12), porcelainMat);
    bowl.position.set(0.18, 0.86, bz);
    eastTblGroup.add(bowl);
  }
  for (const bz of [-0.34, 0.34]) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.06, 10), mats.brassMat);
    holder.position.set(-0.24, 0.86, bz);
    const whiteCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 10), whitePaperMat);
    whiteCandle.position.set(-0.24, 1.01, bz);
    eastTblGroup.add(holder, whiteCandle);
  }
  const paperStack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.18), jossPaperMat);
  paperStack.position.set(-0.08, 0.875, -0.02);
  paperStack.rotation.y = 0.18;
  eastTblGroup.add(paperStack);
  ctx.scene.add(eastTblGroup);
  ctx.colliders.push({
    id: 'east-center-table',
    minX: eastTblX - 0.62,
    maxX: eastTblX + 0.62,
    minZ: eastTblZ - 0.62,
    maxZ: eastTblZ + 0.62,
    maxY: 0.83,
  });

  // Two dark-wood long benches flanking the central ritual table (south bench slightly askew)
  const buildBench = (bx: number, bz: number, rotY: number, cid: string) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, bz);
    bg.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.05, 0.28), eastWoodMat);
    seat.position.y = 0.45;
    bg.add(seat);
    for (const lx of [-0.4, 0.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.24), eastWoodMat);
      leg.position.set(lx, 0.22, 0);
      bg.add(leg);
    }
    ctx.scene.add(bg);
    ctx.colliders.push({
      id: cid,
      minX: bx - 0.54,
      maxX: bx + 0.54,
      minZ: bz - 0.18,
      maxZ: bz + 0.18,
      maxY: 0.48,
    });
  };
  buildBench(eastTblX, eastTblZ - 0.96, 0.04, 'east-bench-n');
  buildBench(eastTblX + 0.08, eastTblZ + 0.96, -0.18, 'east-bench-s');

  // C) Iron Joss-Paper Brazier Basin (烧纸炭盆) with charred ash & faint red-orange embers at (5.58, 0, -12.65)
  const brazierX = 5.58;
  const brazierZ = -12.65;
  const brazierGroup = new THREE.Group();
  brazierGroup.position.set(brazierX, 0, brazierZ);
  const basinWall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.22, 0.24, 16, 1, true),
    ironBasinMat
  );
  basinWall.position.y = 0.16;
  const basinRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 6, 18), ironBasinMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.28;
  const ashBed = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 14),
    new THREE.MeshStandardMaterial({ color: 0x262423, roughness: 0.98 })
  );
  ashBed.rotation.x = -Math.PI / 2;
  ashBed.position.y = 0.18;
  brazierGroup.add(basinWall, basinRim, ashBed);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.14, 6), ironBasinMat);
    leg.position.set(Math.cos(a) * 0.19, 0.07, Math.sin(a) * 0.19);
    brazierGroup.add(leg);
  }
  // Glowing charred joss-paper embers inside the basin
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff4616 });
  for (let i = 0; i < 5; i++) {
    const em = new THREE.Mesh(new THREE.DodecahedronGeometry(0.032 + (i % 2) * 0.01, 0), emberMat);
    em.position.set(Math.cos(i * 1.3) * 0.12, 0.2, Math.sin(i * 1.7) * 0.11);
    brazierGroup.add(em);
  }
  ctx.scene.add(brazierGroup);
  ctx.colliders.push({
    id: 'east-brazier',
    minX: brazierX - 0.34,
    maxX: brazierX + 0.34,
    minZ: brazierZ - 0.34,
    maxZ: brazierZ + 0.34,
    maxY: 0.28,
  });

  // D) Paper-Craft Workshop Long Table (纸扎工坊长案) against the West (corridor-side) wall (2.52, 0, -12.4)
  ctx.addBox(0.76, 0.84, 2.75, eastWoodMat, 2.52, 0.42, -12.4, {
    colliderId: 'east-craft-table',
  });
  // Unfinished white funerary paper lantern + bamboo frame cross + paste bowl + stacks of joss paper on the craft table
  const whiteLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.36, 12), whitePaperMat);
  whiteLantern.position.set(2.54, 1.02, -13.15);
  const lanternCapT = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.05, 12), mats.darkWoodMat);
  lanternCapT.position.set(2.54, 1.22, -13.15);
  const pasteBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.055, 0.07, 12), porcelainMat);
  pasteBowl.position.set(2.6, 0.875, -12.35);
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x9c824e, roughness: 0.82 });
  const bambooStick1 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.68, 6), bambooMat);
  bambooStick1.rotation.x = Math.PI / 2;
  bambooStick1.rotation.z = 0.25;
  bambooStick1.position.set(2.46, 0.855, -11.75);
  const bambooStick2 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.56, 6), bambooMat);
  bambooStick2.rotation.x = Math.PI / 2;
  bambooStick2.rotation.z = -0.52;
  bambooStick2.position.set(2.52, 0.865, -11.68);
  const craftStack1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.22), jossPaperMat);
  craftStack1.position.set(2.52, 0.9, -12.68);
  const craftStack2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.2), mats.redLacquerMat);
  craftStack2.position.set(2.58, 0.88, -11.3);
  craftStack2.rotation.y = 0.22;
  ctx.scene.add(whiteLantern, lanternCapT, pasteBowl, bambooStick1, bambooStick2, craftStack1, craftStack2);

  ctx.interactables.push({
    id: 'clue-east-craft-table',
    type: 'clue',
    label: '查看纸扎工坊长案',
    position: new THREE.Vector3(2.68, 0.95, -12.4),
    radius: 2.2,
    message: '案上堆着未扎完的白纸灯笼、竹篾骨架与成捆冥币，浆糊碗边缘还沾着几缕暗红纸屑……',
  });

  // E) Northwest Corner Ritual Supply Cabinet (灵物木架) & Tall White Paper Spirit Banner (招魂白幡)
  const shelfX = 3.2;
  const shelfZ = -15.32;
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(shelfX, 0, shelfZ);
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.18, 0.18]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 0.06), eastWoodMat);
      post.position.set(sx, 0.96, sz);
      shelfGroup.add(post);
    }
  }
  for (const sy of [0.22, 0.82, 1.38, 1.9]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.045, 0.42), eastWoodMat);
    board.position.y = sy;
    shelfGroup.add(board);
  }
  // Offerings stacked on shelf tiers: ceramic ritual urns, folded paper boxes & incense bundles
  for (const ux of [-0.36, 0.28]) {
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 0.28, 12), urnMat);
    urn.position.set(ux, 1.54, 0);
    shelfGroup.add(urn);
  }
  const boxA = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.26), mats.redLacquerMat);
  boxA.position.set(-0.28, 0.92, 0);
  const boxB = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.24), jossPaperMat);
  boxB.position.set(0.24, 0.91, 0.02);
  const boxC = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.28), whitePaperMat);
  boxC.position.set(-0.05, 0.33, 0);
  shelfGroup.add(boxA, boxB, boxC);
  ctx.scene.add(shelfGroup);
  ctx.colliders.push({
    id: 'east-ritual-shelf',
    minX: shelfX - 0.68,
    maxX: shelfX + 0.68,
    minZ: shelfZ - 0.24,
    maxZ: shelfZ + 0.24,
  });

  // Tall bamboo-pole white paper spirit banner (招魂幡) standing in the NW corner (2.28, 0, -15.3)
  const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 2.55, 8), bambooMat);
  bannerPole.position.set(2.28, 1.275, -15.3);
  const bannerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 6), bambooMat);
  bannerArm.rotation.z = Math.PI / 2;
  bannerArm.position.set(2.44, 2.42, -15.3);
  const bannerCloth = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 1.38), whitePaperMat);
  bannerCloth.position.set(2.48, 1.72, -15.3);
  bannerCloth.rotation.y = 0.25;
  ctx.scene.add(bannerPole, bannerArm, bannerCloth);

  // F) Scattered yellow joss paper sheets across the East Wing floorboards (True chaotic reality only!)
  const scrapGeo = new THREE.PlaneGeometry(0.11, 0.085);
  for (const [sx, sz, rot] of [
    [3.4, -9.8, 0.4],
    [4.1, -10.3, 1.2],
    [5.8, -11.9, 2.1],
    [5.2, -13.1, 0.8],
    [3.8, -13.7, 1.9],
    [4.8, -14.5, 2.7],
    [6.1, -9.4, 0.3],
    [3.2, -11.4, 1.5],
    [4.4, -12.3, 0.9],
    [6.4, -10.8, 2.4],
    [2.9, -13.9, 1.7],
    [5.5, -14.8, 0.5],
  ]) {
    const sc = new THREE.Mesh(scrapGeo, jossPaperMat);
    sc.rotation.x = -Math.PI / 2;
    sc.rotation.z = rot;
    sc.position.set(sx, 0.012, sz);
    ctx.realityChaosGroup.add(sc);
  }

  // East Wing Offering Altar (供案) with 3 Interactive Red Candlesticks (左西 / 中堂 / 右东)
  const altarX = 7.45;
  const altarZ = -11.4;
  ctx.addBox(0.76, 0.88, 2.05, mats.darkWoodMat, altarX, 0.44, altarZ, {
    colliderId: 'east-altar',
  });
  const eastCloth = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 0.84),
    new THREE.MeshStandardMaterial({ map: createAltarClothTexture(), roughness: 0.8 })
  );
  eastCloth.rotation.y = -Math.PI / 2;
  eastCloth.position.set(altarX - 0.39, 0.44, altarZ);
  ctx.scene.add(eastCloth);

  const candleMat = new THREE.MeshStandardMaterial({ color: 0xb81418, roughness: 0.55 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa824 });

  const candleDefs: { slot: CandleSlot; z: number; label: string }[] = [
    { slot: 'left', z: altarZ - 0.65, label: '点燃左侧红烛（西烛）' },
    { slot: 'center', z: altarZ, label: '点燃中央红烛（中堂）' },
    { slot: 'right', z: altarZ + 0.65, label: '点燃右侧红烛（东烛）' },
  ];

  const candleFlames = {} as Record<CandleSlot, THREE.Mesh>;
  for (const cd of candleDefs) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.07, 8), mats.brassMat);
    holder.position.set(altarX - 0.06, 0.915, cd.z);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.32, 10), candleMat);
    stick.position.set(altarX - 0.06, 1.1, cd.z);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 8), flameMat);
    flame.position.set(altarX - 0.06, 1.32, cd.z);
    flame.visible = false;
    ctx.scene.add(holder, stick, flame);
    candleFlames[cd.slot] = flame;

    ctx.interactables.push({
      id: `east-candle-${cd.slot}`,
      type: 'candle',
      candleSlot: cd.slot,
      label: cd.label,
      position: new THREE.Vector3(altarX - 0.06, 1.15, cd.z),
      radius: 2.25,
    });
  }

  // Dynamic Layer-1 Blood-Character Mnemonic on East Wall above Altar
  const defaultMnemonic = CANDLE_MNEMONICS[0];
  const candleMnemonicMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 1.1),
    new THREE.MeshBasicMaterial({
      map: createBloodClueTexture(defaultMnemonic.lines, { seed: 731, fontSize: 92 }),
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    })
  );
  candleMnemonicMesh.position.set(8.04, 2.08, altarZ);
  candleMnemonicMesh.rotation.y = -Math.PI / 2;
  candleMnemonicMesh.layers.set(LAYER_SPIRIT);
  ctx.scene.add(candleMnemonicMesh);
  ctx.spiritPulseMeshes.push(candleMnemonicMesh);

  // Secret Drawer Glow + Relic 2/3: 合婚庚帖 (revealed upon solving 3-candle puzzle!)
  const eastAltarGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.28, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffd26a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  eastAltarGlow.rotation.x = -Math.PI / 2;
  eastAltarGlow.position.set(altarX - 0.22, 0.9, altarZ);
  eastAltarGlow.visible = false;
  ctx.scene.add(eastAltarGlow);

  const eastScrollGroup = createMarriageScrollModel();
  eastScrollGroup.position.set(altarX - 0.22, 1.04, altarZ);
  eastScrollGroup.visible = false;
  ctx.scene.add(eastScrollGroup);
  ctx.spiritRelicVisuals.push({ obj: eastScrollGroup, baseY: 1.04, phase: 2.2 });

  const eastScrollInteractable: Interactable = {
    id: 'relic-scroll',
    type: 'relic',
    relicId: 'scroll',
    label: '拾取信物：合婚庚帖',
    position: new THREE.Vector3(altarX - 0.22, 1.06, altarZ),
    radius: 2.35,
    requiresVeil: false, // Unlocked physically from altar drawer once candle puzzle is solved!
    object: eastScrollGroup,
    collected: false,
    disabled: true,
    message: '获得信物 2/3【合婚庚帖】——供案暗格弹开，东厢房通往后院的后门也随之解锁！',
  };
  ctx.interactables.push(eastScrollInteractable);

  // =========================================================================
  // 3. BACKYARD DARK CORRIDOR — 后院暗廊 (x ∈ [-8.2, +8.2], z ∈ [-21.8, -15.8])
  // =========================================================================
  const backW = 16.4;
  const backD = 6.12; // Extends south to z = -15.68 (slightly beneath interior floor at y=-0.004 -> ZERO blue gap!)
  const backCZ = -18.74;
  const backH = 4.6;

  const backFloorGeo = new THREE.PlaneGeometry(backW, backD);
  scalePlaneUVs(backFloorGeo, backW, backD, 2.2);
  const backFloor = new THREE.Mesh(backFloorGeo, mats.stoneMat);
  backFloor.rotation.x = -Math.PI / 2;
  backFloor.position.set(0, -0.004, backCZ);
  backFloor.receiveShadow = true;
  ctx.scene.add(backFloor);

  // Solid stone-and-timber door sills (门槛石) cleanly bridging both backyard doorway seams at z = -15.8
  for (const doorX of [-5.0, 5.0]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.045, 0.3), mats.darkWoodMat);
    sill.position.set(doorX, 0.02, -15.8);
    sill.receiveShadow = true;
    ctx.scene.add(sill);
  }

  // Bright cold silver outdoor moonlight illuminating the entire Backyard & Ancient Well (NON-SHADOW!)
  const backyardMoonLight = new THREE.PointLight(0x9bc4da, 9.6, 24.0, 1.1);
  backyardMoonLight.position.set(0, 5.4, -18.8);
  backyardMoonLight.castShadow = false;
  ctx.scene.add(backyardMoonLight);
  ctx.extraLights.push({
    light: backyardMoonLight,
    baseColor: new THREE.Color(0x9bc4da),
    baseIntensity: 9.6,
  });

  // Backyard North, West & East brick walls (strictly north of z = -15.93 so ZERO brick pokes into West/East Wings!)
  const sideWallLen = 6.04; // Spans z ∈ [-21.97, -15.93], flush with rear exterior face of West/East North wall
  const sideWallCZ = -18.95;
  ctx.addBox(backW + 0.4, backH, 0.34, mats.brickMat, 0, backH / 2, -21.8, {
    colliderId: 'backyard-wall-north',
    occluder: true,
  });
  ctx.addBox(0.34, backH, sideWallLen, mats.brickMat, -8.2, backH / 2, sideWallCZ, {
    colliderId: 'backyard-wall-west',
    occluder: true,
  });
  ctx.addBox(0.34, backH, sideWallLen, mats.brickMat, 8.2, backH / 2, sideWallCZ, {
    colliderId: 'backyard-wall-east',
    occluder: true,
  });
  // Traditional dark tiled eaves topping the Backyard walls & rear mansion roofline (open starry sky above!)
  const eaveMat = new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.85, metalness: 0.1 });
  const northEave = new THREE.Mesh(new THREE.BoxGeometry(backW + 0.8, 0.16, 1.05), eaveMat);
  northEave.position.set(0, backH + 0.02, -21.52);
  northEave.rotation.x = 0.22;
  const southRidge = new THREE.Mesh(new THREE.BoxGeometry(backW + 0.6, 0.22, 1.25), eaveMat);
  southRidge.position.set(0, 3.72, -16.1);
  southRidge.rotation.x = -0.22;
  ctx.scene.add(northEave, southRidge);

  // Pair of traditional under-eave red bracket lanterns flanking the Backyard doors!
  for (const lx of [-3.6, 3.6]) {
    const backSconce = createWallSconceLanternModel();
    backSconce.position.set(lx, 2.48, -16.0);
    backSconce.rotation.y = Math.PI; // Faces -Z into Backyard
    ctx.scene.add(backSconce);
  }

  // 01. Central Procedural Ancient Stone Well (院子古井) at (0, -19.35) + Stone Pedestal at (0, -17.95)
  createSlattedWardrobe(ctx, mats, {
    id: 'backyard-wardrobe',
    name: '后院旧木衣柜',
    cx: -3.0,
    cz: -21.12,
    facing: '+z',
  });
  const wellZ = -19.35;
  const ancientWell = createAncientWellModel(mats.darkWoodMat, mats.stoneMat);
  ancientWell.position.set(0, 0, wellZ);
  ctx.scene.add(ancientWell);

  ctx.colliders.push({
    id: 'backyard-well',
    minX: -0.95,
    maxX: 0.95,
    minZ: wellZ - 0.95,
    maxZ: wellZ + 0.95,
    maxY: 0.82,
  });

  // Stone Altar Pedestal in front of Dry Well (0, -17.95) — holds Relic 3/3 ONLY after cranking the well 4 times!
  const pedZ = -17.95;
  ctx.addBox(0.72, 0.82, 0.62, mats.stoneMat, 0, 0.41, pedZ, {
    colliderId: 'backyard-pedestal',
  });

  // Animated wooden well bucket + taut rope rising up out of the well as the player cranks the windlass!
  const wellBucketGroup = new THREE.Group();
  wellBucketGroup.position.set(0, 0.22, wellZ);
  const bucketWall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.145, 0.28, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x4b2a18, roughness: 0.88, side: THREE.DoubleSide })
  );
  const bucketBottom = new THREE.Mesh(
    new THREE.CircleGeometry(0.145, 12),
    new THREE.MeshStandardMaterial({ color: 0x2b170c, roughness: 0.92 })
  );
  bucketBottom.rotation.x = -Math.PI / 2;
  bucketBottom.position.y = -0.12;
  const bucketRope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.65, 6),
    new THREE.MeshStandardMaterial({ color: 0x8b7352, roughness: 0.96 })
  );
  bucketRope.position.y = 0.88;
  wellBucketGroup.add(bucketWall, bucketBottom, bucketRope);
  ctx.scene.add(wellBucketGroup);

  // Attachable rusty iron windlass crank on the right side of the well A-frame (hidden until installed!)
  const wellCrankMesh = new THREE.Group();
  wellCrankMesh.position.set(1.14, 1.82, wellZ);
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x5c3a2c, roughness: 0.55, metalness: 0.72 });
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.04), ironMat);
  crankArm.position.y = -0.14;
  const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), mats.darkWoodMat);
  crankGrip.rotation.z = Math.PI / 2;
  crankGrip.position.set(0.11, -0.28, 0);
  wellCrankMesh.add(crankArm, crankGrip);
  wellCrankMesh.visible = false;
  ctx.scene.add(wellCrankMesh);

  const wellWinchInteractable: Interactable = {
    id: 'backyard-well-winch',
    type: 'well-winch',
    label: '检查古井辘轳（缺少摇把）',
    position: new THREE.Vector3(0.45, 1.38, wellZ + 0.82),
    radius: 2.55,
    object: wellCrankMesh,
  };
  ctx.interactables.push(wellWinchInteractable);

  const backyardSealGroup = createExorcismSealModel();
  backyardSealGroup.position.set(0, 0.88, pedZ);
  backyardSealGroup.visible = false; // Revealed ONLY once the well bucket is cranked to the top (4/4)!
  setSpiritLayerRecursive(backyardSealGroup);
  ctx.scene.add(backyardSealGroup);
  ctx.spiritRelicVisuals.push({ obj: backyardSealGroup, baseY: 0.88, phase: 4.1 });

  const wellSealInteractable: Interactable = {
    id: 'relic-seal',
    type: 'relic',
    relicId: 'seal',
    label: '拾取阴界信物：破煞喜印',
    position: new THREE.Vector3(0, 1.08, pedZ),
    radius: 2.45,
    requiresVeil: true,
    object: backyardSealGroup,
    collected: false,
    disabled: true,
    message: '获得信物 3/3【破煞喜印】——沉井喜印离水，西厢房后侧门木闩应声弹落！',
  };
  ctx.interactables.push(wellSealInteractable);

  // Calming Sandalwood Incense Burner #2 under Backyard eaves (-2.55, 0, -16.45) — 1-time -45% assimilation!
  ctx.addBox(0.42, 0.56, 0.42, mats.stoneMat, -2.55, 0.28, -16.45, {
    colliderId: 'backyard-incense-plinth',
    colliderMaxY: 0.58,
  });
  const incBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.08, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0x4b7468, roughness: 0.45, metalness: 0.2 })
  );
  incBowl.position.set(-2.55, 0.61, -16.45);
  const incStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.22, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b4728 })
  );
  incStick.position.set(-2.55, 0.72, -16.45);
  const backyardIncenseFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x7ef2c2 })
  );
  backyardIncenseFlame.position.set(-2.55, 0.84, -16.45);
  ctx.scene.add(incBowl, incStick, backyardIncenseFlame);

  ctx.interactables.push({
    id: 'calming-incense-backyard',
    type: 'calming-incense',
    label: '嗅闻【安神镇魂香】（大幅降低同化值）',
    position: new THREE.Vector3(-2.55, 0.82, -16.45),
    radius: 2.25,
    object: backyardIncenseFlame,
  });

  return {
    shoes,
    trueShoeIndex: 0,
    candleFlames,
    candleSequence: defaultMnemonic.order,
    candleMnemonicMesh,
    eastScrollGroup,
    eastScrollInteractable,
    eastAltarGlow,
    backyardSealGroup,
    wellSealInteractable,
    wellWinchInteractable,
    wellBucketGroup,
    wellCrankMesh,
    backyardIncenseFlame,
    westMirrorClueInteractable,
  };
}
