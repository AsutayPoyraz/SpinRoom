import type { BallColor, Side } from './types.ts';
import { sanitizePartyModifiers, type PartyModifiers } from './partyModifiers.ts';
import { sanitizeLabelText, sanitizeTableTheme, type NetTableCustomTheme } from './customDesign.ts';

export const WS_PATH = '/ws';
export const MAX_MSG_BYTES = 16384;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{4,8}$/;
export const MAX_PLAYER_NAME_LEN = 24;
export const MAX_ROOM_PLAYERS = 4;

export type NetRole = 'host' | 'guest' | 'spectator';

export type EmoteSlot = 1 | 2 | 3 | 4;

export const ONLINE_EMOTES: readonly { slot: EmoteSlot; icon: string; text: string }[] = [
  { slot: 1, icon: '👏', text: 'Harika vuruş!' },
  { slot: 2, icon: '🔥', text: 'Müthiş ralli!' },
  { slot: 3, icon: '😅', text: 'Neredeyse!' },
  { slot: 4, icon: '🤝', text: 'İyi oyun!' },
] as const;

export interface NetEmoteEvent {
  id: string;
  playerId: string;
  name: string;
  role: NetRole;
  slot: EmoteSlot;
  icon: string;
  text: string;
  ts: number;
}

export interface NetPlayerInfo {
  id: string;
  name: string;
  role: NetRole;
  ready: boolean;
  connected: boolean;
  seatIndex?: number;
}

export interface NetRoomSummary {
  code: string;
  roomName?: string;
  hostName: string;
  arenaId?: string;
  isPublic?: boolean;
  targetScore: number;
  equalRackets?: boolean;
  ruleMode?: 'casual' | 'official';
  winnerStays?: boolean;
  partyModifiers?: PartyModifiers;
  playerCount: number;
  maxPlayers?: number;
  status: 'waiting' | 'playing' | 'ended';
}

export interface NetRoomState {
  code: string;
  roomName?: string;
  arenaId?: string;
  isPublic?: boolean;
  ballColor?: BallColor;
  tableTheme?: NetTableCustomTheme;
  targetScore: number;
  equalRackets?: boolean;
  ruleMode?: 'casual' | 'official';
  winnerStays?: boolean;
  partyModifiers?: PartyModifiers;
  currentMatchId?: string;
  status: 'waiting' | 'playing' | 'ended';
  players: NetPlayerInfo[];
}

export interface NetRewardClaim {
  matchId: string;
  playerId: string;
  won: boolean;
  base: number;
  rallyBonus: number;
  total: number;
  reason: string;
  issuedAt: number;
  signature: string;
}

export interface NetPaddlePayload {
  x: number;
  y: number;
  z: number;
  swing: boolean;
  seq: number;
}

export interface NetBallSnapshot {
  bx: number;
  by: number;
  bz: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  hostScore: number;
  guestScore: number;
  server: 'host' | 'guest';
  phase: 'servis' | 'ralli' | 'top_alma' | 'bitti';
  winner: 'host' | 'guest' | null;
  rally: number;
  bestRally?: number;
  lastPointMsg: string;
  b2?: { x: number; y: number; z: number } | null;
  t: number;
}

export type ClientToServerMessage =
  | {
      type: 'room:create';
      name: string;
      roomName?: string;
      arenaId?: string;
      isPublic?: boolean;
      ballColor?: BallColor;
      tableTheme?: NetTableCustomTheme;
      targetScore: number;
      equalRackets?: boolean;
      ruleMode?: 'casual' | 'official';
      winnerStays?: boolean;
      partyModifiers?: PartyModifiers;
    }
  | { type: 'room:join'; code: string; name: string }
  | { type: 'room:quick_match'; name: string }
  | { type: 'room:leave' }
  | { type: 'room:list' }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'room:modifiers'; modifiers: PartyModifiers }
  | { type: 'room:table_theme'; tableTheme: NetTableCustomTheme }
  | { type: 'room:start' }
  | { type: 'room:emote'; slot: EmoteSlot }
  | { type: 'match:paddle'; payload: NetPaddlePayload }
  | { type: 'match:snapshot'; payload: NetBallSnapshot }
  | { type: 'match:action'; action: 'serve_or_swing' }
  | { type: 'match:claim_reward'; matchId: string }
  | { type: 'match:rematch' }
  | { type: 'rtc:offer'; to: string; sdp: string }
  | { type: 'rtc:answer'; to: string; sdp: string }
  | { type: 'rtc:ice'; to: string; candidate: string }
  | { type: 'rtc:speaking'; speaking: boolean }
  | { type: 'ping'; ts: number };

