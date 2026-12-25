import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OPPONENT_SAFE_BACK_Z,
  OPPONENT_SAFE_SIDE_X,
  PHASE_TIMEOUTS,
  TABLE_HEIGHT,
  TABLE_HALF_L,
  TABLE_HALF_W,
  applySpinOnBounce,
  checkMatchWinner,
  checkSeriesWinner,
  clampOpponentPosition,
  clampSafePickupTarget,
  clampTargetScore,
  computeOpponentAiShot,
  computeServer,
  computeSideCorridorWaypoint,
  effectiveTwoPointLead,
  evaluateServeBounce,
  evaluateServeEnd,
  getTableSideAt,
  isBallStalledOrInvalid,
  isDeuceScore,
  isDiagonalServeValid,
  nextSetInitialServer,
  pickNonRepeatingIndex,
  resolveOutOrFloorWinner,
  setsToWin,
  solveBallisticVelocity,
  solveServeVelocity,
} from './rules';
import { bounceOnTable, checkNetCollision, integrateBall } from './physics';
import { computeOpponentServePlan, pickWeakColumnFromHeat } from './aiController';

test('checkMatchWinner respects standard target score without 2-point lead', () => {
  assert.equal(
    checkMatchWinner({ playerScore: 11, opponentScore: 10, targetScore: 11, twoPointLead: false }),
    'player',
  );
  assert.equal(
    checkMatchWinner({ playerScore: 4, opponentScore: 5, targetScore: 5, twoPointLead: false }),
    'opponent',
  );
  assert.equal(
    checkMatchWinner({ playerScore: 10, opponentScore: 9, targetScore: 11, twoPointLead: false }),
    null,
  );
});

test('checkMatchWinner enforces 2-point lead when enabled', () => {
  assert.equal(
    checkMatchWinner({ playerScore: 11, opponentScore: 10, targetScore: 11, twoPointLead: true }),
    null,
  );
  assert.equal(
    checkMatchWinner({ playerScore: 12, opponentScore: 10, targetScore: 11, twoPointLead: true }),
    'player',
  );
  assert.equal(
    checkMatchWinner({ playerScore: 11, opponentScore: 13, targetScore: 11, twoPointLead: true }),
    'opponent',
  );
});

test('computeServer swaps every 2 points and every 1 point in deuce', () => {
  assert.equal(computeServer(0, 0, 11, 'player'), 'player');
  assert.equal(computeServer(1, 0, 11, 'player'), 'player');
  assert.equal(computeServer(1, 1, 11, 'player'), 'opponent');
  assert.equal(computeServer(2, 1, 11, 'player'), 'opponent');
  assert.equal(computeServer(2, 2, 11, 'player'), 'player');
  // Deuce at 10-10 switches every single point
  const s10_10 = computeServer(10, 10, 11, 'player');
  const s11_10 = computeServer(11, 10, 11, 'player');
  assert.notEqual(s10_10, s11_10);
});

test('pickNonRepeatingIndex never repeats previous index when length > 1', () => {
  assert.equal(pickNonRepeatingIndex(1, 0, () => 0.9), 0);
  for (let i = 0; i < 4; i++) {
    const next = pickNonRepeatingIndex(4, i, () => 0.1 * i);
    assert.notEqual(next, i);
    assert.ok(next >= 0 && next < 4);
  }
});

test('getTableSideAt identifies player (+Z), opponent (-Z), and out bounds', () => {
  assert.equal(getTableSideAt(0, 0.5), 'player');
  assert.equal(getTableSideAt(0, -0.5), 'opponent');
  assert.equal(getTableSideAt(TABLE_HALF_W + 0.2, 0.2), null);
  assert.equal(getTableSideAt(0, TABLE_HALF_L + 0.2), null);
});

test('solveBallisticVelocity hits target point exactly after flightTime', () => {
  const sy = TABLE_HEIGHT + 0.18;
  const sz = 1.1;
  const ty = TABLE_HEIGHT;
  const tz = -0.75;
  const t = 0.52;
  const v = solveBallisticVelocity(0, sy, sz, 0.35, ty, tz, t);
  const landedX = 0 + v.vx * t;
  const landedY = sy + v.vy * t + 0.5 * -9.81 * t * t;
  const landedZ = sz + v.vz * t;
  assert.ok(Math.abs(landedX - 0.35) < 1e-6);
  assert.ok(Math.abs(landedY - ty) < 1e-6);
  assert.ok(Math.abs(landedZ - tz) < 1e-6);
});

test('resolveOutOrFloorWinner handles legal winner vs fault vs net', () => {
  assert.equal(resolveOutOrFloorWinner('player', 'opponent', 1, false), 'player');
  assert.equal(resolveOutOrFloorWinner('player', null, 0, false), 'opponent');
  assert.equal(resolveOutOrFloorWinner('player', 'player', 0, false), 'opponent');
  assert.equal(resolveOutOrFloorWinner('opponent', 'player', 1, true), 'player');
});

