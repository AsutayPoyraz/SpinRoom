import * as THREE from 'three';
import { integrateBall, bounceOnTable, type Vec3 } from './physics';
import { BALL_RADIUS, TABLE_HALF_L, TABLE_HALF_W, TABLE_HEIGHT } from './rules';

// Exact anatomical segment lengths matching characterBuilder.ts
export const ARM_UPPER_LEN = 0.268;
export const ARM_FOREARM_LEN = 0.246;
export const MAX_WRIST_REACH = ARM_UPPER_LEN + ARM_FOREARM_LEN - 0.006; // 0.508 m
export const MIN_WRIST_REACH = 0.16;
export const MIN_ELBOW_FLEX = 0.08; // ~4.6 deg (never hyperextends backward)
export const MAX_ELBOW_FLEX = 2.35; // ~135 deg natural flexion limit
export const SHOULDER_BASE_X = 0.183;
export const SHOULDER_BASE_Y = 0.348;
export const SHOULDER_BASE_Z = 0.005;
export const SPINE_BASE_Y = 0.075;
export const CHEST_BASE_Y = 0.14;
export const STANDING_HIP_Y = 0.926;

// Real physical blade dimensions matching buildRacketAssembly() at scale 1.0
export const BASE_BLADE_RADIUS_U = 0.075;
export const BASE_BLADE_RADIUS_V = 0.082;
export const BASE_PADDLE_HALF_THICKNESS = 0.009;

export type ArmSwingStage = 'ready' | 'backswing' | 'strike' | 'follow';

export interface ArmIKPose {
  active: boolean;
  spineX: number;
  spineY: number;
  chestX: number;
  chestY: number;
  shoulderProtractZ: number;
  shoulderX: number;
  shoulderY: number;
  shoulderZ: number;
  elbowX: number;
  elbowY: number;
  wristX: number;
  wristY: number;
  wristZ: number;
  leftArmPitch: number;
  leftArmRoll: number;
  reachRatio: number;
  reachable: boolean;
}

export interface BallInterceptPrediction {
  valid: boolean;
  timeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bounced: boolean;
}

export interface BladeWorldTransform {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  tangentU: THREE.Vector3;
  tangentV: THREE.Vector3;
  radiusU: number;
  radiusV: number;
  halfThickness: number;
}

export interface ArmIKSolveInput {
  rootX: number;
  rootZ: number;
  rootYaw: number;
  hipY: number;
  hipYawY: number;
  hipRollZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  forehand: boolean;
  stage: ArmSwingStage;
  stageT: number; // 0..1 progress inside current stage
  aimX?: number; // target landing x on far side (optional, tilts rubber)
}

export function createDefaultArmIKPose(): ArmIKPose {
  return {
    active: false,
    spineX: 0,
    spineY: 0,
    chestX: 0,
    chestY: 0,
    shoulderProtractZ: 0,
    shoulderX: -0.46,
    shoulderY: -0.2,
    shoulderZ: 0.36,
    elbowX: -1.18,
    elbowY: 0.28,
    wristX: 0,
    wristY: 0,
    wristZ: 0,
    leftArmPitch: 0,
    leftArmRoll: 0,
    reachRatio: 0,
    reachable: true,
  };
}

export function createEmptyBladeWorldTransform(): BladeWorldTransform {
  return {
    center: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 0, 1),
    tangentU: new THREE.Vector3(1, 0, 0),
    tangentV: new THREE.Vector3(0, 1, 0),
    radiusU: BASE_BLADE_RADIUS_U,
    radiusV: BASE_BLADE_RADIUS_V,
    halfThickness: BASE_PADDLE_HALF_THICKNESS,
  };
}

export function copyBladeWorldTransform(dst: BladeWorldTransform, src: BladeWorldTransform): void {
  dst.center.copy(src.center);
  dst.normal.copy(src.normal);
  dst.tangentU.copy(src.tangentU);
  dst.tangentV.copy(src.tangentV);
  dst.radiusU = src.radiusU;
  dst.radiusV = src.radiusV;
  dst.halfThickness = src.halfThickness;
}

export function createEmptyPrediction(): BallInterceptPrediction {
  return {
    valid: false,
    timeSec: 0,
    x: 0,
    y: TABLE_HEIGHT + 0.15,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    bounced: false,
  };
}

