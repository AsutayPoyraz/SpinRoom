import type { Side } from './types';

// Standard ITTF table dimensions (meters)
export const TABLE_WIDTH = 1.525;
export const TABLE_LENGTH = 2.74;
export const TABLE_HALF_W = TABLE_WIDTH * 0.5;
export const TABLE_HALF_L = TABLE_LENGTH * 0.5;
export const TABLE_HEIGHT = 0.76;
export const TABLE_THICKNESS = 0.048;
export const NET_HEIGHT = 0.1525;
export const BALL_RADIUS = 0.024; // slightly enlarged for crisp first-person readability
export const GRAVITY = -9.81;

export const FLOOR_Y = 0;

export interface WinCheckParams {
  playerScore: number;
  opponentScore: number;
  targetScore: number;
  twoPointLead: boolean;
}

export function checkMatchWinner({
  playerScore,
  opponentScore,
  targetScore,
  twoPointLead,
}: WinCheckParams): Side | null {
  const safeTarget = Math.max(1, Math.floor(targetScore));
  const minLead = twoPointLead ? 2 : 1;

  if (playerScore >= safeTarget && playerScore - opponentScore >= minLead) {
    return 'player';
  }
  if (opponentScore >= safeTarget && opponentScore - playerScore >= minLead) {
    return 'opponent';
  }
  return null;
}

/**
 * Standard table tennis serve rotation:
 * Switches every 2 points, or every 1 point in deuce (>= target - 1 each).
 */
export function computeServer(
  playerScore: number,
  opponentScore: number,
  targetScore: number,
  initialServer: Side = 'player',
): Side {
  const totalPoints = Math.max(0, playerScore + opponentScore);
  const deuceThreshold = Math.max(1, targetScore - 1);
  const isDeuce = playerScore >= deuceThreshold && opponentScore >= deuceThreshold;

  const swapCount = isDeuce
    ? deuceThreshold * 2 / 2 + (totalPoints - deuceThreshold * 2)
    : Math.floor(totalPoints / 2);

  const flip = Math.floor(swapCount) % 2 === 1;
  if (!flip) return initialServer;
  return initialServer === 'player' ? 'opponent' : 'player';
}

/**
 * Non-repeating random line picker (mirrors Godot RakipSesYoneticisi logic).
 */
export function pickNonRepeatingIndex(
  length: number,
  lastIndex: number,
  rng: () => number = Math.random,
): number {
  if (length <= 1) return 0;
  let idx = Math.floor(rng() * length);
  if (idx >= length) idx = length - 1;
  if (idx === lastIndex) {
    idx = (idx + 1 + Math.floor(rng() * (length - 1))) % length;
  }
  return idx;
}

/**
 * Determines which half of the table a point (x, z) lies on.
 * Player side is +Z (0 < z <= TABLE_HALF_L), Opponent side is -Z (-TABLE_HALF_L <= z < 0).
 */
export function getTableSideAt(x: number, z: number): Side | null {
  const margin = BALL_RADIUS * 0.7;
  if (Math.abs(x) > TABLE_HALF_W + margin || Math.abs(z) > TABLE_HALF_L + margin) {
    return null;
  }
  return z >= 0 ? 'player' : 'opponent';
}

/**
 * Solves initial velocity (vx, vy, vz) for a ball starting at (sx, sy, sz)
 * to land at (tx, ty, tz) in flightTime seconds under gravity.
 */
export function solveBallisticVelocity(
  sx: number,
  sy: number,
  sz: number,
  tx: number,
  ty: number,
  tz: number,
  flightTime: number,
  gravity: number = GRAVITY,
): { vx: number; vy: number; vz: number } {
  const t = Math.max(0.18, flightTime);
  return {
    vx: (tx - sx) / t,
    vy: (ty - sy - 0.5 * gravity * t * t) / t,
    vz: (tz - sz) / t,
  };
}

export function clampTargetScore(value: number): number {
  if (!Number.isFinite(value)) return 11;
  return Math.max(1, Math.min(99, Math.round(value)));
}

/**
 * Resolves rally point winner when ball hits the floor or goes out after last hit.
 * - lastHitter: who hit the ball last
 * - bouncedOnSide: side where ball bounced after last hit (null if never bounced on table)
 * - bouncesOnSide: how many times it bounced on the opponent's table side
 */
