import * as THREE from 'three';
import { AABB, HidingSpot, Interactable } from '../types';

export interface ControllerCallbacks {
  onToggleVeil: () => void;
  onInteract: () => void;
  onFootstep: (onStone: boolean) => void;
  onPointerLockChange: (locked: boolean, wasLocked: boolean) => void;
  onTouchModeDetected: () => void;
  onPauseToggle: () => void;
  onDebugEvacuation: () => void;
  onToggleExploreMode: () => void;
  onToggleInspectLight: () => void;
}

export class FirstPersonController {
  public readonly camera: THREE.PerspectiveCamera;
  public isTouchDevice: boolean;

  public yaw = 0;
  public pitch = 0;
  public isLocked = false;
  public isHoldingBreath = false;
  public active = false;

  private readonly domElement: HTMLElement;
  private readonly callbacks: ControllerCallbacks;

  private readonly keys = new Set<string>();
  private readonly playerRadius = 0.34;
  private readonly standHeight = 1.62;
  private readonly baseMoveSpeed = 2.65;

  // Head bob & footstep cadence
  private bobTimer = 0;
  private lastStepSign = 1;
  private currentSpeedRatio = 0;

  // Vertical jump & 3D surface landing physics (PC Space / Mobile Jump button)
  private feetY = 0;
  private verticalVelocity = 0;
  private isGrounded = true;
  private readonly jumpSpeed = 5.8;
  private readonly gravity = 15.5;
  private readonly maxFeetY = 1.65;

  // Mouse drag fallback (works seamlessly when PointerLock is unavailable or not yet locked)
  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Touch state (multi-touch independent: left half joystick, right half look)
  private joyTouchId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyVecX = 0;
  private joyVecY = 0;
  private readonly joyMaxRadius = 48;

  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  // Touch joystick UI elements (optional, wired by UIManager)
  private joyBaseEl: HTMLElement | null = null;
  private joyKnobEl: HTMLElement | null = null;

  // Transient visual camera shake (applied on render without corrupting touch yaw/pitch!)
  private shakeYaw = 0;
  private shakePitch = 0;
  private shakeRoll = 0;

  // Breath hold sources (keyboard vs touch button)
  private keyHoldBreath = false;
  private touchHoldBreath = false;

