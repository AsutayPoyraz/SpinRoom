import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ARM_FOREARM_LEN,
  ARM_UPPER_LEN,
  CHEST_BASE_Y,
  MAX_ELBOW_FLEX,
  MIN_ELBOW_FLEX,
  SHOULDER_BASE_X,
  SHOULDER_BASE_Y,
  SHOULDER_BASE_Z,
  SPINE_BASE_Y,
  STANDING_HIP_Y,
  clampTargetOutsideTableAndNet,
  createDefaultArmIKPose,
  createEmptyBladeWorldTransform,
  dampArmIKPose,
  extractBladeWorldTransform,
  measureBladeContactGapCm,
  predictBallIntercept,
  solveOpponentArmIK,
} from './armIKSolver';
import { bounceOnTable, integrateBall, sweptBladePlaneHit } from './physics';
import { ReplayRingBuffer } from './replayBuffer';
import { BALL_RADIUS, OPPONENT_SAFE_BACK_Z, TABLE_HALF_L, TABLE_HEIGHT, solveServeVelocity } from './rules';

test('predictBallIntercept predicts incoming bounce + strike point within short horizon', () => {
  const pred = predictBallIntercept(
    { x: 0.15, y: TABLE_HEIGHT + 0.34, z: -0.25 },
    { x: 0.25, y: -1.6, z: -5.2 },
    0,
    0.8,
    1,
    1,
    1,
    BALL_RADIUS,
    -TABLE_HALF_L - 0.15,
    'opponent',
    0.26,
    false,
  );
  assert.equal(pred.valid, true);
  assert.equal(pred.bounced, true);
  assert.ok(pred.timeSec > 0.04 && pred.timeSec <= 0.26);
  assert.ok(pred.y > TABLE_HEIGHT);
  assert.ok(pred.z <= -TABLE_HALF_L);
});

test('clampTargetOutsideTableAndNet prevents table and net penetration', () => {
  const t1 = { x: 0.2, y: TABLE_HEIGHT - 0.1, z: -0.02 };
  clampTargetOutsideTableAndNet(t1, 'opponent');
  assert.ok(t1.z <= -0.1, 'kept clear behind net');
  assert.ok(t1.y >= TABLE_HEIGHT + 0.055, 'kept above tabletop');

  const t2 = { x: -0.1, y: TABLE_HEIGHT - 0.05, z: 0.03 };
  clampTargetOutsideTableAndNet(t2, 'player');
  assert.ok(t2.z >= 0.1, 'kept clear on player side of net');
  assert.ok(t2.y >= TABLE_HEIGHT + 0.055);
});

test('solveOpponentArmIK enforces elbow hinge limits and rejects unreachable wide targets', () => {
  const pose = createDefaultArmIKPose();

  // Reachable target in front of opponent right shoulder in athletic ready crouch (bent knees hipY = 0.84)
  solveOpponentArmIK(
    {
      rootX: 0,
      rootZ: -1.74,
      rootYaw: 0,
      hipY: 0.84,
      hipYawY: 0,
      hipRollZ: 0,
      targetX: 0.18,
      targetY: TABLE_HEIGHT + 0.24,
      targetZ: -1.35,
      forehand: true,
      stage: 'strike',
      stageT: 0.55,
    },
    pose,
  );
  assert.equal(pose.active, true);
  assert.equal(pose.reachable, true);
  const elbowFlex = -pose.elbowX;
  assert.ok(
    elbowFlex >= MIN_ELBOW_FLEX && elbowFlex <= MAX_ELBOW_FLEX,
    `elbow flexion ${elbowFlex} within physiological bounds`,
  );

  // Far unreachable target 1.35m wide -> reachable must be false and bone length clamped
  solveOpponentArmIK(
    {
      rootX: 0,
      rootZ: -1.74,
      rootYaw: 0,
      hipY: 0.84,
      hipYawY: 0,
      hipRollZ: 0,
      targetX: 1.35,
      targetY: TABLE_HEIGHT + 0.25,
      targetZ: -1.35,
      forehand: true,
      stage: 'strike',
      stageT: 0.55,
    },
    pose,
  );
  assert.equal(pose.reachable, false);
  assert.ok(pose.reachRatio > 1.2);
  assert.ok(-pose.elbowX >= MIN_ELBOW_FLEX && -pose.elbowX <= MAX_ELBOW_FLEX);
});