export function resolveOutOrFloorWinner(
  lastHitter: Side,
  lastBounceSide: Side | null,
  opponentBounceCount: number,
  hitNetAndFailed: boolean,
): Side {
  const other: Side = lastHitter === 'player' ? 'opponent' : 'player';
  if (hitNetAndFailed) return other;
  if (opponentBounceCount >= 1 && lastBounceSide === other) {
    // Landed in legally on opponent's side and opponent failed to return
    return lastHitter;
  }
  // Never reached opponent's side legally -> fault by last hitter
  return other;
}

// Strict opponent collision clearance around the ping-pong table (meters)
export const OPPONENT_BACK_CLEARANCE = 0.56; // >= 0.55m behind opponent edge (-TABLE_HALF_L)
export const OPPONENT_SIDE_CLEARANCE = 0.44; // clearance along left/right corridors
export const OPPONENT_SAFE_BACK_Z = -(TABLE_HALF_L + OPPONENT_BACK_CLEARANCE); // -1.93m
export const OPPONENT_SAFE_SIDE_X = TABLE_HALF_W + OPPONENT_SIDE_CLEARANCE; // ~1.2025m

/**
 * Guarantees the opponent character NEVER intersects the table volume.
 * - Behind the table (|x| < safeSideX): z is strictly clamped to <= -TABLE_HALF_L - 0.56m
 * - Alongside the table (z > safeBackZ): pushed strictly outside |x| >= TABLE_HALF_W + 0.44m
 */
export function clampOpponentPosition(x: number, z: number): { x: number; z: number } {
  const safeZ = Math.min(z, 0.25); // never wander past net into player half
  const safeX = Math.max(-1.62, Math.min(1.62, x));

  if (safeZ > OPPONENT_SAFE_BACK_Z && Math.abs(safeX) < OPPONENT_SAFE_SIDE_X) {
    // Push out to nearest safe boundary (side corridor vs behind table)
    const distBack = Math.abs(safeZ - OPPONENT_SAFE_BACK_Z);
    const distSide = OPPONENT_SAFE_SIDE_X - Math.abs(safeX);
    if (distBack <= distSide) {
      return { x: safeX, z: OPPONENT_SAFE_BACK_Z };
    }
    return {
      x: (safeX >= 0 ? 1 : -1) * OPPONENT_SAFE_SIDE_X,
      z: safeZ,
    };
  }
  return { x: safeX, z: safeZ };
}

/**
 * Computes an intermediate collision-free waypoint when moving from (fromX, fromZ)
 * toward a floor ball pickup spot (toX, toZ) around the outside of the table.
 */
export function computeSideCorridorWaypoint(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): { x: number; z: number } {
  const clampedTarget = clampOpponentPosition(toX, toZ);
  // If crossing from behind table to side of table, detour past the corner corridor first
  if (
    fromZ <= OPPONENT_SAFE_BACK_Z + 0.08 &&
    clampedTarget.z > OPPONENT_SAFE_BACK_Z + 0.08 &&
    Math.abs(fromX) < OPPONENT_SAFE_SIDE_X - 0.05
  ) {
    const sideSign = clampedTarget.x >= 0 ? 1 : -1;
    return { x: sideSign * (OPPONENT_SAFE_SIDE_X + 0.06), z: OPPONENT_SAFE_BACK_Z - 0.02 };
  }
  // If returning from beside table to behind table, clear the back corner first
  if (
    fromZ > OPPONENT_SAFE_BACK_Z + 0.08 &&
    clampedTarget.z <= OPPONENT_SAFE_BACK_Z + 0.08 &&
    Math.abs(clampedTarget.x) < OPPONENT_SAFE_SIDE_X - 0.05
  ) {
    const sideSign = fromX >= 0 ? 1 : -1;
    return { x: sideSign * (OPPONENT_SAFE_SIDE_X + 0.06), z: OPPONENT_SAFE_BACK_Z - 0.04 };
  }
  return clampedTarget;
}

export interface OpponentShotPlan {
  aimX: number;
  aimZ: number;
  flightTime: number;
  minVy: number;
  spinZ: number;
  hitIntensity: number;
}

/**
 * Generates tactically distinct opponent return shots for Can (defansif),
 * Deniz (dengeli), and Kerem (hücumcu).
 */
