import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeJoystickVector,
  computeTouchPaddleDelta,
  isTouchUiActive,
  shouldTriggerSwipeHit,
} from './touchControls';
import { sanitizeGameSettings } from './data';

test('isTouchUiActive dokunmatik zorlama ve otomatik algılamayı yönetir', () => {
  assert.equal(isTouchUiActive('acik', false), true);
  assert.equal(isTouchUiActive('kapali', true), false);
  assert.equal(isTouchUiActive('oto', true), true);
  assert.equal(isTouchUiActive('oto', false), false);
  assert.equal(isTouchUiActive(undefined, true), true);
});

test('computeTouchPaddleDelta hassasiyete göre ölçeklenir ve Y eksenini çevirir', () => {
  const base = computeTouchPaddleDelta(40, -30, 800, 400, 100);
  const dbl = computeTouchPaddleDelta(40, -30, 800, 400, 200);
  assert.ok(base.ndcDx > 0);
  assert.ok(base.ndcDy > 0); // yukarı parmak kaydırma -> +Y
  assert.ok(Math.abs(dbl.ndcDx - base.ndcDx * 2) < 1e-6);
  assert.ok(Math.abs(dbl.velY - base.velY * 2) < 1e-6);
});

test('shouldTriggerSwipeHit yavaş sürüklemede tetiklenmez, hızlı kaydırmada tetiklenir', () => {
  assert.equal(shouldTriggerSwipeHit(0.6, 0.8, 25), false);
  assert.equal(shouldTriggerSwipeHit(1.2, 3.0, 10), false); // mesafe çok kısa (tap sayılır)
  assert.equal(shouldTriggerSwipeHit(0.4, 2.5, 24), true); // hızlı yukarı kaydırma
  assert.equal(shouldTriggerSwipeHit(4.5, 0.2, 30), true); // hızlı yana falso kaydırması
});

test('computeJoystickVector ölü bölge ve birim çember sınırlamasını uygular', () => {
  const dead = computeJoystickVector(2, -2, 44);
  assert.equal(dead.forward, 0);
  assert.equal(dead.strafe, 0);

  const up = computeJoystickVector(0, -44, 44);
  assert.ok(up.forward > 0.99);
  assert.equal(up.strafe, 0);

  const diag = computeJoystickVector(120, -120, 44);
  assert.ok(Math.hypot(diag.forward, diag.strafe) <= 1.0001);
  assert.ok(diag.forward > 0 && diag.strafe > 0);
});

test('sanitizeGameSettings dokunmatik kontrol ve hassasiyet değerlerini doğrular', () => {
  const clean = sanitizeGameSettings({
    dokunmatik_kontrol: 'acik',
    dokunmatik_hassasiyet: 999,
  });
  assert.equal(clean.dokunmatik_kontrol, 'acik');
  assert.equal(clean.dokunmatik_hassasiyet, 200);

  const fallback = sanitizeGameSettings({
    dokunmatik_kontrol: 'bozuk' as unknown as 'oto',
    dokunmatik_hassasiyet: 10,
  });
  assert.equal(fallback.dokunmatik_kontrol, 'oto');
  assert.equal(fallback.dokunmatik_hassasiyet, 50);
});
