import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_ACHIEVEMENTS_STATE,
  sanitizeAchievements,
  unlockAchievementPure,
} from './achievements';
import { getBladeConfig } from './equipmentConfig';
import {
  applyBracketPlayerResult,
  createNewBracket,
  getOpponentForMatch,
  getPlayerCurrentMatch,
} from './tournamentBracket';
import { resolveWeatherFromClock } from './windowWeather';

describe('Faz 5 — Turnuva, Başarımlar ve Hava Durumu', () => {
  it('8li turnuva ağacı QF -> SF -> Final akışıyla şampiyonluğa ve Altın Saplı Rakete ulaşır', () => {
    let b = createNewBracket(0, false);
    assert.equal(b.matches.length, 7);
    assert.equal(b.status, 'active');
    assert.equal(b.currentRound, 0);

    // Win QF
    const qf = getPlayerCurrentMatch(b);
    assert.ok(qf && getOpponentForMatch(qf));
    b = applyBracketPlayerResult(b, true, '11-5');
    assert.equal(b.status, 'active');
    assert.equal(b.currentRound, 1);

    // Win SF
    const sf = getPlayerCurrentMatch(b);
    assert.ok(sf && getOpponentForMatch(sf));
    b = applyBracketPlayerResult(b, true, '11-8');
    assert.equal(b.status, 'active');
    assert.equal(b.currentRound, 2);

    // Win Final
    const fin = getPlayerCurrentMatch(b);
    assert.ok(fin && getOpponentForMatch(fin));
    b = applyBracketPlayerResult(b, true, '11-9');
    assert.equal(b.status, 'won');
    assert.equal(b.championships, 1);
    assert.equal(b.goldenHandleUnlocked, true);
    assert.equal(getBladeConfig('golden_handle').tournamentOnly, true);
  });

  it('turnuvada yenilgi elenmeye yol açar', () => {
    const b = createNewBracket(0, false);
    const after = applyBracketPlayerResult(b, false, '6-11');
    assert.equal(after.status, 'eliminated');
    assert.equal(after.championships, 0);
  });

  it('başarım açma duplicate korumalıdır ve sanitize bozuk verileri temizler', () => {
    const first = unlockAchievementPure(DEFAULT_ACHIEVEMENTS_STATE, 'smash_120', 1000);
    assert.equal(first.newlyUnlocked, true);
    const dup = unlockAchievementPure(first.state, 'smash_120', 2000);
    assert.equal(dup.newlyUnlocked, false);

    const clean = sanitizeAchievements({
      unlocked: { first_win: 123, bogus: 999 },
      maxSmashKmh: 999,
      maxRally: -5,
    });
    assert.equal(clean.unlocked.first_win, 123);
    assert.equal((clean.unlocked as Record<string, unknown>).bogus, undefined);
    assert.equal(clean.maxSmashKmh, 200);
    assert.equal(clean.maxRally, 0);
  });

  it('pencere hava durumu yerel saate ve manuel moda göre doğru eşleşir', () => {
    const morning = resolveWeatherFromClock('auto', new Date('2025-05-01T10:00:00'));
    assert.equal(morning.theme, 'afternoon');
    assert.equal(morning.raining, false);

    const evening = resolveWeatherFromClock('auto', new Date('2025-05-01T18:30:00'));
    assert.equal(evening.theme, 'sunset');

    const night = resolveWeatherFromClock('auto', new Date('2025-05-01T23:00:00'));
    assert.equal(night.theme, 'night');

    const rain = resolveWeatherFromClock('rain');
    assert.equal(rain.raining, true);
  });
});
