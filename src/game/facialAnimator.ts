import type { GestureMood } from './seatedGesture.ts';

export type FacialExpressionState =
  | 'neutral'
  | 'question'
  | 'laugh'
  | 'excited'
  | 'frustrated'
  | 'agree'
  | 'thinking'
  | 'invite';

export interface FacialRigTargets {
  blinkAmount: number; // 0 = open, 1 = fully closed
  squintAmount: number; // 0 = open, 1 = happy squint
  browRaiseL: number; // meters-equivalent -1..+1
  browRaiseR: number; // -1..+1
  browTiltL: number; // radians, + = inner raised (sad/question), - = angry/frustrated
  browTiltR: number; // radians, mirrored for right brow
  gazeX: number; // clamped -1..+1
  gazeY: number; // clamped -1..+1
  mouthOpen: number; // 0..1 lip-sync + laugh
  mouthSmile: number; // -1 (frown) .. +1 (smile)
  mouthWidth: number; // 0.7..1.25 scale factor
}

export interface FacialAnimator {
  state: FacialRigTargets;
  update: (params: {
    dt: number;
    time: number;
    mood: GestureMood | FacialExpressionState;
    speaking: boolean;
    gazeTargetX?: number; // normalized -1..+1 relative to head forward
    gazeTargetY?: number; // normalized -1..+1
    voiceEnergy?: number; // optional 0..1 override
  }) => FacialRigTargets;
  resetSpeech: () => void;
  triggerReaction: (mood: FacialExpressionState, durationSec?: number) => void;
}

const EYE_DAMP = 12;
const EXPR_DAMP = 7.5;
const MOUTH_DAMP = 18;

