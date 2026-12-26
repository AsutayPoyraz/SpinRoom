import {
  LIVING_ROOM_BOUNDS,
  LIVING_ROOM_COLLIDERS,
  LIVING_ROOM_INTERACTABLES,
  PLAYER_COLLISION_RADIUS,
  clampAndSlidePosition,
  findNearestInteractable,
  type Aabb2D,
  type InteractablePoint,
  type RoomBounds,
} from './colliders';

export interface FreeRoamInput {
  forward: number; // -1..1 (W = +1, S = -1)
  strafe: number; // -1..1 (D = +1, A = -1)
  sprint: boolean;
}

export interface FreeRoamState {
  x: number;
  z: number;
  yaw: number; // 0 = -Z yönüne bakar
  pitch: number; // radyan
  eyeHeight: number;
  bobTime: number;
  isMoving: boolean;
  isSprinting: boolean;
  nearest: InteractablePoint | null;
}

export const FREE_ROAM_WALK_SPEED = 2.45;
export const FREE_ROAM_SPRINT_SPEED = 4.15;
export const FREE_ROAM_EYE_HEIGHT = 1.56;
export const FREE_ROAM_PITCH_LIMIT = 0.82;

export function createInitialFreeRoamState(): FreeRoamState {
  const x = 1.85;
  const z = 2.35;
  return {
    x,
    z,
    // Masa tenisi masasına ve salona doğru baksın (-sin(yaw) ~ -x, -cos(yaw) ~ -0.5 - z)
    yaw: Math.atan2(x, 0.5 + z),
    pitch: -0.06,
    eyeHeight: FREE_ROAM_EYE_HEIGHT,
    bobTime: 0,
    isMoving: false,
    isSprinting: false,
    nearest: findNearestInteractable(x, z, LIVING_ROOM_INTERACTABLES),
  };
}

export function applyFreeRoamLook(
  state: FreeRoamState,
  deltaX: number,
  deltaY: number,
  sensitivity: number = 0.0024,
): void {
  state.yaw -= deltaX * sensitivity;
  state.pitch = Math.max(
    -FREE_ROAM_PITCH_LIMIT,
    Math.min(FREE_ROAM_PITCH_LIMIT, state.pitch - deltaY * sensitivity),
  );
}

/**
 * Serbest gezinme hareketini saf olarak ilerletir (birim test edilebilir).
 */
export function stepFreeRoamState(
  state: FreeRoamState,
  input: FreeRoamInput,
  dt: number,
  colliders: readonly Aabb2D[] = LIVING_ROOM_COLLIDERS,
  bounds: RoomBounds = LIVING_ROOM_BOUNDS,
  interactables: readonly InteractablePoint[] = LIVING_ROOM_INTERACTABLES,
): FreeRoamState {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  let fwd = input.forward;
  let str = input.strafe;
  const mag = Math.hypot(fwd, str);
  const isMoving = mag > 0.01;
  if (mag > 1) {
    fwd /= mag;
    str /= mag;
  }

  const speed = input.sprint ? FREE_ROAM_SPRINT_SPEED : FREE_ROAM_WALK_SPEED;
  if (isMoving) {
    // yaw = 0 -> forward (-Z), right (+X)
    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    const dirX = -sinY * fwd + cosY * str;
    const dirZ = -cosY * fwd - sinY * str;
    const next = clampAndSlidePosition(
      state.x + dirX * speed * safeDt,
      state.z + dirZ * speed * safeDt,
      PLAYER_COLLISION_RADIUS,
      colliders,
      bounds,
    );
    state.x = next.x;
    state.z = next.z;
    state.bobTime += safeDt * (input.sprint ? 12.2 : 8.2);
  }

  const bobAmp = isMoving ? (input.sprint ? 0.042 : 0.024) : 0;
  state.eyeHeight = FREE_ROAM_EYE_HEIGHT + (bobAmp > 0 ? Math.sin(state.bobTime) * bobAmp : 0);
  state.isMoving = isMoving;
  state.isSprinting = isMoving && input.sprint;
  state.nearest = findNearestInteractable(state.x, state.z, interactables, state.yaw);
  return state;
}