  // Reusable math vectors
  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly moveVec = new THREE.Vector3();
  private readonly lookDir = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    callbacks: ControllerCallbacks
  ) {
    this.camera = camera;
    this.camera.rotation.order = 'YXZ';
    this.domElement = domElement;
    this.callbacks = callbacks;

    // Only default to mobile touch HUD on pure touch/coarse-pointer devices (phones/tablets).
    // Windows PCs & touchscreen laptops with a mouse/trackpad stay in desktop PC mode unless touched.
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    this.isTouchDevice = (coarsePointer && !finePointer) || mobileUA;

    this.resetPosition();
    this.bindDesktopEvents();
    this.bindTouchEvents();
  }

  public bindJoystickElements(baseEl: HTMLElement, knobEl: HTMLElement): void {
    this.joyBaseEl = baseEl;
    this.joyKnobEl = knobEl;
  }

  public setTouchHoldBreath(holding: boolean): void {
    this.touchHoldBreath = holding;
    this.isHoldingBreath = this.keyHoldBreath || this.touchHoldBreath;
  }

  public triggerJump(): void {
    if (!this.active || !this.isGrounded) return;
    this.verticalVelocity = this.jumpSpeed;
    this.isGrounded = false;
  }

  public resetPosition(): void {
    // Spawn inside the enclosed front courtyard facing the mansion main gate & red threshold (-Z)
    this.camera.position.set(0, this.standHeight, 6.6);
    this.yaw = 0;
    this.pitch = -0.02;
    this.bobTimer = 0;
    this.lastStepSign = 1;
    this.feetY = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.keys.clear();
    this.isMouseDragging = false;
    this.keyHoldBreath = false;
    this.touchHoldBreath = false;
    this.isHoldingBreath = false;
    this.resetTouchInputs();
    this.applyCameraRotation();
  }

  public requestPointerLock(): void {
    if (this.isTouchDevice) return;
    if (document.pointerLockElement !== this.domElement && this.domElement.requestPointerLock) {
      try {
        const promise = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {
            // PointerLock blocked (e.g. embedded preview) -> mouse drag look still works seamlessly
          });
        }
      } catch {
        // Ignore; fallback mouse-drag look remains active
      }
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  public getMoveSpeedRatio(): number {
    return this.currentSpeedRatio;
  }

  private resetTouchInputs(): void {
    this.joyTouchId = null;
    this.lookTouchId = null;
    this.joyVecX = 0;
    this.joyVecY = 0;
    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (this.joyBaseEl) {
      this.joyBaseEl.classList.remove('active');
    }
  }

  private bindDesktopEvents(): void {
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.isLocked;
      this.isLocked = document.pointerLockElement === this.domElement;
      if (!this.isLocked) {
        this.keys.clear();
        this.isMouseDragging = false;
        this.keyHoldBreath = false;
        this.isHoldingBreath = this.touchHoldBreath;
      }
      this.callbacks.onPointerLockChange(this.isLocked, wasLocked);
    });

    // Mouse-drag fallback so camera rotation always works even if PointerLock is restricted
    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.active || this.isTouchDevice) return;
      if (e.button === 0 || e.button === 2) {
        this.isMouseDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.isMouseDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;

      if (this.isLocked) {
        const sensitivity = 0.0022;
        this.yaw -= e.movementX * sensitivity;
        this.pitch -= e.movementY * sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.32, 1.32);
      } else if (this.isMouseDragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;

        const dragSensitivity = 0.0042;
        this.yaw -= dx * dragSensitivity;
        this.pitch -= dy * dragSensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.32, 1.32);
      }
    });

    window.addEventListener('keydown', (e) => {
      // Developer-only shortcuts (stripped from production GitHub Pages build!)
      if (import.meta.env.DEV) {
        if (e.code === 'F7') {
          e.preventDefault();
          this.callbacks.onToggleExploreMode();
          return;
        }
        if (e.code === 'F8') {
          e.preventDefault();
          this.callbacks.onDebugEvacuation();
          return;
        }
      }

      if (!this.active) return;

      if (import.meta.env.DEV && e.code === 'KeyL' && !e.repeat) {
        e.preventDefault();
        this.callbacks.onToggleInspectLight();
        return;
      }

      if (e.code === 'Escape' && !this.isLocked) {
        this.callbacks.onPauseToggle();
        return;
      }

      if (e.repeat) {
        this.keys.add(e.code);
        return;
      }
      this.keys.add(e.code);

      if (e.code === 'KeyF') {
        e.preventDefault();
        this.callbacks.onToggleVeil();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        this.callbacks.onInteract();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        this.keyHoldBreath = true;
        this.isHoldingBreath = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.keyHoldBreath = false;
        this.isHoldingBreath = this.touchHoldBreath;
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isMouseDragging = false;
      this.keyHoldBreath = false;
      this.touchHoldBreath = false;
      this.isHoldingBreath = false;
      this.resetTouchInputs();
    });
  }

  private bindTouchEvents(): void {
    const touchZone = this.domElement;

    const onTouchStart = (e: TouchEvent) => {
      if (!this.active) return;

      // Dynamically enable mobile touch controls when an actual touch gesture occurs
      if (!this.isTouchDevice) {
        this.isTouchDevice = true;
        this.callbacks.onTouchModeDetected();
      }

      const halfW = window.innerWidth * 0.5;

      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.clientX < halfW && this.joyTouchId === null) {
          this.joyTouchId = t.identifier;
          this.joyOriginX = t.clientX;
          this.joyOriginY = t.clientY;
          this.joyVecX = 0;
          this.joyVecY = 0;

          if (this.joyBaseEl) {
            this.joyBaseEl.classList.add('active');
            this.joyBaseEl.style.left = `${t.clientX}px`;
            this.joyBaseEl.style.top = `${t.clientY}px`;
          }
          if (this.joyKnobEl) {
            this.joyKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
          }
        } else if (t.clientX >= halfW && this.lookTouchId === null) {
          this.lookTouchId = t.identifier;
          this.lastLookX = t.clientX;
          this.lastLookY = t.clientY;
        }
      }
      e.preventDefault();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!this.active) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) {
          let dx = t.clientX - this.joyOriginX;
          let dy = t.clientY - this.joyOriginY;
          const dist = Math.hypot(dx, dy);
          if (dist > this.joyMaxRadius) {
            dx = (dx / dist) * this.joyMaxRadius;
            dy = (dy / dist) * this.joyMaxRadius;
          }
          this.joyVecX = dx / this.joyMaxRadius;
          this.joyVecY = dy / this.joyMaxRadius;

          if (this.joyKnobEl) {
            this.joyKnobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
          }
        } else if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lastLookX;
          const dy = t.clientY - this.lastLookY;
          this.lastLookX = t.clientX;
          this.lastLookY = t.clientY;

          const touchSensitivity = 0.0046;
          this.yaw -= dx * touchSensitivity;
          this.pitch -= dy * touchSensitivity;
          this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 1.25);
        }
      }
      e.preventDefault();
    };

    const onTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this.joyVecX = 0;
          this.joyVecY = 0;
          if (this.joyKnobEl) {
            this.joyKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
          }
          if (this.joyBaseEl) {
            this.joyBaseEl.classList.remove('active');
          }
        } else if (t.identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };

    touchZone.addEventListener('touchstart', onTouchStart, { passive: false });
    touchZone.addEventListener('touchmove', onTouchMove, { passive: false });
    touchZone.addEventListener('touchend', onTouchEnd, { passive: false });
    touchZone.addEventListener('touchcancel', onTouchEnd, { passive: false });
  }

  public enterHidingSpot(spot: HidingSpot): void {
    spot.isInside = true;
    spot.doorOpenAmount = 1.0;
    this.camera.position.copy(spot.insidePos);
    this.yaw = spot.lookYaw;
    this.pitch = 0;
    this.applyCameraRotation();
  }

  public exitHidingSpot(spot: HidingSpot): void {
    spot.isInside = false;
    spot.doorOpenAmount = 1.0;
    this.camera.position.copy(spot.outsidePos);
    this.yaw = spot.lookYaw;
    this.pitch = 0;
    this.applyCameraRotation();
  }

  public update(
    dt: number,
    colliders: AABB[],
    activeHidingSpot: HidingSpot | null,
    speedMultiplier: number
  ): void {
    if (!this.active) {
      this.currentSpeedRatio = 0;
      return;
    }

    // Optional keyboard smooth turn with ArrowLeft / ArrowRight
    const keyTurnSpeed = 1.85;
    if (this.keys.has('ArrowLeft')) this.yaw += keyTurnSpeed * dt;
    if (this.keys.has('ArrowRight')) this.yaw -= keyTurnSpeed * dt;

    // If hiding inside any hiding spot (wardrobe / west bed / east screen): lock position & clamp look arc
    if (activeHidingSpot && activeHidingSpot.isInside) {
      this.currentSpeedRatio = 0;
      this.feetY = 0;
      this.verticalVelocity = 0;
      this.isGrounded = true;
      const diff = this.normalizeAngle(this.yaw - activeHidingSpot.lookYaw);
      this.yaw =
        activeHidingSpot.lookYaw +
        THREE.MathUtils.clamp(diff, -activeHidingSpot.maxYawDelta, activeHidingSpot.maxYawDelta);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.45, 0.45);
      this.camera.position.lerp(activeHidingSpot.insidePos, Math.min(1, dt * 10));
      this.applyCameraRotation();
      return;
    }

    // Compute input axes (Keyboard + Mobile Joystick)
    let inputForward = 0;
    let inputRight = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD')) inputRight += 1;
    if (this.keys.has('KeyA')) inputRight -= 1;

    // Add mobile joystick with deadzone
    if (Math.hypot(this.joyVecX, this.joyVecY) > 0.12) {
      inputRight += this.joyVecX;
      inputForward += -this.joyVecY;
    }

    // Clamp combined vector length to 1
    const len = Math.hypot(inputForward, inputRight);
    if (len > 1) {
      inputForward /= len;
      inputRight /= len;
    }

    // Horizontal forward & right basis vectors from yaw
    this.forwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const effectiveSpeed = this.baseMoveSpeed * speedMultiplier;
    this.moveVec
      .set(0, 0, 0)
      .addScaledVector(this.forwardVec, inputForward)
      .addScaledVector(this.rightVec, inputRight);

    const movedDist = this.moveVec.length() * effectiveSpeed * dt;

    if (movedDist > 0.0001) {
      const dx = this.moveVec.x * effectiveSpeed * dt;
      const dz = this.moveVec.z * effectiveSpeed * dt;

      // Resolve X and Z independently for smooth AABB wall sliding (with safe unstuck escape if a door swings into player)
      const curX = this.camera.position.x;
      const curZ = this.camera.position.z;
      const nextX = curX + dx;
      if (this.canMoveTo(curX, curZ, nextX, curZ, colliders)) {
        this.camera.position.x = nextX;
      }

      const nextZ = curZ + dz;
      if (this.canMoveTo(this.camera.position.x, curZ, this.camera.position.x, nextZ, colliders)) {
        this.camera.position.z = nextZ;
      }

      // Head bobbing & footstep sound triggers (paused while airborne)
      this.currentSpeedRatio = Math.min(1, len) * speedMultiplier;
      if (this.isGrounded) {
        const bobFreq = 6.2 + speedMultiplier * 2.2;
        this.bobTimer += dt * bobFreq;
        const stepSign = Math.cos(this.bobTimer) >= 0 ? 1 : -1;

        if (stepSign !== this.lastStepSign && stepSign === -1) {
          const isOnCourtyardStone = this.camera.position.z > 3.85 || this.camera.position.z < -15.8;
          this.callbacks.onFootstep(isOnCourtyardStone);
        }
        this.lastStepSign = stepSign;
      }
    } else {
      this.currentSpeedRatio = 0;
    }

    // Integrate vertical jump, gravity & 3D furniture surface landing (tables, benches, stove, chests, etc.)
    const supportY = this.getSupportHeightAt(this.camera.position.x, this.camera.position.z, colliders);

    if (!this.isGrounded || this.feetY > supportY + 0.005 || this.verticalVelocity > 0) {
      this.isGrounded = false;
      this.verticalVelocity -= this.gravity * dt;
      this.feetY += this.verticalVelocity * dt;
      if (this.feetY > this.maxFeetY) {
        this.feetY = this.maxFeetY;
        if (this.verticalVelocity > 0) this.verticalVelocity = 0;
      }
      if (this.feetY <= supportY && this.verticalVelocity <= 0) {
        this.feetY = supportY;
        this.verticalVelocity = 0;
        this.isGrounded = true;
        const isOnStone =
          supportY === 0 && (this.camera.position.z > 3.85 || this.camera.position.z < -15.8);
        this.callbacks.onFootstep(isOnStone);
      }
    } else if (supportY > this.feetY) {
      // Smoothly step up onto a cleared furniture lip
      this.feetY = supportY;
    }

    // Compute camera eye height (feetY + stand height + threshold step + head bob)
    const thresholdDist =
      this.feetY < 0.05 && Math.abs(this.camera.position.x) < 1.3
        ? Math.abs(this.camera.position.z - 3.82)
        : 99;
    const thresholdBump = thresholdDist < 0.25 ? (1 - thresholdDist / 0.25) * 0.09 : 0;
    const bobOffset =
      this.isGrounded && movedDist > 0.0001 ? Math.sin(this.bobTimer) * 0.036 * speedMultiplier : 0;
    const targetY = this.feetY + this.standHeight + thresholdBump + bobOffset;

    if (!this.isGrounded) {
      this.camera.position.y = targetY;
    } else {
      this.camera.position.y = THREE.MathUtils.lerp(
        this.camera.position.y,
        targetY,
        Math.min(1, dt * (movedDist > 0.0001 ? 16 : 12))
      );
    }

    this.applyCameraRotation();
  }

  /**
   * Finds the best interactable object within range & player's view cone.
   */
  public findTargetedInteractable(
    interactables: Interactable[],
    isWearingVeil: boolean,
    activeHidingSpot: HidingSpot | null
  ): Interactable | null {
    // When hiding inside any hiding spot, the only interaction is exiting it
    if (activeHidingSpot && activeHidingSpot.isInside) {
      const target = interactables.find((item) => item.hideSpotId === activeHidingSpot.id);
      if (target) {
        return { ...target, label: `离开${activeHidingSpot.name}` };
      }
      return null;
    }

    this.camera.getWorldDirection(this.lookDir);
    let best: Interactable | null = null;
    let bestScore = -Infinity;

    for (const item of interactables) {
      if (item.collected || item.disabled) continue;
      if (item.requiresVeil && !isWearingVeil) continue;

      this.toTarget.subVectors(item.position, this.camera.position);
      const dist = this.toTarget.length();
      if (dist > item.radius) continue;

      this.toTarget.normalize();
      const dot = this.lookDir.dot(this.toTarget);
      if (dot < 0.62) continue;

      // Prioritize relics, key-items, puzzle items & candles over ambient flavor props
      const priorityBonus =
        item.type === 'relic' ||
        item.type === 'key-item' ||
        item.type === 'shoe-puzzle' ||
        item.type === 'candle'
          ? 0.55
          : 0;
      const score = dot * 2.0 - dist * 0.35 + priorityBonus;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }

    return best;
  }

  /**
   * Sets transient high-frequency visual camera shake without altering
   * logical yaw/pitch (100% compatible with mobile touch drag look).
   */
  public setVisualShake(intensity: number, elapsed: number): void {
    if (intensity <= 0.001) {
      this.shakeYaw = 0;
      this.shakePitch = 0;
      this.shakeRoll = 0;
      return;
    }
    // Subtle restrained micro-tremor so the Ghost Bride's evil grinning face stays razor-sharp!
    this.shakeYaw = Math.sin(elapsed * 26.0) * 0.0032 * intensity;
    this.shakePitch = Math.cos(elapsed * 31.0) * 0.0026 * intensity;
    this.shakeRoll = Math.sin(elapsed * 22.0) * 0.0055 * intensity;
  }

  /**
   * Seamlessly translates the player back to the Ghost-Wall loop anchor while
   * preserving camera yaw/pitch and safe lateral corridor offset.
   */
  public applyLoopShift(targetZ: number, clampHalfWidth = 1.15): void {
    const clampedX = THREE.MathUtils.clamp(this.camera.position.x, -clampHalfWidth, clampHalfWidth);
    this.camera.position.x = clampedX;
    this.camera.position.z = targetZ;
    this.feetY = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.applyCameraRotation();
  }

  public setPose(x: number, y: number, z: number, yaw: number, pitch = -0.02): void {
    this.camera.position.set(x, y, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.applyCameraRotation();
  }

  /** Smoothly centers the player's camera view toward a scripted threat (e.g. wardrobe breach kill). */
  public focusTowards(targetYaw: number, targetPitch: number, dt: number, speed = 8.5): void {
    const k = 1 - Math.exp(-speed * dt);
    const dy = this.normalizeAngle(targetYaw - this.yaw);
    this.yaw = this.normalizeAngle(this.yaw + dy * k);
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, k);
    this.applyCameraRotation();
  }

  private getSupportHeightAt(x: number, z: number, colliders: AABB[]): number {
    const r = this.playerRadius * 0.85;
    let bestY = 0;
    for (const box of colliders) {
      if (box.disabled || box.maxY === undefined) continue;
      if (box.maxY > this.feetY + 0.18) continue;
      if (x + r > box.minX && x - r < box.maxX && z + r > box.minZ && z - r < box.maxZ) {
        if (box.maxY > bestY) {
          bestY = box.maxY;
        }
      }
    }
    return bestY;
  }

  private canMoveTo(
    curX: number,
    curZ: number,
    nextX: number,
    nextZ: number,
    colliders: AABB[]
  ): boolean {
    const r = this.playerRadius;
    for (const box of colliders) {
      if (box.disabled) continue;
      // If player has jumped high enough to clear a low furniture prop's top surface, allow stepping onto it!
      if (box.maxY !== undefined && this.feetY >= box.maxY - 0.16) continue;

      const nextHits =
        nextX + r > box.minX &&
        nextX - r < box.maxX &&
        nextZ + r > box.minZ &&
        nextZ - r < box.maxZ;
      if (!nextHits) continue;

      // If player was already overlapping this box (e.g. a door swung into them), allow moving away from its center
      const curHits =
        curX + r > box.minX &&
        curX - r < box.maxX &&
        curZ + r > box.minZ &&
        curZ - r < box.maxZ;
      if (curHits) {
        const cx = (box.minX + box.maxX) * 0.5;
        const cz = (box.minZ + box.maxZ) * 0.5;
        const curDistSq = (curX - cx) * (curX - cx) + (curZ - cz) * (curZ - cz);
        const nextDistSq = (nextX - cx) * (nextX - cx) + (nextZ - cz) * (nextZ - cz);
        if (nextDistSq > curDistSq) continue;
      }
      return false;
    }
    return true;
  }

  private applyCameraRotation(): void {
    this.camera.rotation.y = this.yaw + this.shakeYaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.shakePitch, -1.42, 1.42);
    this.camera.rotation.z = this.shakeRoll;
  }

  private normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
}
