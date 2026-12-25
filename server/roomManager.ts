import crypto from 'node:crypto';
import type {
  NetPlayerInfo,
  NetRole,
  NetRoomState,
  NetRoomSummary,
} from '../src/game/networkTypes';

interface InternalRoom {
  code: string;
  targetScore: number;
  status: 'waiting' | 'playing' | 'ended';
  players: NetPlayerInfo[];
  createdAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 200;

function generateCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private playerRoom = new Map<string, string>();

  private toState(room: InternalRoom): NetRoomState {
    return {
      code: room.code,
      targetScore: room.targetScore,
      status: room.status,
      players: room.players.map((p) => ({ ...p })),
    };
  }

  public getRoomByPlayer(playerId: string): {
    room: NetRoomState;
    role: NetRole;
    memberIds: string[];
  } | null {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) {
      this.playerRoom.delete(playerId);
      return null;
    }
    const me = room.players.find((p) => p.id === playerId);
    if (!me) return null;
    return {
      room: this.toState(room),
      role: me.role,
      memberIds: room.players.map((p) => p.id),
    };
  }

  public listPublicRooms(): NetRoomSummary[] {
    const list: NetRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.status === 'waiting' && room.players.length < 2) {
        const host = room.players.find((p) => p.role === 'host');
        list.push({
          code: room.code,
          hostName: host?.name ?? 'Ev Sahibi',
          targetScore: room.targetScore,
          playerCount: room.players.length,
          status: room.status,
        });
      }
    }
    return list.slice(0, 30);
  }

  public createRoom(
    playerId: string,
    name: string,
    targetScore: number,
  ): { ok: true; room: NetRoomState; role: NetRole } | { ok: false; error: string } {
    this.leaveRoom(playerId);
    if (this.rooms.size >= MAX_ROOMS) {
      return { ok: false, error: 'Sunucu şu an dolu. Lütfen daha sonra tekrar dene.' };
    }

    let code = generateCode();
    for (let i = 0; i < 8 && this.rooms.has(code); i++) {
      code = generateCode();
    }

    const room: InternalRoom = {
      code,
      targetScore,
      status: 'waiting',
      players: [
        {
          id: playerId,
          name,
          role: 'host',
          ready: true,
          connected: true,
        },
      ],
      createdAt: Date.now(),
    };
    this.rooms.set(code, room);
    this.playerRoom.set(playerId, code);
    return { ok: true, room: this.toState(room), role: 'host' };
  }

  public joinRoom(
    playerId: string,
    code: string,
    name: string,
  ):
    | { ok: true; room: NetRoomState; role: NetRole; memberIds: string[] }
    | { ok: false; error: string } {
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Oda bulunamadı. Kodu kontrol et.' };
    }
    if (room.players.some((p) => p.id === playerId)) {
      const me = room.players.find((p) => p.id === playerId)!;
      return {
        ok: true,
        room: this.toState(room),
        role: me.role,
        memberIds: room.players.map((p) => p.id),
      };
    }
    if (room.players.length >= 2) {
      return { ok: false, error: 'Bu oda dolu (2/2).' };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'Bu odada maç zaten başladı.' };
    }

    this.leaveRoom(playerId);
    room.players.push({
      id: playerId,
      name,
      role: 'guest',
      ready: false,
      connected: true,
    });
    this.playerRoom.set(playerId, code);
    return {
      ok: true,
      room: this.toState(room),
      role: 'guest',
      memberIds: room.players.map((p) => p.id),
    };
  }

  public setReady(
    playerId: string,
    ready: boolean,
  ): { room: NetRoomState; memberIds: string[] } | null {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;
    player.ready = ready;
    return { room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public startMatch(
    playerId: string,
  ):
    | { ok: true; room: NetRoomState; memberIds: string[] }
    | { ok: false; error: string } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { ok: false, error: 'Bir odada değilsin.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    const me = room.players.find((p) => p.id === playerId);
    if (!me || me.role !== 'host') {
      return { ok: false, error: 'Maçı yalnızca oda kurucusu başlatabilir.' };
    }
    if (room.players.length < 2) {
      return { ok: false, error: 'Maç için ikinci oyuncu bekleniyor.' };
    }
    room.status = 'playing';
    return { ok: true, room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public markEnded(playerId: string): void {
    const code = this.playerRoom.get(playerId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) return;
    const me = room.players.find((p) => p.id === playerId);
    if (!me || me.role !== 'host') return;
    room.status = 'ended';
  }

  public rematch(
    playerId: string,
  ): { room: NetRoomState; memberIds: string[] } | null {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || room.players.length < 2) return null;
    const me = room.players.find((p) => p.id === playerId);
    if (!me || me.role !== 'host') return null;
    room.status = 'playing';
    return { room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public leaveRoom(playerId: string): {
    removedName: string;
    remainingIds: string[];
    room: NetRoomState | null;
  } | null {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    this.playerRoom.delete(playerId);
    const room = this.rooms.get(code);
    if (!room) return null;

    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return null;
    const [removed] = room.players.splice(idx, 1);

    if (room.players.length === 0) {
      this.rooms.delete(code);
      return { removedName: removed.name, remainingIds: [], room: null };
    }

    // Kalan oyuncu artık oda kurucusu olur ve oda bekleme durumuna döner
    room.players[0].role = 'host';
    room.players[0].ready = true;
    room.status = 'waiting';
    return {
      removedName: removed.name,
      remainingIds: room.players.map((p) => p.id),
      room: this.toState(room),
    };
  }
}
