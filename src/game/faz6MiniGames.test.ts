import test from 'node:test';
import assert from 'node:assert/strict';
import { Dart301Session, evaluateDartHit } from './dartGame.ts';
import { simulateStoneTrajectory } from './stoneSkipGame.ts';
import { sanitizeProfile, recordProfileRecords } from './profile.ts';
import { findNearestInteractable, getLivingRoomInteractables } from './colliders.ts';

test('evaluateDartHit scores inner bull, outer bull, triple 20, double 20, and miss accurately', () => {
  const bull50 = evaluateDartHit(0, 0);
  assert.equal(bull50.score, 50);
  assert.equal(bull50.multiplier, 2);
  assert.equal(bull50.isDoubleOrBull, true);

  const bull25 = evaluateDartHit(0.08, 0.04);
  assert.equal(bull25.score, 25);
  assert.equal(bull25.multiplier, 1);

  const t20 = evaluateDartHit(0, 0.6);
  assert.equal(t20.sector, 20);
  assert.equal(t20.multiplier, 3);
  assert.equal(t20.score, 60);

  const d20 = evaluateDartHit(0, 0.94);
  assert.equal(d20.sector, 20);
  assert.equal(d20.multiplier, 2);
  assert.equal(d20.score, 40);

  const miss = evaluateDartHit(1.08, 0);
  assert.equal(miss.score, 0);
  assert.equal(miss.multiplier, 0);
});

test('Dart301Session enforces countdown, 3-dart turn Bust revert, and exact zero bestDarts record', () => {
  const session = new Dart301Session();
  assert.equal(session.remaining, 301);

  // Throw T20 + T20 + T20 (180) -> remaining 121
  session.applyHit(evaluateDartHit(0, 0.6));
  session.applyHit(evaluateDartHit(0, 0.6));
  const turn1End = session.applyHit(evaluateDartHit(0, 0.6));
  assert.equal(session.remaining, 121);
  assert.equal(turn1End.shouldClearDarts, true);
  assert.equal(session.visitDarts, 0);

  // Throw 60 (remaining 61), then 50 (remaining 11), then 50 -> Bust reverts to turnStartScore (121)
  session.applyHit(evaluateDartHit(0, 0.6));
  session.applyHit(evaluateDartHit(0, 0));
  const bust = session.applyHit(evaluateDartHit(0, 0));
  assert.equal(bust.busted, true);
  assert.equal(session.remaining, 121);
  assert.equal(session.visitDarts, 0);

  // Finish from 121 with T20 (60 -> 61), T17 -> instead simulate direct remaining=20 -> D10=20
  session.reset();
  session.remaining = 20;
  session.turnStartScore = 20;
  session.dartsThrown = 8;
  const finish = session.applyHit({
    score: 20,
    multiplier: 1,
    sector: 20,
    label: '20',
    isDoubleOrBull: false,
  });
  assert.equal(finish.finished, true);
  assert.equal(finish.newBest, true);
  assert.equal(session.bestDarts, 9);
});

test('simulateStoneTrajectory produces 0 skips for weak tosses and multi-skips for sweet-spot throws', () => {
  const weak = simulateStoneTrajectory(0.2, 0.8);
  assert.equal(weak.skips, 0);
  assert.equal(weak.bounceTimes.length, 0);

  const sweetSpot = simulateStoneTrajectory(0.75, 0.95);
  assert.ok(sweetSpot.skips >= 5 && sweetSpot.skips <= 11);
  assert.equal(sweetSpot.bounceTimes.length, sweetSpot.skips);
  assert.ok(sweetSpot.distanceM > 8);
});

test('profile sanitizes optional mini-game records cleanly without altering empty defaults', () => {
  const empty = sanitizeProfile({});
  assert.equal('bestDartDarts' in empty, false);
  assert.equal('bestStoneSkips' in empty, false);

  const withRecords = sanitizeProfile({ bestDartDarts: 12, bestStoneSkips: 9 });
  assert.equal(withRecords.bestDartDarts, 12);
  assert.equal(withRecords.bestStoneSkips, 9);

  // Verify localStorage-backed recordProfileRecords works when localStorage is mocked
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
    clear: () => {
      for (const k of Object.keys(store)) delete store[k];
    },
  };

  recordProfileRecords({ dartDarts: 18, stoneSkips: 6 });
  recordProfileRecords({ dartDarts: 22, stoneSkips: 8 }); // worse dart shouldn't overwrite 18; better stone 8 should update 6
  const saved = JSON.parse(store['spinroom.profile']);
  assert.equal(saved.bestDartDarts, 18);
  assert.equal(saved.bestStoneSkips, 8);
});

test('living room interactables resolve dartboard in corner and stone_skip only at outer pier rail', () => {
  const closed = getLivingRoomInteractables(false);
  assert.ok(closed.some((i) => i.id === 'dartboard'));
  // Unreachable from inside the sliding door (-3.9 is >2.5m away from -6.45)
  assert.notEqual(findNearestInteractable(-3.9, -0.65, closed)?.id, 'stone_skip');

  const open = getLivingRoomInteractables(true);
  assert.equal(findNearestInteractable(3.55, 5.3, open)?.id, 'dartboard');
  assert.equal(findNearestInteractable(-6.45, -0.65, open)?.id, 'stone_skip');
});
