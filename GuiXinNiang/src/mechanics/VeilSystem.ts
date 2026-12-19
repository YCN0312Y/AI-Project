import * as THREE from 'three';
import { LAYER_SPIRIT, LAYER_WORLD } from '../types';

export class VeilSystem {
  public isWearing = false;
  /** Assimilation progress from 0 to 100. Reaching 100 triggers Game Over. */
  public assimilation = 0;
  /** Smooth 0..1 blend for fog/visual transitions */
  public veilBlend = 0;
  /** Breath stamina 0..100 for Hold Breath (屏息) */
  public breathStamina = 100;
  public isActuallyHoldingBreath = false;

  private breathExhausted = false;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onAssimilated: () => void;

  // Balance parameters
  private readonly riseRatePerSec = 8.6;
  private readonly riseRateHoldingBreath = 4.8;
  private readonly decayRatePerSec = 5.4;
  private readonly pursuitRange = 4.5;
  private readonly fullPursuitRange = 1.5;
  private readonly maxPursuitRatePerSec = 2;
  private readonly veilSpeedMultiplier = 0.55; // 45% movement speed reduction

  constructor(camera: THREE.PerspectiveCamera, onAssimilated: () => void) {
    this.camera = camera;
    this.onAssimilated = onAssimilated;
    this.applyCameraLayers();
  }

  public reset(): void {
    this.isWearing = false;
    this.assimilation = 0;
    this.veilBlend = 0;
    this.breathStamina = 100;
    this.breathExhausted = false;
    this.isActuallyHoldingBreath = false;
    this.applyCameraLayers();
  }

  public toggle(): boolean {
    this.isWearing = !this.isWearing;
    this.applyCameraLayers();
    return this.isWearing;
  }

  public setWearing(wearing: boolean): void {
    if (this.isWearing === wearing) return;
    this.isWearing = wearing;
    this.applyCameraLayers();
  }

  /**
   * Apply the combined frame gain or an instant penalty such as a puzzle mistake.
   */
  public addAssimilation(delta: number): void {
    if (delta <= 0 || this.assimilation >= 100) return;
    this.assimilation = Math.min(100, this.assimilation + delta);
    if (this.assimilation >= 100) {
      this.onAssimilated();
    }
  }

  /**
   * Movement speed multiplier: drops by 45% (0.55x) while wearing the Red Veil.
   */
  public getMoveSpeedMultiplier(): number {
    return this.isWearing ? this.veilSpeedMultiplier : 1.0;
  }

  private applyCameraLayers(): void {
    this.camera.layers.enable(LAYER_WORLD);
    if (this.isWearing) {
      this.camera.layers.enable(LAYER_SPIRIT);
    } else {
      this.camera.layers.disable(LAYER_SPIRIT);
    }
  }

  public updateBreathAndBlend(dt: number, wantsHoldBreath: boolean): void {
    // 1. Breath stamina update
    if (wantsHoldBreath && !this.breathExhausted && this.breathStamina > 0) {
      this.isActuallyHoldingBreath = true;
      this.breathStamina = Math.max(0, this.breathStamina - dt * 26);
      if (this.breathStamina <= 0) {
        this.breathExhausted = true;
        this.isActuallyHoldingBreath = false;
      }
    } else {
      this.isActuallyHoldingBreath = false;
      this.breathStamina = Math.min(100, this.breathStamina + dt * 18);
      if (this.breathExhausted && this.breathStamina >= 28) {
        this.breathExhausted = false;
      }
    }

    // 2. Smooth veil blend
    const targetBlend = this.isWearing ? 1 : 0;
    this.veilBlend += (targetBlend - this.veilBlend) * Math.min(1, dt * 7);
  }

  /** Resolve after sensing so cover and hiding stop pursuit pressure on this frame. */
  public updateAssimilation(dt: number, pursuitDistance: number | null, lookBackDelta = 0): void {
    const pressure = pursuitDistance === null ? 0 :
      1 - THREE.MathUtils.smoothstep(pursuitDistance, this.fullPursuitRange, this.pursuitRange);
    let rate = pressure * this.maxPursuitRatePerSec;
    if (this.isWearing) {
      rate += this.isActuallyHoldingBreath ? this.riseRateHoldingBreath : this.riseRatePerSec;
    } else if (pressure === 0) {
      this.assimilation = Math.max(0, this.assimilation - this.decayRatePerSec * dt);
    }
    this.addAssimilation(rate * dt + lookBackDelta);
  }
}
