export interface ReplayFrame {
  t: number;
  bx: number;
  by: number;
  bz: number;
  kmh: number;
  spinX: number;
  spinZ: number;
  prx: number;
  pry: number;
  prz: number;
  pRotX: number;
  pRotY: number;
  pRotZ: number;
  ox: number;
  oz: number;
  oHipY?: number;
  oLeanX?: number;
  oSpineX?: number;
  oSpineY?: number;
  oChestX?: number;
  oChestY?: number;
  oProZ?: number;
  oShX?: number;
  oShY?: number;
  oShZ?: number;
  oElX?: number;
  oElY?: number;
  oWrX?: number;
  oWrY?: number;
  oWrZ?: number;
  oIkActive?: number;
}

export interface ReplayClipMeta {
  triggerReason: 'smash' | 'long_rally' | 'match_point' | 'manual';
  peakKmh: number;
  rallyLen: number;
  durationSec: number;
}

export interface ReplayHudSnapshot {
  active: boolean;
  reasonLabel: string;
  progress: number; // 0..1
  currentKmh: number;
  peakKmh: number;
  recording: boolean;
  hasClip: boolean;
  recordError?: string;
}

export const REPLAY_MAX_FRAMES = 300; // ~5s at 60Hz
export const REPLAY_SLOWMO_SCALE = 0.3;

export const REPLAY_REASON_LABELS: Record<ReplayClipMeta['triggerReason'], string> = {
  smash: 'Smaç Tekrarı (100+ km/s)',
  long_rally: 'Uzun Ralli Tekrarı (10+ Vuruş)',
  match_point: 'Maç Sayısı Tekrarı',
  manual: 'Son Sayı Tekrarı',
};

