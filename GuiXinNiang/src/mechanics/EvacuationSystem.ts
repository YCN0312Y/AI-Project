import * as THREE from 'three';
import { EvacuationAnchors } from '../types';
import { GhostBrideAI } from '../entities/GhostBrideAI';

export interface EvacuationStepResult {
  evacElapsed: number;
  brideSpeedMultiplier: number;
  assimilationDelta: number;
  shakeIntensity: number;
  lookBackRatio: number; // 0..1 for intense red-black edge vignette
  showDontLookBack: boolean;
  ghostWallTriggered: boolean;
  isFirstGhostWall: boolean;
  forcedLookBackStarted: boolean;
  forcedLookBackFinished: boolean;
  victoryFadeStarted: boolean;
  victoryFadeProgress: number; // 0..1
  victoryFinished: boolean;
}

/**
 * V1.2 High-Tension Blood-Night Evacuation System:
 * - Tracks 2.5s blood-sky transition timer
 * - Evaluates Ghost-Wall seamless spatial loop vs Red-Veil escape at exitTriggerZone
 * - Evaluates mobile-safe "Don't Look Back" (horizontal dot > 0.55, dist < 18, Raycaster wall occlusion)
 * - Drives 3-tier tolerance timer (0~0.35s warning, 0.35~1.2s +45/s assimilation & 1.4x chase, >=1.2s forced turn lunge)
 */
export class EvacuationSystem {
  public active = false;
  public evacElapsed = -1;
  public lookBackTimer = 0;
  public ghostWallCount = 0;

  private loopCooldown = 0;

  // Forced look-back close-up animation (0.2s smooth camera turn + 0.6s hold = 0.8s total)
  private forcedTurnActive = false;
  private forcedTurnTimer = 0;
  private readonly forcedStartQuat = new THREE.Quaternion();
  private readonly forcedTargetQuat = new THREE.Quaternion();
  private readonly forcedLookMatrix = new THREE.Matrix4();

  // Smooth victory fade-out (0.85s)
  private victoryFadeActive = false;
  private victoryFadeTimer = 0;

  // Reusable vectors & raycaster (zero per-frame GC allocations for smooth mobile FPS)
  private readonly camForward = new THREE.Vector3();
  private readonly toBride = new THREE.Vector3();
  private readonly chestPos = new THREE.Vector3();
  private readonly facePos = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();

  public reset(): void {
    this.active = false;
    this.evacElapsed = -1;
    this.lookBackTimer = 0;
    this.ghostWallCount = 0;
    this.loopCooldown = 0;
    this.forcedTurnActive = false;
    this.forcedTurnTimer = 0;
    this.victoryFadeActive = false;
    this.victoryFadeTimer = 0;
  }

  public start(): void {
    this.active = true;
    this.evacElapsed = 0;
    this.lookBackTimer = 0;
    this.loopCooldown = 0.4;
    this.forcedTurnActive = false;
    this.forcedTurnTimer = 0;
    this.victoryFadeActive = false;
    this.victoryFadeTimer = 0;
  }

  public isSequenceLocked(): boolean {
    return this.forcedTurnActive || this.victoryFadeActive;
  }

