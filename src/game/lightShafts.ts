import * as THREE from 'three';
import type { AtmospherePresetId, AtmosphereState, RgbTuple } from './atmosphere';
import type { GraphicsQuality } from './types';

export interface ShaftLightingParams {
  sunShaftIntensity: number;
  sunShaftColor: RgbTuple;
  /** Slant angle in radians controlling vertical drop as rays travel +X from the sliding glass */
  sunPitchZ: number;
  /** Gentle horizontal sweep offset driven by sun Z position */
  sunYawY: number;
  tableConeIntensity: number;
  tableConeColor: RgbTuple;
}

export interface DustIlluminationState {
  active: boolean;
  sunShaftIntensity: number;
  sunShaftColor: RgbTuple;
  sunCenterZ: number;
  tableConeIntensity: number;
  tableConeColor: RgbTuple;
}

export const SLIDING_DOOR_SHAFT_ORIGIN = {
  x: -4.12,
  y: 1.72,
  z: 0.15,
  beamLength: 5.6,
  beamWidth: 2.05,
} as const;

export const TABLE_CONE_ORIGIN = {
  x: 0.0,
  topY: 3.12,
  bottomY: 0.72,
  topRadius: 0.3,
  bottomRadius: 1.72,
} as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Pure, testable mapping from AtmosphereState -> volumetric shaft & table cone parameters.
 * Writes into optional `out` struct to stay zero-GC per frame.
 */
export function computeShaftStateFromAtmosphere(
  atm: AtmosphereState,
  presetId?: AtmospherePresetId,
  out: ShaftLightingParams = {
    sunShaftIntensity: 0,
    sunShaftColor: [1, 0.9, 0.7],
    sunPitchZ: -0.34,
    sunYawY: 0.08,
    tableConeIntensity: 0,
    tableConeColor: [1, 0.88, 0.65],
  },
): ShaftLightingParams {
  const isOled = presetId === 'oled_turnuva';
  const isRainy = presetId === 'yagmurlu_aksam' || atm.rainSignal;
  const isSunset = presetId === 'gun_batimi' || (atm.hour >= 17.0 && atm.hour <= 20.1);

  // Derive vertical pitch smoothly from sun Y height (low sun -> shallower long ray)
  const sunYNorm = clamp01((atm.sunPos[1] - 1.8) / 3.0);
  out.sunPitchZ = -0.18 - sunYNorm * 0.28;
  out.sunYawY = Math.max(-0.28, Math.min(0.28, -atm.sunPos[2] * 0.09));

  if (isOled) {
    out.sunShaftIntensity = 0.0;
    out.tableConeIntensity = 0.92;
    out.tableConeColor[0] = 0.96;
    out.tableConeColor[1] = 0.97;
    out.tableConeColor[2] = 1.0;
    out.sunShaftColor[0] = atm.sunColor[0];
    out.sunShaftColor[1] = atm.sunColor[1];
    out.sunShaftColor[2] = atm.sunColor[2];
    return out;
  }

  // Sun shaft intensity follows sun brightness & warmth:
  // bright cool-ish day -> subtle, golden sunset -> vivid warm, night -> near 0
  if (atm.isNightLike) {
    out.sunShaftIntensity = 0.02;
  } else if (isSunset) {
    out.sunShaftIntensity = Math.max(0.45, Math.min(1.0, (atm.sunIntensity / 2.55) * 0.95));
  } else {
    out.sunShaftIntensity = Math.max(0.18, Math.min(0.55, (atm.sunIntensity / 2.6) * 0.48));
  }

  if (isRainy) {
    out.sunShaftIntensity *= 0.2;
  }

  // Tint: cooler gentle daylight vs golden-amber sunset
  if (isSunset && !atm.isNightLike) {
    out.sunShaftColor[0] = Math.min(1, atm.sunColor[0] * 0.6 + 0.4);
    out.sunShaftColor[1] = Math.min(1, atm.sunColor[1] * 0.72 + 0.14);
    out.sunShaftColor[2] = Math.max(0.2, atm.sunColor[2] * 0.68);
  } else {
    out.sunShaftColor[0] = atm.sunColor[0] * 0.95;
    out.sunShaftColor[1] = atm.sunColor[1] * 0.97;
    out.sunShaftColor[2] = Math.min(1, atm.sunColor[2] * 1.03);
  }

  // Overhead table lamp cone: off during sunny day, soft warm yellow at night/rain
  if (isRainy) {
    out.tableConeIntensity = atm.isNightLike ? 0.78 : 0.42;
  } else if (atm.isNightLike) {
    out.tableConeIntensity = 0.72;
  } else if (isSunset) {
    out.tableConeIntensity = 0.22;
  } else {
    out.tableConeIntensity = 0.0;
  }

  out.tableConeColor[0] = atm.tableLampColor[0];
  out.tableConeColor[1] = atm.tableLampColor[1];
  out.tableConeColor[2] = atm.tableLampColor[2];

  return out;
}

