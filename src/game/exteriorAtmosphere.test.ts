import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAtmosphereState } from './atmosphere';
import {
  LIGHTNING_MAX_INTERVAL_SEC,
  LIGHTNING_MIN_INTERVAL_SEC,
  LIGHTNING_PULSE_DURATION_SEC,
  computeDeckWetnessProps,
  createLightningState,
  resolveExteriorAtmosphereParams,
  stepLightning,
} from './exteriorAtmosphere';

test('resolveExteriorAtmosphereParams distinguishes dawn mist, sunset shimmer, night reflections, rain chop, and oled_turnuva', () => {
  const sabah = resolveExteriorAtmosphereParams(
    resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'sabah' }),
    false,
  );
  assert.ok(sabah.morningMistFactor > 0.35, `Expected morning mist > 0.35, got ${sabah.morningMistFactor}`);
  assert.equal(sabah.rainChopFactor, 0);
  assert.equal(sabah.wetnessTarget, 0);
  assert.equal(sabah.moonFactor, 0);

  const ogle = resolveExteriorAtmosphereParams(
    resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'ogle' }),
    false,
  );
  assert.equal(ogle.morningMistFactor, 0);
  assert.ok(ogle.cityReflectionStrength < 0.15);
  assert.ok(ogle.sunShimmerStrength > 0.7);

  const sunset = resolveExteriorAtmosphereParams(
    resolveAtmosphereState({ preset: 'gun_batimi', timeMode: 'gun_batimi' }),
    false,
  );
  assert.ok(sunset.sunShimmerStrength > 1.1, 'Sunset should produce vivid golden shimmer');
  assert.ok(sunset.cityReflectionStrength > 0.6);

  const gece = resolveExteriorAtmosphereParams(
    resolveAtmosphereState({ preset: 'klasik_yali', timeMode: 'gece' }),
    false,
  );
  assert.equal(gece.moonFactor, 1);
  assert.equal(gece.morningMistFactor, 0);
  assert.ok(gece.cityReflectionStrength >= 0.9);

  const rainy = resolveExteriorAtmosphereParams(
    resolveAtmosphereState({ preset: 'yagmurlu_aksam' }),
    true,
  );
  assert.equal(rainy.rainChopFactor, 1);
  assert.equal(rainy.wetnessTarget, 1);
  assert.ok(rainy.sunShimmerStrength < 0.25, 'Rain should mute direct sun/moon glare');
  assert.ok(rainy.cityReflectionStrength > 0.7, 'Rainy evening should keep wet city reflections');

  const oled = resolveExteriorAtmosphereParams(
    resolveAtmosphereState({ preset: 'oled_turnuva' }),
    false,
  );
  assert.equal(oled.rainChopFactor, 0);
  assert.equal(oled.wetnessTarget, 0);
  assert.ok(oled.cityReflectionStrength > 0.75);
});

test('computeDeckWetnessProps smoothly lowers roughness in rain and restores matte wood when dry', () => {
  const dry = computeDeckWetnessProps(0);
  const wet = computeDeckWetnessProps(1);
  const clamped = computeDeckWetnessProps(2.5);

  assert.equal(dry.roughness, 0.78);
  assert.ok(wet.roughness < 0.25);
  assert.ok(wet.metalness > dry.metalness);
  assert.ok(wet.tintScale < dry.tintScale);
  assert.equal(clamped.roughness, wet.roughness);
});

test('stepLightning stays silent when dry, fires inside 18-40s window when raining, and decays cleanly', () => {
  const dryState = createLightningState(() => 0.0);
  assert.ok(dryState.cooldown >= LIGHTNING_MIN_INTERVAL_SEC);
  assert.ok(dryState.cooldown <= LIGHTNING_MAX_INTERVAL_SEC);

  for (let i = 0; i < 600; i++) {
    assert.equal(stepLightning(dryState, 0.1, false, () => 0.0), 0);
  }

  // Deterministic rng = 0.0 schedules at exact min interval (18s)
  const rainState = createLightningState(() => 0.0);
  assert.equal(rainState.cooldown, LIGHTNING_MIN_INTERVAL_SEC);

  let elapsed = 0;
  let peak = 0;
  let firstTriggerAt = -1;
  while (elapsed < 22) {
    const dt = 0.05;
    const f = stepLightning(rainState, dt, true, () => 0.5);
    elapsed += dt;
    if (f > 0 && firstTriggerAt < 0) firstTriggerAt = elapsed;
    if (f > peak) peak = f;
  }

  assert.ok(firstTriggerAt >= LIGHTNING_MIN_INTERVAL_SEC - 0.06, `Triggered too early at ${firstTriggerAt}`);
  assert.ok(firstTriggerAt <= LIGHTNING_MAX_INTERVAL_SEC + 0.06);
  assert.ok(peak > 0.5 && peak <= 1.0, `Unexpected flash peak ${peak}`);
  assert.ok(rainState.cooldown >= LIGHTNING_MIN_INTERVAL_SEC - 4 && rainState.cooldown <= LIGHTNING_MAX_INTERVAL_SEC);

  // Advance past pulse duration -> flash returns to 0
  for (let i = 0; i < Math.ceil((LIGHTNING_PULSE_DURATION_SEC + 0.2) / 0.05); i++) {
    stepLightning(rainState, 0.05, true, () => 0.5);
  }
  assert.equal(rainState.flashIntensity, 0);
});
