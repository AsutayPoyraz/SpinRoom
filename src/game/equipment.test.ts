import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STANDARD_EQUAL_RACKET_STATS,
  applyBladePurchase,
  applyRubberPurchase,
  defaultEquipmentState,
  getEffectiveEquipmentPhysics,
  sanitizeEquipmentState,
} from './equipmentConfig';
import { sanitizeDecorationState } from './decorations';

test('getEffectiveEquipmentPhysics normal ve Eşit Raket modlarını doğru ayırır', () => {
  const fastTacky = getEffectiveEquipmentPhysics('fast_carbon', 'tacky_spin', false);
  assert.ok(fastTacky.speed > 1.15);
  assert.ok(fastTacky.spin > 1.3);
  assert.ok(fastTacky.magnus > 1.1);
  assert.equal(fastTacky.equalized, false);

  const equal = getEffectiveEquipmentPhysics('fast_carbon', 'tacky_spin', true);
  assert.deepEqual(equal, STANDARD_EQUAL_RACKET_STATS);
  assert.equal(equal.equalized, true);
});

test('applyBladePurchase ve applyRubberPurchase bakiye ve tekrar alım korumasını uygular', () => {
  const base = defaultEquipmentState();
  const fail = applyBladePurchase(base, 50, 'fast_carbon');
  assert.equal(fail.ok, false);
  assert.equal(fail.coins, 50);

  const okBlade = applyBladePurchase(base, 500, 'fast_carbon');
  assert.equal(okBlade.ok, true);
  assert.equal(okBlade.coins, 280);
  assert.equal(okBlade.state.equippedBlade, 'fast_carbon');

  // Aynı tahta ikinci kez ücret düşmez
  const dup = applyBladePurchase(okBlade.state, okBlade.coins, 'fast_carbon');
  assert.equal(dup.ok, true);
  assert.equal(dup.coins, 280);

  const okRubber = applyRubberPurchase(okBlade.state, okBlade.coins, 'tacky_spin');
  assert.equal(okRubber.ok, true);
  assert.equal(okRubber.coins, 20);
  assert.equal(okRubber.state.equippedRubber, 'tacky_spin');
});

test('sanitizeEquipmentState ve sanitizeDecorationState bozuk veriyi güvenle temizler', () => {
  const eq = sanitizeEquipmentState({
    ownedBlades: ['unknown'],
    equippedBlade: 'fast_carbon', // sahip değil
    equippedRubber: 'tacky_spin',
  });
  assert.deepEqual(eq.ownedBlades, ['classic_wood']);
  assert.equal(eq.equippedBlade, 'classic_wood');
  assert.equal(eq.equippedRubber, 'standard_control');

  const dec = sanitizeDecorationState({
    ownedIds: ['wall_clock', 'invalid'],
    enabledIds: ['wall_clock', 'sideboard_lamp'],
    rugStyle: 'emerald', // sahip değil
  });
  assert.deepEqual(dec.ownedIds, ['wall_clock']);
  assert.deepEqual(dec.enabledIds, ['wall_clock']);
  assert.equal(dec.rugStyle, 'classic');
});