// Pre-computed exact wrist -> blade rest transform from characterBuilder.ts
const {
  wristToBladePos: WRIST_TO_BLADE_POS,
  wristToBladeQuat: WRIST_TO_BLADE_QUAT,
  wristToBladeQuatInv: WRIST_TO_BLADE_QUAT_INV,
} = (() => {
  const mHand = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0, 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, -Math.PI * 0.5, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const mSocket = new THREE.Matrix4().compose(
    new THREE.Vector3(0.0, 0.052, 0.025),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0.0, Math.PI * 0.5)),
    new THREE.Vector3(1, 1, 1),
  );
  const mRacket = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0, 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI * 0.36, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const mBlade = new THREE.Matrix4().makeTranslation(0, 0.125, 0);

  const mAll = new THREE.Matrix4()
    .copy(mHand)
    .multiply(mSocket)
    .multiply(mRacket)
    .multiply(mBlade);

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  mAll.decompose(pos, quat, scale);
  return {
    wristToBladePos: pos,
    wristToBladeQuat: quat,
    wristToBladeQuatInv: quat.clone().invert(),
  };
})();

// Zero-allocation scratch state
const _predPos: Vec3 = { x: 0, y: 0, z: 0 };
const _predVel: Vec3 = { x: 0, y: 0, z: 0 };
const _vTarget = new THREE.Vector3();
const _vBladeTarget = new THREE.Vector3();
const _vWristTarget = new THREE.Vector3();
const _vShoulderWorld = new THREE.Vector3();
const _vShoulderToWrist = new THREE.Vector3();
const _vDirChest = new THREE.Vector3();
const _vU0 = new THREE.Vector3();
const _vElbowRest = new THREE.Vector3();
const _vElbowCurr = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vCross = new THREE.Vector3();
const _vBladeFwd = new THREE.Vector3();
const _vBladeUp = new THREE.Vector3();
const _vBladeRight = new THREE.Vector3();
const _vOffsetWorld = new THREE.Vector3();

const _eScratch = new THREE.Euler(0, 0, 0, 'XYZ');
const _qRoot = new THREE.Quaternion();
const _qHips = new THREE.Quaternion();
const _qSpine = new THREE.Quaternion();
const _qChest = new THREE.Quaternion();
const _qChestWorld = new THREE.Quaternion();
const _qChestInv = new THREE.Quaternion();
const _qAlign = new THREE.Quaternion();
const _qTwist = new THREE.Quaternion();
const _qShoulder = new THREE.Quaternion();
const _qElbow = new THREE.Quaternion();
const _qForearmWorld = new THREE.Quaternion();
const _qDesiredBlade = new THREE.Quaternion();
const _qDesiredWristWorld = new THREE.Quaternion();
const _qWristLocal = new THREE.Quaternion();
const _mBasis = new THREE.Matrix4();
const _vScaleX = new THREE.Vector3();
const _vScaleY = new THREE.Vector3();
const _vScaleZ = new THREE.Vector3();

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Keeps hand/blade targets physically outside the table slab and net plane so the
 * arm never reaches *through* the table top or net mesh.
 */
export function clampTargetOutsideTableAndNet(target: Vec3, side: 'opponent' | 'player'): void {
  const netMargin = 0.11;
  if (side === 'opponent') {
    if (target.z > -netMargin) target.z = -netMargin;
  } else if (target.z < netMargin) {
    target.z = netMargin;
  }

  const overTableX = Math.abs(target.x) <= TABLE_HALF_W + 0.08;
  const overTableZ = Math.abs(target.z) <= TABLE_HALF_L + 0.06;
  if (overTableX && overTableZ) {
    const minBladeY = TABLE_HEIGHT + 0.058;
    if (target.y < minBladeY) target.y = minBladeY;
  } else if (target.y < 0.24) {
    target.y = 0.24;
  }
}

/**
 * Short-horizon forward trajectory predictor (gravity + drag + Magnus + table bounce)
 * finding when and where the incoming ball will reach the target Z strike plane.
 */