function makeEmptyFrame(): ReplayFrame {
  return {
    t: 0,
    bx: 0,
    by: 1,
    bz: 0,
    kmh: 0,
    spinX: 0,
    spinZ: 0,
    prx: 0,
    pry: 1,
    prz: 1.5,
    pRotX: 0,
    pRotY: 0,
    pRotZ: 0,
    ox: 0,
    oz: -1.8,
    oHipY: 0,
    oLeanX: 0,
    oSpineX: 0.11,
    oSpineY: 0,
    oChestX: 0.1,
    oChestY: 0,
    oProZ: 0,
    oShX: -0.46,
    oShY: -0.2,
    oShZ: 0.36,
    oElX: -1.18,
    oElY: 0.28,
    oWrX: 0,
    oWrY: 0,
    oWrZ: 0,
    oIkActive: 0,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Fixed-size, zero-GC ring buffer storing the last ~5 seconds of gameplay for slow-mo instant replay.
 */
export class ReplayRingBuffer {
  private readonly capacity: number;
  private readonly pool: ReplayFrame[];
  private head = 0;
  private count = 0;
  private clipFrames: ReplayFrame[];
  private clipCount = 0;
  private clipMeta: ReplayClipMeta = {
    triggerReason: 'manual',
    peakKmh: 0,
    rallyLen: 0,
    durationSec: 0,
  };

  constructor(capacity = REPLAY_MAX_FRAMES) {
    this.capacity = Math.max(30, capacity);
    this.pool = Array.from({ length: this.capacity }, makeEmptyFrame);
    this.clipFrames = Array.from({ length: this.capacity }, makeEmptyFrame);
  }

  public clear(): void {
    this.head = 0;
    this.count = 0;
  }

  public clearClip(): void {
    this.clipCount = 0;
  }

  public hasClip(): boolean {
    return this.clipCount >= 10;
  }

  public getMeta(): ReplayClipMeta {
    return this.clipMeta;
  }

  public getFrameCount(): number {
    return this.count;
  }

  public push(
    t: number,
    bx: number,
    by: number,
    bz: number,
    kmh: number,
    spinX: number,
    spinZ: number,
    prx: number,
    pry: number,
    prz: number,
    pRotX: number,
    pRotY: number,
    pRotZ: number,
    ox: number,
    oz: number,
    oHipY = 0,
    oLeanX = 0,
    oSpineX = 0.11,
    oSpineY = 0,
    oChestX = 0.1,
    oChestY = 0,
    oProZ = 0,
    oShX = -0.46,
    oShY = -0.2,
    oShZ = 0.36,
    oElX = -1.18,
    oElY = 0.28,
    oWrX = 0,
    oWrY = 0,
    oWrZ = 0,
    oIkActive = 0,
  ): void {
    const f = this.pool[this.head];
    f.t = t;
    f.bx = bx;
    f.by = by;
    f.bz = bz;
    f.kmh = kmh;
    f.spinX = spinX;
    f.spinZ = spinZ;
    f.prx = prx;
    f.pry = pry;
    f.prz = prz;
    f.pRotX = pRotX;
    f.pRotY = pRotY;
    f.pRotZ = pRotZ;
    f.ox = ox;
    f.oz = oz;
    f.oHipY = oHipY;
    f.oLeanX = oLeanX;
    f.oSpineX = oSpineX;
    f.oSpineY = oSpineY;
    f.oChestX = oChestX;
    f.oChestY = oChestY;
    f.oProZ = oProZ;
    f.oShX = oShX;
    f.oShY = oShY;
    f.oShZ = oShZ;
    f.oElX = oElX;
    f.oElY = oElY;
    f.oWrX = oWrX;
    f.oWrY = oWrY;
    f.oWrZ = oWrZ;
    f.oIkActive = oIkActive;

    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  /** Copies current chronological ring buffer into reusable clip slot without allocating. */
  public captureClip(
    triggerReason: ReplayClipMeta['triggerReason'],
    peakKmh: number,
    rallyLen: number,
  ): boolean {
    if (this.count < 10) return false;
    const startIdx = this.count < this.capacity ? 0 : this.head;
    for (let i = 0; i < this.count; i++) {
      const src = this.pool[(startIdx + i) % this.capacity];
      const dst = this.clipFrames[i];
      dst.t = src.t;
      dst.bx = src.bx;
      dst.by = src.by;
      dst.bz = src.bz;
      dst.kmh = src.kmh;
      dst.spinX = src.spinX;
      dst.spinZ = src.spinZ;
      dst.prx = src.prx;
      dst.pry = src.pry;
      dst.prz = src.prz;
      dst.pRotX = src.pRotX;
      dst.pRotY = src.pRotY;
      dst.pRotZ = src.pRotZ;
      dst.ox = src.ox;
      dst.oz = src.oz;
      dst.oHipY = src.oHipY ?? 0;
      dst.oLeanX = src.oLeanX ?? 0;
      dst.oSpineX = src.oSpineX ?? 0.11;
      dst.oSpineY = src.oSpineY ?? 0;
      dst.oChestX = src.oChestX ?? 0.1;
      dst.oChestY = src.oChestY ?? 0;
      dst.oProZ = src.oProZ ?? 0;
      dst.oShX = src.oShX ?? -0.46;
      dst.oShY = src.oShY ?? -0.2;
      dst.oShZ = src.oShZ ?? 0.36;
      dst.oElX = src.oElX ?? -1.18;
      dst.oElY = src.oElY ?? 0.28;
      dst.oWrX = src.oWrX ?? 0;
      dst.oWrY = src.oWrY ?? 0;
      dst.oWrZ = src.oWrZ ?? 0;
      dst.oIkActive = src.oIkActive ?? 0;
    }
    this.clipCount = this.count;
    const firstT = this.clipFrames[0].t;
    const lastT = this.clipFrames[this.clipCount - 1].t;
    const durationSec = Math.max(0.2, Math.min(6, lastT - firstT));
    this.clipMeta = {
      triggerReason,
      peakKmh: Math.round(peakKmh),
      rallyLen,
      durationSec,
    };
    return true;
  }

  /** Writes interpolated frame at normalized progress (0..1) into `out`. */
  public sample(progress: number, out: ReplayFrame): boolean {
    if (this.clipCount === 0) return false;
    const p = Math.max(0, Math.min(1, progress));
    const exactIdx = p * (this.clipCount - 1);
    const i0 = Math.floor(exactIdx);
    const i1 = Math.min(this.clipCount - 1, i0 + 1);
    const alpha = exactIdx - i0;
    const a = this.clipFrames[i0];
    const b = this.clipFrames[i1];

    out.t = lerp(a.t, b.t, alpha);
    out.bx = lerp(a.bx, b.bx, alpha);
    out.by = lerp(a.by, b.by, alpha);
    out.bz = lerp(a.bz, b.bz, alpha);
    out.kmh = Math.round(lerp(a.kmh, b.kmh, alpha));
    out.spinX = lerp(a.spinX, b.spinX, alpha);
    out.spinZ = lerp(a.spinZ, b.spinZ, alpha);
    out.prx = lerp(a.prx, b.prx, alpha);
    out.pry = lerp(a.pry, b.pry, alpha);
    out.prz = lerp(a.prz, b.prz, alpha);
    out.pRotX = lerp(a.pRotX, b.pRotX, alpha);
    out.pRotY = lerp(a.pRotY, b.pRotY, alpha);
    out.pRotZ = lerp(a.pRotZ, b.pRotZ, alpha);
    out.ox = lerp(a.ox, b.ox, alpha);
    out.oz = lerp(a.oz, b.oz, alpha);
    out.oHipY = lerp(a.oHipY ?? 0, b.oHipY ?? 0, alpha);
    out.oLeanX = lerp(a.oLeanX ?? 0, b.oLeanX ?? 0, alpha);
    out.oSpineX = lerp(a.oSpineX ?? 0.11, b.oSpineX ?? 0.11, alpha);
    out.oSpineY = lerp(a.oSpineY ?? 0, b.oSpineY ?? 0, alpha);
    out.oChestX = lerp(a.oChestX ?? 0.1, b.oChestX ?? 0.1, alpha);
    out.oChestY = lerp(a.oChestY ?? 0, b.oChestY ?? 0, alpha);
    out.oProZ = lerp(a.oProZ ?? 0, b.oProZ ?? 0, alpha);
    out.oShX = lerp(a.oShX ?? -0.46, b.oShX ?? -0.46, alpha);
    out.oShY = lerp(a.oShY ?? -0.2, b.oShY ?? -0.2, alpha);
    out.oShZ = lerp(a.oShZ ?? 0.36, b.oShZ ?? 0.36, alpha);
    out.oElX = lerp(a.oElX ?? -1.18, b.oElX ?? -1.18, alpha);
    out.oElY = lerp(a.oElY ?? 0.28, b.oElY ?? 0.28, alpha);
    out.oWrX = lerp(a.oWrX ?? 0, b.oWrX ?? 0, alpha);
    out.oWrY = lerp(a.oWrY ?? 0, b.oWrY ?? 0, alpha);
    out.oWrZ = lerp(a.oWrZ ?? 0, b.oWrZ ?? 0, alpha);
    out.oIkActive = lerp(a.oIkActive ?? 0, b.oIkActive ?? 0, alpha);
    return true;
  }
}

export function shouldAutoTriggerReplay(
  peakRallyKmh: number,
  rallyLen: number,
  isMatchPointEnd: boolean,
): ReplayClipMeta['triggerReason'] | null {
  if (isMatchPointEnd) return 'match_point';
  if (peakRallyKmh >= 100) return 'smash';
  if (rallyLen >= 10) return 'long_rally';
  return null;
}
