export interface LofiTrack {
  id: string;
  title: string;
  mood: string;
  bpm: number;
  /** Dört akorlu ilerleyiş (MIDI notaları) */
  chords: readonly (readonly number[])[];
  bassRoots: readonly number[];
  waveform: OscillatorType;
  filterHz: number;
  crackleLevel: number;
  accentHex: string;
}

export interface LofiRadioState {
  playing: boolean;
  trackIndex: number;
  volume: number; // 0..1
}

export const LOFI_TRACKS: readonly LofiTrack[] = [
  {
    id: 'sunset_salon',
    title: 'Gün Batımı Salonu',
    mood: 'Sıcak & Rahatlatıcı',
    bpm: 74,
    chords: [
      [60, 64, 67, 71], // Cmaj7
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 65], // G7
    ],
    bassRoots: [36, 33, 29, 31],
    waveform: 'triangle',
    filterHz: 1150,
    crackleLevel: 0.016,
    accentHex: '#f59e0b',
  },
  {
    id: 'midnight_rally',
    title: 'Gece Yarısı Rallisi',
    mood: 'Derin Gece Lo-Fi',
    bpm: 66,
    chords: [
      [58, 62, 65, 69], // Bbmaj7
      [55, 58, 62, 65], // Gm7
      [60, 63, 67, 70], // Cm7
      [53, 57, 60, 63], // F7
    ],
    bassRoots: [34, 31, 36, 29],
    waveform: 'sine',
    filterHz: 880,
    crackleLevel: 0.022,
    accentHex: '#38bdf8',
  },
  {
    id: 'rainy_balcony',
    title: 'Yağmurlu Balkon',
    mood: 'Sakin Rhodes Havası',
    bpm: 70,
    chords: [
      [62, 65, 69, 72], // Dm7
      [55, 59, 62, 65], // G7
      [60, 64, 67, 71], // Cmaj7
      [57, 60, 64, 67], // Am7
    ],
    bassRoots: [38, 31, 36, 33],
    waveform: 'triangle',
    filterHz: 1020,
    crackleLevel: 0.026,
    accentHex: '#a78bfa',
  },
  {
    id: 'neon_groove',
    title: 'Neon Loft Ritmi',
    mood: 'Hafif Tempolu',
    bpm: 84,
    chords: [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [62, 65, 69, 72], // Dm7
      [52, 56, 59, 62], // E7
    ],
    bassRoots: [33, 29, 38, 28],
    waveform: 'triangle',
    filterHz: 1450,
    crackleLevel: 0.014,
    accentHex: '#f472b6',
  },
] as const;

export function wrapTrackIndex(idx: number, total = LOFI_TRACKS.length): number {
  if (total <= 0) return 0;
  return ((idx % total) + total) % total;
}

export function stepTrackIndex(current: number, delta: number, total = LOFI_TRACKS.length): number {
  return wrapTrackIndex(current + delta, total);
}

export function clampRadioVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.4;
  return Math.max(0, Math.min(1, v));
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Sıfır harici dosya gerektiren prosedürel Web Audio Lo-Fi müzik çalar.
 * TV kumandası ve oyun içi Telefon/Tablet arayüzü tarafından paylaşılır.
 */
