import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FixedStepper,
  PaddleKinematics,
  bounceOnTable,
  checkNetCollision,
  collideNet,
  computeMagnusAccel,
  integrateBall,
  SQUASH_DURATION,
  TABLE_FRICTION_MU,
  applySquashToMatrix,
  integrateOrientation,
  squashEnvelope,
  visualOmega,
  resolvePaddleImpact,
  spinPairToOmega,
  sweptPaddleBallHit,
} from './physics';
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

test('3D vektörel Magnus kuvveti (ω × v) topspin dalış, backspin süzülme ve yan kavis üretir', () => {
  const velForward = { x: 0, y: 0, z: -8 };
  const topOmega = spinPairToOmega(2.0, 0, -1);
  const backOmega = spinPairToOmega(-2.0, 0, -1);
  const rightOmega = spinPairToOmega(0, 2.0, -1);

  const aTop = computeMagnusAccel(topOmega, velForward);
  const aBack = computeMagnusAccel(backOmega, velForward);
  const aRight = computeMagnusAccel(rightOmega, velForward);

  assert.ok(aTop.y < 0, 'topspin dives downward (-Y)');
  assert.ok(aBack.y > 0, 'backspin floats upward (+Y)');
  assert.ok(aRight.x > 0, 'positive sidespin curves toward +X');
});

test('swept-segment CCD hızlı smaçta raket içinden tünellemeyi önler', () => {
  const hit = sweptPaddleBallHit(
    { x: 0, y: 1.0, z: 0.9 },
    { x: 0, y: 1.0, z: 1.9 },
    { x: 0, y: 1.0, z: 1.55 },
    { x: 0, y: 1.0, z: 1.4 },
    { x: 0, y: 0, z: -1 },
    0.25,
    0.25,
  );
  assert.equal(hit.hit, true);
  assert.ok(hit.t >= 0 && hit.t <= 1);
  assert.ok(hit.contact.z > 0.9 && hit.contact.z < 1.9);

  const miss = sweptPaddleBallHit(
    { x: 0.85, y: 1.0, z: 0.9 },
    { x: 0.85, y: 1.0, z: 1.9 },
    { x: 0, y: 1.0, z: 1.45 },
    { x: 0, y: 1.0, z: 1.45 },
    { x: 0, y: 0, z: -1 },
    0.25,
    0.25,
  );
  assert.equal(miss.hit, false);
});

test('PaddleKinematics doğrusal ve açısal raket hızını yumuşatıp hesaplar', () => {
  const kin = new PaddleKinematics(4);
  kin.update({ x: 0, y: 1, z: 1.5 }, { x: 0, y: 0, z: 0 }, 1 / 60);
  kin.update({ x: 0.05, y: 1.04, z: 1.46 }, { x: -0.05, y: 0.04, z: 0 }, 1 / 60);
  kin.update({ x: 0.1, y: 1.08, z: 1.42 }, { x: -0.1, y: 0.08, z: 0 }, 1 / 60);

  assert.ok(kin.linearVel.x > 0 && kin.linearVel.y > 0 && kin.linearVel.z < 0);
  assert.ok(kin.angularVel.x < 0 && kin.angularVel.y > 0);
  assert.ok(Number.isFinite(kin.linearVel.x) && Math.abs(kin.linearVel.x) <= 18);
  kin.reset();
  assert.equal(kin.linearVel.x, 0);
});

