export interface VoiceChatState {
  enabled: boolean;
  transmitting: boolean;
  speaking: boolean;
  mutedPeers: string[];
  speakingPeers: string[];
  error: string;
}

export interface VoiceChatSignaling {
  sendOffer: (to: string, sdp: string) => void;
  sendAnswer: (to: string, sdp: string) => void;
  sendIce: (to: string, candidate: string) => void;
  sendSpeaking: (speaking: boolean) => void;
}

export const PTT_KEY_OPTIONS = [
  { code: 'KeyV', label: 'V (Varsayılan)' },
  { code: 'KeyT', label: 'T' },
  { code: 'KeyB', label: 'B' },
  { code: 'KeyG', label: 'G' },
  { code: 'ShiftLeft', label: 'Sol Shift' },
  { code: 'AltLeft', label: 'Sol Alt' },
] as const;

export const DEFAULT_PTT_KEY = 'KeyV';

export function formatPttKeyLabel(code?: string): string {
  const found = PTT_KEY_OPTIONS.find((k) => k.code === (code || DEFAULT_PTT_KEY));
  if (found) return found.code.replace(/^Key/, '').replace('ShiftLeft', 'Shift').replace('AltLeft', 'Alt');
  return (code || DEFAULT_PTT_KEY).replace(/^Key/, '');
}

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
];

/** Parses optional VITE_ICE_SERVERS env string (JSON array or comma-separated URLs). */
export function parseIceServers(raw?: string): RTCIceServer[] {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return [...DEFAULT_STUN_SERVERS];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(
          (item): item is RTCIceServer =>
            Boolean(item && typeof item === 'object' && ('urls' in item)),
        );
        if (clean.length > 0) return clean;
      }
    } catch {
      return [...DEFAULT_STUN_SERVERS];
    }
  }
  const urls = trimmed
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^(stun|stuns|turn|turns):/i.test(u));
  if (urls.length > 0) {
    return urls.map((u) => ({ urls: u }));
  }
  return [...DEFAULT_STUN_SERVERS];
}

function getConfiguredIceServers(): RTCIceServer[] {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_ICE_SERVERS as string | undefined)
      : undefined;
  return parseIceServers(raw);
}

/**
 * Push-to-talk WebRTC mesh voice chat manager.
 * Off by default; requests microphone permission only when user explicitly enables it.
 */
export class VoiceChatManager {
  private readonly signaling: VoiceChatSignaling;
  private readonly onStateChange: (state: VoiceChatState) => void;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private mutedPeers = new Set<string>();
  private speakingPeers = new Set<string>();
  private enabled = false;
  private transmitting = false;
  private speaking = false;
  private error = '';
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private levelBuf: Uint8Array<ArrayBuffer> | null = null;
  private meterTimer: number | null = null;

  constructor(
    signaling: VoiceChatSignaling,
    onStateChange: (state: VoiceChatState) => void,
  ) {
    this.signaling = signaling;
    this.onStateChange = onStateChange;
  }

  private emit(): void {
    this.onStateChange({
      enabled: this.enabled,
      transmitting: this.transmitting,
      speaking: this.speaking,
      mutedPeers: [...this.mutedPeers],
      speakingPeers: [...this.speakingPeers],
      error: this.error,
    });
  }

