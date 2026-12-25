import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRAINING_CONFIG,
  planTrainingShot,
  sanitizeTrainingConfig,
} from './trainingRobot';
import { TABLE_HALF_W } from './rules';

test('sanitizeTrainingConfig clamps speed, spinAmount, intervalSec and rejects invalid enums', () => {
  const clean = sanitizeTrainingConfig({
    speed: 99,
    spinAmount: -20,
    intervalSec: 0.1,
    spinType: 'invalid' as never,
    direction: 'nowhere' as never,
  });
  assert.equal(clean.speed, 1.4);
  assert.equal(clean.spinAmount, 0);
  assert.equal(clean.intervalSec, 0.8);
  assert.equal(clean.spinType, DEFAULT_TRAINING_CONFIG.spinType);
  assert.equal(clean.direction, DEFAULT_TRAINING_CONFIG.direction);
});

test('planTrainingShot produces opposite spin signs for topspin/backspin and left/right sidespin', () => {
  const top = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, spinType: 'topspin', spinAmount: 80 }, 0, () => 0.5);
  const back = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, spinType: 'backspin', spinAmount: 80 }, 0, () => 0.5);
  assert.ok(top.spinX > 0.5);
  assert.ok(back.spinX < -0.5);

  const left = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, spinType: 'sidespin_left', spinAmount: 90 }, 0, () => 0.5);
  const right = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, spinType: 'sidespin_right', spinAmount: 90 }, 0, () => 0.5);
  assert.ok(left.spinZ < -0.5);
  assert.ok(right.spinZ > 0.5);
});

test('planTrainingShot alternates forehand/backhand targets inside table width', () => {
  const p0 = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, direction: 'alternate' }, 0, () => 0.5);
  const p1 = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, direction: 'alternate' }, p0.nextAlternateIndex, () => 0.5);
  assert.ok(p0.aimX > 0 && p0.aimX < TABLE_HALF_W);
  assert.ok(p1.aimX < 0 && p1.aimX > -TABLE_HALF_W);
  assert.ok(p0.vz > 0, 'robot fires toward player (+Z)');
});

test('higher speed config yields faster forward velocity (vz)', () => {
  const slow = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, speed: 0.65, spinType: 'flat' }, 0, () => 0.5);
  const fast = planTrainingShot({ ...DEFAULT_TRAINING_CONFIG, speed: 1.35, spinType: 'flat' }, 0, () => 0.5);
  assert.ok(fast.vz > slow.vz);
});
