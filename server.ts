import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomManager } from './server/roomManager.ts';
import { createLeaderboardStore } from './server/leaderboardStore.ts';
import { getCurrentWeekKey } from './src/game/elo.ts';
import {
  MAX_MSG_BYTES,
  ONLINE_EMOTES,
  WS_PATH,
  validateClientMessage,
  type ServerToClientMessage,
} from './src/game/networkTypes.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ROOT_DIR = import.meta.dirname;
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

const roomManager = new RoomManager();
const leaderboardStore = createLeaderboardStore();
const sockets = new Map<string, WebSocket>();
const rateState = new Map<string, { count: number; resetAt: number }>();
const emoteRateState = new Map<string, number>();

const MAX_MSGS_PER_SEC = 90;
const EMOTE_COOLDOWN_MS = 1400;

function send(ws: WebSocket | undefined, msg: ServerToClientMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function broadcastRoom(memberIds: string[], msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const id of memberIds) {
    if (excludeId && id === excludeId) continue;
    const ws = sockets.get(id);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function broadcastRoomList(): void {
  const msg: ServerToClientMessage = {
    type: 'room:list',
    rooms: roomManager.listPublicRooms(),
  };
  const payload = JSON.stringify(msg);
  for (const ws of sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function allowRate(playerId: string): boolean {
  const now = Date.now();
  const cur = rateState.get(playerId);
  if (!cur || now >= cur.resetAt) {
    rateState.set(playerId, { count: 1, resetAt: now + 1000 });
    return true;
  }
  if (cur.count >= MAX_MSGS_PER_SEC) return false;
  cur.count += 1;
  return true;
}

function allowEmoteRate(playerId: string): boolean {
  const now = Date.now();
  const last = emoteRateState.get(playerId) ?? 0;
  if (now - last < EMOTE_COOLDOWN_MS) return false;
  emoteRateState.set(playerId, now);
  return true;
}

const apiRateState = new Map<string, { count: number; resetAt: number }>();

function allowRoomsApiRate(ip: string): boolean {
  const now = Date.now();
  const cur = apiRateState.get(ip);
  if (!cur || now >= cur.resetAt) {
    apiRateState.set(ip, { count: 1, resetAt: now + 10_000 });
    return true;
  }
  if (cur.count >= 30) return false;
  cur.count += 1;
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, onlinePlayers: sockets.size });
});

app.options('/api/rooms', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.status(204).end();
});

app.get('/api/rooms', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!allowRoomsApiRate(ip)) {
    res.status(429).json({ error: 'Çok sık istek gönderildi. Lütfen biraz bekle.' });
    return;
  }
  res.json({ rooms: roomManager.listPublicRooms() });
});

app.get('/api/leaderboard', async (req, res) => {
  try {
    const scope = req.query.scope === 'all' ? 'all' : 'weekly';
    const rawLimit = Number(req.query.limit ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 25;
    const weekKey = getCurrentWeekKey();
    const entries = await leaderboardStore.getTop({ scope, weekKey, limit });
    res.json({
      scope,
      weekKey,
      backend: leaderboardStore.backend,
      entries,
    });
  } catch {
    res.status(500).json({ error: 'Liderlik tablosu yüklenemedi.' });
  }
});

const httpServer = http.createServer(app);
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_MSG_BYTES,
});

