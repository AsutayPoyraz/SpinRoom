import type { BosphorusMood } from './bosphorusView';
import type { WeatherMode } from './windowWeather';
import type { RoomLightingTheme } from './types';

export type AtmosphereTimeMode = 'auto' | 'sabah' | 'ogle' | 'gun_batimi' | 'gece';

export type AtmospherePresetId =
  | 'klasik_yali'
  | 'gun_batimi'
  | 'yagmurlu_aksam'
  | 'oled_turnuva';

export type RgbTuple = [number, number, number];

export interface AtmospherePresetMeta {
  id: AtmospherePresetId;
  label: string;
  hint: string;
  defaultTimeMode: AtmosphereTimeMode;
  rainSignal: boolean;
  mappedTheme: RoomLightingTheme;
  mappedWeather: WeatherMode;
}

export interface AtmosphereTimeModeMeta {
  id: AtmosphereTimeMode;
  label: string;
  /** Representative Istanbul local hour (0..24) when locked manually */
  hour: number | null;
}

export interface AtmosphereState {
  hour: number;
  exposure: number;
  envIntensity: number;
  bgColor: RgbTuple;
  fogColor: RgbTuple;
  fogDensityScale: number;
  hemiSky: RgbTuple;
  hemiGround: RgbTuple;
  hemiIntensity: number;
  sunPos: [number, number, number];
  sunColor: RgbTuple;
  sunIntensity: number;
  fillColor: RgbTuple;
  fillIntensity: number;
  rimColor: RgbTuple;
  rimIntensity: number;
  /** Recessed overhead table lights (pendant / downlights above table) */
  tableLampIntensity: number;
  tableLampColor: RgbTuple;
  /** Standing floor lamp in lounge corner (light + shade emissive) */
  floorLampIntensity: number;
  floorLampShadeEmissive: number;
  floorLampColor: RgbTuple;
  /** Decorative sideboard lamp emissive */
  sideboardLampEmissive: number;
  /** Panoramic window glass tint */
  windowTint: RgbTuple;
  /** Sun shaft overlay */
  shaftColor: RgbTuple;
  shaftOpacity: number;
  /** Floating dust motes */
  dustColor: RgbTuple;
  dustOpacity: number;
  /** Exterior Bosphorus city lights emissive strength (0..1+) */
  cityLightsEmissive: number;
  /** Minimum extra ball emissive floor so the ball stays clearly legible in dim presets */
  ballEmissiveFloorWhite: number;
  ballEmissiveFloorOrange: number;
  /** Ready flag for Faz 3 rain particle/audio integration */
  rainSignal: boolean;
  isNightLike: boolean;
  bosphorusMood: BosphorusMood;
}

export interface ResolveAtmosphereOptions {
  preset?: AtmospherePresetId;
  timeMode?: AtmosphereTimeMode;
  weatherMode?: WeatherMode;
  fallbackTheme?: RoomLightingTheme;
  date?: Date;
}

export const ATMOSPHERE_PRESETS: ReadonlyArray<AtmospherePresetMeta> = [
  {
    id: 'klasik_yali',
    label: 'Klasik Yalı',
    hint: 'Doğal gün ışığı ve sıcak ahşap tonları',
    defaultTimeMode: 'ogle',
    rainSignal: false,
    mappedTheme: 'afternoon',
    mappedWeather: 'clear',
  },
  {
    id: 'gun_batimi',
    label: 'Gün Batımı',
    hint: 'Alçak turuncu-pembe güneş, uzun sıcak gölgeler',
    defaultTimeMode: 'gun_batimi',
    rainSignal: false,
    mappedTheme: 'sunset',
    mappedWeather: 'sunset',
  },
  {
    id: 'yagmurlu_aksam',
    label: 'Yağmurlu Akşam',
    hint: 'Dışarıda soğuk lacivert, içeride sıcak loş lamba',
    defaultTimeMode: 'gece',
    rainSignal: true,
    mappedTheme: 'night',
    mappedWeather: 'rain',
  },
  {
    id: 'oled_turnuva',
    label: 'OLED Turnuva',
    hint: 'Karanlık ambiyans, masa ve topta yüksek kontrast',
    defaultTimeMode: 'gece',
    rainSignal: false,
    mappedTheme: 'night',
    mappedWeather: 'night',
  },
];

export const ATMOSPHERE_TIME_MODES: ReadonlyArray<AtmosphereTimeModeMeta> = [
  { id: 'auto', label: 'Oto (İstanbul)', hour: null },
  { id: 'sabah', label: 'Sabah', hour: 7.5 },
  { id: 'ogle', label: 'Öğle', hour: 13.0 },
  { id: 'gun_batimi', label: 'Gün Batımı', hour: 18.8 },
  { id: 'gece', label: 'Gece', hour: 22.5 },
];

