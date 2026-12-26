import * as THREE from 'three';
import type { AtmosphereState } from './atmosphere';
import type { GraphicsQuality } from './types';

export interface ExteriorAtmosphereParams {
  /** Low morning mist ribbon over the Bosphorus shoreline (0..1) */
  morningMistFactor: number;
  /** Vertical shimmering city light reflections across the water (0..1) */
  cityReflectionStrength: number;
  /** Golden sun / soft moon specular shimmer path strength (0..1.5) */
  sunShimmerStrength: number;
  /** Soft cool moon glow & crescent visibility at night (0..1) */
  moonFactor: number;
  /** Rain-driven water choppiness and ring ripple strength (0..1) */
  rainChopFactor: number;
  /** Target pier & terrace wetness (0 = dry matte, 1 = glossy wet) */
  wetnessTarget: number;
}

export interface LightningState {
  /** Seconds remaining until the next distant lightning strike */
  cooldown: number;
  /** Current flash envelope timer (< 0 means idle) */
  pulseTime: number;
  /** Normalized flash output in [0, 1] */
  flashIntensity: number;
  /** Subtle per-strike peak scale (0.65..1.0) */
  strikeStrength: number;
}

export interface GlassRainLayerHandle {
  mesh: THREE.Mesh;
  setQuality: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  update: (dt: number, elapsed: number, rainActive: boolean, lightningFlash: number) => void;
  isVisible: () => boolean;
  dispose: () => void;
}

export const LIGHTNING_MIN_INTERVAL_SEC = 18;
export const LIGHTNING_MAX_INTERVAL_SEC = 40;
export const LIGHTNING_PULSE_DURATION_SEC = 0.52;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Pure mapping from AtmosphereState -> exterior shader intensities.
 * Writes into optional `out` struct for zero-GC per-frame updates.
 */
export function resolveExteriorAtmosphereParams(
  atm: AtmosphereState,
  raining: boolean,
  out: ExteriorAtmosphereParams = {
    morningMistFactor: 0,
    cityReflectionStrength: 0,
    sunShimmerStrength: 0,
    moonFactor: 0,
    rainChopFactor: 0,
    wetnessTarget: 0,
  },
): ExteriorAtmosphereParams {
  const h = ((atm.hour % 24) + 24) % 24;
  const rain = raining || atm.rainSignal ? 1 : 0;

  // Low Bosphorus morning mist peaks around dawn/early morning (05:45..08:15)
  const mistRise = smoothstep(4.9, 6.4, h);
  const mistFade = 1 - smoothstep(8.2, 10.6, h);
  out.morningMistFactor = atm.isNightLike ? 0 : clamp01(mistRise * mistFade * (rain ? 0.55 : 1.0));

  // Long vertical opposite-shore city light reflections on rippled water
  out.cityReflectionStrength = clamp01(atm.cityLightsEmissive * (rain ? 0.92 : 1.0));

  // Sunset golden shimmer vs clear day glint vs muted rain
  const isSunsetWindow = h >= 16.8 && h <= 20.2;
  const baseShimmer = atm.isNightLike
    ? 0.42
    : isSunsetWindow
      ? 1.25
      : 0.92;
  out.sunShimmerStrength = baseShimmer * (rain ? 0.22 : 1.0);

  // Subtle moonlight factor on clear nights
  out.moonFactor = atm.isNightLike ? (rain ? 0.1 : 1.0) : 0.0;

  // Rainy choppiness & surface wetness
  out.rainChopFactor = rain;
  out.wetnessTarget = rain;

  return out;
}

/**
 * Maps wetness [0..1] onto a wood deck PBR roughness/metalness pair.
 * Dry matte ~0.78 roughness -> wet glossy ~0.18 roughness.
 */
export function computeDeckWetnessProps(wetness01: number): {
  roughness: number;
  metalness: number;
  tintScale: number;
} {
  const w = clamp01(wetness01);
  return {
    roughness: 0.78 - w * 0.6,
    metalness: 0.04 + w * 0.1,
    tintScale: 1.0 - w * 0.28,
  };
}

