import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_OPTIONS,
  DEFAULT_CHARACTER,
  DEFAULT_SETTINGS,
  sanitizeCharacterData,
  sanitizeGameSettings,
} from './data';
import { MatchStats } from './matchStats';
import { applyResult, badges, sanitizeProfile } from './profile';
import { TABLE_LENGTH, TABLE_WIDTH } from './rules';

test('MatchStats: ace, hata, hız ve ısı haritasını doğru kaydeder', () => {
  const s = new MatchStats();
  s.point('player', 'player');
  s.hit(10);
  s.hit(12);
  assert.equal(s.maxRally, 2);
  s.point('opponent', 'player');
  s.bounce(-9, -9);
  s.bounce(TABLE_WIDTH * 0.49, TABLE_LENGTH * 0.49);
  assert.deepEqual([s.aces, s.errors, s.maxSpeedKmh, s.heat[0], s.heat[11]], [1, 1, 43, 1, 1]);
});

test('profil: seri sıfırlanır, en iyi seri, rozetler ve rakip kayıtları hesaplanır', () => {
  let p = sanitizeProfile({});
  p = applyResult(p, true, 'can');
  p = applyResult(p, true, 'deniz');
  p = applyResult(p, true, 'kerem');
  p = applyResult(p, false, 'kerem');
  assert.deepEqual([p.wins, p.losses, p.streak, p.bestStreak], [3, 1, 0, 3]);
  assert.deepEqual(p.opponents.can, { wins: 1, losses: 0 });
  assert.deepEqual(p.opponents.deniz, { wins: 1, losses: 0 });
  assert.deepEqual(p.opponents.kerem, { wins: 1, losses: 1 });
  assert.equal(badges(p).length, 2);
});

test('sanitizeProfile: bozuk değerleri ve eski formatlı profilleri güvenle temizler', () => {
  const cleaned = sanitizeProfile({ wins: -5, losses: Number.NaN, streak: 4.7, bestStreak: 2 });
  assert.equal(cleaned.wins, 0);
  assert.equal(cleaned.losses, 0);
  assert.equal(cleaned.streak, 4);
  assert.equal(cleaned.bestStreak, 4);
  assert.deepEqual(cleaned.opponents, {
    can: { wins: 0, losses: 0 },
    deniz: { wins: 0, losses: 0 },
    kerem: { wins: 0, losses: 0 },
  });
});

test('sanitizeCharacterData: geçersiz karakter alanlarını güvenli sınırlara çeker', () => {
  const cleanChar = sanitizeCharacterData({
    sac_stili: 99,
    yuz_sekli: -3,
    raket_stili: Number.NaN,
    sac_uzunlugu: 250,
    sakal_yogunlugu: -15,
    ten_rengi: 'not-a-hex',
    sort_rengi: '#123',
    gogus_yaka_paneli: true,
  });
  assert.equal(cleanChar.sac_stili, CHARACTER_OPTIONS.sac_stilleri.length - 1);
  assert.equal(cleanChar.yuz_sekli, 0);
  assert.equal(cleanChar.raket_stili, DEFAULT_CHARACTER.raket_stili);
  assert.equal(cleanChar.sac_uzunlugu, 100);
  assert.equal(cleanChar.sakal_yogunlugu, 0);
  assert.equal(cleanChar.ten_rengi, DEFAULT_CHARACTER.ten_rengi);
  assert.equal('sort_rengi' in cleanChar, false);
  assert.equal(cleanChar.gogus_yaka_paneli, true);
});

test('sanitizeGameSettings: bozuk ayar değerlerini varsayılanlara döndürür', () => {
  const cleanSettings = sanitizeGameSettings({
    grafik_kalitesi: 'Bozuk' as never,
    karakter_modu: 'sprite' as never,
    konusma_modu: 'none' as never,
    vurus_modu: 'auto' as never,
    ses_seviyesi: 180,
    ses_acik: 'evet' as never,
  });
  assert.equal(cleanSettings.grafik_kalitesi, DEFAULT_SETTINGS.grafik_kalitesi);
  assert.equal(cleanSettings.karakter_modu, DEFAULT_SETTINGS.karakter_modu);
  assert.equal(cleanSettings.konusma_modu, DEFAULT_SETTINGS.konusma_modu);
  assert.equal(cleanSettings.vurus_modu, 'yardimli');
  assert.equal(cleanSettings.ses_seviyesi, 100);
  assert.equal(cleanSettings.ses_acik, DEFAULT_SETTINGS.ses_acik);

  const manualSettings = sanitizeGameSettings({ vurus_modu: 'manuel' });
  assert.equal(manualSettings.vurus_modu, 'manuel');
});