export function sanitizeAtmospherePreset(val: unknown): AtmospherePresetId | undefined {
  if (
    val === 'klasik_yali' ||
    val === 'gun_batimi' ||
    val === 'yagmurlu_aksam' ||
    val === 'oled_turnuva'
  ) {
    return val;
  }
  return undefined;
}

export function sanitizeAtmosphereTimeMode(val: unknown): AtmosphereTimeMode | undefined {
  if (
    val === 'auto' ||
    val === 'sabah' ||
    val === 'ogle' ||
    val === 'gun_batimi' ||
    val === 'gece'
  ) {
    return val;
  }
  return undefined;
}

function hex(v: number): RgbTuple {
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

export function rgbToHex(rgb: RgbTuple): number {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * 255)));
  return (r << 16) | (g << 8) | b;
}

function copyRgb(dst: RgbTuple, src: RgbTuple): void {
  dst[0] = src[0];
  dst[1] = src[1];
  dst[2] = src[2];
}

function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(dst: RgbTuple, a: RgbTuple, b: RgbTuple, t: number): void {
  dst[0] = a[0] + (b[0] - a[0]) * t;
  dst[1] = a[1] + (b[1] - a[1]) * t;
  dst[2] = a[2] + (b[2] - a[2]) * t;
}

function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Returns local Istanbul decimal hour in [0, 24).
 * Falls back safely to UTC+3 if Intl timezone formatting is unavailable.
 */
export function getIstanbulDecimalHour(date: Date = new Date()): number {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return 13.0;
  }
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '13');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? '0');
    const h = hRaw === 24 ? 0 : hRaw;
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      return ((h + m / 60 + s / 3600) % 24 + 24) % 24;
    }
  } catch {
    // Fallback to fixed UTC+3 (Istanbul has permanent UTC+3)
  }
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return (utcHours + 3) % 24;
}

interface TimeKeyframe extends AtmosphereState {
  hour: number;
}

function makeKf(cfg: {
  hour: number;
  exposure: number;
  envIntensity: number;
  bgHex: number;
  fogHex: number;
  fogDensityScale: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunPos: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  tableLampIntensity: number;
  tableLampColor: number;
  floorLampIntensity: number;
  floorLampShadeEmissive: number;
  floorLampColor: number;
  sideboardLampEmissive: number;
  windowTint: number;
  shaftColor: number;
  shaftOpacity: number;
  dustColor: number;
  dustOpacity: number;
  cityLightsEmissive: number;
  ballEmissiveFloorWhite: number;
  ballEmissiveFloorOrange: number;
  rainSignal: boolean;
  isNightLike: boolean;
  bosphorusMood: BosphorusMood;
}): TimeKeyframe {
  return {
    hour: cfg.hour,
    exposure: cfg.exposure,
    envIntensity: cfg.envIntensity,
    bgColor: hex(cfg.bgHex),
    fogColor: hex(cfg.fogHex),
    fogDensityScale: cfg.fogDensityScale,
    hemiSky: hex(cfg.hemiSky),
    hemiGround: hex(cfg.hemiGround),
    hemiIntensity: cfg.hemiIntensity,
    sunPos: [cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]],
    sunColor: hex(cfg.sunColor),
    sunIntensity: cfg.sunIntensity,
    fillColor: hex(cfg.fillColor),
    fillIntensity: cfg.fillIntensity,
    rimColor: hex(cfg.rimColor),
    rimIntensity: cfg.rimIntensity,
    tableLampIntensity: cfg.tableLampIntensity,
    tableLampColor: hex(cfg.tableLampColor),
    floorLampIntensity: cfg.floorLampIntensity,
    floorLampShadeEmissive: cfg.floorLampShadeEmissive,
    floorLampColor: hex(cfg.floorLampColor),
    sideboardLampEmissive: cfg.sideboardLampEmissive,
    windowTint: hex(cfg.windowTint),
    shaftColor: hex(cfg.shaftColor),
    shaftOpacity: cfg.shaftOpacity,
    dustColor: hex(cfg.dustColor),
    dustOpacity: cfg.dustOpacity,
    cityLightsEmissive: cfg.cityLightsEmissive,
    ballEmissiveFloorWhite: cfg.ballEmissiveFloorWhite,
    ballEmissiveFloorOrange: cfg.ballEmissiveFloorOrange,
    rainSignal: cfg.rainSignal,
    isNightLike: cfg.isNightLike,
    bosphorusMood: cfg.bosphorusMood,
  };
}

