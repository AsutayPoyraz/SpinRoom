import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAtmosphereState } from './atmosphere';
import {
  computeShaftStateFromAtmosphere,
  evaluateDustLightFactor,
  SLIDING_DOOR_SHAFT_ORIGIN,
  TABLE_CONE_ORIGIN,
} from './lightShafts';
import { GRAPHICS_PRESETS } from './data';

test('ışık hüzmeleri gündüz/gün batımı/gece/preset karakterini doğru yansıtır', () => {
  const dayAtm = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'ogle' });
  const sunsetAtm = resolveAtmosphereState({ preset: 'gun_batimi', timeMode: 'gun_batimi' });
  const nightAtm = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'gece' });
  const rainyAtm = resolveAtmosphereState({ preset: 'yagmurlu_aksam', timeMode: 'gece' });
  const oledAtm = resolveAtmosphereState({ preset: 'oled_turnuva', timeMode: 'gece' });

  const dayShaft = computeShaftStateFromAtmosphere(dayAtm, 'klasik_yali');
  const sunsetShaft = computeShaftStateFromAtmosphere(sunsetAtm, 'gun_batimi');
  const nightShaft = computeShaftStateFromAtmosphere(nightAtm, 'klasik_yali');
  const rainyShaft = computeShaftStateFromAtmosphere(rainyAtm, 'yagmurlu_aksam');
  const oledShaft = computeShaftStateFromAtmosphere(oledAtm, 'oled_turnuva');

  // Gün batımında hüzme belirgin ve sıcak, gündüzde daha yumuşak
  assert.ok(sunsetShaft.sunShaftIntensity > dayShaft.sunShaftIntensity);
  assert.ok(sunsetShaft.sunShaftColor[0] > sunsetShaft.sunShaftColor[2]);

  // Gece güneş hüzmesi neredeyse sıfır, masa lambası konisi aktif
  assert.ok(nightShaft.sunShaftIntensity <= 0.05);
  assert.ok(nightShaft.tableConeIntensity >= 0.65);

  // Gündüz masa lambası konisi kapalı
  assert.equal(dayShaft.tableConeIntensity, 0);

  // Yağmurlu akşam ve OLED Turnuva'da masa konisi aktif, OLED'de güneş hüzmesi kapalı
  assert.ok(rainyShaft.tableConeIntensity >= 0.7);
  assert.equal(oledShaft.sunShaftIntensity, 0);
  assert.ok(oledShaft.tableConeIntensity >= 0.85);
});

test('evaluateDustLightFactor hüzme ve masa konisi içindeki tozu parlatır, karanlık köşede sönük bırakır', () => {
  const insideSun = evaluateDustLightFactor(
    SLIDING_DOOR_SHAFT_ORIGIN.x + 1.8,
    1.3,
    SLIDING_DOOR_SHAFT_ORIGIN.z,
    0.9,
    0.0,
    1.0,
    0,
  );
  const darkCorner = evaluateDustLightFactor(3.2, 2.5, -2.9, 0.9, 0.0, 1.0, 0);
  assert.ok(insideSun > darkCorner * 2.5);

  const insideCone = evaluateDustLightFactor(
    0.1,
    (TABLE_CONE_ORIGIN.topY + TABLE_CONE_ORIGIN.bottomY) * 0.5,
    0.1,
    0.0,
    0.9,
    1.0,
    3,
  );
  const outsideCone = evaluateDustLightFactor(3.4, 2.1, 2.5, 0.0, 0.9, 1.0, 3);
  assert.ok(insideCone > outsideCone * 3.0);
});

test('GRAPHICS_PRESETS en düşük kalitede hüzmeleri kapatır, Orta/Yüksek/Ultra/Otomatik açık tutar', () => {
  assert.equal(GRAPHICS_PRESETS['Düşük'].lightShafts, false);
  assert.equal(GRAPHICS_PRESETS['Orta'].lightShafts, true);
  assert.equal(GRAPHICS_PRESETS['Yüksek'].lightShafts, true);
  assert.equal(GRAPHICS_PRESETS['Ultra'].lightShafts, true);
  assert.equal(GRAPHICS_PRESETS['Otomatik'].lightShafts, true);
});