/**
 * Lightweight analytic check estimating how strongly a dust mote at (x, y, z)
 * sits inside the sliding-glass sun shaft corridor or the overhead table lamp cone.
 * Pure math, zero allocations.
 */
export function evaluateDustLightFactor(
  x: number,
  y: number,
  z: number,
  sunShaftIntensity: number,
  tableConeIntensity: number,
  elapsed: number,
  index: number,
  sunCenterZ: number = SLIDING_DOOR_SHAFT_ORIGIN.z,
): number {
  let lit = 0;

  // 1) Sliding-glass diagonal sun shaft volume
  if (sunShaftIntensity > 0.02) {
    const dx = x - SLIDING_DOOR_SHAFT_ORIGIN.x;
    if (dx >= 0 && dx <= SLIDING_DOOR_SHAFT_ORIGIN.beamLength) {
      const alongT = dx / SLIDING_DOOR_SHAFT_ORIGIN.beamLength;
      const expectedY = SLIDING_DOOR_SHAFT_ORIGIN.y - dx * 0.24;
      const distY = Math.abs(y - expectedY);
      const distZ = Math.abs(z - sunCenterZ);
      const yFade = 1 - clamp01((distY - 0.15) / 1.05);
      const zFade = 1 - clamp01((distZ - 0.25) / 1.45);
      const alongFade = clamp01(alongT * 3.0) * (1 - clamp01((alongT - 0.65) / 0.35));
      lit = Math.max(lit, sunShaftIntensity * yFade * zFade * alongFade);
    }
  }

  // 2) Overhead table lamp cone volume
  if (tableConeIntensity > 0.02) {
    if (y >= TABLE_CONE_ORIGIN.bottomY && y <= TABLE_CONE_ORIGIN.topY) {
      const downT =
        (TABLE_CONE_ORIGIN.topY - y) /
        (TABLE_CONE_ORIGIN.topY - TABLE_CONE_ORIGIN.bottomY);
      const radiusAtY =
        TABLE_CONE_ORIGIN.topRadius +
        (TABLE_CONE_ORIGIN.bottomRadius - TABLE_CONE_ORIGIN.topRadius) * downT;
      const rSq = x * x + z * z;
      if (rSq <= radiusAtY * radiusAtY) {
        const radialFade = 1 - Math.sqrt(rSq) / radiusAtY;
        const vertFade = clamp01(downT * 2.5) * (1 - clamp01((downT - 0.78) / 0.22));
        lit = Math.max(lit, tableConeIntensity * radialFade * vertFade);
      }
    }
  }

  // Subtle organic sparkle/fade when lit; keep dark corners softly dim
  const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 1.9 + index * 2.17);
  const ambientFloor = 0.14;
  return clamp01(ambientFloor + lit * 0.96 * twinkle);
}

const SUN_SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SUN_SHAFT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  uniform float uNearFadeStart;
  uniform float uNearFadeEnd;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    // Soft along-beam fade (starts gently off the glass, dissolves smoothly into the room)
    float alongFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.45, 1.0, vUv.x));
    // Soft cross-beam edge fade
    float edgeFade = smoothstep(0.0, 0.34, vUv.y) * (1.0 - smoothstep(0.66, 1.0, vUv.y));
    // Subtle shimmering streaks
    float streak = 0.72 + 0.28 * sin(vUv.y * 18.0 + uTime * 0.35 + vUv.x * 3.0);
    // View-grazing softening so planes don't pop when viewed edge-on
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float faceFade = smoothstep(0.04, 0.36, abs(dot(normalize(vNormalW), viewDir)));
    // Camera near-fade so walking straight into a shaft never hard-clips
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(uNearFadeStart, uNearFadeEnd, camDist);

    float alpha = uIntensity * alongFade * edgeFade * streak * faceFade * nearFade;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const TABLE_CONE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const TABLE_CONE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uNearFadeStart;
  uniform float uNearFadeEnd;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    // vUv.y: 1 at ceiling downlight, 0 at table surface
    float topFade = 1.0 - smoothstep(0.78, 1.0, vUv.y);
    float bottomFade = smoothstep(0.0, 0.28, vUv.y);
    // Soft vertical falloff so light pools cleanly near top and disperses over table
    float vertGrad = mix(0.28, 1.0, pow(vUv.y, 0.85)) * topFade * bottomFade;
    // Volumetric cylinder edge softening (fades silhouettes to zero)
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(abs(dot(normalize(vNormalW), viewDir)), 1.55);
    // Camera near fade
    float camDist = length(cameraPosition - vWorldPos);
    float nearFade = smoothstep(uNearFadeStart, uNearFadeEnd, camDist);

    float alpha = uIntensity * vertGrad * fresnel * nearFade;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export interface LightShaftsSystem {
  group: THREE.Group;
  setQuality: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  update: (params: {
    atm: AtmosphereState;
    presetId?: AtmospherePresetId;
    elapsed: number;
    slidingDoorOpenAmount: number;
  }) => void;
  updateDustColors: (
    positions: Float32Array,
    colorAttr: THREE.BufferAttribute,
    count: number,
    dustOffsetY: number,
    elapsed: number,
  ) => void;
  isActive: () => boolean;
  dispose: () => void;
}