export type ServerToClientMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'room:list'; rooms: NetRoomSummary[] }
  | { type: 'room:joined'; room: NetRoomState; role: NetRole }
  | { type: 'room:update'; room: NetRoomState }
  | { type: 'room:left' }
  | { type: 'peer:left'; name: string }
  | { type: 'room:emote'; emote: NetEmoteEvent }
  | { type: 'match:start'; room: NetRoomState }
  | { type: 'match:paddle'; from: NetRole; payload: NetPaddlePayload }
  | { type: 'match:snapshot'; payload: NetBallSnapshot }
  | { type: 'match:action'; from: NetRole; action: 'serve_or_swing' }
  | { type: 'reward:claim'; claim: NetRewardClaim }
  | { type: 'reward:rejected'; matchId: string; reason: string }
  | { type: 'rtc:offer'; from: string; sdp: string }
  | { type: 'rtc:answer'; from: string; sdp: string }
  | { type: 'rtc:ice'; from: string; candidate: string }
  | { type: 'rtc:speaking'; from: string; speaking: boolean }
  | { type: 'pong'; ts: number }
  | { type: 'error'; message: string };

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Oyuncu';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_PLAYER_NAME_LEN);
  return cleaned.length > 0 ? cleaned : 'Oyuncu';
}

export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return ROOM_CODE_REGEX.test(code) ? code : null;
}

