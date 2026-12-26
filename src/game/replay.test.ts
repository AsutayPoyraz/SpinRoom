import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ReplayRingBuffer,
  shouldAutoTriggerReplay,
  type ReplayFrame,
} from './replayBuffer';

function makeSample(): ReplayFrame {
  return {
    t: 0, bx: 0, by: 0, bz: 0, kmh: 0, spinX: 0, spinZ: 0,
    prx: 0, pry: 0, prz: 0, pRotX: 0, pRotY: 0, pRotZ: 0, ox: 0, oz: 0,
  };
}

describe('replayBuffer', () => {
  it('sabit boyutlu ring buffer taşma yapmadan son kareleri kronolojik saklar', () => {
    const buf = new ReplayRingBuffer(30);
    for (let i = 0; i < 50; i++) {
      buf.push(i * 0.016, i, 1, -i, 60 + i, 0.2, -0.1, 0, 1, 1.5, 0, 0, 0, 0, -1.8);
    }
    assert.equal(buf.getFrameCount(), 30);
    assert.equal(buf.captureClip('smash', 109, 8), true);
    assert.equal(buf.hasClip(), true);

    const out = makeSample();
    buf.sample(0, out);
    assert.equal(out.bx, 20); // oldest kept frame is 50 - 30 = 20
    buf.sample(1, out);
    assert.equal(out.bx, 49);
    buf.sample(0.5, out);
    assert.ok(out.bx > 33 && out.bx < 36);
  });

  it('otomatik replay tetikleyicileri smaç, uzun ralli ve maç sayısını doğru seçer', () => {
    assert.equal(shouldAutoTriggerReplay(105, 4, false), 'smash');
    assert.equal(shouldAutoTriggerReplay(72, 12, false), 'long_rally');
    assert.equal(shouldAutoTriggerReplay(72, 4, true), 'match_point');
    assert.equal(shouldAutoTriggerReplay(72, 4, false), null);
  });
});

it('top yönelimi ve ezilme tekrarda korunur, eski kareler alansız kalır', () => {
  const buf = new ReplayRingBuffer(30);
  const out = {} as Parameters<ReplayRingBuffer['sample']>[1];
  const push = (i: number) => buf.push(i * 0.02, 0, 1, 0, 50, 0, 0, 0, 1, 1.5, 0, 0, 0, 0, -1.8);
  for (let i = 0; i < 12; i++) push(i);
  buf.captureClip('manual', 50, 1);
  buf.sample(0.5, out);
  assert.equal(out.bqw, undefined);
  buf.clear();
  for (let i = 0; i < 12; i++) {
    push(i);
    buf.annotateBall({ x: 0, y: 0, z: 0, w: i % 2 ? -1 : 1 }, 0.1, { x: 0, y: 1, z: 0 });
  }
  buf.captureClip('manual', 50, 1);
  buf.sample(0.5, out);
  assert.ok(Math.abs(Math.abs(out.bqw ?? 0) - 1) < 1e-9);
  assert.ok(Math.abs((out.bSq ?? 0) - 0.1) < 1e-9);
  assert.equal(out.bSny, 1);
});
