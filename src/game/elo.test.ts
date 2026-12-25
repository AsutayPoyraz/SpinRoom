import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ELO,
  applyEloMatch,
  getCurrentWeekKey,
  getLeagueForElo,
  isRankedMatchEligible,
} from './elo';
import { LocalLeaderboardStore } from '../../server/leaderboardStore';

describe('elo & leaderboard', () => {
  it('maps ELO ratings accurately to Bronz, Gümüş, Altın, Elmas, and Salon Ustası', () => {
    assert.equal(getLeagueForElo(950).id, 'bronz');
    assert.equal(getLeagueForElo(1100).id, 'gumus');
    assert.equal(getLeagueForElo(1350).id, 'altin');
    assert.equal(getLeagueForElo(1550).id, 'elmas');
    assert.equal(getLeagueForElo(1750).id, 'salon_ustasi');
  });

  it('computes balanced ELO updates and prevents dropping below floor', () => {
    const r = applyEloMatch(DEFAULT_ELO, DEFAULT_ELO, 'A', 10, 10);
    assert.equal(r.deltaA, 16);
    assert.equal(r.deltaB, -16);
    assert.equal(r.nextA, 1016);
    assert.equal(r.nextB, 984);

    const floorRes = applyEloMatch(105, 1800, 'B', 10, 10);
    assert.equal(floorRes.nextA >= 100, true);
  });

  it('excludes party matches, custom rooms, and doubles from ranked ELO', () => {
    assert.equal(isRankedMatchEligible({ isPartyMatch: true }), false);
    assert.equal(isRankedMatchEligible({ isPartyMatch: false, isCustomRoom: true }), false);
    assert.equal(isRankedMatchEligible({ isPartyMatch: false, roomMode: 'doubles' }), false);
    assert.equal(isRankedMatchEligible({ isPartyMatch: false, isCustomRoom: false, roomMode: 'singles' }), true);
  });

  it('buckets ISO week keys and orders LocalLeaderboardStore properly', async () => {
    const wk = getCurrentWeekKey(new Date('2026-12-25T12:00:00Z'));
    assert.match(wk, /^\d{4}-W\d{2}$/);

    const store = new LocalLeaderboardStore(null);
    await store.recordRankedResult({
      winnerId: 'u1',
      winnerName: 'Kerem',
      loserId: 'u2',
      loserName: 'Can',
      weekKey: wk,
    });
    await store.recordRankedResult({
      winnerId: 'u1',
      winnerName: 'Kerem',
      loserId: 'u2',
      loserName: 'Can',
      weekKey: wk,
    });

    const top = await store.getTop({ scope: 'weekly', weekKey: wk, limit: 10 });
    assert.equal(top.length, 2);
    assert.equal(top[0].playerId, 'u1');
    assert.equal(top[0].wins, 2);
    assert.equal(top[0].streak, 2);
    assert.equal(top[1].playerId, 'u2');
    assert.equal(top[1].losses, 2);
  });
});
