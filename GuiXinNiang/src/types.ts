import * as THREE from 'three';

export const LAYER_WORLD = 0;
export const LAYER_SPIRIT = 1;

export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'EVACUATION'
  | 'gameover'
  | 'victory';

export type GameOverReason = 'assimilation' | 'caught' | 'lookback';

/** 3 submittable wedding relics in V1.3 */
export type RelicId = 'shoe' | 'scroll' | 'seal';

export type DoorId =
  | 'west-door'
  | 'east-door'
  | 'west-back-door'
  | 'east-back-door'
  | 'kitchen-door'
  | 'kitchen-east-door';

export type CandleSlot = 'left' | 'center' | 'right';
export type ParlorCupSlot = 'banquet' | 'tea' | 'console';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Optional top surface height in meters; omit (Infinity) for full-height walls, doors & tall wardrobes */
  maxY?: number;
  id?: string;
  disabled?: boolean;
}

export type InteractableType =
  | 'hide'
  | 'door'
  | 'wing-door'
  | 'gate'
  | 'clue'
  | 'altar'
  | 'veil-item'
  | 'parlor-cup'
  | 'kitchen-tinder'
  | 'kitchen-crank'
  | 'well-winch'
  | 'calming-incense'
  | 'key-item'
  | 'shoe-puzzle'
  | 'candle'
  | 'relic';

export interface Interactable {
  id: string;
  type: InteractableType;
  label: string;
  position: THREE.Vector3;
  radius: number;
  /** If true, can only be interacted with while wearing the red veil */
  requiresVeil?: boolean;
  /** Optional target mesh for visual focus or state updates */
  object?: THREE.Object3D;
  /** Message displayed when interacted with */
  message?: string;
  relicId?: RelicId;
  doorId?: DoorId;
  hideSpotId?: string;
  candleSlot?: CandleSlot;
  parlorCupSlot?: ParlorCupSlot;
  shoeIndex?: number;
  collected?: boolean;
  disabled?: boolean;
}

export interface HidingSpot {
  id: string;
  name: string;
  insidePos: THREE.Vector3;
  outsidePos: THREE.Vector3;
  lookYaw: number;
  maxYawDelta: number;
  isInside: boolean;
  peekHint: string;
  doorPivotLeft?: THREE.Object3D;
  doorPivotRight?: THREE.Object3D;
  doorOpenAmount: number;
  /** Transient 0..1 shudder intensity when Ghost Bride slams the wardrobe doors */
  rattleAmount?: number;
  /** Permanent crimson bloody handprint / claw marks stamped when Ghost Bride remembers this wardrobe */
  bloodMarks?: THREE.Object3D[];
}

export interface WingDoorState {
  id: DoorId;
  pivot: THREE.Object3D;
  leafMesh: THREE.Mesh;
  collider: AABB;
  isLocked: boolean;
  isOpen: boolean;
  openAngle: number;
  lockedHint: string;
}

export interface EvacuationAnchors {
  exitTriggerMinX: number;
  exitTriggerMaxX: number;
  exitTriggerZ: number;
  loopResetX: number;
  loopResetZ: number;
  brideMinZ: number;
}
