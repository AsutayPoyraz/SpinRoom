import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../../server/roomManager';
import {
  MAX_ROOM_PLAYERS,
  ONLINE_EMOTES,
  validateClientMessage,
} from './networkTypes';

test('4 kisilik oda sirasi host, guest ve 2 koltuklu izleyici atar, 5. kisiyi reddeder', () => {
  const mgr = new RoomManager();
  const created = mgr.createRoom('p1', 'Ali', 11, false, 'casual', true);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const code = created.room.code;
  const g = mgr.joinRoom('p2', code, 'Veli');
  assert.equal(g.ok, true);
  if (g.ok) assert.equal(g.role, 'guest');

  const s1 = mgr.joinRoom('p3', code, 'Ayse');
  assert.equal(s1.ok, true);
  if (s1.ok) {
    assert.equal(s1.role, 'spectator');
    const p3 = s1.room.players.find((p) => p.id === 'p3');
    assert.equal(p3?.seatIndex, 0);
  }

  const s2 = mgr.joinRoom('p4', code, 'Mehmet');
  assert.equal(s2.ok, true);
  if (s2.ok) {
    assert.equal(s2.role, 'spectator');
    const p4 = s2.room.players.find((p) => p.id === 'p4');
    assert.equal(p4?.seatIndex, 1);
    assert.equal(s2.room.players.length, MAX_ROOM_PLAYERS);
  }

  const s3 = mgr.joinRoom('p5', code, 'Fazla');
  assert.equal(s3.ok, false);
});

test('quickMatch once bos misafir koltuguna, sonra izleyiciye katilir, oda yoksa yeni oda acar', () => {
  const mgr = new RoomManager();
  const first = mgr.quickMatch('p1', 'Kurucu');
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.created, true);
  assert.equal(first.role, 'host');

  const second = mgr.quickMatch('p2', 'Rakip');
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.created, false);
  assert.equal(second.role, 'guest');
  assert.equal(second.room.code, first.room.code);

  const third = mgr.quickMatch('p3', 'Izleyici1');
  assert.equal(third.ok, true);
  if (!third.ok) return;
  assert.equal(third.created, false);
  assert.equal(third.role, 'spectator');
  assert.equal(third.room.code, first.room.code);

  const fourth = mgr.quickMatch('p4', 'Izleyici2');
  assert.equal(fourth.ok, true);
  if (!fourth.ok) return;
  assert.equal(fourth.role, 'spectator');
  assert.equal(fourth.room.players.length, 4);

  const fifth = mgr.quickMatch('p5', 'YeniOda');
  assert.equal(fifth.ok, true);
  if (!fifth.ok) return;
  assert.equal(fifth.created, true);
  assert.equal(fifth.role, 'host');
  assert.notEqual(fifth.room.code, first.room.code);
});

test('Kazanan Kalir rotasyonu kazanani host tutar, kaybedeni sira sonuna alir, izleyiciyi guest yapar', () => {
  const mgr = new RoomManager();
  const created = mgr.createRoom('p1', 'HostOyuncu', 11, false, 'official', true);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const code = created.room.code;
  mgr.joinRoom('p2', code, 'GuestOyuncu');
  mgr.setReady('p2', true);
  mgr.joinRoom('p3', code, 'Siradaki1');
  mgr.joinRoom('p4', code, 'Siradaki2');

  const started = mgr.startMatch('p1');
  assert.equal(started.ok, true);

  // Guest (p2) maci kazansin -> p2 yeni host olur, p3 guest olur, p1 izleyici kuyruguna gecer
  mgr.markEnded('p1', 'guest');
  const nextMatch = mgr.rematch('p2');
  assert.ok(nextMatch);
  assert.equal(nextMatch.rotated, true);

  const roles = new Map(nextMatch.room.players.map((p) => [p.id, p]));
  assert.equal(roles.get('p2')?.role, 'host');
  assert.equal(roles.get('p3')?.role, 'guest');
  assert.equal(roles.get('p4')?.role, 'spectator');
  assert.equal(roles.get('p4')?.seatIndex, 0);
  assert.equal(roles.get('p1')?.role, 'spectator');
  assert.equal(roles.get('p1')?.seatIndex, 1);
});

test('host odadan ayrilirsa guest host olur ve siradaki izleyici guest rolune terfi eder', () => {
  const mgr = new RoomManager();
  const created = mgr.createRoom('p1', 'Host', 11);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const code = created.room.code;

  mgr.joinRoom('p2', code, 'Guest');
  mgr.joinRoom('p3', code, 'Spec');

  const left = mgr.leaveRoom('p1');
  assert.ok(left?.room);
  const p2 = left.room.players.find((p) => p.id === 'p2');
  const p3 = left.room.players.find((p) => p.id === 'p3');
  assert.equal(p2?.role, 'host');
  assert.equal(p3?.role, 'guest');
  assert.equal(left.room.status, 'waiting');
});

test('validateClientMessage room:quick_match, room:emote ve winnerStays dogrulamasi', () => {
  assert.equal(ONLINE_EMOTES.length, 4);

  const qm = validateClientMessage({ type: 'room:quick_match', name: '<b>Ece</b>' });
  assert.deepEqual(qm, { type: 'room:quick_match', name: 'bEce/b' });

  const create = validateClientMessage({
    type: 'room:create',
    name: 'Kaan',
    targetScore: 11,
    winnerStays: false,
    ruleMode: 'official',
  });
  assert.deepEqual(create, {
    type: 'room:create',
    name: 'Kaan',
    targetScore: 11,
    equalRackets: false,
    ruleMode: 'official',
    winnerStays: false,
  });

  assert.deepEqual(validateClientMessage({ type: 'room:emote', slot: 2 }), {
    type: 'room:emote',
    slot: 2,
  });
  assert.equal(validateClientMessage({ type: 'room:emote', slot: 0 }), null);
  assert.equal(validateClientMessage({ type: 'room:emote', slot: 5 }), null);
  assert.equal(validateClientMessage({ type: 'room:emote', slot: 'x' }), null);
});
