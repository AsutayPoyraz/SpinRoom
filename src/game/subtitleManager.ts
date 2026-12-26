export type SubtitlePriority = 'low' | 'normal' | 'high';

export interface SubtitleInput {
  speakerId?: string;
  speakerName: string;
  text: string;
  durationMs?: number;
  priority?: SubtitlePriority;
  /** Tekrarlayan olayları ayırt etmek veya debounce/throttle yapmak için isteğe bağlı kaynak etiketi */
  source?: string;
}

export interface ActiveSubtitle {
  id: number;
  speakerId: string;
  speakerName: string;
  text: string;
  priority: SubtitlePriority;
  createdAt: number;
  expiresAt: number;
  minUntil: number;
  maxUntil: number;
  voiceActive: boolean;
  source?: string;
}

export interface SubtitleClock {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
}

const DEFAULT_CLOCK: SubtitleClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle),
};

const PRIORITY_WEIGHT: Record<SubtitlePriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
};

export const SUBTITLE_MIN_DURATION_MS = 1600;
export const SUBTITLE_MAX_DURATION_MS = 6500;
export const SUBTITLE_MAX_VOICE_HOLD_MS = 8000;
export const SUBTITLE_VOICE_END_TAIL_MS = 380;

export function estimateSubtitleDurationMs(text: string): number {
  const cleanLen = text.trim().length;
  return Math.max(SUBTITLE_MIN_DURATION_MS, Math.min(SUBTITLE_MAX_DURATION_MS, cleanLen * 75 + 1200));
}

export class SubtitleManager {
  private clock: SubtitleClock;
  private enabled = true;
  private nextId = 1;
  private active: ActiveSubtitle | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private lastSourceTimestamps = new Map<string, number>();

  constructor(clock: SubtitleClock = DEFAULT_CLOCK) {
    this.clock = clock;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) {
      this.clear('disabled');
    }
  }

  public getSnapshot = (): ActiveSubtitle | null => {
    return this.active;
  };

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  private clearHideTimer(): void {
    if (this.hideTimer !== null) {
      this.clock.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  private scheduleHideAt(targetTimeMs: number, expectedId: number): void {
    this.clearHideTimer();
    const delay = Math.max(16, targetTimeMs - this.clock.now());
    this.hideTimer = this.clock.setTimeout(() => {
      this.hideTimer = null;
      if (this.active && this.active.id === expectedId) {
        this.active = null;
        this.notify();
      }
    }, delay);
  }

  public show(
    input: SubtitleInput,
    options?: { cooldownMs?: number },
  ): number | null {
    const text = input.text.replace(/\s+/g, ' ').trim();
    if (!this.enabled || !text) return null;

    const now = this.clock.now();
    const priority: SubtitlePriority = input.priority ?? 'normal';

    if (options?.cooldownMs && options.cooldownMs > 0 && input.source) {
      const last = this.lastSourceTimestamps.get(input.source) ?? -Infinity;
      if (now - last < options.cooldownMs) {
        return null;
      }
    }

    // Aktif ve henüz süresi dolmamış daha yüksek öncelikli bir altyazıyı ezme
    if (this.active && now < this.active.expiresAt) {
      if (PRIORITY_WEIGHT[this.active.priority] > PRIORITY_WEIGHT[priority]) {
        return null;
      }
    }

    const rawDuration =
      typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
        ? Math.max(900, Math.min(SUBTITLE_MAX_VOICE_HOLD_MS, input.durationMs))
        : estimateSubtitleDurationMs(text);

    if (input.source) {
      this.lastSourceTimestamps.set(input.source, now);
    }

    const id = this.nextId++;
    const speakerName = input.speakerName.trim() || 'Spiker';
    const speakerId = (input.speakerId ?? speakerName.toLowerCase()).trim();

    this.active = {
      id,
      speakerId,
      speakerName,
      text,
      priority,
      createdAt: now,
      expiresAt: now + rawDuration,
      minUntil: now + Math.min(rawDuration, SUBTITLE_MIN_DURATION_MS),
      maxUntil: now + SUBTITLE_MAX_VOICE_HOLD_MS,
      voiceActive: false,
      source: input.source,
    };

    this.scheduleHideAt(this.active.expiresAt, id);
    this.notify();
    return id;
  }

  public updateText(id: number | null, nextText: string): void {
    if (id === null || !this.active || this.active.id !== id) return;
    const clean = nextText.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    if (clean === this.active.text) return;

    const now = this.clock.now();
    const est = estimateSubtitleDurationMs(clean);
    const updatedExpires = this.active.voiceActive
      ? Math.max(this.active.expiresAt, Math.min(this.active.maxUntil, now + est))
      : Math.min(this.active.maxUntil, Math.max(this.active.minUntil, this.active.createdAt + est));

    this.active = {
      ...this.active,
      text: clean,
      expiresAt: updatedExpires,
    };
    this.scheduleHideAt(this.active.expiresAt, id);
    this.notify();
  }

  public markVoiceStarted(id: number | null, knownDurationSeconds?: number): void {
    if (id === null || !this.active || this.active.id !== id) return;
    const now = this.clock.now();
    const holdMs =
      typeof knownDurationSeconds === 'number' && Number.isFinite(knownDurationSeconds) && knownDurationSeconds > 0
        ? Math.max(SUBTITLE_MIN_DURATION_MS, Math.min(SUBTITLE_MAX_VOICE_HOLD_MS, knownDurationSeconds * 1000 + 450))
        : SUBTITLE_MAX_VOICE_HOLD_MS;

    const nextExpires = Math.max(this.active.expiresAt, Math.min(this.active.maxUntil, now + holdMs));
    this.active = {
      ...this.active,
      voiceActive: true,
      expiresAt: nextExpires,
    };
    this.scheduleHideAt(this.active.expiresAt, id);
    this.notify();
  }

  public markVoiceEnded(id: number | null): void {
    if (id === null || !this.active || this.active.id !== id) return;
    const now = this.clock.now();
    const closeAt = Math.min(
      this.active.maxUntil,
      Math.max(this.active.minUntil, now + SUBTITLE_VOICE_END_TAIL_MS),
    );
    this.active = {
      ...this.active,
      voiceActive: false,
      expiresAt: closeAt,
    };
    this.scheduleHideAt(closeAt, id);
    this.notify();
  }

  public clear(_reason?: string): void {
    this.clearHideTimer();
    if (this.active !== null) {
      this.active = null;
      this.notify();
    }
  }

  public resetCooldowns(): void {
    this.lastSourceTimestamps.clear();
  }

  public dispose(): void {
    this.clear('dispose');
    this.lastSourceTimestamps.clear();
    this.listeners.clear();
  }
}

export const subtitleManager = new SubtitleManager();
