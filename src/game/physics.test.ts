import test from 'node:test';
import assert from 'node:assert/strict';
import { bounceOnTable, collideNet, integrateBall } from './physics';
import { opponentMoveSpeed, planReturn, predictTargetX } from './aiController';
import { BALL_RADIUS, TABLE_HEIGHT } from './rules';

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
test('hava sürtünmesi üstel sönümleme ile kare hızından bağımsız kalır', () => {
  const vSingle = { x: 0, y: 0, z: -10 };
  const pSingle = { x: 0, y: 1, z: 0 };
  integrateBall(pSingle, vSingle, 0, 0.05);

  const vSub = { x: 0, y: 0, z: -10 };
  const pSub = { x: 0, y: 1, z: 0 };
  integrateBall(pSub, vSub, 0, 0.025);
  integrateBall(pSub, vSub, 0, 0.025);

  assert.ok(Math.abs(vSingle.z - vSub.z) < 1e-6);
  assert.ok(Math.abs(vSingle.z - -10 * Math.exp(-0.08 * 0.05)) < 1e-6);
});
test('dt/2 sub-stepping yüksek hızlı smaçta masa ve file temasını kaçırmaz', () => {
  const surfaceY = TABLE_HEIGHT + BALL_RADIUS;
  const pos = { x: 0, y: surfaceY + 0.04, z: 0.25 };
  const vel = { x: 0, y: -3.2, z: -12 };
  const dt = 0.05;
  let bounced = false;
  let hitNet = false;

  for (let i = 0; i < 2; i++) {
    const prevZ = pos.z;
    const prevY = pos.y;
    integrateBall(pos, vel, 0, dt / 2);
    if (collideNet(prevZ, pos, vel)) hitNet = true;
    const b = bounceOnTable(prevY, pos, vel, 0);
    if (b) bounced = true;
  }

  assert.equal(bounced || hitNet, true);
  assert.ok(pos.y >= TABLE_HEIGHT);
});