test('clampTargetScore bounds values safely', () => {
  assert.equal(clampTargetScore(0), 1);
  assert.equal(clampTargetScore(150), 99);
  assert.equal(clampTargetScore(NaN), 11);
  assert.equal(clampTargetScore(11.4), 11);
});

test('clampOpponentPosition keeps opponent outside table volume and >=0.55m behind edge', () => {
  const inside = clampOpponentPosition(0.1, -1.0);
  assert.ok(
    inside.z <= OPPONENT_SAFE_BACK_Z || Math.abs(inside.x) >= OPPONENT_SAFE_SIDE_X,
    'must be pushed outside table box',
  );
  const rear = clampOpponentPosition(0, -1.6);
  assert.ok(rear.z <= -TABLE_HALF_L - 0.55, 'must stay at least 0.55m behind back edge');
  const side = clampOpponentPosition(-1.25, -0.6);
  assert.equal(side.x, -1.25);
  assert.equal(side.z, -0.6);
});

test('computeSideCorridorWaypoint routes around table corners instead of clipping through', () => {
  const wp = computeSideCorridorWaypoint(0, -1.96, -1.25, -0.65);
  assert.ok(wp.x <= -OPPONENT_SAFE_SIDE_X, 'should detour to left side corridor');
  assert.ok(wp.z <= OPPONENT_SAFE_BACK_Z, 'should clear back corner before walking forward');

  const ret = computeSideCorridorWaypoint(-1.25, -0.65, 0, -1.96);
  assert.ok(ret.x <= -OPPONENT_SAFE_SIDE_X, 'should retreat along left corridor first');
  assert.ok(ret.z <= OPPONENT_SAFE_BACK_Z, 'should clear back corner before centering');
});

test('computeOpponentAiShot differentiates Can (loopy/slow), Deniz (balanced), and Kerem (fast/corner)', () => {
  const can = computeOpponentAiShot('can', 2, () => 0.8);
  const deniz = computeOpponentAiShot('deniz', 2, () => 0.8);
  const kerem = computeOpponentAiShot('kerem', 2, () => 0.8);

  assert.ok(can.flightTime > deniz.flightTime, 'Can should hit slower higher-arcing returns than Deniz');
  assert.ok(deniz.flightTime > kerem.flightTime, 'Kerem should hit faster lower returns than Deniz');
  assert.ok(can.minVy > kerem.minVy, 'Can should arc higher than Kerem');
  assert.ok(Math.abs(kerem.aimX) >= 0.4, 'Kerem should target sharp sideline corners');
  assert.ok(kerem.hitIntensity > deniz.hitIntensity && deniz.hitIntensity > can.hitIntensity);
});

test('applySpinOnBounce curves lateral velocity proportionally to spinZ', () => {
  assert.ok(applySpinOnBounce(0.5, 1.5) > 0.5);
  assert.ok(applySpinOnBounce(0.5, -1.5) < 0.5);
});

test('clampSafePickupTarget yields reachable collision-free target even for under-table or NaN ball', () => {
  const underTable = clampSafePickupTarget(0.0, -0.2);
  assert.ok(Math.abs(underTable.ballX) >= OPPONENT_SAFE_SIDE_X);
  assert.ok(Math.abs(underTable.walkX) >= OPPONENT_SAFE_SIDE_X);
  const clampedWalk = clampOpponentPosition(underTable.walkX, underTable.walkZ);
  assert.equal(underTable.walkX, clampedWalk.x);
  assert.equal(underTable.walkZ, clampedWalk.z);

  const invalid = clampSafePickupTarget(NaN, Infinity);
  assert.ok(Number.isFinite(invalid.walkX) && Number.isFinite(invalid.walkZ));
});

test('isBallStalledOrInvalid catches NaN, out-of-bounds y, under-table traps, and rally stalls', () => {
  assert.equal(isBallStalledOrInvalid(NaN, 1, 0, 0, 0, 0, 0), true);
  assert.equal(isBallStalledOrInvalid(0, -2.1, 0, 0, -1, 0, 0), true);
  assert.equal(isBallStalledOrInvalid(0, TABLE_HEIGHT - 0.15, -0.5, 1, 0, 1, 0), true);
  assert.equal(isBallStalledOrInvalid(0, 1.0, 0, 0.1, 0.1, 0.1, PHASE_TIMEOUTS.RALLY_STALL_MAX_SEC), true);
  assert.equal(isBallStalledOrInvalid(0, 1.0, 0, 1.5, 0.5, -2.5, 0.5), false);
});

