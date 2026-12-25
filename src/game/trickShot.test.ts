import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TRICK_SHOT_LEVELS,
  computeTrickShotStars,
  getTrickShotLevel,
  isOnOpponentTableBounds,
  spinMatchesRequirement,
} from './trickShotLevels';
import {
  DEFAULT_TRICKSHOT_PROGRESS,
  applyTrickShotResult,
  getTotalTrickShotStars,
  sanitizeTrickShotProgress,
} from './trickShotState';

describe('trickShot', () => {
  it('18 seviyenin tamamı geçerli masa sınırları içinde ve hedef içerir', () => {
    assert.equal(TRICK_SHOT_LEVELS.length, 18);
    for (const lvl of TRICK_SHOT_LEVELS) {
      assert.ok(lvl.ballLimit >= 5);
      assert.ok(lvl.cups.length + lvl.rings.length >= 1);
      for (const c of lvl.cups) {
        assert.ok(
          isOnOpponentTableBounds(c.x, c.z),
          `level ${lvl.id} cup ${c.id} out of bounds`,
        );
      }
      for (const r of lvl.rings) {
        assert.ok(
          isOnOpponentTableBounds(r.x, r.z),
          `level ${lvl.id} ring ${r.id} out of bounds`,
        );
      }
    }
  });

  it('yıldız puanlamasını kullanılan top sayısına göre doğru hesaplar', () => {
    const lvl = getTrickShotLevel(3);
    assert.equal(computeTrickShotStars(lvl, false, 1), 0);
    assert.equal(computeTrickShotStars(lvl, true, lvl.threeStarMaxBalls), 3);
    assert.equal(computeTrickShotStars(lvl, true, lvl.twoStarMaxBalls), 2);
    assert.equal(computeTrickShotStars(lvl, true, lvl.ballLimit), 1);
  });

  it('falso şartlarını topspin, backspin ve sidespin için doğru doğrular', () => {
    assert.equal(spinMatchesRequirement('any', 0, 0), true);
    assert.equal(spinMatchesRequirement('topspin', 0.6, 0), true);
    assert.equal(spinMatchesRequirement('topspin', -0.4, 0), false);
    assert.equal(spinMatchesRequirement('backspin', -0.5, 0), true);
    assert.equal(spinMatchesRequirement('backspin', 0.2, 0), false);
    assert.equal(spinMatchesRequirement('sidespin', 0, 0.7), true);
    assert.equal(spinMatchesRequirement('sidespin', 0, 0.1), false);
  });

  it('coin ödülü duplicate korumalıdır: yalnızca yeni yıldız ve ilk tamamlama ödenir', () => {
    const lvl = getTrickShotLevel(1);
    const first = applyTrickShotResult(DEFAULT_TRICKSHOT_PROGRESS, 1, 2, 3);
    assert.equal(first.firstClear, true);
    assert.equal(first.newStars, 2);
    assert.equal(first.coinsToGrant, lvl.firstClearBonus + 2 * lvl.coinPerStar);
    assert.equal(first.progress.unlockedLevel, 2);

    // Same 2-star repeat grants 0 coins
    const repeat = applyTrickShotResult(first.progress, 1, 2, 2);
    assert.equal(repeat.firstClear, false);
    assert.equal(repeat.newStars, 0);
    assert.equal(repeat.coinsToGrant, 0);

    // Upgrading from 2 -> 3 stars grants exactly 1 star reward
    const upgrade = applyTrickShotResult(repeat.progress, 1, 3, 1);
    assert.equal(upgrade.firstClear, false);
    assert.equal(upgrade.newStars, 1);
    assert.equal(upgrade.coinsToGrant, lvl.coinPerStar);
    assert.equal(getTotalTrickShotStars(upgrade.progress), 3);
  });

  it('sanitizeTrickShotProgress bozuk localStorage verilerini güvenli aralıklara çeker', () => {
    const clean = sanitizeTrickShotProgress({
      starsByLevel: { 1: 99, 2: -3, 99: 3, foo: 2 },
      bestBallsByLevel: { 1: 2, 2: -1 },
      unlockedLevel: 999,
    });
    assert.equal(clean.starsByLevel[1], 3);
    assert.equal(clean.starsByLevel[2], undefined);
    assert.equal(clean.starsByLevel[99], undefined);
    assert.equal(clean.bestBallsByLevel[1], 2);
    assert.equal(clean.bestBallsByLevel[2], undefined);
    assert.equal(clean.unlockedLevel, TRICK_SHOT_LEVELS.length);
  });
});