export function predictBallIntercept(
  ballPos: Vec3,
  ballVel: Vec3,
  spinZ: number,
  spinX: number,
  gravMult: number,
  dragMult: number,
  magnusMult: number,
  ballRadius: number,
  targetZ: number,
  side: 'opponent' | 'player',
  horizonMaxSec = 0.24,
  alreadyBounced = false,
  out: BallInterceptPrediction = createEmptyPrediction(),
): BallInterceptPrediction {
  out.valid = false;
  out.bounced = alreadyBounced;
  if (side === 'opponent' && ballVel.z >= -0.05) return out;
  if (side === 'player' && ballVel.z <= 0.05) return out;

  _predPos.x = ballPos.x;
  _predPos.y = ballPos.y;
  _predPos.z = ballPos.z;
  _predVel.x = ballVel.x;
  _predVel.y = ballVel.y;
  _predVel.z = ballVel.z;

  let curSpinX = spinX;
  let curSpinZ = spinZ;
  let bounced = alreadyBounced;

  // Already at or past strike plane
  if (
    (side === 'opponent' && _predPos.z <= targetZ) ||
    (side === 'player' && _predPos.z >= targetZ)
  ) {
    out.valid = true;
    out.timeSec = 0;
    out.x = _predPos.x;
    out.y = _predPos.y;
    out.z = _predPos.z;
    out.vx = _predVel.x;
    out.vy = _predVel.y;
    out.vz = _predVel.z;
    out.bounced = bounced;
    return out;
  }

  const subDt = 0.008;
  const maxSteps = Math.max(1, Math.ceil(horizonMaxSec / subDt));
  let bestTime = 0;
  let foundCrossing = false;

  for (let i = 1; i <= maxSteps; i++) {
    const prevY = _predPos.y;
    const prevZ = _predPos.z;
    integrateBall(_predPos, _predVel, curSpinZ, subDt, curSpinX, magnusMult, gravMult, dragMult);
    const b = bounceOnTable(prevY, _predPos, _predVel, curSpinZ, curSpinX, ballRadius);
    if (b) {
      curSpinX = b.spinX;
      curSpinZ = b.spinZ;
      if (b.side === side) bounced = true;
    }

    const crossed =
      (side === 'opponent' && prevZ >= targetZ && _predPos.z <= targetZ) ||
      (side === 'player' && prevZ <= targetZ && _predPos.z >= targetZ);

    if (crossed) {
      const denom = Math.abs(_predPos.z - prevZ);
      const frac = denom > 1e-6 ? clamp(Math.abs(targetZ - prevZ) / denom, 0, 1) : 1;
      bestTime = (i - 1 + frac) * subDt;
      foundCrossing = true;
      break;
    }

    if (_predPos.y <= ballRadius) {
      // Fell to floor before reaching targetZ
      bestTime = i * subDt;
      foundCrossing = false;
      break;
    }
  }

  out.valid = foundCrossing || Math.abs(_predPos.z - targetZ) < 0.45;
  out.timeSec = foundCrossing ? bestTime : horizonMaxSec;
  out.x = _predPos.x;
  out.y = _predPos.y;
  out.z = _predPos.z;
  out.vx = _predVel.x;
  out.vy = _predVel.y;
  out.vz = _predVel.z;
  out.bounced = bounced;
  return out;
}

/**
 * Extracts exact world center, face normal, in-plane tangents and real world radii
 * from a rendered racket `THREE.Object3D` (after calling `updateMatrixWorld(true)`).
 */
export function extractBladeWorldTransform(
  racketObject: THREE.Object3D,
  out: BladeWorldTransform,
): boolean {
  const bladeMesh = racketObject.getObjectByName('racketBlade') ?? racketObject;
  bladeMesh.updateWorldMatrix(true, true);
  const m = bladeMesh.matrixWorld;
  const e = m.elements;

  out.center.set(e[12], e[13], e[14]);
  _vScaleX.set(e[0], e[1], e[2]);
  _vScaleY.set(e[4], e[5], e[6]);
  _vScaleZ.set(e[8], e[9], e[10]);

  const sx = _vScaleX.length() || 1;
  const sy = _vScaleY.length() || 1;
  const sz = _vScaleZ.length() || 1;

  out.tangentU.copy(_vScaleX).divideScalar(sx);
  out.tangentV.copy(_vScaleY).divideScalar(sy);
  out.normal.copy(_vScaleZ).divideScalar(sz);

  out.radiusU = BASE_BLADE_RADIUS_U * sx;
  out.radiusV = BASE_BLADE_RADIUS_V * sy;
  out.halfThickness = BASE_PADDLE_HALF_THICKNESS * sz;
  return true;
}

/**
 * Measures perpendicular air gap (in cm) between ball surface and visible rubber face.
 * Values near 0..2 cm represent clean tangent contact.
 */
