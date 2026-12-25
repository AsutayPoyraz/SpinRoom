import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDailyTaskClaim,
  applyResult,
  canClaimDailyTask,
  getActiveDailyTasks,
  getFavoriteArenaId,
  sanitizeProfile,
} from './profile';
import { clampRadioVolume, LOFI_TRACKS, midiToFreq, stepTrackIndex } from './lofiRadio';

test('getActiveDailyTasks: aynı tarih için deterministik olarak 3 görev seçer', () => {
  const a = getActiveDailyTasks('2026-12-25');
  const b = getActiveDailyTasks('2026-12-25');
  assert.equal(a.length, 3);
  assert.deepEqual(
    a.map((t) => t.key),
    b.map((t) => t.key),
  );
});

test('applyDailyTaskClaim: hedef tamamlanınca tek seferlik ödül verir ve kilitler', () => {
  const dateStr = '2026-12-25';
  const task = getActiveDailyTasks(dateStr)[0];
  let p = sanitizeProfile({
    daily: {
      date: dateStr,
      rally: 0,
      aces: 0,
      clean: 0,
      juggle: 0,
      claimed: [],
    },
  });

  // Henüz tamamlanmamışsa alınamaz
  assert.equal(canClaimDailyTask(p, task.key, dateStr), false);
  assert.equal(applyDailyTaskClaim(p, task.key, dateStr).ok, false);

  // Hedef tamamlandığında bir kez alınır
  p = { ...p, daily: { ...p.daily, [task.key]: task.target } };
  assert.equal(canClaimDailyTask(p, task.key, dateStr), true);
  const first = applyDailyTaskClaim(p, task.key, dateStr);
  assert.equal(first.ok, true);
  assert.equal(first.rewardCoins, task.rewardCoins);

  // İkinci deneme kilitlenir
  const second = applyDailyTaskClaim(first.profile, task.key, dateStr);
  assert.equal(second.ok, false);
  assert.equal(second.rewardCoins, 0);
  assert.equal(canClaimDailyTask(first.profile, task.key, dateStr), false);
});

test('getFavoriteArenaId: en çok oynanan ortamı döndürür', () => {
  let p = sanitizeProfile({});
  assert.equal(getFavoriteArenaId(p), null);
  p = applyResult(p, true, 'can', 'living_room');
  p = applyResult(p, true, 'deniz', 'neon_loft');
  p = applyResult(p, false, 'kerem', 'neon_loft');
  assert.equal(getFavoriteArenaId(p), 'neon_loft');
});

test('lofiRadio saf yardımcıları: parça döngüsü, ses sınırı ve MIDI frekansı', () => {
  assert.equal(stepTrackIndex(0, -1, LOFI_TRACKS.length), LOFI_TRACKS.length - 1);
  assert.equal(stepTrackIndex(LOFI_TRACKS.length - 1, 1, LOFI_TRACKS.length), 0);
  assert.equal(clampRadioVolume(2), 1);
  assert.equal(clampRadioVolume(-1), 0);
  assert.equal(Math.round(midiToFreq(69)), 440);
});