test('resolvePaddleImpact normal ve teğetsel impulsu ayırıp taramaya göre spin üretir', () => {
  const baseBall = { x: 0, y: -0.5, z: 5.5 };
  const normal = { x: 0, y: 0.14, z: -0.99 };
  const topBrush = resolvePaddleImpact(baseBall, 0, 0, { x: 0, y: 3.2, z: -1.8 }, { x: 0, y: 0, z: 0 }, normal);
  const backBrush = resolvePaddleImpact(baseBall, 0, 0, { x: 0, y: -3.2, z: -1.2 }, { x: 0, y: 0, z: 0 }, normal);
  const sideBrush = resolvePaddleImpact(baseBall, 0, 0, { x: 3.5, y: 0, z: -1.5 }, { x: 0, y: 0, z: 0 }, normal);

  assert.ok(topBrush.spinX > 0, 'upward brush produces topspin');
  assert.ok(backBrush.spinX < 0, 'downward brush produces backspin');
  assert.ok(sideBrush.spinZ > 0, 'lateral brush produces sidespin');
  assert.ok(topBrush.velocity.z < 0, 'rebounds toward opponent');
  assert.ok(topBrush.impactStrength > 0.3 && topBrush.spinMagnitude > 0);
});

test('checkNetCollision file sürtmesinde (graze) spinli topu yana saptırıp yavaşlatır', () => {
  const netTop = TABLE_HEIGHT + NET_HEIGHT;
  const vel = { x: 0, y: 0.25, z: -6.0 };
  const res = checkNetCollision(netTop + 0.002, 0.15, { x: 0, y: netTop + 0.002, z: -0.15 }, vel, 0, 2.0);
  assert.equal(res.hit, true);
  assert.equal(res.grazed, true);
  assert.ok(Math.abs(vel.z) < 6.0, 'slows down after grazing net cord');
  assert.ok(vel.x > 0, 'sidespin deflects ball on net-cord graze');
});


test('Coulomb: raket teması tutma/kayma ayrımı yapar ve |Jt| <= mu*Jn kalır', () => {
  const ball = { x: 0, y: 0, z: 3 };
  const n = { x: 0, y: 0, z: -1 };
  const zero = { x: 0, y: 0, z: 0 };
  const grip = resolvePaddleImpact(ball, 0, 0, { x: 0, y: 1, z: -1 }, zero, n, { friction: 0.6 });
  const slip = resolvePaddleImpact(ball, 0, 0, { x: 0, y: 30, z: -1 }, zero, n, { friction: 0.6 });
  assert.equal(grip.frictionPhase, 'stick');
  assert.equal(slip.frictionPhase, 'slip');
  for (const r of [grip, slip]) assert.ok(r.tangentialImpulse <= 0.6 * r.normalImpulse + 1e-9);
});

test('Coulomb: alçak sekmede masa spin itmesi sınırlanır', () => {
  const y = TABLE_HEIGHT + BALL_RADIUS;
  const bounce = (vy: number) => {
    const v = { x: 0, y: vy, z: -4 };
    const r = bounceOnTable(y + 0.01, { x: 0, y: y - 0.01, z: -0.5 }, v, 0, 2);
    return { r, dvz: Math.abs(v.z + 4), jn: Math.abs(vy) * (1 + (0.82 - 2 * 0.035)) };
  };
  const hard = bounce(-3);
  const graze = bounce(-0.4);
  assert.equal(hard.r?.frictionPhase, 'stick');
  assert.equal(graze.r?.frictionPhase, 'slip');
  assert.ok(graze.dvz <= TABLE_FRICTION_MU * graze.jn + 1e-9);
});

test('görsel dönüş: quaternion birim kalır, ezilme hacmi korur ve söner', () => {
  const q = { x: 0, y: 0, z: 0, w: 1 };
  const omega = visualOmega(1, 0, -4, { x: 0, y: 0, z: 0 });
  assert.ok(omega.x < 0, 'ileri topspin -X ekseninde döner');
  for (let i = 0; i < 1000; i++) integrateOrientation(q, omega, 1 / 120);
  assert.ok(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 1e-9);

  const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1];
  applySquashToMatrix(m, { x: 0, y: 0, z: 1 }, squashEnvelope(0));
  assert.ok(m[10] < 1 && m[0] > 1);
  assert.ok(Math.abs(m[0] * m[5] * m[10] - 1) < 1e-9);
  assert.deepEqual(m.slice(12), [5, 6, 7, 1]);
  assert.equal(squashEnvelope(SQUASH_DURATION), 0);
});