export function computeOpponentAiShot(
  opponentId: 'can' | 'deniz' | 'kerem',
  rallyCount: number,
  rng: () => number = Math.random,
): OpponentShotPlan {
  const r1 = rng();
  const r2 = rng();
  const r3 = rng();

  if (opponentId === 'can') {
    // Easy - Defensive: high loopy safe arcs toward mid-table, slow pace
    const aimX = (r1 - 0.5) * 2 * 0.36;
    const aimZ = TABLE_HALF_L * (0.42 + r2 * 0.22);
    const flightTime = 0.70 + r3 * 0.08;
    return {
      aimX,
      aimZ,
      flightTime,
      minVy: 2.08,
      spinZ: (r1 - 0.5) * 0.45,
      hitIntensity: 0.62,
    };
  }

  if (opponentId === 'kerem') {
    // Hard - Aggressive attacker: fast low smashes & sharp sideline corner placement
    const sideSign = r1 < 0.5 ? -1 : 1;
    const cornerOffset = 0.40 + r2 * 0.27; // aims right near edges (±0.40..±0.67m)
    const rallyPressure = Math.min(0.05, rallyCount * 0.008);
    const flightTime = Math.max(0.38, 0.46 - rallyPressure + r3 * 0.04);
    const spinDir = sideSign * -1;
    return {
      aimX: sideSign * cornerOffset,
      aimZ: TABLE_HALF_L * (0.62 + r2 * 0.26),
      flightTime,
      minVy: 1.18,
      spinZ: spinDir * (1.2 + r3 * 1.0),
      hitIntensity: 1.02,
    };
  }

  // Deniz (Medium - Balanced): solid corner depth with moderate pace & variety
  const aimX = (r1 - 0.5) * 2 * 0.54;
  const aimZ = TABLE_HALF_L * (0.50 + r2 * 0.30);
  const flightTime = 0.55 + r3 * 0.08;
  return {
    aimX,
    aimZ,
    flightTime,
    minVy: 1.54,
    spinZ: (r1 - 0.5) * 1.5,
    hitIntensity: 0.82,
  };
}

/**
 * Applies lateral spin kick on table bounce so sidespin curves naturally.
 */
export function applySpinOnBounce(vx: number, spinZ: number): number {
  return vx + spinZ * 0.26;
}

export const PHASE_TIMEOUTS = {
  POINT_END_MAX_SEC: 0.45,
  PICKUP_WALK_MAX_SEC: 1.55,
  PICKUP_BEND_DURATION_SEC: 1.15,
  PICKUP_TOTAL_MAX_SEC: 2.8,
  RETURN_READY_MAX_SEC: 2.0,
  RALLY_STALL_MAX_SEC: 2.0,
  SUBTITLE_MAX_SEC: 4.0,
} as const;

export interface SafePickupTarget {
  ballX: number;
  ballZ: number;
  walkX: number;
  walkZ: number;
}

/**
 * Computes a collision-free floor ball spot outside the table footprint and an
 * unconditionally reachable opponent standing target right next to it.
 */
export function clampSafePickupTarget(ballX: number, ballZ: number): SafePickupTarget {
  const safeInputX = Number.isFinite(ballX) ? ballX : 0;
  const safeInputZ = Number.isFinite(ballZ) ? ballZ : -0.8;
  const sideSign = safeInputX >= 0 ? 1 : -1;
  const floorX = sideSign * (OPPONENT_SAFE_SIDE_X + 0.08);
  const floorZ = Math.max(-1.68, Math.min(-0.55, safeInputZ));
  const walkPos = clampOpponentPosition(floorX, floorZ - 0.16);
  return {
    ballX: floorX,
    ballZ: floorZ,
    walkX: walkPos.x,
    walkZ: walkPos.z,
  };
}

/**
 * Detects invalid/NaN ball state, falling below room bounds, trapping under the table,
 * or stalling in mid-rally beyond the fail-safe threshold.
 */
export function isBallStalledOrInvalid(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  stallElapsed: number,
): boolean {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z) ||
    !Number.isFinite(vx) ||
    !Number.isFinite(vy) ||
    !Number.isFinite(vz)
  ) {
    return true;
  }
  if (y < -2.0) return true;
  const underTable =
    y < TABLE_HEIGHT - 0.06 &&
    Math.abs(x) <= TABLE_HALF_W + 0.06 &&
    Math.abs(z) <= TABLE_HALF_L + 0.06;
  if (underTable) return true;

  const speedSq = vx * vx + vy * vy + vz * vz;
  return speedSq < 0.05 && stallElapsed >= PHASE_TIMEOUTS.RALLY_STALL_MAX_SEC;
}

