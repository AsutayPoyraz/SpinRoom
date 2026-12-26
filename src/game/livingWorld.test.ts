import test from 'node:test';
import assert from 'node:assert/strict';
import { createFacialAnimator } from './facialAnimator.ts';
import { detectFloorSurface } from './spatialAudio.ts';
import {
  PIER_BOUNDS,
  SLIDING_DOOR_OPENING,
  getLivingRoomColliders,
  getLivingRoomInteractables,
} from './colliders.ts';
import {
  DEFAULT_CUSTOM_DESIGN,
  resolveRubberColorHex,
  sanitizeCustomDesignState,
  sanitizeLabelText,
  sanitizeTableTheme,
} from './customDesign.ts';
import { TUTORIAL_STEPS, sanitizeTutorialState } from './tutorial.ts';
import { RoomManager } from '../../server/roomManager.ts';

test('facialAnimator blinks, tracks clamped gaze, reacts to mood, and resets speech cleanly', () => {
  const anim = createFacialAnimator(3.1);

  // Gaze clamps safely inside [-1, 1]
  let snap = anim.update({
    dt: 0.25,
    time: 0.25,
    mood: 'neutral',
    speaking: false,
    gazeTargetX: 5,
    gazeTargetY: -4,
  });
  assert.ok(snap.gazeX <= 1 && snap.gazeX >= -1);
  assert.ok(snap.gazeY <= 1 && snap.gazeY >= -1);

  // Blink occurs within 0..8s window
  let sawBlink = false;
  for (let i = 1; i <= 160; i++) {
    snap = anim.update({
      dt: 0.05,
      time: i * 0.05,
      mood: 'neutral',
      speaking: false,
    });
    if (snap.blinkAmount > 0.2) sawBlink = true;
  }
  assert.equal(sawBlink, true);

  // Frustrated mood drives frown (negative mouthSmile)
  anim.triggerReaction('frustrated', 1.5);
  snap = anim.update({ dt: 0.4, time: 8.4, mood: 'neutral', speaking: false });
  assert.ok(snap.mouthSmile < -0.15);

  // Lip-sync opens mouth while speaking and resetSpeech closes it cleanly
  snap = anim.update({
    dt: 0.2,
    time: 8.6,
    mood: 'laugh',
    speaking: true,
    voiceEnergy: 0.9,
  });
  assert.ok(snap.mouthOpen > 0.15);
  anim.resetSpeech();
  assert.equal(anim.state.mouthOpen, 0);
});

test('detectFloorSurface distinguishes parquet, woven rug, and exterior Bosphorus pier', () => {
  assert.equal(detectFloorSurface(0, 0), 'parquet');
  assert.equal(detectFloorSurface(0.8, -4.2), 'rug');
  assert.equal(detectFloorSurface(-5.5, 0.2), 'pier');
});

test('sliding door toggles dynamic collider panel and exposes pier interactables', () => {
  const closedCols = getLivingRoomColliders(false);
  const openCols = getLivingRoomColliders(true);
  assert.equal(
    closedCols.some((c) => c.id === 'sliding_door_panel'),
    true,
  );
  assert.equal(
    openCols.some((c) => c.id === 'sliding_door_panel'),
    false,
  );
  assert.ok(PIER_BOUNDS.minX < SLIDING_DOOR_OPENING.x);

  const intsClosed = getLivingRoomInteractables(false);
  const intsOpen = getLivingRoomInteractables(true);
  assert.ok(intsClosed.some((i) => i.id === 'sliding_door' && /Aç/.test(i.actionHint)));
  assert.ok(intsOpen.some((i) => i.id === 'sliding_door' && /Kapat/.test(i.actionHint)));
  assert.ok(intsOpen.some((i) => i.id === 'tea_tray'));
  assert.ok(intsOpen.some((i) => i.id === 'workbench'));
});

