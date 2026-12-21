import test from 'node:test';
import assert from 'node:assert/strict';
import { MatchStats } from './matchStats';
import { applyResult, badges } from './profile';

test('istatistik: ace, hata, ısı haritası', () => {
  const s = new MatchStats();
  s.point('player', 'player');
  s.hit(10);
  s.point('opponent', 'player');
  s.bounce(-9, -9);
  assert.deepEqual([s.aces, s.errors, s.maxSpeedKmh, s.heat[0]], [1, 1, 36, 1]);
});
test('profil: seri sıfırlanır, en iyi seri korunur', () => {
  let p = { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
  for (const won of [true, true, true, false]) p = applyResult(p, won);
  assert.deepEqual([p.wins, p.losses, p.streak, p.bestStreak], [3, 1, 0, 3]);
  assert.equal(badges(p).length, 2);
});
