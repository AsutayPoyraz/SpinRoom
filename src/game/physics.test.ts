import test from 'node:test';
import assert from 'node:assert/strict';
import { bounceOnTable, collideNet, integrateBall } from './physics';
import { opponentMoveSpeed, planReturn, predictTargetX } from './aiController';
import { BALL_RADIUS, TABLE_HEIGHT, computeServer } from './rules';

test('spin topu işaretine göre saptırır', () => {
  for (const spin of [-2, 2]) {
    const p = { x: 0, y: 1, z: 0 }, v = { x: 0, y: 0, z: -3 };
    integrateBall(p, v, spin, 0.1);
    assert.equal(Math.sign(p.x), Math.sign(spin));
  }
});
test('file: alçak top takılır, yüksek top geçer', () => {
  assert.equal(collideNet(0.05, { x: 0, y: TABLE_HEIGHT + 0.05, z: -0.05 }, { x: 0, y: 0, z: -3 }), true);
  assert.equal(collideNet(0.05, { x: 0, y: TABLE_HEIGHT + 0.4, z: -0.05 }, { x: 0, y: 0, z: -3 }), false);
});
test('masa sekmesi ve masa dışı', () => {
  const y = TABLE_HEIGHT + BALL_RADIUS;
  const v = { x: 0, y: -2, z: -1 };
  assert.equal(bounceOnTable(y + 0.01, { x: 0, y: y - 0.01, z: -0.5 }, v, 1)?.side, 'opponent');
  assert.ok(v.y > 0 && v.y < 2);
  assert.equal(bounceOnTable(y + 0.01, { x: 2, y: y - 0.01, z: -0.5 }, { x: 0, y: -2, z: 0 }, 0), null);
});
test('yapay zeka uç durumları', () => {
  assert.equal(planReturn(0, 0, () => 0), false);
  assert.equal(planReturn(0, 1000, () => 0.179), true);
  assert.equal(planReturn(0, 1000, () => 0.181), false);
  assert.equal(predictTargetX({ x: 9, z: 0 }, { x: 0, z: -3 }, -1.9, false), 1.25);
  assert.ok(Number.isFinite(predictTargetX({ x: 0, z: 0 }, { x: 0, z: 0 }, -1.9, true)));
  assert.ok(opponentMoveSpeed('kerem') > opponentMoveSpeed('can'));
});
test('servis: 2 sayıda bir, uzatmada her sayıda değişir', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => computeServer(n, 0, 11)), ['player', 'player', 'opponent', 'opponent', 'player']);
  assert.notEqual(computeServer(10, 10, 11), computeServer(11, 10, 11));
});
