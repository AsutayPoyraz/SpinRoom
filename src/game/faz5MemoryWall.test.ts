import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllMemoryFrames,
  computeScaledDimensions,
  deleteMemoryFrame,
  isValidMemorySlot,
  loadAllMemoryFrames,
  MEMORY_WALL_MAX_DIM,
  MEMORY_WALL_SLOT_COUNT,
  saveMemoryFrame,
} from './memoryWallStore.ts';
import { findNearestInteractable, getLivingRoomInteractables } from './colliders.ts';

test('memoryWallStore validates slots and falls back safely when IndexedDB is unavailable', async () => {
  assert.equal(MEMORY_WALL_SLOT_COUNT, 4);
  assert.equal(isValidMemorySlot(0), true);
  assert.equal(isValidMemorySlot(3), true);
  assert.equal(isValidMemorySlot(4), false);

  await clearAllMemoryFrames();

  const saveRes = await saveMemoryFrame({
    slot: 1,
    dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    caption: 'Test Boğaz',
    savedAt: 1700000000000,
  });
  // In Node without IndexedDB it warns gracefully instead of throwing
  assert.equal(typeof saveRes.warning, 'string');

  const all = await loadAllMemoryFrames();
  assert.equal(all[1]?.caption, 'Test Boğaz');
  assert.equal(all[0], null);

  await deleteMemoryFrame(1);
  const afterDel = await loadAllMemoryFrames();
  assert.equal(afterDel[1], null);
});

test('computeScaledDimensions caps largest edge to 1024px while keeping aspect ratio', () => {
  const wide = computeScaledDimensions(3840, 2160, MEMORY_WALL_MAX_DIM);
  assert.equal(wide.width, 1024);
  assert.equal(wide.height, 576);

  const small = computeScaledDimensions(640, 480, MEMORY_WALL_MAX_DIM);
  assert.equal(small.width, 640);
  assert.equal(small.height, 480);
});

test('colliders expose all 4 Anı Duvarı frames and look-direction picks the aimed frame', () => {
  const items = getLivingRoomInteractables(false);
  const frameIds = items.filter((i) => i.id.startsWith('memory_frame_')).map((i) => i.id);
  assert.deepEqual(frameIds, [
    'memory_frame_0',
    'memory_frame_1',
    'memory_frame_2',
    'memory_frame_3',
  ]);

  // Standing symmetrically between frame 1 (x = -0.7) and frame 2 (x = +0.7), facing front wall (+Z -> yaw = Math.PI)
  // Camera forward vector is (-sin(yaw), -cos(yaw)), so Math.PI + 0.55 aims +X toward frame 2
  const aimedRight = findNearestInteractable(0, 5.25, items, Math.PI + 0.55);
  assert.equal(aimedRight?.id, 'memory_frame_2');

  const aimedLeft = findNearestInteractable(0, 5.25, items, Math.PI - 0.55);
  assert.equal(aimedLeft?.id, 'memory_frame_1');
});