test('2-Bone Arm IK aligns actual Three.js blade world mesh onto ball strike target within <= 2 cm', () => {
  // Exact bone hierarchy matching characterBuilder.ts
  const root = new THREE.Group();
  root.position.set(0.05, 0, -1.74);
  const hips = new THREE.Group();
  hips.position.y = 0.84;
  root.add(hips);
  const spine = new THREE.Group();
  spine.position.set(0, SPINE_BASE_Y, 0);
  hips.add(spine);
  const chest = new THREE.Group();
  chest.position.set(0, CHEST_BASE_Y, 0);
  spine.add(chest);
  const shoulder = new THREE.Group();
  shoulder.position.set(SHOULDER_BASE_X, SHOULDER_BASE_Y, SHOULDER_BASE_Z);
  chest.add(shoulder);
  const elbow = new THREE.Group();
  elbow.position.set(0, -ARM_UPPER_LEN, 0);
  shoulder.add(elbow);
  const wrist = new THREE.Group();
  wrist.position.set(0, -ARM_FOREARM_LEN, 0.003);
  elbow.add(wrist);
  const hand = new THREE.Group();
  hand.rotation.set(Math.PI, -Math.PI * 0.5, 0);
  wrist.add(hand);
  const racketSocket = new THREE.Group();
  racketSocket.position.set(0, 0.052, 0.025);
  racketSocket.rotation.set(0.24, 0, Math.PI * 0.5);
  hand.add(racketSocket);
  const racketGroup = new THREE.Group();
  racketGroup.rotation.y = Math.PI * 0.36;
  racketSocket.add(racketGroup);
  const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.018));
  bladeCore.name = 'racketBlade';
  bladeCore.position.set(0, 0.125, 0);
  racketGroup.add(bladeCore);

  const strikeTarget = { x: 0.24, y: TABLE_HEIGHT + 0.24, z: -1.36 };
  const ik = createDefaultArmIKPose();
  solveOpponentArmIK(
    {
      rootX: root.position.x,
      rootZ: root.position.z,
      rootYaw: 0,
      hipY: hips.position.y,
      hipYawY: 0,
      hipRollZ: 0,
      targetX: strikeTarget.x,
      targetY: strikeTarget.y,
      targetZ: strikeTarget.z,
      forehand: true,
      stage: 'strike',
      stageT: 0.55,
    },
    ik,
  );

  spine.rotation.set(ik.spineX, ik.spineY, 0);
  chest.rotation.set(ik.chestX, ik.chestY, 0);
  shoulder.position.z = SHOULDER_BASE_Z + ik.shoulderProtractZ;
  shoulder.rotation.set(ik.shoulderX, ik.shoulderY, ik.shoulderZ);
  elbow.rotation.set(ik.elbowX, ik.elbowY, 0);
  wrist.rotation.set(ik.wristX, ik.wristY, ik.wristZ);

  const bladeWorld = createEmptyBladeWorldTransform();
  extractBladeWorldTransform(racketGroup, bladeWorld);

  const errDistCm =
    Math.hypot(
      bladeWorld.center.x - strikeTarget.x,
      bladeWorld.center.y - strikeTarget.y,
      bladeWorld.center.z - strikeTarget.z,
    ) * 100;
  assert.ok(errDistCm <= 2.0, `Expected blade error <= 2.0 cm, got ${errDistCm.toFixed(2)} cm`);

  // Verify sweptBladePlaneHit catches contact with <= 2.0 cm gap AND snaps to 0 cm tangent
  const ccd = sweptBladePlaneHit(
    { x: strikeTarget.x, y: strikeTarget.y, z: strikeTarget.z - 0.12 },
    { x: strikeTarget.x, y: strikeTarget.y, z: strikeTarget.z + 0.12 },
    bladeWorld.center,
    bladeWorld.center,
    bladeWorld.normal,
    bladeWorld.tangentU,
    bladeWorld.tangentV,
    bladeWorld.radiusU,
    bladeWorld.radiusV,
    bladeWorld.halfThickness,
    BALL_RADIUS,
    0.012,
  );
  assert.equal(ccd.hit, true);
  assert.ok(ccd.contactGapCm <= 2.0);
  const snappedGapCm = measureBladeContactGapCm(
    ccd.contact,
    bladeWorld.center,
    bladeWorld.normal,
    bladeWorld.halfThickness,
    BALL_RADIUS,
  );
  assert.ok(snappedGapCm < 0.05, `Snapped gap should be ~0 cm, got ${snappedGapCm.toFixed(3)} cm`);
});