httpServer.on('upgrade', (request, socket, head) => {
  let pathname = '/';
  try {
    pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  } catch {
    socket.destroy();
    return;
  }

  if (pathname !== WS_PATH) {
    if (IS_PROD) {
      socket.destroy();
    }
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', (ws) => {
  const playerId = crypto.randomUUID();
  sockets.set(playerId, ws);

  send(ws, { type: 'welcome', playerId });
  send(ws, { type: 'room:list', rooms: roomManager.listPublicRooms() });

  ws.on('message', (data) => {
    if (!allowRate(playerId)) {
      send(ws, { type: 'error', message: 'Çok sık mesaj gönderildi.' });
      return;
    }

    let parsed: unknown;
    try {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      parsed = JSON.parse(text);
    } catch {
      return;
    }

    const msg = validateClientMessage(parsed);
    if (!msg) return;

    switch (msg.type) {
      case 'ping':
        send(ws, { type: 'pong', ts: msg.ts });
        break;
      case 'room:list':
        send(ws, { type: 'room:list', rooms: roomManager.listPublicRooms() });
        break;
      case 'room:create': {
        const res = roomManager.createRoom(
          playerId,
          msg.name,
          msg.targetScore,
          Boolean(msg.equalRackets),
          msg.ruleMode === 'official' ? 'official' : 'casual',
          msg.winnerStays ?? true,
          msg.partyModifiers,
          {
            isPublic: msg.isPublic,
            roomName: msg.roomName,
            arenaId: msg.arenaId,
            ballColor: msg.ballColor,
            tableTheme: msg.tableTheme,
          },
        );
        if (!res.ok) {
          send(ws, { type: 'error', message: res.error });
          return;
        }
        send(ws, { type: 'room:joined', room: res.room, role: res.role });
        broadcastRoomList();
        break;
      }
      case 'room:join': {
        const res = roomManager.joinRoom(playerId, msg.code, msg.name);
        if (!res.ok) {
          send(ws, { type: 'error', message: res.error });
          return;
        }
        send(ws, { type: 'room:joined', room: res.room, role: res.role });
        broadcastRoom(res.memberIds, { type: 'room:update', room: res.room }, playerId);
        broadcastRoomList();
        break;
      }
      case 'room:quick_match': {
        const res = roomManager.quickMatch(playerId, msg.name);
        if (!res.ok) {
          send(ws, { type: 'error', message: res.error });
          return;
        }
        send(ws, { type: 'room:joined', room: res.room, role: res.role });
        if (!res.created) {
          broadcastRoom(res.memberIds, { type: 'room:update', room: res.room }, playerId);
        }
        broadcastRoomList();
        break;
      }
      case 'room:ready': {
        const res = roomManager.setReady(playerId, msg.ready);
        if (!res) return;
        broadcastRoom(res.memberIds, { type: 'room:update', room: res.room });
        break;
      }
      case 'room:modifiers': {
        const res = roomManager.setModifiers(playerId, msg.modifiers);
        if (!res.ok) {
          send(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoom(res.memberIds, { type: 'room:update', room: res.room });
        broadcastRoomList();
        break;
      }
      case 'room:table_theme': {
        const res = roomManager.setTableTheme(playerId, msg.tableTheme);
        if (!res.ok) {
          send(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoom(res.memberIds, { type: 'room:update', room: res.room });
        break;
      }
      case 'room:start': {
        const res = roomManager.startMatch(playerId);
        if (!res.ok) {
          send(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoom(res.memberIds, { type: 'match:start', room: res.room });
        broadcastRoomList();
        break;
      }
      case 'room:emote': {
        const membership = roomManager.getRoomByPlayer(playerId);
        if (!membership) return;
        if (!allowEmoteRate(playerId)) {
          send(ws, { type: 'error', message: 'Çok hızlı ifade gönderiyorsun, biraz bekle.' });
          return;
        }
        const player = membership.room.players.find((p) => p.id === playerId);
        const def = ONLINE_EMOTES.find((e) => e.slot === msg.slot);
        if (!player || !def) return;
        broadcastRoom(membership.memberIds, {
          type: 'room:emote',
          emote: {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            playerId,
            name: player.name,
            role: membership.role,
            slot: def.slot,
            icon: def.icon,
            text: def.text,
            ts: Date.now(),
          },
        });
        break;
      }
      case 'room:leave': {
        const res = roomManager.leaveRoom(playerId);
        send(ws, { type: 'room:left' });
        if (res && res.room) {
          broadcastRoom(res.remainingIds, { type: 'peer:left', name: res.removedName });
          broadcastRoom(res.remainingIds, { type: 'room:update', room: res.room });
        }
        broadcastRoomList();
        break;
      }
      case 'match:paddle': {
        const membership = roomManager.getRoomByPlayer(playerId);
        if (!membership || membership.room.status !== 'playing' || membership.role === 'spectator') {
          return;
        }
        broadcastRoom(
          membership.memberIds,
          { type: 'match:paddle', from: membership.role, payload: msg.payload },
          playerId,
        );
        break;
      }
      case 'match:snapshot': {
        const membership = roomManager.getRoomByPlayer(playerId);
        if (!membership || membership.role !== 'host') return;
        roomManager.recordSnapshot(playerId, msg.payload);
        broadcastRoom(
          membership.memberIds,
          { type: 'match:snapshot', payload: msg.payload },
          playerId,
        );
        if (msg.payload.phase === 'bitti') {
          const outcome = roomManager.markEnded(playerId, msg.payload.winner, msg.payload);
          if (outcome.ok) {
            for (const claim of outcome.claims) {
              send(sockets.get(claim.playerId), { type: 'reward:claim', claim });
            }
            if (outcome.ranked) {
              void leaderboardStore.recordRankedResult(outcome.ranked).catch(() => {
                // ELO kaydı başarısız olursa maç akışını engelleme
              });
            }
          } else if (outcome.rejectedPlayerIds.length > 0 && outcome.reason) {
            for (const targetId of outcome.rejectedPlayerIds) {
              send(sockets.get(targetId), {
                type: 'reward:rejected',
                matchId: outcome.matchId,
                reason: outcome.reason,
              });
            }
          }
        }
        break;
      }
      case 'match:claim_reward': {
        const res = roomManager.claimReward(playerId, msg.matchId);
        if (res.ok) {
          send(ws, { type: 'reward:claim', claim: res.claim });
        } else {
          send(ws, { type: 'reward:rejected', matchId: res.matchId, reason: res.reason });
        }
        break;
      }
      case 'match:action': {
        const membership = roomManager.getRoomByPlayer(playerId);
        if (!membership || membership.room.status !== 'playing' || membership.role === 'spectator') {
          return;
        }
        broadcastRoom(
          membership.memberIds,
          { type: 'match:action', from: membership.role, action: msg.action },
          playerId,
        );
        break;
      }
      case 'match:rematch': {
        const res = roomManager.rematch(playerId);
        if (!res) return;
        broadcastRoom(res.memberIds, { type: 'room:update', room: res.room });
        broadcastRoom(res.memberIds, { type: 'match:start', room: res.room });
        broadcastRoomList();
        break;
      }
      case 'rtc:offer':
      case 'rtc:answer':
      case 'rtc:ice': {
        const membership = roomManager.getRoomByPlayer(playerId);
        if (!membership || msg.to === playerId || !membership.memberIds.includes(msg.to)) {
          return;
        }
        const targetWs = sockets.get(msg.to);
        if (msg.type === 'rtc:offer') {
          send(targetWs, { type: 'rtc:offer', from: playerId, sdp: msg.sdp });
        } else if (msg.type === 'rtc:answer') {
          send(targetWs, { type: 'rtc:answer', from: playerId, sdp: msg.sdp });
        } else {
          send(targetWs, { type: 'rtc:ice', from: playerId, candidate: msg.candidate });
        }
        break;
      }
      case 'rtc:speaking': {
        const membership = roomManager.getRoomByPlayer(playerId);
        if (!membership) return;
        broadcastRoom(
          membership.memberIds,
          { type: 'rtc:speaking', from: playerId, speaking: msg.speaking },
          playerId,
        );
        break;
      }
    }
  });

  const handleDisconnect = () => {
    sockets.delete(playerId);
    rateState.delete(playerId);
    emoteRateState.delete(playerId);
    const res = roomManager.leaveRoom(playerId);
    if (res && res.room) {
      broadcastRoom(res.remainingIds, { type: 'peer:left', name: res.removedName });
      broadcastRoom(res.remainingIds, { type: 'room:update', room: res.room });
    }
    broadcastRoomList();
  };

  ws.on('close', handleDisconnect);
  ws.on('error', handleDisconnect);
});

async function startServer() {
  if (IS_PROD && fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get(/^(?!\/api\/|\/ws$).*/, (_req, res) => {
      const indexFile = path.resolve(DIST_DIR, 'index.html');
      if (indexFile.startsWith(DIST_DIR + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SpinRoom server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
