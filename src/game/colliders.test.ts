import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVING_ROOM_BOUNDS,
  LIVING_ROOM_COLLIDERS,
  PLAYER_COLLISION_RADIUS,
  clampAndSlidePosition,
  findNearestInteractable,
} from './colliders';
import {
  FREE_ROAM_PITCH_LIMIT,
  FREE_ROAM_SPRINT_SPEED,
  FREE_ROAM_WALK_SPEED,
  applyFreeRoamLook,
  createInitialFreeRoamState,
  stepFreeRoamState,
} from './freeRoamController';

test('clampAndSlidePosition oyuncuyu oda duvarları içinde tutar', () => {
  const res = clampAndSlidePosition(99, -99, PLAYER_COLLISION_RADIUS);
  assert.ok(res.x <= LIVING_ROOM_BOUNDS.maxX - PLAYER_COLLISION_RADIUS + 1e-6);
  assert.ok(res.z >= LIVING_ROOM_BOUNDS.minZ + PLAYER_COLLISION_RADIUS - 1e-6);

  const left = clampAndSlidePosition(-99, 99, PLAYER_COLLISION_RADIUS);
  assert.ok(left.x >= LIVING_ROOM_BOUNDS.minX + PLAYER_COLLISION_RADIUS - 1e-6);
  assert.ok(left.z <= LIVING_ROOM_BOUNDS.maxZ - PLAYER_COLLISION_RADIUS + 1e-6);
});

test('clampAndSlidePosition masa tenisi masasının içinden geçirmez ve kenardan kaydırır', () => {
  const table = LIVING_ROOM_COLLIDERS.find((c) => c.id === 'table')!;
  const res = clampAndSlidePosition(0, 0.2, PLAYER_COLLISION_RADIUS);
  const inside =
    res.x > table.minX - PLAYER_COLLISION_RADIUS + 1e-4 &&
    res.x < table.maxX + PLAYER_COLLISION_RADIUS - 1e-4 &&
    res.z > table.minZ - PLAYER_COLLISION_RADIUS + 1e-4 &&
    res.z < table.maxZ + PLAYER_COLLISION_RADIUS - 1e-4;
  assert.equal(inside, false);
});

test('findNearestInteractable gardırop, ortam panosu ve masayı doğru algılar', () => {
  assert.equal(findNearestInteractable(3.1, 3.95)?.id, 'wardrobe');
  assert.equal(findNearestInteractable(3.35, 2.15)?.id, 'arena_board');
  assert.equal(findNearestInteractable(3.0, -1.45)?.id, 'sideboard');
  assert.equal(findNearestInteractable(1.2, -4.3)?.id, 'sofa');
  assert.equal(findNearestInteractable(0, 1.8)?.id, 'table');
  assert.equal(findNearestInteractable(-3.2, 4.8), null);
});

test('stepFreeRoamState yürüme, koşma (Shift) ve pitch sınırlarını uygular', () => {
  const walk = createInitialFreeRoamState();
  walk.x = -2.2;
  walk.z = 3.0;
  walk.yaw = 0; // -Z yönü

  const sprint = { ...walk };
  stepFreeRoamState(walk, { forward: 1, strafe: 0, sprint: false }, 0.1);
  stepFreeRoamState(sprint, { forward: 1, strafe: 0, sprint: true }, 0.1);

  assert.ok(Math.abs(3.0 - walk.z - FREE_ROAM_WALK_SPEED * 0.1) < 1e-4);
  assert.ok(Math.abs(3.0 - sprint.z - FREE_ROAM_SPRINT_SPEED * 0.1) < 1e-4);
  assert.equal(walk.isMoving, true);
  assert.equal(sprint.isSprinting, true);

  applyFreeRoamLook(walk, 0, -5000);
  assert.equal(walk.pitch, FREE_ROAM_PITCH_LIMIT);
  applyFreeRoamLook(walk, 0, 5000);
  assert.equal(walk.pitch, -FREE_ROAM_PITCH_LIMIT);
});