test('solveServeVelocity bounces on server own half first, clears net, and lands on opponent half', () => {
  const pos = { x: 0.1, y: TABLE_HEIGHT + 0.22, z: 1.28 };
  const v = solveServeVelocity(pos.x, pos.y, pos.z, -0.25, -0.78, 0.82, 0.28);
  const vel = { x: v.vx, y: v.vy, z: v.vz };
  let firstBounce: 'player' | 'opponent' | null = null;
  let secondBounce: 'player' | 'opponent' | null = null;
  let netBlocked = false;

  for (let i = 0; i < 160; i++) {
    const prevX = pos.x;
    const prevY = pos.y;
    const prevZ = pos.z;
    integrateBall(pos, vel, 0, 0.008, 0);
    const net = checkNetCollision(prevY, prevZ, pos, vel, prevX);
    if (net.hit && !net.grazed) {
      netBlocked = true;
      break;
    }
    const b = bounceOnTable(prevY, pos, vel, 0, 0);
    if (b) {
      if (!firstBounce) firstBounce = b.side;
      else if (!secondBounce) {
        secondBounce = b.side;
        break;
      }
    }
  }

  assert.equal(netBlocked, false, 'serve must clear the net');
  assert.equal(firstBounce, 'player', 'serve must bounce on server side first');
  assert.equal(secondBounce, 'opponent', 'serve must then bounce on opponent side');
});

test('evaluateServeBounce and evaluateServeEnd enforce own-side bounce and LET replay', () => {
  assert.equal(evaluateServeBounce('player', 'player', 1, 0, false), 'continue');
  assert.equal(evaluateServeBounce('player', 'player', 2, 0, false), 'fault');
  assert.equal(evaluateServeBounce('player', 'opponent', 0, 1, false), 'fault');
  assert.equal(evaluateServeBounce('player', 'opponent', 1, 1, false), 'ready_return');
  assert.equal(evaluateServeBounce('player', 'opponent', 1, 1, true), 'let');

  assert.equal(evaluateServeEnd('player', 1, 1, false, true), 'let');
  assert.equal(evaluateServeEnd('player', 1, 1, false, false), 'player');
  assert.equal(evaluateServeEnd('player', 1, 0, false, false), 'opponent');
  assert.equal(evaluateServeEnd('player', 0, 1, false, false), 'opponent');
  assert.equal(evaluateServeEnd('player', 1, 1, true, true), 'opponent');
});

test('BO3/BO5 set rules and initialServer alternation', () => {
  assert.equal(setsToWin('single'), 1);
  assert.equal(setsToWin('bo3'), 2);
  assert.equal(setsToWin('bo5'), 3);

  assert.equal(checkSeriesWinner(1, 0, 'single'), 'player');
  assert.equal(checkSeriesWinner(1, 1, 'bo3'), null);
  assert.equal(checkSeriesWinner(2, 1, 'bo3'), 'player');
  assert.equal(checkSeriesWinner(2, 2, 'bo5'), null);
  assert.equal(checkSeriesWinner(2, 3, 'bo5'), 'opponent');

  assert.equal(nextSetInitialServer('player'), 'opponent');
  assert.equal(nextSetInitialServer('opponent'), 'player');
});

test('AI heatmap picks weak column and Kerem adapts returns and serves toward it', () => {
  // No data yet -> null
  assert.equal(pickWeakColumnFromHeat(new Array(12).fill(0), [0, 0, 0]), null);

  // Heavy losses in right column (index 2)
  const weakRight = pickWeakColumnFromHeat([0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 4], [0, 0, 3]);
  assert.equal(weakRight, 1);

  // Heavy losses in left column (index 0)
  const weakLeft = pickWeakColumnFromHeat([0, 0, 0, 0, 0, 0, 2, 0, 0, 3, 0, 0], [4, 0, 0]);
  assert.equal(weakLeft, -1);

  // Kerem targets weak right column with deterministic rng
  const keremShot = computeOpponentAiShot('kerem', 3, () => 0.2, 1);
  assert.ok(keremShot.aimX > 0.35, 'Kerem should attack weak right column');
  const keremServe = computeOpponentServePlan('kerem', -1, () => 0.2);
  assert.ok(keremServe.aimX < -0.35, 'Kerem should serve to weak left column');
});

test('official rule mode: deuce detection, forced 2-point lead, diagonal serve, and let toggle', () => {
  assert.equal(isDeuceScore(9, 10, 11), false);
  assert.equal(isDeuceScore(10, 10, 11), true);
  assert.equal(isDeuceScore(12, 11, 11), true);
  assert.equal(isDeuceScore(4, 4, 5), true);

  assert.equal(effectiveTwoPointLead('official', false), true);
  assert.equal(effectiveTwoPointLead('casual', false), false);
  assert.equal(effectiveTwoPointLead('casual', true), true);

  // Diagonal serve validation with small centerline margin
  assert.equal(isDiagonalServeValid(0.32, -0.28), true);
  assert.equal(isDiagonalServeValid(-0.35, 0.25), true);
  assert.equal(isDiagonalServeValid(0.32, 0.30), false);
  assert.equal(isDiagonalServeValid(-0.32, -0.28), false);
  assert.equal(isDiagonalServeValid(0.02, 0.35), true);

  // allowLet=false in casual mode skips LET replay
  assert.equal(evaluateServeBounce('player', 'opponent', 1, 1, true, false), 'ready_return');
  assert.equal(evaluateServeEnd('player', 1, 1, false, true, false), 'player');
  // allowLet=true in official mode triggers LET replay
  assert.equal(evaluateServeBounce('player', 'opponent', 1, 1, true, true), 'let');
  assert.equal(evaluateServeEnd('player', 1, 1, false, true, true), 'let');
});