test('customDesign sanitizes text/colors, resolves rubber hex, and guards table theme payload', () => {
  const sanitizedScript = sanitizeLabelText('<script>Hi!</script>', 14);
  assert.equal(sanitizedScript, 'scriptHi!/scri');
  assert.ok(!/[<>]/.test(sanitizedScript));
  const cleaned = sanitizeCustomDesignState({
    edgeTapeText: 'ABCDEFGHIJKLMNOPQRSTUV',
    edgeTapeColor: 'not-a-color',
    edgeTapeTextColor: '#abc123',
    rubberColorId: 'blue',
    tableRimColor: '#2dd4bf',
    tableMonogram: '<b>YALIM</b>',
    tableEmblem: 'invalid_emblem',
  });
  assert.ok(cleaned.edgeTapeText.length <= 14);
  assert.equal(cleaned.edgeTapeColor, DEFAULT_CUSTOM_DESIGN.edgeTapeColor);
  assert.equal(cleaned.edgeTapeTextColor, '#abc123');
  assert.equal(cleaned.rubberColorId, 'blue');
  assert.equal(cleaned.tableRimColor, '#2dd4bf');
  assert.equal(cleaned.tableEmblem, DEFAULT_CUSTOM_DESIGN.tableEmblem);

  assert.equal(resolveRubberColorHex(0xb92624, 'default'), 0xb92624);
  assert.equal(resolveRubberColorHex(0xb92624, 'blue'), 0x1e60b8);

  const theme = sanitizeTableTheme({
    rimColor: '#invalid',
    monogram: 'BOĞAZ 1234567890',
    emblem: 'anchor',
  });
  assert.equal(theme.rimColor, DEFAULT_CUSTOM_DESIGN.tableRimColor);
  assert.ok(theme.monogram.length <= 12);
  assert.equal(theme.emblem, 'anchor');
});

test('tutorial exposes 3 steps and sanitizes persisted state safely', () => {
  assert.deepEqual(
    TUTORIAL_STEPS.map((s) => s.id),
    ['flat_hit', 'spin_shot', 'serve'],
  );
  const st = sanitizeTutorialState({
    completed: 1,
    skipped: false,
    rewardClaimed: 'yes',
    badgeUnlocked: null,
  });
  assert.deepEqual(st, {
    completed: true,
    skipped: false,
    rewardClaimed: true,
    badgeUnlocked: false,
  });
});

test('RoomManager hides private rooms from public list and quickMatch and restricts tableTheme to host', () => {
  const rm = new RoomManager();
  const pubRes = rm.createRoom('host-1', 'Deniz', 11, false, 'casual', true, undefined, {
    isPublic: true,
    roomName: 'Boğaz Kupası',
    arenaId: 'living_room',
  });
  assert.equal(pubRes.ok, true);

  const privRes = rm.createRoom('host-2', 'Kerem', 11, false, 'official', true, undefined, {
    isPublic: false,
    roomName: 'Gizli Oda',
    arenaId: 'rooftop_night',
  });
  assert.equal(privRes.ok, true);
  if (!privRes.ok || !pubRes.ok) return;

  const list = rm.listPublicRooms();
  assert.equal(list.length, 1);
  assert.equal(list[0].code, pubRes.room.code);
  assert.equal(list[0].roomName, 'Boğaz Kupası');
  assert.equal(list.some((r) => r.code === privRes.room.code), false);

  // Quick match must never drop someone into a private room
  const qm = rm.quickMatch('guest-1', 'Ece');
  assert.equal(qm.ok, true);
  if (!qm.ok) return;
  assert.equal(qm.room.code, pubRes.room.code);

  // Only host may update table theme
  const guestTheme = rm.setTableTheme('guest-1', {
    rimColor: '#38bdf8',
    monogram: 'ECE',
    emblem: 'star',
  });
  assert.equal(guestTheme.ok, false);

  const hostTheme = rm.setTableTheme('host-1', {
    rimColor: '#38bdf8',
    monogram: 'DENIZ',
    emblem: 'crown',
  });
  assert.equal(hostTheme.ok, true);
  if (hostTheme.ok) {
    assert.equal(hostTheme.room.tableTheme?.rimColor, '#38bdf8');
    assert.equal(hostTheme.room.tableTheme?.emblem, 'crown');
  }
});
