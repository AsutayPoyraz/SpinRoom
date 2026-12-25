export type TouchControlMode = 'oto' | 'acik' | 'kapali';

export function detectTouchEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const maxTouch = typeof navigator !== 'undefined' ? navigator.maxTouchPoints > 0 : false;
  const hasTouchEvt = 'ontouchstart' in window;
  return Boolean(coarse || (maxTouch && (hasTouchEvt || window.innerWidth <= 1024)));
}

export function isTouchUiActive(mode: TouchControlMode | undefined, detectedTouch: boolean): boolean {
  if (mode === 'acik') return true;
  if (mode === 'kapali') return false;
  return detectedTouch;
}

export interface TouchPaddleDelta {
  ndcDx: number;
  ndcDy: number;
  velX: number;
  velY: number;
  ndcSpeed: number;
}

export function computeTouchPaddleDelta(
  dxPx: number,
  dyPx: number,
  viewportW: number,
  viewportH: number,
  sensitivityPercent = 100,
): TouchPaddleDelta {
  const scale = Math.max(0.5, Math.min(2.0, sensitivityPercent / 100));
  const sensX = Math.max(120, viewportW * 0.42) / scale;
  const sensY = Math.max(100, viewportH * 0.35) / scale;
  const ndcDx = (dxPx / sensX) * 2;
  const ndcDy = -(dyPx / sensY) * 2;
  const velX = ndcDx * 40;
  const velY = ndcDy * 40;
  return {
    ndcDx,
    ndcDy,
    velX,
    velY,
    ndcSpeed: Math.hypot(ndcDx, ndcDy),
  };
}

export function shouldTriggerSwipeHit(
  velX: number,
  velY: number,
  strokeMovePx: number,
): boolean {
  const velMag = Math.hypot(velX, velY);
  // Fast upward/diagonal flick or strong horizontal whip triggers swipe strike
  return strokeMovePx >= 18 && (velY >= 2.1 || velMag >= 4.2);
}

export interface VirtualJoystickVector {
  forward: number;
  strafe: number;
  normX: number;
  normY: number;
}

export function computeJoystickVector(
  dxPx: number,
  dyPx: number,
  maxRadiusPx: number,
  deadzone = 0.14,
): VirtualJoystickVector {
  const r = Math.max(12, maxRadiusPx);
  const dist = Math.hypot(dxPx, dyPx);
  if (dist < 0.001) {
    return { forward: 0, strafe: 0, normX: 0, normY: 0 };
  }
  const clamped = Math.min(1, dist / r);
  const ux = (dxPx / dist) * clamped;
  const uy = (dyPx / dist) * clamped;
  if (clamped < deadzone) {
    return { forward: 0, strafe: 0, normX: ux, normY: uy };
  }
  const mag = (clamped - deadzone) / (1 - deadzone);
  const strafe = (dxPx / dist) * mag;
  const forward = -(dyPx / dist) * mag;
  return {
    forward: Math.max(-1, Math.min(1, forward)),
    strafe: Math.max(-1, Math.min(1, strafe)),
    normX: ux,
    normY: uy,
  };
}