export function createLightningState(rng: () => number = Math.random): LightningState {
  const u = clamp01(rng());
  return {
    cooldown: LIGHTNING_MIN_INTERVAL_SEC + u * (LIGHTNING_MAX_INTERVAL_SEC - LIGHTNING_MIN_INTERVAL_SEC),
    pulseTime: -1,
    flashIntensity: 0,
    strikeStrength: 0.8,
  };
}

/**
 * Sparse distant lightning scheduler (18-40s interval, gentle double-pulse envelope).
 * Pure state update — pass deterministic `rng` in unit tests.
 */
export function stepLightning(
  state: LightningState,
  dt: number,
  raining: boolean,
  rng: () => number = Math.random,
): number {
  const safeDt = Math.min(0.1, Math.max(0, dt));

  if (!raining) {
    state.pulseTime = -1;
    state.flashIntensity = Math.max(0, state.flashIntensity - safeDt * 6.0);
    if (state.cooldown < LIGHTNING_MIN_INTERVAL_SEC) {
      state.cooldown =
        LIGHTNING_MIN_INTERVAL_SEC +
        clamp01(rng()) * (LIGHTNING_MAX_INTERVAL_SEC - LIGHTNING_MIN_INTERVAL_SEC);
    }
    return state.flashIntensity;
  }

  if (state.pulseTime >= 0) {
    state.pulseTime += safeDt;
    const t = state.pulseTime;
    if (t >= LIGHTNING_PULSE_DURATION_SEC) {
      state.pulseTime = -1;
      state.flashIntensity = 0;
    } else {
      // Natural gentle double flicker: main burst (~0.10s) + softer second echo (~0.24s)
      const pulse1 = Math.exp(-Math.pow((t - 0.06) / 0.055, 2));
      const pulse2 = 0.55 * Math.exp(-Math.pow((t - 0.24) / 0.095, 2));
      const env = Math.max(pulse1, pulse2) * (1 - smoothstep(0.38, LIGHTNING_PULSE_DURATION_SEC, t));
      state.flashIntensity = clamp01(env * state.strikeStrength);
    }
    return state.flashIntensity;
  }

  state.cooldown -= safeDt;
  if (state.cooldown <= 0) {
    state.pulseTime = 0;
    state.strikeStrength = 0.62 + clamp01(rng()) * 0.32;
    state.cooldown =
      LIGHTNING_MIN_INTERVAL_SEC +
      clamp01(rng()) * (LIGHTNING_MAX_INTERVAL_SEC - LIGHTNING_MIN_INTERVAL_SEC);
    state.flashIntensity = 0.25 * state.strikeStrength;
  } else {
    state.flashIntensity = 0;
  }
  return state.flashIntensity;
}

const GLASS_RAIN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Lightweight single-pass procedural raindrops sliding down the sliding glass door.
 * Zero texture fetches, zero refraction render pass.
 * Quality 0 (Düşük) disables the mesh entirely from JS; quality 1 uses 1 drop layer;
 * quality 2 uses 2 layered drop speeds + subtle trail glint.
 */
