import test from 'node:test';
import assert from 'node:assert/strict';
import { createAtmosphereState, resolveAtmosphereState } from './atmosphere';
import {
  computeEnvSignature,
  POSTFX_DPR_BYPASS_THRESHOLD,
  resolvePostFxParams,
  shouldUsePostFx,
} from './postFx';

test('shouldUsePostFx bypasses on Düşük, software GL, and low adaptive DPR', () => {
  assert.equal(
    shouldUsePostFx({ quality: 'Düşük', isSoftwareGl: false, currentDpr: 2.0 }),
    false,
  );
  assert.equal(
    shouldUsePostFx({ quality: 'Yüksek', isSoftwareGl: true, currentDpr: 2.0 }),
    false,
  );
  assert.equal(
    shouldUsePostFx({
      quality: 'Otomatik',
      isSoftwareGl: false,
      currentDpr: POSTFX_DPR_BYPASS_THRESHOLD - 0.08,
    }),
    false,
  );
  assert.equal(
    shouldUsePostFx({ quality: 'Orta', isSoftwareGl: false, currentDpr: 1.5 }),
    true,
  );
  assert.equal(
    shouldUsePostFx({ quality: 'Ultra', isSoftwareGl: false, currentDpr: 2.0 }),
    true,
  );
});

test('resolvePostFxParams keeps bloom selective and exposure balanced across presets', () => {
  const day = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'ogle' }, createAtmosphereState());
  const sunset = resolveAtmosphereState({ preset: 'gun_batimi', timeMode: 'gun_batimi' }, createAtmosphereState());
  const rainy = resolveAtmosphereState({ preset: 'yagmurlu_aksam', timeMode: 'gece' }, createAtmosphereState());
  const oled = resolveAtmosphereState({ preset: 'oled_turnuva', timeMode: 'gece' }, createAtmosphereState());

  const pDay = resolvePostFxParams(day, 'klasik_yali');
  const pSunset = resolvePostFxParams(sunset, 'gun_batimi');
  const pRainy = resolvePostFxParams(rainy, 'yagmurlu_aksam');
  const pOled = resolvePostFxParams(oled, 'oled_turnuva');

  // High threshold prevents full-screen haze; daylight white ball stays controlled
  for (const p of [pDay, pSunset, pRainy, pOled]) {
    assert.ok(p.bloomThreshold >= 0.95 && p.bloomThreshold <= 1.25, `threshold out of range: ${p.bloomThreshold}`);
    assert.ok(p.bloomStrength >= 0.1 && p.bloomStrength <= 0.36, `strength out of range: ${p.bloomStrength}`);
    assert.ok(p.bloomRadius >= 0.18 && p.bloomRadius <= 0.35, `radius out of range: ${p.bloomRadius}`);
    assert.ok(p.exposure >= 0.95 && p.exposure <= 1.18, `exposure out of range: ${p.exposure}`);
  }

  assert.ok(pDay.exposure <= 1.05);
  assert.ok(pOled.bloomStrength > pDay.bloomStrength);
  assert.ok(pRainy.bloomStrength > pDay.bloomStrength);
  assert.ok(pSunset.bloomStrength > pDay.bloomStrength);
  assert.ok(pDay.bloomThreshold > pOled.bloomThreshold);
});

test('computeEnvSignature stays stable on tiny drift and changes on preset/mood transitions', () => {
  const a = resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'ogle' }, createAtmosphereState());
  const aDrift = { ...a, sunIntensity: a.sunIntensity + 0.01, sunPos: [a.sunPos[0], a.sunPos[1] + 0.02, a.sunPos[2]] as [number, number, number] };
  const sunset = resolveAtmosphereState({ preset: 'gun_batimi', timeMode: 'gun_batimi' }, createAtmosphereState());
  const oled = resolveAtmosphereState({ preset: 'oled_turnuva', timeMode: 'gece' }, createAtmosphereState());

  assert.equal(
    computeEnvSignature(a, 'klasik_yali'),
    computeEnvSignature(aDrift, 'klasik_yali'),
  );
  assert.notEqual(
    computeEnvSignature(a, 'klasik_yali'),
    computeEnvSignature(sunset, 'gun_batimi'),
  );
  assert.notEqual(
    computeEnvSignature(sunset, 'gun_batimi'),
    computeEnvSignature(oled, 'oled_turnuva'),
  );
});
