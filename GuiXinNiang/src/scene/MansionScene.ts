import * as THREE from 'three';
import {
  AABB,
  CandleSlot,
  DoorId,
  EvacuationAnchors,
  HidingSpot,
  Interactable,
  LAYER_SPIRIT,
  LAYER_WORLD,
  ParlorCupSlot,
  WingDoorState,
} from '../types';
import {
  createAltarClothTexture,
  createBarrierSealTexture,
  createBloodClueTexture,
  createBrickWallTexture,
  createCoupletTexture,
  createDoubleHappinessTexture,
  createDowryChestTexture,
  createHorizontalBannerTexture,
  createLanternPaperTexture,
  createPlaqueTexture,
  createPlasterWallTexture,
  createRedLacquerTexture,
  createStoneFloorTexture,
  createWeddingCarpetTexture,
  createWoodTexture,
} from '../textures/proceduralTextures';
import {
  createCeremonialAltarProps,
  createMoonlitNightSkyDome,
  createPalaceLanternModel,
} from './MansionPropsModels';
import {
  buildMansionWings,
  buildVisibleWardrobeMesh,
  CANDLE_MNEMONICS,
  createSlattedWardrobe,
  V13PuzzleHandles,
} from './MansionWingsBuilder';
import {
  buildFrontWingExpansion,
  createBloodNumeralTexture,
  V20FrontPuzzleHandles,
} from './MansionFrontWingsBuilder';
import { createRedStringCopperKeyModel } from './RelicModels';
import { mergeGroupMeshesLocal, optimizeStaticMansionScene } from './SceneOptimizer';
import { SpiritProcession } from './SpiritProcession';

interface SwayingLantern {
  pivot: THREE.Group;
  light?: THREE.PointLight;
  glowMat: THREE.MeshStandardMaterial;
  baseEmissive: number;
  baseIntensity: number;
  phase: number;
  speed: number;
  amplitude: number;
  biasZ: number;
  biasX: number;
}

interface PrecariousRoomLamp {
  worldZ: number;
  pivot: THREE.Object3D;
  glowMat: THREE.MeshStandardMaterial;
  baseEmissive: number;
  cordLen: number;
  isSconce: boolean;
  phase: number;
  speed: number;
  amplitude: number;
  biasZ: number;
  biasX: number;
  pairedLight?: {
    light: THREE.PointLight;
    basePos: THREE.Vector3;
    baseColor: THREE.Color;
    baseIntensity: number;
  };
}

export class MansionScene {
  public readonly scene: THREE.Scene;
  public readonly spirits: SpiritProcession;
  public readonly colliders: AABB[] = [];
  public readonly interactables: Interactable[] = [];
  public readonly wallOccluders: THREE.Object3D[] = [];
  public readonly hidingSpots: HidingSpot[] = [];
  public readonly wingDoors = new Map<DoorId, WingDoorState>();
  public readonly v13!: V13PuzzleHandles;
  public readonly v20Front!: V20FrontPuzzleHandles;
  private wellTargetBucketY = 0.22;
  public readonly anchors: EvacuationAnchors = {
    exitTriggerMinX: -1.25,
    exitTriggerMaxX: 1.25,
    exitTriggerZ: 7.65,
    loopResetX: 0,
    loopResetZ: -11.6,
    brideMinZ: -20.95, // In the backyard, inside the northern perimeter.
  };

  private redThresholdBarrierMesh!: THREE.Mesh;
  private redThresholdBarrierCollider!: AABB;
  private thresholdSealed = false;
  private brassKeyVisual!: THREE.Group;
  private redVeilPickupVisual!: THREE.Group;

