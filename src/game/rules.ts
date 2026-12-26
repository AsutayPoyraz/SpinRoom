import type { AiPlayStyle, MatchFormat, RuleMode, Side } from './types.ts';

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

export function setsToWin(format: MatchFormat): number {
  if (format === 'bo3') return 2;
  if (format === 'bo5') return 3;
  return 1;
}

export function checkSeriesWinner(
  playerSets: number,
  opponentSets: number,
  format: MatchFormat,
): Side | null {
  const target = setsToWin(format);
  if (playerSets >= target) return 'player';
  if (opponentSets >= target) return 'opponent';
  return null;
}

export function nextSetInitialServer(currentInitialServer: Side): Side {
  return currentInitialServer === 'player' ? 'opponent' : 'player';
}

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
 * Checks whether both players have reached deuce threshold (>= target - 1 each).
 */
export function isDeuceScore(
  playerScore: number,
  opponentScore: number,
  targetScore: number,
): boolean {
  const threshold = Math.max(1, targetScore - 1);
  return playerScore >= threshold && opponentScore >= threshold;
}

/**
 * Validates whether a serve crossed diagonally across the table centerline.
 * Includes a small forgiveness margin around x = 0 so centerline hits aren't frustrating.
 */
export function isDiagonalServeValid(
  serverStartX: number,
  receiverBounceX: number,
  centerMargin = 0.06,
): boolean {
  if (Math.abs(serverStartX) <= centerMargin || Math.abs(receiverBounceX) <= centerMargin) {
    return true;
  }
  return serverStartX * receiverBounceX < 0;
}

/**
 * Returns whether official rules enforce mandatory 2-point lead and diagonal/let rules.
 */
