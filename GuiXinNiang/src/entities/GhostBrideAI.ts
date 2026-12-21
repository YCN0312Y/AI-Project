import * as THREE from 'three';
import { AABB, HidingSpot, LAYER_WORLD } from '../types';
import { BrideNavigation } from './BrideNavigation';
import { createBridePalette } from '../textures/brideTextures';
import { buildCostume } from './bride/costume';
import { buildArm } from './bride/arm';
import { BrideExpression } from './bride/expression';
import { buildPortrait, eyeY, pivotY } from './bride/portrait';

export type BrideState =
  | 'dormant'
  | 'warning'
  | 'patrolling'
  | 'listening'
  | 'angry_mark'
  | 'breaching'
  | 'returning'
  | 'CHASE_EVACUATION';

export interface BrideUpdateResult {
  state: BrideState;
  distanceToPlayer: number;
  /** Null while patrolling, inspecting a hiding spot or following a lost target. */
  pursuitDistance: number | null;
  warningText: string | null;
  lanternTurbulence: number;
  caughtPlayer: boolean;
  suspicion: number;
  /** Transient 0..1 physical impact camera shake when Ghost Bride slams or rips open a wardrobe */
  cameraShake: number;
}

export interface BrideCallbacks {
  onWarningStart: () => void;
  onBrideStepChime: (volume: number) => void;
  onSpotPlayer: () => void;
  onWardrobeSlam?: (mode: 'claw' | 'rattle' | 'rip') => void;
  onWardrobeRoar?: () => number | void;
  onWardrobeThreat?: () => number | void;
  onWardrobeGrab?: () => void;
  isVoicePlaying?: () => boolean;
}

function createHoverShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, '#000');
  shade.addColorStop(0.48, 'rgba(0,0,0,0.56)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.04, 0.84),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012; // Above the corridor runner, below the raised threshold.
  shadow.visible = false;
  return shadow;
}

export class GhostBrideAI {
  public readonly group: THREE.Group;
  public readonly headGroup: THREE.Group;
  public state: BrideState = 'dormant';
  public suspicion = 0;

  private readonly callbacks: BrideCallbacks;
  private readonly navigation: BrideNavigation;
  // The navigation root stays on the floor. Only the visible model floats.
  private readonly model = new THREE.Group();
  private readonly shadow = createHoverShadow();
  private readonly costume: ReturnType<typeof buildCostume>;
  private readonly leftArm: ReturnType<typeof buildArm>;
  private readonly rightArm: ReturnType<typeof buildArm>;
  private turn = 0;
  private reach = 0;
  private closeTime = -1;
  private clothLag = 0;
  private glide = 0;
  private altitude = 0;
  private readonly palette = createBridePalette();
  public readonly texturesReady = this.palette.ready;
  public readonly expression: BrideExpression;
  private readonly localGaze = new THREE.Vector3();
  private pursuing = false;
  private apparition = 0;
  private stillTime = 0;
  private nextSpasm = 3.7;
  private spasm = 0;
  private leanSide = 1;
  private doorwayTime = 0;
  private doorwayCooldown = 0;
  private retreatTime = 0;
  private lunge = 0;
  private veilHorror = false;
  private tracking = false;
  private readonly drape: THREE.Bone;
  private readonly faceLight: THREE.PointLight;
  private readonly tasselLeft: THREE.Group;
  private readonly tasselRight: THREE.Group;

  private stateTimer = 11.0;
  private chimeTimer = 0;
  private spotCooldown = 0;
  private twitchTimer = 0;
  private twitchAngle = 0;
  private hasPeekedThisPatrol = false;
  private activeRoute: { x: number; z: number }[] = [];
  private routeIdx = 0;
  private routeCycle = 0;
  private peekTargetPos = new THREE.Vector3();
  private peekStandPos = new THREE.Vector3();
  private lastSeenPos = new THREE.Vector3();
  private chaseMemoryTimer = 0;
  private alertBoost = 1.0;
  /** Wooden wardrobes where the Ghost Bride has ALREADY witnessed the player hide while chased/seen */
  private readonly rememberedWardrobes = new Set<string>();
  private targetWardrobe: HidingSpot | null = null;
  private angryAnimTime = -1;
  private angrySlamStep = 0;
  private angryRoarEndAt = 9.2;
  private angryThreatEndAt = 19.5;
  private breachAnimTime = -1;
  private breachStep = 0;
  private wardrobeShake = 0;
  private readonly startZ = -15.0;

  // Human-like 120° vision cone + rear awareness raycaster (reused, zero GC, 10Hz cached)
  private readonly losRaycaster = new THREE.Raycaster();
  private readonly losOrigin = new THREE.Vector3();
  private readonly losTarget = new THREE.Vector3();
  private readonly losDir = new THREE.Vector3();
  private losCacheTimer = 0;
  private losCachedResult = false;

  // 5 full-map search routes covering ALL 7 zones (Main Corridor, West Wing, East Wing,
  // Guest Parlor A, Old Kitchen B, Backyard AND Front Courtyard!) cleanly aligned with doorways.
  private readonly patrolRoutes: { x: number; z: number }[][] = [
    // Route 0: West Wing -> Guest Parlor (Zone A) -> Front Courtyard -> Return
    [
      { x: 0, z: -14.6 },
      { x: 0, z: -11.2 },
      { x: -4.4, z: -11.2 },
      { x: -5.8, z: -13.6 },
      { x: -4.4, z: -11.2 },
      { x: 0, z: -11.2 },
      { x: 0, z: -5.2 },
      { x: -3.0, z: -4.8 },
      { x: -6.1, z: -6.8 },
      { x: -6.6, z: -2.5 },
      { x: -3.0, z: 0.2 },
      { x: 0, z: 2.8 },
      { x: 0, z: 5.6 },
      { x: -2.4, z: 6.6 },
      { x: 2.4, z: 6.6 },
      { x: 0, z: 5.2 },
      { x: 0, z: 2.6 },
      { x: 0, z: -14.8 },
    ],
    // Route 1: East Wing -> Backyard full loop (around Well & Backyard Wardrobe) -> West Wing -> Return
    [
      { x: 0, z: -14.6 },
      { x: 0, z: -8.0 },
      { x: 3.6, z: -8.0 },
      { x: 5.7, z: -8.4 },
      { x: 6.0, z: -11.4 },
      { x: 5.0, z: -14.6 },
      { x: 5.0, z: -17.0 },
      { x: 3.4, z: -20.5 },
      { x: -3.0, z: -20.1 },
      { x: -5.0, z: -17.0 },
      { x: -5.0, z: -14.4 },
      { x: -4.8, z: -11.4 },
      { x: 0, z: -11.2 },
      { x: 0, z: -14.8 },
    ],
    // Route 2: East Wing -> Old Kitchen (Zone B) -> Front Courtyard -> Return
    [
      { x: 0, z: -14.6 },
      { x: 0, z: -8.0 },
      { x: 3.4, z: -8.0 },
      { x: 3.4, z: -6.4 },
      { x: 3.4, z: -3.5 },
      { x: 5.6, z: -3.8 },
      { x: 3.4, z: -1.6 },
      { x: 3.4, z: 1.8 },
      { x: 5.0, z: 2.0 },
      { x: 3.4, z: 1.6 },
      { x: 3.4, z: -1.6 },
      { x: 0, z: -1.6 },
      { x: 0, z: 3.0 },
      { x: 0, z: 6.2 },
      { x: 2.5, z: 6.4 },
      { x: -2.5, z: 6.4 },
      { x: 0, z: 4.8 },
      { x: 0, z: 2.4 },
      { x: 0, z: -14.8 },
    ],
    // Route 3: Direct Corridor Sweep -> Front Courtyard -> Deep Guest Parlor (Zone A) -> Return
    [
      { x: 0, z: -14.6 },
      { x: 0, z: -5.2 },
      { x: 0, z: 3.0 },
      { x: 0, z: 6.6 },
      { x: -2.6, z: 6.2 },
      { x: 0, z: 4.5 },
      { x: 0, z: 1.5 },
      { x: -3.2, z: 1.2 },
      { x: -6.4, z: 0.2 },
      { x: -6.4, z: -4.8 },
      { x: -5.6, z: -7.0 },
      { x: -2.8, z: -5.4 },
      { x: 0, z: -5.2 },
      { x: 0, z: -14.8 },
    ],
    // Route 4: Corridor -> Old Kitchen (Zone B) -> East Wing -> Backyard -> Return
    [
      { x: 0, z: -14.6 },
      { x: 0, z: -1.6 },
      { x: 3.4, z: -1.6 },
      { x: 5.0, z: 1.9 },
      { x: 3.4, z: 1.4 },
      { x: 3.4, z: -6.4 },
      { x: 3.6, z: -8.6 },
      { x: 6.0, z: -11.4 },
      { x: 5.0, z: -14.8 },
      { x: 5.0, z: -17.2 },
      { x: 0, z: -17.1 },
      { x: -3.0, z: -20.0 },
      { x: 0, z: -17.1 },
      { x: 5.0, z: -17.2 },
      { x: 5.0, z: -14.8 },
      { x: 3.6, z: -8.0 },
      { x: 0, z: -8.0 },
      { x: 0, z: -14.8 },
    ],
  ];

  constructor(scene: THREE.Scene, callbacks: BrideCallbacks, obstacles: AABB[] = []) {
    this.callbacks = callbacks;
    this.navigation = new BrideNavigation(obstacles);
    this.group = new THREE.Group();
    this.group.layers.set(LAYER_WORLD);

    this.group.add(this.model, this.shadow);
    this.costume = buildCostume(this.model, this.palette);
    this.leftArm = buildArm(this.model, this.palette, -1);
    this.rightArm = buildArm(this.model, this.palette, 1);
    const portrait = buildPortrait(this.model, this.palette);
    this.expression = new BrideExpression(portrait.face);
    this.headGroup = portrait.joint;
    this.drape = portrait.drape;
    this.tasselLeft = portrait.left;
    this.tasselRight = portrait.right;

    this.faceLight = new THREE.PointLight(0xc4d4e0, 0.42, 2.8, 1.75);
    this.faceLight.position.set(-0.17, 0.025, 0.52);
    this.headGroup.add(this.faceLight);

    this.group.visible = false;
    this.group.position.set(0, 0.0, this.startZ);
    scene.add(this.group);
  }

  public hasClearSight(target: THREE.Vector3): boolean {
    return this.navigation.hasSight(this.group.position, target);
  }

