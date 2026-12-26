export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type FloorSurface = 'parquet' | 'rug' | 'pier';

const PANNER_POOL_SIZE = 8;

/**
 * Lightweight zero-GC PannerNode pool + camera-synced AudioListener helper
 * for 3D spatialized table-tennis SFX, doors, ferry horns, and ambient cues.
 */
export class SpatialAudioRig {
  private readonly ctx: AudioContext;
  private readonly output: AudioNode;
  private readonly panners: PannerNode[] = [];
  private cursor = 0;

  constructor(ctx: AudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.output = output;

    for (let i = 0; i < PANNER_POOL_SIZE; i++) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 1.6;
      p.maxDistance = 42;
      p.rolloffFactor = 1.15;
      p.coneInnerAngle = 360;
      p.connect(this.output);
      this.panners.push(p);
    }
  }

  /** Syncs Web Audio listener position and orientation to the active Three.js camera. */
  public syncListener(pos: Vec3Like, forward: Vec3Like, up: Vec3Like): void {
    const l = this.ctx.listener;
    if (!l) return;
    const t = this.ctx.currentTime;
    if (l.positionX && l.forwardX && l.upX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.015);
      l.positionY.setTargetAtTime(pos.y, t, 0.015);
      l.positionZ.setTargetAtTime(pos.z, t, 0.015);
      l.forwardX.setTargetAtTime(forward.x, t, 0.015);
      l.forwardY.setTargetAtTime(forward.y, t, 0.015);
      l.forwardZ.setTargetAtTime(forward.z, t, 0.015);
      l.upX.setTargetAtTime(up.x, t, 0.015);
      l.upY.setTargetAtTime(up.y, t, 0.015);
      l.upZ.setTargetAtTime(up.z, t, 0.015);
    } else if (typeof l.setPosition === 'function' && typeof l.setOrientation === 'function') {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  /**
   * Acquires the next pooled PannerNode positioned at `worldPos`.
   * Falls back to `this.output` when no position is specified.
   */
  public acquireOutput(worldPos?: Vec3Like): AudioNode {
    if (!worldPos || this.panners.length === 0) return this.output;
    const panner = this.panners[this.cursor];
    this.cursor = (this.cursor + 1) % this.panners.length;
    const t = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(worldPos.x, t);
      panner.positionY.setValueAtTime(worldPos.y, t);
      panner.positionZ.setValueAtTime(worldPos.z, t);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(worldPos.x, worldPos.y, worldPos.z);
    }
    return panner;
  }

  public dispose(): void {
    for (const p of this.panners) {
      try {
        p.disconnect();
      } catch {
        // ignore already disconnected nodes
      }
    }
    this.panners.length = 0;
  }
}

/**
 * Classifies floor surface inside/outside the Bosphorus yalı living room
 * for procedural footsteps.
 */
export function detectFloorSurface(x: number, z: number): FloorSurface {
  // Outside the living room curtain walls (pier / terrace deck)
  if (x < -4.2 || z < -5.8) return 'pier';
  // Living room woven rug under coffee table & sofa
  if (x >= -0.35 && x <= 2.35 && z >= -5.35 && z <= -3.15) return 'rug';
  return 'parquet';
}