export function clampNetNum(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function clampTargetScoreNet(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 11;
  return Math.max(3, Math.min(21, Math.round(raw)));
}

export function validateClientMessage(raw: unknown): ClientToServerMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const msg = raw as Record<string, unknown>;
  switch (msg.type) {
    case 'room:create': {
      const safeName = sanitizePlayerName(msg.name);
      const allowedArenas = new Set([
        'living_room',
        'rooftop_night',
        'neon_loft',
        'sunny_park',
      ]);
      const base: Extract<ClientToServerMessage, { type: 'room:create' }> = {
        type: 'room:create',
        name: safeName,
        targetScore: clampTargetScoreNet(msg.targetScore),
        equalRackets: Boolean(msg.equalRackets),
        ruleMode: msg.ruleMode === 'official' ? 'official' : 'casual',
        winnerStays: msg.winnerStays === undefined ? true : Boolean(msg.winnerStays),
      };
      if (msg.roomName !== undefined) {
        const roomName = sanitizeLabelText(msg.roomName, 28);
        if (roomName) base.roomName = roomName;
      }
      if (typeof msg.arenaId === 'string' && allowedArenas.has(msg.arenaId)) {
        base.arenaId = msg.arenaId;
      }
      if (msg.isPublic !== undefined) {
        base.isPublic = Boolean(msg.isPublic);
      }
      if (msg.ballColor === 'white' || msg.ballColor === 'orange') {
        base.ballColor = msg.ballColor;
      }
      if (msg.tableTheme !== undefined) {
        base.tableTheme = sanitizeTableTheme(msg.tableTheme);
      }
      if (msg.partyModifiers !== undefined) {
        base.partyModifiers = sanitizePartyModifiers(msg.partyModifiers);
      }
      return base;
    }
    case 'room:join': {
      const code = normalizeRoomCode(msg.code);
      if (!code) return null;
      return {
        type: 'room:join',
        code,
        name: sanitizePlayerName(msg.name),
      };
    }
    case 'room:quick_match':
      return {
        type: 'room:quick_match',
        name: sanitizePlayerName(msg.name),
      };
    case 'room:leave':
      return { type: 'room:leave' };
    case 'room:list':
      return { type: 'room:list' };
    case 'room:ready':
      return { type: 'room:ready', ready: Boolean(msg.ready) };
    case 'room:modifiers':
      return { type: 'room:modifiers', modifiers: sanitizePartyModifiers(msg.modifiers) };
    case 'room:table_theme':
      return { type: 'room:table_theme', tableTheme: sanitizeTableTheme(msg.tableTheme) };
    case 'room:start':
      return { type: 'room:start' };
    case 'room:emote': {
      const slot = Number(msg.slot);
      if (slot !== 1 && slot !== 2 && slot !== 3 && slot !== 4) return null;
      return { type: 'room:emote', slot };
    }
    case 'match:paddle': {
      const p = msg.payload as Record<string, unknown> | undefined;
      if (!p || typeof p !== 'object') return null;
      return {
        type: 'match:paddle',
        payload: {
          x: clampNetNum(p.x, -2.2, 2.2, 0),
          y: clampNetNum(p.y, 0.4, 2.2, 0.95),
          z: clampNetNum(p.z, -2.8, 2.8, 1.55),
          swing: Boolean(p.swing),
          seq: Math.max(0, Math.floor(clampNetNum(p.seq, 0, 1e9, 0))),
        },
      };
    }
    case 'match:snapshot': {
      const p = msg.payload as Record<string, unknown> | undefined;
      if (!p || typeof p !== 'object') return null;
      const phase =
        p.phase === 'servis' || p.phase === 'ralli' || p.phase === 'top_alma' || p.phase === 'bitti'
          ? p.phase
          : 'ralli';
      const server = p.server === 'guest' ? 'guest' : 'host';
      const winner: 'host' | 'guest' | null =
        p.winner === 'host' || p.winner === 'guest' ? p.winner : null;
      return {
        type: 'match:snapshot',
        payload: {
          bx: clampNetNum(p.bx, -8, 8, 0),
          by: clampNetNum(p.by, -2, 6, 0.9),
          bz: clampNetNum(p.bz, -8, 8, 0),
          vx: clampNetNum(p.vx, -25, 25, 0),
          vy: clampNetNum(p.vy, -25, 25, 0),
          vz: clampNetNum(p.vz, -25, 25, 0),
          spinX: clampNetNum(p.spinX, -60, 60, 0),
          spinZ: clampNetNum(p.spinZ, -60, 60, 0),
          hostScore: Math.max(0, Math.floor(clampNetNum(p.hostScore, 0, 99, 0))),
          guestScore: Math.max(0, Math.floor(clampNetNum(p.guestScore, 0, 99, 0))),
          server,
          phase,
          winner,
          rally: Math.max(0, Math.floor(clampNetNum(p.rally, 0, 999, 0))),
          ...(p.bestRally !== undefined
            ? { bestRally: Math.max(0, Math.floor(clampNetNum(p.bestRally, 0, 999, 0))) }
            : {}),
          lastPointMsg:
            typeof p.lastPointMsg === 'string'
              ? p.lastPointMsg.replace(/[\u0000-\u001f<>]/g, '').slice(0, 64)
              : '',
          ...(p.b2 && typeof p.b2 === 'object'
            ? {
                b2: {
                  x: clampNetNum((p.b2 as Record<string, unknown>).x, -8, 8, 0),
                  y: clampNetNum((p.b2 as Record<string, unknown>).y, -2, 6, 0.9),
                  z: clampNetNum((p.b2 as Record<string, unknown>).z, -8, 8, 0),
                },
              }
            : p.b2 === null
              ? { b2: null }
              : {}),
          t: clampNetNum(p.t, 0, 1e15, 0),
        },
      };
    }
    case 'match:action':
      if (msg.action !== 'serve_or_swing') return null;
      return { type: 'match:action', action: 'serve_or_swing' };
    case 'match:claim_reward': {
      if (typeof msg.matchId !== 'string') return null;
      const matchId = msg.matchId.trim();
      if (matchId.length < 6 || matchId.length > 64) return null;
      return { type: 'match:claim_reward', matchId };
    }
    case 'match:rematch':
      return { type: 'match:rematch' };
    case 'rtc:offer':
      if (
        typeof msg.to !== 'string' ||
        msg.to.length < 1 ||
        msg.to.length > 64 ||
        typeof msg.sdp !== 'string' ||
        msg.sdp.length < 1 ||
        msg.sdp.length > 12000
      ) {
        return null;
      }
      return { type: 'rtc:offer', to: msg.to, sdp: msg.sdp };
    case 'rtc:answer':
      if (
        typeof msg.to !== 'string' ||
        msg.to.length < 1 ||
        msg.to.length > 64 ||
        typeof msg.sdp !== 'string' ||
        msg.sdp.length < 1 ||
        msg.sdp.length > 12000
      ) {
        return null;
      }
      return { type: 'rtc:answer', to: msg.to, sdp: msg.sdp };
    case 'rtc:ice':
      if (
        typeof msg.to !== 'string' ||
        msg.to.length < 1 ||
        msg.to.length > 64 ||
        typeof msg.candidate !== 'string' ||
        msg.candidate.length < 1 ||
        msg.candidate.length > 2048
      ) {
        return null;
      }
      return { type: 'rtc:ice', to: msg.to, candidate: msg.candidate };
    case 'rtc:speaking':
      return { type: 'rtc:speaking', speaking: Boolean(msg.speaking) };
    case 'ping':
      return { type: 'ping', ts: clampNetNum(msg.ts, 0, 1e15, 0) };
    default:
      return null;
  }
}

export function roleToSide(role: NetRole, viewerRole: NetRole): Side {
  return role === viewerRole ? 'player' : 'opponent';
}