test('sweptBladePlaneHit rejects 25 cm ghost gaps and off-blade whiffs', () => {
  const gapMiss = sweptBladePlaneHit(
    { x: 0, y: 1.0, z: 1.0 },
    { x: 0, y: 1.0, z: 1.2 },
    { x: 0, y: 1.0, z: 1.48 },
    { x: 0, y: 1.0, z: 1.48 },
    { x: 0, y: 0, z: -1 },
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    0.103,
    0.113,
    0.012,
    BALL_RADIUS,
    0.014,
  );
  assert.equal(gapMiss.hit, false, '28cm gap must not trigger ghost hit');

  const wideMiss = sweptBladePlaneHit(
    { x: 0.25, y: 1.0, z: 1.35 },
    { x: 0.25, y: 1.0, z: 1.55 },
    { x: 0, y: 1.0, z: 1.45 },
    { x: 0, y: 1.0, z: 1.45 },
    { x: 0, y: 0, z: -1 },
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    0.103,
    0.113,
    0.012,
    BALL_RADIUS,
    0.014,
  );
  assert.equal(wideMiss.hit, false, '25cm lateral miss beyond blade edge must whiff');
});

test('dampArmIKPose and ReplayRingBuffer preserve opponent arm IK smoothly', () => {
  const cur = createDefaultArmIKPose();
  cur.active = true;
  const tgt = createDefaultArmIKPose();
  tgt.active = true;
  tgt.spineX = 0.28;
  tgt.shoulderX = -0.95;
  tgt.elbowX = -0.6;
  dampArmIKPose(cur, tgt, 20, 0.05);
  assert.ok(cur.spineX > 0.1 && cur.spineX < 0.28);
  assert.ok(cur.shoulderX < -0.5);

  const buf = new ReplayRingBuffer(30);
  for (let i = 0; i < 12; i++) {
    buf.push(
      i * 0.02,
      0,
      1,
      -1.3 + i * 0.05,
      65,
      1,
      0,
      0,
      1,
      1.5,
      0,
      0,
      0,
      0,
      -1.8,
      0,
      0.1,
      0.22,
      0.15,
      0.18,
      0.12,
      0.02,
      -0.8,
      -0.3,
      0.4,
      -0.9,
      0.14,
      0.1,
      -0.05,
      0.08,
      1,
    );
  }
  assert.equal(buf.captureClip('smash', 82, 6), true);
  const sample = buf.getMeta();
  assert.equal(sample.peakKmh, 82);
  const out = {
    t: 0,
    bx: 0,
    by: 0,
    bz: 0,
    kmh: 0,
    spinX: 0,
    spinZ: 0,
    prx: 0,
    pry: 0,
    prz: 0,
    pRotX: 0,
    pRotY: 0,
    pRotZ: 0,
    ox: 0,
    oz: 0,
  };
  assert.equal(buf.sample(0.5, out), true);
  assert.ok(Math.abs(((out as { oShX?: number }).oShX ?? 0) + 0.8) < 1e-4);
  assert.equal((out as { oIkActive?: number }).oIkActive, 1);
});

