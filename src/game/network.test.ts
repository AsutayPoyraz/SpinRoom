import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRoomCode,
  sanitizePlayerName,
  validateClientMessage,
} from './networkTypes';
import { RoomManager, verifyRewardClaimSignature } from '../../server/roomManager';
import { applyVerifiedOnlineReward, sanitizeEconomy } from './economy';

test('sanitizePlayerName ve normalizeRoomCode zararlı veya geçersiz girdileri temizler', () => {
  assert.equal(sanitizePlayerName('<script>Deniz</script>'), 'scriptDeniz/script');
  assert.equal(sanitizePlayerName('   '), 'Oyuncu');
  assert.equal(sanitizePlayerName('A'.repeat(40)).length, 24);
  assert.equal(normalizeRoomCode(' ab12cd '), 'AB12CD');
  assert.equal(normalizeRoomCode('x!'), null);
  assert.equal(normalizeRoomCode('AB'), null);
});

test('validateClientMessage bozuk koordinatları sınırlar ve geçersiz mesajları reddeder', () => {
  assert.equal(validateClientMessage(null), null);
  assert.equal(validateClientMessage({ type: 'unknown' }), null);
  assert.equal(validateClientMessage({ type: 'room:join', code: 'bad!' }), null);

  const paddle = validateClientMessage({
    type: 'match:paddle',
    payload: { x: 99, y: -5, z: 1.5, swing: 1, seq: -3 },
  });
  assert.ok(paddle && paddle.type === 'match:paddle');
  assert.equal(paddle.payload.x, 2.2);
  assert.equal(paddle.payload.y, 0.4);
  assert.equal(paddle.payload.seq, 0);

  assert.equal(validateClientMessage({ type: 'match:claim_reward', matchId: '123' }), null);
  const claim = validateClientMessage({ type: 'match:claim_reward', matchId: 'online-abc-123' });
  assert.ok(claim && claim.type === 'match:claim_reward');
});

test('RoomManager oda oluşturma, katılma, doluluk, host-only başlatma ve ayrılma akışını yönetir', () => {
  const mgr = new RoomManager();
  const created = mgr.createRoom('p1', 'Poyraz', 11);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const code = created.room.code;

  assert.equal(mgr.listPublicRooms().length, 1);
  assert.equal(mgr.startMatch('p1').ok, false); // Tek kişiyle başlatılamaz

  const joined = mgr.joinRoom('p2', code, 'Deniz');
  assert.equal(joined.ok, true);
  assert.equal(mgr.listPublicRooms().length, 1); // 2/4 dolu: izleyici koltuğu hâlâ açık

  const third = mgr.joinRoom('p3', code, 'Kerem');
  assert.equal(third.ok, true);
  if (third.ok) assert.equal(third.role, 'spectator');

  const fourth = mgr.joinRoom('p4', code, 'Can');
  assert.equal(fourth.ok, true);
  if (fourth.ok) assert.equal(fourth.role, 'spectator');
  assert.equal(mgr.listPublicRooms().length, 0); // 4/4 dolu, listeden kalkar

  const fifth = mgr.joinRoom('p5', code, 'Fazla');
  assert.equal(fifth.ok, false); // 5. oyuncu alınmaz

  assert.equal(mgr.startMatch('p2').ok, false); // Guest başlatamaz
  assert.equal(mgr.startMatch('p1').ok, false); // Guest hazır olmadan başlatılamaz
  mgr.setReady('p2', true);
  const started = mgr.startMatch('p1');
  assert.equal(started.ok, true);
  if (started.ok) {
    assert.ok(started.room.currentMatchId?.startsWith('online-'));
  }

  const left = mgr.leaveRoom('p1');
  assert.ok(left && left.room);
  assert.equal(left.room!.players[0].id, 'p2');
  assert.equal(left.room!.players[0].role, 'host'); // Host devri
  assert.equal(left.room!.status, 'waiting');

  mgr.leaveRoom('p3');
  mgr.leaveRoom('p4');
  const empty = mgr.leaveRoom('p2');
  assert.ok(empty && empty.room === null);
});

