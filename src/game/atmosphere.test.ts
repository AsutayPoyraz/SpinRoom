import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATMOSPHERE_PRESETS,
  copyAtmosphereState,
  createAtmosphereState,
  dampAtmosphereState,
  getIstanbulDecimalHour,
  resolveAtmosphereState,
  sanitizeAtmospherePreset,
  sanitizeAtmosphereTimeMode,
} from './atmosphere';
import { sanitizeGameSettings } from './data';

test('auto zaman döngüsü İstanbul saatine göre sürekli yumuşak geçiş üretir ve gece/gündüz lambalarını yönetir', () => {
  // 2026-12-26 10:00 UTC = 13:00 Istanbul (öğle)
  const noonDate = new Date('2026-12-26T10:00:00.000Z');
  assert.ok(Math.abs(getIstanbulDecimalHour(noonDate) - 13.0) < 0.05);

  // 2026-12-26 20:00 UTC = 23:00 Istanbul (gece)
  const nightDate = new Date('2026-12-26T20:00:00.000Z');
  assert.ok(Math.abs(getIstanbulDecimalHour(nightDate) - 23.0) < 0.05);

  const noon = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'auto', date: noonDate });
  const sunset = resolveAtmosphereState({
    preset: 'klasik_yali',
    timeMode: 'auto',
    date: new Date('2026-12-26T15:48:00.000Z'), // ~18:48 Istanbul
  });
  const night = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'auto', date: nightDate });

  // Gündüzde lambalar kısık, gecede yüksek
  assert.ok(night.tableLampIntensity > noon.tableLampIntensity * 2.5);
  assert.ok(night.floorLampIntensity > noon.floorLampIntensity * 5.0);
  assert.ok(night.floorLampShadeEmissive > noon.floorLampShadeEmissive * 2.0);
  assert.ok(night.floorLampShadeEmissive <= 0.9);
  assert.ok(night.cityLightsEmissive > 0.9);
  assert.ok(noon.cityLightsEmissive < 0.15);

  // Gün batımı alçak güneş açısı ve sıcak ton
  assert.ok(sunset.sunPos[1] < noon.sunPos[1]);
  assert.ok(sunset.sunColor[0] > sunset.sunColor[2]);

  // Saat sınırlarında ani sıçrama yok (18:40 vs 18:41)
  const t1 = resolveAtmosphereState({
    preset: 'klasik_yali',
    timeMode: 'auto',
    date: new Date('2026-12-26T15:40:00.000Z'),
  });
  const t2 = resolveAtmosphereState({
    preset: 'klasik_yali',
    timeMode: 'auto',
    date: new Date('2026-12-26T15:41:00.000Z'),
  });
  assert.ok(Math.abs(t1.sunIntensity - t2.sunIntensity) < 0.1);
  assert.ok(Math.abs(t1.floorLampIntensity - t2.floorLampIntensity) < 0.25);
});

test('4 hazır atmosfer preset karakteri, rainSignal ve top görünürlük tabanını korur', () => {
  assert.equal(ATMOSPHERE_PRESETS.length, 4);

  const klasik = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'ogle' });
  const sunset = resolveAtmosphereState({ preset: 'gun_batimi', timeMode: 'gun_batimi' });
  const rainy = resolveAtmosphereState({ preset: 'yagmurlu_aksam', timeMode: 'gece' });
  const oled = resolveAtmosphereState({ preset: 'oled_turnuva', timeMode: 'gece' });

  // Klasik yalı yağmursuz ve parlak
  assert.equal(klasik.rainSignal, false);
  assert.ok(klasik.sunIntensity > 2.0);

  // Gün batımı alçak açılı sıcak güneş
  assert.ok(sunset.sunPos[1] <= 2.45);
  assert.ok(sunset.rimIntensity >= 0.7);

  // Yağmurlu akşam yağmur sinyali verir ve içeride sıcak lamba yüksek
  assert.equal(rainy.rainSignal, true);
  assert.ok(rainy.floorLampIntensity >= 2.2 && rainy.floorLampIntensity <= 4.0);
  assert.ok(rainy.floorLampShadeEmissive <= 0.9);
  assert.ok(rainy.windowTint[2] > rainy.windowTint[0]); // dışarı soğuk lacivert/mavi ton

  // OLED turnuva düşük ortam, yüksek masa odak ve en yüksek top görünürlüğü
  assert.ok(oled.hemiIntensity < klasik.hemiIntensity * 0.5);
  assert.ok(oled.envIntensity < klasik.envIntensity * 0.5);
  assert.ok(oled.tableLampIntensity > klasik.tableLampIntensity * 3.0);
  assert.ok(oled.ballEmissiveFloorWhite >= 0.35);
  assert.ok(oled.ballEmissiveFloorOrange >= 0.5);
});

test('dampAtmosphereState sert sıçramadan hedef değerlere yumuşakça yaklaşır (zero-GC)', () => {
  const current = createAtmosphereState();
  const target = createAtmosphereState();
  resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'ogle' }, current);
  resolveAtmosphereState({ preset: 'oled_turnuva', timeMode: 'gece' }, target);

  const startTableLamp = current.tableLampIntensity;
  const changed = dampAtmosphereState(current, target, 0.05, 3.0);
  assert.equal(changed, true);
  // Tek adımda doğrudan hedefe atlamamalı, arada olmalı
  assert.ok(current.tableLampIntensity > startTableLamp);
  assert.ok(current.tableLampIntensity < target.tableLampIntensity);

  // 4 saniye sonra hedefe çok yakın olmalı
  for (let i = 0; i < 80; i++) {
    dampAtmosphereState(current, target, 0.05, 3.0);
  }
  assert.ok(Math.abs(current.tableLampIntensity - target.tableLampIntensity) < 0.02);
  assert.ok(Math.abs(current.hemiIntensity - target.hemiIntensity) < 0.01);

  // copyAtmosphereState sonrası değişim yok
  copyAtmosphereState(current, target);
  assert.equal(dampAtmosphereState(current, target, 0.05, 3.0), false);
});

test('geçersiz ayar değerleri güvenli fallback döndürür ve sanitizeGameSettings uyumludur', () => {
  assert.equal(sanitizeAtmospherePreset('gecersiz'), undefined);
  assert.equal(sanitizeAtmospherePreset('oled_turnuva'), 'oled_turnuva');
  assert.equal(sanitizeAtmosphereTimeMode('yanlis'), undefined);
  assert.equal(sanitizeAtmosphereTimeMode('sabah'), 'sabah');

  const fallback = resolveAtmosphereState({
    preset: 'not_a_preset' as never,
    timeMode: 'invalid' as never,
    fallbackTheme: 'afternoon',
  });
  assert.ok(Number.isFinite(fallback.sunIntensity));
  assert.equal(fallback.isNightLike, false);

  const sClean = sanitizeGameSettings({
    atmosfer_preset: 'yagmurlu_aksam',
    zaman_modu: 'auto',
  });
  assert.equal(sClean.atmosfer_preset, 'yagmurlu_aksam');
  assert.equal(sClean.zaman_modu, 'auto');

  const sBad = sanitizeGameSettings({
    atmosfer_preset: 'bozuk' as never,
    zaman_modu: 'bozuk' as never,
  });
  assert.equal(sBad.atmosfer_preset, undefined);
  assert.equal(sBad.zaman_modu, undefined);
});
