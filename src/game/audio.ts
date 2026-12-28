/**
 * Physical-acoustic Table Tennis audio & natural Turkish voice manager.
 *
 * Speech Priority & 3-Mode Selector (`konusma_modu`):
 *  - 'auto_tts'      : Uploaded IndexedDB clips -> /audio/voices/{id}/ -> Turkish Web Speech TTS
 *  - 'uploaded_only' : Uploaded IndexedDB clips -> /audio/voices/{id}/ (TTS silenced; subtitles shown)
 *  - 'subtitle_only' : All speech audio silenced (subtitles shown)
 */

import {
  clearOpponentStoredVoices,
  deleteStoredSfx,
  deleteStoredVoiceClip,
  getAllStoredSfx,
  getStoredVoiceClips,
  saveStoredSfx,
  saveStoredVoiceClip,
  updateStoredVoiceSubtitle,
  type StoredVoiceClip,
} from './storageDb';
import { fetchAsset, optionalAssetExists, reportAssetError } from './assetErrors';
import type { CustomSfxKey, CustomVoiceMeta, SpeechMode } from './types';
import { OPPONENT_EXTRA_LINES } from './data';
import { resolveFolderClipSubtitle } from './speechLines';
import { SpatialAudioRig, type FloorSurface, type Vec3Like } from './spatialAudio';

export interface VoiceOptionInfo {
  uri: string;
  name: string;
  lang: string;
  isTurkish: boolean;
  score: number;
}

export interface SpeechCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  /** Gerçekte seslendirilen metin sonradan değişirse (yedek yola düşme) */
  onText?: (text: string) => void;
  /** Ses klibinin saniye cinsinden süresi */
  onDuration?: (seconds: number) => void;
}

export function shouldCancelSpeechSynthesis(state: {
  hasActiveUtterance: boolean;
  speaking: boolean;
  pending: boolean;
}): boolean {
  return state.hasActiveUtterance || state.speaking || state.pending;
}

interface LoadedVoiceEntry {
  meta: CustomVoiceMeta;
  blob: Blob;
  buffer: AudioBuffer | null;
}

const VOICE_PROFILES: Record<string, { pitch: number; rate: number; volume: number; voiceSlot: number }> = {
  can: { pitch: 1.22, rate: 1.14, volume: 0.95, voiceSlot: 0 },
  deniz: { pitch: 1.0, rate: 0.96, volume: 0.88, voiceSlot: 1 },
  kerem: { pitch: 0.74, rate: 0.88, volume: 1.0, voiceSlot: 2 },
  player: { pitch: 1.04, rate: 1.02, volume: 0.92, voiceSlot: 3 },
  spiker: { pitch: 0.95, rate: 1.03, volume: 0.9, voiceSlot: 1 },
  turnuva: { pitch: 0.96, rate: 1.0, volume: 0.92, voiceSlot: 1 },
};

const NATURAL_VOICE_KEYWORDS = ['natural', 'neural', 'online', 'google', 'microsoft', 'emel', 'ahmet'];

function scoreVoice(v: SpeechSynthesisVoice): number {
  const lang = (v.lang || '').toLowerCase();
  const name = (v.name || '').toLowerCase();
  let score = 0;
  if (lang === 'tr-tr') score += 100;
  else if (lang.startsWith('tr')) score += 80;
  else if (name.includes('turkish') || name.includes('türkçe')) score += 70;
  else return -1;

  for (let i = 0; i < NATURAL_VOICE_KEYWORDS.length; i++) {
    if (name.includes(NATURAL_VOICE_KEYWORDS[i])) {
      score += 30 - i * 2;
    }
  }
  if (!v.localService) score += 6;
  return score;
}

const audioFileExists = (url: string) => optionalAssetExists('audio', 'ses', url);