export function measureBladeContactGapCm(
  ballCenter: Vec3,
  bladeCenter: Vec3,
  bladeNormal: Vec3,
  halfThickness = BASE_PADDLE_HALF_THICKNESS,
  ballRadius = BALL_RADIUS,
): number {
  const nLen = Math.hypot(bladeNormal.x, bladeNormal.y, bladeNormal.z) || 1;
  const nx = bladeNormal.x / nLen;
  const ny = bladeNormal.y / nLen;
  const nz = bladeNormal.z / nLen;
  const planeDist = Math.abs(
    (ballCenter.x - bladeCenter.x) * nx +
      (ballCenter.y - bladeCenter.y) * ny +
      (ballCenter.z - bladeCenter.z) * nz,
  );
  return Math.abs(planeDist - (halfThickness + ballRadius)) * 100;
}

/**
 * Analytical 2-Bone Arm IK + Torso Lean-In solver for the articulated opponent rig.
 * Enforces physical arm length limit (clamps without elastic stretching), elbow hinge
 * bounds, table/net penetration avoidance, and zero per-frame allocations.
 */
export function solveOpponentArmIK(
  input: ArmIKSolveInput,
  out: ArmIKPose,
): ArmIKPose {
  _vTarget.set(input.targetX, input.targetY, input.targetZ);
  clampTargetOutsideTableAndNet(_vTarget, 'opponent');

  // Apply swing cycle offset around contact point (backswing -> reach/strike -> follow-through)
  const dir = input.forehand ? 1 : -1;
  const st = clamp(input.stageT, 0, 1);

  _vBladeTarget.copy(_vTarget);
  let targetNormalZ = 0.96;
  let targetNormalY = 0.14;
  let targetNormalX = clamp((input.aimX ?? 0) * 0.25, -0.35, 0.35);

  if (input.stage === 'backswing') {
    const ease = Math.sin(st * Math.PI * 0.5);
    _vBladeTarget.x += dir * (0.14 * ease);
    _vBladeTarget.y = Math.max(TABLE_HEIGHT + 0.12, _vTarget.y - 0.04);
    _vBladeTarget.z = Math.min(_vTarget.z, input.rootZ + 0.16) - 0.16 * ease;
    targetNormalX = dir * 0.35;
    targetNormalY = 0.08;
    targetNormalZ = 0.88;
  } else if (input.stage === 'strike') {
    // Sweep cleanly across contact point along stroke arc without pushing low/far balls out of reach
    const sweep = st - 0.55; // negative early -> 0 at peak contact -> positive just past
    const safeSweepZ = clamp(sweep, -0.35, 0.22);
    _vBladeTarget.x -= dir * sweep * 0.1;
    _vBladeTarget.y += sweep * 0.015;
    _vBladeTarget.z += safeSweepZ * 0.12;
    targetNormalY = 0.12;
    targetNormalZ = 0.98;
  } else if (input.stage === 'follow') {
    const followEase = Math.sin(st * Math.PI * 0.5);
    _vBladeTarget.x -= dir * 0.22 * followEase;
    _vBladeTarget.y += 0.14 * followEase;
    _vBladeTarget.z += 0.16 * followEase;
    targetNormalX = -dir * 0.24;
    targetNormalY = -0.08;
    targetNormalZ = 0.92;
  } else {
    // Ready readiness tracking toward incoming ball without overcommitting
    _vBladeTarget.lerp(
      _vOffsetWorld.set(input.rootX + 0.22, TABLE_HEIGHT + 0.24, input.rootZ + 0.34),
      0.55,
    );
  }

  clampTargetOutsideTableAndNet(_vBladeTarget, 'opponent');

  // 1) Torso lean-in, lateral twist & shoulder protraction toward target
  const relZ = _vBladeTarget.z - input.rootZ;
  const relX = _vBladeTarget.x - input.rootX;
  const relY = _vBladeTarget.y - (input.hipY + SPINE_BASE_Y + CHEST_BASE_Y + SHOULDER_BASE_Y);

  const forwardReach = clamp((relZ - 0.2) * 1.05, -0.04, 0.4);
  const lowBallDip = relY < -0.14 ? clamp((-0.14 - relY) * 0.95, 0, 0.34) : 0;
  const lateralNeed = clamp(relX * 0.58, -0.36, 0.36);

  out.spineX = clamp(0.12 + forwardReach * 0.72 + lowBallDip * 0.75, 0.06, 0.56);
  out.chestX = clamp(0.11 + forwardReach * 0.56 + lowBallDip * 0.55, 0.05, 0.4);
  out.spineY = clamp(lateralNeed * 0.45 + (input.stage === 'backswing' ? -dir * 0.12 : dir * 0.08), -0.34, 0.34);
  out.chestY = clamp(lateralNeed * 0.52 + (input.stage === 'backswing' ? -dir * 0.16 : dir * 0.14), -0.4, 0.4);
  out.shoulderProtractZ = clamp(forwardReach * 0.15, -0.01, 0.055);

  // Build exact world transform of chest + shoulder pivot
  _qRoot.setFromEuler(_eScratch.set(0, input.rootYaw, 0));
  _qHips.setFromEuler(_eScratch.set(0, input.hipYawY, input.hipRollZ));
  _qSpine.setFromEuler(_eScratch.set(out.spineX, out.spineY, 0));
  _qChest.setFromEuler(_eScratch.set(out.chestX, out.chestY, 0));

  _qChestWorld.copy(_qRoot).multiply(_qHips).multiply(_qSpine).multiply(_qChest);
  _qChestInv.copy(_qChestWorld).invert();

  // Forward-kinematics world position of right shoulder pivot
  _vShoulderWorld.set(0, SPINE_BASE_Y, 0).applyQuaternion(_qHips).applyQuaternion(_qRoot);
  _vShoulderWorld.y += input.hipY;
  _vShoulderWorld.x += input.rootX;
  _vShoulderWorld.z += input.rootZ;

  _vOffsetWorld.set(0, CHEST_BASE_Y, 0).applyQuaternion(_qSpine).applyQuaternion(_qHips).applyQuaternion(_qRoot);
  _vShoulderWorld.add(_vOffsetWorld);

  _vOffsetWorld
    .set(SHOULDER_BASE_X, SHOULDER_BASE_Y, SHOULDER_BASE_Z + out.shoulderProtractZ)
    .applyQuaternion(_qChestWorld);
  _vShoulderWorld.add(_vOffsetWorld);

  // 2) Desired blade world orientation so rubber normal faces incoming/target side
  _vBladeFwd.set(targetNormalX, targetNormalY, targetNormalZ).normalize();
  // Keep blade upright-tilted along world Y (with natural forehand/backhand cant)
  _vBladeUp.set(dir * 0.22, 0.96, -0.08).normalize();
  _vBladeRight.crossVectors(_vBladeUp, _vBladeFwd).normalize();
  _vBladeUp.crossVectors(_vBladeFwd, _vBladeRight).normalize();

  _mBasis.makeBasis(_vBladeRight, _vBladeUp, _vBladeFwd);
  _qDesiredBlade.setFromRotationMatrix(_mBasis);
  _qDesiredWristWorld.copy(_qDesiredBlade).multiply(WRIST_TO_BLADE_QUAT_INV);

  // Compute target wrist world position using exact _qDesiredWristWorld so blade center lands on _vBladeTarget
  _vOffsetWorld.copy(WRIST_TO_BLADE_POS).applyQuaternion(_qDesiredWristWorld);
  _vWristTarget.copy(_vBladeTarget).sub(_vOffsetWorld);

  // 3) Strict physical arm reach clamp (no elastic arm extension!)
  _vShoulderToWrist.copy(_vWristTarget).sub(_vShoulderWorld);
  const rawDist = _vShoulderToWrist.length();
  out.reachRatio = rawDist / MAX_WRIST_REACH;
  out.reachable = rawDist <= MAX_WRIST_REACH + 0.045;

  const dist = clamp(rawDist, MIN_WRIST_REACH, MAX_WRIST_REACH);
  if (rawDist > 1e-5) {
    _vShoulderToWrist.multiplyScalar(dist / rawDist);
  } else {
    _vShoulderToWrist.set(0, -dist, 0.05);
  }

  // Transform shoulder->wrist vector into chest local space
  _vDirChest.copy(_vShoulderToWrist).applyQuaternion(_qChestInv);

  // 4) Law of Cosines for natural elbow flexion
  const l1 = ARM_UPPER_LEN;
  const l2 = ARM_FOREARM_LEN;
  const cosInternal = clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -0.995, 0.995);
  const elbowFlex = clamp(Math.PI - Math.acos(cosInternal), MIN_ELBOW_FLEX, MAX_ELBOW_FLEX);
  out.elbowX = -elbowFlex;
  out.elbowY = 0;

  // Rest wrist position in upperArm local frame with elbow bent by -elbowFlex
  const restWristY = -l1 - l2 * Math.cos(elbowFlex);
  const restWristZ = l2 * Math.sin(elbowFlex);
  _vU0.set(0, restWristY, restWristZ).normalize();

  const u1 = _vDirChest.normalize();
  _qAlign.setFromUnitVectors(_vU0, u1);

  // 5) Pole vector twist so elbow stays anatomically outward/downward (never flips up)
  _vElbowRest.set(0, -l1, 0);
  _vElbowCurr.copy(_vElbowRest).applyQuaternion(_qAlign);
  _vElbowCurr.addScaledVector(u1, -_vElbowCurr.dot(u1));

  // Preferred anatomical pole direction in chest space (outward +X, downward -Y, slightly back -Z)
  _vPole.set(input.forehand ? 0.65 : 0.35, -0.78, -0.32).normalize();
  _vPole.addScaledVector(u1, -_vPole.dot(u1));

  if (_vElbowCurr.lengthSq() > 1e-5 && _vPole.lengthSq() > 1e-5) {
    _vElbowCurr.normalize();
    _vPole.normalize();
    const dotP = clamp(_vElbowCurr.dot(_vPole), -1, 1);
    _vCross.crossVectors(_vElbowCurr, _vPole);
    const twistAngle = Math.atan2(_vCross.dot(u1), dotP);
    _qTwist.setFromAxisAngle(u1, twistAngle);
    _qShoulder.copy(_qTwist).multiply(_qAlign);
  } else {
    _qShoulder.copy(_qAlign);
  }

  _eScratch.setFromQuaternion(_qShoulder, 'XYZ');
  out.shoulderX = _eScratch.x;
  out.shoulderY = _eScratch.y;
  out.shoulderZ = _eScratch.z;

  // 6) Wrist + forearm alignment quaternion so rubber sheet faces desired plane
  _qElbow.setFromEuler(_eScratch.set(out.elbowX, out.elbowY, 0));
  _qForearmWorld.copy(_qChestWorld).multiply(_qShoulder).multiply(_qElbow);
  _qWristLocal.copy(_qForearmWorld).invert().multiply(_qDesiredWristWorld);

  _eScratch.setFromQuaternion(_qWristLocal, 'XYZ');
  out.wristX = clamp(_eScratch.x, -1.25, 1.25);
  out.wristY = clamp(_eScratch.y, -1.45, 1.45);
  out.wristZ = clamp(_eScratch.z, -1.25, 1.25);

  // 7) Natural counterbalance for free left arm during reaches/swings
  out.leftArmPitch = clamp(-0.22 - forwardReach * 0.65, -0.7, 0.1);
  out.leftArmRoll = clamp(-0.24 - Math.abs(lateralNeed) * 0.45, -0.65, -0.1);
  out.active = true;
  return out;
}

