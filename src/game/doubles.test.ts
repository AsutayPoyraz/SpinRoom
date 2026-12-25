import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDoublesHit,
  advanceDoublesPointRotation,
  assignDoublesSlots,
  createInitialDoublesState,
  isDiagonalDoublesServeValid,
  validateDoublesHit,
} from './doublesRules';
import { RoomManager } from '../../server/roomManager';
import { validateClientMessage } from './networkTypes';

describe('doublesRules', () => {
  it('enforces alternating hits within each team and respects fault vs warn mode', () => {
    let st = createInitialDoublesState('A', 'fault');
    assert.equal(st.serverSlot, 'A1');
    assert.equal(st.receiverSlot, 'B1');

    // A1 serves -> next hitter must be B1
    st = advanceDoublesHit(st, 'A1');
    assert.equal(st.activeHitterSlot, 'B1');

    // Wrong receiver B2 attempts return
    const badRecv = validateDoublesHit(st, 'B2');
    assert.equal(badRecv.valid, false);
    assert.equal(badRecv.pointWinnerTeam, 'A');

    // Valid return by B1 -> next hitter for Team A must be A2
    st = advanceDoublesHit(st, 'B1');
    assert.equal(st.activeHitterSlot, 'A2');

    // A1 hits twice in a row -> fault awards point to Team B
    const doubleHit = validateDoublesHit(st, 'A1');
    assert.equal(doubleHit.valid, false);
    assert.equal(doubleHit.pointWinnerTeam, 'B');

    // In warn mode no point is awarded
    const warnSt = { ...st, faultMode: 'warn' as const };
    const warnRes = validateDoublesHit(warnSt, 'A1');
    assert.equal(warnRes.valid, false);
    assert.equal(warnRes.pointWinnerTeam, undefined);
  });

  it('validates diagonal doubles serve target half', () => {
    assert.equal(isDiagonalDoublesServeValid('A1', -0.35), true);
    assert.equal(isDiagonalDoublesServeValid('A1', 0.55), false);
    assert.equal(isDiagonalDoublesServeValid('B1', 0.35), true);
    assert.equal(isDiagonalDoublesServeValid('B1', -0.55), false);
  });

  it('rotates server in official A1 -> B1 -> A2 -> B2 order every 2 points and every 1 in deuce', () => {
    let st = createInitialDoublesState('A', 'fault');
    assert.equal(st.serverSlot, 'A1');

    st = advanceDoublesPointRotation(st, 1, 11, true);
    assert.equal(st.serverSlot, 'A1');

    st = advanceDoublesPointRotation(st, 2, 11, true);
    assert.equal(st.serverSlot, 'B1');
    assert.equal(st.receiverSlot, 'A2');

    st = advanceDoublesPointRotation(st, 4, 11, true);
    assert.equal(st.serverSlot, 'A2');
    assert.equal(st.receiverSlot, 'B2');

    st = advanceDoublesPointRotation(st, 6, 11, true);
    assert.equal(st.serverSlot, 'B2');
    assert.equal(st.receiverSlot, 'A1');

    st = advanceDoublesPointRotation(st, 8, 11, true);
    assert.equal(st.serverSlot, 'A1');

    // Deuce (10-10 = 20 total points): rotates every single point
    st = advanceDoublesPointRotation(st, 21, 11, true);
    assert.equal(st.serverSlot, 'B1');
  });

  it('supports doubles room creation, team balancing, and team switching in RoomManager', () => {
    const mgr = new RoomManager();
    const created = mgr.createRoom('p1', 'Ali', 11, false, 'official', false, undefined, 'doubles');
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.room.roomMode, 'doubles');

    const code = created.room.code;
    mgr.joinRoom('p2', code, 'Veli');
    mgr.joinRoom('p3', code, 'Ayse');
    mgr.joinRoom('p4', code, 'Deniz');

    const roomState = mgr.getRoomByPlayer('p1')?.room;
    assert.ok(roomState);
    const teamACount = roomState.players.filter((p) => p.team === 'A').length;
    const teamBCount = roomState.players.filter((p) => p.team === 'B').length;
    assert.equal(teamACount, 2);
    assert.equal(teamBCount, 2);

    // Team switch blocked when target team is full (2/2)
    const fullSwitch = mgr.setTeam('p2', 'A');
    assert.equal(fullSwitch.ok, false);

    // validateClientMessage validates room:team cleanly
    assert.deepEqual(validateClientMessage({ type: 'room:team', team: 'B' }), {
      type: 'room:team',
      team: 'B',
    });
    assert.equal(validateClientMessage({ type: 'room:team', team: 'Z' }), null);

    // assignDoublesSlots gives unique A1/A2/B1/B2
    const assigned = assignDoublesSlots(roomState.players);
    assert.equal(new Set([...assigned.values()].map((v) => v.slot)).size, 4);
  });
});