function makeClipId(): string {
  return `vc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function guessSubtitleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.(mp3|wav|ogg|m4a)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

export class TableTennisAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private sfxEnabled = true;
  private masterVolume = 0.85;
  private sfxVolume = 1.0;
  private voiceEnabled = true;
  private speechMode: SpeechMode = 'auto_tts';
  private preferredVoiceURI = '';

  private sfxBuffers: Partial<Record<CustomSfxKey, AudioBuffer>> = {};
  private customSfxBlobs = new Map<CustomSfxKey, { name: string; blob: Blob }>();
  private folderVoiceBuffers = new Map<string, AudioBuffer[]>();
  private customVoiceEntries = new Map<string, LoadedVoiceEntry[]>();
  private lastVoiceIdx = new Map<string, number>();
  private assetsPreloaded = false;
  private persistedLoaded = false;
  private pendingDecodePromise: Promise<void> | null = null;
  private speechRequestSeq = 0;

  private cachedVoices: SpeechSynthesisVoice[] = [];
  private speechTimers = new Set<number>();
  private sfxTimers = new Set<number>();
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private speechUnlocked = false;
  private pendingSynthCancelTimer: number | null = null;
  private pendingSpeechWarmupTimer: number | null = null;
  private onVoicesListeners = new Set<(voices: VoiceOptionInfo[]) => void>();
  private onClipsListeners = new Set<() => void>();
  private boundVoicesChanged: (() => void) | null = null;

  private scheduleSpeechTimer(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.speechTimers.delete(id);
      fn();
    }, ms);
    this.speechTimers.add(id);
    return id;
  }

  private scheduleSfxTimer(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.sfxTimers.delete(id);
      fn();
    }, ms);
    this.sfxTimers.add(id);
    return id;
  }

  private clearSpeechTimers(): void {
    this.speechTimers.forEach((id) => window.clearTimeout(id));
    this.speechTimers.clear();
  }

  private clearSfxTimers(): void {
    this.sfxTimers.forEach((id) => window.clearTimeout(id));
    this.sfxTimers.clear();
  }

  constructor() {
    this.initSpeechVoicesListener();
  }

  private initSpeechVoicesListener(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const refresh = () => {
      try {
        const list = synth.getVoices();
        if (list && list.length > 0) {
          this.cachedVoices = list;
          const formatted = this.getAvailableVoices();
          this.onVoicesListeners.forEach((cb) => cb(formatted));
        }
      } catch {
        // ignore browser quirks
      }
    };
    refresh();
    this.boundVoicesChanged = refresh;
    synth.addEventListener?.('voiceschanged', refresh);
    if ('onvoiceschanged' in synth && !synth.onvoiceschanged) {
      synth.onvoiceschanged = refresh;
    }
  }

  public subscribeVoices(cb: (voices: VoiceOptionInfo[]) => void): () => void {
    this.onVoicesListeners.add(cb);
    cb(this.getAvailableVoices());
    return () => {
      this.onVoicesListeners.delete(cb);
    };
  }

  public subscribeClipChanges(cb: () => void): () => void {
    this.onClipsListeners.add(cb);
    return () => {
      this.onClipsListeners.delete(cb);
    };
  }

  private notifyClipsChanged(): void {
    this.onClipsListeners.forEach((cb) => cb());
  }

  public async loadPersistedAssets(): Promise<void> {
    if (this.persistedLoaded) return;
    this.persistedLoaded = true;

    // Restore persisted voice clips from IndexedDB (decode buffers lazily or now if ctx exists)
    const clips = await getStoredVoiceClips();
    for (const c of clips) {
      const list = this.customVoiceEntries.get(c.opponentId) ?? [];
      list.push({
        meta: {
          id: c.id,
          opponentId: c.opponentId,
          fileName: c.fileName,
          subtitle: c.subtitle,
          duration: c.duration,
          createdAt: c.createdAt,
        },
        blob: c.blob,
        buffer: null,
      });
      this.customVoiceEntries.set(c.opponentId, list);
    }

    // Restore persisted custom SFX
    const sfxList = await getAllStoredSfx();
    for (const s of sfxList) {
      this.customSfxBlobs.set(s.key, { name: s.fileName, blob: s.blob });
    }

    this.notifyClipsChanged();
  }

  public getAvailableVoices(): VoiceOptionInfo[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    if (this.cachedVoices.length === 0) {
      try {
        this.cachedVoices = window.speechSynthesis.getVoices() || [];
      } catch {
        this.cachedVoices = [];
      }
    }
    const items: VoiceOptionInfo[] = this.cachedVoices.map((v) => {
      const s = scoreVoice(v);
      return {
        uri: v.voiceURI,
        name: v.name,
        lang: v.lang,
        isTurkish: s >= 0,
        score: s,
      };
    });
    items.sort((a, b) => {
      if (a.isTurkish !== b.isTurkish) return a.isTurkish ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name, 'tr');
    });
    return items;
  }

  private pickBestTurkishVoice(slot = 0): SpeechSynthesisVoice | null {
    if (this.cachedVoices.length === 0 && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        this.cachedVoices = window.speechSynthesis.getVoices() || [];
      } catch {
        this.cachedVoices = [];
      }
    }
    if (this.cachedVoices.length === 0) return null;

    if (this.preferredVoiceURI) {
      const explicit = this.cachedVoices.find((v) => v.voiceURI === this.preferredVoiceURI);
      if (explicit) return explicit;
    }

    // Birden fazla Türkçe ses varsa karakterlere sırayla dağıt
    const turkish = this.cachedVoices
      .filter((v) => v.lang.toLowerCase().startsWith('tr'))
      .sort((a, b) => scoreVoice(b) - scoreVoice(a));
    if (turkish.length > 0) return turkish[slot % turkish.length];

    let best: SpeechSynthesisVoice | null = null;
    let bestScore = -1;
    for (const v of this.cachedVoices) {
      const sc = scoreVoice(v);
      if (sc > bestScore) {
        bestScore = sc;
        best = v;
      }
    }
    return best;
  }

  public setEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.masterVolume : 0, this.ctx.currentTime, 0.015);
    }
    if (!enabled) {
      this.stopSpeech();
      this.stopOutdoorAmbience();
      this.stopBosphorusAmbience();
    } else {
      if (this.outdoorAmbienceWant) this.setOutdoorAmbience(true);
      if (this.bosphorusAmbienceWant) this.setBosphorusAmbience(true, this.bosphorusOpenFactor);
    }
  }

  public setMasterVolume(vol01: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 0.85));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.sfxEnabled ? this.masterVolume : 0,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  public setSfxVolume(vol01: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 1.0));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) this.stopSpeech();
  }

  public setSpeechMode(mode: SpeechMode): void {
    this.speechMode = mode;
    if (mode === 'subtitle_only') this.stopSpeech();
  }

  public setPreferredVoiceURI(uri: string): void {
    this.preferredVoiceURI = uri;
  }

  public getCustomVoiceCount(opponentId: string): number {
    return (this.customVoiceEntries.get(opponentId) ?? []).length;
  }

  public getVoiceClipsMeta(opponentId: 'can' | 'deniz' | 'kerem'): CustomVoiceMeta[] {
    return (this.customVoiceEntries.get(opponentId) ?? []).map((e) => ({ ...e.meta }));
  }

  public getCustomSfxNames(): Record<CustomSfxKey, string> {
    return {
      table_hit: this.customSfxBlobs.get('table_hit')?.name ?? '',
      paddle_hit: this.customSfxBlobs.get('paddle_hit')?.name ?? '',
      net_hit: this.customSfxBlobs.get('net_hit')?.name ?? '',
      floor_bounce: this.customSfxBlobs.get('floor_bounce')?.name ?? '',
    };
  }

  public async setCustomSfx(key: CustomSfxKey, file: File): Promise<boolean> {
    this.unlock();
    if (!this.ctx) return false;
    try {
      const ab = await file.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(ab.slice(0));
      const saved = await saveStoredSfx({ key, fileName: file.name, blob: file, updatedAt: Date.now() });
      if (!saved) {
        reportAssetError('audio', 'ses', file.name, 'IndexedDB kaydı başarısız');
        return false;
      }
      this.sfxBuffers[key] = decoded;
      this.customSfxBlobs.set(key, { name: file.name, blob: file });
      this.notifyClipsChanged();
      return true;
    } catch (e) {
      reportAssetError('audio', 'ses', file.name, e);
      return false;
    }
  }

  public async clearCustomSfx(key: CustomSfxKey): Promise<void> {
    delete this.sfxBuffers[key];
    this.customSfxBlobs.delete(key);
    await deleteStoredSfx(key);
    this.notifyClipsChanged();
  }

  public async clearCustomVoices(opponentId: 'can' | 'deniz' | 'kerem'): Promise<void> {
    this.customVoiceEntries.delete(opponentId);
    await clearOpponentStoredVoices(opponentId);
    this.notifyClipsChanged();
  }

  public async deleteVoiceClip(opponentId: 'can' | 'deniz' | 'kerem', clipId: string): Promise<void> {
    const existing = this.customVoiceEntries.get(opponentId) ?? [];
    this.customVoiceEntries.set(
      opponentId,
      existing.filter((e) => e.meta.id !== clipId),
    );
    await deleteStoredVoiceClip(clipId);
    this.notifyClipsChanged();
  }

  public async updateVoiceClipSubtitle(
    opponentId: 'can' | 'deniz' | 'kerem',
    clipId: string,
    subtitle: string,
  ): Promise<void> {
    const existing = this.customVoiceEntries.get(opponentId) ?? [];
    const target = existing.find((e) => e.meta.id === clipId);
    if (target) {
      target.meta.subtitle = subtitle;
    }
    await updateStoredVoiceSubtitle(clipId, subtitle);
    this.notifyClipsChanged();
  }

  /**
   * Decodes user-selected .mp3/.wav/.ogg voice files, stores them in IndexedDB,
   * and registers them in the Priority 1 voice pool.
   */
  public async addCustomVoiceFiles(
    opponentId: 'can' | 'deniz' | 'kerem',
    files: FileList | File[],
  ): Promise<number> {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return 0;

    const existing = [...(this.customVoiceEntries.get(opponentId) ?? [])];
    let added = 0;
    const arrFiles = Array.from(files);

    for (const f of arrFiles) {
      try {
        const ab = await f.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        const record: StoredVoiceClip = {
          id: makeClipId(),
          opponentId,
          fileName: f.name,
          subtitle: guessSubtitleFromFileName(f.name) || 'Özel replik',
          duration: decoded.duration,
          blob: f,
          createdAt: Date.now() + added,
        };
        const saved = await saveStoredVoiceClip(record);
        if (!saved) {
          reportAssetError('audio', 'ses', f.name, 'IndexedDB kaydı başarısız');
          continue;
        }
        existing.push({
          meta: {
            id: record.id,
            opponentId: record.opponentId,
            fileName: record.fileName,
            subtitle: record.subtitle,
            duration: record.duration,
            createdAt: record.createdAt,
          },
          blob: f,
          buffer: decoded,
        });
        added++;
      } catch (e) {
        reportAssetError('audio', 'ses', f.name, e);
      }
    }
    if (added > 0) {
      this.customVoiceEntries.set(opponentId, existing);
      this.notifyClipsChanged();
    }
    return added;
  }

  private async ensureEntryDecoded(entry: LoadedVoiceEntry): Promise<AudioBuffer | null> {
    if (entry.buffer) return entry.buffer;
    if (!this.ctx) return null;
    try {
      const ab = await entry.blob.arrayBuffer();
      entry.buffer = await this.ctx.decodeAudioData(ab);
      entry.meta.duration = entry.buffer.duration;
      return entry.buffer;
    } catch (e) {
      reportAssetError('audio', 'ses', entry.meta.fileName, e);
      return null;
    }
  }

  private decodePendingPersistedBuffers(): Promise<void> {
    if (!this.ctx) return Promise.resolve();
    if (this.pendingDecodePromise) return this.pendingDecodePromise;
    this.pendingDecodePromise = (async () => {
      for (const [, list] of this.customVoiceEntries) {
        for (const entry of list) {
          if (!this.ctx) return;
          if (!entry.buffer) {
            await this.ensureEntryDecoded(entry);
          }
        }
      }
      for (const [key, item] of this.customSfxBlobs) {
        if (!this.ctx) return;
        if (!this.sfxBuffers[key]) {
          try {
            const ab = await item.blob.arrayBuffer();
            this.sfxBuffers[key] = await this.ctx.decodeAudioData(ab);
          } catch (e) {
            reportAssetError('audio', 'ses', item.name, e);
          }
        }
      }
    })().finally(() => {
      this.pendingDecodePromise = null;
    });
    return this.pendingDecodePromise;
  }

  public async previewVoiceClip(
    opponentId: 'can' | 'deniz' | 'kerem',
    clipId: string,
    callbacks: SpeechCallbacks = {},
  ): Promise<boolean> {
    this.unlock();
    const list = this.customVoiceEntries.get(opponentId) ?? [];
    const entry = list.find((e) => e.meta.id === clipId);
    if (!entry || !this.ctx) return false;
    this.stopSpeech();
    const reqSeq = this.speechRequestSeq;
    const buf = await this.ensureEntryDecoded(entry);
    if (!buf || reqSeq !== this.speechRequestSeq) return false;
    const src = this.playBuffer(buf, 0.92, 1, true);
    if (!src) return false;
    this.activeBufferSource = src;
    callbacks.onStart?.();
    callbacks.onDuration?.(buf.duration);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (this.activeBufferSource === src) this.activeBufferSource = null;
      src.onended = null;
      this.clearSpeechTimers();
      callbacks.onEnd?.();
    };
    src.onended = finish;
    this.scheduleSpeechTimer(finish, Math.max(1200, buf.duration * 1000 + 300));
    return true;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.sfxEnabled ? this.masterVolume : 0;
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;
        this.sfxGain.connect(this.masterGain);

        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this.buildRoomImpulse(this.ctx, 0.24, 3.6);
        this.reverbSend = this.ctx.createGain();
        this.reverbSend.gain.value = 0.14;
        this.reverbNode.connect(this.reverbSend);
        this.reverbSend.connect(this.masterGain);

        const len = Math.floor(this.ctx.sampleRate * 0.08);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

        if (!this.assetsPreloaded) {
          this.assetsPreloaded = true;
          this.preloadExternalSamples();
          this.decodePendingPersistedBuffers();
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx) {
      this.decodePendingPersistedBuffers();
    }

    if (!this.speechUnlocked && 'speechSynthesis' in window) {
      this.speechUnlocked = true;
      // Defer silent warmup off the click/serve frame so OS speech IPC never freezes ball launch
      if (this.pendingSpeechWarmupTimer !== null) {
        window.clearTimeout(this.pendingSpeechWarmupTimer);
      }
      this.pendingSpeechWarmupTimer = window.setTimeout(() => {
        this.pendingSpeechWarmupTimer = null;
        try {
          const synth = window.speechSynthesis;
          if (synth.speaking || synth.pending) return;
          if (synth.paused) synth.resume();
          const warmup = new SpeechSynthesisUtterance('');
          warmup.volume = 0;
          warmup.lang = 'tr-TR';
          synth.speak(warmup);
        } catch {
          // ignore if unavailable
        }
      }, 0);
    }
  }

  private buildRoomImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return buf;
  }

  private async preloadExternalSamples(): Promise<void> {
    if (!this.ctx) return;
    const sfxList: CustomSfxKey[] = ['table_hit', 'paddle_hit', 'net_hit', 'floor_bounce'];
    for (const key of sfxList) {
      if (this.customSfxBlobs.has(key)) continue;
      const url = `/audio/sfx/${key}.wav`;
      if (await audioFileExists(url)) {
        try {
          this.sfxBuffers[key] = await this.ctx.decodeAudioData(await fetchAsset(url));
        } catch (e) {
          reportAssetError('audio', 'ses', url, e); // sentetik sese düşülür
        }
      }
    }
  }

  public async preloadOpponentVoices(opponentId: string): Promise<void> {
    if (this.folderVoiceBuffers.has(opponentId)) return;
    const ctx = this.ctx;
    if (!ctx) return;
    this.folderVoiceBuffers.set(opponentId, []);

    const loaded: AudioBuffer[] = [];
    for (let i = 1; i <= 10; i++) {
      const num = String(i).padStart(2, '0');
      const candidates = [
        `/audio/voices/${opponentId}/${opponentId}_${num}.mp3`,
        `/audio/voices/${opponentId}/${opponentId}_${num}.wav`,
        `/audio/voices/${opponentId}/${opponentId}_${num}.ogg`,
      ];
      for (const url of candidates) {
        if (await audioFileExists(url)) {
          try {
            const buf = await ctx.decodeAudioData(await fetchAsset(url));
            loaded.push(buf);
            break;
          } catch (e) {
            reportAssetError('audio', 'ses', url, e);
          }
        }
      }
    }
    this.folderVoiceBuffers.set(opponentId, loaded);
  }

  private getCtx(): AudioContext | null {
    if (!this.sfxEnabled) return null;
    if (!this.ctx) this.unlock();
    return this.ctx;
  }

  private playBuffer(
    buf: AudioBuffer,
    gainVal: number,
    rate: number = 1,
    useReverb = true,
    isSfx = false,
    worldPos?: Vec3Like,
  ): AudioBufferSourceNode | null {
    if (!this.ctx || !this.masterGain) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    const spatialOut = worldPos ? this.ensureSpatialRig()?.acquireOutput(worldPos) : null;
    g.connect(spatialOut ?? (isSfx && this.sfxGain ? this.sfxGain : this.masterGain));
    if (useReverb && this.reverbNode) g.connect(this.reverbNode);
    src.start();
    return src;
  }

  private spatialRig: SpatialAudioRig | null = null;

  private ensureSpatialRig(): SpatialAudioRig | null {
    const ctx = this.getCtx();
    if (!ctx || !this.masterGain) return null;
    if (!this.spatialRig) {
      this.spatialRig = new SpatialAudioRig(ctx, this.sfxGain ?? this.masterGain);
    }
    return this.spatialRig;
  }

  public syncListener(pos: Vec3Like, forward: Vec3Like, up: Vec3Like): void {
    const rig = this.ensureSpatialRig();
    if (rig) rig.syncListener(pos, forward, up);
  }

  private getSfxTarget(worldPos?: Vec3Like): AudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (worldPos) {
      const rig = this.ensureSpatialRig();
      if (rig) return rig.acquireOutput(worldPos);
    }
    return this.sfxGain ?? this.masterGain;
  }

  private fireFilteredBurst(
    freq: number,
    q: number,
    duration: number,
    gainPeak: number,
    filterType: BiquadFilterType,
    useReverb: boolean,
    worldPos?: Vec3Like,
  ): void {
    const target = this.getSfxTarget(worldPos);
    if (!this.ctx || !this.noiseBuffer || !target) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.0016);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(target);
    if (useReverb && this.reverbNode) g.connect(this.reverbNode);

    src.start(now);
    src.stop(now + duration + 0.008);
  }

  public playRacketHit(
    intensity: number = 0.75,
    isOpponent: boolean = false,
    spinAmount: number = 0,
    worldPos?: Vec3Like,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const clamped = Math.max(0.28, Math.min(1.15, intensity));
    const spinFactor = 1 + Math.min(0.14, Math.abs(spinAmount) * 0.05);
    const jitter = (0.94 + Math.random() * 0.12) * spinFactor;
    const real = this.sfxBuffers.paddle_hit;
    if (real) {
      this.playBuffer(real, 0.55 * clamped, jitter * (isOpponent ? 0.96 : 1.0), true, true, worldPos);
      return;
    }

    this.fireFilteredBurst((isOpponent ? 560 : 650) * jitter, 4.8, 0.036, 0.34 * clamped, 'bandpass', true, worldPos);
    this.fireFilteredBurst((isOpponent ? 1820 : 2100) * jitter, 3.2, 0.018, 0.28 * clamped, 'bandpass', true, worldPos);
    this.fireFilteredBurst(240 * jitter, 1.4, 0.04, 0.16 * clamped, 'lowpass', false, worldPos);
  }

  public playJuggle(count: number): void {
    if (!this.getCtx()) return;
    const pitch = 1 + Math.min(count, 10) * 0.012 + Math.random() * 0.02;
    this.fireFilteredBurst(520 * pitch, 4, 0.04, 0.24, 'bandpass', true);
    this.fireFilteredBurst(210 * pitch, 1.4, 0.05, 0.18, 'lowpass', false);
  }

  public playTableBounce(
    intensity: number = 0.72,
    spinAmount: number = 0,
    worldPos?: Vec3Like,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const clamped = Math.max(0.18, Math.min(1.0, intensity));
    const spinShift = 1 + Math.min(0.08, Math.abs(spinAmount) * 0.03);
    const jitter = (0.95 + Math.random() * 0.1) * spinShift;
    const real = this.sfxBuffers.table_hit;
    if (real) {
      this.playBuffer(real, 0.5 * clamped, jitter, true, true, worldPos);
      return;
    }

    this.fireFilteredBurst(1220 * jitter, 9.5, 0.022, 0.36 * clamped, 'bandpass', true, worldPos);
    this.fireFilteredBurst(2680 * jitter, 7.2, 0.014, 0.22 * clamped, 'bandpass', true, worldPos);
    this.fireFilteredBurst(4600 * jitter, 1.8, 0.008, 0.1 * clamped, 'highpass', false, worldPos);
  }

  public playFloorBounce(intensity: number = 0.55, worldPos?: Vec3Like): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const clamped = Math.max(0.15, Math.min(0.85, intensity));
    const real = this.sfxBuffers.floor_bounce;
    if (real) {
      this.playBuffer(real, 0.45 * clamped, 0.95 + Math.random() * 0.1, true, true, worldPos);
      return;
    }

    const taps: Array<[number, number]> = [
      [0, 1.0],
      [0.18, 0.55],
      [0.31, 0.3],
    ];
    for (const [delay, amp] of taps) {
      this.scheduleSfxTimer(() => {
        if (!this.ctx || !this.sfxEnabled) return;
        const j = 0.96 + Math.random() * 0.08;
        this.fireFilteredBurst(740 * j, 5.2, 0.022, 0.22 * clamped * amp, 'bandpass', true);
        this.fireFilteredBurst(1900 * j, 4.0, 0.012, 0.12 * clamped * amp, 'bandpass', true);
      }, delay * 1000);
    }
  }

  public playWhoosh(): void {
    if (!this.getCtx()) return;
    this.fireFilteredBurst(600, 0.7, 0.35, 0.06, 'bandpass', false);
  }

  public playNetTouch(worldPos?: Vec3Like): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const real = this.sfxBuffers.net_hit;
    if (real) {
      this.playBuffer(real, 0.45, 0.96 + Math.random() * 0.08, true, true, worldPos);
      return;
    }

    this.fireFilteredBurst(920, 1.1, 0.055, 0.16, 'lowpass', false, worldPos);
    this.fireFilteredBurst(2400, 1.8, 0.032, 0.07, 'bandpass', false, worldPos);
  }

  public playPointChime(playerWon: boolean): void {
    const ctx = this.getCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = playerWon ? [523.25, 659.25] : [329.63, 277.18];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.095;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.055, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain ?? this.masterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  public playCupKnock(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    this.fireFilteredBurst(1350, 2.2, 0.22, 0.085, 'bandpass', false);
    this.fireFilteredBurst(620, 1.4, 0.16, 0.12, 'lowpass', false);
  }

  public playRingPass(): void {
    const ctx = this.getCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.06, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain ?? this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    });
  }

  public playMatchEndFanfare(playerWon: boolean): void {
    const ctx = this.getCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = playerWon
      ? [523.25, 659.25, 783.99, 1046.5]
      : [392.0, 349.23, 329.63, 261.63];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + i * 0.12;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
      osc.connect(gain);
      gain.connect(this.sfxGain ?? this.masterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }

  private playDecodedCustomBuffer(buf: AudioBuffer, callbacks: SpeechCallbacks): boolean {
    const src = this.playBuffer(buf, 0.92, 1, true);
    if (!src) return false;
    this.activeBufferSource = src;
    callbacks.onStart?.();
    callbacks.onDuration?.(buf.duration);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (this.activeBufferSource === src) this.activeBufferSource = null;
      src.onended = null;
      this.clearSpeechTimers();
      callbacks.onEnd?.();
    };
    src.onended = finish;
    this.scheduleSpeechTimer(finish, Math.max(1400, buf.duration * 1000 + 300));
    return true;
  }

  private playTtsLine(
    opponentId: string,
    text: string,
    callbacks: SpeechCallbacks,
  ): 'tts' | 'none' {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks.onEnd?.();
      return 'none';
    }

    const synth = window.speechSynthesis;
    try {
      if (this.pendingSynthCancelTimer !== null) {
        window.clearTimeout(this.pendingSynthCancelTimer);
        this.pendingSynthCancelTimer = null;
      }
      if (
        shouldCancelSpeechSynthesis({
          hasActiveUtterance: this.activeUtterance !== null,
          speaking: Boolean(synth.speaking),
          pending: Boolean(synth.pending),
        })
      ) {
        synth.cancel();
      }
      if (synth.paused) synth.resume();

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'tr-TR';

      const tuning = VOICE_PROFILES[opponentId] ?? VOICE_PROFILES.deniz;
      const pitchJitter = (Math.random() * 2 - 1) * 0.04;
      const rateJitter = (Math.random() * 2 - 1) * 0.04;
      utter.pitch = Math.max(0.5, Math.min(1.6, tuning.pitch + pitchJitter));
      utter.rate = Math.max(0.7, Math.min(1.4, tuning.rate + rateJitter));
      utter.volume = tuning.volume * this.masterVolume;

      const bestVoice = this.pickBestTurkishVoice(tuning.voiceSlot);
      if (bestVoice) {
        utter.voice = bestVoice;
        utter.lang = bestVoice.lang || 'tr-TR';
      }

      this.activeUtterance = utter;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (this.activeUtterance === utter) this.activeUtterance = null;
        utter.onstart = null;
        utter.onend = null;
        utter.onerror = null;
        this.clearSpeechTimers();
        callbacks.onEnd?.();
      };

      utter.onstart = () => {
        if (this.activeUtterance === utter) callbacks.onStart?.();
      };
      utter.onend = finish;
      utter.onerror = finish;

      callbacks.onStart?.();
      synth.speak(utter);

      const approxMs = Math.max(2200, Math.min(4200, text.length * 85 + 800));
      this.scheduleSpeechTimer(finish, approxMs);
      return 'tts';
    } catch {
      callbacks.onEnd?.();
      return 'none';
    }
  }

  public speakText(
    speakerId: string,
    text: string,
    callbacks: SpeechCallbacks = {},
    forceSpeak = false,
  ): { mode: 'tts' | 'subtitle_only' | 'none'; text: string } {
    if (!forceSpeak && (!this.voiceEnabled || this.speechMode !== 'auto_tts')) {
      callbacks.onEnd?.();
      return { mode: this.speechMode === 'subtitle_only' ? 'subtitle_only' : 'none', text };
    }
    this.stopSpeech();
    const ttsMode = this.playTtsLine(speakerId, text, callbacks);
    return { mode: ttsMode, text };
  }

  /**
   * Speaks opponent reaction line honoring the 3-mode selector (`konusma_modu`)
   * and returns the active playback mode + matched subtitle text!
   */
  public speakOpponentLine(
    opponentId: string,
    fallbackText: string,
    callbacks: SpeechCallbacks = {},
    forceSpeak = false,
  ): { mode: 'custom' | 'folder' | 'tts' | 'subtitle_only' | 'none'; text: string } {
    if (!forceSpeak && (!this.voiceEnabled || this.speechMode === 'subtitle_only')) {
      callbacks.onEnd?.();
      return { mode: this.speechMode === 'subtitle_only' ? 'subtitle_only' : 'none', text: fallbackText };
    }
    this.stopSpeech();
    const reqSeq = ++this.speechRequestSeq;

    // Priority 1a: Persisted user-uploaded audio clips (with per-clip subtitle text!)
    const customPool = this.customVoiceEntries.get(opponentId);
    if (customPool && customPool.length > 0) {
      this.unlock();
      if (this.ctx) {
        const key = `custom_${opponentId}`;
        const prev = this.lastVoiceIdx.get(key) ?? -1;
        let idx = Math.floor(Math.random() * customPool.length);
        if (customPool.length > 1 && idx === prev) idx = (idx + 1) % customPool.length;
        this.lastVoiceIdx.set(key, idx);

        const entry = customPool[idx];
        const chosenText = entry.meta.subtitle.trim() || fallbackText;
        if (entry.buffer) {
          if (this.playDecodedCustomBuffer(entry.buffer, callbacks)) {
            return { mode: 'custom', text: chosenText };
          }
        } else {
          // Wait for in-flight decode after unlock() before falling back
          const waitDecode = this.pendingDecodePromise ?? Promise.resolve();
          void waitDecode
            .then(() => this.ensureEntryDecoded(entry))
            .then((buf) => {
              if (this.speechRequestSeq !== reqSeq) return;
              if (buf && this.playDecodedCustomBuffer(buf, callbacks)) {
                return;
              }
              const folderPool = this.folderVoiceBuffers.get(opponentId);
              if (folderPool && folderPool.length > 0 && this.ctx) {
                const played = this.pickAndPlayPool(opponentId, folderPool, callbacks);
                if (played) {
                  callbacks.onText?.(resolveFolderClipSubtitle(opponentId, played.index, fallbackText));
                  return;
                }
              }
              callbacks.onText?.(fallbackText);
              if (forceSpeak || this.speechMode !== 'uploaded_only') {
                this.playTtsLine(opponentId, fallbackText, callbacks);
              } else {
                callbacks.onEnd?.();
              }
            });
          return { mode: 'custom', text: chosenText };
        }
      }
    }

    // Priority 1b: Preloaded /public/audio/voices/{id}/ clips
    const folderPool = this.folderVoiceBuffers.get(opponentId);
    if (folderPool && folderPool.length > 0) {
      this.unlock();
      if (this.ctx) {
        const played = this.pickAndPlayPool(opponentId, folderPool, callbacks);
        if (played) {
          return {
            mode: 'folder',
            text: resolveFolderClipSubtitle(opponentId, played.index, fallbackText),
          };
        }
      }
    }

    // Respect 'uploaded_only': TTS is completely silenced!
    if (!forceSpeak && this.speechMode === 'uploaded_only') {
      callbacks.onEnd?.();
      return { mode: 'subtitle_only', text: fallbackText };
    }

    // Priority 2: Turkish Web Speech synthesis
    const ttsMode = this.playTtsLine(opponentId, fallbackText, callbacks);
    return { mode: ttsMode, text: fallbackText };
  }

  private pickAndPlayPool(
    opponentId: string,
    pool: AudioBuffer[],
    callbacks: SpeechCallbacks,
  ): { src: AudioBufferSourceNode; index: number } | null {
    const key = `pool_${opponentId}`;
    const prev = this.lastVoiceIdx.get(key) ?? -1;
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === prev) idx = (idx + 1) % pool.length;
    this.lastVoiceIdx.set(key, idx);

    const buf = pool[idx];
    const src = this.playBuffer(buf, 0.9, 1, true);
    if (!src) return null;

    this.activeBufferSource = src;
    callbacks.onStart?.();
    callbacks.onDuration?.(buf.duration);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (this.activeBufferSource === src) this.activeBufferSource = null;
      src.onended = null;
      this.clearSpeechTimers();
      callbacks.onEnd?.();
    };
    src.onended = finish;
    this.scheduleSpeechTimer(finish, Math.max(1500, buf.duration * 1000 + 300));
    return { src, index: idx };
  }

  public testVoice(
    opponentId: string,
    opponentName: string,
    callbacks: SpeechCallbacks = {},
  ): 'custom' | 'folder' | 'tts' | 'subtitle_only' | 'none' {
    this.unlock();
    const line = OPPONENT_EXTRA_LINES[opponentId]?.selam ?? `Merhaba! Ben ${opponentName}.`;
    const force = this.speechMode === 'auto_tts';
    return this.speakOpponentLine(opponentId, line, callbacks, force).mode;
  }

  public stopSpeech(deferSynthCancel = false): void {
    this.speechRequestSeq += 1;
    this.clearSpeechTimers();
    const hadActiveUtterance = this.activeUtterance !== null;
    if (this.activeUtterance) {
      this.activeUtterance.onstart = null;
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }
    if (this.activeBufferSource) {
      this.activeBufferSource.onended = null;
      try {
        this.activeBufferSource.stop();
      } catch {
        // already stopped
      }
      this.activeBufferSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      const needsCancel = shouldCancelSpeechSynthesis({
        hasActiveUtterance: hadActiveUtterance,
        speaking: Boolean(synth.speaking),
        pending: Boolean(synth.pending),
      });
      if (!needsCancel) return;
      if (this.pendingSynthCancelTimer !== null) {
        window.clearTimeout(this.pendingSynthCancelTimer);
        this.pendingSynthCancelTimer = null;
      }
      if (deferSynthCancel) {
        const seq = this.speechRequestSeq;
        this.pendingSynthCancelTimer = window.setTimeout(() => {
          this.pendingSynthCancelTimer = null;
          if (seq !== this.speechRequestSeq) return;
          try {
            if (synth.speaking || synth.pending) {
              synth.cancel();
            }
          } catch {
            // ignore
          }
        }, 0);
      } else {
        try {
          synth.cancel();
        } catch {
          // ignore
        }
      }
    }
  }

  public playDrawerSlide(opening: boolean, worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const dur = 0.42;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.08 * white) / 1.08;
        const env = Math.sin((i / len) * Math.PI);
        // Hafif ahşap sürtünme tırtığı
        const grain = 0.72 + 0.28 * Math.sin(i * 0.032);
        data[i] = last * env * grain * 2.8;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(opening ? 320 : 280, now);
      filter.frequency.linearRampToValueAtTime(opening ? 480 : 210, now + dur);
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.getSfxTarget(worldPos) ?? ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.02);
    } catch {
      // ignore audio error
    }
  }

  public playFootstep(surface: FloorSurface, intensity = 0.7): void {
    if (!this.sfxEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const clamped = Math.max(0.2, Math.min(1.2, intensity));
    const jitter = 0.9 + Math.random() * 0.2;
    if (surface === 'parquet') {
      // Warm walnut herringbone heel tap
      this.fireFilteredBurst(290 * jitter, 2.8, 0.045, 0.14 * clamped, 'bandpass', true);
      this.fireFilteredBurst(140 * jitter, 1.5, 0.055, 0.1 * clamped, 'lowpass', false);
    } else if (surface === 'rug') {
      // Soft muffled woven rug brush
      this.fireFilteredBurst(180 * jitter, 1.2, 0.065, 0.06 * clamped, 'lowpass', false);
    } else {
      // Exterior wooden pier / stone terrace deck hollow thud
      this.fireFilteredBurst(220 * jitter, 3.6, 0.058, 0.16 * clamped, 'bandpass', false);
      this.fireFilteredBurst(780 * jitter, 1.8, 0.028, 0.05 * clamped, 'bandpass', false);
    }
  }

  public playSlidingDoor(opening: boolean, worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const dur = 0.62;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.12 * white) / 1.12;
        const env = Math.sin((i / len) * Math.PI);
        data[i] = last * env * 2.2;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(opening ? 620 : 520, now);
      filter.frequency.linearRampToValueAtTime(opening ? 940 : 410, now + dur);
      filter.Q.value = 2.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.getSfxTarget(worldPos) ?? ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.02);
    } catch {
      // ignore
    }
  }

  public playFerryHorn(worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const target = this.getSfxTarget(worldPos) ?? ctx.destination;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      // Muffle distant ferry horn when sliding door is closed
      const cutoff = 480 + this.bosphorusOpenFactor * 1400;
      filter.frequency.setValueAtTime(cutoff, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.048, now + 0.22);
      gain.gain.setValueAtTime(0.045, now + 1.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
      filter.connect(gain);
      gain.connect(target);

      for (const freq of [130.8, 164.8, 196.0]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.992, now + 1.85);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 1.9);
      }
    } catch {
      // ignore
    }
  }

  public playDoubleFerryHorn(worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    this.playFerryHorn(worldPos);
    this.scheduleSfxTimer(() => {
      if (!this.sfxEnabled || !this.ctx) return;
      this.playFerryHorn(worldPos);
    }, 920);
  }

  /** Warm 3D spatial cat purr using low-frequency sawtooth modulated at ~26 Hz. */
  public playCatPurr(worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const target = this.getSfxTarget(worldPos) ?? ctx.destination;

      const carrier = ctx.createOscillator();
      carrier.type = 'sawtooth';
      carrier.frequency.setValueAtTime(52, now);
      carrier.frequency.linearRampToValueAtTime(48, now + 1.15);
      carrier.frequency.linearRampToValueAtTime(55, now + 2.2);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);
      filter.Q.setValueAtTime(1.4, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(26, now);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.032, now);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(0.036, now);
      lfo.connect(lfoGain);
      lfoGain.connect(modGain.gain);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.95, now + 0.35);
      env.gain.setValueAtTime(0.9, now + 1.45);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);

      carrier.connect(filter);
      filter.connect(modGain);
      modGain.connect(env);
      env.connect(target);

      carrier.start(now);
      lfo.start(now);
      carrier.stop(now + 2.4);
      lfo.stop(now + 2.4);
    } catch {
      // ignore
    }
  }

  public playDartHit(multiplier: 0 | 1 | 2 | 3, worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const target = this.getSfxTarget(worldPos) ?? ctx.destination;
      // Crisp sisal cork thud
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(multiplier > 0 ? 155 : 95, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.12);

      // High harmonic ping on Double/Treble/Bull
      if (multiplier >= 2) {
        const chime = ctx.createOscillator();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(multiplier === 3 ? 980 : 784, now + 0.02);
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.001, now + 0.02);
        cg.gain.linearRampToValueAtTime(0.08, now + 0.035);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        chime.connect(cg);
        cg.connect(target);
        chime.start(now + 0.02);
        chime.stop(now + 0.25);
      }
    } catch {
      // ignore
    }
  }

  public playWaterSkip(skipIndex: number, worldPos?: Vec3Like): void {
    if (!this.sfxEnabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const target = this.getSfxTarget(worldPos) ?? ctx.destination;
      const isFinalPlunk = skipIndex === 0;
      const pitch = isFinalPlunk ? 210 : Math.min(920, 420 + skipIndex * 65);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, now + 0.065);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isFinalPlunk ? 0.18 : 0.12, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinalPlunk ? 0.18 : 0.095));
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // ignore
    }
  }

  private outdoorAmbienceWant = false;
  private outdoorAmbienceSrc: AudioBufferSourceNode | null = null;
  private outdoorAmbienceGain: GainNode | null = null;

  public setOutdoorAmbience(active: boolean): void {
    this.outdoorAmbienceWant = active;
    if (!active || !this.sfxEnabled) {
      this.stopOutdoorAmbience();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.outdoorAmbienceSrc) {
      if (this.outdoorAmbienceGain) {
        this.outdoorAmbienceGain.gain.setTargetAtTime(0.032, ctx.currentTime, 0.25);
      }
      return;
    }
    try {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.025 * white) / 1.025;
        data[i] = last * 2.2;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain ?? ctx.destination);
      src.start();
      gain.gain.setTargetAtTime(0.032, ctx.currentTime, 0.45);
      this.outdoorAmbienceSrc = src;
      this.outdoorAmbienceGain = gain;
    } catch {
      // tarayıcı ses politikası
    }
  }

  private stopOutdoorAmbience(): void {
    if (this.outdoorAmbienceSrc) {
      try {
        this.outdoorAmbienceSrc.stop();
        this.outdoorAmbienceSrc.disconnect();
      } catch {
        // already stopped
      }
      this.outdoorAmbienceSrc = null;
    }
    if (this.outdoorAmbienceGain) {
      try {
        this.outdoorAmbienceGain.disconnect();
      } catch {
        // ignore
      }
      this.outdoorAmbienceGain = null;
    }
  }

  private bosphorusAmbienceWant = false;
  private bosphorusOpenFactor = 0;
  private bosphorusSrc: AudioBufferSourceNode | null = null;
  private bosphorusFilter: BiquadFilterNode | null = null;
  private bosphorusGain: GainNode | null = null;

  /**
   * Bosphorus wind + gentle lapping waves loop with dynamic lowpass muffling.
   * openFactor01 = 0 (inside, sliding door closed -> ~520 Hz muffled)
   * openFactor01 = 1 (door open / outside on pier -> ~18500 Hz full crispness)
   */
  public setBosphorusAmbience(active: boolean, openFactor01 = 0): void {
    this.bosphorusAmbienceWant = active;
    const clampedOpen = Math.max(0, Math.min(1, openFactor01));
    this.bosphorusOpenFactor = clampedOpen;

    if (!active || !this.sfxEnabled) {
      this.stopBosphorusAmbience();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const cutoff = 520 + clampedOpen * (18500 - 520);
    const targetGain = 0.018 + clampedOpen * 0.036;

    if (this.bosphorusSrc && this.bosphorusFilter && this.bosphorusGain) {
      const now = ctx.currentTime;
      this.bosphorusFilter.frequency.cancelScheduledValues(now);
      this.bosphorusFilter.frequency.setValueAtTime(this.bosphorusFilter.frequency.value, now);
      this.bosphorusFilter.frequency.linearRampToValueAtTime(cutoff, now + 0.35);
      this.bosphorusGain.gain.setTargetAtTime(targetGain, now, 0.25);
      return;
    }

    try {
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.03 * white) / 1.03;
        // Soft periodic Bosphorus sea wave swell
        const wave = 0.68 + 0.32 * Math.sin((i / len) * Math.PI * 2 * 1.0);
        data[i] = last * wave * 2.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain ?? ctx.destination);
      src.start();
      gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.5);

      this.bosphorusSrc = src;
      this.bosphorusFilter = filter;
      this.bosphorusGain = gain;
    } catch {
      // browser audio policy
    }
  }

  private stopBosphorusAmbience(): void {
    if (this.bosphorusSrc) {
      try {
        this.bosphorusSrc.stop();
        this.bosphorusSrc.disconnect();
      } catch {
        // already stopped
      }
      this.bosphorusSrc = null;
    }
    if (this.bosphorusFilter) {
      try {
        this.bosphorusFilter.disconnect();
      } catch {
        // ignore
      }
      this.bosphorusFilter = null;
    }
    if (this.bosphorusGain) {
      try {
        this.bosphorusGain.disconnect();
      } catch {
        // ignore
      }
      this.bosphorusGain = null;
    }
  }

  public dispose(): void {
    if (this.pendingSpeechWarmupTimer !== null) {
      window.clearTimeout(this.pendingSpeechWarmupTimer);
      this.pendingSpeechWarmupTimer = null;
    }
    if (this.pendingSynthCancelTimer !== null) {
      window.clearTimeout(this.pendingSynthCancelTimer);
      this.pendingSynthCancelTimer = null;
    }
    this.stopSpeech();
    this.stopOutdoorAmbience();
    this.stopBosphorusAmbience();
    this.spatialRig?.dispose();
    this.spatialRig = null;
    this.clearSfxTimers();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && this.boundVoicesChanged) {
      window.speechSynthesis.removeEventListener?.('voiceschanged', this.boundVoicesChanged);
      if (window.speechSynthesis.onvoiceschanged === this.boundVoicesChanged) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    }
    this.onVoicesListeners.clear();
    this.onClipsListeners.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