const NIGHT_KF = {
  exposure: 1.14,
  envIntensity: 0.42,
  bgHex: 0x161f33,
  fogHex: 0x1d2b45,
  fogDensityScale: 1.12,
  hemiSky: 0x4c6696,
  hemiGround: 0x2d231b,
  hemiIntensity: 0.56,
  sunPos: [-5.6, 3.6, 1.1] as [number, number, number],
  sunColor: 0x84a8de,
  sunIntensity: 1.0,
  fillColor: 0xffd194,
  fillIntensity: 0.55,
  rimColor: 0xffc67d,
  rimIntensity: 0.72,
  tableLampIntensity: 2.2,
  tableLampColor: 0xffe2ad,
  floorLampIntensity: 2.6,
  floorLampShadeEmissive: 0.58,
  floorLampColor: 0xffbe66,
  sideboardLampEmissive: 0.65,
  windowTint: 0x2a3a5c,
  shaftColor: 0x6f8ec9,
  shaftOpacity: 0.018,
  dustColor: 0xbdd1f2,
  dustOpacity: 0.08,
  cityLightsEmissive: 1.0,
  ballEmissiveFloorWhite: 0.2,
  ballEmissiveFloorOrange: 0.38,
  rainSignal: false,
  isNightLike: true,
  bosphorusMood: 'night' as BosphorusMood,
};

const DAWN_KF = {
  exposure: 1.02,
  envIntensity: 0.56,
  bgHex: 0x6e5f6b,
  fogHex: 0xc29584,
  fogDensityScale: 1.04,
  hemiSky: 0xc4b8cf,
  hemiGround: 0x5c4232,
  hemiIntensity: 0.66,
  sunPos: [-6.4, 2.35, 1.8] as [number, number, number],
  sunColor: 0xffcfa1,
  sunIntensity: 1.95,
  fillColor: 0x9fb8db,
  fillIntensity: 0.4,
  rimColor: 0xffd7b0,
  rimIntensity: 0.56,
  tableLampIntensity: 1.25,
  tableLampColor: 0xffdca6,
  floorLampIntensity: 1.5,
  floorLampShadeEmissive: 0.4,
  floorLampColor: 0xffbe6c,
  sideboardLampEmissive: 0.45,
  windowTint: 0xffceb0,
  shaftColor: 0xffc794,
  shaftOpacity: 0.044,
  dustColor: 0xffe8c8,
  dustOpacity: 0.15,
  cityLightsEmissive: 0.45,
  ballEmissiveFloorWhite: 0.1,
  ballEmissiveFloorOrange: 0.2,
  rainSignal: false,
  isNightLike: false,
  bosphorusMood: 'dawn' as BosphorusMood,
};

const DAY_KF = {
  exposure: 1.01,
  envIntensity: 0.58,
  bgHex: 0x9b8f80,
  fogHex: 0x9b8f80,
  fogDensityScale: 0.96,
  hemiSky: 0xdce6f2,
  hemiGround: 0x735234,
  hemiIntensity: 0.74,
  sunPos: [-5.8, 4.35, 1.35] as [number, number, number],
  sunColor: 0xffe6c2,
  sunIntensity: 2.55,
  fillColor: 0xc2d5ea,
  fillIntensity: 0.36,
  rimColor: 0xffebd0,
  rimIntensity: 0.55,
  tableLampIntensity: 0.58,
  tableLampColor: 0xffe8c4,
  floorLampIntensity: 0.45,
  floorLampShadeEmissive: 0.22,
  floorLampColor: 0xffcf88,
  sideboardLampEmissive: 0.2,
  windowTint: 0xffffff,
  shaftColor: 0xffebc2,
  shaftOpacity: 0.056,
  dustColor: 0xfff3d4,
  dustOpacity: 0.16,
  cityLightsEmissive: 0.04,
  ballEmissiveFloorWhite: 0.06,
  ballEmissiveFloorOrange: 0.14,
  rainSignal: false,
  isNightLike: false,
  bosphorusMood: 'afternoon' as BosphorusMood,
};