  // Stop exactly at the next visible corner, even when the frame step is
  // longer. The next frame can then safely turn through the doorway.
  private glideToward(target: { x: number; z: number }, speed: number, dt: number, facePath = true): void {
    const pos = this.group.position;
    const next = this.navigation.next(pos, target);
    if (!next) return;
    const dx = next.x - pos.x, dz = next.z - pos.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return;
    if (facePath) this.turnToward(dx, dz, dt);
    const step = Math.min(1, speed * dt / length);
    pos.x += dx * step;
    pos.z += dz * step;
  }

  private turnToward(dx: number, dz: number, dt: number): void {
    if (dx * dx + dz * dz < 1e-6) return;
    const error = Math.atan2(dx, dz) - this.group.rotation.y;
    const angle = Math.atan2(Math.sin(error), Math.cos(error));
    const response = this.state === 'CHASE_EVACUATION' ? 12 : 6;
    this.group.rotation.y += angle * (1 - Math.exp(-response * dt));
    this.turn = THREE.MathUtils.damp(this.turn, THREE.MathUtils.clamp(angle, -1, 1), 9, dt);
  }

  private updateHover(
    dt: number,
    elapsed: number,
    pursuing: boolean,
    targetAltitude = 0,
    elevPitch = 0
  ): void {
    const { damp, smoothstep } = THREE.MathUtils;
    const listening = this.state === 'listening';
    this.glide = damp(this.glide, listening ? 0 : pursuing ? 1 : 0.43, 4.8, dt);
    // Ordinary pursuit stays in 'patrolling', including the search at the last sighting.
    this.reach = damp(this.reach, pursuing ? 1 : 0, pursuing ? 8 : 4.6, dt);
    this.clothLag = damp(this.clothLag, this.glide, 3.1, dt);
    this.turn = damp(this.turn, 0, 2.1, dt);
    this.altitude = damp(this.altitude, targetAltitude, pursuing ? 4.4 : 3.2, dt);

    // Long, uneven suspensions interrupted by a brief forward dip. Keep the
    // player detection radius and the evacuation speed on the floor root.
    const t = elapsed;
    const surge = Math.max(0, Math.sin(2.24 * t + 0.84 * Math.sin(t * 1.37))) ** 3;
    const drift = Math.sin(t * 0.83 + 0.7 * Math.sin(t * 1.41));
    const frozen = this.stillTime > 0;
    const jerk = Math.sin(this.spasm * 46) * this.spasm / 0.56;
    const lift = frozen ? 0 : 0.033 * Math.sin(1.14 * t + Math.sin(t * 0.76))
      + 0.018 * Math.sin(2.06 * t + 1.2) - 0.043 * surge * this.glide;
    const attack = smoothstep(this.reach, 0, 1);
    const lean = frozen ? 0 : this.glide * (0.1 + surge * 0.055) + 0.225 * attack + this.lunge * 0.13;
    const advance = this.glide * surge * (0.12 + 0.055 * attack);
    const peek = Math.sin(this.doorwayTime * Math.PI / 1.52);
    const roll = frozen ? 0.21 * peek * this.leanSide : 0.027 * drift - 0.086 * this.turn;
    const waist = this.costume.train.position.y;
    const height = 0.29 + this.altitude + lift - 0.046 * attack;
    this.model.rotation.set(lean, 0, roll);
    this.model.position.set(
      (frozen ? 0 : 0.057 * drift) + waist * Math.sin(roll),
      height + waist * (1 - Math.cos(lean)),
      advance - waist * Math.sin(lean)
    );

    // Lead turns with the gaze. Keep the face level (and lock onto elevated players while rising).
    this.headGroup.rotation.y = 0.52 * this.turn - 0.86 * peek * this.leanSide;
    const pitch = (listening ? 0.26 : pursuing ? 0.17 : frozen ? 0.36 : 0.016) + elevPitch;
    this.headGroup.rotation.x = damp(this.headGroup.rotation.x, pitch - lean, 10, dt);
    const { train, ankles, hems } = this.costume;
    train.rotation.x = damp(train.rotation.x, 0.075 * this.clothLag + 0.017 * attack - 0.05 * surge, 3.5, dt);
    train.rotation.y = damp(train.rotation.y, -this.turn * 0.56 + 0.045 * drift, 4.2, dt);
    train.rotation.z = damp(train.rotation.z, 0.13 * this.turn - 0.052 * drift, 3, dt);
    const wave = t * 2.48 + this.clothLag * 0.92;
    const billow = this.clothLag * (0.63 + 0.37 * Math.sin(wave - 0.6));
    for (const hem of hems) {
      hem.morphTargetInfluences![0] = Math.cos(wave) * (0.4 + this.clothLag * 0.6);
      hem.morphTargetInfluences![1] = Math.sin(wave) * (0.4 + this.clothLag * 0.6);
      hem.morphTargetInfluences![2] = billow;
    }
    ankles.position.z = -billow * 0.086;
    ankles.rotation.x = 0.44 + 0.066 * Math.sin(t * 1.32 - 0.68);
    ankles.rotation.z = -0.04 * drift;
    const trail = this.clothLag * 0.22 + 0.042 * Math.sin(t * 1.59 - 0.9);
    const curl = (delay: number) => {
      const phase = 3.06 * t + 0.66 * Math.sin(1.8 * t) - delay;
      return 0.14 + 0.76 * smoothstep(Math.sin(phase) + 0.24 * surge, -0.67, 1);
    };
    this.leftArm.pose(attack, curl(0.1), lean, trail + 0.04 * drift + 0.14 * jerk, Math.sin(2.07 * t) - 0.35, 0, Math.max(0, jerk));
    this.rightArm.pose(attack, curl(1.42), lean, trail - 0.04 * drift - 0.08 * jerk, Math.sin(1.86 * t + 1.2) + 0.35, 0, Math.max(0, -jerk));

    // Realistic Extended 3-Phase Wardrobe Anger Choreography (strictly OUTSIDE closed doors!):
    // Phase 1 (0.00–3.36s): 5 escalating alternating claw slashes + frustrated twin-hand pry/shove (won't open!)
    // Phase 2 (3.36–angryRoarEndAt): Furious full-body banshee ROAR until she COMPLETELY finishes yelling!
    // Phase 3 (angryRoarEndAt–angryThreatEndAt): Chilling calm 27° tilted glare until her threat finishes -> leaves directly!
    if (this.state === 'angry_mark' && this.angryAnimTime >= 0) {
      const a = this.angryAnimTime;
      const roarEnd = this.angryRoarEndAt;
      const totalEnd = this.angryThreatEndAt;
      const enterB = smoothstep(a, 0.0, 0.2);
      const exitB = 1 - smoothstep(a, totalEnd - 0.65, totalEnd);
      const activeB = enterB * exitB;

      // Helper for one natural hand's Wind-Up -> Explosive Strike -> Heavy Downward Wood Drag -> Release
      const evalClawArm = (
        localT: number,
        windDur: number,
        strikeDur: number,
        dragDur: number,
        releaseDur: number,
        fury = 1.0
      ) => {
        let pitch = 0.24;
        let outYaw = 0.12;
        let roll = 0.08;
        let elbowFlex = 0.34;
        let wristPitch = -0.05;
        let splay = 0.25;
        let curl = 0.22;
        let lift = 0;
        let torsoTwist = 0;
        let forward = 0;
        let dragging = 0;

        if (localT >= 0 && localT < windDur) {
          const p = smoothstep(localT, 0, windDur);
          pitch = THREE.MathUtils.lerp(0.24, 1.94 + 0.08 * fury, p);
          outYaw = THREE.MathUtils.lerp(0.12, 0.34 + 0.06 * fury, p);
          roll = THREE.MathUtils.lerp(0.08, 0.28, p);
          elbowFlex = THREE.MathUtils.lerp(0.34, 1.18, p);
          wristPitch = THREE.MathUtils.lerp(-0.05, -0.34, p);
          splay = THREE.MathUtils.lerp(0.25, 0.94, p);
          curl = THREE.MathUtils.lerp(0.22, 0.18, p);
          lift = 0.028 * p;
          torsoTwist = (0.19 + 0.04 * fury) * p;
          forward = -0.042 * p;
        } else if (localT >= windDur && localT < windDur + strikeDur) {
          const raw = (localT - windDur) / strikeDur;
          const p = 1 - (1 - raw) * (1 - raw) * (1 - raw);
          pitch = THREE.MathUtils.lerp(1.94 + 0.08 * fury, 1.66, p);
          outYaw = THREE.MathUtils.lerp(0.34 + 0.06 * fury, 0.18, p);
          roll = THREE.MathUtils.lerp(0.28, 0.14, p);
          elbowFlex = THREE.MathUtils.lerp(1.18, 0.36, p);
          wristPitch = THREE.MathUtils.lerp(-0.34, 0.18, p);
          splay = THREE.MathUtils.lerp(0.94, 0.12, p);
          curl = THREE.MathUtils.lerp(0.18, 0.96, p);
          lift = 0.028 * (1 - p);
          torsoTwist = THREE.MathUtils.lerp(0.19 + 0.04 * fury, -0.06, p);
          forward = THREE.MathUtils.lerp(-0.042, 0.044, p);
        } else if (localT >= windDur + strikeDur && localT < windDur + strikeDur + dragDur) {
          const p = smoothstep(localT - windDur - strikeDur, 0, dragDur);
          const scrapeVib = Math.sin(t * 62) * 0.018 * (1 - p * 0.4);
          pitch = THREE.MathUtils.lerp(1.66, 0.54, p) + scrapeVib;
          outYaw = THREE.MathUtils.lerp(0.18, -0.14, p);
          roll = THREE.MathUtils.lerp(0.14, 0.05, p);
          elbowFlex = THREE.MathUtils.lerp(0.36, 0.74, p) - scrapeVib * 0.8;
          wristPitch = THREE.MathUtils.lerp(0.18, 0.34, p);
          splay = 0.12;
          curl = 0.96;
          torsoTwist = THREE.MathUtils.lerp(-0.06, -0.17, p);
          forward = THREE.MathUtils.lerp(0.044, 0.028, p);
          dragging = 1 - p * 0.3;
        } else if (
          localT >= windDur + strikeDur + dragDur &&
          localT < windDur + strikeDur + dragDur + releaseDur
        ) {
          const p = smoothstep(localT - windDur - strikeDur - dragDur, 0, releaseDur);
          pitch = THREE.MathUtils.lerp(0.54, 0.24, p);
          outYaw = THREE.MathUtils.lerp(-0.14, 0.12, p);
          roll = THREE.MathUtils.lerp(0.05, 0.08, p);
          elbowFlex = THREE.MathUtils.lerp(0.74, 0.32, p);
          wristPitch = THREE.MathUtils.lerp(0.34, -0.04, p);
          splay = THREE.MathUtils.lerp(0.12, 0.24, p);
          curl = THREE.MathUtils.lerp(0.96, 0.24, p);
          torsoTwist = THREE.MathUtils.lerp(-0.17, 0, p);
          forward = THREE.MathUtils.lerp(0.028, 0, p);
        }
        return { pitch, outYaw, roll, elbowFlex, wristPitch, splay, curl, lift, torsoTwist, forward, dragging };
      };

      // Pick active slash window per arm (3 right-arm slashes, 2 left-arm slashes -> 5 escalating hits!)
      const pickRightSlash = () => {
        if (a < 1.12) return evalClawArm(a - 0.04, 0.38, 0.08, 0.48, 0.14, 0.9);
        if (a < 2.06) return evalClawArm(a - 1.14, 0.32, 0.07, 0.4, 0.12, 1.1);
        return evalClawArm(a - 2.08, 0.28, 0.07, 0.34, 0.14, 1.25);
      };
      const pickLeftSlash = () => {
        if (a < 1.62) return evalClawArm(a - 0.58, 0.38, 0.08, 0.46, 0.12, 1.0);
        return evalClawArm(a - 1.62, 0.3, 0.07, 0.38, 0.14, 1.2);
      };

      let bodyYaw = 0;
      let bodyLean = 0.05;
      let bodyFwd = 0.01;
      let bodyRoll = 0;
      let bodyDip = 0;
      let headPitch = 0.05;
      let headYaw = 0;
      let headTilt = 0;
      let rPitch = 0.22, rYaw = 0.12, rRoll = 0.08, rElbow = 0.3, rWrist = -0.04, rSplay = 0.24, rCurl = 0.22, rLift = 0, rPalm = 0.84;
      let lPitch = 0.22, lYaw = 0.12, lRoll = 0.08, lElbow = 0.3, lWrist = -0.04, lSplay = 0.24, lCurl = 0.22, lLift = 0, lPalm = 0.84;
      let glowBoost = 0;

      if (a < 2.78) {
        // Phase 1A (0.00–2.78s): 5 frantic alternating wood-gouging slashes!
        const rArm = pickRightSlash();
        const lArm = pickLeftSlash();
        bodyYaw = rArm.torsoTwist - lArm.torsoTwist;
        bodyLean = 0.05 + Math.max(rArm.forward, lArm.forward) * 1.15;
        bodyFwd = (rArm.forward + lArm.forward) * 0.72;
        bodyRoll = -bodyYaw * 0.24;
        bodyDip = -Math.max(rArm.dragging, lArm.dragging) * 0.03 + Math.max(rArm.lift, lArm.lift) * 0.55;
        headYaw = -bodyYaw * 0.82;
        headTilt =
          0.14 * smoothstep(a, 0, 0.3) * (1 - smoothstep(a, 0.5, 0.7)) +
          Math.sin(t * 22) * 0.03 * Math.max(rArm.dragging, lArm.dragging);
        ({ pitch: rPitch, outYaw: rYaw, roll: rRoll, elbowFlex: rElbow, wristPitch: rWrist, splay: rSplay, curl: rCurl, lift: rLift } = rArm);
        ({ pitch: lPitch, outYaw: lYaw, roll: lRoll, elbowFlex: lElbow, wristPitch: lWrist, splay: lSplay, curl: lCurl, lift: lLift } = lArm);
        glowBoost = Math.max(rArm.dragging, lArm.dragging) * 0.35;
      } else if (a < 3.36) {
        // Phase 1B (2.78–3.36s): Slams BOTH hands onto doors & frantically rattles/pries — realizes they won't open!
        const p = smoothstep(a, 2.78, 2.94);
        const strain = Math.sin((a - 2.86) * 26);
        const tug = Math.abs(strain);
        bodyLean = THREE.MathUtils.lerp(0.05, 0.08 - tug * 0.11, p);
        bodyFwd = THREE.MathUtils.lerp(0.02, 0.03 - tug * 0.06, p);
        bodyRoll = strain * 0.055 * p;
        headPitch = 0.08;
        headTilt = strain * 0.12 * p;
        rPitch = lPitch = THREE.MathUtils.lerp(0.45, 1.16 + tug * 0.08, p);
        rYaw = lYaw = THREE.MathUtils.lerp(0.1, -0.1 + tug * 0.18, p);
        rRoll = lRoll = 0.14 + tug * 0.12;
        rElbow = lElbow = 0.48 + tug * 0.45;
        rWrist = lWrist = 0.18;
        rPalm = lPalm = 0.42;
        rSplay = lSplay = 0.12;
        rCurl = lCurl = 0.96;
        glowBoost = 0.45 + tug * 0.25;
      } else if (a < roarEnd) {
        // Phase 2 (3.36–roarEnd): FURIOUS BANSHEE ROAR sustained cleanly until she finishes yelling!
        if (a < 3.6) {
          const p = smoothstep(a, 3.36, 3.6);
          bodyLean = THREE.MathUtils.lerp(0.04, 0.17, p);
          bodyFwd = THREE.MathUtils.lerp(0.0, -0.05, p);
          bodyDip = -0.045 * p;
          headPitch = THREE.MathUtils.lerp(0.08, 0.24, p);
          rPitch = lPitch = THREE.MathUtils.lerp(1.18, 0.88, p);
          rYaw = lYaw = THREE.MathUtils.lerp(0.05, 0.34, p);
          rElbow = lElbow = THREE.MathUtils.lerp(0.6, 1.12, p);
          rSplay = lSplay = THREE.MathUtils.lerp(0.15, 0.65, p);
          rCurl = lCurl = THREE.MathUtils.lerp(0.92, 0.65, p);
          rPalm = lPalm = 0.55;
          glowBoost = 0.55 + p * 0.4;
        } else {
          // Two dramatic vocal surges matching "啊——！！" (arch back) -> "出来！！给我滚出来——！！" (snarl forward!)
          const burst = smoothstep(a, 3.6, 3.86);
          const settle = 1 - smoothstep(a, roarEnd - 0.52, roarEnd);
          const roarEnv = burst * settle;
          const vocalTremor = Math.sin(t * 46) * 0.062 * roarEnv;
          const midPt = 3.6 + (roarEnd - 3.6) * 0.42;
          const archBack = smoothstep(a, 3.6, 4.1) * (1 - smoothstep(a, midPt, midPt + 0.65));
          const lungeSnarl = smoothstep(a, midPt, midPt + 0.55) * (1 - smoothstep(a, roarEnd - 0.52, roarEnd));

          bodyLean = 0.12 * (1 - burst) - 0.22 * archBack + 0.14 * lungeSnarl;
          bodyFwd = -0.05 * (1 - burst) - 0.08 * archBack + 0.05 * lungeSnarl;
          bodyDip = 0.045 * archBack - 0.025 * lungeSnarl;
          bodyRoll = vocalTremor * 0.55;
          headPitch = -0.34 * archBack + 0.07 * (1 - archBack);
          headYaw = Math.sin(t * 28) * 0.095 * roarEnv;
          headTilt = vocalTremor * 1.45 + 0.16 * lungeSnarl;

          rPitch = lPitch = THREE.MathUtils.lerp(0.88, 1.56, roarEnv) + Math.sin(t * 36) * 0.04 * roarEnv;
          rYaw = lYaw = THREE.MathUtils.lerp(0.34, 0.78, roarEnv) - 0.22 * lungeSnarl;
          rRoll = lRoll = THREE.MathUtils.lerp(0.18, 0.44, roarEnv);
          rElbow = lElbow = THREE.MathUtils.lerp(1.12, 0.54, roarEnv);
          rWrist = lWrist = -0.28 * roarEnv;
          rPalm = lPalm = 0.48;
          rSplay = lSplay = 0.98 * roarEnv + 0.2 * (1 - roarEnv);
          rCurl = lCurl = 0.48 * roarEnv + 0.25 * (1 - roarEnv);
          rLift = lLift = 0.032 * roarEnv;
          glowBoost = 1.15 * roarEnv + Math.sin(t * 34) * 0.24 * roarEnv;
        }
      } else {
        // Phase 3 (roarEnd–totalEnd): Sudden chilling stillness — leans close to slats, cocks head 27° until threat COMPLETES!
        const calmP = smoothstep(a, roarEnd, roarEnd + 0.55);
        const linger = 1 - smoothstep(a, totalEnd - 0.85, totalEnd);
        const w = calmP * linger;
        bodyLean = THREE.MathUtils.lerp(0.05, 0.09, w);
        bodyFwd = THREE.MathUtils.lerp(0.0, 0.04, w);
        bodyRoll = Math.sin(t * 1.8) * 0.022 * w;
        headPitch = 0.07;
        headTilt = 0.47 * w + Math.sin(t * 14) * 0.018 * w;
        // Left hand rests eerily low near the left door stile while right arm lowers slowly
        lPitch = THREE.MathUtils.lerp(0.9, 0.72, calmP) * linger + 0.2 * (1 - linger);
        lYaw = 0.06 * w;
        lElbow = 0.52 * w + 0.28 * (1 - w);
        lWrist = 0.1 * w;
        lPalm = 0.65;
        lSplay = 0.35 * w;
        lCurl = 0.42 * w;
        rPitch = THREE.MathUtils.lerp(0.85, 0.22, calmP);
        rYaw = 0.12;
        rElbow = 0.28;
        rCurl = 0.26;
        glowBoost = 0.4 * w;
      }

      this.model.rotation.set(
        THREE.MathUtils.lerp(lean, bodyLean, activeB),
        bodyYaw * activeB,
        THREE.MathUtils.lerp(roll, bodyRoll, activeB)
      );
      this.model.position.set(
        THREE.MathUtils.lerp(this.model.position.x, -bodyYaw * 0.09, activeB),
        height + bodyDip * activeB,
        THREE.MathUtils.lerp(this.model.position.z, bodyFwd, activeB)
      );
      this.headGroup.rotation.set(
        THREE.MathUtils.lerp(this.headGroup.rotation.x, headPitch - bodyLean, activeB),
        headYaw * activeB,
        headTilt * activeB
      );

      this.rightArm.poseScratch(
        rPitch * activeB,
        rYaw * activeB,
        rRoll * activeB,
        rElbow * activeB,
        rWrist * activeB,
        rSplay * activeB,
        rCurl * activeB,
        rLift * activeB,
        rPalm
      );
      this.leftArm.poseScratch(
        lPitch * activeB,
        lYaw * activeB,
        lRoll * activeB,
        lElbow * activeB,
        lWrist * activeB,
        lSplay * activeB,
        lCurl * activeB,
        lLift * activeB,
        lPalm
      );
      this.faceLight.intensity = 0.62 + glowBoost * activeB;
    } else if (this.state === 'breaching' && this.breachAnimTime >= 0) {
      // Realistic 4-Beat Two-Handed Wardrobe Door-Pull & Fatal Grab Choreography:
      // Beat 1 (0.00–0.36s): Both hands reach to center seam & grip the two wooden door pulls tightly
      // Beat 2 (0.36–0.96s): Lean back with weight & fling BOTH arms wide outward — doors swing open 1:1 with her hands!
      // Beat 3 (0.96–1.36s): Exposed doorway pause — hunch forward, spread wide black claws with sinister grin
      // Beat 4 (1.36–1.92s): Explosive two-handed lunge straight into wardrobe, clamping both hands around player -> DEATH!
      const b = this.breachAnimTime;
      let pitch = 0.28;
      let outYaw = 0.1;
      let roll = 0.08;
      let elbowFlex = 0.32;
      let wristPitch = 0;
      let palmRoll = 0.42;
      let splay = 0.25;
      let curl = 0.25;
      let bodyLean = 0.05;
      let bodyFwd = 0.02;
      let bodyDip = 0;
      let headTilt = 0.08;
      let headPitch = 0.06;

      if (b < 0.36) {
        // Beat 1: Reach forward & clasp both hands onto center door pulls
        const p = smoothstep(b, 0.0, 0.34);
        pitch = THREE.MathUtils.lerp(0.28, 1.04, p);
        outYaw = THREE.MathUtils.lerp(0.12, -0.18, p);
        roll = THREE.MathUtils.lerp(0.08, 0.12, p);
        elbowFlex = THREE.MathUtils.lerp(0.32, 0.46, p);
        wristPitch = THREE.MathUtils.lerp(-0.04, 0.12, p);
        palmRoll = 0.36;
        splay = THREE.MathUtils.lerp(0.42, 0.1, p);
        curl = THREE.MathUtils.lerp(0.2, 0.94, p);
        bodyLean = THREE.MathUtils.lerp(0.04, 0.07, p);
        bodyFwd = THREE.MathUtils.lerp(0.0, 0.04, p);
        headTilt = 0.1 * p;
      } else if (b < 0.96) {
        // Beat 2: Powerful two-handed pull — lean back & fling both arms wide as the double doors fly open!
        const raw = (b - 0.36) / 0.6;
        const p = 1 - Math.pow(1 - Math.min(1, raw), 2.4); // Explosive initial tug, heavy deceleration at wide open
        const elbowPull = Math.sin(p * Math.PI);
        pitch = THREE.MathUtils.lerp(1.04, 1.24, p);
        outYaw = THREE.MathUtils.lerp(-0.18, 0.72, p);
        roll = THREE.MathUtils.lerp(0.12, 0.36, p);
        elbowFlex = THREE.MathUtils.lerp(0.46, 0.66, p) + elbowPull * 0.56;
        wristPitch = THREE.MathUtils.lerp(0.12, -0.16, p);
        palmRoll = THREE.MathUtils.lerp(0.36, 0.48, p);
        splay = THREE.MathUtils.lerp(0.1, 0.35, smoothstep(raw, 0.68, 1.0));
        curl = THREE.MathUtils.lerp(0.94, 0.74, smoothstep(raw, 0.68, 1.0));
        bodyLean = THREE.MathUtils.lerp(0.07, -0.11, p);
        bodyFwd = THREE.MathUtils.lerp(0.04, -0.09, p);
        bodyDip = 0.025 * elbowPull;
        headTilt = THREE.MathUtils.lerp(0.1, -0.16, p);
        headPitch = 0.04;
      } else if (b < 1.36) {
        // Beat 3: Doors stand wide open — predatory hunch forward, splaying both clawed hands wide!
        const p = smoothstep(b, 0.96, 1.34);
        pitch = THREE.MathUtils.lerp(1.24, 1.54, p);
        outYaw = THREE.MathUtils.lerp(0.72, 0.46, p);
        roll = THREE.MathUtils.lerp(0.36, 0.24, p);
        elbowFlex = THREE.MathUtils.lerp(0.66, 0.5, p);
        wristPitch = THREE.MathUtils.lerp(-0.16, -0.24, p);
        palmRoll = 0.54;
        splay = THREE.MathUtils.lerp(0.35, 0.96, p);
        curl = THREE.MathUtils.lerp(0.74, 0.24, p);
        bodyLean = THREE.MathUtils.lerp(-0.11, 0.16, p);
        bodyFwd = THREE.MathUtils.lerp(-0.09, 0.08, p);
        bodyDip = -0.02 * p;
        headTilt = THREE.MathUtils.lerp(-0.16, 0.24, p);
        headPitch = 0.08;
      } else {
        // Beat 4: Explosive two-handed lunge straight into the open wardrobe, clamping both hands onto the player!
        const lungeRaw = Math.min(1, (b - 1.36) / 0.4);
        const lungeP = 1 - Math.pow(1 - lungeRaw, 3);
        const clampP = smoothstep(b, 1.52, 1.9);
        pitch = THREE.MathUtils.lerp(1.54, 1.58, lungeP);
        outYaw = THREE.MathUtils.lerp(0.46, -0.06, clampP);
        roll = THREE.MathUtils.lerp(0.24, 0.08, clampP);
        elbowFlex =
          THREE.MathUtils.lerp(0.5, 0.22, lungeP) + 0.38 * clampP;
        wristPitch = THREE.MathUtils.lerp(-0.24, 0.28, clampP);
        palmRoll = 0.52;
        splay = THREE.MathUtils.lerp(0.96, 0.1, clampP);
        curl = THREE.MathUtils.lerp(0.24, 0.98, clampP);
        bodyLean = THREE.MathUtils.lerp(0.16, 0.3, lungeP);
        bodyFwd = THREE.MathUtils.lerp(0.08, 0.58, lungeP);
        bodyDip = THREE.MathUtils.lerp(-0.02, -0.1, lungeP);
        headTilt = THREE.MathUtils.lerp(0.24, -0.14, clampP) + Math.sin(t * 42) * 0.04 * clampP;
        headPitch = 0.04;
      }

      const tremor = b >= 1.36 ? Math.sin(t * 48) * 0.018 : 0;
      this.model.rotation.set(bodyLean, 0, tremor);
      this.model.position.set(tremor * 0.4, height + bodyDip, bodyFwd);
      this.headGroup.rotation.set(headPitch - bodyLean, 0, headTilt);

      // Both hands move symmetrically in a realistic double-door pull & twin-hand grab!
      this.leftArm.poseScratch(pitch, outYaw, roll, elbowFlex, wristPitch, splay, curl, 0, palmRoll);
      this.rightArm.poseScratch(pitch, outYaw, roll, elbowFlex, wristPitch, splay, curl, 0, palmRoll);
      this.faceLight.intensity = b >= 1.36 ? 1.35 : 0.72 + smoothstep(b, 0.36, 0.96) * 0.48;
    } else {
      this.faceLight.intensity = 0.56;
    }

    this.shadow.visible = true;
    this.shadow.position.x = 0.057 * drift;
    this.shadow.position.z = advance - 0.6 * Math.sin(lean + train.rotation.x);
    this.shadow.scale.setScalar(Math.max(0.52, 1 + lift * 1.4 - this.altitude * 0.32));
    this.shadow.material.opacity = Math.max(0.14, 0.61 - lift * 1.8 - this.altitude * 0.34);
    this.faceLight.position.set(-0.17, 0.025 - 0.06 * attack, 0.52 + 0.3 * attack);
  }