test('opponent arm IK reaches and contacts fast topspin serve without swinging over the ball', () => {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, STANDING_HIP_Y, 0);
  root.add(hips);
  const spine = new THREE.Group();
  spine.position.set(0, SPINE_BASE_Y, 0);
  hips.add(spine);
  const chest = new THREE.Group();
  chest.position.set(0, CHEST_BASE_Y, 0);
  spine.add(chest);
  const shoulder = new THREE.Group();
  shoulder.position.set(SHOULDER_BASE_X, 0.348, SHOULDER_BASE_Z);
  chest.add(shoulder);
  const elbow = new THREE.Group();
  elbow.position.set(0, -ARM_UPPER_LEN, 0);
  shoulder.add(elbow);
  const wrist = new THREE.Group();
  wrist.position.set(0, -ARM_FOREARM_LEN, 0);
  elbow.add(wrist);
  const hand = new THREE.Group();
  hand.rotation.set(Math.PI, -Math.PI * 0.5, 0);
  wrist.add(hand);
  const socket = new THREE.Group();
  socket.position.set(0, 0.052, 0.025);
  socket.rotation.set(0.24, 0, Math.PI * 0.5);
  hand.add(socket);
  const racket = new THREE.Group();
  racket.rotation.set(0, Math.PI * 0.36, 0);
  socket.add(racket);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.018));
  blade.name = 'racketBlade';
  blade.position.set(0, 0.125, 0);
  racket.add(blade);

  const strikePlaneZ = Math.min(-TABLE_HALF_L + 0.02, OPPONENT_SAFE_BACK_Z + 0.3);
  const pred = {
    valid: false,
    timeSec: 0,
    x: 0,
    y: TABLE_HEIGHT + 0.15,
    z: strikePlaneZ,
    vx: 0,
    vy: 0,
    vz: 0,
    bounced: false,
  };
  const curIK = createDefaultArmIKPose();
  const tgtIK = createDefaultArmIKPose();
  const prevB = createEmptyBladeWorldTransform();
  const currB = createEmptyBladeWorldTransform();

  const ballPos = { x: 0, y: 1.05, z: 1.37 };
  const v = solveServeVelocity(ballPos.x, ballPos.y, ballPos.z, 0, -TABLE_HALF_L * 0.56, 0.72, 0.27);
  const ballVel = { x: v.vx, y: v.vy, z: v.vz };
  let spinZ = 0;
  let spinX = 0.85;
  let oppBounce = 0;
  let stage: 'ready' | 'backswing' | 'strike' = 'ready';
  let stageTimer = 0;
  let oppX = 0;
  let oppZ = OPPONENT_SAFE_BACK_Z;
  let oppTargetX = 0;
  let hasPrev = false;
  let hit = false;
  const dt = 1 / 60;

  for (let f = 0; f < 110 && !hit; f++) {
    const t = f * dt;
    stageTimer += dt;
    predictBallIntercept(
      ballPos,
      ballVel,
      spinZ,
      spinX,
      1,
      1,
      1,
      BALL_RADIUS,
      strikePlaneZ,
      'opponent',
      0.28,
      oppBounce >= 1,
      pred,
    );
    if (t >= 0.14) {
      oppTargetX = Math.max(-1.2, Math.min(1.2, (pred.valid ? pred.x : ballPos.x) - 0.16));
    }
    if (stage === 'ready' && pred.valid && pred.timeSec <= 0.26) {
      stage = 'backswing';
      stageTimer = 0;
    } else if (
      stage === 'backswing' &&
      (pred.timeSec <= 0.12 || (oppBounce >= 1 && ballPos.z <= strikePlaneZ + 0.28))
    ) {
      stage = 'strike';
      stageTimer = 0;
    }
    const useLive =
      stage === 'strike' &&
      (pred.timeSec <= 0.045 || (oppBounce >= 1 && ballPos.z <= strikePlaneZ + 0.16));
    const ikX = useLive ? ballPos.x : pred.x;
    const ikY = useLive ? ballPos.y : pred.y;
    const ikZ = useLive ? ballPos.z : pred.z;
    const stageT =
      stage === 'backswing'
        ? Math.min(1, stageTimer / 0.12)
        : stage === 'strike'
          ? pred.timeSec > 0.005
            ? Math.max(0, Math.min(0.9, 1 - pred.timeSec / 0.12))
            : Math.max(0.55, Math.min(1, 0.55 + stageTimer * 3.8))
          : 0;
    oppX += Math.max(-3.25 * dt, Math.min(3.25 * dt, oppTargetX - oppX));
    const fwdZ = pred.valid
      ? Math.max(OPPONENT_SAFE_BACK_Z - 0.08, Math.min(-TABLE_HALF_L - 0.24, pred.z - 0.32))
      : OPPONENT_SAFE_BACK_Z;
    oppZ += (fwdZ - oppZ) * Math.min(1, dt * 7.5);
    root.position.set(oppX, 0, oppZ);
    solveOpponentArmIK(
      {
        rootX: oppX,
        rootZ: oppZ,
        rootYaw: 0,
        hipY: STANDING_HIP_Y,
        hipYawY: 0,
        hipRollZ: 0,
        targetX: ikX,
        targetY: ikY,
        targetZ: ikZ,
        forehand: ikX >= oppX - 0.05,
        stage,
        stageT,
      },
      tgtIK,
    );
    dampArmIKPose(curIK, tgtIK, stage === 'strike' ? 32 : 16, dt);
    spine.rotation.set(curIK.spineX, curIK.spineY, 0);
    chest.rotation.set(curIK.chestX, curIK.chestY, 0);
    shoulder.position.z = SHOULDER_BASE_Z + curIK.shoulderProtractZ;
    shoulder.rotation.set(curIK.shoulderX, curIK.shoulderY, curIK.shoulderZ);
    elbow.rotation.set(curIK.elbowX, curIK.elbowY, 0);
    wrist.rotation.set(curIK.wristX, curIK.wristY, curIK.wristZ);
    if (hasPrev) {
      prevB.center.copy(currB.center);
    }
    extractBladeWorldTransform(racket, currB);
    if (!hasPrev) {
      prevB.center.copy(currB.center);
      hasPrev = true;
    }
    for (let s = 0; s < 4; s++) {
      const px = ballPos.x;
      const py = ballPos.y;
      const pz = ballPos.z;
      integrateBall(ballPos, ballVel, spinZ, dt / 4, spinX, 1, 1, 1);
      const b = bounceOnTable(py, ballPos, ballVel, spinZ, spinX, BALL_RADIUS);
      if (b) {
        spinZ = b.spinZ;
        spinX = b.spinX;
        if (b.side === 'opponent') oppBounce++;
      }
      if (oppBounce >= 1 && ballPos.z <= -TABLE_HALF_L + 0.14) {
        const res = sweptBladePlaneHit(
          { x: px, y: py, z: pz },
          ballPos,
          prevB.center,
          currB.center,
          currB.normal,
          currB.tangentU,
          currB.tangentV,
          currB.radiusU,
          currB.radiusV,
          currB.halfThickness,
          BALL_RADIUS,
          0.015,
        );
        if (res.hit) {
          hit = true;
          break;
        }
      }
    }
  }
  assert.equal(hit, true, 'Opponent blade must cleanly intercept a straight topspin serve');
});