  /**
   * Triggers the 0.8s forced look-back lunge (0.2s smooth camera turn onto bride's face + 0.6s horror stare).
   */
  public triggerForcedTurn(camera: THREE.PerspectiveCamera, bride: GhostBrideAI): void {
    if (this.forcedTurnActive || this.victoryFadeActive) return;
    this.forcedTurnActive = true;
    this.forcedTurnTimer = 0;

    // Pull Shen Hongling close enough in her current direction so the 0.2s turn locks dramatically onto her weeping face
    const toBrideHoriz = new THREE.Vector3(
      bride.group.position.x - camera.position.x,
      0,
      bride.group.position.z - camera.position.z
    );
    if (toBrideHoriz.lengthSq() < 0.01) {
      toBrideHoriz.set(0, 0, -1);
    }
    toBrideHoriz.normalize();

    bride.prepareCloseUp();
    bride.group.position.set(
      camera.position.x + toBrideHoriz.x * 0.72,
      0.0,
      camera.position.z + toBrideHoriz.z * 0.72
    );
    bride.group.rotation.y = Math.atan2(-toBrideHoriz.x, -toBrideHoriz.z);
    bride.headGroup.rotation.set(-0.04, 0, 0.16);

    this.forcedStartQuat.copy(camera.quaternion);
    bride.getFaceWorldPosition(this.facePos);
    this.forcedLookMatrix.lookAt(camera.position, this.facePos, camera.up);
    this.forcedTargetQuat.setFromRotationMatrix(this.forcedLookMatrix);
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    bride: GhostBrideAI,
    anchors: EvacuationAnchors,
    wallOccluders: THREE.Object3D[],
    isWearingVeil: boolean
  ): EvacuationStepResult {
    const result: EvacuationStepResult = {
      evacElapsed: this.evacElapsed,
      brideSpeedMultiplier: 1.0,
      assimilationDelta: 0,
      shakeIntensity: 0,
      lookBackRatio: 0,
      showDontLookBack: false,
      ghostWallTriggered: false,
      isFirstGhostWall: false,
      forcedLookBackStarted: false,
      forcedLookBackFinished: false,
      victoryFadeStarted: false,
      victoryFadeProgress: 0,
      victoryFinished: false,
    };

    if (!this.active) return result;

    this.evacElapsed += dt;
    result.evacElapsed = this.evacElapsed;

    if (this.loopCooldown > 0) {
      this.loopCooldown -= dt;
    }

    // 1. Handle smooth Victory Fade-Out sequence (0.85s)
    if (this.victoryFadeActive) {
      this.victoryFadeTimer += dt;
      result.victoryFadeProgress = THREE.MathUtils.clamp(this.victoryFadeTimer / 0.85, 0, 1);
      if (this.victoryFadeTimer >= 0.85) {
        result.victoryFinished = true;
      }
      return result;
    }

    // 2. Handle Forced Look-Back Lunge sequence (0.2s smooth snap + 0.7s steady chilling stare = 0.9s)
    if (this.forcedTurnActive) {
      this.forcedTurnTimer += dt;
      const snapT = THREE.MathUtils.clamp(this.forcedTurnTimer / 0.2, 0, 1);
      const smoothSnap = snapT * snapT * (3 - 2 * snapT);
      camera.quaternion.slerpQuaternions(this.forcedStartQuat, this.forcedTargetQuat, smoothSnap);

      // Dead-steady chilling stare with only tiny breath tremor so her evil grin is crystal-clear!
      if (snapT >= 1) {
        bride.getFaceWorldPosition(this.facePos);
        camera.lookAt(
          this.facePos.x + Math.sin(elapsed * 22) * 0.0035,
          this.facePos.y + Math.cos(elapsed * 19) * 0.0035,
          this.facePos.z
        );
      }
      bride.headGroup.rotation.z = 0.18 + Math.sin(elapsed * 6) * 0.025;
      result.lookBackRatio = 1.0;

      if (this.forcedTurnTimer >= 0.9) {
        result.forcedLookBackFinished = true;
      }
      return result;
    }

    // 3. Check Exit Trigger Zone (Ghost-Wall seamless loop vs Red-Veil victory!)
    if (
      this.loopCooldown <= 0 &&
      camera.position.z >= anchors.exitTriggerZ &&
      camera.position.x >= anchors.exitTriggerMinX &&
      camera.position.x <= anchors.exitTriggerMaxX
    ) {
      if (isWearingVeil) {
        this.victoryFadeActive = true;
        this.victoryFadeTimer = 0;
        result.victoryFadeStarted = true;
        return result;
      } else {
        this.loopCooldown = 0.55;
        result.ghostWallTriggered = true;
        result.isFirstGhostWall = this.ghostWallCount === 0;
        this.ghostWallCount += 1;
        this.lookBackTimer = 0;
        return result;
      }
    }

    // 4. "Don't Look Back" Evaluation (only after initial 0.6s blackout has begun clearing)
    let lookingBack = false;
    if (this.evacElapsed >= 0.6 && bride.group.visible) {
      camera.getWorldDirection(this.camForward);
      this.camForward.y = 0;
      if (this.camForward.lengthSq() > 0.0001) {
        this.camForward.normalize();

        this.toBride.set(
          bride.group.position.x - camera.position.x,
          0,
          bride.group.position.z - camera.position.z
        );
        const horizDist = this.toBride.length();

        if (horizDist > 0.05 && horizDist < 18) {
          this.toBride.divideScalar(horizDist);
          const dot = this.camForward.dot(this.toBride);

          if (dot > 0.55 && bride.hasClearSight(camera.position)) {
            // Verify clear line of sight via THREE.Raycaster to Ghost Bride's chest (no wall occlusion!)
            bride.getChestWorldPosition(this.chestPos);
            this.rayDir.subVectors(this.chestPos, camera.position);
            const distToChest = this.rayDir.length();
            if (distToChest > 0.1) {
              this.rayDir.divideScalar(distToChest);
              this.raycaster.set(camera.position, this.rayDir);
              this.raycaster.near = 0.08;
              this.raycaster.far = Math.max(0.1, distToChest - 0.18);
              const wallHits = this.raycaster.intersectObjects(wallOccluders, false);
              if (wallHits.length === 0) {
                lookingBack = true;
              }
            }
          }
        }
      }
    }

    if (lookingBack) {
      this.lookBackTimer += dt;
    } else {
      this.lookBackTimer = Math.max(0, this.lookBackTimer - 1.5 * dt);
    }

    // Apply 3-tier tolerance timer
    if (this.lookBackTimer > 0.01) {
      result.showDontLookBack = true;
      result.lookBackRatio = THREE.MathUtils.clamp(this.lookBackTimer / 1.2, 0.25, 1.0);
      result.shakeIntensity = THREE.MathUtils.clamp(0.45 + (this.lookBackTimer / 1.2) * 1.4, 0, 1.85);
    }

    if (this.lookBackTimer >= 0.35 && this.lookBackTimer < 1.2) {
      result.assimilationDelta = 45 * dt;
      result.brideSpeedMultiplier = 1.4;
    }

    if (this.lookBackTimer >= 1.2) {
      this.triggerForcedTurn(camera, bride);
      result.forcedLookBackStarted = true;
    }

    return result;
  }
}