  private poseGrab(): void {
    const squeeze = THREE.MathUtils.smoothstep(this.closeTime, 0.05, 0.45);
    this.leftArm.pose(1, 0.13 + 0.8 * squeeze, 0, 0, -0.32, 1);
    this.rightArm.pose(1, 0.19 + 0.77 * squeeze, 0, 0, 0.36, 1);
  }

  // Both jumpscares bring her down to the player's face for the locked camera.
  public prepareCloseUp(): void {
    this.group.visible = true;
    this.model.position.set(0, 0.055, 0);
    this.model.rotation.set(0, 0, 0);
    this.shadow.visible = false;
    this.glide = 0;
    this.altitude = 0;
    this.turn = 0;
    this.closeTime = 0;
    this.faceLight.position.set(-0.17, 0.025, 0.52);
    this.faceLight.intensity = 0.56;
    this.poseGrab();
  }

  // Also runs during scripted close-ups, when patrol AI is suspended.
  public animateSilk(elapsed: number, dt = 0): void {
    if (!this.group.visible) return;
    if (this.closeTime >= 0) {
      this.closeTime += dt;
      this.poseGrab();
    }
    this.drape.rotation.x = this.clothLag * 0.115 + Math.sin(elapsed * 2.4) * 0.03;
    this.drape.rotation.z = -this.turn * 0.16;
    const swing = Math.sin(elapsed * 3.2) * 0.045;
    this.tasselLeft.rotation.z = -this.headGroup.rotation.z * 0.82 + swing;
    this.tasselRight.rotation.z = -this.headGroup.rotation.z * 0.82 - swing;
  }