  public async enable(peerIds: string[]): Promise<boolean> {
    if (this.enabled) return true;
    this.error = '';
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof RTCPeerConnection === 'undefined'
    ) {
      this.error = 'Tarayıcınız sesli sohbeti (WebRTC) desteklemiyor.';
      this.emit();
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      // Default muted until PTT key is held
      stream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      this.enabled = true;
      this.transmitting = false;
      this.setupAnalyser(stream);
      this.emit();

      for (const peerId of peerIds) {
        await this.connectToPeer(peerId);
      }
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.error = 'Mikrofon izni reddedildi. Tarayıcı ayarlarından izin verebilirsin.';
      } else if (name === 'NotFoundError') {
        this.error = 'Mikrofon cihazı bulunamadı.';
      } else {
        this.error = 'Mikrofon açılamadı. Sesli sohbet başlatılamadı.';
      }
      this.emit();
      return false;
    }
  }

  private setupAnalyser(stream: MediaStream): void {
    this.teardownAnalyser();
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.audioCtx = ctx;
      this.analyser = analyser;
      this.levelBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      this.meterTimer = window.setInterval(() => {
        if (!this.enabled || !this.analyser || !this.levelBuf) return;
        if (!this.transmitting) {
          if (this.speaking) {
            this.speaking = false;
            this.signaling.sendSpeaking(false);
            this.emit();
          }
          return;
        }
        this.analyser.getByteTimeDomainData(this.levelBuf);
        let peak = 0;
        for (let i = 0; i < this.levelBuf.length; i++) {
          const d = Math.abs(this.levelBuf[i] - 128);
          if (d > peak) peak = d;
        }
        const nowSpeaking = peak > 7;
        if (nowSpeaking !== this.speaking) {
          this.speaking = nowSpeaking;
          this.signaling.sendSpeaking(nowSpeaking);
          this.emit();
        }
      }, 120);
    } catch {
      // Ses seviyesi göstergesi olmadan da sohbet çalışmaya devam eder
    }
  }

  private teardownAnalyser(): void {
    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    this.analyser = null;
    this.levelBuf = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }

  public setTransmitting(active: boolean): void {
    if (!this.enabled || !this.localStream) return;
    if (this.transmitting === active) return;
    this.transmitting = active;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = active;
    });
    if (active && this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => undefined);
    }
    if (!active && this.speaking) {
      this.speaking = false;
      this.signaling.sendSpeaking(false);
    }
    this.emit();
  }

  public setPeerMuted(peerId: string, muted: boolean): void {
    if (muted) {
      this.mutedPeers.add(peerId);
    } else {
      this.mutedPeers.delete(peerId);
    }
    const audio = this.audioEls.get(peerId);
    if (audio) audio.muted = muted;
    this.emit();
  }

  public handleRemoteSpeaking(peerId: string, speaking: boolean): void {
    if (speaking) {
      this.speakingPeers.add(peerId);
    } else {
      this.speakingPeers.delete(peerId);
    }
    this.emit();
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: getConfiguredIceServers() });
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.signaling.sendIce(peerId, JSON.stringify(e.candidate.toJSON()));
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      let audio = this.audioEls.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.style.display = 'none';
        document.body.appendChild(audio);
        this.audioEls.set(peerId, audio);
      }
      audio.srcObject = stream;
      audio.muted = this.mutedPeers.has(peerId);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.removePeer(peerId);
      }
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  private async connectToPeer(peerId: string): Promise<void> {
    if (!this.enabled) return;
    try {
      const pc = this.getOrCreatePeer(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (offer.sdp) {
        this.signaling.sendOffer(peerId, offer.sdp);
      }
    } catch {
      this.error = 'Karşı oyuncuyla ses bağlantısı kurulamadı.';
      this.emit();
    }
  }

  public async handleOffer(from: string, sdp: string): Promise<void> {
    if (!this.enabled) return;
    try {
      const pc = this.getOrCreatePeer(from);
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (answer.sdp) {
        this.signaling.sendAnswer(from, answer.sdp);
      }
    } catch {
      // Hatalı SDP teklifini sessizce yok say
    }
  }

  public async handleAnswer(from: string, sdp: string): Promise<void> {
    const pc = this.peers.get(from);
    if (!pc) return;
    try {
      await pc.setRemoteDescription({ type: 'answer', sdp });
    } catch {
      // Hatalı SDP yanıtını sessizce yok say
    }
  }

  public async handleIce(from: string, candidateJson: string): Promise<void> {
    const pc = this.peers.get(from);
    if (!pc) return;
    try {
      const parsed = JSON.parse(candidateJson) as RTCIceCandidateInit;
      await pc.addIceCandidate(parsed);
    } catch {
      // Geçersiz ICE adayını yok say
    }
  }

  public removePeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const audio = this.audioEls.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      this.audioEls.delete(peerId);
    }
    this.speakingPeers.delete(peerId);
  }

  public disable(): void {
    if (this.speaking) {
      this.signaling.sendSpeaking(false);
    }
    this.enabled = false;
    this.transmitting = false;
    this.speaking = false;
    this.teardownAnalyser();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const id of [...this.peers.keys()]) {
      this.removePeer(id);
    }
    this.speakingPeers.clear();
    this.emit();
  }

  public dispose(): void {
    this.disable();
    this.mutedPeers.clear();
  }
}
