import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAT_PIER_SPOT,
  CAT_SOFA_SPOT,
  createCatBrain,
} from './catController.ts';
import { getLivingRoomInteractables } from './colliders.ts';

test('cat starts asleep on south sofa armrest clear of seated Kerem', () => {
  const brain = createCatBrain();
  assert.equal(brain.snapshot.state, 'SLEEP_SOFA');
  assert.equal(brain.snapshot.x, CAT_SOFA_SPOT.x);
  assert.equal(brain.snapshot.y, CAT_SOFA_SPOT.y);
  assert.equal(brain.snapshot.z, CAT_SOFA_SPOT.z);
  // Seated Kerem is at z = -3.82; armrest center is z = -3.53 (0.29m separation)
  assert.ok(Math.abs(CAT_SOFA_SPOT.z - -3.82) >= 0.28);
});

test('cat never crosses closed sliding glass door', () => {
  const brain = createCatBrain();
  brain.setDoorPolicySunbathe(true);
  for (let i = 0; i < 600; i += 1) {
    brain.update({
      dt: 0.05,
      doorOpen: false,
      cutsceneLocked: false,
      ballOnFloor: false,
      ballX: 0,
      ballZ: 0,
    });
    assert.ok(brain.snapshot.x >= -4.2, `cat crossed closed door to x=${brain.snapshot.x}`);
  }
});

test('cat walks to pier when door opens and stays safely outside if door closes behind it', () => {
  const brain = createCatBrain();
  brain.setDoorPolicySunbathe(true);
  for (let i = 0; i < 400; i += 1) {
    brain.update({
      dt: 0.05,
      doorOpen: true,
      cutsceneLocked: false,
      ballOnFloor: false,
      ballX: 0,
      ballZ: 0,
    });
    if (brain.snapshot.state === 'SUNBATHE_PIER') break;
  }
  assert.equal(brain.snapshot.state, 'SUNBATHE_PIER');
  assert.ok(Math.hypot(brain.snapshot.x - CAT_PIER_SPOT.x, brain.snapshot.z - CAT_PIER_SPOT.z) < 0.2);

  // Close door behind the cat: it must remain outside (x < -4.2)
  brain.setDoorPolicySunbathe(false);
  for (let i = 0; i < 300; i += 1) {
    brain.update({
      dt: 0.05,
      doorOpen: false,
      cutsceneLocked: false,
      ballOnFloor: false,
      ballX: 0,
      ballZ: 0,
    });
    assert.ok(brain.snapshot.x < -4.2, `cat clipped back inside through closed door: x=${brain.snapshot.x}`);
  }
});

test('cat chases indoor floor ball and delivers bat impulse', () => {
  const brain = createCatBrain();
  let gotImpulse = false;
  for (let i = 0; i < 200; i += 1) {
    const res = brain.update({
      dt: 0.05,
      doorOpen: false,
      cutsceneLocked: false,
      ballOnFloor: true,
      ballX: 0.8,
      ballZ: -2.2,
    });
    if (res.batImpulse) {
      gotImpulse = true;
      assert.ok(Math.hypot(res.batImpulse.dx, res.batImpulse.dz) > 0.1);
      break;
    }
  }
  assert.equal(gotImpulse, true, 'expected cat to chase and bat the floor ball');
});

test('cat pet reaction activates and returns to resting state', () => {
  const brain = createCatBrain();
  brain.triggerPet();
  assert.equal(brain.snapshot.state, 'PET_REACT');
  for (let i = 0; i < 80; i += 1) {
    brain.update({
      dt: 0.05,
      doorOpen: false,
      cutsceneLocked: false,
      ballOnFloor: false,
      ballX: 0,
      ballZ: 0,
    });
  }
  assert.equal(brain.snapshot.state, 'SLEEP_SOFA');
});

test('getLivingRoomInteractables exposes dynamic cat prompt when supplied', () => {
  const withoutCat = getLivingRoomInteractables(false, false, null);
  assert.equal(withoutCat.some((i) => i.id === 'cat'), false);

  const withCat = getLivingRoomInteractables(false, false, { x: 2.34, z: -3.53 });
  const catPt = withCat.find((i) => i.id === 'cat');
  assert.ok(catPt);
  assert.equal(catPt.actionHint, 'Sev');
});
