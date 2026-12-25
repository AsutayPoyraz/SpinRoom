import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ECONOMY_CONFIG,
  applyMatchReward,
  calculateMatchReward,
  sanitizeEconomy,
  spendCoins,
} from './economy';
import { ARENAS, sanitizeArenaState } from './arenas';

test('ECONOMY_CONFIG ödül hesaplaması Easy/Medium/Hard/Online ve ralli bonusunu doğru üretir', () => {
  assert.equal(calculateMatchReward('ai', true, 'Kolay', 0).total, 50);
  assert.equal(calculateMatchReward('ai', true, 'Orta', 0).total, 100);
  assert.equal(calculateMatchReward('ai', true, 'Zor', 0).total, 175);
  assert.equal(calculateMatchReward('online', true, 'Orta', 0).total, 200);
  assert.equal(calculateMatchReward('ai', false, 'Kolay', 0).total, ECONOMY_CONFIG.rewards.consolationLoss);

  const bonus = calculateMatchReward('ai', true, 'Orta', 12);
  assert.equal(bonus.rallyBonus, 10);
  assert.equal(bonus.total, 110);

  const capped = calculateMatchReward('ai', true, 'Zor', 999);
  assert.equal(capped.rallyBonus, ECONOMY_CONFIG.rewards.rallyBonusCap);
});

test('applyMatchReward aynı maç kimliğini ikinci kez ödüllendirmez (duplicate koruması)', () => {
  const reward = calculateMatchReward('ai', true, 'Orta', 5);
  const first = applyMatchReward({ coins: 20, redeemedMatchIds: [] }, 'match-1', reward);
  assert.equal(first.duplicate, false);
  assert.equal(first.granted, reward.total);
  assert.equal(first.state.coins, 20 + reward.total);

  const second = applyMatchReward(first.state, 'match-1', reward);
  assert.equal(second.duplicate, true);
  assert.equal(second.granted, 0);
  assert.equal(second.state.coins, first.state.coins);
});

test('spendCoins yetersiz bakiyeyi reddeder ve yeterli bakiyeden düşer', () => {
  const poor = spendCoins({ coins: 120, redeemedMatchIds: [] }, 250);
  assert.equal(poor.ok, false);
  assert.equal(poor.state.coins, 120);

  const ok = spendCoins({ coins: 300, redeemedMatchIds: [] }, 250);
  assert.equal(ok.ok, true);
  assert.equal(ok.state.coins, 50);
});

test('sanitizeEconomy ve sanitizeArenaState bozuk kayıtları güvenli varsayılana çeker', () => {
  const eco = sanitizeEconomy({ coins: -50, redeemedMatchIds: ['a', 123, '', 'b'] });
  assert.equal(eco.coins, 0);
  assert.deepEqual(eco.redeemedMatchIds, ['a', 'b']);

  const arena = sanitizeArenaState({ unlocked: ['neon_loft', 'invalid_id'], selected: 'sunny_park' });
  assert.ok(arena.unlocked.includes('living_room'));
  assert.ok(arena.unlocked.includes('neon_loft'));
  assert.ok(!arena.unlocked.includes('sunny_park'));
  assert.equal(arena.selected, 'living_room');
  assert.equal(ARENAS.find((a) => a.id === 'living_room')?.fiyat, 0);
});