const SUNSET_KF = {
  exposure: 1.03,
  envIntensity: 0.66,
  bgHex: 0x8b6756,
  fogHex: 0xd99e75,
  fogDensityScale: 1.06,
  hemiSky: 0xf4c49c,
  hemiGround: 0x593a27,
  hemiIntensity: 0.72,
  sunPos: [-6.8, 2.25, 1.5] as [number, number, number],
  sunColor: 0xff9f68,
  sunIntensity: 2.65,
  fillColor: 0xa1b2db,
  fillIntensity: 0.42,
  rimColor: 0xffae82,
  rimIntensity: 0.78,
  tableLampIntensity: 1.38,
  tableLampColor: 0xffd59c,
  floorLampIntensity: 1.9,
  floorLampShadeEmissive: 0.48,
  floorLampColor: 0xffb35c,
  sideboardLampEmissive: 0.52,
  windowTint: 0xffb485,
  shaftColor: 0xff9b54,
  shaftOpacity: 0.052,
  dustColor: 0xffcf94,
  dustOpacity: 0.17,
  cityLightsEmissive: 0.78,
  ballEmissiveFloorWhite: 0.1,
  ballEmissiveFloorOrange: 0.22,
  rainSignal: false,
  isNightLike: false,
  bosphorusMood: 'sunset' as BosphorusMood,
};
const SUNSET_SUN_RGB = hex(SUNSET_KF.sunColor);
const SUNSET_RIM_RGB = hex(SUNSET_KF.rimColor);

const CYCLE_KEYFRAMES: ReadonlyArray<TimeKeyframe> = [
  makeKf({ hour: 0, ...NIGHT_KF }),
  makeKf({ hour: 5.0, ...NIGHT_KF }),
  makeKf({ hour: 6.5, ...DAWN_KF }),
  makeKf({ hour: 8.5, ...DAY_KF, exposure: 1.02, sunPos: [-6.1, 3.6, 1.5], sunColor: 0xffdfba, tableLampIntensity: 0.85, floorLampIntensity: 0.85, floorLampShadeEmissive: 0.28, cityLightsEmissive: 0.14 }),
  makeKf({ hour: 13.0, ...DAY_KF }),
  makeKf({ hour: 16.5, ...DAY_KF, sunPos: [-6.3, 3.35, 1.4], sunColor: 0xffd4a2, tableLampIntensity: 0.9, floorLampIntensity: 1.0, floorLampShadeEmissive: 0.34, cityLightsEmissive: 0.22 }),
  makeKf({ hour: 18.8, ...SUNSET_KF }),
  makeKf({ hour: 20.4, ...NIGHT_KF, bgHex: 0x202840, fogHex: 0x3b354b, hemiSky: 0x62739e, sunColor: 0xb08fb5, sunIntensity: 1.15, tableLampIntensity: 1.65, floorLampIntensity: 2.3, floorLampShadeEmissive: 0.52, cityLightsEmissive: 0.94, bosphorusMood: 'night' }),
  makeKf({ hour: 24.0, ...NIGHT_KF }),
];

const PRESET_RAINY_EVENING: AtmosphereState = makeKf({
  hour: 21.5,
  exposure: 1.12,
  envIntensity: 0.38,
  bgHex: 0x162233,
  fogHex: 0x1f3047,
  fogDensityScale: 1.24,
  hemiSky: 0x455f80,
  hemiGround: 0x2d241c,
  hemiIntensity: 0.5,
  sunPos: [-5.9, 3.4, 1.2],
  sunColor: 0x7694b8,
  sunIntensity: 0.78,
  fillColor: 0x6d8aa8,
  fillIntensity: 0.36,
  rimColor: 0xffcf88,
  rimIntensity: 0.64,
  tableLampIntensity: 2.55,
  tableLampColor: 0xffd993,
  floorLampIntensity: 2.8,
  floorLampShadeEmissive: 0.62,
  floorLampColor: 0xffc063,
  sideboardLampEmissive: 0.72,
  windowTint: 0x5c7594,
  shaftColor: 0x6b87a8,
  shaftOpacity: 0.012,
  dustColor: 0x9fb8d4,
  dustOpacity: 0.08,
  cityLightsEmissive: 0.96,
  ballEmissiveFloorWhite: 0.24,
  ballEmissiveFloorOrange: 0.42,
  rainSignal: true,
  isNightLike: true,
  bosphorusMood: 'night',
});

