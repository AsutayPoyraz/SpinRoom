import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFootworkAnimator,
  MAX_FOOTWORK_HIP_BOUNCE,
  MAX_FOOTWORK_LUNGE_ANGLE,
  SPLIT_STEP_DURATION,
} from './footworkAnimator.ts';
import { ReplayRingBuffer, type ReplayFrame } from './replayBuffer.ts';

test('footworkAnimator produces bounded split-step hop and lateral lunge', () => {
  const anim = createFootworkAnimator();
  let t = 0;

  // Warm up active blend
  for (let i = 0; i < 12; i += 1) {
    t += 0.016;
    anim.update({ dt: 0.016, time: t, vx: 0, vz: 0, active: true });
  }

  anim.triggerSplitStep();
  let peakHop = 0;
  let maxLegAbs = 0;
  const steps = Math.ceil(SPLIT_STEP_DURATION / 0.016) + 6;
  for (let i = 0; i < steps; i += 1) {
    t += 0.016;
    const out = anim.update({ dt: 0.016, time: t, vx: 2.8, vz: -1.4, active: true });
    assert.ok(out.hipOffsetY >= 0, 'hipOffsetY must never go below ground');
    assert.ok(
      out.hipOffsetY <= MAX_FOOTWORK_HIP_BOUNCE + 1e-6,
      `hipOffsetY ${out.hipOffsetY} exceeds max ${MAX_FOOTWORK_HIP_BOUNCE}`,
    );
    peakHop = Math.max(peakHop, out.hipOffsetY);
    maxLegAbs = Math.max(maxLegAbs, Math.abs(out.hipLX), Math.abs(out.hipRX));
  }

  assert.ok(peakHop > 0.02, `expected visible split-step hop, got ${peakHop}`);
  assert.ok(
    maxLegAbs <= MAX_FOOTWORK_LUNGE_ANGLE + 1e-6,
    `lunge angle ${maxLegAbs} exceeds clamp ${MAX_FOOTWORK_LUNGE_ANGLE}`,
  );
});

test('footworkAnimator smoothly neutralizes to zero when deactivated', () => {
  const anim = createFootworkAnimator();
  let t = 0;

  for (let i = 0; i < 20; i += 1) {
    t += 0.016;
    anim.update({ dt: 0.016, time: t, vx: -2.2, vz: 0.6, active: true });
  }
  assert.ok(anim.targets.blend > 0.8);

  for (let i = 0; i < 60; i += 1) {
    t += 0.016;
    anim.update({ dt: 0.016, time: t, vx: 0, vz: 0, active: false });
  }
  assert.equal(anim.targets.blend, 0);
  assert.equal(anim.targets.hipOffsetY, 0);
  assert.equal(anim.targets.torsoLeanX, 0);
  assert.equal(anim.targets.counterArmPitch, 0);
});

test('ReplayRingBuffer preserves and interpolates oHipY and oLeanX', () => {
  const buf = new ReplayRingBuffer(32);
  for (let i = 0; i < 12; i += 1) {
    const ratio = i / 11;
    buf.push(
      i * 0.05,
      0,
      1.0,
      ratio,
      65,
      0.2,
      0.1,
      0.1,
      0.9,
      1.3,
      0,
      0,
      0,
      ratio * 0.5,
      -1.5,
      ratio * 0.05,
      ratio * 0.12,
    );
  }

  assert.equal(buf.captureClip('long_rally', 65, 6), true);
  assert.equal(buf.hasClip(), true);

  const out: ReplayFrame = {
    t: 0, bx: 0, by: 0, bz: 0, kmh: 0, spinX: 0, spinZ: 0,
    prx: 0, pry: 0, prz: 0, pRotX: 0, pRotY: 0, pRotZ: 0,
    ox: 0, oz: 0, oHipY: 0, oLeanX: 0,
  };
  assert.equal(buf.sample(0.5, out), true);
  assert.ok(Math.abs((out.oHipY ?? 0) - 0.025) < 0.002, `unexpected oHipY: ${out.oHipY}`);
  assert.ok(Math.abs((out.oLeanX ?? 0) - 0.06) < 0.004, `unexpected oLeanX: ${out.oLeanX}`);
});
