import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUBTITLE_MAX_DURATION_MS,
  SUBTITLE_MAX_VOICE_HOLD_MS,
  SUBTITLE_MIN_DURATION_MS,
  SubtitleManager,
  type SubtitleClock,
} from './subtitleManager';
import {
  buildTournamentMatchCallout,
  describeSpinRequirement,
  pickRandomLine,
  resolveFolderClipSubtitle,
} from './speechLines';

function createFakeClock(): SubtitleClock & { advance: (ms: number) => void; pendingCount: () => number } {
  let currentTime = 1000;
  let nextHandle = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();

  return {
    now: () => currentTime,
    setTimeout: (fn, ms) => {
      const id = nextHandle++;
      timers.set(id, { at: currentTime + ms, fn });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout: (handle) => {
      timers.delete(handle as unknown as number);
    },
    pendingCount: () => timers.size,
    advance: (ms) => {
      const target = currentTime + ms;
      while (true) {
        let earliestId: number | null = null;
        let earliestAt = Infinity;
        for (const [id, entry] of timers) {
          if (entry.at <= target && entry.at < earliestAt) {
            earliestAt = entry.at;
            earliestId = id;
          }
        }
        if (earliestId === null) break;
        const item = timers.get(earliestId)!;
        timers.delete(earliestId);
        currentTime = item.at;
        item.fn();
      }
      currentTime = target;
    },
  };
}

test('SubtitleManager aynı anda tek altyazı gösterir ve düşük öncelik yüksek önceliği ezmez', () => {
  const clock = createFakeClock();
  const mgr = new SubtitleManager(clock);

  const highId = mgr.show({
    speakerId: 'can',
    speakerName: 'Can',
    text: 'Masa tenisi turnuvası yapalım!',
    priority: 'high',
    durationMs: 3000,
  });
  assert.ok(highId !== null);
  assert.equal(mgr.getSnapshot()?.text, 'Masa tenisi turnuvası yapalım!');

  // Düşük veya normal öncelikli tepki aktif yüksek öncelikli diyaloğu ezmemeli
  const lowId = mgr.show({
    speakerId: 'spiker',
    speakerName: 'Spiker',
    text: 'Çok sert smaç!',
    priority: 'low',
  });
  assert.equal(lowId, null);
  assert.equal(mgr.getSnapshot()?.id, highId);

  // Yüksek öncelikli altyazı süresi dolduktan sonra yenisi açılabilmeli
  clock.advance(3100);
  assert.equal(mgr.getSnapshot(), null);

  const nextLow = mgr.show({
    speakerId: 'spiker',
    speakerName: 'Spiker',
    text: 'Çok sert smaç!',
    priority: 'low',
  });
  assert.ok(nextLow !== null);
  assert.equal(mgr.getSnapshot()?.text, 'Çok sert smaç!');
});

test('SubtitleManager ses onStart/onEnd yaşam döngüsünü minimum ve maksimum süre sınırlarıyla yönetir', () => {
  const clock = createFakeClock();
  const mgr = new SubtitleManager(clock);

  const id = mgr.show({
    speakerId: 'deniz',
    speakerName: 'Deniz',
    text: 'Kısa.',
    priority: 'normal',
  });
  assert.ok(id !== null);

  mgr.markVoiceStarted(id);
  // Ses aktifken min süre geçse bile hemen kapanmamalı
  clock.advance(SUBTITLE_MIN_DURATION_MS + 500);
  assert.ok(mgr.getSnapshot() !== null);

  // Ses bittiğinde minimum/kuyruk sonrası temizce kapanmalı
  mgr.markVoiceEnded(id);
  assert.ok(mgr.getSnapshot() !== null);
  clock.advance(450);
  assert.equal(mgr.getSnapshot(), null);

  // Çok uzun/takılan bir ses asla SUBTITLE_MAX_VOICE_HOLD_MS sınırını aşmamalı
  const stuckId = mgr.show({
    speakerId: 'kerem',
    speakerName: 'Kerem',
    text: 'Uzun test cümlesi',
    priority: 'normal',
  });
  mgr.markVoiceStarted(stuckId);
  clock.advance(SUBTITLE_MAX_VOICE_HOLD_MS + 50);
  assert.equal(mgr.getSnapshot(), null);
});

test('SubtitleManager clear, altyazı kapatma (altyazi_acik=false) ve updateText düzgün çalışır', () => {
  const clock = createFakeClock();
  const mgr = new SubtitleManager(clock);

  const id = mgr.show({
    speakerId: 'can',
    speakerName: 'Can',
    text: 'İlk metin',
    priority: 'normal',
  });
  mgr.updateText(id, 'Güncellenmiş uzun Türkçe replik metni!');
  assert.equal(mgr.getSnapshot()?.text, 'Güncellenmiş uzun Türkçe replik metni!');
  assert.ok((mgr.getSnapshot()!.expiresAt - mgr.getSnapshot()!.createdAt) <= SUBTITLE_MAX_DURATION_MS);

  mgr.setEnabled(false);
  assert.equal(mgr.getSnapshot(), null);
  assert.equal(clock.pendingCount(), 0);
  assert.equal(mgr.show({ speakerName: 'Can', text: 'Kapalıyken çıkmamalı' }), null);

  mgr.setEnabled(true);
  const newId = mgr.show({ speakerName: 'Can', text: 'Tekrar açık', source: 'test' }, { cooldownMs: 2000 });
  assert.ok(newId !== null);
  // Cooldown içinde aynı source tekrarlanmamalı
  assert.equal(mgr.show({ speakerName: 'Can', text: 'Tekrar', source: 'test' }, { cooldownMs: 2000 }), null);

  mgr.clear('scene_change');
  assert.equal(mgr.getSnapshot(), null);
  assert.equal(clock.pendingCount(), 0);
});

test('resolveFolderClipSubtitle klasör klipleri için asla boş metin döndürmez', () => {
  const textWithFallback = resolveFolderClipSubtitle('can', 0, ' Özel replik ');
  assert.equal(textWithFallback, 'Özel replik');

  const mappedText = resolveFolderClipSubtitle('kerem', 2);
  assert.ok(mappedText.length > 0);
});

test('buildTournamentMatchCallout, describeSpinRequirement ve pickRandomLine doğru çalışır', () => {
  assert.match(buildTournamentMatchCallout(0, 'Can'), /çeyrek final/i);
  assert.match(buildTournamentMatchCallout(1, 'Deniz'), /Yarı final/i);
  assert.match(buildTournamentMatchCallout(2, 'Kerem'), /Büyük final/i);

  assert.equal(describeSpinRequirement('any', 'Herhangi'), '');
  assert.equal(describeSpinRequirement('topspin', 'Üst Falso (Topspin)'), 'Bu bölüm için Üst Falso (Topspin) falso vermen gerekiyor!');

  const first = pickRandomLine(['A', 'B'], 0);
  assert.equal(first.index, 1);
  assert.equal(first.text, 'B');
  assert.deepEqual(pickRandomLine([]), { text: '', index: -1 });
});