/**
 * Exponentially damps `current` ArmIKPose toward `target` for jitter-free motion.
 */
export function dampArmIKPose(
  current: ArmIKPose,
  target: ArmIKPose,
  lambda: number,
  dt: number,
): void {
  if (!target.active) {
    current.active = false;
    return;
  }
  if (!current.active) {
    Object.assign(current, target);
    return;
  }
  current.spineX = damp(current.spineX, target.spineX, lambda, dt);
  current.spineY = damp(current.spineY, target.spineY, lambda, dt);
  current.chestX = damp(current.chestX, target.chestX, lambda, dt);
  current.chestY = damp(current.chestY, target.chestY, lambda, dt);
  current.shoulderProtractZ = damp(current.shoulderProtractZ, target.shoulderProtractZ, lambda, dt);
  current.shoulderX = damp(current.shoulderX, target.shoulderX, lambda, dt);
  current.shoulderY = damp(current.shoulderY, target.shoulderY, lambda, dt);
  current.shoulderZ = damp(current.shoulderZ, target.shoulderZ, lambda, dt);
  current.elbowX = damp(current.elbowX, target.elbowX, lambda, dt);
  current.elbowY = damp(current.elbowY, target.elbowY, lambda, dt);
  current.wristX = damp(current.wristX, target.wristX, lambda, dt);
  current.wristY = damp(current.wristY, target.wristY, lambda, dt);
  current.wristZ = damp(current.wristZ, target.wristZ, lambda, dt);
  current.leftArmPitch = damp(current.leftArmPitch, target.leftArmPitch, lambda, dt);
  current.leftArmRoll = damp(current.leftArmRoll, target.leftArmRoll, lambda, dt);
  current.reachRatio = target.reachRatio;
  current.reachable = target.reachable;
  current.active = true;
}
