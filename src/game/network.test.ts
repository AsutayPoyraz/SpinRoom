import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRoomCode,
  sanitizePlayerName,
  validateClientMessage,
} from './networkTypes';
import { RoomManager } from '../../server/roomManager';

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
  assert.equal(mgr.listPublicRooms().length, 0); // 2/2 dolu, listeden kalkar

  const third = mgr.joinRoom('p3', code, 'Kerem');
  assert.equal(third.ok, false); // 3. oyuncu alınmaz

  assert.equal(mgr.startMatch('p2').ok, false); // Guest başlatamaz
  const started = mgr.startMatch('p1');
  assert.equal(started.ok, true);

  const left = mgr.leaveRoom('p1');
  assert.ok(left && left.room);
  assert.equal(left.room!.players[0].id, 'p2');
  assert.equal(left.room!.players[0].role, 'host'); // Host devri
  assert.equal(left.room!.status, 'waiting');

  const empty = mgr.leaveRoom('p2');
  assert.ok(empty && empty.room === null);
});