const PRESET_OLED_TOURNAMENT: AtmosphereState = makeKf({
  hour: 23.0,
  exposure: 1.1,
  envIntensity: 0.28,
  bgHex: 0x090d16,
  fogHex: 0x0b111d,
  fogDensityScale: 1.38,
  hemiSky: 0x22304a,
  hemiGround: 0x12151e,
  hemiIntensity: 0.26,
  sunPos: [-0.8, 5.2, 0.55],
  sunColor: 0xf4f8ff,
  sunIntensity: 2.75,
  fillColor: 0x4b6a94,
  fillIntensity: 0.22,
  rimColor: 0x9bc4ff,
  rimIntensity: 0.88,
  tableLampIntensity: 3.1,
  tableLampColor: 0xfff5e4,
  floorLampIntensity: 0.95,
  floorLampShadeEmissive: 0.35,
  floorLampColor: 0x9ec0f5,
  sideboardLampEmissive: 0.32,
  windowTint: 0x111a2b,
  shaftColor: 0x5e7fa8,
  shaftOpacity: 0.0,
  dustColor: 0xcde0ff,
  dustOpacity: 0.06,
  cityLightsEmissive: 0.85,
  ballEmissiveFloorWhite: 0.36,
  ballEmissiveFloorOrange: 0.52,
  rainSignal: false,
  isNightLike: true,
  bosphorusMood: 'night',
});

export function createAtmosphereState(): AtmosphereState {
  return makeKf({ hour: 13.0, ...DAY_KF });
}

export function copyAtmosphereState(dst: AtmosphereState, src: AtmosphereState): AtmosphereState {
  dst.hour = src.hour;
  dst.exposure = src.exposure;
  dst.envIntensity = src.envIntensity;
  copyRgb(dst.bgColor, src.bgColor);
  copyRgb(dst.fogColor, src.fogColor);
  dst.fogDensityScale = src.fogDensityScale;
  copyRgb(dst.hemiSky, src.hemiSky);
  copyRgb(dst.hemiGround, src.hemiGround);
  dst.hemiIntensity = src.hemiIntensity;
  dst.sunPos[0] = src.sunPos[0];
  dst.sunPos[1] = src.sunPos[1];
  dst.sunPos[2] = src.sunPos[2];
  copyRgb(dst.sunColor, src.sunColor);
  dst.sunIntensity = src.sunIntensity;
  copyRgb(dst.fillColor, src.fillColor);
  dst.fillIntensity = src.fillIntensity;
  copyRgb(dst.rimColor, src.rimColor);
  dst.rimIntensity = src.rimIntensity;
  dst.tableLampIntensity = src.tableLampIntensity;
  copyRgb(dst.tableLampColor, src.tableLampColor);
  dst.floorLampIntensity = src.floorLampIntensity;
  dst.floorLampShadeEmissive = src.floorLampShadeEmissive;
  copyRgb(dst.floorLampColor, src.floorLampColor);
  dst.sideboardLampEmissive = src.sideboardLampEmissive;
  copyRgb(dst.windowTint, src.windowTint);
  copyRgb(dst.shaftColor, src.shaftColor);
  dst.shaftOpacity = src.shaftOpacity;
  copyRgb(dst.dustColor, src.dustColor);
  dst.dustOpacity = src.dustOpacity;
  dst.cityLightsEmissive = src.cityLightsEmissive;
  dst.ballEmissiveFloorWhite = src.ballEmissiveFloorWhite;
  dst.ballEmissiveFloorOrange = src.ballEmissiveFloorOrange;
  dst.rainSignal = src.rainSignal;
  dst.isNightLike = src.isNightLike;
  dst.bosphorusMood = src.bosphorusMood;
  return dst;
}