export class LofiRadioPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private crackleSrc: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private stepTimer: number | null = null;
  private stepCount = 0;

  private state: LofiRadioState = {
    playing: false,
    trackIndex: 0,
    volume: 0.42,
  };

  private listeners = new Set<(s: LofiRadioState) => void>();

  public getState(): LofiRadioState {
    return { ...this.state };
  }

  public getCurrentTrack(): LofiTrack {
    return LOFI_TRACKS[wrapTrackIndex(this.state.trackIndex)];
  }

  public subscribe(cb: (s: LofiRadioState) => void): () => void {
    this.listeners.add(cb);
    cb(this.getState());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((cb) => cb(snap));
  }

  private ensureAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.lowpass = this.ctx.createBiquadFilter();
      this.lowpass.type = 'lowpass';
      this.lowpass.frequency.value = this.getCurrentTrack().filterHz;
      this.lowpass.Q.value = 0.7;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.state.volume * 0.45;

      this.lowpass.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private startCrackle(): void {
    if (!this.ctx || !this.masterGain || this.crackleSrc) return;
    const track = this.getCurrentTrack();
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      // Hafif plak çıtırtısı + yumuşak dip gürültüsü
      const dust = Math.random() > 0.9992 ? (Math.random() * 2 - 1) * 0.65 : 0;
      const hiss = (Math.random() * 2 - 1) * 0.04;
      data[i] = dust + hiss;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800;
    hp.Q.value = 0.8;

    const g = this.ctx.createGain();
    g.gain.value = track.crackleLevel;

    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start();

    this.crackleSrc = src;
    this.crackleGain = g;
  }

  private stopCrackle(): void {
    if (this.crackleSrc) {
      try {
        this.crackleSrc.stop();
        this.crackleSrc.disconnect();
      } catch {
        // already stopped
      }
      this.crackleSrc = null;
    }
    if (this.crackleGain) {
      try {
        this.crackleGain.disconnect();
      } catch {
        // ignore
      }
      this.crackleGain = null;
    }
  }

  private triggerStep(): void {
    if (!this.state.playing || !this.ctx || !this.lowpass || this.ctx.state !== 'running') return;
    const track = this.getCurrentTrack();
    const now = this.ctx.currentTime;
    const beatSec = 60 / track.bpm;
    const stepInBar = this.stepCount % 8; // 8'lik nota adımları
    const chordIdx = Math.floor(this.stepCount / 8) % track.chords.length;

    // Her ölçü başında yumuşak akor pad'i
    if (stepInBar === 0) {
      const chord = track.chords[chordIdx];
      const dur = beatSec * 3.9;
      chord.forEach((midi, i) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = track.waveform;
        // Hafif tape-detune hissi
        const detune = (i - 1.5) * 4 + (Math.random() * 2 - 1) * 3;
        osc.frequency.setValueAtTime(midiToFreq(midi), now);
        osc.detune.setValueAtTime(detune, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.lowpass!);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      });

      // Derin bas notası
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(midiToFreq(track.bassRoots[chordIdx]), now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.22, now + 0.04);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + beatSec * 3.5);
      bassOsc.connect(bassGain);
      bassGain.connect(this.lowpass);
      bassOsc.start(now);
      bassOsc.stop(now + beatSec * 3.6);
    }

    // Yumuşak lo-fi kick (adım 0, 5)
    if (stepInBar === 0 || stepInBar === 5) {
      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(118, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      kg.gain.setValueAtTime(0.0001, now);
      kg.gain.linearRampToValueAtTime(0.26, now + 0.008);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      kick.connect(kg);
      kg.connect(this.masterGain!);
      kick.start(now);
      kick.stop(now + 0.24);
    }

    // Hafif kapalı snare/hat dokusu (adım 2, 6)
    if (stepInBar === 2 || stepInBar === 6) {
      const len = Math.floor(this.ctx.sampleRate * 0.06);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = stepInBar === 2 ? 1250 : 2100;
      f.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      src.connect(f);
      f.connect(g);
      g.connect(this.masterGain!);
      src.start(now);
      src.stop(now + 0.07);
    }

    // Ara sıra üst melodi notası (soft bell)
    if (stepInBar === 3 || (stepInBar === 6 && Math.random() > 0.35)) {
      const chord = track.chords[chordIdx];
      const note = chord[Math.floor(Math.random() * chord.length)] + 12;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(note), now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.048, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + beatSec * 1.1);
      osc.connect(g);
      g.connect(this.lowpass);
      osc.start(now);
      osc.stop(now + beatSec * 1.2);
    }

    this.stepCount += 1;
  }

  private restartScheduler(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (!this.state.playing) return;
    const track = this.getCurrentTrack();
    if (this.lowpass && this.ctx) {
      this.lowpass.frequency.setTargetAtTime(track.filterHz, this.ctx.currentTime, 0.12);
    }
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(track.crackleLevel, this.ctx.currentTime, 0.12);
    }
    const eighthMs = Math.round((60 / track.bpm / 2) * 1000);
    this.triggerStep();
    this.stepTimer = window.setInterval(() => this.triggerStep(), eighthMs);
  }

  public play(): void {
    const ctx = this.ensureAudio();
    if (!ctx) return;
    this.state = { ...this.state, playing: true };
    this.startCrackle();
    this.restartScheduler();
    this.emit();
  }

  public pause(): void {
    this.state = { ...this.state, playing: false };
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    this.stopCrackle();
    this.emit();
  }

  public togglePlay(): void {
    if (this.state.playing) this.pause();
    else this.play();
  }

  public selectTrack(index: number): void {
    const nextIdx = wrapTrackIndex(index);
    this.state = { ...this.state, trackIndex: nextIdx };
    this.stepCount = 0;
    if (this.state.playing) {
      this.restartScheduler();
    }
    this.emit();
  }

  public nextTrack(): void {
    this.selectTrack(stepTrackIndex(this.state.trackIndex, 1));
  }

  public prevTrack(): void {
    this.selectTrack(stepTrackIndex(this.state.trackIndex, -1));
  }

  public setVolume(vol01: number): void {
    const volume = clampRadioVolume(vol01);
    this.state = { ...this.state, volume };
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(volume * 0.45, this.ctx.currentTime, 0.04);
    }
    this.emit();
  }

  public dispose(): void {
    this.pause();
    this.listeners.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const sharedLofiRadio = new LofiRadioPlayer();
