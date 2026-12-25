import {
  BALL_RADIUS,
  GRAVITY,
  TABLE_HALF_L,
  TABLE_HALF_W,
  TABLE_HEIGHT,
  solveBallisticVelocity,
} from './rules';
import { SPIN_X_MAGNUS_ACCEL } from './physics';

export type RobotSpinType =
  | 'flat'
  | 'topspin'
  | 'backspin'
  | 'sidespin_left'
  | 'sidespin_right';

export type RobotDirectionMode =
  | 'center'
  | 'forehand'
  | 'backhand'
  | 'alternate'
  | 'random';

export interface TrainingRobotConfig {
  /** 0.6 (yavaş) .. 1.4 (hızlı) */
  speed: number;
  spinType: RobotSpinType;
  /** 0 .. 100 */
  spinAmount: number;
  /** 0.8 .. 3.0 saniye */
  intervalSec: number;
  direction: RobotDirectionMode;
}

export const DEFAULT_TRAINING_CONFIG: TrainingRobotConfig = {
  speed: 1.0,
  spinType: 'topspin',
  spinAmount: 45,
  intervalSec: 1.7,
  direction: 'alternate',
};

export interface TrainingShotPlan {
  spawnPos: { x: number; y: number; z: number };
  aimX: number;
  aimZ: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  barrelYaw: number;
  nextAlternateIndex: number;
}

export const ROBOT_ORIGIN = {
  x: 0,
  y: TABLE_HEIGHT + 0.34,
  z: -(TABLE_HALF_L + 0.24),
} as const;

export function sanitizeTrainingConfig(raw: Partial<TrainingRobotConfig>): TrainingRobotConfig {
  const validSpins: RobotSpinType[] = [
    'flat',
    'topspin',
    'backspin',
    'sidespin_left',
    'sidespin_right',
  ];
  const validDirs: RobotDirectionMode[] = [
    'center',
    'forehand',
    'backhand',
    'alternate',
    'random',
  ];
  const speed = Number.isFinite(raw.speed)
    ? Math.max(0.6, Math.min(1.4, Number(raw.speed)))
    : DEFAULT_TRAINING_CONFIG.speed;
  const spinAmount = Number.isFinite(raw.spinAmount)
    ? Math.max(0, Math.min(100, Math.round(Number(raw.spinAmount))))
    : DEFAULT_TRAINING_CONFIG.spinAmount;
  const intervalSec = Number.isFinite(raw.intervalSec)
    ? Math.max(0.8, Math.min(3.0, Number(raw.intervalSec)))
    : DEFAULT_TRAINING_CONFIG.intervalSec;
  const spinType = raw.spinType && validSpins.includes(raw.spinType)
    ? raw.spinType
    : DEFAULT_TRAINING_CONFIG.spinType;
  const direction = raw.direction && validDirs.includes(raw.direction)
    ? raw.direction
    : DEFAULT_TRAINING_CONFIG.direction;

  return { speed, spinType, spinAmount, intervalSec, direction };
}

export function planTrainingShot(
  rawConfig: TrainingRobotConfig,
  alternateIndex = 0,
  rng: () => number = Math.random,
): TrainingShotPlan {
  const cfg = sanitizeTrainingConfig(rawConfig);
  const s = cfg.spinAmount / 100;

  let spinX = 0;
  let spinZ = 0;
  switch (cfg.spinType) {
    case 'topspin':
      spinX = s * 1.9;
      break;
    case 'backspin':
      spinX = -s * 1.65;
      break;
    case 'sidespin_left':
      spinZ = -s * 2.2;
      break;
    case 'sidespin_right':
      spinZ = s * 2.2;
      break;
    case 'flat':
    default:
      break;
  }

  let aimX = 0;
  let nextAlternateIndex = alternateIndex;
  const edgeX = TABLE_HALF_W * 0.62; // ~0.47m (güvenli masa içi hedef)
  switch (cfg.direction) {
    case 'center':
      aimX = (rng() - 0.5) * 0.14;
      break;
    case 'forehand':
      aimX = edgeX * (0.72 + rng() * 0.25);
      break;
    case 'backhand':
      aimX = -edgeX * (0.72 + rng() * 0.25);
      break;
    case 'alternate':
      aimX = alternateIndex % 2 === 0 ? edgeX * 0.85 : -edgeX * 0.85;
      nextAlternateIndex = alternateIndex + 1;
      break;
    case 'random':
      aimX = (rng() * 2 - 1) * edgeX;
      break;
  }

  const aimZ = TABLE_HALF_L * (0.48 + rng() * 0.26);
  const baseFlight = cfg.spinType === 'backspin' ? 0.66 : 0.56;
  const flightTime = Math.max(0.36, Math.min(0.95, baseFlight / cfg.speed));

  const effectiveGravity = GRAVITY - spinX * SPIN_X_MAGNUS_ACCEL;
  const v = solveBallisticVelocity(
    ROBOT_ORIGIN.x,
    ROBOT_ORIGIN.y,
    ROBOT_ORIGIN.z,
    aimX,
    TABLE_HEIGHT + BALL_RADIUS,
    aimZ,
    flightTime,
    effectiveGravity,
  );

  const minVy = cfg.spinType === 'topspin' ? 1.45 : cfg.spinType === 'backspin' ? 2.05 : 1.72;
  const barrelYaw = Math.atan2(aimX - ROBOT_ORIGIN.x, aimZ - ROBOT_ORIGIN.z);

  return {
    spawnPos: { ...ROBOT_ORIGIN },
    aimX,
    aimZ,
    vx: v.vx,
    vy: Math.max(v.vy, minVy),
    vz: v.vz,
    spinX,
    spinZ,
    barrelYaw,
    nextAlternateIndex,
  };
}
