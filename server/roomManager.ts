import crypto from 'node:crypto';
import { calculateMatchReward } from '../src/game/economy';
import {
  DEFAULT_PARTY_MODIFIERS,
  hasActivePartyModifiers,
  sanitizePartyModifiers,
  type PartyModifiers,
} from '../src/game/partyModifiers';
import {
  assignDoublesSlots,
  type DoublesTeam,
  type RoomMode,
} from '../src/game/doublesRules';
import { isRankedMatchEligible } from '../src/game/elo';
import {
  MAX_ROOM_PLAYERS,
  type NetBallSnapshot,
  type NetPlayerInfo,
  type NetRewardClaim,
  type NetRole,
  type NetRoomState,
  type NetRoomSummary,
} from '../src/game/networkTypes';

interface ActiveMatchRecord {
  matchId: string;
  startedAt: number;
  hostId: string;
  guestId: string;
  targetScore: number;
  ruleMode: 'casual' | 'official';
  isPartyMatch: boolean;
  maxObservedRally: number;
  hostScore: number;
  guestScore: number;
  winner: 'host' | 'guest' | null;
  endedAt: number | null;
  claimedPlayerIds: Set<string>;
}

interface InternalRoom {
  code: string;
  targetScore: number;
  equalRackets: boolean;
  ruleMode: 'casual' | 'official';
  roomMode: RoomMode;
  winnerStays: boolean;
  partyModifiers: PartyModifiers;
  lastWinner: 'host' | 'guest' | null;
  status: 'waiting' | 'playing' | 'ended';
  players: NetPlayerInfo[];
  createdAt: number;
  activeMatch: ActiveMatchRecord | null;
}

export interface RoomManagerOptions {
  signingSecret?: string;
  minMatchDurationMs?: number;
}

export const DEFAULT_MIN_ONLINE_MATCH_MS = 8000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 200;

function resolveDefaultSecret(): string {
  const envSecret = process.env.REWARD_SIGNING_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  return crypto.randomBytes(32).toString('hex');
}

export function signRewardClaimPayload(
  secret: string,
  payload: Omit<NetRewardClaim, 'signature'>,
): string {
  const msg = `${payload.matchId}:${payload.playerId}:${payload.won ? 1 : 0}:${payload.total}:${payload.issuedAt}`;
  return crypto.createHmac('sha256', secret).update(msg).digest('hex');
}