const GLASS_RAIN_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uQuality;
  uniform float uLightning;
  uniform vec2 uAspect;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  // Returns (dropMask, trailMask) in one column cell
  vec2 dropLayer(vec2 uv, float t, float speed, vec2 grid) {
    vec2 scaled = uv * grid;
    vec2 id = floor(scaled);
    vec2 f = fract(scaled);

    float seed = hash21(id);
    float colSpeed = speed * (0.72 + seed * 0.56);
    float yShift = fract(seed * 13.7 - t * colSpeed);

    // Slight sinusoidal wobble along horizontal cell axis
    float xWobble = 0.5 + 0.26 * sin((uv.y * 9.0 + seed * 6.28) * 1.4);
    xWobble = mix(0.5, xWobble, clamp(seed + 0.25, 0.0, 1.0));

    // Leading droplet bead
    vec2 dp = vec2(f.x - xWobble, (f.y - yShift) * 2.15);
    float dDist = length(dp);
    float drop = 1.0 - smoothstep(0.04, 0.19, dDist);

    // Vertical wet trail left behind the sliding bead (fades smoothly upward)
    float trailHeight = fract(yShift - f.y);
    float isAbove = smoothstep(0.0, 0.04, trailHeight) * (1.0 - smoothstep(0.06, 0.62, trailHeight));
    float trailWidth = 1.0 - smoothstep(0.012, 0.065, abs(f.x - xWobble));
    float trail = isAbove * trailWidth * 0.42;

    // Sparse occupancy so the glass stays crisp and readable
    float present = step(0.32, hash21(id + vec2(4.1, 9.7)));
    return vec2(drop, trail) * present;
  }

  void main() {
    if (uOpacity < 0.01) discard;

    vec2 uv = vec2(vUv.x * uAspect.x, vUv.y * uAspect.y);
    vec2 d1 = dropLayer(uv, uTime, 0.24, vec2(9.0, 3.8));
    vec2 d2 = vec2(0.0);
    if (uQuality > 1.5) {
      d2 = dropLayer(uv + vec2(0.37, 0.19), uTime * 1.15, 0.34, vec2(15.0, 5.4));
    }

    float dropMask = clamp(d1.x + d2.x * 0.82, 0.0, 1.0);
    float trailMask = clamp(d1.y + d2.y * 0.65, 0.0, 1.0);

    // Tiny cool specular glint on droplets + subtle vertical glass dampness
    float sheen = smoothstep(0.0, 0.5, vUv.y) * 0.035;
    vec3 dropColor = mix(vec3(0.76, 0.86, 0.96), vec3(0.95, 0.98, 1.0), dropMask * 0.7 + uLightning * 0.6);
    float alpha = (dropMask * 0.48 + trailMask * 0.24 + sheen) * uOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(dropColor, clamp(alpha, 0.0, 0.65));
  }
`;

export function createGlassRainLayer(width: number, height: number): GlassRainLayerHandle {
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uQuality: { value: 2.0 },
      uLightning: { value: 0 },
      uAspect: { value: new THREE.Vector2(Math.max(0.5, width / Math.max(0.5, height)), 1.0) },
    },
    vertexShader: GLASS_RAIN_VERT,
    fragmentShader: GLASS_RAIN_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'slidingDoorRainOverlay';
  mesh.renderOrder = 4;
  mesh.visible = false;

  let qualityTier = 2;
  let currentOpacity = 0;

  const setQuality = (quality: GraphicsQuality, isSoftwareGl: boolean): void => {
    if (quality === 'Düşük') {
      qualityTier = 0;
      currentOpacity = 0;
      mat.uniforms.uOpacity.value = 0;
      mesh.visible = false;
      return;
    }
    if (isSoftwareGl || quality === 'Orta' || quality === 'Otomatik') {
      qualityTier = 1;
    } else {
      qualityTier = 2;
    }
    mat.uniforms.uQuality.value = qualityTier;
  };

  const update = (
    dt: number,
    elapsed: number,
    rainActive: boolean,
    lightningFlash: number,
  ): void => {
    if (qualityTier === 0) {
      mesh.visible = false;
      return;
    }
    const safeDt = Math.min(0.08, Math.max(0, dt));
    const target = rainActive ? 1.0 : 0.0;
    const damp = 1 - Math.exp(-3.2 * safeDt);
    currentOpacity += (target - currentOpacity) * damp;
    if (currentOpacity < 0.01 && !rainActive) {
      currentOpacity = 0;
      mesh.visible = false;
      mat.uniforms.uOpacity.value = 0;
      return;
    }
    mesh.visible = true;
    mat.uniforms.uTime.value = elapsed;
    mat.uniforms.uOpacity.value = currentOpacity;
    mat.uniforms.uLightning.value = clamp01(lightningFlash);
  };

  const dispose = (): void => {
    geo.dispose();
    mat.dispose();
  };

  return {
    mesh,
    setQuality,
    update,
    isVisible: () => mesh.visible,
    dispose,
  };
}