function interpolateKeyframes(out: AtmosphereState, rawHour: number): void {
  const h = ((rawHour % 24) + 24) % 24;
  let a = CYCLE_KEYFRAMES[0];
  let b = CYCLE_KEYFRAMES[CYCLE_KEYFRAMES.length - 1];
  for (let i = 0; i < CYCLE_KEYFRAMES.length - 1; i++) {
    if (h >= CYCLE_KEYFRAMES[i].hour && h <= CYCLE_KEYFRAMES[i + 1].hour) {
      a = CYCLE_KEYFRAMES[i];
      b = CYCLE_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(1e-4, b.hour - a.hour);
  const t = smoothstep01((h - a.hour) / span);

  out.hour = h;
  out.exposure = lerpScalar(a.exposure, b.exposure, t);
  out.envIntensity = lerpScalar(a.envIntensity, b.envIntensity, t);
  lerpRgb(out.bgColor, a.bgColor, b.bgColor, t);
  lerpRgb(out.fogColor, a.fogColor, b.fogColor, t);
  out.fogDensityScale = lerpScalar(a.fogDensityScale, b.fogDensityScale, t);
  lerpRgb(out.hemiSky, a.hemiSky, b.hemiSky, t);
  lerpRgb(out.hemiGround, a.hemiGround, b.hemiGround, t);
  out.hemiIntensity = lerpScalar(a.hemiIntensity, b.hemiIntensity, t);
  out.sunPos[0] = lerpScalar(a.sunPos[0], b.sunPos[0], t);
  out.sunPos[1] = lerpScalar(a.sunPos[1], b.sunPos[1], t);
  out.sunPos[2] = lerpScalar(a.sunPos[2], b.sunPos[2], t);
  lerpRgb(out.sunColor, a.sunColor, b.sunColor, t);
  out.sunIntensity = lerpScalar(a.sunIntensity, b.sunIntensity, t);
  lerpRgb(out.fillColor, a.fillColor, b.fillColor, t);
  out.fillIntensity = lerpScalar(a.fillIntensity, b.fillIntensity, t);
  lerpRgb(out.rimColor, a.rimColor, b.rimColor, t);
  out.rimIntensity = lerpScalar(a.rimIntensity, b.rimIntensity, t);
  out.tableLampIntensity = lerpScalar(a.tableLampIntensity, b.tableLampIntensity, t);
  lerpRgb(out.tableLampColor, a.tableLampColor, b.tableLampColor, t);
  out.floorLampIntensity = lerpScalar(a.floorLampIntensity, b.floorLampIntensity, t);
  out.floorLampShadeEmissive = lerpScalar(a.floorLampShadeEmissive, b.floorLampShadeEmissive, t);
  lerpRgb(out.floorLampColor, a.floorLampColor, b.floorLampColor, t);
  out.sideboardLampEmissive = lerpScalar(a.sideboardLampEmissive, b.sideboardLampEmissive, t);
  lerpRgb(out.windowTint, a.windowTint, b.windowTint, t);
  lerpRgb(out.shaftColor, a.shaftColor, b.shaftColor, t);
  out.shaftOpacity = lerpScalar(a.shaftOpacity, b.shaftOpacity, t);
  lerpRgb(out.dustColor, a.dustColor, b.dustColor, t);
  out.dustOpacity = lerpScalar(a.dustOpacity, b.dustOpacity, t);
  out.cityLightsEmissive = lerpScalar(a.cityLightsEmissive, b.cityLightsEmissive, t);
  out.ballEmissiveFloorWhite = lerpScalar(a.ballEmissiveFloorWhite, b.ballEmissiveFloorWhite, t);
  out.ballEmissiveFloorOrange = lerpScalar(a.ballEmissiveFloorOrange, b.ballEmissiveFloorOrange, t);
  out.rainSignal = false;
  out.isNightLike = h < 5.75 || h >= 19.9;
  if (h >= 5.25 && h < 7.25) {
    out.bosphorusMood = 'dawn';
  } else if (h >= 7.25 && h < 17.5) {
    out.bosphorusMood = 'afternoon';
  } else if (h >= 17.5 && h < 20.0) {
    out.bosphorusMood = 'sunset';
  } else {
    out.bosphorusMood = 'night';
  }
}

function resolveEffectiveHour(
  preset: AtmospherePresetId,
  timeMode: AtmosphereTimeMode,
  date: Date,
): number {
  if (timeMode === 'auto') {
    return getIstanbulDecimalHour(date);
  }
  if (timeMode === 'sabah') return 7.5;
  if (timeMode === 'ogle') return 13.0;
  if (timeMode === 'gun_batimi') return 18.8;
  if (timeMode === 'gece') return 22.5;
  return preset === 'gun_batimi' ? 18.8 : preset === 'klasik_yali' ? 13.0 : 22.5;
}

const RAIN_WINDOW_TINT = hex(0x6e859e);
const RAIN_SKY_TINT = hex(0x526982);
const RAIN_FOG_TINT = hex(0x3a4d63);

/**
 * Pure single-source atmosphere resolver.
 * Writes into optional `out` object to avoid per-frame allocations.
 */
export function resolveAtmosphereState(
  options: ResolveAtmosphereOptions = {},
  out: AtmosphereState = createAtmosphereState(),
): AtmosphereState {
  const safePreset = sanitizeAtmospherePreset(options.preset);
  const safeTime = sanitizeAtmosphereTimeMode(options.timeMode);
  const weather = options.weatherMode;
  const fallbackTheme = options.fallbackTheme ?? 'sunset';
  const date = options.date ?? new Date();

  let effectivePreset: AtmospherePresetId;
  if (safePreset) {
    effectivePreset = safePreset;
  } else if (weather === 'rain') {
    effectivePreset = 'yagmurlu_aksam';
  } else if (weather === 'night' || fallbackTheme === 'night') {
    effectivePreset = 'klasik_yali';
  } else if (weather === 'sunset' || fallbackTheme === 'sunset') {
    effectivePreset = 'gun_batimi';
  } else {
    effectivePreset = 'klasik_yali';
  }

  let effectiveTime: AtmosphereTimeMode;
  if (safeTime) {
    effectiveTime = safeTime;
  } else if (weather === 'auto') {
    effectiveTime = 'auto';
  } else if (weather === 'dawn') {
    effectiveTime = 'sabah';
  } else if (weather === 'clear') {
    effectiveTime = 'ogle';
  } else if (weather === 'sunset') {
    effectiveTime = 'gun_batimi';
  } else if (weather === 'night' || weather === 'rain') {
    effectiveTime = 'gece';
  } else if (fallbackTheme === 'afternoon') {
    effectiveTime = 'ogle';
  } else if (fallbackTheme === 'night') {
    effectiveTime = 'gece';
  } else {
    effectiveTime = 'gun_batimi';
  }

  if (effectivePreset === 'oled_turnuva') {
    copyAtmosphereState(out, PRESET_OLED_TOURNAMENT);
    out.hour = resolveEffectiveHour(effectivePreset, effectiveTime, date);
    out.rainSignal = false;
    return out;
  }

  if (effectivePreset === 'yagmurlu_aksam') {
    copyAtmosphereState(out, PRESET_RAINY_EVENING);
    const h = resolveEffectiveHour(effectivePreset, effectiveTime, date);
    out.hour = h;
    out.rainSignal = true;
    // Allow daylight rain subtly if user explicitly picks Sabah/Öğle with yagmurlu_aksam
    if (effectiveTime === 'sabah' || effectiveTime === 'ogle') {
      out.sunIntensity = 1.15;
      out.hemiIntensity = 0.62;
      out.envIntensity = 0.44;
      out.tableLampIntensity = 1.75;
      out.floorLampIntensity = 3.2;
      out.floorLampShadeEmissive = 1.5;
      out.cityLightsEmissive = 0.42;
      out.isNightLike = false;
      out.bosphorusMood = 'afternoon';
    }
    return out;
  }

  // klasik_yali or gun_batimi: use continuous cycle keyframes
  const targetHour =
    effectivePreset === 'gun_batimi' && !safeTime ? 18.8 : resolveEffectiveHour(effectivePreset, effectiveTime, date);
  interpolateKeyframes(out, targetHour);

  if (effectivePreset === 'gun_batimi') {
    // Give warm low-angle orange-pink rim & subtle furniture glow even if user tweaks time
    lerpRgb(out.sunColor, out.sunColor, SUNSET_SUN_RGB, 0.55);
    lerpRgb(out.rimColor, out.rimColor, SUNSET_RIM_RGB, 0.65);
    out.rimIntensity = Math.max(out.rimIntensity, 0.72);
    out.sunPos[1] = Math.min(out.sunPos[1], 2.45);
    out.sunIntensity = Math.max(out.sunIntensity, 2.25);
    out.floorLampIntensity = Math.max(out.floorLampIntensity, 3.2);
    out.floorLampShadeEmissive = Math.max(out.floorLampShadeEmissive, 1.45);
    out.cityLightsEmissive = Math.max(out.cityLightsEmissive, 0.7);
    if (out.bosphorusMood === 'afternoon') {
      out.bosphorusMood = 'sunset';
    }
  } else if (effectivePreset === 'klasik_yali') {
    // Slightly warmer wood-friendly interior feel on bright daylight
    if (!out.isNightLike) {
      out.sunIntensity = lerpScalar(out.sunIntensity, 2.6, 0.25);
      out.hemiIntensity = lerpScalar(out.hemiIntensity, 0.75, 0.25);
    }
  }

  // If legacy rain weather is active under klasik_yali/gun_batimi, tint softly & raise rainSignal
  if (weather === 'rain') {
    out.rainSignal = true;
    lerpRgb(out.windowTint, out.windowTint, RAIN_WINDOW_TINT, 0.65);
    lerpRgb(out.hemiSky, out.hemiSky, RAIN_SKY_TINT, 0.5);
    lerpRgb(out.fogColor, out.fogColor, RAIN_FOG_TINT, 0.5);
    out.sunIntensity *= 0.68;
    out.tableLampIntensity = Math.max(out.tableLampIntensity, 1.85);
    out.floorLampIntensity = Math.max(out.floorLampIntensity, 4.2);
    out.floorLampShadeEmissive = Math.max(out.floorLampShadeEmissive, 1.8);
    out.cityLightsEmissive = Math.max(out.cityLightsEmissive, 0.55);
  }

  return out;
}

function dampVal(cur: number, target: number, alpha: number): number {
  return cur + (target - cur) * alpha;
}

function dampRgb(cur: RgbTuple, target: RgbTuple, alpha: number): number {
  const dr = Math.abs(target[0] - cur[0]);
  const dg = Math.abs(target[1] - cur[1]);
  const db = Math.abs(target[2] - cur[2]);
  cur[0] += (target[0] - cur[0]) * alpha;
  cur[1] += (target[1] - cur[1]) * alpha;
  cur[2] += (target[2] - cur[2]) * alpha;
  return Math.max(dr, dg, db);
}

/**
 * Exponentially damps `current` toward `target` in place (zero allocations).
 * Returns true if any channel changed noticeably.
 */
export function dampAtmosphereState(
  current: AtmosphereState,
  target: AtmosphereState,
  dt: number,
  speed = 3.0,
): boolean {
  const safeDt = Math.min(0.1, Math.max(0, dt));
  const alpha = 1 - Math.exp(-speed * safeDt);
  let maxDelta = 0;
  const track = (cur: number, tgt: number) => {
    const d = Math.abs(tgt - cur);
    if (d > maxDelta) maxDelta = d;
    return dampVal(cur, tgt, alpha);
  };

  current.exposure = track(current.exposure, target.exposure);
  current.envIntensity = track(current.envIntensity, target.envIntensity);
  maxDelta = Math.max(maxDelta, dampRgb(current.bgColor, target.bgColor, alpha));
  maxDelta = Math.max(maxDelta, dampRgb(current.fogColor, target.fogColor, alpha));
  current.fogDensityScale = track(current.fogDensityScale, target.fogDensityScale);
  maxDelta = Math.max(maxDelta, dampRgb(current.hemiSky, target.hemiSky, alpha));
  maxDelta = Math.max(maxDelta, dampRgb(current.hemiGround, target.hemiGround, alpha));
  current.hemiIntensity = track(current.hemiIntensity, target.hemiIntensity);
  current.sunPos[0] = track(current.sunPos[0], target.sunPos[0]);
  current.sunPos[1] = track(current.sunPos[1], target.sunPos[1]);
  current.sunPos[2] = track(current.sunPos[2], target.sunPos[2]);
  maxDelta = Math.max(maxDelta, dampRgb(current.sunColor, target.sunColor, alpha));
  current.sunIntensity = track(current.sunIntensity, target.sunIntensity);
  maxDelta = Math.max(maxDelta, dampRgb(current.fillColor, target.fillColor, alpha));
  current.fillIntensity = track(current.fillIntensity, target.fillIntensity);
  maxDelta = Math.max(maxDelta, dampRgb(current.rimColor, target.rimColor, alpha));
  current.rimIntensity = track(current.rimIntensity, target.rimIntensity);
  current.tableLampIntensity = track(current.tableLampIntensity, target.tableLampIntensity);
  maxDelta = Math.max(maxDelta, dampRgb(current.tableLampColor, target.tableLampColor, alpha));
  current.floorLampIntensity = track(current.floorLampIntensity, target.floorLampIntensity);
  current.floorLampShadeEmissive = track(current.floorLampShadeEmissive, target.floorLampShadeEmissive);
  maxDelta = Math.max(maxDelta, dampRgb(current.floorLampColor, target.floorLampColor, alpha));
  current.sideboardLampEmissive = track(current.sideboardLampEmissive, target.sideboardLampEmissive);
  maxDelta = Math.max(maxDelta, dampRgb(current.windowTint, target.windowTint, alpha));
  maxDelta = Math.max(maxDelta, dampRgb(current.shaftColor, target.shaftColor, alpha));
  current.shaftOpacity = track(current.shaftOpacity, target.shaftOpacity);
  maxDelta = Math.max(maxDelta, dampRgb(current.dustColor, target.dustColor, alpha));
  current.dustOpacity = track(current.dustOpacity, target.dustOpacity);
  current.cityLightsEmissive = track(current.cityLightsEmissive, target.cityLightsEmissive);
  current.ballEmissiveFloorWhite = track(current.ballEmissiveFloorWhite, target.ballEmissiveFloorWhite);
  current.ballEmissiveFloorOrange = track(current.ballEmissiveFloorOrange, target.ballEmissiveFloorOrange);

  current.hour = target.hour;
  current.rainSignal = target.rainSignal;
  current.isNightLike = target.isNightLike;
  current.bosphorusMood = target.bosphorusMood;

  return maxDelta > 0.0005;
}