export function createLightShaftsSystem(): LightShaftsSystem {
  const group = new THREE.Group();
  group.name = 'volumetricLightShafts';

  const shaftParams: ShaftLightingParams = {
    sunShaftIntensity: 0,
    sunShaftColor: [1, 0.9, 0.7],
    sunPitchZ: -0.34,
    sunYawY: 0.08,
    tableConeIntensity: 0,
    tableConeColor: [1, 0.88, 0.65],
  };

  // --- Sliding-glass volumetric God Rays (3 soft layered planes) ---
  const shaftPivot = new THREE.Group();
  shaftPivot.position.set(
    SLIDING_DOOR_SHAFT_ORIGIN.x,
    SLIDING_DOOR_SHAFT_ORIGIN.y,
    SLIDING_DOOR_SHAFT_ORIGIN.z,
  );
  group.add(shaftPivot);

  const shaftGeo = new THREE.PlaneGeometry(
    SLIDING_DOOR_SHAFT_ORIGIN.beamLength,
    SLIDING_DOOR_SHAFT_ORIGIN.beamWidth,
    1,
    1,
  );
  // Shift geometry so x=0 sits flush against the sliding glass frame
  shaftGeo.translate(SLIDING_DOOR_SHAFT_ORIGIN.beamLength * 0.5, 0, 0);

  const shaftMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffcfa0) },
      uIntensity: { value: 0.0 },
      uTime: { value: 0.0 },
      uNearFadeStart: { value: 0.32 },
      uNearFadeEnd: { value: 1.35 },
    },
    vertexShader: SUN_SHAFT_VERT,
    fragmentShader: SUN_SHAFT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const shaftLayers: THREE.Mesh[] = [];
  const layerSpecs: Array<{ zOffset: number; yOffset: number; rotX: number; scaleY: number }> = [
    { zOffset: 0.0, yOffset: 0.0, rotX: 0.14, scaleY: 1.0 },
    { zOffset: -0.52, yOffset: 0.08, rotX: -0.18, scaleY: 0.84 },
    { zOffset: 0.54, yOffset: -0.06, rotX: 0.34, scaleY: 0.78 },
  ];
  for (let i = 0; i < layerSpecs.length; i++) {
    const spec = layerSpecs[i];
    const m = new THREE.Mesh(shaftGeo, shaftMat);
    m.position.set(0, spec.yOffset, spec.zOffset);
    m.rotation.x = spec.rotX;
    m.scale.set(1, spec.scaleY, 1);
    m.renderOrder = 14;
    m.frustumCulled = false;
    shaftPivot.add(m);
    shaftLayers.push(m);
  }

  // --- Soft overhead table lamp light cone (night, yagmurlu_aksam, oled_turnuva) ---
  const coneHeight = TABLE_CONE_ORIGIN.topY - TABLE_CONE_ORIGIN.bottomY;
  const coneGeo = new THREE.CylinderGeometry(
    TABLE_CONE_ORIGIN.topRadius,
    TABLE_CONE_ORIGIN.bottomRadius,
    coneHeight,
    24,
    1,
    true,
  );
  const coneMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffe2ad) },
      uIntensity: { value: 0.0 },
      uNearFadeStart: { value: 0.45 },
      uNearFadeEnd: { value: 1.5 },
    },
    vertexShader: TABLE_CONE_VERT,
    fragmentShader: TABLE_CONE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.set(
    TABLE_CONE_ORIGIN.x,
    TABLE_CONE_ORIGIN.bottomY + coneHeight * 0.5,
    0,
  );
  coneMesh.renderOrder = 13;
  group.add(coneMesh);

  let enabled = true;
  let layerLimit = 3;
  let currentSunCenterZ = SLIDING_DOOR_SHAFT_ORIGIN.z;

  const setQuality = (quality: GraphicsQuality, isSoftwareGl: boolean): void => {
    if (quality === 'Düşük') {
      enabled = false;
      layerLimit = 0;
      group.visible = false;
      return;
    }
    enabled = true;
    group.visible = true;
    if (isSoftwareGl || quality === 'Orta' || quality === 'Otomatik') {
      layerLimit = 2;
    } else {
      layerLimit = 3;
    }
    for (let i = 0; i < shaftLayers.length; i++) {
      shaftLayers[i].visible = i < layerLimit;
    }
  };

  const update = ({
    atm,
    presetId,
    elapsed,
    slidingDoorOpenAmount,
  }: {
    atm: AtmosphereState;
    presetId?: AtmospherePresetId;
    elapsed: number;
    slidingDoorOpenAmount: number;
  }): void => {
    if (!enabled) {
      group.visible = false;
      return;
    }
    computeShaftStateFromAtmosphere(atm, presetId, shaftParams);

    // Subtle bonus clarity when sliding glass door slides open
    const openBoost = 1 + Math.max(0, Math.min(1, slidingDoorOpenAmount)) * 0.22;
    const sunAlpha = Math.min(0.24, shaftParams.sunShaftIntensity * 0.22 * openBoost);
    const showSun = sunAlpha > 0.0025;
    shaftPivot.visible = showSun;
    if (showSun) {
      shaftPivot.rotation.set(0, shaftParams.sunYawY, shaftParams.sunPitchZ);
      shaftMat.uniforms.uColor.value.setRGB(
        shaftParams.sunShaftColor[0],
        shaftParams.sunShaftColor[1],
        shaftParams.sunShaftColor[2],
      );
      shaftMat.uniforms.uIntensity.value = sunAlpha;
      shaftMat.uniforms.uTime.value = elapsed;
      currentSunCenterZ = SLIDING_DOOR_SHAFT_ORIGIN.z - slidingDoorOpenAmount * 0.35;
      shaftPivot.position.z = currentSunCenterZ;
    }

    const coneAlpha = Math.min(0.26, shaftParams.tableConeIntensity * 0.24);
    const showCone = coneAlpha > 0.0025;
    coneMesh.visible = showCone;
    if (showCone) {
      coneMat.uniforms.uColor.value.setRGB(
        shaftParams.tableConeColor[0],
        shaftParams.tableConeColor[1],
        shaftParams.tableConeColor[2],
      );
      coneMat.uniforms.uIntensity.value = coneAlpha;
    }

    group.visible = showSun || showCone;
  };

  const updateDustColors = (
    positions: Float32Array,
    colorAttr: THREE.BufferAttribute,
    count: number,
    dustOffsetY: number,
    elapsed: number,
  ): void => {
    if (!enabled || count <= 0) return;
    const arr = colorAttr.array as Float32Array;
    const sunI = shaftParams.sunShaftIntensity;
    const coneI = shaftParams.tableConeIntensity;
    const sr = shaftParams.sunShaftColor[0];
    const sg = shaftParams.sunShaftColor[1];
    const sb = shaftParams.sunShaftColor[2];
    const cr = shaftParams.tableConeColor[0];
    const cg = shaftParams.tableConeColor[1];
    const cb = shaftParams.tableConeColor[2];
    const mixConeWeight = coneI > sunI ? 0.72 : 0.32;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const x = positions[idx];
      const y = positions[idx + 1] + dustOffsetY;
      const z = positions[idx + 2];
      const f = evaluateDustLightFactor(
        x,
        y,
        z,
        sunI,
        coneI,
        elapsed,
        i,
        currentSunCenterZ,
      );
      // Tint lit motes gently toward active sun shaft vs table cone color
      const tr = sr + (cr - sr) * mixConeWeight;
      const tg = sg + (cg - sg) * mixConeWeight;
      const tb = sb + (cb - sb) * mixConeWeight;
      arr[idx] = f * tr;
      arr[idx + 1] = f * tg;
      arr[idx + 2] = f * tb;
    }
    colorAttr.needsUpdate = true;
  };

  const dispose = (): void => {
    shaftGeo.dispose();
    shaftMat.dispose();
    coneGeo.dispose();
    coneMat.dispose();
  };

  return {
    group,
    setQuality,
    update,
    updateDustColors,
    isActive: () => enabled,
    dispose,
  };
}
