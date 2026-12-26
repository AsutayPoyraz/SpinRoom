export interface FootworkInput {
  dt: number;
  time: number;
  vx: number; // lateral velocity (m/s)
  vz: number; // depth velocity (m/s)
  active: boolean;
}

export interface FootworkTargets {
  blend: number; // 0..1 smooth activity weight
  hipOffsetY: number; // >= 0 bounce/hop above grounded feet
  hipYawY: number;
  hipRollZ: number;
  torsoLeanX: number; // extra forward lean (rad)
  hipLX: number;
  kneeLX: number;
  hipLZ: number;
  hipRX: number;
  kneeRX: number;
  hipRZ: number;
  counterArmPitch: number;
  counterArmRoll: number;
}

export function createEmptyFootworkTargets(): FootworkTargets {
  return {
    blend: 0,
    hipOffsetY: 0,
    hipYawY: 0,
    hipRollZ: 0,
    torsoLeanX: 0,
    hipLX: 0,
    kneeLX: 0,
    hipLZ: 0,
    hipRX: 0,
    kneeRX: 0,
    hipRZ: 0,
    counterArmPitch: 0,
    counterArmRoll: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

export interface FootworkAnimator {
  readonly targets: FootworkTargets;
  triggerSplitStep: () => void;
  reset: () => void;
  update: (input: FootworkInput) => FootworkTargets;
}

export const SPLIT_STEP_DURATION = 0.34;
export const MAX_FOOTWORK_HIP_BOUNCE = 0.062;
export const MAX_FOOTWORK_LUNGE_ANGLE = 0.24;

/**
 * Zero-GC procedural table-tennis footwork layer:
 * - Split-step micro-hop when opponent strikes
 * - Clamped lateral shuffle & lunge weight shift
 * - Counterbalance off-arm swing
 * - Smoothly neutralizes to zero during non-match poses (PICKUP, towel break, cutscenes)
 */
export function createFootworkAnimator(): FootworkAnimator {
  const out = createEmptyFootworkTargets();
  let splitTimer = 0;
  let shufflePhase = 0;
  let curBlend = 0;
  let curLatNorm = 0;
  let curDepthNorm = 0;
  let curSpeedNorm = 0;

  const triggerSplitStep = (): void => {
    if (splitTimer < 0.08) {
      splitTimer = SPLIT_STEP_DURATION;
    }
  };

  const reset = (): void => {
    splitTimer = 0;
    shufflePhase = 0;
    curBlend = 0;
    curLatNorm = 0;
    curDepthNorm = 0;
    curSpeedNorm = 0;
    out.blend = 0;
    out.hipOffsetY = 0;
    out.hipYawY = 0;
    out.hipRollZ = 0;
    out.torsoLeanX = 0;
    out.hipLX = 0;
    out.kneeLX = 0;
    out.hipLZ = 0;
    out.hipRX = 0;
    out.kneeRX = 0;
    out.hipRZ = 0;
    out.counterArmPitch = 0;
    out.counterArmRoll = 0;
  };

  const update = ({ dt, time, vx, vz, active }: FootworkInput): FootworkTargets => {
    const safeDt = Math.max(0, Math.min(0.06, Number.isFinite(dt) ? dt : 0));
    const safeVx = Number.isFinite(vx) ? vx : 0;
    const safeVz = Number.isFinite(vz) ? vz : 0;

    curBlend = damp(curBlend, active ? 1 : 0, active ? 9 : 11, safeDt);
    if (!active && curBlend < 0.004) {
      reset();
      return out;
    }

    const latTarget = clamp(safeVx / 2.6, -1, 1);
    const depthTarget = clamp(safeVz / 2.2, -1, 1);
    const speedMag = Math.min(1, Math.hypot(safeVx, safeVz) / 2.6);

    curLatNorm = damp(curLatNorm, latTarget, 12, safeDt);
    curDepthNorm = damp(curDepthNorm, depthTarget, 10, safeDt);
    curSpeedNorm = damp(curSpeedNorm, speedMag, 10, safeDt);

    if (splitTimer > 0) {
      splitTimer = Math.max(0, splitTimer - safeDt);
    }

    // Normalized split-step envelope: quick upward pop then grounded knee-absorption bend
    let splitHop = 0;
    let splitKnee = 0;
    if (splitTimer > 0) {
      const p = 1 - splitTimer / SPLIT_STEP_DURATION; // 0..1
      if (p < 0.52) {
        splitHop = Math.sin((p / 0.52) * Math.PI) * 0.048;
      } else {
        const absorb = (p - 0.52) / 0.48;
        splitKnee = Math.sin(absorb * Math.PI) * 0.16;
      }
    }

    // Athletic shuffle cadence scaled by lateral movement speed
    shufflePhase += safeDt * (4.2 + curSpeedNorm * 8.4);
    const idlePulse = Math.sin(time * 5.2) * 0.004;
    const shuffleWave = Math.sin(shufflePhase);
    const shuffleBounce = Math.abs(Math.sin(shufflePhase)) * 0.02 * curSpeedNorm;

    const lungeAmt = clamp(Math.abs(curLatNorm) * 0.8 + Math.abs(curDepthNorm) * 0.35, 0, 1);
    const latSign = curLatNorm;

    // Clamped wide athletic stance + asymmetry toward travel direction
    const spreadExtra = (splitTimer > 0 ? 0.075 : 0) + lungeAmt * 0.095;
    const stepSwing = shuffleWave * 0.11 * curSpeedNorm;

    out.blend = curBlend;
    out.hipOffsetY = clamp(Math.max(0, idlePulse + shuffleBounce + splitHop), 0, MAX_FOOTWORK_HIP_BOUNCE) * curBlend;
    out.hipYawY = clamp(-latSign * 0.12 + shuffleWave * 0.04 * curSpeedNorm, -0.15, 0.15) * curBlend;
    out.hipRollZ = clamp(latSign * 0.075, -0.09, 0.09) * curBlend;
    out.torsoLeanX = clamp(0.03 + lungeAmt * 0.095 + splitKnee * 0.25, 0, 0.15) * curBlend;

    // Left / right leg offsets (keep feet planted cleanly via groundHipsAndFeet)
    out.hipLX = clamp(-splitKnee * 0.55 - stepSwing - Math.max(0, -latSign) * 0.08, -MAX_FOOTWORK_LUNGE_ANGLE, MAX_FOOTWORK_LUNGE_ANGLE) * curBlend;
    out.kneeLX = clamp(splitKnee + Math.max(0, -latSign) * 0.14 + Math.max(0, stepSwing) * 0.22, -0.05, 0.28) * curBlend;
    out.hipLZ = clamp(spreadExtra + Math.max(0, -latSign) * 0.06, -0.06, 0.22) * curBlend;

    out.hipRX = clamp(-splitKnee * 0.55 + stepSwing - Math.max(0, latSign) * 0.08, -MAX_FOOTWORK_LUNGE_ANGLE, MAX_FOOTWORK_LUNGE_ANGLE) * curBlend;
    out.kneeRX = clamp(splitKnee + Math.max(0, latSign) * 0.14 + Math.max(0, -stepSwing) * 0.22, -0.05, 0.28) * curBlend;
    out.hipRZ = clamp(-spreadExtra - Math.max(0, latSign) * 0.06, -0.22, 0.06) * curBlend;

    // Counterbalance left off-arm swings slightly opposite to lateral lunge
    out.counterArmPitch = clamp(latSign * 0.14 + shuffleWave * 0.08 * curSpeedNorm, -0.22, 0.22) * curBlend;
    out.counterArmRoll = clamp(-Math.abs(latSign) * 0.18 - splitHop * 1.4, -0.28, 0.08) * curBlend;

    return out;
  };

  return {
    targets: out,
    triggerSplitStep,
    reset,
    update,
  };
}
