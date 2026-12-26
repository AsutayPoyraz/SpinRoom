import test from 'node:test';
import assert from 'node:assert/strict';
import { MatchStats, analyzeMomentum } from './matchStats.ts';
import { findNearestInteractable, getLivingRoomInteractables } from './colliders.ts';
import { sanitizeGameSettings } from './data.ts';
import { validateClientMessage } from './networkTypes.ts';

test('MatchStats.recordScorePoint & analyzeMomentum detect streaks and comebacks', () => {
  const stats = new MatchStats();
  // Player leads 2-0, opponent takes 4 in a row (2-4) -> comeback break & -4 streak
  stats.recordScorePoint('player', 1, 0, 1);
  stats.recordScorePoint('player', 2, 0, 1);
  stats.recordScorePoint('opponent', 2, 1, 1);
  stats.recordScorePoint('opponent', 2, 2, 1);
  stats.recordScorePoint('opponent', 2, 3, 1);
  stats.recordScorePoint('opponent', 2, 4, 1);
  stats.recordScorePoint('player', 3, 4, 1);

  assert.equal(stats.pointHistory.length, 7);
  assert.equal(stats.pointHistory[5].diff, -2);

  const analysis = analyzeMomentum(stats.pointHistory);
  assert.equal(analysis.maxAbsDiff, 2);
  assert.ok(analysis.longestStreak !== null);
  assert.equal(analysis.longestStreak.winner, 'opponent');
  assert.equal(analysis.longestStreak.length, 4);
  assert.equal(analysis.longestStreak.label, '2-0 → 2-4 (-4 Seri)');
  // Equalizing at 2-2 from 2-0 deficit/lead triggers a break marker
  assert.ok(analysis.breakIndices.includes(3));
});

test('findNearestInteractable prioritizes target player is facing when yaw is provided', () => {
  const targets = [
    { id: 'tea_tray' as const, label: 'Çay', actionHint: 'İç', x: -1, z: 0, radius: 2 },
    { id: 'ferry_wave' as const, label: 'Vapur', actionHint: 'El Salla', x: 1, z: 0, radius: 2 },
  ];
  // Facing +X (yaw = -Math.PI/2) -> should pick ferry_wave
  const rightPick = findNearestInteractable(0, 0, targets, -Math.PI / 2);
  assert.equal(rightPick?.id, 'ferry_wave');
  // Facing -X (yaw = +Math.PI/2) -> should pick tea_tray
  const leftPick = findNearestInteractable(0, 0, targets, Math.PI / 2);
  assert.equal(leftPick?.id, 'tea_tray');
});

test('getLivingRoomInteractables exposes ferry_wave only when ferryWaveReady is true', () => {
  const withoutFerry = getLivingRoomInteractables(true, false);
  assert.equal(withoutFerry.some((i) => i.id === 'ferry_wave'), false);

  const withFerry = getLivingRoomInteractables(true, true);
  assert.equal(withFerry.some((i) => i.id === 'ferry_wave'), true);
});

test('sanitizeGameSettings & networkTypes validate ballColor safely', () => {
  assert.equal(sanitizeGameSettings({ top_rengi: 'orange' }).top_rengi, 'orange');
  assert.equal(sanitizeGameSettings({ top_rengi: 'purple' as never }).top_rengi, 'white');

  const okMsg = validateClientMessage({
    type: 'room:create',
    name: 'Host',
    targetScore: 11,
    ballColor: 'orange',
  });
  assert.ok(okMsg && okMsg.type === 'room:create');
  assert.equal(okMsg.ballColor, 'orange');

  const badMsg = validateClientMessage({
    type: 'room:create',
    name: 'Host',
    targetScore: 11,
    ballColor: 'neon',
  });
  assert.ok(badMsg && badMsg.type === 'room:create');
  assert.equal('ballColor' in badMsg, false);
});
