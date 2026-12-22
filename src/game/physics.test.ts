import { FixedStepper } from './physics';
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounceOnTable, checkNetCollision, collideNet, integrateBall } from './physics';
import { opponentMoveSpeed, planReturn, predictTargetX } from './aiController';
import { BALL_RADIUS, NET_HEIGHT, TABLE_HEIGHT } from './rules';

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

test('topspin aşağı çöker, backspin havada süzülür', () => {
  const pTop = { x: 0, y: 1.1, z: 0.5 };
  const vTop = { x: 0, y: 0.8, z: -5 };
  const pFlat = { x: 0, y: 1.1, z: 0.5 };
  const vFlat = { x: 0, y: 0.8, z: -5 };
  const pBack = { x: 0, y: 1.1, z: 0.5 };
  const vBack = { x: 0, y: 0.8, z: -5 };

  for (let i = 0; i < 20; i++) {
    integrateBall(pTop, vTop, 0, 0.015, 2.2);
    integrateBall(pFlat, vFlat, 0, 0.015, 0);
    integrateBall(pBack, vBack, 0, 0.015, -2.2);
  }

  assert.ok(pTop.y < pFlat.y, 'topspin should drop lower than flat shot');
  assert.ok(pBack.y > pFlat.y, 'backspin should float higher than flat shot');
});

test('masa sekmesi: topspin ileri hızlanır, backspin frenlenir', () => {
  const y = TABLE_HEIGHT + BALL_RADIUS;
  const vTop = { x: 0, y: -2.2, z: -4.0 };
  const vBack = { x: 0, y: -2.2, z: -4.0 };
  const resTop = bounceOnTable(y + 0.01, { x: 0, y: y - 0.01, z: -0.6 }, vTop, 0, 2.0);
  const resBack = bounceOnTable(y + 0.01, { x: 0, y: y - 0.01, z: -0.6 }, vBack, 0, -2.0);

  assert.ok(resTop && resBack);
  assert.ok(Math.abs(vTop.z) > 4.0, 'topspin should accelerate forward');
  assert.ok(Math.abs(vBack.z) < 4.0, 'backspin should brake forward');
  assert.ok(vBack.y > vTop.y, 'backspin should rebound higher than topspin');
  assert.ok(resTop.spinX > 0 && resTop.spinX < 2.0);
  assert.ok(resBack.spinX < 0 && resBack.spinX > -2.0);
});

test('checkNetCollision enterpolasyonu ile file sürtmesi (graze) ve takılmayı (block) ayırır', () => {
  const netTop = TABLE_HEIGHT + NET_HEIGHT;
  const grazeVel = { x: 0, y: 0.2, z: -4.5 };
  const grazeRes = checkNetCollision(
    netTop + 0.002,
    0.15,
    { x: 0, y: netTop + 0.002, z: -0.15 },
    grazeVel,
    0,
  );
  assert.equal(grazeRes.hit, true);
  assert.equal(grazeRes.grazed, true);
  assert.ok(grazeVel.z < 0, 'grazed ball continues crossing toward opponent');

  const blockVel = { x: 0, y: 0.2, z: -8.0 };
  const blockRes = checkNetCollision(
    netTop - 0.06,
    0.2,
    { x: 0, y: netTop - 0.06, z: -0.2 },
    blockVel,
    0,
  );
  assert.equal(blockRes.hit, true);
  assert.equal(blockRes.grazed, false);
  assert.ok(blockVel.z > 0, 'blocked ball bounces back');

  // Outside net posts
  const wideRes = checkNetCollision(
    netTop - 0.05,
    0.15,
    { x: 1.5, y: netTop - 0.05, z: -0.15 },
    { x: 0, y: 0, z: -4 },
    1.5,
  );
  assert.equal(wideRes.hit, false);
});

test('dt/2 alt-adımlama yüksek dikey spin ile sonlu ve kararlı kalır', () => {
  const p = { x: 0, y: TABLE_HEIGHT + 0.22, z: 1.0 };
  const v = { x: 0.3, y: 1.1, z: -9.5 };
  for (let frame = 0; frame < 30; frame++) {
    for (let i = 0; i < 2; i++) {
      const prevY = p.y;
      const prevZ = p.z;
      const prevX = p.x;
      integrateBall(p, v, 1.8, 0.016 / 2, 2.5);
      checkNetCollision(prevY, prevZ, p, v, prevX);
      bounceOnTable(prevY, p, v, 1.8, 2.5);
    }
  }
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));
});

test('yüksek hızlı smaç fileden tünellemez (sabit adım, düşük FPS)', () => {
  const pos = { x: 0, y: TABLE_HEIGHT + 0.05, z: 0.6 };
  const vel = { x: 0, y: 0, z: -25 };
  let hit = false;
  new FixedStepper().advance(0.05, (dt) => {
    const { y, z } = pos;
    integrateBall(pos, vel, 0, dt);
    hit = checkNetCollision(y, z, pos, vel).hit;
    return !hit;
  });
  assert.ok(hit && pos.z > 0);
});

test('topspin backspine göre daha alçak ve hızlı seker', () => {
  const bounce = (spinX: number) => {
    const pos = { x: 0, y: TABLE_HEIGHT, z: -0.6 };
    const vel = { x: 0, y: -3, z: -4 };
    assert.ok(bounceOnTable(TABLE_HEIGHT + 0.1, pos, vel, 0, spinX));
    return vel;
  };
  const top = bounce(2), back = bounce(-2);
  assert.ok(top.y < back.y);
  assert.ok(Math.abs(top.z) > Math.abs(back.z));
});
