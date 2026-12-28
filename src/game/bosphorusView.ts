import * as THREE from 'three';
import type { GraphicsQuality } from './types';
import { computeDeckWetnessProps } from './exteriorAtmosphere';

export type BosphorusMood = 'dawn' | 'afternoon' | 'sunset' | 'night';

export interface BosphorusUpdateParams {
  dt: number;
  elapsed: number;
  mood: BosphorusMood;
  raining: boolean;
  cityLightOverride?: number;
  morningMist?: number;
  cityReflection?: number;
  sunShimmer?: number;
  moonFactor?: number;
  lightningFlash?: number;
}

interface PalettePreset {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  cloudTint: THREE.Color;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  sunDir: THREE.Vector3;
  sunGlowStrength: number;
  sunSpecStrength: number;
  nightFactor: number;
  cityLightStrength: number;
  hillTint: THREE.Color;
  buildingTint: THREE.Color;
}

const PALETTES: Record<BosphorusMood, PalettePreset> = {
  dawn: {
    zenith: new THREE.Color('#2c446e'),
    midSky: new THREE.Color('#9a7b8c'),
    horizon: new THREE.Color('#f4a87e'),
    sunColor: new THREE.Color('#ffd39b'),
    cloudTint: new THREE.Color('#e8b29b'),
    waterDeep: new THREE.Color('#1c334a'),
    waterShallow: new THREE.Color('#355670'),
    sunDir: new THREE.Vector3(-0.56, 0.085, -0.82).normalize(),
    sunGlowStrength: 0.92,
    sunSpecStrength: 1.35,
    nightFactor: 0.14,
    cityLightStrength: 0.48,
    hillTint: new THREE.Color('#4a4f5e'),
    buildingTint: new THREE.Color('#8e7f78'),
  },
  afternoon: {
    zenith: new THREE.Color('#3b73b5'),
    midSky: new THREE.Color('#80afd9'),
    horizon: new THREE.Color('#dce9f2'),
    sunColor: new THREE.Color('#fff5dd'),
    cloudTint: new THREE.Color('#f5f7fa'),
    waterDeep: new THREE.Color('#1a4a6e'),
    waterShallow: new THREE.Color('#2d6c8f'),
    sunDir: new THREE.Vector3(-0.62, 0.34, -0.71).normalize(),
    sunGlowStrength: 0.68,
    sunSpecStrength: 1.1,
    nightFactor: 0.0,
    cityLightStrength: 0.04,
    hillTint: new THREE.Color('#5a6b60'),
    buildingTint: new THREE.Color('#c8bfb2'),
  },
  sunset: {
    zenith: new THREE.Color('#283b63'),
    midSky: new THREE.Color('#9e6b6b'),
    horizon: new THREE.Color('#f6ac6e'),
    sunColor: new THREE.Color('#ffcf87'),
    cloudTint: new THREE.Color('#f0a271'),
    waterDeep: new THREE.Color('#192f47'),
    waterShallow: new THREE.Color('#3a546d'),
    sunDir: new THREE.Vector3(-0.56, 0.072, -0.825).normalize(),
    sunGlowStrength: 1.15,
    sunSpecStrength: 1.75,
    nightFactor: 0.08,
    cityLightStrength: 0.78,
    hillTint: new THREE.Color('#444653'),
    buildingTint: new THREE.Color('#8f7e74'),
  },
  night: {
    zenith: new THREE.Color('#070d1a'),
    midSky: new THREE.Color('#111c33'),
    horizon: new THREE.Color('#233454'),
    sunColor: new THREE.Color('#b8cef2'),
    cloudTint: new THREE.Color('#1f2f4a'),
    waterDeep: new THREE.Color('#091322'),
    waterShallow: new THREE.Color('#142740'),
    sunDir: new THREE.Vector3(-0.48, 0.24, -0.84).normalize(),
    sunGlowStrength: 0.32,
    sunSpecStrength: 0.65,
    nightFactor: 1.0,
    cityLightStrength: 1.0,
    hillTint: new THREE.Color('#171e2c'),
    buildingTint: new THREE.Color('#283244'),
  },
};

const RAIN_HORIZON_TINT = new THREE.Color('#3e536b');
const RAIN_SKY_TINT = new THREE.Color('#1d2e45');
const RAIN_WATER_TINT = new THREE.Color('#0f1f30');

export interface FerryWorldState {
  x: number;
  y: number;
  z: number;
  progress: number;
  visibleFromPier: boolean;
}

export interface BosphorusViewController {
  group: THREE.Group;
  setQuality: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  update: (params: BosphorusUpdateParams) => void;
  getFerryWorldState: () => FerryWorldState;
  dispose: () => void;
}

function createSoftGlowSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, 'rgba(255, 248, 225, 1)');
    g.addColorStop(0.28, 'rgba(255, 224, 158, 0.85)');
    g.addColorStop(0.65, 'rgba(255, 190, 105, 0.22)');
    g.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWakeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 128);
    const g = ctx.createLinearGradient(0, 64, 256, 64);
    g.addColorStop(0, 'rgba(245, 250, 255, 0)');
    g.addColorStop(0.65, 'rgba(240, 248, 255, 0.28)');
    g.addColorStop(0.95, 'rgba(255, 255, 255, 0.55)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(252, 58);
    ctx.lineTo(12, 10);
    ctx.lineTo(12, 118);
    ctx.lineTo(252, 70);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildBosphorusView(): BosphorusViewController {
  const group = new THREE.Group();
  group.name = 'bosphorusView';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  let qualityTier = 2; // 0 = low, 1 = mid, 2 = high/ultra
  let rainMix = 0;

  // Shared smoothed palette state (initial: sunset)
  const cur = {
    zenith: PALETTES.sunset.zenith.clone(),
    midSky: PALETTES.sunset.midSky.clone(),
    horizon: PALETTES.sunset.horizon.clone(),
    sunColor: PALETTES.sunset.sunColor.clone(),
    cloudTint: PALETTES.sunset.cloudTint.clone(),
    waterDeep: PALETTES.sunset.waterDeep.clone(),
    waterShallow: PALETTES.sunset.waterShallow.clone(),
    sunDir: PALETTES.sunset.sunDir.clone(),
    sunGlowStrength: PALETTES.sunset.sunGlowStrength,
    sunSpecStrength: PALETTES.sunset.sunSpecStrength,
    nightFactor: PALETTES.sunset.nightFactor,
    cityLightStrength: PALETTES.sunset.cityLightStrength,
    hillTint: PALETTES.sunset.hillTint.clone(),
    buildingTint: PALETTES.sunset.buildingTint.clone(),
  };

  // Scratch colors (zero GC inside update loop)
  const _tmpZenith = new THREE.Color();
  const _tmpMid = new THREE.Color();
  const _tmpHorizon = new THREE.Color();
  const _tmpWaterDeep = new THREE.Color();
  const _tmpWaterShallow = new THREE.Color();
  const _tmpCloud = new THREE.Color();

  // =========================================================================
  // 1) PROCEDURAL SKY DOME SHADER (Sunset / Dawn / Day / Night + Clouds)
  // =========================================================================
  const skyUniforms = {
    uTime: { value: 0 },
    uQuality: { value: 2.0 },
    uZenith: { value: cur.zenith.clone() },
    uMidSky: { value: cur.midSky.clone() },
    uHorizon: { value: cur.horizon.clone() },
    uSunColor: { value: cur.sunColor.clone() },
    uCloudTint: { value: cur.cloudTint.clone() },
    uSunDir: { value: cur.sunDir.clone() },
    uSunGlowStrength: { value: cur.sunGlowStrength },
    uNightFactor: { value: cur.nightFactor },
    uRainFactor: { value: 0.0 },
    uMistFactor: { value: 0.0 },
    uMoonFactor: { value: 0.0 },
    uLightning: { value: 0.0 },
  };

  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uQuality;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uCloudTint;
        uniform vec3 uSunDir;
        uniform float uSunGlowStrength;
        uniform float uNightFactor;
        uniform float uRainFactor;
        uniform float uMistFactor;
        uniform float uMoonFactor;
        uniform float uLightning;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float cloudFbm(vec2 p, float q) {
          float v = 0.52 * noise2(p);
          v += 0.28 * noise2(p * 2.13 + vec2(1.7, 9.2));
          if (q > 0.5) {
            v += 0.14 * noise2(p * 4.41 + vec2(8.3, 2.8));
          }
          if (q > 1.5) {
            v += 0.07 * noise2(p * 8.6 + vec2(3.1, 5.4));
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float y = clamp(dir.y, -0.25, 1.0);
          float h = clamp(y, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.20, 0.78, h));

          // Sun / moon glow + soft horizon bloom
          float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunHaze = pow(sunCos, 6.0) * 0.42 + pow(sunCos, 36.0) * 0.65;
          float sunDisc = smoothstep(0.9991, 0.99975, sunCos);
          col += uSunColor * (sunHaze * uSunGlowStrength * (1.0 - uRainFactor * 0.75));
          col += uSunColor * (sunDisc * 2.1 * uSunGlowStrength * (1.0 - uRainFactor * 0.9));

          // Layered upper-sky clouds
          if (dir.y > 0.015) {
            vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.0055, uTime * 0.002);
            float n = cloudFbm(cloudUv, uQuality);
            float cloudCover = mix(0.49, 0.34, uRainFactor);
            float cloudAlpha = smoothstep(cloudCover, cloudCover + 0.32, n) * smoothstep(0.015, 0.16, dir.y);
            vec3 litCloud = mix(uCloudTint, uSunColor * 1.15, pow(sunCos, 4.0) * 0.58 * uSunGlowStrength);
            litCloud = mix(litCloud, uMidSky * 0.78, uRainFactor * 0.65);
            litCloud += vec3(0.55, 0.68, 0.92) * (uLightning * 0.65);
            col = mix(col, litCloud, cloudAlpha * mix(0.56, 0.84, uRainFactor));
          }

          // Subtle low Bosphorus morning mist ribbon along horizon
          if (uMistFactor > 0.01 && dir.y > -0.04 && dir.y < 0.18) {
            float band = smoothstep(-0.04, 0.015, dir.y) * (1.0 - smoothstep(0.045, 0.18, dir.y));
            float mistNoise = 0.72 + 0.28 * noise2(vec2(dir.x * 4.2 + uTime * 0.012, dir.z * 4.2));
            vec3 mistCol = mix(uHorizon, vec3(0.95, 0.9, 0.86), 0.45);
            col = mix(col, mistCol, band * mistNoise * uMistFactor * 0.58);
          }

          // Soft cool moonlight halo & subtle night stars
          if (uMoonFactor > 0.05 && dir.y > 0.08 && uRainFactor < 0.75) {
            float moonGlow = pow(sunCos, 16.0) * 0.35 + pow(sunCos, 140.0) * 0.8;
            col += vec3(0.76, 0.85, 1.0) * moonGlow * uMoonFactor * (1.0 - uRainFactor * 0.8);
          }
          if (uNightFactor > 0.05 && dir.y > 0.12 && uRainFactor < 0.6) {
            vec2 starCell = floor(dir.xz / (dir.y + 0.45) * 165.0);
            float starSeed = hash21(starCell);
            if (starSeed > 0.993) {
              float twinkle = 0.78 + 0.22 * sin(uTime * 1.4 + starSeed * 62.0);
              float starBright = smoothstep(0.12, 0.38, dir.y) * uNightFactor * (1.0 - uRainFactor) * twinkle;
              col += vec3(0.85, 0.91, 1.0) * starBright * 0.62;
            }
          }

          // Subtle cool-blue distant lightning flash across overcast sky
          col += vec3(0.62, 0.74, 0.95) * (uLightning * 0.42 * (0.4 + 0.6 * h));

          if (dir.y < 0.0) {
            col = mix(col, uHorizon * 0.72, smoothstep(0.0, -0.18, dir.y));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(235, 44, 28)), skyMat);
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  group.add(skyDome);

  // =========================================================================
  // 2) ANIMATED BOSPHORUS WATER SHADER (Ripples + Fresnel + Sunset Shimmer)
  // =========================================================================
  const waterUniforms = {
    uTime: { value: 0 },
    uQuality: { value: 2.0 },
    uZenith: { value: cur.zenith.clone() },
    uHorizon: { value: cur.horizon.clone() },
    uSunColor: { value: cur.sunColor.clone() },
    uSunDir: { value: cur.sunDir.clone() },
    uWaterDeep: { value: cur.waterDeep.clone() },
    uWaterShallow: { value: cur.waterShallow.clone() },
    uSunSpecStrength: { value: cur.sunSpecStrength },
    uRainFactor: { value: 0.0 },
    uCityLightStrength: { value: cur.cityLightStrength },
    uMistFactor: { value: 0.0 },
    uMoonFactor: { value: 0.0 },
    uLightning: { value: 0.0 },
  };

  const waterMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uQuality;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform float uSunSpecStrength;
        uniform float uRainFactor;
        uniform float uCityLightStrength;
        uniform float uMistFactor;
        uniform float uMoonFactor;
        uniform float uLightning;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.53);
          return fract(p.x * p.y);
        }

        vec2 waveGrad(vec2 p, float t, float q, float rain) {
          vec2 g = vec2(0.0);
          // 2 primary swell directions
          float p1 = dot(p, vec2(0.85, 0.52)) * 0.68 + t * 1.15;
          g += vec2(0.85, 0.52) * cos(p1) * 0.032;

          float p2 = dot(p, vec2(-0.62, 0.78)) * 1.12 - t * 1.48;
          g += vec2(-0.62, 0.78) * cos(p2) * 0.024;

          if (q > 0.5) {
            float p3 = dot(p, vec2(0.28, -0.96)) * 2.15 + t * 2.05;
            g += vec2(0.28, -0.96) * cos(p3) * 0.017;

            float p4 = dot(p, vec2(-0.91, -0.41)) * 3.35 - t * 2.45;
            g += vec2(-0.91, -0.41) * cos(p4) * 0.011;
          }
          if (q > 1.5) {
            float p5 = dot(p, vec2(0.55, 0.83)) * 5.6 + t * 3.1;
            g += vec2(0.55, 0.83) * cos(p5) * 0.007;
          }
          // Subtle raindrop ring ripples on medium/high quality
          if (q > 0.5 && rain > 0.04) {
            vec2 cell = floor(p * 0.75);
            vec2 f = fract(p * 0.75) - 0.5;
            float seed = hash21(cell);
            float cycle = fract(t * 0.95 + seed * 7.13);
            float r = length(f);
            float ring = sin((r - cycle * 0.48) * 38.0) * exp(-r * 6.5) * (1.0 - cycle);
            g += normalize(f + vec2(0.001)) * ring * 0.024 * rain;
          }
          return g;
        }

        void main() {
          vec3 toCam = cameraPosition - vWorldPos;
          float dist = length(toCam);
          vec3 V = toCam / max(dist, 0.001);

          // Attenuate high-frequency waves cleanly with distance
          float waveScale = mix(0.22, 1.0, exp(-dist * 0.011)) * (1.0 + uRainFactor * 0.45);
          vec2 grad = waveGrad(vWorldPos.xz, uTime, uQuality, uRainFactor) * waveScale;
          vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));

          float ndv = max(dot(N, V), 0.0);
          float fresnel = pow(1.0 - ndv, 4.0);

          vec3 R = reflect(-V, N);
          float reflUp = clamp(R.y, 0.0, 1.0);
          vec3 skyRefl = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, reflUp));
          skyRefl += vec3(0.55, 0.68, 0.92) * (uLightning * 0.45);

          // Deep Bosphorus water color mixed with Fresnel sky reflection
          vec3 bodyCol = mix(uWaterDeep, uWaterShallow, smoothstep(10.0, 95.0, dist) * 0.55);
          bodyCol *= (1.0 - uRainFactor * 0.22);
          vec3 col = mix(bodyCol, skyRefl, clamp(0.14 + fresnel * 0.82, 0.0, 0.94));

          // Sun / moon specular shimmer path (vivid golden path at sunset)
          vec3 L = normalize(uSunDir);
          float rdl = max(dot(normalize(vec3(R.x, max(R.y, 0.015), R.z)), L), 0.0);
          float tightSpec = pow(rdl, 150.0) * 1.55;
          float broadSheen = pow(rdl, 22.0) * 0.26;
          vec3 glintCol = mix(uSunColor, vec3(0.78, 0.88, 1.0), uMoonFactor * 0.55);
          col += glintCol * (tightSpec + broadSheen) * uSunSpecStrength * (1.0 - uRainFactor * 0.82);

          // Opposite-shore vertical shimmering city light reflections (night, sunset, rainy evening)
          if (uCityLightStrength > 0.04) {
            // Project reflection stripes from the viewer's azimuth so columns run straight toward the camera
            float viewAz = atan(-V.x, -V.z);
            float distort = grad.x * 0.55 + grad.y * 0.25;
            float stripeA = pow(max(0.0, sin((viewAz + distort * 0.08) * 42.0)), 14.0);
            float stripeB = pow(max(0.0, sin((viewAz * 1.45 + 1.1 - distort * 0.11) * 31.0)), 16.0);
            float shoreFade = smoothstep(10.0, 36.0, dist) * (1.0 - smoothstep(108.0, 165.0, dist));
            float viewAlign = smoothstep(0.0, 0.4, fresnel);
            float waveMask = 0.45 + 0.55 * sin(dist * 0.9 - uTime * 2.6 + grad.x * 22.0);
            vec3 cityAmber = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.88, 0.62), stripeB);
            float cityRefl = (stripeA * 0.75 + stripeB * 0.6) * shoreFade * viewAlign * waveMask * uCityLightStrength;
            col += cityAmber * cityRefl * mix(0.82, 0.62, uRainFactor);
          }

          // Distant lightning sheen on water
          col += vec3(0.55, 0.68, 0.92) * (uLightning * 0.32 * fresnel);

          // Low morning mist blending softly across far water
          float mistBand = smoothstep(26.0, 118.0, dist) * uMistFactor;
          col = mix(col, mix(uHorizon, vec3(0.92, 0.88, 0.84), 0.38), mistBand * 0.45);

          // Atmospheric horizon blend
          float fogFactor = smoothstep(82.0, 215.0, dist);
          col = mix(col, uHorizon, fogFactor * 0.88);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const waterPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(360, 360, 1, 1)), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(-48, -1.45, -66);
  waterPlane.renderOrder = -5;
  group.add(waterPlane);

  // =========================================================================
  // 3) WATERFRONT TERRACE & TEMPERED GLASS BALUSTRADE JUST OUTSIDE WINDOWS
  // =========================================================================
  const terraceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3833,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const railMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.3,
      metalness: 0.82,
    }),
  );
  const railGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfe4f5,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.15,
      depthWrite: false,
    }),
  );

  // Left exterior terrace strip (x: -5.65..-4.2, z: -7.15..+4.6)
  const leftTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.45, 0.22, 11.75)), terraceMat);
  leftTerrace.position.set(-4.925, -0.17, -1.275);
  group.add(leftTerrace);

  // Back exterior terrace strip (x: -5.65..+4.3, z: -7.15..-5.8)
  const backTerrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.95, 0.22, 1.35)), terraceMat);
  backTerrace.position.set(-0.675, -0.17, -6.475);
  group.add(backTerrace);

  // Glass balustrade + slim dark aluminum handrail
  const leftRailGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.65, 0.88)), railGlassMat);
  leftRailGlass.rotation.y = Math.PI / 2;
  leftRailGlass.position.set(-5.61, 0.38, -1.32);
  leftRailGlass.renderOrder = 3;
  group.add(leftRailGlass);

  const backRailGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.88, 0.88)), railGlassMat);
  backRailGlass.position.set(-0.67, 0.38, -7.11);
  backRailGlass.renderOrder = 3;
  group.add(backRailGlass);

  const leftHandrail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.036, 11.75)), railMetalMat);
  leftHandrail.position.set(-5.61, 0.83, -1.275);
  group.add(leftHandrail);

  const backHandrail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.95, 0.036, 0.045)), railMetalMat);
  backHandrail.position.set(-0.675, 0.83, -7.11);
  group.add(backHandrail);

  const postGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.9, 0.034));
  for (let pz = -7.11; pz <= 4.55; pz += 1.94) {
    const post = new THREE.Mesh(postGeo, railMetalMat);
    post.position.set(-5.61, 0.38, pz);
    group.add(post);
  }
  for (let px = -3.65; px <= 4.25; px += 1.98) {
    const post = new THREE.Mesh(postGeo, railMetalMat);
    post.position.set(px, 0.38, -7.11);
    group.add(post);
  }

  // =========================================================================
  // 4) OPPOSITE SHORE HILLS (2 Layered Procedural Shoreline Ribbons)
  // =========================================================================
  const hillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: cur.hillTint.clone(),
      vertexColors: true,
      fog: true,
    }),
  );

  const buildHillRibbon = (
    radiusBase: number,
    heightScale: number,
    seed: number,
    darken: number,
  ): THREE.Mesh => {
    const segs = 72;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const colors = new Float32Array((segs + 1) * 2 * 3);
    const indices: number[] = [];

    // Wrap cleanly around left (-X) and rear (-Z) horizon seen from inside the room
    const startAng = Math.PI * 0.42; // slightly toward front-left
    const endAng = Math.PI * 1.56; // across -Z to rear-right
    const waterY = -1.6;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = THREE.MathUtils.lerp(startAng, endAng, t);
      const wave =
        Math.sin(t * Math.PI * 7.0 + seed) * 0.42 +
        Math.sin(t * Math.PI * 15.0 + seed * 1.7) * 0.25 +
        Math.cos(t * Math.PI * 25.0 + seed * 0.6) * 0.14;
      const edgeTaper = Math.sin(t * Math.PI);
      const ridgeH = Math.max(2.2, (5.8 + wave * 4.8) * heightScale * (0.45 + 0.55 * edgeTaper));
      const r = radiusBase + Math.sin(t * 9.0 + seed) * 7.0;
      const x = Math.sin(ang) * -r - 22;
      const z = Math.cos(ang) * r - 28;

      const idx0 = i * 6;
      positions[idx0] = x;
      positions[idx0 + 1] = waterY;
      positions[idx0 + 2] = z;

      positions[idx0 + 3] = x;
      positions[idx0 + 4] = waterY + ridgeH;
      positions[idx0 + 5] = z;

      const shadeB = 0.72 * darken;
      const shadeT = 1.0 * darken;
      colors[idx0] = shadeB;
      colors[idx0 + 1] = shadeB * 1.02;
      colors[idx0 + 2] = shadeB * 1.06;
      colors[idx0 + 3] = shadeT;
      colors[idx0 + 4] = shadeT * 1.01;
      colors[idx0 + 5] = shadeT * 1.04;

      if (i < segs) {
        const a = i * 2;
        const b = i * 2 + 1;
        const c = (i + 1) * 2;
        const d = (i + 1) * 2 + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, hillMat);
    mesh.renderOrder = -2;
    return mesh;
  };

  group.add(buildHillRibbon(112, 1.0, 0.8, 1.0));
  group.add(buildHillRibbon(132, 1.38, 2.4, 0.78));

  // =========================================================================
  // 5) INSTANCED SHORELINE YALIS / BUILDINGS + NON-FLICKERING CITY LIGHTS
  // =========================================================================
  const bldgCount = 156;
  const bldgGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const bldgMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: cur.buildingTint.clone(),
      fog: true,
    }),
  );
  const bldgInstanced = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);

  const dummy = new THREE.Object3D();
  const cObj = new THREE.Color();
  const bldgShades = [0xdcd4c8, 0xc7bfb2, 0xb8aca0, 0xa89f96, 0xdfd8cd];

  const lightCount = 920;
  const lightPositions = new Float32Array(lightCount * 3);
  const lightColors = new Float32Array(lightCount * 3);
  let lightCursor = 0;

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < bldgCount; i++) {
    const t = i / (bldgCount - 1);
    const ang = THREE.MathUtils.lerp(Math.PI * 0.45, Math.PI * 1.52, t);
    const tier = i % 3;
    const r = 102 + tier * 5.2 + (rand() - 0.5) * 3.5;
    const x = Math.sin(ang) * -r - 22;
    const z = Math.cos(ang) * r - 28;
    const w = 2.6 + rand() * 3.6;
    const d = 2.4 + rand() * 3.0;
    const h = (tier === 0 ? 1.8 : tier === 1 ? 2.8 : 3.4) + rand() * 2.4;
    const baseY = -1.55 + tier * 1.6 + rand() * 0.8;

    dummy.position.set(x, baseY + h * 0.5, z);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldgInstanced.setMatrixAt(i, dummy.matrix);
    cObj.setHex(bldgShades[i % bldgShades.length]);
    bldgInstanced.setColorAt(i, cObj);

    // Scatter steady warm window/street lights on and around each cluster
    const lightsForBldg = Math.min(6, Math.floor((lightCount - lightCursor) / Math.max(1, bldgCount - i)));
    for (let l = 0; l < lightsForBldg && lightCursor < lightCount; l++) {
      const lx = x + (rand() - 0.5) * w * 1.1;
      const ly = baseY + 0.4 + rand() * (h + 0.4);
      const lz = z + (rand() - 0.5) * d * 1.1;
      lightPositions[lightCursor * 3] = lx;
      lightPositions[lightCursor * 3 + 1] = ly;
      lightPositions[lightCursor * 3 + 2] = lz;

      const warmPick = rand();
      if (warmPick < 0.65) {
        cObj.setRGB(1.0, 0.82, 0.48); // warm amber apartment window
      } else if (warmPick < 0.9) {
        cObj.setRGB(1.0, 0.94, 0.78); // soft ivory lamp
      } else {
        cObj.setRGB(0.95, 0.65, 0.38); // warm sodium streetlamp
      }
      lightColors[lightCursor * 3] = cObj.r;
      lightColors[lightCursor * 3 + 1] = cObj.g;
      lightColors[lightCursor * 3 + 2] = cObj.b;
      lightCursor++;
    }
  }
  bldgInstanced.instanceMatrix.needsUpdate = true;
  if (bldgInstanced.instanceColor) bldgInstanced.instanceColor.needsUpdate = true;
  bldgInstanced.computeBoundingSphere();
  group.add(bldgInstanced);

  // Waterfront promenade streetlamp chain along the opposite shore
  for (let i = lightCursor; i < lightCount; i++) {
    const t = (i - lightCursor) / Math.max(1, lightCount - lightCursor - 1);
    const ang = THREE.MathUtils.lerp(Math.PI * 0.46, Math.PI * 1.5, t);
    const r = 97.5 + (rand() - 0.5) * 1.2;
    lightPositions[i * 3] = Math.sin(ang) * -r - 22;
    lightPositions[i * 3 + 1] = -0.95 + rand() * 0.45;
    lightPositions[i * 3 + 2] = Math.cos(ang) * r - 28;
    lightColors[i * 3] = 1.0;
    lightColors[i * 3 + 1] = 0.78;
    lightColors[i * 3 + 2] = 0.42;
  }

  const glowSprite = trackTex(createSoftGlowSprite());
  const cityLightsGeo = trackGeo(new THREE.BufferGeometry());
  cityLightsGeo.setAttribute('position', new THREE.BufferAttribute(lightPositions, 3));
  cityLightsGeo.setAttribute('color', new THREE.BufferAttribute(lightColors, 3));

  const cityLightsMat = trackMat(
    new THREE.PointsMaterial({
      size: 1.55,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: cur.cityLightStrength,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      sizeAttenuation: true,
    }),
  );
  const cityLights = new THREE.Points(cityLightsGeo, cityLightsMat);
  cityLights.renderOrder = -1;
  group.add(cityLights);

  // =========================================================================
  // 6) SINGLE COHERENT SUSPENSION BRIDGE (Towers, Cables, Suspenders, LEDs)
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  const bridgeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x3b404c,
      fog: true,
    }),
  );
  const bridgeLedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdba85a,
      transparent: true,
      opacity: 0.36,
      fog: true,
    }),
  );

  // Span cleanly from back-left (-74, -56) across to center-back (+16, -94)
  const bStart = new THREE.Vector3(-82, -1.45, -52);
  const bEnd = new THREE.Vector3(24, -1.45, -96);
  const bDir = new THREE.Vector3().subVectors(bEnd, bStart);
  const bLen = bDir.length();
  const bMid = new THREE.Vector3().addVectors(bStart, bEnd).multiplyScalar(0.5);
  const bYaw = Math.atan2(bDir.x, bDir.z);

  bridgeGroup.position.set(bMid.x, 0, bMid.z);
  bridgeGroup.rotation.y = bYaw;

  const deckY = 3.65;
  const towerHalfSpan = bLen * 0.255; // ~29m from center
  const towerTopY = 12.6;

  // Bridge roadway deck
  const deckMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.48, bLen)), bridgeMat);
  deckMesh.position.set(0, deckY, 0);
  bridgeGroup.add(deckMesh);

  // Subtle spaced warm bridge deck streetlamps (avoids harsh continuous neon line across horizon)
  const deckLampCount = 34;
  const deckLampMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.11, 5, 4)),
    bridgeLedMat,
    deckLampCount,
  );
  const deckLampSpan = bLen * 0.78;
  for (let i = 0; i < deckLampCount; i++) {
    const z = THREE.MathUtils.lerp(-deckLampSpan * 0.5, deckLampSpan * 0.5, i / (deckLampCount - 1));
    dummy.position.set(0.84, deckY + 0.16, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    deckLampMesh.setMatrixAt(i, dummy.matrix);
  }
  deckLampMesh.instanceMatrix.needsUpdate = true;
  deckLampMesh.computeBoundingSphere();
  bridgeGroup.add(deckLampMesh);

  // Two H-pylon suspension towers + beacons
  const towerLegGeo = trackGeo(new THREE.BoxGeometry(0.42, towerTopY + 1.5, 0.56));
  const towerCrossGeo = trackGeo(new THREE.BoxGeometry(1.85, 0.42, 0.46));
  const beaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff5a3d,
      transparent: true,
      opacity: 0.9,
      fog: false,
    }),
  );
  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.18, 8, 6));

  for (const tz of [-towerHalfSpan, towerHalfSpan]) {
    for (const tx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(towerLegGeo, bridgeMat);
      leg.position.set(tx, (towerTopY - 1.45) * 0.5, tz);
      bridgeGroup.add(leg);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(tx, towerTopY + 0.2, tz);
      bridgeGroup.add(beacon);
    }
    for (const cy of [6.4, 9.6, towerTopY - 0.35]) {
      const cross = new THREE.Mesh(towerCrossGeo, bridgeMat);
      cross.position.set(0, cy, tz);
      bridgeGroup.add(cross);
    }
  }

  // Parabolic main suspension cables (left/right cable pairs) + vertical suspenders + LED necklace
  const mainCablePts = (sideX: number, z: number): number => {
    const az = Math.abs(z);
    if (az <= towerHalfSpan) {
      const u = z / towerHalfSpan; // -1..1
      return deckY + 0.75 + (towerTopY - (deckY + 0.75)) * (u * u);
    }
    const u = (az - towerHalfSpan) / (bLen * 0.5 - towerHalfSpan);
    return THREE.MathUtils.lerp(towerTopY, deckY + 0.15, Math.min(1, u * 0.92));
  };

  const suspenderVerts: number[] = [];
  const necklacePositions: THREE.Vector3[] = [];
  for (const sideX of [-0.72, 0.72]) {
    const curveSamples: THREE.Vector3[] = [];
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const z = THREE.MathUtils.lerp(-bLen * 0.48, bLen * 0.48, i / steps);
      const y = mainCablePts(sideX, z);
      const pt = new THREE.Vector3(sideX, y, z);
      curveSamples.push(pt);
      if (sideX > 0 && i % 2 === 1 && Math.abs(z) < bLen * 0.45) {
        necklacePositions.push(pt.clone());
      }
      if (i % 2 === 0 && Math.abs(z) < bLen * 0.44 && Math.abs(Math.abs(z) - towerHalfSpan) > 1.2) {
        suspenderVerts.push(sideX, y, z, sideX, deckY + 0.2, z);
      }
    }
    const curve = new THREE.CatmullRomCurve3(curveSamples);
    const cableMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 36, 0.085, 5, false)), bridgeMat);
    bridgeGroup.add(cableMesh);
  }

  const suspGeo = trackGeo(new THREE.BufferGeometry());
  suspGeo.setAttribute('position', new THREE.Float32BufferAttribute(suspenderVerts, 3));
  const suspLines = new THREE.LineSegments(
    suspGeo,
    trackMat(new THREE.LineBasicMaterial({ color: 0x454b58, transparent: true, opacity: 0.78 })),
  );
  bridgeGroup.add(suspLines);

  const necklaceMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.13, 6, 5)),
    bridgeLedMat,
    necklacePositions.length,
  );
  necklacePositions.forEach((pt, i) => {
    dummy.position.set(0, pt.y, pt.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    necklaceMesh.setMatrixAt(i, dummy.matrix);
  });
  necklaceMesh.instanceMatrix.needsUpdate = true;
  necklaceMesh.computeBoundingSphere();
  bridgeGroup.add(necklaceMesh);

  group.add(bridgeGroup);

  // =========================================================================
  // 7) PASSING BOGAZ VAPURU (Şehir Hatları Ferry + Cabin Lights + Wake)
  // =========================================================================
  const ferryGroup = new THREE.Group();
  ferryGroup.name = 'bosphorusFerry';

  const hullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.55, metalness: 0.18 }));
  const whiteCabinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6, metalness: 0.04 }));
  const funnelYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe3a835, roughness: 0.45 }));
  const ferryGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffdf99,
      transparent: true,
      opacity: 0.9,
    }),
  );

  // Classic two-deck Istanbul ferry (~10m visual scale at ~46m distance)
  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 1.0, 2.35)), hullMat);
  hull.position.set(0, 0.35, 0);
  ferryGroup.add(hull);

  const bow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.18, 2.3, 4)), hullMat);
  bow.rotation.set(0, Math.PI / 4, -Math.PI / 2);
  bow.scale.set(1, 1, 0.45);
  bow.position.set(6.2, 0.35, 0);
  ferryGroup.add(bow);

  const lowerDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.4, 0.95, 2.1)), whiteCabinMat);
  lowerDeck.position.set(-0.2, 1.28, 0);
  ferryGroup.add(lowerDeck);

  const upperDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.82, 1.82)), whiteCabinMat);
  upperDeck.position.set(-0.3, 2.14, 0);
  ferryGroup.add(upperDeck);

  const bridgeCabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.65, 1.5)), whiteCabinMat);
  bridgeCabin.position.set(2.3, 2.75, 0);
  ferryGroup.add(bridgeCabin);

  const funnel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 1.35, 10)), funnelYellowMat);
  funnel.position.set(-0.4, 3.12, 0);
  funnel.rotation.z = 0.14;
  ferryGroup.add(funnel);

  const funnelCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.29, 0.29, 0.25, 10)), hullMat);
  funnelCap.position.set(-0.48, 3.75, 0);
  funnelCap.rotation.z = 0.14;
  ferryGroup.add(funnelCap);

  // Warm illuminated passenger window strips on both sides
  const winStripLower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.2, 0.34, 2.14)), ferryGlowMat);
  winStripLower.position.set(-0.2, 1.32, 0);
  ferryGroup.add(winStripLower);

  const winStripUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.1, 0.3, 1.86)), ferryGlowMat);
  winStripUpper.position.set(-0.3, 2.15, 0);
  ferryGroup.add(winStripUpper);

  // Subtle stern foam wake
  const wakeTex = trackTex(createWakeTexture());
  const wakeMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: wakeTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const wakeMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14, 3.6)), wakeMat);
  wakeMesh.rotation.x = -Math.PI / 2;
  wakeMesh.position.set(-11.2, 0.04, 0);
  ferryGroup.add(wakeMesh);

  // Glides along a natural shipping lane visible through both panoramic windows
  const ferryStart = new THREE.Vector3(-82, -1.45, -24);
  const ferryEnd = new THREE.Vector3(38, -1.45, -56);
  const ferryDir = new THREE.Vector3().subVectors(ferryEnd, ferryStart);
  ferryGroup.rotation.y = -Math.atan2(ferryDir.z, ferryDir.x);
  group.add(ferryGroup);

  // =========================================================================
  // 8) TWO DISTANT COASTAL LIGHTHOUSES / BEACONS
  // =========================================================================
  const beaconTowerMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe8e2d8, fog: true }));
  const lighthouseGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.9,
      fog: false,
    }),
  );
  const lighthouseCoords: Array<[number, number]> = [
    [-78, -46],
    [42, -88],
  ];
  const lighthouseBeacons: THREE.Mesh[] = [];
  for (const [lx, lz] of lighthouseCoords) {
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.2, 8)), beaconTowerMat);
    tower.position.set(lx, -0.35, lz);
    group.add(tower);

    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 8, 6)), lighthouseGlowMat);
    bulb.position.set(lx, 0.85, lz);
    group.add(bulb);
    lighthouseBeacons.push(bulb);
  }

  let ferryProgress = 0.42; // starts visibly mid-channel on initial frame!

  const setQuality = (quality: GraphicsQuality, isSoftwareGl: boolean): void => {
    if (isSoftwareGl || quality === 'Düşük') {
      qualityTier = 0;
    } else if (quality === 'Orta' || quality === 'Otomatik') {
      qualityTier = 1;
    } else {
      qualityTier = 2;
    }
    skyUniforms.uQuality.value = qualityTier;
    waterUniforms.uQuality.value = qualityTier;
    wakeMesh.visible = qualityTier > 0;
  };

  const update = ({
    dt,
    elapsed,
    mood,
    raining,
    cityLightOverride,
    morningMist,
    cityReflection,
    sunShimmer,
    moonFactor,
    lightningFlash,
  }: BosphorusUpdateParams): void => {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    const target = PALETTES[mood] ?? PALETTES.sunset;
    const dampK = 2.6;
    const alpha = 1 - Math.exp(-dampK * safeDt);
    rainMix = THREE.MathUtils.damp(rainMix, raining ? 1 : 0, 2.2, safeDt);

    // Smoothly blend sky, horizon, water, and city lights toward target mood + overcast rain
    _tmpZenith.copy(target.zenith).lerp(RAIN_SKY_TINT, rainMix * 0.65);
    _tmpMid.copy(target.midSky).lerp(RAIN_SKY_TINT, rainMix * 0.72);
    _tmpHorizon.copy(target.horizon).lerp(RAIN_HORIZON_TINT, rainMix * 0.68);
    _tmpCloud.copy(target.cloudTint).lerp(RAIN_HORIZON_TINT, rainMix * 0.75);
    _tmpWaterDeep.copy(target.waterDeep).lerp(RAIN_WATER_TINT, rainMix * 0.6);
    _tmpWaterShallow.copy(target.waterShallow).lerp(RAIN_WATER_TINT, rainMix * 0.6);

    cur.zenith.lerp(_tmpZenith, alpha);
    cur.midSky.lerp(_tmpMid, alpha);
    cur.horizon.lerp(_tmpHorizon, alpha);
    cur.sunColor.lerp(target.sunColor, alpha);
    cur.cloudTint.lerp(_tmpCloud, alpha);
    cur.waterDeep.lerp(_tmpWaterDeep, alpha);
    cur.waterShallow.lerp(_tmpWaterShallow, alpha);
    cur.sunDir.lerp(target.sunDir, alpha).normalize();
    cur.hillTint.lerp(target.hillTint, alpha);
    cur.buildingTint.lerp(target.buildingTint, alpha);

    cur.sunGlowStrength = THREE.MathUtils.lerp(cur.sunGlowStrength, target.sunGlowStrength, alpha);
    cur.sunSpecStrength = THREE.MathUtils.lerp(cur.sunSpecStrength, target.sunSpecStrength, alpha);
    cur.nightFactor = THREE.MathUtils.lerp(cur.nightFactor, target.nightFactor, alpha);
    const cityTarget =
      typeof cityLightOverride === 'number' && Number.isFinite(cityLightOverride)
        ? THREE.MathUtils.clamp(cityLightOverride, 0, 1.4)
        : target.cityLightStrength;
    cur.cityLightStrength = THREE.MathUtils.lerp(cur.cityLightStrength, cityTarget, alpha);

    skyUniforms.uTime.value = elapsed;
    skyUniforms.uZenith.value.copy(cur.zenith);
    skyUniforms.uMidSky.value.copy(cur.midSky);
    skyUniforms.uHorizon.value.copy(cur.horizon);
    skyUniforms.uSunColor.value.copy(cur.sunColor);
    skyUniforms.uCloudTint.value.copy(cur.cloudTint);
    skyUniforms.uSunDir.value.copy(cur.sunDir);
    skyUniforms.uSunGlowStrength.value = cur.sunGlowStrength;
    skyUniforms.uNightFactor.value = cur.nightFactor;
    skyUniforms.uRainFactor.value = rainMix;
    const safeMist = typeof morningMist === 'number' && Number.isFinite(morningMist) ? THREE.MathUtils.clamp(morningMist, 0, 1) : 0;
    const safeMoon = typeof moonFactor === 'number' && Number.isFinite(moonFactor) ? THREE.MathUtils.clamp(moonFactor, 0, 1) : cur.nightFactor;
    const safeFlash = typeof lightningFlash === 'number' && Number.isFinite(lightningFlash) ? THREE.MathUtils.clamp(lightningFlash, 0, 1) : 0;
    skyUniforms.uMistFactor.value = THREE.MathUtils.lerp(skyUniforms.uMistFactor.value, safeMist, alpha);
    skyUniforms.uMoonFactor.value = THREE.MathUtils.lerp(skyUniforms.uMoonFactor.value, safeMoon, alpha);
    skyUniforms.uLightning.value = safeFlash;

    waterUniforms.uTime.value = elapsed;
    waterUniforms.uZenith.value.copy(cur.zenith);
    waterUniforms.uHorizon.value.copy(cur.horizon);
    waterUniforms.uSunColor.value.copy(cur.sunColor);
    waterUniforms.uSunDir.value.copy(cur.sunDir);
    waterUniforms.uWaterDeep.value.copy(cur.waterDeep);
    waterUniforms.uWaterShallow.value.copy(cur.waterShallow);
    const shimmerTarget =
      typeof sunShimmer === 'number' && Number.isFinite(sunShimmer)
        ? cur.sunSpecStrength * Math.max(0.1, sunShimmer)
        : cur.sunSpecStrength;
    waterUniforms.uSunSpecStrength.value = THREE.MathUtils.lerp(waterUniforms.uSunSpecStrength.value, shimmerTarget, alpha);
    waterUniforms.uRainFactor.value = rainMix;
    const cityReflTarget =
      typeof cityReflection === 'number' && Number.isFinite(cityReflection)
        ? THREE.MathUtils.clamp(cityReflection, 0, 1.2)
        : cur.cityLightStrength;
    waterUniforms.uCityLightStrength.value = THREE.MathUtils.lerp(waterUniforms.uCityLightStrength.value, cityReflTarget, alpha);
    waterUniforms.uMistFactor.value = skyUniforms.uMistFactor.value;
    waterUniforms.uMoonFactor.value = skyUniforms.uMoonFactor.value;
    waterUniforms.uLightning.value = safeFlash;

    // Smoothly wet exterior window terrace stone in rain
    const terraceWet = computeDeckWetnessProps(rainMix);
    terraceMat.roughness = terraceWet.roughness;
    terraceMat.metalness = 0.06 + rainMix * 0.14;

    hillMat.color.copy(cur.hillTint);
    bldgMat.color.copy(cur.buildingTint);
    const cityHdrGain = 1.0 + Math.max(0, cur.cityLightStrength - 0.35) * 0.95;
    cityLightsMat.color.setRGB(cityHdrGain, cityHdrGain, cityHdrGain);
    cityLightsMat.opacity = Math.max(0.03, cur.cityLightStrength);
    bridgeLedMat.opacity = THREE.MathUtils.clamp(0.1 + cur.cityLightStrength * 0.34, 0.08, 0.44);
    ferryGlowMat.opacity = THREE.MathUtils.clamp(0.28 + cur.cityLightStrength * 0.68, 0.25, 0.96);

    // Ferry glides continuously (gentle wave bob on medium/high quality)
    const speedFactor = qualityTier === 0 ? 0.0085 : 0.015;
    ferryProgress = (ferryProgress + safeDt * speedFactor) % 1;
    ferryGroup.position.lerpVectors(ferryStart, ferryEnd, ferryProgress);
    if (qualityTier > 0) {
      ferryGroup.position.y = -1.45 + Math.sin(elapsed * 1.45) * 0.04;
      ferryGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.012;
      wakeMat.opacity = 0.42 + Math.sin(elapsed * 2.4) * 0.08;
    }

    // Gentle distant lighthouse pulse
    const beaconPulse = 0.45 + 0.55 * Math.max(0, Math.sin(elapsed * 1.6));
    lighthouseGlowMat.opacity = THREE.MathUtils.clamp((0.25 + cur.cityLightStrength * 0.75) * beaconPulse, 0.1, 0.95);
    const bScale = 0.75 + 0.45 * beaconPulse;
    for (let i = 0; i < lighthouseBeacons.length; i++) {
      lighthouseBeacons[i].scale.setScalar(bScale);
    }
  };

  const ferryStateOut: FerryWorldState = {
    x: ferryStart.x,
    y: ferryStart.y,
    z: ferryStart.z,
    progress: ferryProgress,
    visibleFromPier: true,
  };

  const getFerryWorldState = (): FerryWorldState => {
    ferryStateOut.x = ferryGroup.position.x;
    ferryStateOut.y = ferryGroup.position.y;
    ferryStateOut.z = ferryGroup.position.z;
    ferryStateOut.progress = ferryProgress;
    // Pier looks across -X/-Z panoramic arc; ferry is clearly waveable along mid-channel
    ferryStateOut.visibleFromPier = ferryProgress >= 0.14 && ferryProgress <= 0.86;
    return ferryStateOut;
  };

  return {
    group,
    setQuality,
    update,
    getFerryWorldState,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
