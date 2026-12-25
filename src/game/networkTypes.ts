import type { Side } from './types';

export const WS_PATH = '/ws';
export const MAX_MSG_BYTES = 16384;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{4,8}$/;
export const MAX_PLAYER_NAME_LEN = 24;

export type NetRole = 'host' | 'guest';

export interface NetPlayerInfo {
  id: string;
  name: string;
  role: NetRole;
  ready: boolean;
  connected: boolean;
}

export interface NetRoomSummary {
  code: string;
  hostName: string;
  targetScore: number;
  playerCount: number;
  status: 'waiting' | 'playing' | 'ended';
}

export interface NetRoomState {
  code: string;
  targetScore: number;
  status: 'waiting' | 'playing' | 'ended';
  players: NetPlayerInfo[];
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
  server: NetRole;
  phase: 'servis' | 'ralli' | 'top_alma' | 'bitti';
  winner: NetRole | null;
  rally: number;
  lastPointMsg: string;
  t: number;
}

export type ClientToServerMessage =
  | { type: 'room:create'; name: string; targetScore: number }
  | { type: 'room:join'; code: string; name: string }
  | { type: 'room:leave' }
  | { type: 'room:list' }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'room:start' }
  | { type: 'match:paddle'; payload: NetPaddlePayload }
  | { type: 'match:snapshot'; payload: NetBallSnapshot }
  | { type: 'match:action'; action: 'serve_or_swing' }
  | { type: 'match:rematch' }
  | { type: 'ping'; ts: number };

export type ServerToClientMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'room:list'; rooms: NetRoomSummary[] }
  | { type: 'room:joined'; room: NetRoomState; role: NetRole }
  | { type: 'room:update'; room: NetRoomState }
  | { type: 'room:left' }
  | { type: 'peer:left'; name: string }
  | { type: 'match:start'; room: NetRoomState }
  | { type: 'match:paddle'; from: NetRole; payload: NetPaddlePayload }
  | { type: 'match:snapshot'; payload: NetBallSnapshot }
  | { type: 'match:action'; from: NetRole; action: 'serve_or_swing' }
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
    case 'room:create':
      return {
        type: 'room:create',
        name: sanitizePlayerName(msg.name),
        targetScore: clampTargetScoreNet(msg.targetScore),
      };
    case 'room:join': {
      const code = normalizeRoomCode(msg.code);
      if (!code) return null;
      return {
        type: 'room:join',
        code,
        name: sanitizePlayerName(msg.name),
      };
    }
    case 'room:leave':
      return { type: 'room:leave' };
    case 'room:list':
      return { type: 'room:list' };
    case 'room:ready':
      return { type: 'room:ready', ready: Boolean(msg.ready) };
    case 'room:start':
      return { type: 'room:start' };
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
      const server: NetRole = p.server === 'guest' ? 'guest' : 'host';
      const winner: NetRole | null =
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
          lastPointMsg:
            typeof p.lastPointMsg === 'string'
              ? p.lastPointMsg.replace(/[\u0000-\u001f<>]/g, '').slice(0, 64)
              : '',
          t: clampNetNum(p.t, 0, 1e15, 0),
        },
      };
    }
    case 'match:action':
      if (msg.action !== 'serve_or_swing') return null;
      return { type: 'match:action', action: 'serve_or_swing' };
    case 'match:rematch':
      return { type: 'match:rematch' };
    case 'ping':
      return { type: 'ping', ts: clampNetNum(msg.ts, 0, 1e15, 0) };
    default:
      return null;
  }
}

export function roleToSide(role: NetRole, viewerRole: NetRole): Side {
  return role === viewerRole ? 'player' : 'opponent';
}