  public getFaceWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return target.set(0, eyeY - pivotY, 0.096).applyMatrix4(this.headGroup.matrixWorld);
  }

  public getChestWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return target.set(0, 1.26, 0.05).applyMatrix4(this.model.matrixWorld);
  }

  public get isPatrolling(): boolean {
    return this.group.visible && this.state === 'patrolling' && !this.pursuing && this.closeTime < 0 && !this.stillTime;
  }

  public get isBreachingWardrobe(): boolean {
    return this.state === 'breaching' && this.breachAnimTime >= 0;
  }

  // Start the prelude during dormancy without delaying any patrol.
  public get omen(): number {
    if (this.state === 'dormant') return Math.max(0, 5 - this.stateTimer);
    if (this.state === 'warning') return 10 - this.stateTimer;
    return this.apparition > 0 ? 11.2 - this.apparition : 0;
  }

  public get voiceMood() {
    if (this.state === 'listening') return 'listen';
    if (this.state === 'CHASE_EVACUATION') return 'escape';
    // Keep angry_mark silent in generic patrol voice so her scripted roar & threat speech play cleanly!
    if (this.state === 'angry_mark') return 'silent';
    if (this.state === 'breaching') return 'found';
    if (this.pursuing) return this.tracking ? 'found' : 'search';
    return this.state === 'patrolling' && this.apparition === 0 ? 'patrol' : 'silent';
  }

  public animateExpression(dt: number, player: THREE.Vector3, voice: number): void {
    if (!this.group.visible) return;
    const close = this.closeTime >= 0;
    const escape = this.state === 'CHASE_EVACUATION';
    const roaring =
      this.state === 'angry_mark' &&
      this.angryAnimTime >= 3.55 &&
      this.angryAnimTime < this.angryRoarEndAt - 0.15;
    const furious = this.state === 'angry_mark' || this.state === 'breaching';
    const listening = this.state === 'listening';
    const mood = close
      ? 'caught'
      : roaring
        ? 'roar'
        : escape || furious
          ? 'chase'
          : listening
            ? 'listen'
            : this.pursuing
              ? 'hunt'
              : 'idle';
    let x = 7 * this.turn, y = 0;
    if (mood !== 'idle') {
      // Don't betray a hidden player's position. Use the same target as the AI.
      const target = close || escape ? player : listening || furious ? this.peekTargetPos : this.lastSeenPos;
      const local = this.headGroup.worldToLocal(this.localGaze.copy(target));
      const depth = Math.max(0.25, local.z - 0.09);
      x = THREE.MathUtils.clamp(68 * local.x / depth, -24, 24);
      y = THREE.MathUtils.clamp(52 * (eyeY - pivotY - local.y) / depth, -7, 8);
    }
    this.expression.update(dt, mood, x, y, voice, this.closeTime, this.veilHorror);
  }

  public enterEvacuationChase(
    playerPos: THREE.Vector3,
    behindDist = 12.0,
    minZ = -20.95
  ): void {
    this.closeTime = -1;
    this.apparition = this.spasm = this.stillTime = 0;
    this.turn = 0;
    this.altitude = 0;
    this.state = 'CHASE_EVACUATION';
    this.suspicion = 0;
    this.chimeTimer = 0.2;
    this.group.visible = true;
    this.reach = Math.max(this.reach, 0.28);
    this.updateHover(0, 0, true);

    const spawn = this.navigation.pointAlong(playerPos, { x: 0, z: minZ }, behindDist);
    this.group.position.set(spawn.x, 0, spawn.z);
    const approach = this.navigation.next(spawn, playerPos) ?? playerPos;
    this.group.rotation.y = Math.atan2(approach.x - spawn.x, approach.z - spawn.z);
    this.headGroup.rotation.set(-0.04, 0, 0.16);
  }

  public reset(): void {
    this.doorwayTime = this.doorwayCooldown = this.retreatTime = this.lunge = 0;
    this.apparition = this.spasm = this.stillTime = 0;
    this.nextSpasm = 3.7;
    this.veilHorror = this.tracking = false;
    this.state = 'dormant';
    this.pursuing = false;
    this.expression.still(false);
    this.stateTimer = 12.0;
    this.suspicion = 0;
    this.chimeTimer = 0;
    this.turn = this.reach = this.clothLag = this.glide = this.altitude = 0;
    this.closeTime = -1;
    this.costume.train.rotation.set(0, 0, 0);
    this.updateHover(0, 0, false);
    this.shadow.visible = false;
    this.spotCooldown = 0;
    this.twitchTimer = 0;
    this.twitchAngle = 0;
    this.hasPeekedThisPatrol = false;
    this.activeRoute = [];
    this.routeIdx = 0;
    this.routeCycle = 0;
    this.chaseMemoryTimer = 0;
    this.alertBoost = 1.0;
    this.rememberedWardrobes.clear();
    this.targetWardrobe = null;
    this.angryAnimTime = -1;
    this.angrySlamStep = 0;
    this.angryRoarEndAt = 9.2;
    this.angryThreatEndAt = 19.5;
    this.breachAnimTime = -1;
    this.breachStep = 0;
    this.wardrobeShake = 0;
    this.group.visible = false;
    this.group.position.set(0, 0.0, this.startZ);
    this.group.rotation.y = 0;
    this.headGroup.rotation.set(0, 0, 0);
  }

  /**
   * Called the instant the player climbs into a hiding spot.
   * Implements Wardrobe Memory & Breach Kill:
   * - Stealthy hide (NOT chased AND NOT seen entering): returns 'none'. Even if this wardrobe was
   *   remembered earlier, she will NOT rip open the door; normal listening + breath-holding applies!
   * - Witnessed hide (chased OR seen entering a wooden wardrobe):
   *   * 1st time for this wardrobe: remembers it and gets angry outside (no breath-holding required!).
   *   * 2nd+ time for this SAME wardrobe: charges straight in, rips both doors open & kills the player!
   */
  public onPlayerEnteredHidingSpot(
    spot: HidingSpot,
    playerPos: THREE.Vector3,
    wallOccluders: THREE.Object3D[]
  ): 'none' | 'angry_mark' | 'breaching' {
    // Only wooden wardrobes with double doors participate in wardrobe memory / door-breach kill
    if (!spot.doorPivotLeft || !spot.doorPivotRight) return 'none';
    if (!this.group.visible) return 'none';
    if (
      this.state === 'dormant' ||
      this.state === 'warning' ||
      this.state === 'CHASE_EVACUATION'
    ) {
      return 'none';
    }

    const dx = playerPos.x - this.group.position.x;
    const dz = playerPos.z - this.group.position.z;
    const dist = Math.hypot(dx, dz);
    const brideForwardX = Math.sin(this.group.rotation.y);
    const brideForwardZ = Math.cos(this.group.rotation.y);
    const dot = dist > 0.001 ? (dx * brideForwardX + dz * brideForwardZ) / dist : 1;

    const directSawEntering =
      dist < 24 &&
      (dist < 3.6 || dot > 0.35) &&
      this.hasLineOfSight(playerPos, wallOccluders);
    const wasChased = this.pursuing || this.chaseMemoryTimer > 0;

    if (!wasChased && !directSawEntering) {
      return 'none';
    }

    this.targetWardrobe = spot;
    // Stand comfortably OUTSIDE the closed wardrobe (~0.90m in front of the door surface) so her arms/face NEVER clip through!
    const outDirX = spot.outsidePos.x - spot.insidePos.x;
    const outDirZ = spot.outsidePos.z - spot.insidePos.z;
    const outLen = Math.hypot(outDirX, outDirZ) || 1;
    const nx = outDirX / outLen;
    const nz = outDirZ / outLen;
    const backedPos = new THREE.Vector3(
      spot.outsidePos.x + nx * 0.22,
      spot.outsidePos.y,
      spot.outsidePos.z + nz * 0.22
    );
    const halfBackedPos = new THREE.Vector3(
      spot.outsidePos.x + nx * 0.12,
      spot.outsidePos.y,
      spot.outsidePos.z + nz * 0.12
    );
    this.peekStandPos.copy(
      this.navigation.hasSight(spot.outsidePos, backedPos)
        ? backedPos
        : this.navigation.hasSight(spot.outsidePos, halfBackedPos)
          ? halfBackedPos
          : spot.outsidePos
    );
    this.peekTargetPos.copy(spot.insidePos);
    this.chaseMemoryTimer = 0;
    this.suspicion = 0;
    this.hasPeekedThisPatrol = true;

    if (this.rememberedWardrobes.has(spot.id)) {
      // 2nd+ time chased/seen into the SAME remembered wardrobe -> TWO-HANDED DOOR PULL OPEN & FATAL GRAB!
      this.state = 'breaching';
      this.breachAnimTime = -1;
      this.breachStep = 0;
      this.stateTimer = 1.94;
      return 'breaching';
    }

    // 1st time chased/seen into this wardrobe -> 5-hit multi-claw frenzy -> full roar -> full threat speech -> leaves directly!
    this.rememberedWardrobes.add(spot.id);
    this.state = 'angry_mark';
    this.angryAnimTime = -1;
    this.angrySlamStep = 0;
    this.angryRoarEndAt = 9.2;
    this.angryThreatEndAt = 19.5;
    this.stateTimer = 19.5;
    return 'angry_mark';
  }

  public alertToRoom(room: 'west' | 'east' | 'kitchen' | 'parlor' | 'backyard'): void {
    if (
      this.state === 'CHASE_EVACUATION' ||
      this.state === 'breaching' ||
      this.state === 'angry_mark'
    ) {
      return;
    }
    this.hasPeekedThisPatrol = false;
    this.alertBoost = room === 'backyard' ? 1.38 : 1.28;
    this.apparition = this.stillTime = 0;

    const routes: Record<typeof room, { x: number; z: number }[]> = {
      west: [
        { x: 0, z: -11.2 },
        { x: -4.6, z: -11.4 },
        { x: -4.2, z: -13.6 },
        { x: -4.8, z: -11.4 },
        { x: 0, z: -11.2 },
        { x: 0, z: -14.8 },
      ],
      east: [
        { x: 0, z: -8.0 },
        { x: 4.6, z: -8.0 },
        { x: 5.2, z: -11.5 },
        { x: 4.5, z: -8.0 },
        { x: 0, z: -8.0 },
        { x: 0, z: -14.8 },
      ],
      kitchen: [
        { x: 0, z: -1.6 },
        { x: 3.4, z: -1.6 },
        { x: 5.8, z: -1.5 },
        { x: 5.4, z: -4.2 },
        { x: 3.4, z: -1.6 },
        { x: 0, z: -8.0 },
        { x: 0, z: -14.8 },
      ],
      parlor: [
        { x: -1.8, z: -2.4 },
        { x: -4.8, z: -1.2 },
        { x: -6.2, z: -2.5 },
        { x: -4.6, z: 0.8 },
        { x: -1.4, z: -2.4 },
        { x: 0, z: -14.8 },
      ],
      backyard: [
        { x: 0, z: -8.0 },
        { x: 4.8, z: -8.0 },
        { x: 5.0, z: -15.6 },
        { x: 2.2, z: -17.6 },
        { x: -2.2, z: -17.8 },
        { x: -5.0, z: -15.8 },
        { x: -4.6, z: -11.2 },
        { x: 0, z: -14.8 },
      ],
    };
    this.activeRoute = routes[room];
    this.routeIdx = 0;

    if (!this.group.visible) {
      this.group.visible = true;
      this.chimeTimer = 0.35;
      this.updateHover(0, 0, false);
      this.group.position.set(0, 0.0, this.startZ);
      this.group.rotation.y = 0;
      this.callbacks.onWarningStart();
    }
    this.state = 'patrolling';
  }

  /**
   * Subtle acoustic investigation: loud doors or disturbances within `hearRadius` pull a patrolling
   * Ghost Bride toward the noise position without instant teleporting.
   */
  public hearNoise(pos: THREE.Vector3, hearRadius = 11.5): void {
    if (
      !this.group.visible ||
      this.state !== 'patrolling' ||
      this.pursuing
    ) {
      return;
    }
    const dist = Math.hypot(pos.x - this.group.position.x, pos.z - this.group.position.z);
    if (dist > hearRadius) return;
    this.lastSeenPos.copy(pos);
    this.chaseMemoryTimer = Math.max(this.chaseMemoryTimer, 2.2);
  }

  // Let the clapper settle between sways. Only decide the cadence once sensing has run.
  private updateChime(dt: number, distance: number, evacSpeedMultiplier: number): void {
    const evacuating = this.state === 'CHASE_EVACUATION';
    this.chimeTimer -= dt * (evacuating ? evacSpeedMultiplier : 1);
    if (this.chimeTimer > 0) return;

    const listening = this.state === 'listening';
    if (distance >= (listening ? 10 : evacuating ? 17.5 : 16.5)) return;

    const sway = Math.random();
    if (listening) {
      this.chimeTimer = 2.9 + sway * 0.8;
      this.callbacks.onBrideStepChime(0.4);
    } else if (evacuating) {
      this.chimeTimer = 1.15 + sway * 0.37;
      this.callbacks.onBrideStepChime(0.88);
    } else if (this.pursuing) {
      this.chimeTimer = 1.35 + sway * 0.48;
      this.callbacks.onBrideStepChime(0.9);
    } else {
      this.chimeTimer = 1.85 + sway * 0.85;
      this.callbacks.onBrideStepChime(this.state === 'returning' ? 0.57 : 0.72);
    }
  }

  private pickSearchRoute(playerPos: THREE.Vector3): { x: number; z: number }[] {
    // Bias search toward the player's current zone (~65% of the time) so no room or courtyard is ever a safe camp!
    if (Math.random() < 0.65) {
      if (playerPos.z > 3.2) {
        // Player is in Front Courtyard
        const courtyardRoutes = [0, 2, 3];
        return this.patrolRoutes[courtyardRoutes[this.routeCycle % courtyardRoutes.length]];
      }
      if (playerPos.z < -15.8) {
        // Player is in Backyard
        const backRoutes = [1, 4];
        return this.patrolRoutes[backRoutes[this.routeCycle % backRoutes.length]];
      }
      if (playerPos.x < -1.8 && playerPos.z > -8.8) {
        // Player is in Guest Parlor (Zone A)
        const parlorRoutes = [0, 3];
        return this.patrolRoutes[parlorRoutes[this.routeCycle % parlorRoutes.length]];
      }
      if (playerPos.x > 1.8 && playerPos.z > -6.4) {
        // Player is in Old Kitchen (Zone B)
        const kitchenRoutes = [2, 4];
        return this.patrolRoutes[kitchenRoutes[this.routeCycle % kitchenRoutes.length]];
      }
    }
    return this.patrolRoutes[this.routeCycle % this.patrolRoutes.length];
  }

  public triggerSoon(delaySec = 3.5): void {
    if (this.state === 'dormant' && this.stateTimer > delaySec) {
      this.stateTimer = delaySec;
    }
  }

  /**
   * Checks real 3D line-of-sight between Ghost Bride's eyes and the player against all solid walls.
   * Uses a 10Hz (0.10s) cache to avoid running ~50 mesh ray intersections every single frame.
   */
  private hasLineOfSight(playerPos: THREE.Vector3, wallOccluders: THREE.Object3D[]): boolean {
    if (!this.hasClearSight(playerPos)) {
      this.losCachedResult = false;
      return false;
    }
    if (wallOccluders.length === 0) {
      this.losCachedResult = true;
      return true;
    }
    if (this.losCacheTimer > 0) {
      return this.losCachedResult;
    }
    this.losCacheTimer = 0.1;
    this.losOrigin.set(this.group.position.x, 1.56 + this.altitude, this.group.position.z);
    this.losTarget.set(playerPos.x, Math.max(0.5, playerPos.y - 0.1), playerPos.z);
    this.losDir.subVectors(this.losTarget, this.losOrigin);
    const len = this.losDir.length();
    if (len < 0.35) {
      this.losCachedResult = true;
      return true;
    }
    this.losDir.divideScalar(len);

    this.losRaycaster.set(this.losOrigin, this.losDir);
    this.losRaycaster.near = 0.15;
    this.losRaycaster.far = Math.max(0.2, len - 0.25);
    const hits = this.losRaycaster.intersectObjects(wallOccluders, false);
    this.losCachedResult = hits.length === 0;
    return this.losCachedResult;
  }

  /**
   * Human-like 120° FOV long-range vision (±60°, up to 26m, wall-occluded) +
   * peripheral glance (±60°~±95°, 4.5m/5.8m) + behind-the-back awareness (2.2m instant / 3.8m footsteps / 4.2m red veil).
   */
  private sensePlayer(
    playerPos: THREE.Vector3,
    isInsideHide: boolean,
    isHoldingBreath: boolean,
    isWearingVeil: boolean,
    playerMoveRatio: number,
    wallOccluders: THREE.Object3D[]
  ): 'vision' | 'peripheral' | 'rear' | null {
    if (isInsideHide || !this.group.visible) return null;

    const dx = playerPos.x - this.group.position.x;
    const dz = playerPos.z - this.group.position.z;
    const horizDist = Math.hypot(dx, dz);

    // Beyond maximum human corridor sightline (26m)
    if (horizDist > 26.0) return null;

    // Must not be blocked by a solid wall
    if (!this.hasLineOfSight(playerPos, wallOccluders)) {
      return null;
    }

    // Immediate touch range regardless of angle
    if (horizDist < 1.35) return 'rear';

    // Ghost Bride faces local +Z -> world forward = (sin(yaw), cos(yaw))
    const yaw = this.group.rotation.y;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const dot = (fwdX * dx + fwdZ * dz) / horizDist;

    // 1) Main Human Binocular FOV: 120° (±60°, cos(60°) = 0.50), full sightline up to 26m!
    if (dot >= 0.5) {
      return 'vision';
    }

    // 2) Peripheral Vision (±60° ~ ±95°, cos(95°) ≈ -0.087): 4.5m normal / 5.8m with red veil
    if (dot >= -0.087) {
      const peripheralRange = isWearingVeil ? 5.8 : 4.5;
      if (horizDist <= peripheralRange) {
        return 'peripheral';
      }
      return null;
    }

    // 3) Directly Behind Her Back (rear 170° blind sector, dot < -0.087):
    //    - <= 2.2m: Instant sixth-sense / presence detection even if still
    //    - <= 3.8m: Hears footsteps if player is moving without holding breath
    //    - <= 4.2m: Senses crimson bridal veil yin-resonance behind her
    if (horizDist <= 2.2) return 'rear';
    if (isWearingVeil && horizDist <= 4.2) return 'rear';
    if (playerMoveRatio > 0.12 && !isHoldingBreath && horizDist <= 3.8) return 'rear';

    return null;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    activeHidingSpot: HidingSpot | null,
    isHoldingBreath: boolean,
    isWearingVeil: boolean,
    relicsCollected: number,
    evacSpeedMultiplier = 1.0,
    wallOccluders: THREE.Object3D[] = [],
    playerMoveRatio = 0
  ): BrideUpdateResult {
    let warningText: string | null = null;
    let lanternTurbulence = 0;
    let caughtPlayer = false;
    let pursuing = this.state === 'CHASE_EVACUATION';
    let pursuitDistance: number | null = null;

    this.veilHorror = isWearingVeil;
    this.doorwayTime = Math.max(0,this.doorwayTime - dt);
    this.doorwayCooldown = Math.max(0,this.doorwayCooldown - dt);
    this.apparition = Math.max(0, this.apparition - dt);
    this.stillTime = Math.max(0, this.stillTime - dt);
    this.spasm = Math.max(0, this.spasm - dt);
    const isInsideHide = Boolean(activeHidingSpot && activeHidingSpot.isInside);

    if (this.spotCooldown > 0) this.spotCooldown -= dt;
    if (this.losCacheTimer > 0) this.losCacheTimer -= dt;

    // Use horizontal XZ distance (group.position.y is floor 0 while playerPos.y is eye height 1.62m!)
    const dist = this.group.visible
      ? Math.hypot(playerPos.x - this.group.position.x, playerPos.z - this.group.position.z)
      : 999;

    if (this.group.visible) {
      this.twitchTimer -= dt;
      if (this.twitchTimer <= 0) {
        this.twitchTimer = 1.6 + Math.random() * 2.4;
        this.twitchAngle = (Math.random() > 0.5 ? 1 : -1) * (0.14 + Math.random() * 0.14);
      }
      this.twitchAngle = THREE.MathUtils.lerp(this.twitchAngle, 0, Math.min(1, dt * 8));

      const baseTilt = this.state === 'listening' ? 0.2 : 0.045 * Math.sin(elapsed * 1.3) + this.reach * 0.1;
      const kink = this.stillTime > 0 ? 0.44 * this.leanSide : 0;
      this.headGroup.rotation.z = THREE.MathUtils.damp(this.headGroup.rotation.z,
        baseTilt + this.twitchAngle + kink, kink ? 34 : 7, dt);

      const closeFactor = dist < 5 ? 1 : 0;
      this.faceLight.intensity =
        0.49 + this.reach * 0.77 + closeFactor * (Math.sin(elapsed * 24) > 0.7 ? 0.16 : 0.04);
    }

    const glideSpeed = 1.68 * Math.pow(1.08, relicsCollected) * this.alertBoost;
    const nextCooldown = 19.0 * Math.pow(0.85, relicsCollected);

    switch (this.state) {
      case 'dormant': {
        this.suspicion = Math.max(0, this.suspicion - dt * 0.8);
        this.alertBoost = 1.0;
        // Full-map countdown: even camping in the Front Courtyard will eventually draw her out!
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'warning';
          this.stateTimer = 5.0;
          this.hasPeekedThisPatrol = false;
          this.activeRoute = this.pickSearchRoute(playerPos);
          this.routeCycle += 1;
          this.routeIdx = 0;
          this.callbacks.onWarningStart();
        }
        break;
      }

      case 'warning': {
        lanternTurbulence = 1.0;
        warningText = '阴乐骤起……沈红绫正在大宅巡游，快寻找木衣柜或床底躲藏！';
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'patrolling';
          this.group.visible = true;
          this.group.position.set(0, 0.0, this.startZ);
          this.group.rotation.y = 0;
          this.apparition = this.stillTime = 1.2;
          this.chimeTimer = 0.38;
        }
        break;
      }

      case 'patrolling': {
        lanternTurbulence = 0.88;
        warningText = isInsideHide
          ? '沈红绫正在附近游荡……'
          : '沈红绫正在大宅巡逻！快躲进木衣柜或床底！';

        // Let the figure materialise at the altar before starting the pursuit.
        if (this.apparition > 0 && dist > 3.4) break;
        if (
          isInsideHide &&
          activeHidingSpot &&
          !this.hasPeekedThisPatrol &&
          Math.hypot(
            activeHidingSpot.outsidePos.x - this.group.position.x,
            activeHidingSpot.outsidePos.z - this.group.position.z
          ) < 3.4 && this.hasClearSight(activeHidingSpot.outsidePos)
        ) {
          this.hasPeekedThisPatrol = true;
          this.state = 'listening';
          this.stateTimer = 3.5;
          this.peekTargetPos.copy(activeHidingSpot.insidePos);
          this.peekStandPos.copy(activeHidingSpot.outsidePos);
          break;
        }

        // Human-like 120° long-range LOS vision + peripheral glance + rear awareness
        const senseMode = this.sensePlayer(
          playerPos,
          isInsideHide,
          isHoldingBreath,
          isWearingVeil,
          playerMoveRatio,
          wallOccluders
        );

        if (senseMode !== null) {
          pursuitDistance = dist;
          this.lastSeenPos.copy(playerPos);
          this.chaseMemoryTimer = 2.4;
        } else if (this.chaseMemoryTimer > 0) {
          this.chaseMemoryTimer = Math.max(0, this.chaseMemoryTimer - dt);
        }

        if (senseMode !== null || (this.chaseMemoryTimer > 0 && !isInsideHide)) {
          pursuing = true;
          if (senseMode !== null && this.spotCooldown <= 0) {
            this.spotCooldown = 4.0;
            this.callbacks.onSpotPlayer();
          }

          const target = senseMode !== null ? playerPos : this.lastSeenPos;
          if (Math.hypot(target.x - this.group.position.x, target.z - this.group.position.z) > 0.25) {
            const chaseSpeed = glideSpeed * (senseMode !== null ? 1.2 : 1.08);
            this.glideToward(target, chaseSpeed, dt);
          } else {
            this.chaseMemoryTimer = 0;
          }

          warningText =
            senseMode === 'rear'
              ? '她察觉到你在身后了！猛然回头向你扑来——快跑！'
              : senseMode !== null
                ? '她看见你了！血泪双目已锁死你——快跑！'
                : '她正循着你最后的身影追来，快寻找掩体或衣柜！';

          const postDist = Math.hypot(
            playerPos.x - this.group.position.x,
            playerPos.z - this.group.position.z
          );
          if (!isInsideHide && postDist < 1.28 && this.hasLineOfSight(playerPos, wallOccluders)) {
            caughtPlayer = true;
          }
          break;
        }

        // Catch player if they physically walk right into the Ghost Bride without a wall between them
        if (
          !isInsideHide &&
          dist < 1.18 &&
          this.hasLineOfSight(playerPos, wallOccluders)
        ) {
          caughtPlayer = true;
          break;
        }

        // Sensing stays active during each rigid pause.
        const {x,z} = this.group.position;
        const doorZ = x < 0 ? -11.2 : z < -4 ? -8 : -1.6;
        if (this.doorwayCooldown === 0 && Math.abs(Math.abs(x)-1.31) < 0.15 &&
            Math.abs(z-doorZ) < 0.37) {
          // Stay on the corridor side of the door leaf while tilting into view.
          this.leanSide = x < 0 ? -1 : 1;
          this.stillTime = this.doorwayTime = 1.52;
          this.doorwayCooldown = 8;
          this.nextSpasm = 4.2;
        }
        this.nextSpasm -= dt;
        if (this.nextSpasm <= 0) {
          this.nextSpasm = 5.8 + Math.random() * 6;
          this.spasm = 0.56;
          this.leanSide *= -1;
          this.stillTime = 0.72 + Math.random() * 0.65;
        }
        if (this.stillTime > 0) break;
        if (this.activeRoute.length === 0) {
          this.activeRoute = this.patrolRoutes[0];
          this.routeIdx = 0;
        }
        const wp = this.activeRoute[this.routeIdx];
        // A chase can interrupt the return after the final waypoint.
        if (!wp) {
          this.state = 'returning';
          break;
        }
        const dx = wp.x - this.group.position.x;
        const dz = wp.z - this.group.position.z;
        const wpDist = Math.hypot(dx, dz);

        if (wpDist < 0.35) {
          this.routeIdx += 1;
          if (this.routeIdx >= this.activeRoute.length) {
            this.state = 'returning';
            this.retreatTime = 1.45;
          }
        } else {
          // Ease across a waypoint, then sweep away without a footfall.
          const pace = (1.0 + 0.2 * Math.sin(elapsed * 1.74 + Math.sin(elapsed * 0.91)))
            * (0.63 + 0.37 * THREE.MathUtils.smoothstep(wpDist, 0.35, 1.15));
          this.glideToward(wp, glideSpeed * pace, dt);
        }
        break;
      }

      case 'listening': {
        lanternTurbulence = 1.0;
        const standDist = Math.hypot(
          this.peekStandPos.x - this.group.position.x, this.peekStandPos.z - this.group.position.z
        );
        this.glideToward(this.peekStandPos, standDist * 2.5, dt, false);
        const lookDx = this.peekTargetPos.x - this.group.position.x;
        const lookDz = this.peekTargetPos.z - this.group.position.z;
        this.turnToward(lookDx, lookDz, dt);

        if (
          this.sensePlayer(
            playerPos,
            isInsideHide,
            isHoldingBreath,
            isWearingVeil,
            playerMoveRatio,
            wallOccluders
          ) !== null
        ) {
          this.lastSeenPos.copy(playerPos);
          this.chaseMemoryTimer = 2.4;
          this.state = 'patrolling';
          break;
        }

        if (isInsideHide && activeHidingSpot && dist < 3.6 &&
            this.peekStandPos.equals(activeHidingSpot.outsidePos) && this.hasClearSight(this.peekStandPos)) {
          if (!isHoldingBreath) {
            this.suspicion = Math.min(1, this.suspicion + dt * (isWearingVeil ? 0.45 : 0.34));
            warningText = `她惨白的脸正贴在${activeHidingSpot.name}外！快按住【屏息】切勿出声！`;
            if (this.suspicion >= 1) {
              caughtPlayer = true;
            }
          } else {
            this.suspicion = Math.max(0, this.suspicion - dt * 0.65);
            warningText = `屏息中……她歪着头盯着${activeHidingSpot.name}，千万别松手！`;
          }
        } else {
          warningText = '沈红绫悬在附近，正倾听动静……';
        }

        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'patrolling';
        }
        break;
      }

      case 'angry_mark': {
        // 1st time chased/seen into this wardrobe: PURE 3D ANIMATION (NO text spoilers!)
        // Double violent door slam -> stamps permanent crimson bloody handprints on doors -> furious tilted glare -> leaves!
        lanternTurbulence = 1.35;
        this.suspicion = 0;
        const spot = this.targetWardrobe;
        if (!isInsideHide || !spot || activeHidingSpot?.id !== spot.id) {
          this.targetWardrobe = null;
          this.angryAnimTime = -1;
          this.lastSeenPos.copy(playerPos);
          this.chaseMemoryTimer = 2.6;
          this.state = 'patrolling';
          break;
        }

        const standDist = Math.hypot(
          this.peekStandPos.x - this.group.position.x,
          this.peekStandPos.z - this.group.position.z
        );
        // Keep the wooden doors firmly SHUT during angry_mark (never opened on 1st witnessed hide!)
        if (standDist < 1.35 || this.angryAnimTime >= 0) {
          spot.doorOpenAmount = 0;
        }
        if (standDist > 0.14 && this.angryAnimTime < 0) {
          this.glideToward(this.peekStandPos, glideSpeed * 1.4, dt);
        } else {
          if (this.angryAnimTime < 0) this.angryAnimTime = 0;
          this.angryAnimTime += dt;
          // Gently lock her horizontal position to peekStandPos so she never drifts into the closed doors
          this.group.position.x = THREE.MathUtils.lerp(this.group.position.x, this.peekStandPos.x, Math.min(1, dt * 8));
          this.group.position.z = THREE.MathUtils.lerp(this.group.position.z, this.peekStandPos.z, Math.min(1, dt * 8));
          const lookDx = this.peekTargetPos.x - this.group.position.x;
          const lookDz = this.peekTargetPos.z - this.group.position.z;
          this.turnToward(lookDx, lookDz, dt);

          // Slash #1 (Right hand) at 0.46s -> reveal RIGHT door wood claw marks
          if (this.angrySlamStep === 0 && this.angryAnimTime >= 0.46) {
            this.angrySlamStep = 1;
            spot.rattleAmount = 0.95;
            this.wardrobeShake = 0.72;
            this.callbacks.onWardrobeSlam?.('claw');
            if (spot.bloodMarks) {
              if (spot.bloodMarks[1]) spot.bloodMarks[1].visible = true;
              if (spot.bloodMarks[3]) spot.bloodMarks[3].visible = true;
            }
          }
          // Slash #2 (Left hand) at 1.00s -> reveal LEFT door wood claw marks
          if (this.angrySlamStep === 1 && this.angryAnimTime >= 1.0) {
            this.angrySlamStep = 2;
            spot.rattleAmount = 1.05;
            this.wardrobeShake = 0.8;
            this.callbacks.onWardrobeSlam?.('claw');
            if (spot.bloodMarks) {
              for (const m of spot.bloodMarks) m.visible = true;
            }
          }
          // Slash #3 (Right hand, faster & angrier!) at 1.50s
          if (this.angrySlamStep === 2 && this.angryAnimTime >= 1.5) {
            this.angrySlamStep = 3;
            spot.rattleAmount = 1.15;
            this.wardrobeShake = 0.86;
            this.callbacks.onWardrobeSlam?.('claw');
          }
          // Slash #4 (Left hand, frantic!) at 1.96s
          if (this.angrySlamStep === 3 && this.angryAnimTime >= 1.96) {
            this.angrySlamStep = 4;
            spot.rattleAmount = 1.22;
            this.wardrobeShake = 0.9;
            this.callbacks.onWardrobeSlam?.('claw');
          }
          // Slash #5 (Final fierce right slash!) at 2.40s
          if (this.angrySlamStep === 4 && this.angryAnimTime >= 2.4) {
            this.angrySlamStep = 5;
            spot.rattleAmount = 1.28;
            this.wardrobeShake = 0.94;
            this.callbacks.onWardrobeSlam?.('claw');
          }
          // Frustrated twin-hand pry rattle at 2.86s (doors won't budge!)
          if (this.angrySlamStep === 5 && this.angryAnimTime >= 2.86) {
            this.angrySlamStep = 6;
            spot.rattleAmount = 1.35;
            this.wardrobeShake = 0.75;
            this.callbacks.onWardrobeSlam?.('rattle');
          }
          // Phase 2: Furious doorway ROAR at 3.60s — wait for any prior voice to finish, then play full roar!
          if (this.angrySlamStep === 6 && this.angryAnimTime >= 3.6 && !this.callbacks.isVoicePlaying?.()) {
            this.angrySlamStep = 7;
            spot.rattleAmount = 0.7;
            this.wardrobeShake = 0.88;
            const roarDur = this.callbacks.onWardrobeRoar?.();
            const safeRoarDur = typeof roarDur === 'number' && roarDur > 0.5 ? roarDur : 5.5;
            this.angryRoarEndAt = this.angryAnimTime + Math.max(2.6, safeRoarDur);
          }
          // Sustain subtle sonic tremor during peak roar
          if (this.angryAnimTime >= 3.65 && this.angryAnimTime < this.angryRoarEndAt - 0.35) {
            this.wardrobeShake = Math.max(this.wardrobeShake, 0.3);
          }
          // Phase 3: Only AFTER roar audio has completely finished -> speak full venomous threat!
          if (
            this.angrySlamStep === 7 &&
            this.angryAnimTime >= this.angryRoarEndAt + 0.15 &&
            !this.callbacks.isVoicePlaying?.()
          ) {
            this.angrySlamStep = 8;
            const threatDur = this.callbacks.onWardrobeThreat?.();
            const safeThreatDur = typeof threatDur === 'number' && threatDur > 1.0 ? threatDur : 8.8;
            this.angryThreatEndAt = this.angryAnimTime + safeThreatDur + 0.45;
          }

          // Once threat audio is 100% finished -> leave DIRECTLY (returning), skip patrolling empty rooms!
          if (
            this.angrySlamStep === 8 &&
            this.angryAnimTime >= this.angryThreatEndAt &&
            !this.callbacks.isVoicePlaying?.()
          ) {
            this.targetWardrobe = null;
            this.angryAnimTime = -1;
            this.routeIdx = this.activeRoute.length;
            this.retreatTime = 1.15;
            this.state = 'returning';
          }
        }
        break;
      }

      case 'breaching': {
        // 2nd+ time chased/seen into the SAME remembered wardrobe:
        // Approach closed doors -> clasp brass handles -> yank BOTH doors wide open -> lunge in & grab player to death!
        lanternTurbulence = 1.5;
        pursuing = true;
        const spot = this.targetWardrobe;
        if (!isInsideHide || !spot || activeHidingSpot?.id !== spot.id) {
          this.targetWardrobe = null;
          this.breachAnimTime = -1;
          this.breachStep = 0;
          if (!isInsideHide && dist < 1.38 && this.hasLineOfSight(playerPos, wallOccluders)) {
            caughtPlayer = true;
          } else {
            this.lastSeenPos.copy(playerPos);
            this.chaseMemoryTimer = 2.8;
            this.state = 'patrolling';
          }
          break;
        }

        const standDist = Math.hypot(
          this.peekStandPos.x - this.group.position.x,
          this.peekStandPos.z - this.group.position.z
        );
        if (standDist > 0.16 && this.breachAnimTime < 0) {
          // Keep doors closed while rushing up so the two-handed pull-open reads clearly!
          if (standDist < 1.45) spot.doorOpenAmount = 0;
          this.glideToward(this.peekStandPos, glideSpeed * 1.58, dt);
        } else {
          if (this.breachAnimTime < 0) this.breachAnimTime = 0;
          this.breachAnimTime += dt;
          // Lock horizontal anchor squarely in front of the double doors
          this.group.position.x = THREE.MathUtils.lerp(
            this.group.position.x,
            this.peekStandPos.x,
            Math.min(1, dt * 10)
          );
          this.group.position.z = THREE.MathUtils.lerp(
            this.group.position.z,
            this.peekStandPos.z,
            Math.min(1, dt * 10)
          );
          const lookDx = this.peekTargetPos.x - this.group.position.x;
          const lookDz = this.peekTargetPos.z - this.group.position.z;
          this.turnToward(lookDx, lookDz, dt);

          const b = this.breachAnimTime;
          if (b < 0.36) {
            // Beat 1: Hands clamp onto closed doors — slight latch rattle right before the pull
            spot.doorOpenAmount = 0;
            if (this.breachStep === 0 && b >= 0.28) {
              this.breachStep = 1;
              spot.rattleAmount = 0.55;
              this.wardrobeShake = 0.25;
            }
          } else if (b < 0.96) {
            // Beat 2: Doors swing wide open 1:1 synchronized with her two-handed pull!
            const raw = (b - 0.36) / 0.6;
            const pullCurve = 1 - Math.pow(1 - Math.min(1, raw), 2.4);
            spot.doorOpenAmount = pullCurve * 1.38;
            if (this.breachStep < 2) {
              this.breachStep = 2;
              this.wardrobeShake = 0.68;
              this.callbacks.onWardrobeSlam?.('rip');
              this.callbacks.onSpotPlayer();
            }
          } else {
            // Beat 3 & 4: Doors stay flung wide open while she spreads claws & lunges in to grab!
            spot.doorOpenAmount = 1.38;
            if (this.breachStep < 3 && b >= 1.38) {
              this.breachStep = 3;
              this.wardrobeShake = 1.0;
              this.callbacks.onWardrobeGrab?.();
            }
          }

          if (b >= 1.92) {
            this.targetWardrobe = null;
            this.breachAnimTime = -1;
            this.breachStep = 0;
            caughtPlayer = true;
          }
        }
        break;
      }

      case 'returning': {
        lanternTurbulence = 0.5;
        this.suspicion = Math.max(0, this.suspicion - dt * 0.7);
        this.alertBoost = 1.0;
        warningText = '沈红绫缓缓退回深宅阴影……';

        if (
          !isInsideHide &&
          dist < 1.22 &&
          this.hasLineOfSight(playerPos, wallOccluders)
        ) {
          caughtPlayer = true;
          break;
        }

        // Even while returning, if she spots/senses the player directly, break off return and chase!
        if (
          this.sensePlayer(
            playerPos,
            isInsideHide,
            isHoldingBreath,
            isWearingVeil,
            playerMoveRatio,
            wallOccluders
          ) !== null
        ) {
          this.lastSeenPos.copy(playerPos);
          this.chaseMemoryTimer = 2.4;
          this.state = 'patrolling';
          break;
        }

        const dx = 0 - this.group.position.x;
        const dz = this.startZ - this.group.position.z;
        const dRet = Math.hypot(dx, dz);
        if (dRet < 0.4) {
          this.group.visible = false;
          this.state = 'dormant';
          this.stateTimer = Math.max(8.5, nextCooldown);
          this.suspicion = 0;
        } else {
          this.retreatTime = Math.max(0, this.retreatTime - dt);
          if (this.retreatTime > 0) this.turnToward(-dx, -dz, dt);
          this.glideToward({ x: 0, z: this.startZ }, glideSpeed * 1.15, dt, this.retreatTime === 0);
        }
        break;
      }

      case 'CHASE_EVACUATION': {
        lanternTurbulence = 1.25;
        this.group.visible = true;

        const baseChaseSpeed = 2.18;
        const speed = baseChaseSpeed * evacSpeedMultiplier;

        this.glideToward(playerPos, speed, dt);
        if (!isInsideHide && this.hasLineOfSight(playerPos, wallOccluders)) {
          pursuitDistance = dist;
          caughtPlayer = dist < 1.28;
        }
        break;
      }
    }

    if (pursuing || this.state !== 'patrolling') this.stillTime = this.spasm = this.doorwayTime = 0;
    const near = pursuitDistance === null ? 0 : 1 - THREE.MathUtils.smoothstep(dist,1.37,2.25);
    this.lunge = THREE.MathUtils.damp(this.lunge,near,14,dt);
    this.tracking = pursuitDistance !== null;
    this.pursuing = pursuing;
    if (this.group.visible) {
      if (!caughtPlayer && !this.stillTime) this.updateChime(dt, dist, evacSpeedMultiplier);
      // When pursuing an elevated player (standing on tables, benches, stove, chests, etc.),
      // smoothly levitate upward to match the player's eye height (capped safely below 3.5m ceiling)!
      const targetEyeY =
        this.state === 'CHASE_EVACUATION'
          ? playerPos.y
          : pursuing
            ? this.lastSeenPos.y
            : 1.62;
      const targetAltitude = pursuing
        ? THREE.MathUtils.clamp(targetEyeY - 1.62, 0, 1.18)
        : 0;
      const elevDelta = pursuing ? targetEyeY - (1.62 + this.altitude) : 0;
      const elevPitch = pursuing
        ? THREE.MathUtils.clamp(-Math.atan2(elevDelta, Math.max(1.2, dist)), -0.42, 0.25)
        : 0;
      this.updateHover(dt, elapsed, pursuing, targetAltitude, elevPitch);
    }
    if (this.wardrobeShake > 0) {
      this.wardrobeShake = Math.max(0, this.wardrobeShake - dt * 3.1);
    }

    return {
      state: this.state,
      distanceToPlayer: dist,
      pursuitDistance,
      warningText,
      lanternTurbulence,
      caughtPlayer,
      suspicion: this.suspicion,
      cameraShake: this.wardrobeShake,
    };
  }
}
