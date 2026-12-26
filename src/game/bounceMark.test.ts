import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBounceMark } from './bounceMark';

test('evaluateBounceMark ignores gentle rolls and out-of-table hits', () => {
  const gentle = evaluateBounceMark({
    x: 0.1,
    z: 0.3,
    speedSq: 4.0,
    spinX: 0.08,
    spinZ: 0.05,
    impact: 0.5,
    halfWidth: 0.76,
    halfLength: 1.37,
  });
  assert.equal(gentle.spawn, false);

  const outside = evaluateBounceMark({
    x: 0.9,
    z: 0.2,
    speedSq: 60,
    spinX: 1.5,
    spinZ: 0.6,
    impact: 4,
    halfWidth: 0.76,
    halfLength: 1.37,
  });
  assert.equal(outside.spawn, false);
});

test('evaluateBounceMark emits subtle elongated mark with 1-2.5s fade for fast or high-spin hits', () => {
  const fast = evaluateBounceMark({
    x: 0.2,
    z: -0.45,
    velX: 2.0,
    velZ: -6.0,
    speedSq: 48,
    spinX: 0.2,
    spinZ: 0.1,
    impact: 3.5,
    halfWidth: 0.76,
    halfLength: 1.37,
  });
  assert.equal(fast.spawn, true);
  assert.ok(fast.opacity >= 0.12 && fast.opacity <= 0.36);
  assert.ok(fast.maxLifeSec >= 1.0 && fast.maxLifeSec <= 2.5);
  assert.ok(fast.lengthScale > fast.widthScale);

  const spinny = evaluateBounceMark({
    x: -0.15,
    z: 0.5,
    velX: 0.5,
    velZ: 3.2,
    speedSq: 10,
    spinX: 1.15,
    spinZ: 0.35,
    impact: 1.1,
    halfWidth: 0.76,
    halfLength: 1.37,
  });
  assert.equal(spinny.spawn, true);
  assert.ok(spinny.maxLifeSec >= 1.0 && spinny.maxLifeSec <= 2.5);
});
