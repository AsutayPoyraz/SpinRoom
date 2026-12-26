import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applySeatedGestureOverlay,
  computeHandJointTargets,
  createEmptySeatedPoseSpec,
  detectGestureMood,
  evaluateSeatedIdlePose,
  type GestureMood,
  type HandJointTargets,
  type SeatedPoseSpec,
} from './seatedGesture';

const ALL_MOODS: GestureMood[] = [
  'neutral',
  'invite',
  'question',
  'excited',
  'agree',
  'laugh',
  'thinking',
];

function computeArmLocalPositions(pose: SeatedPoseSpec, side: -1 | 1) {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = pose.hipsY;
  root.add(hips);

  const spine = new THREE.Group();
  spine.position.set(0, 0.075, 0);
  spine.rotation.set(pose.spine.x, pose.spine.y, pose.spine.z);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.14, 0);
  chest.rotation.set(pose.chest.x, pose.chest.y, pose.chest.z);
  spine.add(chest);

  const armSpec = side === -1 ? pose.leftArm : pose.rightArm;
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.183, 0.348, 0.005);
  shoulder.rotation.set(armSpec.shoulder.x, armSpec.shoulder.y, armSpec.shoulder.z);
  chest.add(shoulder);

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.268, 0);
  elbow.rotation.set(armSpec.elbow.x, armSpec.elbow.y, armSpec.elbow.z);
  shoulder.add(elbow);

  const hand = new THREE.Group();
  hand.position.set(0, -0.246, 0.003);
  elbow.add(hand);

  root.updateMatrixWorld(true);
  const elbowPos = new THREE.Vector3();
  const handPos = new THREE.Vector3();
  elbow.getWorldPosition(elbowPos);
  hand.getWorldPosition(handPos);
  return { elbowPos, handPos };
}

test('detectGestureMood detects explicit moods and Turkish punctuation/keywords', () => {
  assert.equal(detectGestureMood('rastgele cümle', 'laugh'), 'laugh');
  assert.equal(detectGestureMood('Bugün evde boş oturduk, bir şeyler mi yapsak?'), 'question');
  assert.equal(detectGestureMood('Masa tenisi turnuvası yapalım! Raketler komodinde.'), 'invite');
  assert.equal(detectGestureMood('Süper fikir, rakibimi seçeyim ve başlayalım!'), 'invite');
  assert.equal(detectGestureMood('Tamam olur, eyvallah'), 'agree');
  assert.equal(detectGestureMood('Dur bakayım, emin değilim'), 'thinking');
  assert.equal(detectGestureMood('Harika gidiyoruz!'), 'excited');
  assert.equal(detectGestureMood('Haha çok iyiydi'), 'laugh');
  assert.equal(detectGestureMood('Dışarısı da serin, içeride takılalım.'), 'neutral');
});

test('computeHandJointTargets produces natural relaxed finger cascade and opposing thumb', () => {
  const out: HandJointTargets = {
    fingerProximalX: [0, 0, 0, 0],
    fingerDistalX: [0, 0, 0, 0],
    fingerSpreadZ: [0, 0, 0, 0],
    thumbProximal: { x: 0, y: 0, z: 0 },
    thumbDistalX: 0,
  };

  computeHandJointTargets(0.48, 0.05, 0.36, 0, false, out);

  // Relaxed curl must never be flat/straight (0), and pinky curls more than index
  assert.ok(out.fingerProximalX[0] > 0.35);
  assert.ok(out.fingerDistalX[0] > 0.4);
  assert.ok(out.fingerProximalX[3] > out.fingerProximalX[0]);
  assert.ok(out.fingerDistalX[3] > out.fingerDistalX[0]);
  assert.ok(out.thumbProximal.x > 0.25);

  // Racket grip wraps fingers tightly
  computeHandJointTargets(0.48, 0.05, 0.36, 1, false, out);
  assert.ok(out.fingerProximalX[0] > 0.95);
  assert.ok(out.fingerDistalX[0] > 1.1);
});