export function effectiveTwoPointLead(
  ruleMode: RuleMode,
  customTwoPointLead: boolean,
): boolean {
  return ruleMode === 'official' ? true : customTwoPointLead;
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
 * to land at (tx, ty, tz) in flightTime seconds under effective vertical accel.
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

/**
 * Solves initial velocity for a legal table tennis serve that bounces FIRST on the
 * server's own half, clears the net cleanly, and lands in the opponent's half.
 */
export function solveServeVelocity(
  sx: number,
  sy: number,
  sz: number,
  targetOppX: number,
  targetOppZ: number,
  totalFlightTime = 0.82,
  firstBounceTime = 0.28,
): { vx: number; vy: number; vz: number } {
  const g = -GRAVITY; // +9.81
  const surfaceY = TABLE_HEIGHT + BALL_RADIUS;
  const dy = Math.max(0.02, sy - surfaceY);
  // Target a clean post-bounce flight time t2 so the apex comfortably clears NET_HEIGHT (0.1525m).
  // Apex height above table = 0.125 * g * t2^2 (~0.29m at t2=0.49s, ~0.36m at t2=0.54s).
  const t2 = Math.max(0.49, Math.min(0.60, totalFlightTime - Math.min(0.24, firstBounceTime)));
  const reboundVy = 0.5 * g * t2;
  const restitution = 0.82;
  const vImpact = reboundVy / restitution;
  // Use downward serve impulse so the ball strikes the server's side well behind the net
  // and rises near its apex as it crosses z = 0.
  const vySq = vImpact * vImpact - 2 * g * dy;
  const vy0 = vySq > 0 ? -Math.sqrt(vySq) : 0;
  const actualImpact = Math.sqrt(vy0 * vy0 + 2 * g * dy);
  const t1 = (actualImpact + vy0) / g;
  const actualTotalTime = t1 + (actualImpact * restitution * 2) / g;

  // Mild horizontal lead (1.035) to compensate for exponential air drag across the table
  return {
    vx: ((targetOppX - sx) / actualTotalTime) * 1.035,
    vy: vy0,
    vz: ((targetOppZ - sz) / actualTotalTime) * 1.035,
  };
}

export type ServeBounceOutcome = 'continue' | 'fault' | 'let' | 'ready_return';

/**
 * Real table tennis serve bounce rule evaluation:
 * 1. First bounce must hit server's own half.
 * 2. Next bounce must cross net and hit opponent's half.
 * 3. Touching the net tape while still landing legally in opponent's half => LET (replay serve).
 */
export function evaluateServeBounce(
  server: Side,
  bounceSide: Side,
  ownBounceCount: number,
  oppBounceCount: number,
  grazedNet: boolean,
  allowLet = true,
): ServeBounceOutcome {
  if (bounceSide === server) {
    if (ownBounceCount === 1 && oppBounceCount === 0) return 'continue';
    return 'fault';
  }
  // Bounced on opponent's half
  if (ownBounceCount === 0) return 'fault';
  if (oppBounceCount === 1) {
    return grazedNet && allowLet ? 'let' : 'ready_return';
  }
  return 'continue';
}

/**
 * Resolves a serve when the ball hits floor or goes out before a return.
 * Returns 'let' when a net-grazed serve landed legally on both halves, or winning Side.
 */
export function evaluateServeEnd(
  server: Side,
  ownBounceCount: number,
  oppBounceCount: number,
  hitNetAndFailed: boolean,
  grazedNet: boolean,
  allowLet = true,
): 'let' | Side {
  const other: Side = server === 'player' ? 'opponent' : 'player';
  if (hitNetAndFailed) return other;
  if (ownBounceCount === 1 && oppBounceCount >= 1) {
    return grazedNet && allowLet ? 'let' : server;
  }
  return other;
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
  spinX: number;
  hitIntensity: number;
}

/**
 * Generates tactically distinct opponent return shots for Can (Kolay/Defansif),
 * Deniz (Orta/Dengeli), and Kerem (Zor/Hücumcu), with optional heatmap column targeting.
 */
export function computeOpponentAiShot(
  opponentId: 'can' | 'deniz' | 'kerem',
  rallyCount: number,
  rng: () => number = Math.random,
  targetColumnBias: -1 | 0 | 1 | null = null,
  aiStyle: AiPlayStyle = 'auto',
): OpponentShotPlan {
  const r1 = rng();
  const r2 = rng();
  const r3 = rng();
  const r4 = rng();

  // Zorluktan bağımsız seçilen karakteristik AI stilleri
  if (aiStyle !== 'auto') {
    const paceScale = opponentId === 'can' ? 1.12 : opponentId === 'kerem' ? 0.9 : 1.0;

    if (aiStyle === 'kesmeci') {
      // Defansif: derin, süzülen yüksek backspin kesmeler; hata yapmayan sabırlı tempo
      const aimX = (r1 - 0.5) * 2 * 0.42;
      const aimZ = TABLE_HALF_L * (0.58 + r2 * 0.24);
      const flightTime = (0.7 + r3 * 0.1) * paceScale;
      return {
        aimX,
        aimZ,
        flightTime,
        minVy: 2.02,
        spinZ: (r1 - 0.5) * 0.6,
        spinX: -(0.78 + r4 * 0.68),
        hitIntensity: 0.68,
      };
    }

    if (aiStyle === 'smacci') {
      // Agresif: yüksek hızda sert smaçlar ve köşe baskısı
      const useBias = targetColumnBias !== null && r4 < 0.72;
      const sideSign = useBias
        ? (targetColumnBias === 0 ? (r1 < 0.5 ? -1 : 1) : targetColumnBias)
        : (r1 < 0.5 ? -1 : 1);
      const cornerOffset = 0.42 + r2 * 0.24;
      const rallyPressure = Math.min(0.06, rallyCount * 0.009);
      const flightTime = Math.max(0.35, (0.43 - rallyPressure + r3 * 0.04) * paceScale);
      return {
        aimX: sideSign * cornerOffset,
        aimZ: TABLE_HALF_L * (0.64 + r2 * 0.26),
        flightTime,
        minVy: 1.24,
        spinZ: -sideSign * (0.7 + r3 * 0.55),
        spinX: 0.9 + r3 * 0.75,
        hitIntensity: 1.12,
      };
    }

    // kose_avcisi: yüksek sidespin + topspin ile sürekli sağ-sol köşe açar
    const sideSign = rallyCount % 2 === 0 ? 1 : -1;
    const cornerOffset = 0.52 + r2 * 0.2;
    const flightTime = Math.max(0.42, (0.54 + r3 * 0.07) * paceScale);
    return {
      aimX: sideSign * cornerOffset,
      aimZ: TABLE_HALF_L * (0.5 + r2 * 0.34),
      flightTime,
      minVy: 1.48,
      spinZ: -sideSign * (1.55 + r3 * 0.85),
      spinX: 0.55 + r4 * 0.75,
      hitIntensity: 0.88,
    };
  }

  if (opponentId === 'can') {
    // Easy - Defensive: high loopy safe arcs toward mid-table, slow pace, mild spin
    const aimX = (r1 - 0.5) * 2 * 0.36;
    const aimZ = TABLE_HALF_L * (0.42 + r2 * 0.22);
    const flightTime = 0.70 + r3 * 0.08;
    return {
      aimX,
      aimZ,
      flightTime,
      minVy: 2.08,
      spinZ: (r1 - 0.5) * 0.45,
      spinX: (r4 - 0.55) * 0.45,
      hitIntensity: 0.62,
    };
  }

  if (opponentId === 'kerem') {
    // Hard - Aggressive attacker: fast low smashes, topspin drives, & heatmap targeting
    const useBias = targetColumnBias !== null && r4 < 0.7;
    const sideSign = useBias
      ? (targetColumnBias === 0 ? (r1 < 0.5 ? -1 : 1) : targetColumnBias)
      : (r1 < 0.5 ? -1 : 1);
    const cornerOffset = targetColumnBias === 0 && useBias
      ? 0.08 + r2 * 0.14
      : 0.42 + r2 * 0.26; // sharp edges (±0.42..±0.68m)
    const rallyPressure = Math.min(0.05, rallyCount * 0.008);
    const flightTime = Math.max(0.38, 0.46 - rallyPressure + r3 * 0.04);
    const spinDir = sideSign * -1;
    // Mostly heavy topspin drive, occasional deceptive backspin chop
    const spinX = r4 < 0.22 ? -(0.55 + r3 * 0.4) : 0.75 + r3 * 0.85;
    return {
      aimX: sideSign * cornerOffset,
      aimZ: TABLE_HALF_L * (spinX < 0 ? 0.38 + r2 * 0.2 : 0.62 + r2 * 0.26),
      flightTime,
      minVy: spinX > 0 ? 1.28 : 1.55,
      spinZ: spinDir * (1.2 + r3 * 1.0),
      spinX,
      hitIntensity: 1.02,
    };
  }

  // Deniz (Medium - Balanced): corner alternating depth with moderate topspin/backspin & light adaptation
  const useBias = targetColumnBias !== null && r4 < 0.35;
  const aimX = useBias
    ? targetColumnBias * (0.42 + r2 * 0.12)
    : (r1 - 0.5) * 2 * 0.54;
  const aimZ = TABLE_HALF_L * (0.50 + r2 * 0.30);
  const flightTime = 0.55 + r3 * 0.08;
  const spinX = (r4 - 0.42) * 1.2;
  return {
    aimX,
    aimZ,
    flightTime,
    minVy: 1.54,
    spinZ: (r1 - 0.5) * 1.5,
    spinX,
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