export function verifyRewardClaimSignature(
  secret: string,
  claim: NetRewardClaim,
): boolean {
  if (!claim || typeof claim.signature !== 'string' || !/^[0-9a-f]{64}$/i.test(claim.signature)) {
    return false;
  }
  const expected = signRewardClaimPayload(secret, {
    matchId: claim.matchId,
    playerId: claim.playerId,
    won: claim.won,
    base: claim.base,
    rallyBonus: claim.rallyBonus,
    total: claim.total,
    reason: claim.reason,
    issuedAt: claim.issuedAt,
  });
  const a = Buffer.from(claim.signature, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function generateCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function reindexSpectatorSeats(players: NetPlayerInfo[]): void {
  let seat = 0;
  for (const p of players) {
    if (p.role === 'spectator') {
      p.seatIndex = seat;
      p.ready = true;
      seat += 1;
    } else {
      delete p.seatIndex;
    }
  }
}

function reindexDoublesTeams(room: InternalRoom): void {
  if (room.roomMode !== 'doubles') {
    for (const p of room.players) {
      delete p.team;
      delete p.doublesSlot;
    }
    return;
  }
  const map = assignDoublesSlots(room.players);
  for (const p of room.players) {
    const entry = map.get(p.id);
    if (entry) {
      p.team = entry.team;
      p.doublesSlot = entry.slot;
    }
  }
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private playerRoom = new Map<string, string>();
  private readonly signingSecret: string;
  private readonly minMatchDurationMs: number;

  constructor(options: RoomManagerOptions = {}) {
    this.signingSecret = options.signingSecret || resolveDefaultSecret();
    this.minMatchDurationMs = Math.max(0, options.minMatchDurationMs ?? DEFAULT_MIN_ONLINE_MATCH_MS);
  }

  public getSigningSecretForVerify(): string {
    return this.signingSecret;
  }

  private createActiveMatchRecord(room: InternalRoom, hostId: string, guestId: string, now: number): ActiveMatchRecord {
    return {
      matchId: `online-${crypto.randomUUID()}`,
      startedAt: now,
      hostId,
      guestId,
      targetScore: room.targetScore,
      ruleMode: room.ruleMode,
      isPartyMatch: hasActivePartyModifiers(room.partyModifiers),
      maxObservedRally: 0,
      hostScore: 0,
      guestScore: 0,
      winner: null,
      endedAt: null,
      claimedPlayerIds: new Set<string>(),
    };
  }

  private toState(room: InternalRoom): NetRoomState {
    return {
      code: room.code,
      targetScore: room.targetScore,
      equalRackets: room.equalRackets,
      ruleMode: room.ruleMode,
      roomMode: room.roomMode,
      winnerStays: room.winnerStays,
      partyModifiers: { ...room.partyModifiers },
      ...(room.activeMatch ? { currentMatchId: room.activeMatch.matchId } : {}),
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
      if (room.players.length < MAX_ROOM_PLAYERS && room.status !== 'ended') {
        const host = room.players.find((p) => p.role === 'host');
        list.push({
          code: room.code,
          hostName: host?.name ?? 'Ev Sahibi',
          targetScore: room.targetScore,
          equalRackets: room.equalRackets,
          ruleMode: room.ruleMode,
          roomMode: room.roomMode,
          winnerStays: room.winnerStays,
          partyModifiers: { ...room.partyModifiers },
          playerCount: room.players.length,
          maxPlayers: MAX_ROOM_PLAYERS,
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
    equalRackets = false,
    ruleMode: 'casual' | 'official' = 'casual',
    winnerStays = true,
    partyModifiers: PartyModifiers = DEFAULT_PARTY_MODIFIERS,
    roomMode: RoomMode = 'singles',
  ): { ok: true; room: NetRoomState; role: NetRole } | { ok: false; error: string } {
    this.leaveRoom(playerId);
    if (this.rooms.size >= MAX_ROOMS) {
      return { ok: false, error: 'Sunucu şu an dolu. Lütfen daha sonra tekrar dene.' };
    }

    let code = generateCode();
    for (let i = 0; i < 8 && this.rooms.has(code); i++) {
      code = generateCode();
    }

    const resolvedMode: RoomMode = roomMode === 'doubles' ? 'doubles' : 'singles';
    const room: InternalRoom = {
      code,
      targetScore,
      equalRackets: Boolean(equalRackets),
      ruleMode: ruleMode === 'official' ? 'official' : 'casual',
      roomMode: resolvedMode,
      winnerStays: resolvedMode === 'doubles' ? false : Boolean(winnerStays),
      partyModifiers: sanitizePartyModifiers(partyModifiers),
      lastWinner: null,
      status: 'waiting',
      players: [
        {
          id: playerId,
          name,
          role: 'host',
          ready: true,
          connected: true,
          ...(resolvedMode === 'doubles' ? { team: 'A' as const, doublesSlot: 'A1' as const } : {}),
        },
      ],
      createdAt: Date.now(),
      activeMatch: null,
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
    if (room.players.length >= MAX_ROOM_PLAYERS) {
      return { ok: false, error: `Bu oda dolu (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS}).` };
    }

    const hasGuest = room.players.some((p) => p.role === 'guest');
    if (room.status !== 'waiting' && !hasGuest) {
      return { ok: false, error: 'Oda şu an katılıma uygun değil.' };
    }

    this.leaveRoom(playerId);

    if (room.roomMode === 'doubles') {
      const teamACount = room.players.filter((p) => p.team === 'A').length;
      const teamBCount = room.players.filter((p) => p.team === 'B').length;
      const assignedTeam: DoublesTeam = teamBCount <= teamACount ? 'B' : 'A';
      const assignedRole: NetRole = room.status === 'waiting' ? 'guest' : 'spectator';
      room.players.push({
        id: playerId,
        name,
        role: assignedRole,
        ready: assignedRole === 'spectator',
        connected: true,
        team: assignedTeam,
      });
      reindexDoublesTeams(room);
      reindexSpectatorSeats(room.players);
      this.playerRoom.set(playerId, code);
      return {
        ok: true,
        room: this.toState(room),
        role: assignedRole,
        memberIds: room.players.map((p) => p.id),
      };
    }

    const assignedRole: NetRole = !hasGuest && room.status === 'waiting' ? 'guest' : 'spectator';
    room.players.push({
      id: playerId,
      name,
      role: assignedRole,
      ready: assignedRole === 'spectator',
      connected: true,
    });
    reindexSpectatorSeats(room.players);
    this.playerRoom.set(playerId, code);
    return {
      ok: true,
      room: this.toState(room),
      role: assignedRole,
      memberIds: room.players.map((p) => p.id),
    };
  }

  /** Önce 1v1 rakip bekleyen oda, sonra izleyici koltuğu açık oda arar; yoksa yeni oda kurar. */
  public quickMatch(
    playerId: string,
    name: string,
  ):
    | { ok: true; room: NetRoomState; role: NetRole; memberIds: string[]; created: boolean }
    | { ok: false; error: string } {
    const currentCode = this.playerRoom.get(playerId);

    for (const room of this.rooms.values()) {
      if (room.code === currentCode) continue;
      if (
        room.status === 'waiting' &&
        room.players.length < MAX_ROOM_PLAYERS &&
        !room.players.some((p) => p.role === 'guest')
      ) {
        const joined = this.joinRoom(playerId, room.code, name);
        if (joined.ok) return { ...joined, created: false };
      }
    }

    for (const room of this.rooms.values()) {
      if (room.code === currentCode) continue;
      if (room.status !== 'ended' && room.players.length < MAX_ROOM_PLAYERS) {
        const joined = this.joinRoom(playerId, room.code, name);
        if (joined.ok) return { ...joined, created: false };
      }
    }

    const created = this.createRoom(playerId, name, 11, false, 'casual', true);
    if (!created.ok) return created;
    return {
      ok: true,
      room: created.room,
      role: created.role,
      memberIds: created.room.players.map((p) => p.id),
      created: true,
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
    player.ready = player.role === 'spectator' ? true : ready;
    return { room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public setModifiers(
    playerId: string,
    modifiers: PartyModifiers,
  ): { ok: true; room: NetRoomState; memberIds: string[] } | { ok: false; error: string } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { ok: false, error: 'Bir odada değilsin.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    const me = room.players.find((p) => p.id === playerId);
    if (!me || me.role !== 'host') {
      return { ok: false, error: 'Modifikatörleri yalnızca oda sahibi değiştirebilir.' };
    }
    if (room.status === 'playing') {
      return { ok: false, error: 'Maç sürerken modifikatörler değiştirilemez.' };
    }
    room.partyModifiers = sanitizePartyModifiers(modifiers);
    return { ok: true, room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public setTeam(
    playerId: string,
    team: DoublesTeam,
  ): { ok: true; room: NetRoomState; memberIds: string[] } | { ok: false; error: string } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { ok: false, error: 'Bir odada değilsin.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (room.roomMode !== 'doubles') {
      return { ok: false, error: 'Takım seçimi yalnızca 2v2 Çiftler odasında kullanılabilir.' };
    }
    if (room.status === 'playing') {
      return { ok: false, error: 'Maç sürerken takım değiştirilemez.' };
    }
    const me = room.players.find((p) => p.id === playerId);
    if (!me) return { ok: false, error: 'Oyuncu bulunamadı.' };
    if (me.team === team) {
      return { ok: true, room: this.toState(room), memberIds: room.players.map((p) => p.id) };
    }
    const targetCount = room.players.filter((p) => p.team === team).length;
    if (targetCount >= 2) {
      return { ok: false, error: `Takım ${team} dolu (2/2).` };
    }
    me.team = team;
    reindexDoublesTeams(room);
    return { ok: true, room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public startMatch(
    playerId: string,
    now = Date.now(),
  ):
    | { ok: true; room: NetRoomState; memberIds: string[] }
    | { ok: false; error: string } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { ok: false, error: 'Bir odada değilsin.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    const me = room.players.find((p) => p.id === playerId);
    if (!me || me.role !== 'host') {
      return { ok: false, error: 'Maçı yalnızca masa kurucusu (Host) başlatabilir.' };
    }
    if (room.roomMode === 'doubles') {
      const teamA = room.players.filter((p) => p.team === 'A');
      const teamB = room.players.filter((p) => p.team === 'B');
      if (teamA.length === 0 || teamB.length === 0) {
        return { ok: false, error: 'Her iki takımda en az 1 oyuncu olmalı.' };
      }
      const unready = room.players.find((p) => p.role !== 'host' && p.role !== 'spectator' && !p.ready);
      if (unready) {
        return { ok: false, error: `${unready.name} henüz hazır değil.` };
      }
      const guestRef = teamB[0];
      room.lastWinner = null;
      room.status = 'playing';
      room.activeMatch = this.createActiveMatchRecord(room, me.id, guestRef.id, now);
      return { ok: true, room: this.toState(room), memberIds: room.players.map((p) => p.id) };
    }
    const guest = room.players.find((p) => p.role === 'guest');
    if (!guest) {
      return { ok: false, error: 'Maç için ikinci oyuncu bekleniyor.' };
    }
    if (!guest.ready) {
      return { ok: false, error: 'Rakip henüz hazır değil.' };
    }
    room.lastWinner = null;
    room.status = 'playing';
    room.activeMatch = this.createActiveMatchRecord(room, me.id, guest.id, now);
    return { ok: true, room: this.toState(room), memberIds: room.players.map((p) => p.id) };
  }

  public recordSnapshot(playerId: string, snap: NetBallSnapshot): void {
    const code = this.playerRoom.get(playerId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room || !room.activeMatch || room.status !== 'playing') return;
    if (playerId !== room.activeMatch.hostId) return;
    room.activeMatch.maxObservedRally = Math.max(
      room.activeMatch.maxObservedRally,
      Math.max(0, Math.floor(snap.rally)),
    );
    room.activeMatch.hostScore = Math.max(0, Math.floor(snap.hostScore));
    room.activeMatch.guestScore = Math.max(0, Math.floor(snap.guestScore));
  }

  private issueClaim(
    match: ActiveMatchRecord,
    targetPlayerId: string,
    won: boolean,
    verifiedRally: number,
    issuedAt: number,
  ): NetRewardClaim | null {
    if (match.claimedPlayerIds.has(targetPlayerId)) return null;
    match.claimedPlayerIds.add(targetPlayerId);
    const breakdown = calculateMatchReward('online', won, 'Orta', verifiedRally);
    const unsigned: Omit<NetRewardClaim, 'signature'> = {
      matchId: match.matchId,
      playerId: targetPlayerId,
      won,
      base: breakdown.base,
      rallyBonus: breakdown.rallyBonus,
      total: breakdown.total,
      reason: breakdown.reason,
      issuedAt,
    };
    return {
      ...unsigned,
      signature: signRewardClaimPayload(this.signingSecret, unsigned),
    };
  }

  public markEnded(
    playerId: string,
    winner: 'host' | 'guest' | null = null,
    snap?: NetBallSnapshot,
    now = Date.now(),
  ): {
    ok: boolean;
    matchId: string;
    claims: NetRewardClaim[];
    rejectedPlayerIds: string[];
    reason?: string;
    ranked?: {
      winnerId: string;
      winnerName: string;
      loserId: string;
      loserName: string;
    };
  } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { ok: false, matchId: '', claims: [], rejectedPlayerIds: [], reason: 'Oda bulunamadı.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, matchId: '', claims: [], rejectedPlayerIds: [], reason: 'Oda bulunamadı.' };
    const me = room.players.find((p) => p.id === playerId);
    if (!me || me.role !== 'host') {
      return { ok: false, matchId: '', claims: [], rejectedPlayerIds: [], reason: 'Yalnızca host maçı sonlandırabilir.' };
    }

    const match = room.activeMatch;
    if (!match || room.status !== 'playing') {
      return {
        ok: false,
        matchId: match?.matchId ?? '',
        claims: [],
        rejectedPlayerIds: [],
        reason: 'Aktif maç zaten sonuçlandı.',
      };
    }

    room.status = 'ended';
    room.lastWinner = winner;
    match.endedAt = now;
    match.winner = winner;
    if (snap) {
      match.hostScore = Math.max(0, Math.floor(snap.hostScore));
      match.guestScore = Math.max(0, Math.floor(snap.guestScore));
      match.maxObservedRally = Math.max(match.maxObservedRally, Math.max(0, Math.floor(snap.rally)));
    }

    const participants = [match.hostId, match.guestId];
    const elapsedMs = now - match.startedAt;
    if (elapsedMs < this.minMatchDurationMs) {
      return {
        ok: false,
        matchId: match.matchId,
        claims: [],
        rejectedPlayerIds: participants,
        reason: 'Ödül reddedildi: maç süresi minimum sınırın altında.',
      };
    }

    const topScore = Math.max(match.hostScore, match.guestScore);
    const lowScore = Math.min(match.hostScore, match.guestScore);
    const expectedWinner: 'host' | 'guest' | null =
      match.hostScore === match.guestScore
        ? null
        : match.hostScore > match.guestScore
          ? 'host'
          : 'guest';
    const officialLeadOk = match.ruleMode !== 'official' || topScore - lowScore >= 2;

    if (
      !expectedWinner ||
      winner !== expectedWinner ||
      topScore < match.targetScore ||
      !officialLeadOk
    ) {
      return {
        ok: false,
        matchId: match.matchId,
        claims: [],
        rejectedPlayerIds: participants,
        reason: 'Ödül reddedildi: skor ve kazanan tutarlılığı doğrulanamadı.',
      };
    }

    const requestedBest = Math.max(0, Math.floor(snap?.bestRally ?? snap?.rally ?? match.maxObservedRally));
    const verifiedRally = Math.min(match.maxObservedRally + 2, requestedBest, 120);

    const claims: NetRewardClaim[] = [];
    const hostClaim = this.issueClaim(match, match.hostId, expectedWinner === 'host', verifiedRally, now);
    const guestClaim = this.issueClaim(match, match.guestId, expectedWinner === 'guest', verifiedRally, now);
    if (hostClaim) claims.push(hostClaim);
    if (guestClaim) claims.push(guestClaim);

    const rankedEligible = isRankedMatchEligible({
      isPartyMatch: match.isPartyMatch,
      roomMode: room.roomMode,
    });
    const hostPlayer = room.players.find((p) => p.id === match.hostId);
    const guestPlayer = room.players.find((p) => p.id === match.guestId);
    const ranked =
      rankedEligible && hostPlayer && guestPlayer
        ? expectedWinner === 'host'
          ? {
              winnerId: hostPlayer.id,
              winnerName: hostPlayer.name,
              loserId: guestPlayer.id,
              loserName: guestPlayer.name,
            }
          : {
              winnerId: guestPlayer.id,
              winnerName: guestPlayer.name,
              loserId: hostPlayer.id,
              loserName: hostPlayer.name,
            }
        : undefined;

    return {
      ok: true,
      matchId: match.matchId,
      claims,
      rejectedPlayerIds: [],
      ...(ranked ? { ranked } : {}),
    };
  }

  public claimReward(
    playerId: string,
    matchId: string,
    now = Date.now(),
  ): { ok: true; claim: NetRewardClaim } | { ok: false; matchId: string; reason: string } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { ok: false, matchId, reason: 'Oda bulunamadı.' };
    const room = this.rooms.get(code);
    if (!room || !room.activeMatch) return { ok: false, matchId, reason: 'Maç kaydı bulunamadı.' };

    const match = room.activeMatch;
    if (match.matchId !== matchId) {
      return { ok: false, matchId, reason: 'Geçersiz maç kimliği.' };
    }
    if (playerId !== match.hostId && playerId !== match.guestId) {
      return { ok: false, matchId, reason: 'İzleyiciler maç ödülü alamaz.' };
    }
    if (match.claimedPlayerIds.has(playerId)) {
      return { ok: false, matchId, reason: 'Bu maçın ödülü zaten talep edildi.' };
    }
    if (room.status !== 'ended' || match.endedAt === null) {
      return { ok: false, matchId, reason: 'Maç henüz tamamlanmadı.' };
    }
    if (match.endedAt - match.startedAt < this.minMatchDurationMs) {
      return { ok: false, matchId, reason: 'Maç süresi minimum sınırın altında.' };
    }
    const topScore = Math.max(match.hostScore, match.guestScore);
    const lowScore = Math.min(match.hostScore, match.guestScore);
    const expectedWinner =
      match.hostScore === match.guestScore ? null : match.hostScore > match.guestScore ? 'host' : 'guest';
    if (
      !expectedWinner ||
      match.winner !== expectedWinner ||
      topScore < match.targetScore ||
      (match.ruleMode === 'official' && topScore - lowScore < 2)
    ) {
      return { ok: false, matchId, reason: 'Skor tutarlılığı doğrulanamadı.' };
    }

    const won =
      (playerId === match.hostId && expectedWinner === 'host') ||
      (playerId === match.guestId && expectedWinner === 'guest');
    const claim = this.issueClaim(match, playerId, won, Math.min(match.maxObservedRally, 120), now);
    if (!claim) {
      return { ok: false, matchId, reason: 'Ödül zaten verildi.' };
    }
    return { ok: true, claim };
  }

  /** Kazanan kalır rotasyonu: kazanan Host kalır, kaybeden sıraya izleyici geçer, sıradaki izleyici Guest olur. */
  public rematch(
    playerId: string,
    now = Date.now(),
  ): { room: NetRoomState; memberIds: string[]; rotated: boolean } | null {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const me = room.players.find((p) => p.id === playerId);
    if (!me || (me.role !== 'host' && me.role !== 'guest')) return null;
    if (me.role === 'guest' && room.lastWinner !== 'guest') return null;

    const host = room.players.find((p) => p.role === 'host');
    const guest = room.players.find((p) => p.role === 'guest');
    if (!host || !guest) return null;

    const spectators = room.players.filter((p) => p.role === 'spectator');
    let rotated = false;

    if (room.winnerStays && spectators.length > 0) {
      const winnerRole = room.lastWinner ?? 'host';
      const winnerPlayer = winnerRole === 'guest' ? guest : host;
      const loserPlayer = winnerRole === 'guest' ? host : guest;
      const nextChallenger = spectators[0];
      const remainingSpecs = spectators.slice(1);

      winnerPlayer.role = 'host';
      winnerPlayer.ready = true;
      nextChallenger.role = 'guest';
      nextChallenger.ready = true;
      loserPlayer.role = 'spectator';
      loserPlayer.ready = true;

      room.players = [winnerPlayer, nextChallenger, ...remainingSpecs, loserPlayer];
      reindexSpectatorSeats(room.players);
      rotated = true;
    }

    const activeHost = room.players.find((p) => p.role === 'host') ?? host;
    const activeGuest = room.players.find((p) => p.role === 'guest') ?? guest;
    room.lastWinner = null;
    room.status = 'playing';
    room.activeMatch = this.createActiveMatchRecord(room, activeHost.id, activeGuest.id, now);
    return {
      room: this.toState(room),
      memberIds: room.players.map((p) => p.id),
      rotated,
    };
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

    if (removed.role === 'host') {
      const guest = room.players.find((p) => p.role === 'guest');
      const firstSpec = room.players.find((p) => p.role === 'spectator');
      if (guest) {
        guest.role = 'host';
        guest.ready = true;
        if (firstSpec) {
          firstSpec.role = 'guest';
          firstSpec.ready = false;
        }
      } else {
        room.players[0].role = 'host';
        room.players[0].ready = true;
      }
      room.status = 'waiting';
      room.activeMatch = null;
    } else if (removed.role === 'guest') {
      const firstSpec = room.players.find((p) => p.role === 'spectator');
      if (firstSpec) {
        firstSpec.role = 'guest';
        firstSpec.ready = false;
      }
      room.status = 'waiting';
      room.activeMatch = null;
    }

    reindexDoublesTeams(room);
    reindexSpectatorSeats(room.players);
    return {
      removedName: removed.name,
      remainingIds: room.players.map((p) => p.id),
      room: this.toState(room),
    };
  }
}
