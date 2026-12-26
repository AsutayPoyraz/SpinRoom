import {
  WS_PATH,
  type ClientToServerMessage,
  type EmoteSlot,
  type NetBallSnapshot,
  type NetEmoteEvent,
  type NetPaddlePayload,
  type NetRewardClaim,
  type NetRole,
  type NetRoomState,
  type NetRoomSummary,
  type ServerToClientMessage,
} from './networkTypes';
import type { PartyModifiers } from './partyModifiers';
import type { NetTableCustomTheme } from './customDesign';
import type { BallColor } from './types';

export interface NetClientHandlers {
  onConnectionChange?: (connected: boolean) => void;
  onRoomList?: (rooms: NetRoomSummary[]) => void;
  onRoomJoined?: (room: NetRoomState, role: NetRole) => void;
  onRoomUpdate?: (room: NetRoomState, role: NetRole | null) => void;
  onRoomLeft?: () => void;
  onPeerLeft?: (name: string) => void;
  onEmote?: (emote: NetEmoteEvent) => void;
  onMatchStart?: (room: NetRoomState, role: NetRole | null) => void;
  onRemotePaddle?: (from: NetRole, payload: NetPaddlePayload) => void;
  onSnapshot?: (snapshot: NetBallSnapshot) => void;
  onRemoteAction?: (from: NetRole, action: 'serve_or_swing') => void;
  onRewardClaim?: (claim: NetRewardClaim) => void;
  onRewardRejected?: (matchId: string, reason: string) => void;
  onRtcOffer?: (from: string, sdp: string) => void;
  onRtcAnswer?: (from: string, sdp: string) => void;
  onRtcIce?: (from: string, candidate: string) => void;
  onRtcSpeaking?: (from: string, speaking: boolean) => void;
  onPing?: (rttMs: number) => void;
  onError?: (message: string) => void;
}

function defaultWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${WS_PATH}`;
}

export class SpinRoomNetClient {
  private ws: WebSocket | null = null;
  private handlers: NetClientHandlers = {};
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private closedManually = false;
  private paddleSeq = 0;
  private lastPaddleSentAt = 0;
  private lastSnapshotSentAt = 0;
  public connected = false;
  public playerId: string | null = null;
  public currentRoom: NetRoomState | null = null;
  public role: NetRole | null = null;
  public rttMs: number | null = null;

  public setHandlers(handlers: NetClientHandlers): void {
    this.handlers = handlers;
  }

  private syncMyRole(room: NetRoomState): NetRole | null {
    if (!this.playerId) return this.role;
    const me = room.players.find((p) => p.id === this.playerId);
    if (me) this.role = me.role;
    return this.role;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedManually = false;
    try {
      const ws = new WebSocket(defaultWsUrl());
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.handlers.onConnectionChange?.(true);
        this.sendPing();
        this.startPingLoop();
        this.send({ type: 'room:list' });
      });

      ws.addEventListener('message', (ev) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        } catch {
          return;
        }
        this.handleMessage(msg);
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this.ws = null;
        this.stopPingLoop();
        this.handlers.onConnectionChange?.(false);
        if (!this.closedManually && this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, 2200);
        }
      });

      ws.addEventListener('error', () => {
        this.handlers.onError?.('Sunucu bağlantısı kurulamadı.');
      });
    } catch {
      this.handlers.onError?.('WebSocket başlatılamadı.');
    }
  }

  private handleMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.playerId = msg.playerId;
        break;
      case 'pong': {
        const rtt = Math.max(1, Math.round(performance.now() - msg.ts));
        this.rttMs = rtt;
        this.handlers.onPing?.(rtt);
        break;
      }
      case 'room:list':
        this.handlers.onRoomList?.(msg.rooms);
        break;
      case 'room:joined':
        this.currentRoom = msg.room;
        this.role = msg.role;
        this.handlers.onRoomJoined?.(msg.room, msg.role);
        break;
      case 'room:update': {
        this.currentRoom = msg.room;
        const myRole = this.syncMyRole(msg.room);
        this.handlers.onRoomUpdate?.(msg.room, myRole);
        break;
      }
      case 'room:left':
        this.currentRoom = null;
        this.role = null;
        this.handlers.onRoomLeft?.();
        break;
      case 'peer:left':
        this.handlers.onPeerLeft?.(msg.name);
        break;
      case 'room:emote':
        this.handlers.onEmote?.(msg.emote);
        break;
      case 'match:start': {
        this.currentRoom = msg.room;
        const myRole = this.syncMyRole(msg.room);
        this.handlers.onMatchStart?.(msg.room, myRole);
        break;
      }
      case 'match:paddle':
        this.handlers.onRemotePaddle?.(msg.from, msg.payload);
        break;
      case 'match:snapshot':
        this.handlers.onSnapshot?.(msg.payload);
        break;
      case 'match:action':
        this.handlers.onRemoteAction?.(msg.from, msg.action);
        break;
      case 'reward:claim':
        this.handlers.onRewardClaim?.(msg.claim);
        break;
      case 'reward:rejected':
        this.handlers.onRewardRejected?.(msg.matchId, msg.reason);
        break;
      case 'rtc:offer':
        this.handlers.onRtcOffer?.(msg.from, msg.sdp);
        break;
      case 'rtc:answer':
        this.handlers.onRtcAnswer?.(msg.from, msg.sdp);
        break;
      case 'rtc:ice':
        this.handlers.onRtcIce?.(msg.from, msg.candidate);
        break;
      case 'rtc:speaking':
        this.handlers.onRtcSpeaking?.(msg.from, msg.speaking);
        break;
      case 'error':
        this.handlers.onError?.(msg.message);
        break;
    }
  }

  private send(msg: ClientToServerMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  private sendPing(): void {
    this.send({ type: 'ping', ts: performance.now() });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => this.sendPing(), 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public requestRoomList(): void {
    this.send({ type: 'room:list' });
  }

  public createRoom(
    name: string,
    targetScore: number,
    equalRackets = false,
    ruleMode: 'casual' | 'official' = 'casual',
    winnerStays = true,
    partyModifiers?: PartyModifiers,
    opts?: {
      isPublic?: boolean;
      roomName?: string;
      arenaId?: string;
      ballColor?: BallColor;
      tableTheme?: NetTableCustomTheme;
    },
  ): void {
    this.send({
      type: 'room:create',
      name,
      targetScore,
      equalRackets,
      ruleMode,
      winnerStays,
      ...(partyModifiers ? { partyModifiers } : {}),
      ...(opts?.isPublic !== undefined ? { isPublic: opts.isPublic } : {}),
      ...(opts?.roomName ? { roomName: opts.roomName } : {}),
      ...(opts?.arenaId ? { arenaId: opts.arenaId } : {}),
      ...(opts?.ballColor ? { ballColor: opts.ballColor } : {}),
      ...(opts?.tableTheme ? { tableTheme: opts.tableTheme } : {}),
    });
  }

  public setTableTheme(tableTheme: NetTableCustomTheme): void {
    this.send({ type: 'room:table_theme', tableTheme });
  }

  public setModifiers(modifiers: PartyModifiers): void {
    this.send({ type: 'room:modifiers', modifiers });
  }

  public joinRoom(code: string, name: string): void {
    this.send({ type: 'room:join', code, name });
  }

  public quickMatch(name: string): void {
    this.send({ type: 'room:quick_match', name });
  }

  public sendEmote(slot: EmoteSlot): void {
    this.send({ type: 'room:emote', slot });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'room:ready', ready });
  }

  public startMatch(): void {
    this.send({ type: 'room:start' });
  }

  public sendRematch(): void {
    this.send({ type: 'match:rematch' });
  }

  public sendAction(action: 'serve_or_swing'): void {
    this.send({ type: 'match:action', action });
  }

  public requestRewardClaim(matchId: string): void {
    this.send({ type: 'match:claim_reward', matchId });
  }

  public sendRtcOffer(to: string, sdp: string): void {
    this.send({ type: 'rtc:offer', to, sdp });
  }

  public sendRtcAnswer(to: string, sdp: string): void {
    this.send({ type: 'rtc:answer', to, sdp });
  }

  public sendRtcIce(to: string, candidate: string): void {
    this.send({ type: 'rtc:ice', to, candidate });
  }

  public sendRtcSpeaking(speaking: boolean): void {
    this.send({ type: 'rtc:speaking', speaking });
  }

  /** ~30 Hz sınırlandırılmış raket konumu yayını */
  public sendPaddle(x: number, y: number, z: number, swing: boolean): void {
    const now = performance.now();
    if (!swing && now - this.lastPaddleSentAt < 33) return;
    this.lastPaddleSentAt = now;
    this.paddleSeq += 1;
    this.send({
      type: 'match:paddle',
      payload: { x, y, z, swing, seq: this.paddleSeq },
    });
  }

  /** Host otoriter top + skor anlık görüntüsü (~30 Hz) */
  public sendSnapshot(snapshot: NetBallSnapshot, force = false): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotSentAt < 33) return;
    this.lastSnapshotSentAt = now;
    this.send({ type: 'match:snapshot', payload: snapshot });
  }

  public disconnect(): void {
    this.closedManually = true;
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.currentRoom = null;
    this.role = null;
  }
}