function damp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Deterministic-ish pseudo-random seeded per character instance so blink phases never sync. */
function makeSeededRng(seed: number): () => number {
  let s = (Math.floor(seed * 9973) || 1337) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function getMoodTargets(mood: FacialExpressionState): {
  browRaiseL: number;
  browRaiseR: number;
  browTiltL: number;
  browTiltR: number;
  squint: number;
  smile: number;
  mouthOpenBase: number;
  mouthWidth: number;
} {
  switch (mood) {
    case 'question':
    case 'thinking':
      return {
        browRaiseL: 0.72,
        browRaiseR: mood === 'thinking' ? 0.12 : 0.65,
        browTiltL: 0.14,
        browTiltR: mood === 'thinking' ? -0.12 : -0.14,
        squint: 0.08,
        smile: 0.05,
        mouthOpenBase: 0.08,
        mouthWidth: 0.9,
      };
    case 'laugh':
      return {
        browRaiseL: 0.42,
        browRaiseR: 0.42,
        browTiltL: 0.08,
        browTiltR: -0.08,
        squint: 0.52,
        smile: 1.0,
        mouthOpenBase: 0.46,
        mouthWidth: 1.24,
      };
    case 'excited':
    case 'invite':
      return {
        browRaiseL: 0.58,
        browRaiseR: 0.58,
        browTiltL: 0.06,
        browTiltR: -0.06,
        squint: 0.28,
        smile: 0.84,
        mouthOpenBase: 0.24,
        mouthWidth: 1.16,
      };
    case 'frustrated':
      return {
        browRaiseL: -0.58,
        browRaiseR: -0.58,
        browTiltL: -0.34,
        browTiltR: 0.34,
        squint: 0.24,
        smile: -0.78,
        mouthOpenBase: 0.14,
        mouthWidth: 0.92,
      };
    case 'agree':
      return {
        browRaiseL: 0.18,
        browRaiseR: 0.18,
        browTiltL: 0.04,
        browTiltR: -0.04,
        squint: 0.14,
        smile: 0.42,
        mouthOpenBase: 0.0,
        mouthWidth: 1.05,
      };
    case 'neutral':
    default:
      return {
        browRaiseL: 0.0,
        browRaiseR: 0.0,
        browTiltL: 0.0,
        browTiltR: 0.0,
        squint: 0.0,
        smile: 0.12,
        mouthOpenBase: 0.0,
        mouthWidth: 1.0,
      };
  }
}

/**
 * Lightweight zero-GC facial animation state machine supporting:
 * - independent blinking (3–6s interval + occasional double blink)
 * - damped & clamped eye gaze tracking
 * - mood-linked brows, squint, and mouth curve
 * - subtitle/audio-synced lip-sync with instant clean reset
 */
export function createFacialAnimator(phaseSeed = 1): FacialAnimator {
  const rng = makeSeededRng(phaseSeed);

  const state: FacialRigTargets = {
    blinkAmount: 0,
    squintAmount: 0,
    browRaiseL: 0,
    browRaiseR: 0,
    browTiltL: 0,
    browTiltR: 0,
    gazeX: 0,
    gazeY: 0,
    mouthOpen: 0,
    mouthSmile: 0.12,
    mouthWidth: 1.0,
  };

  let nextBlinkIn = 1.6 + rng() * 3.8; // staggered initial phase
  let blinkPhase = -1; // >= 0 while active blink
  let blinkDuration = 0.15;
  let queuedDoubleBlink = false;

  let reactionMood: FacialExpressionState | null = null;
  let reactionRemaining = 0;

  const resetSpeech = () => {
    state.mouthOpen = 0;
  };

  const triggerReaction = (mood: FacialExpressionState, durationSec = 1.8) => {
    reactionMood = mood;
    reactionRemaining = Math.max(0.25, durationSec);
  };

  const update: FacialAnimator['update'] = ({
    dt,
    time,
    mood,
    speaking,
    gazeTargetX = 0,
    gazeTargetY = 0,
    voiceEnergy,
  }) => {
    const safeDt = clamp(dt, 0, 0.08);

    // Optional timed reaction override (e.g., conceded point / smash / rally win)
    let activeMood: FacialExpressionState = mood;
    if (reactionMood && reactionRemaining > 0) {
      reactionRemaining -= safeDt;
      activeMood = reactionMood;
      if (reactionRemaining <= 0) {
        reactionMood = null;
        reactionRemaining = 0;
      }
    }

    // Blink scheduler (3–6s intervals, ~22% chance of natural double-blink)
    if (blinkPhase < 0) {
      nextBlinkIn -= safeDt;
      if (nextBlinkIn <= 0) {
        blinkPhase = 0;
        blinkDuration = 0.14 + rng() * 0.05;
        queuedDoubleBlink = rng() < 0.22;
      }
    } else {
      blinkPhase += safeDt / blinkDuration;
      if (blinkPhase >= 1) {
        blinkPhase = -1;
        if (queuedDoubleBlink) {
          queuedDoubleBlink = false;
          nextBlinkIn = 0.09 + rng() * 0.07;
        } else {
          nextBlinkIn = 3.0 + rng() * 3.0;
        }
      }
    }

    const blinkCurve =
      blinkPhase >= 0
        ? Math.sin(clamp(blinkPhase, 0, 1) * Math.PI)
        : 0;
    state.blinkAmount = blinkCurve;

    // Clamped, softly damped gaze tracking
    const tgtGX = clamp(gazeTargetX, -1, 1);
    const tgtGY = clamp(gazeTargetY, -1, 1);
    state.gazeX = damp(state.gazeX, tgtGX, EYE_DAMP, safeDt);
    state.gazeY = damp(state.gazeY, tgtGY, EYE_DAMP, safeDt);

    // Mood targets
    const m = getMoodTargets(activeMood);
    state.browRaiseL = damp(state.browRaiseL, m.browRaiseL, EXPR_DAMP, safeDt);
    state.browRaiseR = damp(state.browRaiseR, m.browRaiseR, EXPR_DAMP, safeDt);
    state.browTiltL = damp(state.browTiltL, m.browTiltL, EXPR_DAMP, safeDt);
    state.browTiltR = damp(state.browTiltR, m.browTiltR, EXPR_DAMP, safeDt);
    state.squintAmount = damp(state.squintAmount, m.squint, EXPR_DAMP, safeDt);
    state.mouthSmile = damp(state.mouthSmile, m.smile, EXPR_DAMP, safeDt);
    state.mouthWidth = damp(state.mouthWidth, m.mouthWidth, EXPR_DAMP, safeDt);

    // Lip-sync driven by speech rhythm or optional voice energy
    let targetOpen = m.mouthOpenBase;
    if (speaking) {
      const syllable =
        voiceEnergy !== undefined
          ? clamp(voiceEnergy, 0, 1)
          : Math.abs(Math.sin(time * 13.8)) * 0.5 +
            Math.abs(Math.sin(time * 8.1 + 0.7)) * 0.35 +
            Math.abs(Math.sin(time * 19.4)) * 0.15;
      targetOpen = Math.max(targetOpen, 0.18 + syllable * 0.78);
    } else if (m.mouthOpenBase <= 0.02) {
      targetOpen = 0;
    }

    // Snap closed faster when speech ends for crisp Skip/stop cleanup
    const mouthLambda = speaking ? MOUTH_DAMP : 22;
    state.mouthOpen = damp(state.mouthOpen, targetOpen, mouthLambda, safeDt);
    if (!speaking && m.mouthOpenBase <= 0.02 && state.mouthOpen < 0.015) {
      state.mouthOpen = 0;
    }

    return state;
  };

  return { state, update, resetSpeech, triggerReaction };
}
