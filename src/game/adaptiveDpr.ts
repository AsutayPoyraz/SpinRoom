export interface AdaptiveDprOptions {
  targetCap: number;
  minRatio?: number;
  enabled?: boolean;
  lowFpsThreshold?: number;
  recoverFpsThreshold?: number;
  dropDelaySec?: number;
  recoverDelaySec?: number;
  stepDown?: number;
  stepUp?: number;
}

export interface AdaptiveDprStepResult {
  changed: boolean;
  ratio: number;
  avgFps: number;
}

function roundRatio(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * FPS eşiklerine göre Three.js pixelRatio değerini kademeli ölçekleyen
 * saf performans kontrolcüsü (birim test edilebilir).
 */
export class AdaptiveDprController {
  private targetCap: number;
  private minRatio: number;
  private enabled: boolean;
  private currentRatio: number;

  private readonly lowFpsThreshold: number;
  private readonly recoverFpsThreshold: number;
  private readonly dropDelaySec: number;
  private readonly recoverDelaySec: number;
  private readonly stepDown: number;
  private readonly stepUp: number;

  private windowElapsed = 0;
  private windowFrames = 0;
  private lowDurationSec = 0;
  private goodDurationSec = 0;
  private lastFps = 60;

  constructor(options: AdaptiveDprOptions = { targetCap: 1.5 }) {
    this.targetCap = clamp(options.targetCap, 0.75, 2.5);
    this.minRatio = clamp(
      options.minRatio ?? (this.targetCap > 1 ? 1.0 : this.targetCap),
      0.75,
      this.targetCap,
    );
    this.enabled = options.enabled ?? true;
    this.currentRatio = roundRatio(this.targetCap);
    this.lowFpsThreshold = options.lowFpsThreshold ?? 45;
    this.recoverFpsThreshold = options.recoverFpsThreshold ?? 55;
    this.dropDelaySec = options.dropDelaySec ?? 3.5;
    this.recoverDelaySec = options.recoverDelaySec ?? 6.0;
    this.stepDown = options.stepDown ?? 0.25;
    this.stepUp = options.stepUp ?? 0.15;
  }

  public setTarget(targetCap: number, enabled: boolean, minRatio?: number): number {
    this.targetCap = clamp(targetCap, 0.75, 2.5);
    this.minRatio = clamp(
      minRatio ?? (this.targetCap > 1 ? 1.0 : this.targetCap),
      0.75,
      this.targetCap,
    );
    this.enabled = enabled;
    this.windowElapsed = 0;
    this.windowFrames = 0;
    this.lowDurationSec = 0;
    this.goodDurationSec = 0;
    this.currentRatio = roundRatio(
      this.enabled
        ? clamp(this.currentRatio, this.minRatio, this.targetCap)
        : this.targetCap,
    );
    if (!this.enabled) {
      this.currentRatio = roundRatio(this.targetCap);
    }
    return this.currentRatio;
  }

  public resetToTarget(): number {
    this.windowElapsed = 0;
    this.windowFrames = 0;
    this.lowDurationSec = 0;
    this.goodDurationSec = 0;
    this.currentRatio = roundRatio(this.targetCap);
    return this.currentRatio;
  }

  public recordFrame(rawDtSec: number): AdaptiveDprStepResult {
    if (!this.enabled || !Number.isFinite(rawDtSec) || rawDtSec <= 0 || rawDtSec > 0.25) {
      return { changed: false, ratio: this.currentRatio, avgFps: this.lastFps };
    }

    this.windowElapsed += rawDtSec;
    this.windowFrames += 1;

    if (this.windowElapsed < 1.0 - 1e-4) {
      return { changed: false, ratio: this.currentRatio, avgFps: this.lastFps };
    }

    const avgFps = this.windowFrames / this.windowElapsed;
    const elapsed = this.windowElapsed;
    this.lastFps = Math.round(avgFps);
    this.windowElapsed = 0;
    this.windowFrames = 0;

    let changed = false;

    if (avgFps < this.lowFpsThreshold) {
      this.lowDurationSec += elapsed;
      this.goodDurationSec = 0;
      if (this.lowDurationSec >= this.dropDelaySec) {
        this.lowDurationSec = 0;
        const next = roundRatio(Math.max(this.minRatio, this.currentRatio - this.stepDown));
        if (next < this.currentRatio) {
          this.currentRatio = next;
          changed = true;
        }
      }
    } else if (avgFps >= this.recoverFpsThreshold) {
      this.goodDurationSec += elapsed;
      this.lowDurationSec = 0;
      if (this.goodDurationSec >= this.recoverDelaySec) {
        this.goodDurationSec = 0;
        const next = roundRatio(Math.min(this.targetCap, this.currentRatio + this.stepUp));
        if (next > this.currentRatio) {
          this.currentRatio = next;
          changed = true;
        }
      }
    } else {
      this.lowDurationSec = Math.max(0, this.lowDurationSec - elapsed * 0.5);
      this.goodDurationSec = 0;
    }

    return {
      changed,
      ratio: this.currentRatio,
      avgFps: this.lastFps,
    };
  }

  public getState(): {
    ratio: number;
    targetCap: number;
    minRatio: number;
    enabled: boolean;
    lastFps: number;
  } {
    return {
      ratio: this.currentRatio,
      targetCap: this.targetCap,
      minRatio: this.minRatio,
      enabled: this.enabled,
      lastFps: this.lastFps,
    };
  }
}