  private readonly lanterns: SwayingLantern[] = [];
  private readonly precariousLamps: PrecariousRoomLamp[] = [];
  private readonly extraRedLights: { light: THREE.PointLight; baseColor: THREE.Color; baseIntensity: number }[] = [];
  private readonly swayingSilks: { obj: THREE.Object3D; phase: number }[] = [];
  private readonly spiritFloaters: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];
  private readonly spiritRelicVisuals: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];
  private readonly spiritPulseMeshes: THREE.Mesh[] = [];

  private readonly normalFogColor = new THREE.Color(0x10181c);
  private readonly veilFogColor = new THREE.Color(0x140205);
  private readonly evacFogColor = new THREE.Color(0x260306);
  private readonly normalLanternColor = new THREE.Color(0xff5830);
  private readonly veilLanternColor = new THREE.Color(0xc40e18);
  private readonly bloodLanternColor = new THREE.Color(0xff1a1a);
  private readonly normalHemiSky = new THREE.Color(0x688999);
  private readonly veilHemiSky = new THREE.Color(0x3f060c);
  private readonly evacHemiSky = new THREE.Color(0x4a080d);
  private readonly normalHemiGround = new THREE.Color(0x22272c);
  private readonly veilHemiGround = new THREE.Color(0x120103);
  private readonly evacHemiGround = new THREE.Color(0x180204);
  private readonly normalDirColor = new THREE.Color(0x6d93a3);
  private readonly veilDirColor = new THREE.Color(0x780c14);
  private readonly evacDirColor = new THREE.Color(0x660b10);
  private readonly tempColor = new THREE.Color();
  private readonly doorBoundsTemp = new THREE.Box3();
  private readonly doorBaseAngles = new WeakMap<HidingSpot, number>();

  private readonly fog: THREE.FogExp2;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly moonDirLight: THREE.DirectionalLight;

  // V1.2 Evacuation exit gate & Layer-1 red thread guide
  private outerGateLeftPivot!: THREE.Group;
  private outerGateRightPivot!: THREE.Group;
  private outerGateBlocker!: AABB;
  private ghostWallFalseExitGroup!: THREE.Group;
  private outsideWorldGroup!: THREE.Group;
  private redThreadGroup!: THREE.Group;
  private redThreadMat!: THREE.MeshBasicMaterial;
  private isEvacuationActive = false;
  private realityRevealed = false;
  public inspectLightMode = false;
  public readonly illusionGroup = new THREE.Group();
  public readonly realityChaosGroup = new THREE.Group();

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = this.normalFogColor.clone();

    // Cold cyan-grey dense fog (阴冷青灰浓雾) optimized for horror mood & draw distance
    this.fog = new THREE.FogExp2(this.normalFogColor.getHex(), 0.082);
    this.scene.fog = this.fog;

    // Subtle cold ambient & moonlight fill (non-shadow casting; max 1 shadow light stays on Lantern 1)
    this.hemiLight = new THREE.HemisphereLight(0x527180, 0x12181c, 0.88);
    this.scene.add(this.hemiLight);

    const moonDirLight = new THREE.DirectionalLight(0x6d93a3, 0.58);
    moonDirLight.position.set(2.5, 9.0, 10.5);
    moonDirLight.castShadow = false;
    this.scene.add(moonDirLight);
    this.moonDirLight = moonDirLight;

    // Distant starry moonlit night sky dome + ONE high Full Moon suspended in the sky!
    this.scene.add(createMoonlitNightSkyDome());

    // Build shared procedural materials with uniform repeat(1, 1) + worldTileSize for 1:1 zero-stretch UVs!
    const woodTex = createWoodTexture('#2b1c14', '#130b07', 5, 101);
    woodTex.repeat.set(1, 1);
    const floorWoodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.88,
      metalness: 0.05,
    });
    floorWoodMat.userData.worldTileSize = 2.0;

    const beamWoodTex = createWoodTexture('#1f140e', '#0d0704', 3, 109);
    beamWoodTex.repeat.set(1, 1);
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: beamWoodTex,
      roughness: 0.82,
      metalness: 0.08,
    });
    darkWoodMat.userData.worldTileSize = 1.6;

    const redLacquerTex = createRedLacquerTexture(202);
    redLacquerTex.repeat.set(1, 1);
    const redLacquerMat = new THREE.MeshStandardMaterial({
      map: redLacquerTex,
      roughness: 0.56,
      metalness: 0.12,
    });
    redLacquerMat.userData.worldTileSize = 1.8;

    const courtyardBrickTex = createBrickWallTexture(315);
    courtyardBrickTex.repeat.set(1, 1);
    const courtyardBrickMat = new THREE.MeshStandardMaterial({
      map: courtyardBrickTex,
      roughness: 0.95,
      metalness: 0.02,
    });
    courtyardBrickMat.userData.worldTileSize = 2.0;

    const plasterTex = createPlasterWallTexture(404);
    plasterTex.repeat.set(1, 1);
    const plasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    plasterMat.userData.worldTileSize = 2.4;
    plasterMat.userData.fullHeightWall = true;

    const stoneTex = createStoneFloorTexture(505);
    stoneTex.repeat.set(1, 1);
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: 0.92,
      metalness: 0.04,
    });
    stoneMat.userData.worldTileSize = 2.2;

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x9b7a38,
      roughness: 0.42,
      metalness: 0.78,
    });

    const roofTileMat = new THREE.MeshStandardMaterial({
      color: 0x1a2024,
      roughness: 0.85,
      metalness: 0.1,
    });

    this.scene.add(this.illusionGroup);
    this.scene.add(this.realityChaosGroup);

    this.buildCourtyard(stoneMat, courtyardBrickMat, darkWoodMat, roofTileMat, brassMat);
    this.buildMainGateAndThreshold(
      courtyardBrickMat,
      plasterMat,
      redLacquerMat,
      darkWoodMat,
      roofTileMat,
      brassMat
    );
    this.buildCorridor(
      floorWoodMat,
      courtyardBrickMat,
      plasterMat,
      darkWoodMat,
      redLacquerMat
    );
    this.buildSwayingLanterns(brassMat);
    this.buildHideableWardrobe(darkWoodMat, redLacquerMat, brassMat);
    this.buildWeddingProps(darkWoodMat, redLacquerMat, brassMat);
    this.buildEndBridalDoor(redLacquerMat, darkWoodMat, courtyardBrickMat, plasterMat, brassMat);
    this.buildEvacuationRedThread();
    this.buildEntranceRedVeilPickup(darkWoodMat, redLacquerMat, brassMat);
    this.buildBrassKeyItem();
    this.buildHiddenBloodClues();

    // V1.3 Loop-shaped mansion expansion: West Wing, East Wing, Backyard Corridor & Front Wing Expansion (Zones A & B)
    const wingCtx = {
      scene: this.scene,
      illusionGroup: this.illusionGroup,
      realityChaosGroup: this.realityChaosGroup,
      colliders: this.colliders,
      interactables: this.interactables,
      wallOccluders: this.wallOccluders,
      hidingSpots: this.hidingSpots,
      wingDoors: this.wingDoors,
      extraLights: this.extraRedLights,
      spiritRelicVisuals: this.spiritRelicVisuals,
      spiritPulseMeshes: this.spiritPulseMeshes,
      addBox: (
        w: number,
        h: number,
        d: number,
        m: THREE.Material | THREE.Material[],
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
      ) => this.addBox(w, h, d, m, x, y, z, opts),
    };
    const wingMats = {
      floorWoodMat,
      darkWoodMat,
      redLacquerMat,
      brickMat: courtyardBrickMat,
      plasterMat,
      stoneMat,
      brassMat,
    };
    this.v13 = buildMansionWings(wingCtx, wingMats);
    this.v20Front = buildFrontWingExpansion(wingCtx, wingMats);
    createSlattedWardrobe(wingCtx, wingMats, {
      id: 'courtyard-wardrobe',
      name: '前院木柜',
      cx: 2.65,
      cz: 4.56,
      facing: '+z',
      interactRadius: 1.8, // Keep the interaction out of the kitchen behind the facade.
    });
    for (const door of this.wingDoors.values()) {
      this.syncWingDoorCollider(door);
    }
    this.registerPrecariousRoomLamps();
    this.randomizeV13Puzzles();
    // Place true chaotic clutter on LAYER_SPIRIT initially (only seen under Red Veil until 3/3 submission!)
    this.realityChaosGroup.traverse((o) => o.layers.set(LAYER_SPIRIT));
    this.realityChaosGroup.visible = false;
    this.batchStaticMansionGeometry();
    this.spirits = new SpiritProcession(this.scene, this.lanterns.map(l => l.pivot));
  }

  /**
   * Collects every animated, interactive, occluder, or Layer-1 root and merges all remaining
   * static single-material meshes by shared material — slashing WebGL draw calls by ~15x!
   */
  private batchStaticMansionGeometry(): void {
    const protectedRoots = new Set<THREE.Object3D>([
      this.illusionGroup,
      this.realityChaosGroup,
      this.redThreadGroup,
      this.outerGateLeftPivot,
      this.outerGateRightPivot,
      this.ghostWallFalseExitGroup,
      this.outsideWorldGroup,
      this.redThresholdBarrierMesh,
      this.redVeilPickupVisual,
      this.brassKeyVisual,
      this.v13.eastAltarGlow,
      this.v13.eastScrollGroup,
      this.v13.backyardSealGroup,
      this.v13.candleMnemonicMesh,
      this.v13.wellBucketGroup,
      this.v13.wellCrankMesh,
      this.v13.backyardIncenseFlame,
      this.v20Front.parlorKeyGlow,
      this.v20Front.parlorIncenseFlame,
      this.v20Front.tinderGroup,
      this.v20Front.crankGroup,
      ...Object.values(this.v13.candleFlames),
      ...Object.values(this.v20Front.parlorCupFlames),
      ...Object.values(this.v20Front.parlorNumeralMeshes),
    ]);
    for (const o of this.wallOccluders) protectedRoots.add(o);
    for (const d of this.wingDoors.values()) protectedRoots.add(d.pivot);
    for (const s of this.hidingSpots) {
      if (s.doorPivotLeft) protectedRoots.add(s.doorPivotLeft);
      if (s.doorPivotRight) protectedRoots.add(s.doorPivotRight);
    }
    for (const l of this.lanterns) protectedRoots.add(l.pivot);
    for (const l of this.precariousLamps) protectedRoots.add(l.pivot);
    for (const s of this.swayingSilks) protectedRoots.add(s.obj);
    for (const r of this.spiritRelicVisuals) protectedRoots.add(r.obj);
    for (const f of this.spiritFloaters) protectedRoots.add(f.obj);
    for (const m of this.spiritPulseMeshes) protectedRoots.add(m);
    for (const shoe of this.v13.shoes) {
      protectedRoots.add(shoe.shoeGroup);
      protectedRoots.add(shoe.bloodAura);
      protectedRoots.add(shoe.smokePuff);
    }

    optimizeStaticMansionScene(this.scene, protectedRoots);
    // Batch each dual-world group internally so mobile draw calls remain minimal!
    mergeGroupMeshesLocal(this.illusionGroup);
    this.realityChaosGroup.visible = true;
    mergeGroupMeshesLocal(this.realityChaosGroup);
    this.realityChaosGroup.traverse((o) => o.layers.set(LAYER_SPIRIT));
    this.realityChaosGroup.visible = false;
  }

  // The bride can pass through door leaves and the red seal. Wall segments on
  // both sides of each opening, wardrobes and tall props remain solid.
  public getBrideObstacles(): AABB[] {
    const passable = new Set([this.redThresholdBarrierCollider, this.outerGateBlocker]);
    for (const door of this.wingDoors.values()) passable.add(door.collider);
    return this.colliders.filter(box => box.maxY === undefined && !passable.has(box));
  }

  private addBox(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    opts: {
      castShadow?: boolean;
      receiveShadow?: boolean;
      colliderId?: string;
      colliderMaxY?: number;
      occluder?: boolean;
    } = {}
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const wallRefH = 3.5;
    let uvModified = false;

    // BoxGeometry has 6 faces × 4 vertices in order: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
    for (let f = 0; f < 6; f++) {
      const faceMat = Array.isArray(mat) ? mat[f] : mat;
      const tileSize = faceMat?.userData?.worldTileSize as number | undefined;
      if (!tileSize) continue;
      uvModified = true;
      const fullHeightWall = Boolean(faceMat.userData?.fullHeightWall);

      for (let vIdx = 0; vIdx < 4; vIdx++) {
        const i = f * 4 + vIdx;
        const wx = pos.getX(i) + x;
        const wy = pos.getY(i) + y;
        const wz = pos.getZ(i) + z;
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));

        if (nx > 0.5) {
          const u = wz / tileSize;
          const v = fullHeightWall ? THREE.MathUtils.clamp(wy / wallRefH, 0.002, 0.998) : wy / tileSize;
          uv.setXY(i, u, v);
        } else if (ny > 0.5) {
          uv.setXY(i, wx / tileSize, wz / tileSize);
        } else {
          const u = wx / tileSize;
          const v = fullHeightWall ? THREE.MathUtils.clamp(wy / wallRefH, 0.002, 0.998) : wy / tileSize;
          uv.setXY(i, u, v);
        }
      }
    }
    if (uvModified) uv.needsUpdate = true;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? false;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.layers.set(LAYER_WORLD);
    this.scene.add(mesh);

    if (opts.occluder) {
      this.wallOccluders.push(mesh);
    }

    if (opts.colliderId) {
      const topY = y + h / 2;
      // Low non-wall furniture boxes automatically become jumpable/standable surfaces!
      const autoMaxY =
        opts.colliderMaxY !== undefined
          ? opts.colliderMaxY
          : !opts.occluder && topY <= 1.5
            ? topY
            : undefined;
      this.colliders.push({
        id: opts.colliderId,
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        maxY: autoMaxY,
      });
    }
    return mesh;
  }

  private scalePlaneUVs(geo: THREE.PlaneGeometry, w: number, h: number, tileSize: number): void {
    const uv = geo.attributes.uv;
    const sx = w / tileSize;
    const sy = h / tileSize;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
    }
    uv.needsUpdate = true;
  }

  private buildCourtyard(
    stoneMat: THREE.Material,
    brickMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofTileMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    // Enclosed front vestibule courtyard (z: 3.8 to 8.3, x: -4.2 to 4.2)
    const floorGeo = new THREE.PlaneGeometry(8.8, 5.0);
    this.scalePlaneUVs(floorGeo, 8.8, 5.0, 2.2);
    const floor = new THREE.Mesh(floorGeo, stoneMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 6.05);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Traditional courtyard perimeter walls (4.8m tall with tiled eaves so the high starry sky & Full Moon shine above!)
    this.addBox(0.38, 4.8, 4.9, brickMat, -4.1, 2.4, 6.05, {
      colliderId: 'cy-wall-left',
      occluder: true,
    });
    this.addBox(0.38, 4.8, 4.9, brickMat, 4.1, 2.4, 6.05, {
      colliderId: 'cy-wall-right',
      occluder: true,
    });

    // Courtyard side eaves overhanging inward
    const sideEaveL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 5.1), roofTileMat);
    sideEaveL.position.set(-3.65, 4.75, 6.05);
    sideEaveL.rotation.z = -0.25;
    const sideEaveR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 5.1), roofTileMat);
    sideEaveR.position.set(3.65, 4.75, 6.05);
    sideEaveR.rotation.z = 0.25;
    this.scene.add(sideEaveL, sideEaveR);

    // Rear courtyard wall split cleanly around the 2.25m exit doorway (x: -1.125 to +1.125, zero lintel overlap!)
    this.addBox(3.15, 4.8, 0.4, brickMat, -2.7, 2.4, 8.2, {
      colliderId: 'cy-wall-back-left',
      occluder: true,
    });
    this.addBox(3.15, 4.8, 0.4, brickMat, 2.7, 2.4, 8.2, {
      colliderId: 'cy-wall-back-right',
      occluder: true,
    });
    this.addBox(2.25, 2.0, 0.4, brickMat, 0, 3.8, 8.2, { occluder: true });

    const rearEave = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.18, 1.15), roofTileMat);
    rearEave.position.set(0, 4.75, 7.75);
    rearEave.rotation.x = -0.24;
    this.scene.add(rearEave);

    // Dual-world exit beyond outer gate (z > 8.2):
    // 1) Unveiled during EVACUATION -> phantom solid brick dead-end wall ("鬼打墙" literally visualized!)
    // 2) Wearing Red Veil during EVACUATION -> wall vanishes, revealing open moonlit Qinghuai Village outside world!
    this.ghostWallFalseExitGroup = new THREE.Group();
    const falseWallGeo = new THREE.BoxGeometry(2.6, 3.1, 0.32);
    const falseWallMesh = new THREE.Mesh(falseWallGeo, brickMat);
    falseWallMesh.position.set(0, 1.55, 8.36);
    this.ghostWallFalseExitGroup.add(falseWallMesh);
    this.ghostWallFalseExitGroup.visible = false;
    this.scene.add(this.ghostWallFalseExitGroup);

    this.outsideWorldGroup = this.buildOutsideQinghuaiWorld(
      stoneMat,
      brickMat,
      darkWoodMat,
      roofTileMat
    );
    this.outsideWorldGroup.visible = false;
    this.scene.add(this.outsideWorldGroup);

    // Hinged double outer courtyard gate leaves (closed before EVACUATION; swing wide open during EVACUATION)
    const outerLeafGeo = new THREE.BoxGeometry(1.08, 2.82, 0.12);
    const ringGeo = new THREE.TorusGeometry(0.08, 0.018, 8, 16);

    this.outerGateLeftPivot = new THREE.Group();
    this.outerGateLeftPivot.position.set(-1.1, 0, 8.0);
    const outerLeafL = new THREE.Mesh(outerLeafGeo, darkWoodMat);
    outerLeafL.position.set(0.54, 1.41, 0);
    const ringL = new THREE.Mesh(ringGeo, brassMat);
    ringL.position.set(0.88, 1.38, -0.09);
    this.outerGateLeftPivot.add(outerLeafL, ringL);

    this.outerGateRightPivot = new THREE.Group();
    this.outerGateRightPivot.position.set(1.1, 0, 8.0);
    const outerLeafR = new THREE.Mesh(outerLeafGeo, darkWoodMat);
    outerLeafR.position.set(-0.54, 1.41, 0);
    const ringR = new THREE.Mesh(ringGeo, brassMat);
    ringR.position.set(-0.88, 1.38, -0.09);
    this.outerGateRightPivot.add(outerLeafR, ringR);

    this.scene.add(this.outerGateLeftPivot, this.outerGateRightPivot);

    // Removable doorway collider (active before EVACUATION; disabled once EVACUATION starts!)
    this.outerGateBlocker = {
      id: 'outer-gate-blocker',
      minX: -1.16,
      maxX: 1.16,
      minZ: 7.86,
      maxZ: 8.28,
      disabled: false,
    };
    this.colliders.push(this.outerGateBlocker);

    this.interactables.push({
      id: 'outer-gate',
      type: 'gate',
      label: '检查院外大门',
      position: new THREE.Vector3(0, 1.38, 7.75),
      radius: 2.0,
      message: '院门已被铁锁死死扣住，门外青雾弥漫……退路已断。',
    });

    // Bright cold silver moonlight wash in courtyard so walls, plaque, couplets & red threshold read clearly (non-shadow)
    const moonLight = new THREE.PointLight(0x9ec6dc, 9.6, 20.0, 1.12);
    moonLight.position.set(0, 5.2, 5.8);
    this.scene.add(moonLight);
    this.extraRedLights.push({
      light: moonLight,
      baseColor: new THREE.Color(0x9ec6dc),
      baseIntensity: 9.6,
    });
  }

  /**
   * Builds a realistic, fog-integrated 3D Qinghuai Village country lane right beyond the outer gate (z: 8.2 .. 28),
   * sharing the mansion's own PBR stone/brick/wood/tile materials & real starry night sky dome (zero flat cartoons!).
   * Visible ONLY when wearing the Red Veil during EVACUATION (unveiled sees the sealed brick Ghost-Wall!).
   */
  private buildOutsideQinghuaiWorld(
    stoneMat: THREE.Material,
    brickMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofTileMat: THREE.Material
  ): THREE.Group {
    const g = new THREE.Group();

    // Clone stone/wood/brick materials with a subtle cool-moonlit ambient lift so the exterior lane reads clearly
    // in 3D space while STILL fading naturally into scene.fog (zero flat unlit cartoon cutoff!)
    const moonStoneMat = (stoneMat as THREE.MeshStandardMaterial).clone();
    moonStoneMat.emissive = new THREE.Color(0x1b2730);
    moonStoneMat.emissiveIntensity = 0.42;

    const moonBrickMat = (brickMat as THREE.MeshStandardMaterial).clone();
    moonBrickMat.emissive = new THREE.Color(0x161f26);
    moonBrickMat.emissiveIntensity = 0.34;

    const moonWoodMat = (darkWoodMat as THREE.MeshStandardMaterial).clone();
    moonWoodMat.emissive = new THREE.Color(0x1f140d);
    moonWoodMat.emissiveIntensity = 0.36;

    const moonRoofMat = (roofTileMat as THREE.MeshStandardMaterial).clone();
    moonRoofMat.emissive = new THREE.Color(0x131d26);
    moonRoofMat.emissiveIntensity = 0.34;

    // 1) Seamless weathered bluestone lane continuing straight out of the mansion gate (z: 8.2 .. 28)
    const roadGeo = new THREE.PlaneGeometry(3.2, 20.0);
    this.scalePlaneUVs(roadGeo, 3.2, 20.0, 2.2);
    const road = new THREE.Mesh(roadGeo, moonStoneMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.002, 18.2);
    g.add(road);

    // Dark muddy/mossy village earth shoulders flanking the stone road
    const earthTex = createWoodTexture('#1b221a', '#0c100c', 2, 711);
    earthTex.repeat.set(6, 6);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      emissive: 0x0d1412,
      emissiveIntensity: 0.35,
      roughness: 0.96,
      metalness: 0.02,
    });
    const earth = new THREE.Mesh(new THREE.PlaneGeometry(36, 24), earthMat);
    earth.rotation.x = -Math.PI / 2;
    earth.position.set(0, -0.02, 20.0);
    g.add(earth);

    // Low weathered brick roadside walls with tiled coping extending outward from the gate flanks
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 18.0), moonStoneMat);
      curb.position.set(side * 1.74, 0.1, 17.2);
      g.add(curb);

      // Low village courtyard wall flanking left & right (z: 8.4 .. 16.5)
      const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 8.2), moonBrickMat);
      lowWall.position.set(side * 3.1, 0.675, 12.5);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 8.3), moonRoofMat);
      coping.position.set(side * 3.1, 1.4, 12.5);
      g.add(lowWall, coping);
    }

    // 2) Weathered Antique Timber Village Archway ("青 槐 村") at z = 12.6 — looms realistically through the mist!
    const archZ = 12.6;
    for (const side of [-1, 1]) {
      const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.54), moonStoneMat);
      stoneBase.position.set(side * 2.15, 0.22, archZ);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.9, 10), moonWoodMat);
      pillar.position.set(side * 2.15, 2.15, archZ);
      // Side stabilizing timber struts (traditional Chinese pailou braces)
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 1.15), moonWoodMat);
      strut.position.set(side * 2.15, 0.42, archZ);
      g.add(stoneBase, pillar, strut);
    }
    const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.24, 0.24), moonWoodMat);
    lowerBeam.position.set(0, 3.32, archZ);
    const upperBeam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 0.3), moonWoodMat);
    upperBeam.position.set(0, 3.98, archZ);

    // Pitched double-sloped traditional tiled archway roof eaves
    const roofFront = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.14, 0.85), moonRoofMat);
    roofFront.position.set(0, 4.2, archZ - 0.32);
    roofFront.rotation.x = 0.28;
    const roofBack = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.14, 0.85), moonRoofMat);
    roofBack.position.set(0, 4.2, archZ + 0.32);
    roofBack.rotation.x = -0.28;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.18, 0.2), moonRoofMat);
    ridge.position.set(0, 4.38, archZ);
    g.add(lowerBeam, upperBeam, roofFront, roofBack, ridge);

    // Weathered carved wood "青 槐 村" plaque integrated with real fog & subtle moonlight
    const plaqueTex = createPlaqueTexture('青 槐 村');
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      emissive: 0x3b2a14,
      emissiveMap: plaqueTex,
      emissiveIntensity: 0.72,
      roughness: 0.75,
    });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.58), plaqueMat);
    plaque.rotation.y = Math.PI;
    plaque.position.set(0, 3.65, archZ - 0.14);
    g.add(plaque);

    // Real carved palace lanterns + soft radial-gradient additive glow sprites (ZERO cartoon spheres!)
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const gCtx = glowCanvas.getContext('2d')!;
    const rad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
    rad.addColorStop(0, 'rgba(255, 224, 150, 0.92)');
    rad.addColorStop(0.28, 'rgba(255, 178, 86, 0.45)');
    rad.addColorStop(0.62, 'rgba(220, 120, 42, 0.12)');
    rad.addColorStop(1, 'rgba(180, 80, 20, 0)');
    gCtx.fillStyle = rad;
    gCtx.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const glowSpriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.85,
    });

    for (const side of [-1, 1]) {
      const lantern = createPalaceLanternModel();
      lantern.position.set(side * 1.48, 3.28, archZ);
      lantern.scale.setScalar(1.18);
      g.add(lantern);

      const halo = new THREE.Sprite(glowSpriteMat);
      halo.position.set(side * 1.48, 2.7, archZ);
      halo.scale.set(1.55, 1.55, 1);
      g.add(halo);
    }

    // 3) Real 3D Flanking Traditional Qinghuai Village Cottages with pitched tiled roofs & dim warm window panes!
    const warmWindowMat = new THREE.MeshBasicMaterial({
      color: 0xffca74,
      transparent: true,
      opacity: 0.78,
    });
    const houseSpecs: [number, number, number, number, number][] = [
      [-6.2, 13.8, 4.2, 3.2, 5.4],
      [6.4, 14.6, 4.4, 3.3, 5.6],
      [-5.8, 21.0, 4.6, 3.4, 5.2],
      [5.9, 21.6, 4.6, 3.5, 5.2],
    ];
    for (const [hx, hz, hw, hh, hd] of houseSpecs) {
      const house = new THREE.Group();
      house.position.set(hx, 0, hz);

      const body = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), moonBrickMat);
      body.position.y = hh / 2;
      house.add(body);

      // Sloped grey-tiled roof planes overhanging walls
      const slopeW = hw * 0.68;
      const slopeL = new THREE.Mesh(new THREE.BoxGeometry(slopeW, 0.16, hd + 0.8), moonRoofMat);
      slopeL.position.set(-hw * 0.28, hh + 0.42, 0);
      slopeL.rotation.z = 0.38;
      const slopeR = new THREE.Mesh(new THREE.BoxGeometry(slopeW, 0.16, hd + 0.8), moonRoofMat);
      slopeR.position.set(hw * 0.28, hh + 0.42, 0);
      slopeR.rotation.z = -0.38;
      const ridgeH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, hd + 0.86), moonRoofMat);
      ridgeH.position.set(0, hh + 0.92, 0);
      house.add(slopeL, slopeR, ridgeH);

      // Recessed wooden lattice window glowing softly with warm household candlelight facing the road
      const faceSign = hx < 0 ? 1 : -1;
      const wx = faceSign * (hw / 2 + 0.02);
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.98), moonWoodMat);
      winFrame.position.set(wx, 1.72, -0.4);
      const winPane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.72), warmWindowMat);
      winPane.rotation.y = faceSign * (Math.PI / 2);
      winPane.position.set(wx + faceSign * 0.045, 1.72, -0.4);
      house.add(winFrame, winPane);

      g.add(house);
    }

    // 4) Gnarled Ancient Qinghuai Trees (multi-limb dark trunks + organic misty foliage silhouetted against the night sky!)
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x15221b,
      emissive: 0x0c1712,
      emissiveIntensity: 0.4,
      roughness: 0.95,
      metalness: 0.0,
    });
    const treeSpecs: [number, number, number][] = [
      [-3.7, 10.6, 0.95],
      [3.9, 11.2, 1.05],
      [-4.2, 17.0, 1.25],
      [4.4, 17.6, 1.18],
    ];
    for (const [tx, tz, sc] of treeSpecs) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const leanSign = tx < 0 ? 1 : -1;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * sc, 0.24 * sc, 3.4 * sc, 7), moonWoodMat);
      trunk.position.y = 1.65 * sc;
      trunk.rotation.z = -leanSign * 0.08;
      tree.add(trunk);

      // Spreading gnarled boughs reaching slightly over the road
      const limbA = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * sc, 0.11 * sc, 1.9 * sc, 6), moonWoodMat);
      limbA.position.set(leanSign * 0.65 * sc, 3.05 * sc, 0.1 * sc);
      limbA.rotation.z = -leanSign * 0.78;
      const limbB = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * sc, 0.09 * sc, 1.6 * sc, 6), moonWoodMat);
      limbB.position.set(-leanSign * 0.55 * sc, 3.25 * sc, -0.25 * sc);
      limbB.rotation.z = leanSign * 0.68;
      tree.add(limbA, limbB);

      const tufts: [number, number, number, number][] = [
        [0.1 * leanSign * sc, 3.9 * sc, 0, 1.35 * sc],
        [1.15 * leanSign * sc, 3.55 * sc, 0.25 * sc, 0.95 * sc],
        [-0.95 * leanSign * sc, 3.6 * sc, -0.3 * sc, 1.0 * sc],
        [0.4 * leanSign * sc, 4.35 * sc, -0.45 * sc, 0.85 * sc],
      ];
      for (const [cx, cy, cz, r] of tufts) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
        crown.scale.set(1.25, 0.68, 1.1);
        crown.position.set(cx, cy, cz);
        tree.add(crown);
      }
      g.add(tree);
    }

    // 5) Soft Moonlit Ground Mist Wisps hovering over the stone country lane
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = 128;
    mistCanvas.height = 128;
    const mCtx = mistCanvas.getContext('2d')!;
    const mRad = mCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    mRad.addColorStop(0, 'rgba(175, 205, 220, 0.26)');
    mRad.addColorStop(0.55, 'rgba(130, 165, 185, 0.1)');
    mRad.addColorStop(1, 'rgba(100, 130, 150, 0)');
    mCtx.fillStyle = mRad;
    mCtx.fillRect(0, 0, 128, 128);
    const mistTex = new THREE.CanvasTexture(mistCanvas);
    mistTex.colorSpace = THREE.SRGBColorSpace;
    const mistMat = new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    for (const [mx, my, mz, mw, mh] of [
      [-1.1, 0.75, 10.8, 4.6, 1.6],
      [1.3, 0.85, 13.8, 5.2, 1.8],
      [-0.6, 1.0, 16.6, 6.2, 2.2],
    ]) {
      const mist = new THREE.Sprite(mistMat);
      mist.position.set(mx, my, mz);
      mist.scale.set(mw, mh, 1);
      g.add(mist);
    }

    return g;
  }

  private buildMainGateAndThreshold(
    brickMat: THREE.Material,
    plasterMat: THREE.Material,
    redLacquerMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofTileMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    void plasterMat;
    const gateZ = 3.8;
    // Interior side (-Z) of the front entrance facade uses vertical antique mahogany planks (木板护墙),
    // cleanly framed from the adjacent plaster+wainscoting walls; exterior side (+Z) stays bluestone brick!
    const gateWoodWallTex = createWoodTexture('#442416', '#1c0c06', 6, 177);
    gateWoodWallTex.repeat.set(1, 1);
    const gateWoodWallMat = new THREE.MeshStandardMaterial({
      map: gateWoodWallTex,
      roughness: 0.78,
      metalness: 0.06,
    });
    gateWoodWallMat.userData.worldTileSize = 1.5;

    const facadeDualMats = [brickMat, brickMat, brickMat, brickMat, brickMat, gateWoodWallMat];

    // Front mansion facade walls flanking the doorway (doorway width = 2.2m, x: -1.1 to +1.1)
    this.addBox(3.15, 5.6, 0.44, facadeDualMats, -2.68, 2.8, gateZ, {
      colliderId: 'facade-left',
      occluder: true,
    });
    this.addBox(3.15, 5.6, 0.44, facadeDualMats, 2.68, 2.8, gateZ, {
      colliderId: 'facade-right',
      occluder: true,
    });

    // Tall upper mansion gable facade wall above doorway (exact 2.21m width flush with flanking walls — zero overlap!)
    this.addBox(2.21, 2.9, 0.44, facadeDualMats, 0, 4.15, gateZ);

    // Interior vertical timber pilasters cleanly framing the wood-plank entrance wall edges (x = ±4.255)
    this.addBox(0.14, 3.5, 0.08, darkWoodMat, -4.255, 1.75, gateZ - 0.24);
    this.addBox(0.14, 3.5, 0.08, darkWoodMat, 4.255, 1.75, gateZ - 0.24);

    // Traditional double-tier Chinese entrance eaves roof overhang
    const eaves = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 1.4), roofTileMat);
    eaves.position.set(0, 3.82, gateZ + 0.36);
    eaves.rotation.x = 0.22;
    const upperEaves = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.2, 1.25), roofTileMat);
    upperEaves.position.set(0, 5.15, gateZ + 0.32);
    upperEaves.rotation.x = 0.18;
    this.scene.add(eaves, upperEaves);

    // Doorframe red lacquer jambs & header
    this.addBox(0.18, 2.72, 0.48, redLacquerMat, -1.12, 1.36, gateZ);
    this.addBox(0.18, 2.72, 0.48, redLacquerMat, 1.12, 1.36, gateZ);
    this.addBox(2.5, 0.2, 0.52, redLacquerMat, 0, 2.72, gateZ);

    // Mansion Plaque "沈 府" above doorway with subtle aged-gold readability
    const plaqueTex = createPlaqueTexture('沈  府');
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      emissive: new THREE.Color(0x3a2b12),
      emissiveMap: plaqueTex,
      emissiveIntensity: 0.45,
      roughness: 0.58,
      metalness: 0.25,
    });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.6, 0.08), plaqueMat);
    plaque.position.set(0, 3.16, gateZ + 0.26);
    plaque.rotation.x = 0.08;
    this.scene.add(plaque);

    // Flanking stone drum piers (抱鼓石) + pair of wedding gate candle lanterns on top
    const stonePierMat = new THREE.MeshStandardMaterial({
      color: 0x3b4447,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.addBox(0.42, 0.72, 0.52, stonePierMat, -1.42, 0.36, gateZ + 0.36, {
      colliderId: 'pier-left',
    });
    this.addBox(0.42, 0.72, 0.52, stonePierMat, 1.42, 0.36, gateZ + 0.36, {
      colliderId: 'pier-right',
    });

    // Wedding couplets (大红婚联) flanking the main gate + horizontal banner (横批)
    const leftCoupletMat = new THREE.MeshStandardMaterial({
      map: createCoupletTexture('花烛长明迎玉女'),
      roughness: 0.82,
    });
    const rightCoupletMat = new THREE.MeshStandardMaterial({
      map: createCoupletTexture('红妆永驻伴郎君'),
      roughness: 0.82,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      map: createHorizontalBannerTexture('永结同心'),
      roughness: 0.82,
    });

    const coupletL = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.72), leftCoupletMat);
    coupletL.position.set(-1.38, 1.72, gateZ + 0.25);
    const coupletR = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.72), rightCoupletMat);
    coupletR.position.set(1.38, 1.72, gateZ + 0.25);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.32), bannerMat);
    banner.position.set(0, 2.74, gateZ + 0.27);
    this.scene.add(coupletL, coupletR, banner);

    // Draped crimson wedding silk & red silk rosette ball (大门大红绣球彩绸)
    const gateRosette = this.createSilkFestoon(2.3, brassMat);
    gateRosette.position.set(0, 2.58, gateZ + 0.28);
    this.scene.add(gateRosette);

    // Pair of glowing red wedding porch lanterns sitting on the stone piers (emissive glow, zero extra PointLight!)
    const miniLanternMat = new THREE.MeshStandardMaterial({
      color: 0xc91a16,
      emissive: new THREE.Color(0xd61e14),
      emissiveIntensity: 1.5,
      roughness: 0.7,
    });
    for (const sx of [-1.42, 1.42]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.06, 8), darkWoodMat);
      stand.position.set(sx, 0.75, gateZ + 0.36);
      const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.28, 10), miniLanternMat);
      globe.position.set(sx, 0.92, gateZ + 0.36);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.08, 10), darkWoodMat);
      cap.position.set(sx, 1.09, gateZ + 0.36);
      this.scene.add(stand, globe, cap);
    }

    // Two heavy double wooden gate leaves (half-open inward inviting player into corridor)
    const leafGeo = new THREE.BoxGeometry(1.02, 2.55, 0.09);
    const knockerGeo = new THREE.TorusGeometry(0.075, 0.016, 8, 16);
    const doorXiMat = new THREE.MeshStandardMaterial({
      map: createDoubleHappinessTexture(),
      transparent: true,
      roughness: 0.78,
      depthWrite: false,
    });
    const doorXiGeo = new THREE.PlaneGeometry(0.56, 0.56);

    const leftGatePivot = new THREE.Group();
    leftGatePivot.position.set(-1.04, 0, gateZ - 0.14);
    const leftLeaf = new THREE.Mesh(leafGeo, redLacquerMat);
    leftLeaf.position.set(0.51, 1.34, 0);
    leftLeaf.castShadow = true;
    leftLeaf.receiveShadow = true;
    const leftKnocker = new THREE.Mesh(knockerGeo, brassMat);
    leftKnocker.position.set(0.84, 1.32, 0.06);
    const leftXi = new THREE.Mesh(doorXiGeo, doorXiMat);
    leftXi.position.set(0.51, 1.72, 0.055);
    leftGatePivot.add(leftLeaf, leftKnocker, leftXi);
    leftGatePivot.rotation.y = 1.44; // Pushed wide inward with clean center passage
    this.scene.add(leftGatePivot);
    leftGatePivot.updateMatrixWorld(true);
    const leftGateBox = new THREE.Box3().setFromObject(leftLeaf);
    this.colliders.push({
      id: 'main-gate-leaf-left',
      minX: leftGateBox.min.x,
      maxX: leftGateBox.max.x,
      minZ: leftGateBox.min.z,
      maxZ: leftGateBox.max.z,
    });

    const rightGatePivot = new THREE.Group();
    rightGatePivot.position.set(1.04, 0, gateZ - 0.14);
    const rightLeaf = new THREE.Mesh(leafGeo, redLacquerMat);
    rightLeaf.position.set(-0.51, 1.34, 0);
    rightLeaf.castShadow = true;
    rightLeaf.receiveShadow = true;
    const rightKnocker = new THREE.Mesh(knockerGeo, brassMat);
    rightKnocker.position.set(-0.84, 1.32, 0.06);
    const rightXi = new THREE.Mesh(doorXiGeo, doorXiMat);
    rightXi.position.set(-0.51, 1.72, 0.055);
    rightGatePivot.add(rightLeaf, rightKnocker, rightXi);
    rightGatePivot.rotation.y = -1.44; // Pushed wide inward symmetrically
    this.scene.add(rightGatePivot);
    rightGatePivot.updateMatrixWorld(true);
    const rightGateBox = new THREE.Box3().setFromObject(rightLeaf);
    this.colliders.push({
      id: 'main-gate-leaf-right',
      minX: rightGateBox.min.x,
      maxX: rightGateBox.max.x,
      minZ: rightGateBox.min.z,
      maxZ: rightGateBox.max.z,
    });

    // RED THRESHOLD (红色门槛) across the main doorway — raised vermilion wooden sill
    const threshold = this.addBox(2.24, 0.16, 0.24, redLacquerMat, 0, 0.08, gateZ + 0.02, {
      castShadow: true,
      receiveShadow: true,
    });
    // Dark bottom shoe base under threshold
    this.addBox(2.3, 0.04, 0.3, darkWoodMat, 0, 0.02, gateZ + 0.02);
    threshold.name = 'red-threshold';

    // V1.3 Dynamic Red Threshold Barrier (seals front courtyard escape once brass key is picked up!)
    const barrierMat = new THREE.MeshBasicMaterial({
      map: createBarrierSealTexture(),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.redThresholdBarrierMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 2.62), barrierMat);
    this.redThresholdBarrierMesh.position.set(0, 1.38, gateZ + 0.02);
    this.redThresholdBarrierMesh.visible = false;
    this.scene.add(this.redThresholdBarrierMesh);

    this.redThresholdBarrierCollider = {
      id: 'red-threshold-barrier',
      minX: -1.18,
      maxX: 1.18,
      minZ: gateZ - 0.12,
      maxZ: gateZ + 0.18,
      disabled: true,
    };
    this.colliders.push(this.redThresholdBarrierCollider);

    this.interactables.push({
      id: 'red-threshold',
      type: 'clue',
      label: '查看红色门槛',
      position: new THREE.Vector3(0, 0.22, gateZ + 0.15),
      radius: 1.85,
      message: '朱漆门槛冰冷刺骨，上面似乎残留着几道干涸的暗红划痕……',
    });
  }

  private buildCorridor(
    floorWoodMat: THREE.Material,
    brickMat: THREE.Material,
    plasterMat: THREE.Material,
    darkWoodMat: THREE.Material,
    redLacquerMat: THREE.Material
  ): void {
    // Corridor spans z = 3.8 down to z = -16.2 (length = 20.0m), width = 3.7m (x: -1.85 to +1.85)
    const corridorLen = 20.0;
    const corridorCenterZ = -6.2;
    const halfW = 1.85;
    const wallH = 3.5;

    // Floorboards (world-scale UVs so wood planks never stretch!)
    const corrFloorGeo = new THREE.PlaneGeometry(halfW * 2, corridorLen);
    this.scalePlaneUVs(corrFloorGeo, halfW * 2, corridorLen, 2.0);
    const floor = new THREE.Mesh(corrFloorGeo, floorWoodMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, corridorCenterZ);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Embroidered crimson wedding runner carpet (大红金边喜毯) running down the entire corridor!
    const carpetMat = new THREE.MeshStandardMaterial({
      map: createWeddingCarpetTexture(),
      roughness: 0.92,
      metalness: 0.04,
    });
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.42, corridorLen - 1.1), carpetMat);
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.008, corridorCenterZ + 0.1);
    carpet.receiveShadow = true;
    this.scene.add(carpet);

    // Scattered red paper scraps & messy funeral petals along corridor floor (True chaotic reality ONLY!)
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xa41216,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const petalGeo = new THREE.PlaneGeometry(0.065, 0.05);
    for (let i = 0; i < 48; i++) {
      const px = Math.sin(i * 17.3) * 1.38;
      const pz = 3.2 - (i / 48) * 18.2 + Math.cos(i * 7.1) * 0.25;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.rotation.x = -Math.PI / 2;
      petal.rotation.z = (i * 1.17) % (Math.PI * 2);
      petal.position.set(px, 0.013, pz);
      this.realityChaosGroup.add(petal);
    }

    // Ceiling planks (world-scale UVs!)
    const corrCeilGeo = new THREE.PlaneGeometry(halfW * 2, corridorLen);
    this.scalePlaneUVs(corrCeilGeo, halfW * 2, corridorLen, 1.6);
    const ceiling = new THREE.Mesh(corrCeilGeo, darkWoodMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, wallH, corridorCenterZ);
    ceiling.receiveShadow = false;
    this.scene.add(ceiling);

    // Segmented Left & Right Corridor Walls with clean 1.5m doorway openings:
    // - Left wall opens at z ∈ [-11.95, -10.45] -> West Wing (西厢房)
    // - Right wall opens at z ∈ [-8.75, -7.25] -> East Wing (东厢房)
    const doorH = 2.45;
    const addCorridorWallSeg = (
      sideX: number,
      zStart: number,
      zEnd: number,
      idPrefix: string,
      matOverride?: THREE.Material | THREE.Material[]
    ) => {
      const len = zEnd - zStart;
      const cz = (zStart + zEnd) * 0.5;
      // Unified orderly interior wall finish (skirting + wood wainscoting + clean plaster + cornice — NO interior brick!)
      this.addBox(0.24, wallH, len, matOverride ?? plasterMat, sideX, wallH / 2, cz, {
        colliderId: `${idPrefix}-wall`,
        occluder: true,
      });
    };

    // Dual-face materials for the short corridor end walls sticking out into the Backyard (z ∈ [-16.2, -15.8]):
    // exterior side facing Backyard is bluestone brick; interior side facing Corridor is plaster!
    const corrEndLeftDualMats = [plasterMat, brickMat, brickMat, brickMat, brickMat, brickMat];
    const corrEndRightDualMats = [brickMat, plasterMat, brickMat, brickMat, brickMat, brickMat];

    // Left wall (x = -1.97):
    // - South section z ∈ [-8.8, +3.8] is OPEN and merged directly with Zone A (wide open West Hall!)
    // - North section z ∈ [-16.2, -8.8] encloses West Wing with doorway at z ∈ [-11.95, -10.45]
    addCorridorWallSeg(-halfW - 0.12, -10.45, -8.8, 'corridor-wall-l-s');
    addCorridorWallSeg(-halfW - 0.12, -15.8, -11.95, 'corridor-wall-l-n');
    addCorridorWallSeg(-halfW - 0.12, -16.2, -15.8, 'corridor-wall-l-back', corrEndLeftDualMats);
    this.addBox(0.24, wallH - doorH, 1.5, plasterMat, -halfW - 0.12, doorH + (wallH - doorH) / 2, -11.2, {
      occluder: true,
    });
    this.addBox(0.28, doorH, 0.1, darkWoodMat, -halfW - 0.12, doorH / 2, -11.95);
    this.addBox(0.28, doorH, 0.1, darkWoodMat, -halfW - 0.12, doorH / 2, -10.45);
    this.addBox(0.3, 0.12, 1.66, redLacquerMat, -halfW - 0.12, doorH + 0.04, -11.2);

    // Right wall (x = +1.97):
    // - Front Old Kitchen door at z ∈ [-2.35, -0.85] (Zone B)
    // - East Wing door at z ∈ [-8.75, -7.25]
    addCorridorWallSeg(halfW + 0.12, -0.85, 3.8, 'corridor-wall-r-front');
    this.addBox(0.24, wallH - doorH, 1.5, plasterMat, halfW + 0.12, doorH + (wallH - doorH) / 2, -1.6, {
      occluder: true,
    });
    this.addBox(0.28, doorH, 0.1, darkWoodMat, halfW + 0.12, doorH / 2, -2.35);
    this.addBox(0.28, doorH, 0.1, darkWoodMat, halfW + 0.12, doorH / 2, -0.85);
    this.addBox(0.3, 0.12, 1.66, redLacquerMat, halfW + 0.12, doorH + 0.04, -1.6);

    addCorridorWallSeg(halfW + 0.12, -7.25, -2.35, 'corridor-wall-r-s');
    addCorridorWallSeg(halfW + 0.12, -15.8, -8.75, 'corridor-wall-r-n');
    addCorridorWallSeg(halfW + 0.12, -16.2, -15.8, 'corridor-wall-r-back', corrEndRightDualMats);
    this.addBox(0.24, wallH - doorH, 1.5, plasterMat, halfW + 0.12, doorH + (wallH - doorH) / 2, -8.0, {
      occluder: true,
    });
    this.addBox(0.28, doorH, 0.1, darkWoodMat, halfW + 0.12, doorH / 2, -8.75);
    this.addBox(0.28, doorH, 0.1, darkWoodMat, halfW + 0.12, doorH / 2, -7.25);
    this.addBox(0.3, 0.12, 1.66, redLacquerMat, halfW + 0.12, doorH + 0.04, -8.0);

    // Clear antique gold-on-black room plaques mounted above Corridor doorways so players immediately recognize each room!
    const addCorridorDoorPlaque = (title: string, px: number, pz: number, rotY: number) => {
      const tex = createPlaqueTexture(title);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(0x4a3516),
        emissiveMap: tex,
        emissiveIntensity: 0.58,
        roughness: 0.55,
        metalness: 0.22,
      });
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.38, 0.05), mat);
      plaque.position.set(px, 2.86, pz);
      plaque.rotation.y = rotY;
      this.scene.add(plaque);
    };
    addCorridorDoorPlaque('西  厢  房', -halfW + 0.04, -11.2, Math.PI / 2);
    addCorridorDoorPlaque('东  厢  房', halfW - 0.04, -8.0, -Math.PI / 2);
    addCorridorDoorPlaque('老  灶  房', halfW - 0.04, -1.6, -Math.PI / 2);

    // Horizontal dark wood top cornice trim rails (left rail only where left corridor wall exists z ∈ [-16.2, -8.8]!)
    this.addBox(0.1, 0.12, 7.36, darkWoodMat, -halfW + 0.06, wallH - 0.07, -12.5);
    this.addBox(0.1, 0.12, corridorLen - 0.04, darkWoodMat, halfW - 0.06, wallH - 0.07, corridorCenterZ);

    // Structural wooden pillars & ceiling crossbeams every 3.2m
    // For z > -8.8 (merged wide open West Hall), omit left middle pillars & span ceiling crossbeams across the full hall!
    const pillarZList = [3.2, 0.0, -3.2, -6.4, -9.6, -12.8, -15.8];
    const pillarGeo = new THREE.BoxGeometry(0.18, wallH - 0.02, 0.18);
    const beamGeo = new THREE.BoxGeometry(halfW * 2 - 0.04, 0.22, 0.2);
    const wideHallBeamGeo = new THREE.BoxGeometry(9.92, 0.22, 0.2); // Spans X ∈ [-8.08, +1.84] across merged West Hall!
    const pillarXiMat = new THREE.MeshStandardMaterial({
      map: createDoubleHappinessTexture(),
      transparent: true,
      roughness: 0.8,
      depthWrite: false,
    });
    const pillarXiGeo = new THREE.PlaneGeometry(0.24, 0.24);
    const silkRibbonMat = new THREE.MeshStandardMaterial({
      color: 0x9c1116,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });

    for (let idx = 0; idx < pillarZList.length; idx++) {
      const pz = pillarZList[idx];
      const inOpenHall = pz > -8.8;

      const rightPillar = new THREE.Mesh(pillarGeo, redLacquerMat);
      rightPillar.position.set(halfW - 0.098, wallH / 2, pz);
      rightPillar.castShadow = pz > -3.5 && pz < 3.0;
      rightPillar.receiveShadow = true;
      this.scene.add(rightPillar);

      if (inOpenHall) {
        // Pillar sits cleanly against far West Hall outer wall (-8.02), leaving the entire merged hall unobstructed!
        const westHallPillar = new THREE.Mesh(pillarGeo, redLacquerMat);
        westHallPillar.position.set(-7.99, wallH / 2, pz);
        westHallPillar.receiveShadow = true;
        const wideBeam = new THREE.Mesh(wideHallBeamGeo, darkWoodMat);
        wideBeam.position.set(-3.12, wallH - 0.12, pz);
        wideBeam.receiveShadow = true;
        this.scene.add(westHallPillar, wideBeam);
      } else {
        const leftPillar = new THREE.Mesh(pillarGeo, redLacquerMat);
        leftPillar.position.set(-halfW + 0.098, wallH / 2, pz);
        leftPillar.receiveShadow = true;
        const beam = new THREE.Mesh(beamGeo, darkWoodMat);
        beam.position.set(0, wallH - 0.12, pz);
        beam.receiveShadow = true;
        this.scene.add(leftPillar, beam);
      }

      // Small red "囍" paper-cut emblems pasted on alternating corridor pillars
      if (idx % 2 === 1) {
        if (!inOpenHall) {
          const xiL = new THREE.Mesh(pillarXiGeo, pillarXiMat);
          xiL.position.set(-halfW + 0.195, 1.95, pz);
          xiL.rotation.y = Math.PI / 2;
          this.scene.add(xiL);
        }
        const xiR = new THREE.Mesh(pillarXiGeo, pillarXiMat);
        xiR.position.set(halfW - 0.195, 1.95, pz);
        xiR.rotation.y = -Math.PI / 2;
        this.scene.add(xiR);
      }

      // Draped crimson silk ribbons & wedding rosettes hanging under beams
      if (pz === -3.2 || pz === -6.4 || pz === -12.8) {
        const festoon = this.createSilkFestoon(halfW * 1.9, new THREE.MeshStandardMaterial({
          color: 0xc29842,
          roughness: 0.45,
          metalness: 0.65,
        }));
        festoon.position.set(0, wallH - 0.24, pz);
        this.scene.add(festoon);
        this.swayingSilks.push({ obj: festoon, phase: idx * 1.1 });

        // Vertical hanging red silk streamers down existing solid pillars
        const streamerGeo = new THREE.PlaneGeometry(0.14, 1.45);
        if (!inOpenHall) {
          const sL = new THREE.Mesh(streamerGeo, silkRibbonMat);
          sL.position.set(-halfW + 0.21, wallH - 1.0, pz + 0.06);
          this.scene.add(sL);
        }
        const sR = new THREE.Mesh(streamerGeo, silkRibbonMat);
        sR.position.set(halfW - 0.21, wallH - 1.0, pz + 0.06);
        this.scene.add(sR);
      }
    }
  }

  private buildSwayingLanterns(brassMat: THREE.Material): void {
    // 3 precariously hanging red wedding lanterns down the 20m corridor:
    // Front & rear carry wide-range non-shadow PointLights; center lantern glows via bright emissive globe
    // (cuts PointLight shader passes & avoids 6-face shadow cubemap overhead!).
    this.createLantern(0, 3.45, 0.5, '囍', true, 0.0, 1.48, 0.22, brassMat);
    this.createLantern(0, 3.45, -6.2, '沈', false, 1.9, 1.32, 0.26, brassMat);
    this.createLantern(0, 3.45, -12.8, '囍', true, 3.6, 1.56, 0.24, brassMat);
  }

  private registerPrecariousRoomLamps(): void {
    const worldPos = new THREE.Vector3();
    const claimedLights = new Set<THREE.PointLight>();
    let idx = 0;

    this.scene.traverse((obj) => {
      const swayPivot = obj.userData?.swayPivot as THREE.Object3D | undefined;
      const glowMat = obj.userData?.glowMat as THREE.MeshStandardMaterial | undefined;
      if (!swayPivot || !glowMat) return;

      const isSconce = obj.userData.lampKind === 'sconce';
      const cordLen = (obj.userData.cordLen as number | undefined) ?? 0.74;
      const baseEmissive = (obj.userData.baseEmissive as number | undefined) ?? 1.8;

      obj.updateMatrixWorld(true);
      obj.getWorldPosition(worldPos);

      let pairedLight: PrecariousRoomLamp['pairedLight'];
      if (!isSconce) {
        let bestDist = 3.2;
        let bestExtra: { light: THREE.PointLight; baseColor: THREE.Color; baseIntensity: number } | undefined;
        for (const extra of this.extraRedLights) {
          if (claimedLights.has(extra.light)) continue;
          const d = extra.light.position.distanceTo(worldPos);
          if (d < bestDist) {
            bestDist = d;
            bestExtra = extra;
          }
        }
        if (bestExtra) {
          claimedLights.add(bestExtra.light);
          pairedLight = {
            light: bestExtra.light,
            basePos: bestExtra.light.position.clone(),
            baseColor: bestExtra.baseColor,
            baseIntensity: bestExtra.baseIntensity,
          };
        }
      }

      const sign = idx % 2 === 0 ? 1 : -1;
      this.precariousLamps.push({
        worldZ: worldPos.z,
        pivot: swayPivot,
        glowMat,
        baseEmissive,
        cordLen,
        isSconce,
        phase: 0.7 + idx * 1.47,
        speed: isSconce ? 1.85 + (idx % 3) * 0.24 : 1.38 + (idx % 3) * 0.18,
        amplitude: isSconce ? 0.21 + (idx % 2) * 0.05 : 0.23 + (idx % 3) * 0.035,
        biasZ: sign * (0.065 + (idx % 3) * 0.018),
        biasX: -sign * (0.04 + (idx % 2) * 0.025),
        pairedLight,
      });
      idx++;
    });
  }

  private createLantern(
    x: number,
    ceilingY: number,
    z: number,
    char: string,
    withPointLight: boolean,
    phase: number,
    speed: number,
    amplitude: number,
    brassMat: THREE.Material
  ): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, ceilingY, z);

    // Hanging cord
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.65, 6),
      new THREE.MeshBasicMaterial({ color: 0x161210 })
    );
    cord.position.y = -0.325;
    pivot.add(cord);

    const lanternY = -0.85;

    // Slightly lopsided hanging lantern body (like an old frayed cord slipping off-kilter!)
    const cageGroup = new THREE.Group();
    cageGroup.position.y = lanternY;
    cageGroup.rotation.set(-0.05, 0, (phase % 2 > 1 ? -1 : 1) * 0.11);

    // Top & bottom caps
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x1b0b09,
      roughness: 0.6,
      metalness: 0.3,
    });
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.06, 12), capMat);
    topCap.position.y = 0.22;
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.06, 12), capMat);
    botCap.position.y = -0.22;
    cageGroup.add(topCap, botCap);

    // Glowing paper lantern globe (stretched sphere/barrel)
    const paperTex = createLanternPaperTexture(char);
    const lanternMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      emissive: new THREE.Color(0xd61e12),
      emissiveMap: paperTex,
      emissiveIntensity: 1.55,
      roughness: 0.75,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), lanternMat);
    body.scale.set(1.0, 1.05, 1.0);
    cageGroup.add(body);

    // Gold tassel collar & crimson silk tassel underneath
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.05, 8), brassMat);
    collar.position.y = -0.27;
    const tassel = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.26, 8),
      new THREE.MeshStandardMaterial({
        color: 0x8f1111,
        emissive: 0x260404,
        roughness: 0.9,
      })
    );
    tassel.position.y = -0.4;
    tassel.rotation.z = -0.08;
    cageGroup.add(collar, tassel);
    pivot.add(cageGroup);

    // Wide warm amber-red PointLight (non-shadow: avoids 6-face cubemap shadow pass per frame!)
    const baseIntensity = 7.8;
    let light: THREE.PointLight | undefined;
    if (withPointLight) {
      light = new THREE.PointLight(0xff522e, baseIntensity, 19.5, 1.28);
      light.position.set(0, lanternY, 0);
      light.castShadow = false;
      pivot.add(light);
    }

    this.scene.add(pivot);
    this.lanterns.push({
      pivot,
      light,
      glowMat: lanternMat,
      baseEmissive: 1.6,
      baseIntensity,
      phase,
      speed,
      amplitude,
      biasZ: (phase % 2 > 1 ? -1 : 1) * 0.075,
      biasX: 0.045 * Math.cos(phase + 0.6),
    });
  }

  /**
   * Builds a hideable antique wooden wardrobe against the right corridor wall.
   * Features slatted double doors so the player can peer out into the corridor while hidden!
   */
  private buildHideableWardrobe(
    darkWoodMat: THREE.Material,
    redLacquerMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    void darkWoodMat;
    void redLacquerMat;
    void brassMat;
    const cx = 1.32;
    const cz = -5.2;
    const depthX = 0.92; // protrudes from right wall (1.85 -> 0.86)
    const widthZ = 1.36;

    const { group, doorPivotLeft, doorPivotRight, bloodMarks } = buildVisibleWardrobeMesh();
    group.position.set(cx, 0, cz);
    this.scene.add(group);

    // Wardrobe AABB collider
    this.colliders.push({
      id: 'wardrobe',
      minX: cx - depthX / 2,
      maxX: cx + depthX / 2,
      minZ: cz - widthZ / 2,
      maxZ: cz + widthZ / 2,
    });

    this.interactables.push({
      id: 'wardrobe',
      type: 'hide',
      hideSpotId: 'wardrobe',
      label: '躲进木衣柜',
      position: new THREE.Vector3(cx - depthX / 2 - 0.1, 1.35, cz),
      radius: 2.1,
      object: group,
    });

    this.hidingSpots.push({
      id: 'wardrobe',
      name: '老木衣柜',
      insidePos: new THREE.Vector3(cx + 0.05, 1.48, cz),
      outsidePos: new THREE.Vector3(cx - depthX / 2 - 0.58, 1.62, cz),
      lookYaw: Math.PI / 2,
      maxYawDelta: 0.62,
      isInside: false,
      peekHint: '你躲进了老木衣柜！鬼新娘停在柜门外时，请务必按住【屏息】。',
      doorPivotLeft,
      doorPivotRight,
      doorOpenAmount: 0,
      rattleAmount: 0,
      bloodMarks,
    });
  }

  /**
   * Builds a traditional draped Chinese wedding red silk festoon with center
   * pleated silk ball (大红绣球) and dangling gold-tipped tassels.
   */
  private createSilkFestoon(spanWidth: number, brassMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const silkMat = new THREE.MeshStandardMaterial({
      color: 0xa61217,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const half = spanWidth / 2;
    const segments = 2;
    for (const side of [-1, 1]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, -0.05, 0),
        new THREE.Vector3(side * half * 0.5, -0.44, 0.04),
        new THREE.Vector3(side * half, 0.02, 0)
      );
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.042, 6, false), silkMat);
      group.add(tube);
    }

    // Center red wedding silk rosette ball (大红绣球)
    const rosette = new THREE.Mesh(new THREE.IcosahedronGeometry(0.145, 1), silkMat);
    rosette.position.set(0, -0.1, 0.03);
    group.add(rosette);

    // Two hanging silk ribbons + gold beads below the rosette
    for (const sx of [-0.055, 0.055]) {
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.42), silkMat);
      ribbon.position.set(sx, -0.35, 0.03);
      ribbon.rotation.z = sx > 0 ? -0.12 : 0.12;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), brassMat);
      bead.position.set(sx * 1.4, -0.56, 0.03);
      group.add(ribbon, bead);
    }

    // Avoid unused warning while keeping crisp geometry
    void segments;
    return group;
  }

  /**
   * Adds Chinese wedding dowry chests (嫁妆箱), embroidered bridal shoes (绣花鞋),
   * wedding procession placard (迎亲牌), and floating spirit-layer confetti.
   */
  private buildWeddingProps(
    darkWoodMat: THREE.Material,
    redLacquerMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    void brassMat;
    const chestTex = createDowryChestTexture();
    const chestFrontMat = new THREE.MeshStandardMaterial({
      map: chestTex,
      roughness: 0.62,
      metalness: 0.12,
    });
    const chestSideMat = redLacquerMat;
    const chestMats = [
      chestFrontMat, // +X (facing corridor when against left wall)
      chestSideMat,
      chestSideMat,
      chestSideMat,
      chestSideMat,
      chestSideMat,
    ];

    // 1. Stacked red wedding dowry chests against the left corridor wall (z = -3.4)
    const chestBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.96), chestMats);
    chestBase.position.set(-1.5, 0.28, -3.45);
    chestBase.receiveShadow = true;
    this.scene.add(chestBase);

    const chestTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.74), chestMats);
    chestTop.position.set(-1.52, 0.77, -3.48);
    chestTop.rotation.y = 0.06;
    this.scene.add(chestTop);

    this.colliders.push({
      id: 'dowry-left',
      minX: -1.85,
      maxX: -1.16,
      minZ: -3.96,
      maxZ: -2.94,
    });

    this.interactables.push({
      id: 'dowry-shoes',
      type: 'clue',
      label: '查看旧嫁妆箱',
      position: new THREE.Vector3(-1.42, 0.86, -3.45),
      radius: 1.85,
      message: '一口积满灰尘的朱漆嫁妆箱，盖面上隐隐透出一缕阴寒金气……披上红盖头看看吧。',
    });

    // 2. Wedding dowry chest & "迎亲" ceremonial wooden placard against the right wall (z = -10.8)
    const chestRightMats = [
      chestSideMat,
      chestFrontMat, // -X facing corridor
      chestSideMat,
      chestSideMat,
      chestSideMat,
      chestSideMat,
    ];
    const chestRight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.54, 0.92), chestRightMats);
    chestRight.position.set(1.52, 0.27, -10.65);
    this.scene.add(chestRight);

    // Ceremonial red wedding procession placard ("迎 亲") leaning near the right pillar
    const placardGroup = new THREE.Group();
    placardGroup.position.set(1.62, 0, -9.85);
    placardGroup.rotation.y = -Math.PI / 2 - 0.18;
    placardGroup.rotation.x = -0.14;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.95, 8), darkWoodMat);
    pole.position.y = 0.98;
    const boardMat = new THREE.MeshStandardMaterial({
      map: createCoupletTexture('迎亲'),
      roughness: 0.72,
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.045), boardMat);
    board.position.y = 1.62;
    placardGroup.add(pole, board);
    this.scene.add(placardGroup);

    this.colliders.push({
      id: 'dowry-right',
      minX: 1.18,
      maxX: 1.85,
      minZ: -11.15,
      maxZ: -10.15,
    });

    this.interactables.push({
      id: 'wedding-placard',
      type: 'clue',
      label: '查看迎亲执事牌',
      position: new THREE.Vector3(1.52, 1.45, -9.88),
      radius: 1.95,
      message: '红漆「迎亲」木牌沾满灰尘，却透着一股刚从阴雾里抬进院子的寒气。',
    });

    // 3. Eerie floating crimson paper-cut "囍" spirits along corridor (ONLY visible on LAYER_SPIRIT!)
    const spiritXiMat = new THREE.MeshBasicMaterial({
      map: createDoubleHappinessTexture(),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const floaterCoords = [
      [-0.85, 2.25, -1.8],
      [0.9, 1.95, -7.2],
      [-0.75, 2.35, -12.4],
      [0.82, 2.15, -14.6],
    ];
    floaterCoords.forEach(([fx, fy, fz], i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), spiritXiMat);
      mesh.position.set(fx, fy, fz);
      mesh.layers.set(LAYER_SPIRIT);
      this.scene.add(mesh);
      this.spiritFloaters.push({ obj: mesh, baseY: fy, phase: i * 1.6 });
    });
  }

  private buildEndBridalDoor(
    redLacquerMat: THREE.Material,
    darkWoodMat: THREE.Material,
    brickMat: THREE.Material,
    plasterMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    const endZ = -16.15;

    // Back bridal shrine wall: +Z (index 4) is unified interior wall behind altar; -Z (index 5) is exterior bluestone brick facing Backyard!
    const endWallDualMats = [brickMat, brickMat, brickMat, brickMat, plasterMat, brickMat];
    this.addBox(4.0, 3.6, 0.3, endWallDualMats, 0, 1.8, endZ - 0.12, {
      colliderId: 'corridor-wall-end',
      occluder: true,
    });
    void redLacquerMat;

    // Bridal hall wedding couplets flanking the center altar shrine wall
    const innerCoupletL = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 1.65),
      new THREE.MeshStandardMaterial({
        map: createCoupletTexture('一拜天地入沈门'),
        roughness: 0.82,
      })
    );
    innerCoupletL.position.set(-1.18, 1.56, endZ + 0.045);

    const innerCoupletR = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 1.65),
      new THREE.MeshStandardMaterial({
        map: createCoupletTexture('二拜高堂永不离'),
        roughness: 0.82,
      })
    );
    innerCoupletR.position.set(1.18, 1.56, endZ + 0.045);
    this.scene.add(innerCoupletL, innerCoupletR);

    // Red silk rosette festoon draped above the bridal shrine wall
    const endFestoon = this.createSilkFestoon(2.45, brassMat);
    endFestoon.position.set(0, 2.66, endZ + 0.12);
    this.scene.add(endFestoon);

    // Large gold-bordered red "囍" paper-cut centered on the dark carved shrine wall
    const xiMat = new THREE.MeshStandardMaterial({
      map: createDoubleHappinessTexture(),
      transparent: true,
      roughness: 0.82,
      depthWrite: false,
    });
    const xiPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), xiMat);
    xiPlane.position.set(0, 1.88, endZ + 0.045);
    this.scene.add(xiPlane);

    // Wooden wedding altar table (拜堂喜桌) in front of the bridal door
    const tableZ = endZ + 0.62;
    this.addBox(1.56, 0.08, 0.58, darkWoodMat, 0, 0.88, tableZ, {
      colliderId: 'end-altar-table',
    });

    // Embroidered crimson silk altar cloth (大红绣金「囍」字桌围) draped over the front
    const altarCloth = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.84),
      new THREE.MeshStandardMaterial({
        map: createAltarClothTexture(),
        roughness: 0.78,
      })
    );
    altarCloth.position.set(0, 0.44, tableZ + 0.295);
    this.scene.add(altarCloth);

    const legGeo = new THREE.BoxGeometry(0.08, 0.86, 0.08);
    const legCoords = [
      [-0.68, 0.43, tableZ - 0.22],
      [0.68, 0.43, tableZ - 0.22],
      [-0.68, 0.43, tableZ + 0.22],
      [0.68, 0.43, tableZ + 0.22],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = new THREE.Mesh(legGeo, darkWoodMat);
      leg.position.set(lx, ly, lz);
      this.scene.add(leg);
    }

    // 04. Ornate Turned-Bronze Dragon-Phoenix Candlesticks, 3-Legged Bronze Censer & Nuptial Goblets (拜天地烛台与供桌!)
    const altarProps = createCeremonialAltarProps(0.92, tableZ);
    this.scene.add(altarProps.group);

    // Warm ceremonial altar glow (non-shadow) illuminating candlesticks, censer & couplets
    const altarLight = new THREE.PointLight(0xff6030, 4.4, 8.2, 1.4);
    altarLight.position.set(0, 1.82, tableZ + 0.78);
    this.scene.add(altarLight);
    this.extraRedLights.push({
      light: altarLight,
      baseColor: new THREE.Color(0xff6030),
      baseIntensity: 4.4,
    });

    // Subtle breathing flicker on the ceremonial dragon-phoenix candle flames
    this.spiritPulseMeshes.push(altarProps.flameL, altarProps.flameR);

    this.interactables.push({
      id: 'bridal-door',
      type: 'door',
      label: '检查拜堂喜桌与香案',
      position: new THREE.Vector3(0, 1.35, tableZ + 0.25),
      radius: 2.35,
      message: '喜桌上龙凤红烛燃着幽火，三足香炉里清香未烬……按 [F] 披上红盖头看看四周吧。',
    });
  }

  /**
   * Hidden blood-character clues placed strictly on LAYER_SPIRIT (Camera Layer 1).
   * Invisible normally; revealed only when wearing the Red Bridal Veil!
   */
  private buildHiddenBloodClues(): void {
    const placeClue = (
      id: string,
      lines: string[],
      pos: THREE.Vector3,
      rotY: number,
      width: number,
      height: number,
      message: string,
      withHandprint = false,
      seed = 777
    ) => {
      const tex = createBloodClueTexture(lines, { withHandprint, seed });
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
      mesh.position.copy(pos);
      mesh.rotation.y = rotY;
      // CRITICAL: Only render on LAYER_SPIRIT (Camera Layer 1)
      mesh.layers.set(LAYER_SPIRIT);
      mesh.userData.isSpiritClue = true;
      this.scene.add(mesh);
      this.spiritPulseMeshes.push(mesh);

      this.interactables.push({
        id,
        type: 'clue',
        label: '辨认阴界血字',
        position: pos.clone(),
        radius: 2.35,
        requiresVeil: true,
        object: mesh,
        message,
      });
    };

    // Clue 1: Right hall wall just past the red threshold (since left wall is merged open with Zone A!)
    placeClue(
      'clue-1',
      ['跨过红槛', '莫要回头'],
      new THREE.Vector3(1.81, 1.78, 1.45),
      -Math.PI / 2,
      1.85,
      0.95,
      '血字线索：「跨过红槛，莫要回头」——笔迹湿润，像是刚用指尖划出来的。',
      false,
      701
    );

    // Clue 2: West outer hall wall looking across the open hall toward the wooden wardrobe (with bloody handprint!)
    placeClue(
      'clue-2',
      ['闻轿入柜', '屏息勿动'],
      new THREE.Vector3(-8.04, 1.72, -5.2),
      Math.PI / 2,
      2.05,
      1.05,
      '血字线索：「闻轿入柜，屏息勿动」——大厅东侧那座木衣柜，或许是最近的藏身处。',
      true,
      702
    );

    // Clue 3: Right corridor wall deeper in the corridor
    placeClue(
      'clue-3',
      ['盖头遮眼', '勿视太久'],
      new THREE.Vector3(1.81, 1.75, -11.4),
      -Math.PI / 2,
      1.95,
      1.0,
      '血字线索：「盖头遮眼，勿视太久」——披戴红盖头过久，会被阴气彻底同化……',
      false,
      703
    );

    // Clue 4: Above the sealed bridal chamber door at the far end
    placeClue(
      'clue-4',
      ['吉时已至', '掀盖见她'],
      new THREE.Vector3(0, 2.68, -16.02),
      0,
      2.1,
      1.05,
      '血字线索：「吉时已至，掀盖见她」——喜房深处似乎有什么正在注视着你。',
      true,
      704
    );
  }

  /**
   * Places the pickable 3D Embroidered Red Bridal Veil (大红盖头) dropped naturally
   * on the open hardwood floor just inside the entrance, left of the red carpet (-2.35, 0.03, 0.35)!
   */
  private buildEntranceRedVeilPickup(
    darkWoodMat: THREE.Material,
    redLacquerMat: THREE.Material,
    brassMat: THREE.Material
  ): void {
    void darkWoodMat;
    void redLacquerMat;
    const sx = -2.25;
    const sz = 1.05;

    // 1. Hand-painted embroidered crimson bridal silk square texture with golden border & "囍" motif!
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const bg = ctx.createRadialGradient(128, 128, 18, 128, 128, 165);
    bg.addColorStop(0, '#c4121b');
    bg.addColorStop(0.7, '#940a11');
    bg.addColorStop(1, '#580408');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255, 180, 120, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 256; i += 6) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }

    ctx.strokeStyle = '#e5be62';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(26, 26, 204, 204);

    ctx.fillStyle = '#f2d27c';
    for (const [cx, cy] of [
      [34, 34],
      [222, 34],
      [34, 222],
      [222, 222],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#e5be62';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 128, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f0cc72';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 68px "STKaiti", "SimSun", serif';
    ctx.fillText('囍', 128, 132);

    const veilTex = new THREE.CanvasTexture(canvas);
    veilTex.colorSpace = THREE.SRGBColorSpace;
    const veilSilkMat = new THREE.MeshStandardMaterial({
      map: veilTex,
      emissive: new THREE.Color(0x5a060b),
      emissiveMap: veilTex,
      emissiveIntensity: 0.72,
      roughness: 0.58,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });

    // 2. Softly crumpled 3D Red Bridal Veil dropped directly on the entrance hardwood floor!
    const veilGroup = new THREE.Group();
    veilGroup.position.set(sx, 0.032, sz);
    veilGroup.rotation.y = 0.52;

    const clothGeo = new THREE.PlaneGeometry(0.58, 0.58, 12, 12);
    clothGeo.rotateX(-Math.PI / 2);
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const r = Math.hypot(vx, vz);
      // Soft natural crumpled silk ripples resting gently on the floorboards (never dipping below floor!)
      const fold =
        Math.max(0, 0.048 - r * 0.14) +
        (Math.sin(vx * 16 + vz * 9) * 0.5 + 0.5) * 0.022;
      pos.setY(i, fold);
    }
    clothGeo.computeVertexNormals();
    const clothMesh = new THREE.Mesh(clothGeo, veilSilkMat);
    veilGroup.add(clothMesh);

    const tasselMat = new THREE.MeshStandardMaterial({
      color: 0xc9141d,
      emissive: 0x3a0408,
      emissiveIntensity: 0.45,
      roughness: 0.7,
    });
    for (const cx of [-0.28, 0.28]) {
      for (const cz of [-0.28, 0.28]) {
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), brassMat);
        bead.position.set(cx, 0.008, cz);
        const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.085, 8), tasselMat);
        tassel.rotation.z = cx > 0 ? -Math.PI / 2.2 : Math.PI / 2.2;
        tassel.position.set(cx + Math.sign(cx) * 0.045, 0.004, cz);
        veilGroup.add(bead, tassel);
      }
    }

    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.37, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff4038,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = -0.016;
    veilGroup.add(auraRing);

    this.scene.add(veilGroup);
    this.redVeilPickupVisual = veilGroup;

    this.interactables.push({
      id: 'pickup-red-veil',
      type: 'veil-item',
      label: '拾取【大红盖头】',
      position: new THREE.Vector3(sx, 0.25, sz),
      radius: 2.55,
      object: veilGroup,
      message: '你拾起了散落在进门左侧地板上的【大红盖头】！按 [F]（或点【红盖头】）即可披上，窥破虚妄幻境！',
    });
  }

  /**
   * V2.0 Functional Key Item: 红绳铜钥匙 — locked inside Guest Parlor West Console secret compartment!
   * Revealed only after solving the Dual-World Parlor 3-Goblet Ritual (一 → 二 → 三)!
   */
  private buildBrassKeyItem(): void {
    const keyGroup = createRedStringCopperKeyModel();
    keyGroup.position.set(-7.52, 0.99, -2.05);
    keyGroup.visible = false;

    this.brassKeyVisual = keyGroup;
    this.scene.add(keyGroup);
    this.spiritRelicVisuals.push({ obj: keyGroup, baseY: 0.99, phase: 0.2 });

    this.interactables.push({
      id: 'item-brass-key',
      type: 'key-item',
      label: '拾取道具：红绳铜钥匙',
      position: new THREE.Vector3(-7.52, 0.99, -2.05),
      radius: 2.35,
      requiresVeil: false,
      object: keyGroup,
      collected: false,
      disabled: true,
      message: '获得【红绳铜钥匙】！身后红色门槛骤然升起暗红结界——阴风锁门，破阵前不得出宅！',
    });
  }

  /**
   * V1.2 Evacuation Spirit Path: glowing dark-crimson silk thread + directional
   * blood footprints along the ground from loopResetAnchor (z = -12.0) straight
   * through the opened exit gate (z = +9.4). Strictly on LAYER_SPIRIT (Layer 1)!
   */
  private buildEvacuationRedThread(): void {
    this.redThreadGroup = new THREE.Group();
    this.redThreadGroup.visible = false;

    const startZ = -12.0;
    const endZ = 9.4;
    const length = endZ - startZ;
    const midZ = (startZ + endZ) * 0.5;

    // Glowing dark-red silk guiding line on floor
    this.redThreadMat = new THREE.MeshBasicMaterial({
      color: 0xff1e2d,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    const mainThread = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, length), this.redThreadMat);
    mainThread.position.set(0, 0.028, midZ);
    this.redThreadGroup.add(mainThread);

    // Subtle wider crimson glow halo strip under the thread
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xb80814,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const glowStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.32, length), glowMat);
    glowStrip.rotation.x = -Math.PI / 2;
    glowStrip.position.set(0, 0.022, midZ);
    this.redThreadGroup.add(glowStrip);

    // Alternating directional blood footprints pointing toward the exit (+Z)
    const fpCanvas = document.createElement('canvas');
    fpCanvas.width = 64;
    fpCanvas.height = 128;
    const fctx = fpCanvas.getContext('2d')!;
    fctx.clearRect(0, 0, 64, 128);
    fctx.fillStyle = 'rgba(220, 16, 26, 0.88)';
    // Heel
    fctx.beginPath();
    fctx.ellipse(32, 92, 13, 18, 0, 0, Math.PI * 2);
    fctx.fill();
    // Forefoot pointing toward +Y (mapped to +Z)
    fctx.beginPath();
    fctx.ellipse(32, 42, 17, 26, 0, 0, Math.PI * 2);
    fctx.fill();
    // Tiny toes at top edge
    for (let t = -2; t <= 2; t++) {
      fctx.beginPath();
      fctx.arc(32 + t * 7.5, 13 + Math.abs(t) * 2.5, 3.4, 0, Math.PI * 2);
      fctx.fill();
    }
    const fpTex = new THREE.CanvasTexture(fpCanvas);
    fpTex.colorSpace = THREE.SRGBColorSpace;
    const fpMat = new THREE.MeshBasicMaterial({
      map: fpTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const fpGeo = new THREE.PlaneGeometry(0.18, 0.34);

    let stepIndex = 0;
    for (let z = startZ + 0.5; z <= endZ - 0.4; z += 0.92) {
      const side = stepIndex % 2 === 0 ? -0.17 : 0.17;
      const fp = new THREE.Mesh(fpGeo, fpMat);
      fp.rotation.x = -Math.PI / 2;
      fp.rotation.z = Math.PI; // Toe end points strictly toward +Z (the exit gate!)
      fp.position.set(side, 0.024, z);
      this.redThreadGroup.add(fp);
      stepIndex++;
    }

    // Strictly LAYER_SPIRIT (Camera Layer 1) — invisible without Red Bridal Veil!
    this.redThreadGroup.layers.set(LAYER_SPIRIT);
    this.redThreadGroup.traverse((child) => child.layers.set(LAYER_SPIRIT));
    this.scene.add(this.redThreadGroup);
  }

  public setThresholdSealed(sealed: boolean): void {
    this.thresholdSealed = sealed;
    this.redThresholdBarrierMesh.visible = sealed;
    this.redThresholdBarrierCollider.disabled = !sealed;
    const threshold = this.interactables.find((i) => i.id === 'red-threshold');
    if (threshold) {
      threshold.message = sealed
        ? '阴风锁门，破阵前不得出宅！请先前往西厢房、东厢房与后院集齐三件信物。'
        : '朱漆门槛冰冷刺骨，上面似乎残留着几道干涸的暗红划痕……';
    }
  }

  public isThresholdSealed(): boolean {
    return this.thresholdSealed;
  }

  public getHidingSpot(id: string): HidingSpot | undefined {
    return this.hidingSpots.find((s) => s.id === id);
  }

  public getActiveHidingSpot(): HidingSpot | null {
    return this.hidingSpots.find((s) => s.isInside) ?? null;
  }

  private syncWingDoorCollider(door: WingDoorState): void {
    door.pivot.updateMatrixWorld(true);
    this.doorBoundsTemp.setFromObject(door.leafMesh);
    door.collider.minX = this.doorBoundsTemp.min.x;
    door.collider.maxX = this.doorBoundsTemp.max.x;
    door.collider.minZ = this.doorBoundsTemp.min.z;
    door.collider.maxZ = this.doorBoundsTemp.max.z;
    door.collider.disabled = false;
  }

  public unlockAndOpenWingDoor(doorId: DoorId): void {
    const door = this.wingDoors.get(doorId);
    if (!door) return;
    door.isLocked = false;
    door.isOpen = true;
    const interact = this.interactables.find((i) => i.doorId === doorId);
    if (interact) {
      interact.label = '关上木门';
    }
  }

  public toggleWingDoor(doorId: DoorId): boolean {
    const door = this.wingDoors.get(doorId);
    if (!door || door.isLocked) return false;
    door.isOpen = !door.isOpen;
    const interact = this.interactables.find((i) => i.doorId === doorId);
    if (interact) {
      interact.label = door.isOpen ? '关上木门' : '推开木门';
    }
    return true;
  }

  public vanishFakeShoe(index: number): void {
    const shoe = this.v13.shoes[index];
    if (!shoe) return;
    shoe.shoeGroup.visible = false;
    shoe.smokePuff.visible = true;
    shoe.smokePuff.scale.setScalar(0.5);
    (shoe.smokePuff.material as THREE.MeshBasicMaterial).opacity = 0.9;
    shoe.smokeTimer = 0.75;
    const interact = this.interactables.find((i) => i.id === `west-shoe-${index}`);
    if (interact) interact.disabled = true;
  }

  public collectTrueShoe(): void {
    this.v13.shoes.forEach((s, idx) => {
      s.shoeGroup.visible = false;
      const interact = this.interactables.find((i) => i.id === `west-shoe-${idx}`);
      if (interact) {
        interact.collected = true;
        interact.disabled = true;
      }
    });
  }

  public setCandleLit(slot: CandleSlot, lit: boolean): void {
    this.v13.candleFlames[slot].visible = lit;
  }

  public resetAllCandles(): void {
    this.v13.candleFlames.left.visible = false;
    this.v13.candleFlames.center.visible = false;
    this.v13.candleFlames.right.visible = false;
  }

  public setParlorCupLit(slot: ParlorCupSlot, lit: boolean): void {
    this.v20Front.parlorCupFlames[slot].visible = lit;
  }

  public resetAllParlorCups(): void {
    this.v20Front.parlorCupFlames.banquet.visible = false;
    this.v20Front.parlorCupFlames.tea.visible = false;
    this.v20Front.parlorCupFlames.console.visible = false;
  }

  public revealParlorBrassKey(): void {
    this.v20Front.parlorKeyGlow.visible = true;
    this.brassKeyVisual.visible = true;
    const item = this.interactables.find((i) => i.id === 'item-brass-key');
    if (item) {
      item.disabled = false;
      item.collected = false;
    }
  }

  public setWellCrankInstalled(installed: boolean): void {
    this.v13.wellCrankMesh.visible = installed;
    this.v13.wellWinchInteractable.label = installed
      ? '摇动古井辘轳打捞喜印 (0/4 · 会引鬼！)'
      : '检查古井辘轳（缺少摇把）';
  }

  public setWellBucketStage(stage: number): void {
    const clamped = Math.max(0, Math.min(4, stage));
    this.wellTargetBucketY = 0.22 + clamped * 0.25;
    this.v13.wellCrankMesh.rotation.x += Math.PI * 0.85;
    if (clamped >= 4) {
      this.v13.wellWinchInteractable.disabled = true;
      this.v13.backyardSealGroup.visible = true;
      this.v13.wellSealInteractable.disabled = false;
      this.v13.wellSealInteractable.collected = false;
    } else if (this.v13.wellCrankMesh.visible) {
      this.v13.wellWinchInteractable.label = `继续摇动古井辘轳 (${clamped}/4 · 会引鬼！)`;
    }
  }

  public revealEastScroll(): void {
    this.v13.eastAltarGlow.visible = true;
    this.v13.eastScrollGroup.visible = true;
    this.v13.eastScrollInteractable.disabled = false;
    this.v13.eastScrollInteractable.collected = false;
  }

  public randomizeV13Puzzles(): void {
    const trueIdx = Math.floor(Math.random() * 3);
    this.v13.trueShoeIndex = trueIdx;
    const shoePlaceHints = [
      '铜镜中的血泪鬼影抬起惨白手指，直直指向了【千工床畔的脚凳】……',
      '铜镜中的血泪鬼影缓缓低头，森然盯着眼前【梳妆台面】……',
      '铜镜中的血泪鬼影冷笑着斜睨向西北墙角的【嫁妆旧箱】……',
    ];
    this.v13.westMirrorClueInteractable.message = shoePlaceHints[trueIdx];

    this.v13.shoes.forEach((s, idx) => {
      s.shoeGroup.visible = true;
      s.bloodAura.visible = idx === trueIdx;
      s.smokePuff.visible = false;
      s.smokeTimer = 0;
      const interact = this.interactables.find((i) => i.id === `west-shoe-${idx}`);
      if (interact) {
        interact.collected = false;
        interact.disabled = false;
      }
    });

    // Randomize Guest Parlor 3-Goblet blood numeral sequence (一 → 二 → 三)
    const parlorOrders: ParlorCupSlot[][] = [
      ['banquet', 'tea', 'console'],
      ['tea', 'console', 'banquet'],
      ['console', 'banquet', 'tea'],
      ['tea', 'banquet', 'console'],
    ];
    const pOrder = parlorOrders[Math.floor(Math.random() * parlorOrders.length)];
    this.v20Front.parlorSequence = [...pOrder];
    const glyphs: ('一' | '二' | '三')[] = ['一', '二', '三'];
    pOrder.forEach((slot, idx) => {
      const mesh = this.v20Front.parlorNumeralMeshes[slot];
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = createBloodNumeralTexture(glyphs[idx]);
      mat.needsUpdate = true;
    });
    this.resetAllParlorCups();
    this.v20Front.parlorKeyGlow.visible = false;
    this.brassKeyVisual.visible = false;
    const keyItem = this.interactables.find((i) => i.id === 'item-brass-key');
    if (keyItem) {
      keyItem.disabled = true;
      keyItem.collected = false;
    }

    // Reset Backyard Well Winch & Sunken Seal
    this.wellTargetBucketY = 0.22;
    this.v13.wellBucketGroup.position.y = 0.22;
    this.v13.wellCrankMesh.visible = false;
    this.v13.wellWinchInteractable.disabled = false;
    this.v13.wellWinchInteractable.label = '检查古井辘轳（缺少摇把）';
    this.v13.backyardSealGroup.visible = false;
    this.v13.wellSealInteractable.disabled = true;
    this.v13.wellSealInteractable.collected = false;

    const pick = CANDLE_MNEMONICS[Math.floor(Math.random() * CANDLE_MNEMONICS.length)];
    this.v13.candleSequence = [...pick.order];
    const mat = this.v13.candleMnemonicMesh.material as THREE.MeshBasicMaterial;
    if (mat.map) mat.map.dispose();
    mat.map = createBloodClueTexture(pick.lines, { seed: 731 + Math.floor(Math.random() * 50), fontSize: 92 });
    mat.needsUpdate = true;

    this.resetAllCandles();
    this.v13.eastAltarGlow.visible = false;
    this.v13.eastScrollGroup.visible = false;
    this.v13.eastScrollInteractable.disabled = true;
    this.v13.eastScrollInteractable.collected = false;
  }

  public unlockAllForExplore(): void {
    this.setThresholdSealed(false);
    for (const [id, door] of this.wingDoors) {
      this.unlockAndOpenWingDoor(id);
      door.pivot.rotation.y = door.openAngle;
      this.syncWingDoorCollider(door);
    }
    this.revealEastScroll();
  }

  /**
   * Shatters the tidy fake illusion once 3/3 relics are submitted:
   * hides the neat illusion furniture and reveals the true chaotic haunted reality permanently in LAYER_WORLD!
   * (The evacuation escape red thread stays on LAYER_SPIRIT so Red Veil is still required to break Ghost-Wall.)
   */
  public setRealityRevealed(revealed: boolean): void {
    this.realityRevealed = revealed;
    const targetLayer = revealed ? LAYER_WORLD : LAYER_SPIRIT;
    this.realityChaosGroup.traverse((o) => o.layers.set(targetLayer));
    for (const f of this.spiritFloaters) {
      f.obj.traverse((o) => o.layers.set(targetLayer));
    }
    for (const m of this.spiritPulseMeshes) {
      if (m.userData.isSpiritClue) {
        m.layers.set(targetLayer);
      }
    }
    this.illusionGroup.visible = !revealed;
    this.realityChaosGroup.visible = revealed;
    this.spirits.setRealityRevealed(revealed);
  }

  public setEvacuationMode(active: boolean): void {
    this.isEvacuationActive = active;
    this.outerGateBlocker.disabled = active;
    this.redThreadGroup.visible = active;
    this.setRealityRevealed(active);

    if (active) {
      this.setThresholdSealed(false);
    }

    if (!active) {
      this.outsideWorldGroup.visible = false;
      this.ghostWallFalseExitGroup.visible = false;
      this.outerGateLeftPivot.rotation.y = 0;
      this.outerGateRightPivot.rotation.y = 0;
      this.hemiLight.color.copy(this.normalHemiSky);
      this.hemiLight.groundColor.copy(this.normalHemiGround);
      this.moonDirLight.color.copy(this.normalDirColor);
      for (const lantern of this.lanterns) {
        lantern.light?.color.copy(this.normalLanternColor);
      }
      for (const extra of this.extraRedLights) {
        extra.light.color.copy(extra.baseColor);
        extra.light.intensity = extra.baseIntensity;
      }
    }
  }

  public resetRelics(): void {
    this.spirits.reset();
    this.setEvacuationMode(false);
    this.setThresholdSealed(false);

    for (const spot of this.hidingSpots) {
      spot.isInside = false;
      spot.doorOpenAmount = 0;
      spot.rattleAmount = 0;
      this.doorBaseAngles.set(spot, 0);
      if (spot.doorPivotLeft) spot.doorPivotLeft.rotation.y = 0;
      if (spot.doorPivotRight) spot.doorPivotRight.rotation.y = 0;
      if (spot.bloodMarks) {
        for (const m of spot.bloodMarks) m.visible = false;
      }
    }

    const initiallyLockedDoors = new Set<DoorId>([
      'west-door',
      'west-back-door',
      'east-back-door',
    ]);
    for (const [id, door] of this.wingDoors) {
      door.isOpen = false;
      door.isLocked = initiallyLockedDoors.has(id);
      door.pivot.rotation.y = 0;
      this.syncWingDoorCollider(door);
      const interact = this.interactables.find((i) => i.doorId === id);
      if (interact) {
        const labelMap: Record<DoorId, string> = {
          'west-door': '开启西厢房木门',
          'east-door': '推开东厢房木门',
          'west-back-door': '推开西厢房后侧门',
          'east-back-door': '推开东厢房后门',
          'kitchen-door': '推开老灶房木门',
          'kitchen-east-door': '推开通往东厢房的木门',
        };
        interact.label = labelMap[id];
      }
    }

    this.brassKeyVisual.visible = false;
    this.redVeilPickupVisual.visible = true;
    this.v20Front.tinderGroup.visible = true;
    this.v20Front.crankGroup.visible = true;
    this.v20Front.parlorIncenseFlame.visible = true;
    this.v13.backyardIncenseFlame.visible = true;
    for (const item of this.interactables) {
      if (
        item.type === 'relic' ||
        item.type === 'key-item' ||
        item.type === 'veil-item' ||
        item.type === 'kitchen-tinder' ||
        item.type === 'kitchen-crank' ||
        item.type === 'calming-incense' ||
        item.type === 'parlor-cup'
      ) {
        item.collected = false;
        const hiddenUntilUnlocked =
          item.id === 'relic-scroll' || item.id === 'relic-seal' || item.id === 'item-brass-key';
        item.disabled = hiddenUntilUnlocked;
        if (item.object && item.type !== 'parlor-cup') {
          item.object.visible = !hiddenUntilUnlocked;
        }
      }
      if (item.id === 'dowry-shoes') {
        item.message =
          '嫁妆箱的铜扣早被扯断，箱底留着一张血迹字条：「铜钥匙锁在会客厅西墙条案暗格，须披红盖头按血序一、二、三敬三处铜爵方开」。';
      }
      if (item.id === 'bridal-door') {
        item.label = '检查拜堂喜桌与香案';
      }
      if (item.id === 'outer-gate') {
        item.label = '检查院外大门';
      }
    }

    this.randomizeV13Puzzles();
  }

  public update(
    elapsed: number,
    dt: number,
    veilBlend: number,
    lanternTurbulence = 0,
    evacElapsed = -1,
    omen = 0
  ): void {
    const inEvac = evacElapsed >= 0;

    // 0. Smoothly open outer courtyard exit gates during EVACUATION
    const targetGateAngle = this.isEvacuationActive ? 1.55 : 0;
    const gateLerp = Math.min(1, dt * 4.5);
    this.outerGateLeftPivot.rotation.y = THREE.MathUtils.lerp(
      this.outerGateLeftPivot.rotation.y,
      targetGateAngle,
      gateLerp
    );
    this.outerGateRightPivot.rotation.y = THREE.MathUtils.lerp(
      this.outerGateRightPivot.rotation.y,
      -targetGateAngle,
      gateLerp
    );

    // 1. V1.2 Blood-Sky 2.5s Smooth Atmosphere Transition & Lantern Behavior
    //    0.0s ~ 0.35s: 3 rapid flickers
    //    0.35s ~ 0.60s: 0.25s total blackout
    //    0.60s ~ 2.50s: smooth lerp to blood fog (#260306), dense visibility (~50%), #ff1a1a heartbeat lanterns
    let bloodLerp = 0;
    let blackoutFactor = 1.0;
    let heartbeatPulse = 0;

    if (inEvac) {
      if (evacElapsed < 0.35) {
        // 3 rapid flickers within 0.35s
        const flickerWave = Math.sin((evacElapsed / 0.35) * Math.PI * 6);
        blackoutFactor = flickerWave > 0 ? 1.35 : 0.12;
        bloodLerp = 0;
      } else if (evacElapsed < 0.6) {
        // 0.25s brief total blackout
        blackoutFactor = 0.0;
        bloodLerp = 0;
      } else {
        // Smooth 0.6s -> 2.5s lerp into full Blood-Night atmosphere
        bloodLerp = THREE.MathUtils.clamp((evacElapsed - 0.6) / 1.9, 0, 1);
        const smoothT = bloodLerp * bloodLerp * (3 - 2 * bloodLerp);
        bloodLerp = smoothT;

        // Subtle heartbeat-cadence double-thump pulse (~78 BPM)
        const beatPhase = (elapsed * 1.3) % 1;
        const lub = Math.exp(-Math.pow((beatPhase - 0.12) / 0.06, 2));
        const dub = Math.exp(-Math.pow((beatPhase - 0.3) / 0.07, 2)) * 0.65;
        heartbeatPulse = (lub + dub) * bloodLerp;
        blackoutFactor = THREE.MathUtils.lerp(0.15, 1.0, Math.min(1, bloodLerp * 1.4));
      }
    }

    // A wave of darkness travels from the bridal door to the front gate.
    const dim = (z: number) => {
      if (!omen) return 1;
      const arrival = 5.8 + THREE.MathUtils.clamp((z + 13) / 5.5, 0, 3.45);
      return 1 - 0.974 * THREE.MathUtils.smoothstep(omen, arrival, arrival + 0.33)
        * (1 - THREE.MathUtils.smoothstep(omen, 9.96, 11.18));
    };
    const dread = (1 - dim(-13));
    // Animate precariously swaying corridor lanterns & sputtering candlelight
    // Wearing the Red Veil intensifies underworld drafts, crimson shift & sudden erratic lamp blackouts!
    const veilFlickerBoost = this.inspectLightMode ? 0 : veilBlend;
    const veilPulse = 1 + Math.sin(elapsed * 3.1) * 0.12 * veilFlickerBoost;
    const turbAmp = 1 + lanternTurbulence * 1.9 + bloodLerp * 0.9 + veilFlickerBoost * 1.15;
    const turbSpeed = 1 + lanternTurbulence * 0.9 + bloodLerp * 0.45 + veilFlickerBoost * 0.55;
    for (const lantern of this.lanterns) {
      // Rolling wind-gust envelope + occasional creaking rope shudder jolt!
      const gustEnv = 0.62 + 0.38 * Math.sin(elapsed * 0.48 + lantern.phase * 1.9);
      const joltWave = Math.pow(Math.max(0, Math.sin(elapsed * 0.72 + lantern.phase * 2.4)), 10);
      const jolt = joltWave * Math.sin(elapsed * 17.5 + lantern.phase) * 0.085;

      const swayZ =
        lantern.biasZ +
        Math.sin(elapsed * lantern.speed * turbSpeed + lantern.phase) *
          lantern.amplitude *
          gustEnv *
          turbAmp +
        jolt;
      const swayX =
        lantern.biasX +
        Math.cos(elapsed * lantern.speed * 0.71 * turbSpeed + lantern.phase * 1.3) *
          lantern.amplitude *
          0.62 *
          gustEnv *
          turbAmp;
      const twistY = Math.sin(elapsed * 0.64 + lantern.phase * 1.1) * 0.28;

      lantern.pivot.rotation.z = swayZ;
      lantern.pivot.rotation.x = swayX;
      lantern.pivot.rotation.y = twistY;

      // Erratic dying-flame sputter & intermittent brief dimming (much sharper blackouts under Red Veil!)
      const sputterGate = Math.pow(
        Math.max(0, Math.sin(elapsed * 0.58 + lantern.phase * 3.1) * Math.sin(elapsed * 4.9 + lantern.phase)),
        veilFlickerBoost > 0.3 ? 4 : 6
      );
      const sputterDip = 1 - sputterGate * (0.72 + veilFlickerBoost * 0.2);
      const microFlicker =
        1 +
        Math.sin(elapsed * (8.5 + lanternTurbulence * 12 + veilFlickerBoost * 8) + lantern.phase) *
          (0.08 + lanternTurbulence * 0.16 + veilFlickerBoost * 0.14) +
        Math.sin(elapsed * 19.3 + lantern.phase * 2.1) * (0.05 + lanternTurbulence * 0.1 + veilFlickerBoost * 0.08);

      const veilDim = 1 - veilFlickerBoost * 0.34;
      const finalMult =
        Math.max(0.08, sputterDip * microFlicker) *
        blackoutFactor *
        veilDim *
        veilPulse *
        (1 + heartbeatPulse * 0.42) *
        dim(lantern.pivot.position.z);
      if (lantern.light) {
        this.tempColor.lerpColors(this.normalLanternColor, this.veilLanternColor, veilFlickerBoost * 0.92);
        lantern.light.color.lerpColors(this.tempColor, this.bloodLanternColor, bloodLerp);
        lantern.light.intensity = lantern.baseIntensity * finalMult;
      }
      lantern.glowMat.emissiveIntensity = lantern.baseEmissive * Math.max(omen ? 0.01 : 0.14, finalMult);
    }

    for (let ei = 0; ei < this.extraRedLights.length; ei++) {
      const extra = this.extraRedLights[ei];
      this.tempColor.lerpColors(extra.baseColor, this.veilLanternColor, veilFlickerBoost * 0.88);
      extra.light.color.lerpColors(this.tempColor, this.bloodLanternColor, bloodLerp);
      const roomSputter =
        veilFlickerBoost > 0.05
          ? 1 -
            veilFlickerBoost *
              (0.36 +
                0.38 *
                  Math.pow(
                    Math.max(0, Math.sin(elapsed * 0.85 + ei * 2.3) * Math.sin(elapsed * 6.4 + ei * 1.7)),
                    4
                  ))
          : 1.0;
      extra.light.intensity =
        extra.baseIntensity *
        roomSputter *
        dim(extra.light.position.z) *
        (inEvac ? blackoutFactor * (0.72 + heartbeatPulse * 0.38) : 1.0);
    }

    // Animate ALL room hanging palace lanterns & wall sconce brackets so every lamp feels precariously loose!
    for (const lamp of this.precariousLamps) {
      const gustEnv = 0.58 + 0.42 * Math.sin(elapsed * 0.44 + lamp.phase * 1.6);
      const joltWave = Math.pow(Math.max(0, Math.sin(elapsed * 0.65 + lamp.phase * 2.7)), 10);
      const jolt = joltWave * Math.sin(elapsed * 16.2 + lamp.phase) * (lamp.isSconce ? 0.065 : 0.09);

      const swingZ =
        lamp.biasZ +
        Math.sin(elapsed * lamp.speed * turbSpeed + lamp.phase) *
          lamp.amplitude *
          gustEnv *
          turbAmp +
        jolt;
      const swingX =
        lamp.biasX +
        Math.cos(elapsed * lamp.speed * 0.68 * turbSpeed + lamp.phase * 1.4) *
          lamp.amplitude *
          0.58 *
          gustEnv *
          turbAmp;

      lamp.pivot.rotation.z = swingZ;
      lamp.pivot.rotation.x = swingX;
      lamp.pivot.rotation.y = Math.sin(elapsed * 0.55 + lamp.phase) * (lamp.isSconce ? 0.14 : 0.24);

      // Sync unstable sputtering flicker onto both the glowing silk shade & its swinging PointLight!
      const sputterGate = Math.pow(
        Math.max(0, Math.sin(elapsed * 0.52 + lamp.phase * 2.9) * Math.sin(elapsed * 5.4 + lamp.phase)),
        veilFlickerBoost > 0.3 ? 4 : 6
      );
      const sputterDip = 1 - sputterGate * (0.74 + veilFlickerBoost * 0.2);
      const microFlicker =
        1 +
        Math.sin(elapsed * (9.2 + veilFlickerBoost * 8) + lamp.phase) * (0.07 + veilFlickerBoost * 0.14) +
        Math.sin(elapsed * 21.1 + lamp.phase * 1.7) * (0.05 + veilFlickerBoost * 0.08);
      const lampFactor =
        Math.max(0.08, sputterDip * microFlicker) *
        (1 - veilFlickerBoost * 0.32) *
        dim(lamp.worldZ) *
        (inEvac ? blackoutFactor * (0.72 + heartbeatPulse * 0.38) : 1.0);

      lamp.glowMat.emissiveIntensity = lamp.baseEmissive * lampFactor;

      if (lamp.pairedLight) {
        const pl = lamp.pairedLight;
        pl.light.intensity = pl.baseIntensity * lampFactor;
        // Move the room PointLight smoothly along the swinging lantern's pendulum arc!
        pl.light.position.set(
          pl.basePos.x + Math.sin(swingZ) * lamp.cordLen,
          pl.basePos.y + (1 - Math.cos(swingZ)) * lamp.cordLen * 0.45,
          pl.basePos.z - Math.sin(swingX) * lamp.cordLen
        );
      }
    }

    // Toggle Fake Clean Illusion vs True Chaotic Reality smoothly!
    // Unveiled before 3/3 -> neat clean illusion; Wearing Red Veil OR after 3/3 submission -> chaotic haunted reality!
    const showingReality = this.realityRevealed || veilBlend >= 0.35;
    this.illusionGroup.visible = !showingReality;
    this.realityChaosGroup.visible = this.realityRevealed || veilBlend > 0.02;

    // During EVACUATION: unveiled -> sealed Ghost-Wall brick barrier; wearing Red Veil -> real Qinghuai Village outside world!
    const showOutsideWorld = this.isEvacuationActive && veilBlend >= 0.35;
    this.outsideWorldGroup.visible = showOutsideWorld;
    this.ghostWallFalseExitGroup.visible = this.isEvacuationActive && !showOutsideWorld;

    // 2. Smooth fog & ambient blood-night transition (zero heavy post-processing!)
    this.tempColor.lerpColors(this.normalFogColor, this.veilFogColor, veilBlend);
    if (inEvac) {
      this.fog.color.lerpColors(this.tempColor, this.evacFogColor, bloodLerp);
      // Reduce effective visibility distance to ~48% via FogExp2 density ramp
      const baseEvacDensity = THREE.MathUtils.lerp(0.082, 0.168, bloodLerp);
      this.fog.density = baseEvacDensity + veilBlend * 0.022;

      this.hemiLight.color.lerpColors(this.normalHemiSky, this.evacHemiSky, bloodLerp);
      this.hemiLight.groundColor.lerpColors(this.normalHemiGround, this.evacHemiGround, bloodLerp);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.56, bloodLerp) * Math.max(0.18, blackoutFactor);
      this.moonDirLight.color.lerpColors(this.normalDirColor, this.evacDirColor, bloodLerp);
      this.moonDirLight.intensity = THREE.MathUtils.lerp(0.58, 0.35, bloodLerp) * Math.max(0.15, blackoutFactor);
    } else if (this.inspectLightMode) {
      // Bright studio-like inspection lighting & light fog for inspecting every room/model clearly
      this.fog.color.set(0x282d32);
      this.fog.density = 0.018;
      this.hemiLight.color.set(0xfff4e4);
      this.hemiLight.groundColor.set(0x6b5a4e);
      this.hemiLight.intensity = 2.6;
      this.moonDirLight.color.set(0xfff5ea);
      this.moonDirLight.intensity = 1.65;
    } else {
      // Wearing the Red Veil plunges EVERY room into suffocating blood-indigo fog & dim haunted lighting!
      this.fog.color.copy(this.tempColor);
      this.fog.density = 0.082 + veilBlend * 0.056;
      this.hemiLight.color.lerpColors(this.normalHemiSky, this.veilHemiSky, veilBlend);
      this.hemiLight.groundColor.lerpColors(this.normalHemiGround, this.veilHemiGround, veilBlend);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.34, veilBlend) * (1 - 0.7 * dread);
      this.moonDirLight.color.lerpColors(this.normalDirColor, this.veilDirColor, veilBlend);
      this.moonDirLight.intensity = THREE.MathUtils.lerp(0.58, 0.24, veilBlend) * (1 - 0.81 * dread);
    }
    (this.scene.background as THREE.Color).copy(this.fog.color);

    // 3. Subtle breathing opacity pulse on spirit-layer blood clues, red thread & floating relics
    const pulse = 0.82 + Math.sin(elapsed * 2.4) * 0.14;
    for (const mesh of this.spiritPulseMeshes) {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = pulse;
    }
    if (this.redThreadGroup.visible) {
      this.redThreadMat.opacity = 0.72 + Math.sin(elapsed * 4.5) * 0.24;
    }

    for (const silk of this.swayingSilks) {
      silk.obj.rotation.x =
        Math.sin(elapsed * (1.1 + lanternTurbulence * 1.8) + silk.phase) *
        (0.055 + lanternTurbulence * 0.1 + 0.33 * THREE.MathUtils.smoothstep(omen, 3.9, 6.3)
          * (1 - THREE.MathUtils.smoothstep(omen, 9.6, 11.2)));
    }

    for (const f of this.spiritFloaters) {
      f.obj.position.y = f.baseY + Math.sin(elapsed * 1.2 + f.phase) * 0.16;
      f.obj.rotation.y = elapsed * 0.45 + f.phase;
    }

    if (this.redVeilPickupVisual?.visible) {
      this.redVeilPickupVisual.position.y = 0.032 + Math.sin(elapsed * 2.2) * 0.008;
    }

    for (const r of this.spiritRelicVisuals) {
      if (!r.obj.visible) continue;
      r.obj.position.y = r.baseY + Math.sin(elapsed * 2.4 + r.phase) * 0.055;
      r.obj.rotation.y = elapsed * 1.25 + r.phase;
    }

    // 4. Animate hiding-spot doors (tight closed-door shudder during angry_mark, crisp 1:1 tracking during breach pull!)
    const lerpRate = Math.min(1, dt * 6.5);
    for (const spot of this.hidingSpots) {
      if (spot.doorPivotLeft && spot.doorPivotRight) {
        const targetOpen = spot.doorOpenAmount;
        const prevBase = this.doorBaseAngles.get(spot) ?? 0;
        const targetAngle = targetOpen * 1.15;
        const rate =
          targetOpen <= 0.001
            ? Math.min(1, dt * 12.0)
            : targetAngle > prevBase
              ? Math.min(1, dt * 16.0)
              : lerpRate;
        const baseAngle = THREE.MathUtils.lerp(prevBase, targetAngle, rate);
        this.doorBaseAngles.set(spot, baseAngle);

        const rattle = spot.rattleAmount ?? 0;
        // Tight vibration only (±1.4°) applied ON TOP of baseAngle so doors stay firmly SHUT during angry_mark!
        const rattleJitter =
          rattle > 0.005 ? Math.abs(Math.sin(elapsed * 58)) * rattle * 0.024 : 0;
        spot.doorPivotLeft.rotation.y = -(baseAngle + rattleJitter);
        spot.doorPivotRight.rotation.y = baseAngle + rattleJitter;

        if (spot.doorOpenAmount > 0) {
          spot.doorOpenAmount = Math.max(0, spot.doorOpenAmount - dt * 1.6);
        }
        if (rattle > 0) {
          spot.rattleAmount = Math.max(0, rattle - dt * 2.8);
        }
      }
    }

    for (const door of this.wingDoors.values()) {
      const targetAngle = door.isOpen ? door.openAngle : 0;
      const prevAngle = door.pivot.rotation.y;
      if (Math.abs(targetAngle - prevAngle) > 0.0005) {
        door.pivot.rotation.y = THREE.MathUtils.lerp(prevAngle, targetAngle, Math.min(1, dt * 6));
        if (Math.abs(targetAngle - door.pivot.rotation.y) <= 0.002) {
          door.pivot.rotation.y = targetAngle;
        }
        this.syncWingDoorCollider(door);
      }
    }

    if (this.redThresholdBarrierMesh.visible) {
      const bMat = this.redThresholdBarrierMesh.material as THREE.MeshBasicMaterial;
      bMat.opacity = 0.65 + Math.sin(elapsed * 3.8) * 0.22;
    }

    for (const shoe of this.v13.shoes) {
      if (shoe.bloodAura.visible) {
        shoe.bloodAura.rotation.y = elapsed * 1.6;
      }
      if (shoe.smokeTimer > 0) {
        shoe.smokeTimer = Math.max(0, shoe.smokeTimer - dt);
        const progress = 1 - shoe.smokeTimer / 0.75;
        shoe.smokePuff.scale.setScalar(0.5 + progress * 2.2);
        shoe.smokePuff.position.y += dt * 0.45;
        (shoe.smokePuff.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
        if (shoe.smokeTimer <= 0) {
          shoe.smokePuff.visible = false;
        }
      }
    }

    // Smoothly raise the Backyard Well bucket as the player cranks the windlass!
    this.v13.wellBucketGroup.position.y = THREE.MathUtils.lerp(
      this.v13.wellBucketGroup.position.y,
      this.wellTargetBucketY,
      Math.min(1, dt * 4.5)
    );
    // Gently spin floating Parlor blood numerals (一/二/三) and flicker goblet flames
    for (const numMesh of Object.values(this.v20Front.parlorNumeralMeshes)) {
      numMesh.rotation.y = elapsed * 0.9;
    }
    for (const flame of Object.values(this.v20Front.parlorCupFlames)) {
      if (flame.visible) {
        const s = 0.92 + Math.sin(elapsed * 16 + flame.position.x * 4) * 0.14;
        flame.scale.set(s, 0.9 + Math.cos(elapsed * 13) * 0.18, s);
      }
    }

    for (const flame of Object.values(this.v13.candleFlames)) {
      if (flame.visible) {
        const s = 0.92 + Math.sin(elapsed * 18 + flame.position.z * 5) * 0.14;
        flame.scale.set(s, 0.9 + Math.cos(elapsed * 14) * 0.18, s);
      }
    }
  }
}