test('Sunucu online ödül doğrulaması erken bitiş, skor sahteciliği, izleyici ve çift talebi engeller', () => {
  const mgr = new RoomManager({ signingSecret: 'test-secret-0123456789abcdef', minMatchDurationMs: 8000 });
  const c = mgr.createRoom('h1', 'Host', 11, false, 'official', true);
  assert.equal(c.ok, true);
  if (!c.ok) return;
  mgr.joinRoom('g1', c.room.code, 'Guest');
  mgr.joinRoom('s1', c.room.code, 'Spec');
  mgr.setReady('g1', true);

  const t0 = 1_000_000;
  const started = mgr.startMatch('h1', t0);
  assert.equal(started.ok, true);
  if (!started.ok) return;
  const matchId = started.room.currentMatchId!;

  // 1) Çok kısa süren maç reddedilir (anti-farm)
  const tooFast = mgr.markEnded(
    'h1',
    'host',
    {
      bx: 0, by: 1, bz: 0, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0,
      hostScore: 11, guestScore: 3, server: 'host', phase: 'bitti', winner: 'host',
      rally: 2, bestRally: 4, lastPointMsg: '', t: t0 + 2000,
    },
    t0 + 2000,
  );
  assert.equal(tooFast.ok, false);
  assert.equal(tooFast.claims.length, 0);

  // 2) Resmi modda 2 fark olmayan skor reddedilir (ör. 11-10)
  const s2 = mgr.rematch('h1', t0 + 10_000);
  assert.ok(s2);
  const badDeuce = mgr.markEnded(
    'h1',
    'host',
    {
      bx: 0, by: 1, bz: 0, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0,
      hostScore: 11, guestScore: 10, server: 'host', phase: 'bitti', winner: 'host',
      rally: 2, bestRally: 2, lastPointMsg: '', t: t0 + 25_000,
    },
    t0 + 25_000,
  );
  assert.equal(badDeuce.ok, false);

  // 3) Geçerli süre + geçerli skor -> host & guest imzalı claim alır, izleyici ve ikinci talep reddedilir
  const s3 = mgr.rematch('h1', t0 + 30_000);
  assert.ok(s3);
  const validMatchId = s3!.room.currentMatchId!;
  assert.notEqual(validMatchId, matchId);

  mgr.recordSnapshot('h1', {
    bx: 0, by: 1, bz: 0, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0,
    hostScore: 10, guestScore: 9, server: 'host', phase: 'ralli', winner: null,
    rally: 10, lastPointMsg: '', t: t0 + 40_000,
  });

  const validEnd = mgr.markEnded(
    'h1',
    'host',
    {
      bx: 0, by: 1, bz: 0, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0,
      hostScore: 12, guestScore: 10, server: 'host', phase: 'bitti', winner: 'host',
      rally: 6, bestRally: 999, lastPointMsg: '', t: t0 + 45_000,
    },
    t0 + 45_000,
  );
  assert.equal(validEnd.ok, true);
  assert.equal(validEnd.claims.length, 2);

  const hostClaim = validEnd.claims.find((cl) => cl.playerId === 'h1')!;
  const guestClaim = validEnd.claims.find((cl) => cl.playerId === 'g1')!;
  assert.equal(hostClaim.won, true);
  assert.equal(guestClaim.won, false);
  // Rally spoofing (999) sunucu gözlem sınırına çekilir (10+2 = 12 -> +10 bonus)
  assert.equal(hostClaim.rallyBonus, 10);
  assert.equal(verifyRewardClaimSignature(mgr.getSigningSecretForVerify(), hostClaim), true);
  assert.equal(verifyRewardClaimSignature(mgr.getSigningSecretForVerify(), guestClaim), true);

  // Çift ödül ve izleyici ödül talebi engellenir
  const dup = mgr.claimReward('h1', validMatchId, t0 + 46_000);
  assert.equal(dup.ok, false);
  const spec = mgr.claimReward('s1', validMatchId, t0 + 46_000);
  assert.equal(spec.ok, false);

  // İstemci imzasız ödülü kabul etmez, imzalı olanı tek sefer uygular
  assert.equal(applyVerifiedOnlineReward({ ...hostClaim, signature: '' }).ok, false);
  assert.equal(sanitizeEconomy({}).redeemedMatchIds.length, 0);
});