test('seated idle poses are asymmetric across all 4 seats and prevent neighbor clipping', () => {
  const poses = [0, 1, 2, 3].map((v) => {
    const spec = createEmptySeatedPoseSpec();
    evaluateSeatedIdlePose(v, 1.25, spec);
    return spec;
  });

  // Left, middle, right sofa characters must differ significantly in arm posture and spinal lean
  assert.ok(Math.abs(poses[1].spine.x - poses[0].spine.x) > 0.12);
  assert.ok(Math.abs(poses[2].rightArm.elbow.x - poses[1].rightArm.elbow.x) > 0.2);
  assert.ok(Math.abs(poses[2].rightArm.shoulder.z - poses[0].rightArm.shoulder.z) > 0.2);

  // Exact sofa backrest Box3 in Kerem's local space (matching roomBuilder.ts)
  const backGeo = new THREE.CapsuleGeometry(0.11, 0.42, 6, 12);
  const backMesh = new THREE.Mesh(backGeo);
  backMesh.scale.set(0.85, 1, 2.35);
  backMesh.rotation.z = -0.14;
  backMesh.position.set(2.7, 0.66, -3.82);
  backMesh.updateMatrixWorld(true);

  const keremRoot = new THREE.Group();
  keremRoot.position.set(2.24, 0, -3.82);
  keremRoot.rotation.set(0, -Math.PI / 2, 0);
  keremRoot.updateMatrixWorld(true);
  const localBackBox = new THREE.Box3()
    .setFromObject(backMesh)
    .applyMatrix4(keremRoot.matrixWorld.clone().invert())
    .expandByScalar(0.025); // 2.5cm safety clearance margin

  const keremLeft = computeArmLocalPositions(poses[2], -1);
  const keremRight = computeArmLocalPositions(poses[2], 1);
  assert.equal(localBackBox.containsPoint(keremLeft.elbowPos), false, 'Kerem left elbow enters backrest');
  assert.equal(localBackBox.containsPoint(keremLeft.handPos), false, 'Kerem left hand enters backrest');
  assert.equal(localBackBox.containsPoint(keremRight.elbowPos), false, 'Kerem right elbow enters backrest');
  assert.equal(localBackBox.containsPoint(keremRight.handPos), false, 'Kerem right hand enters backrest');
  assert.ok(keremRight.handPos.z >= 0.05 && keremRight.handPos.y >= 0.47, 'Kerem outer hand clears cushion & backrest');
  assert.ok(keremLeft.handPos.y >= 0.54, 'Kerem inner hand rests above thigh without sinking');

  // Check world-space anti-clipping clearance and anatomical elbow hinge limits across all 4 seats & 7 moods
  for (const variant of [0, 1, 2, 3]) {
    for (const mood of ALL_MOODS) {
      for (const p of [0, 0.25, 0.5, 0.75, 1]) {
        const spec = createEmptySeatedPoseSpec();
        evaluateSeatedIdlePose(variant, 2.0, spec);
        applySeatedGestureOverlay(
          variant,
          2.0,
          { speaking: true, mood, lineProgress: p, listenerAttention: 0, dt: 0.016 },
          spec,
        );

        for (const arm of [spec.leftArm, spec.rightArm]) {
          assert.ok(arm.elbow.x <= -0.08 && arm.elbow.x >= -2.35, `Elbow hyperextension: ${arm.elbow.x}`);
          assert.ok(Math.abs(arm.elbow.y) <= 0.321, `Elbow Y twist exceeded: ${arm.elbow.y}`);
          assert.ok(Math.abs(arm.elbow.z) <= 0.141, `Elbow Z sideways exceeded: ${arm.elbow.z}`);
        }

        const left = computeArmLocalPositions(spec, -1);
        const right = computeArmLocalPositions(spec, 1);

        // No hand drops into the floor or cushion or floats weirdly high above shoulder
        assert.ok(left.handPos.y > 0.45 && left.handPos.y < 1.35, `v=${variant} m=${mood} left y=${left.handPos.y}`);
        assert.ok(right.handPos.y > 0.45 && right.handPos.y < 1.35, `v=${variant} m=${mood} right y=${right.handPos.y}`);

        // Middle seat (variant 1) keeps both elbows/hands inside +/-0.27m corridor (half of 0.58m spacing = 0.29m)
        if (variant === 1) {
          assert.ok(left.elbowPos.x >= -0.27, `Deniz left elbow clipped: ${left.elbowPos.x}`);
          assert.ok(left.handPos.x >= -0.27, `Deniz left hand clipped: ${left.handPos.x}`);
          assert.ok(right.elbowPos.x <= 0.27, `Deniz right elbow clipped: ${right.elbowPos.x}`);
          assert.ok(right.handPos.x <= 0.27, `Deniz right hand clipped: ${right.handPos.x}`);
        }
        // Left sofa seat (variant 0) inner arm (+X) stays clear of Deniz
        if (variant === 0) {
          assert.ok(right.elbowPos.x <= 0.27, `Can right elbow clipped Deniz: ${right.elbowPos.x}`);
          assert.ok(right.handPos.x <= 0.27, `Can right hand clipped Deniz: ${right.handPos.x}`);
        }
        // Right sofa seat (variant 2) inner arm (-X) stays clear of Deniz & avoids backrest
        if (variant === 2) {
          assert.ok(left.elbowPos.x >= -0.27, `Kerem left elbow clipped Deniz: ${left.elbowPos.x}`);
          assert.ok(left.handPos.x >= -0.27, `Kerem left hand clipped Deniz: ${left.handPos.x}`);
          assert.equal(localBackBox.containsPoint(right.elbowPos), false, `Kerem gesture elbow entered backrest (${mood})`);
          assert.equal(localBackBox.containsPoint(right.handPos), false, `Kerem gesture hand entered backrest (${mood})`);
        }
      }
    }
  }
});

test('gesture envelope returns smoothly to exact idle pose at start and end of sentence', () => {
  const idle = createEmptySeatedPoseSpec();
  const gest = createEmptySeatedPoseSpec();
  evaluateSeatedIdlePose(1, 3.0, idle);
  evaluateSeatedIdlePose(1, 3.0, gest);
  applySeatedGestureOverlay(
    1,
    3.0,
    { speaking: true, mood: 'invite', lineProgress: 1.0, listenerAttention: 0, dt: 0.016 },
    gest,
  );
  assert.equal(gest.rightArm.shoulder.x, idle.rightArm.shoulder.x);
  assert.equal(gest.rightArm.wrist.y, idle.rightArm.wrist.y);
});
