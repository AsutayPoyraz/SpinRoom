import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AtmospherePresetId, AtmosphereState } from './atmosphere';
import type { GraphicsQuality } from './types';

export const POSTFX_DPR_BYPASS_THRESHOLD = 1.08;
export const ENV_UPDATE_MIN_INTERVAL_SEC = 0.65;

export interface PostFxParams {
  exposure: number;
  bloomThreshold: number;
  bloomStrength: number;
  bloomRadius: number;
}

export interface PostFxGateInput {
  quality: GraphicsQuality;
  isSoftwareGl: boolean;
  currentDpr: number;
  /** Optional override threshold; defaults to POSTFX_DPR_BYPASS_THRESHOLD */
  dprBypassThreshold?: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Pure gate deciding whether to render via EffectComposer (selective bloom + OutputPass)
 * or bypass directly to `renderer.render(scene, camera)`.
 */
export function shouldUsePostFx(input: PostFxGateInput): boolean {
  if (input.isSoftwareGl) return false;
  if (input.quality === 'Düşük') return false;
  const threshold = input.dprBypassThreshold ?? POSTFX_DPR_BYPASS_THRESHOLD;
  if (!Number.isFinite(input.currentDpr) || input.currentDpr < threshold) {
    return false;
  }
  return true;
}

/**
 * Pure tuning function mapping AtmosphereState -> ACES exposure & selective bloom settings.
 * Writes into optional `out` to remain zero-GC in the render loop.
 *
 * Bloom stays strictly selective (high linear HDR threshold ~0.98..1.18,
 * subtle strength 0.14..0.32, tight radius 0.22..0.30) so daylight walls
 * and the white ball never wash out while emissive bulbs, night city lights,
 * and high-spin/smash trails catch a gentle halo.
 */
export function resolvePostFxParams(
  atm: AtmosphereState,
  presetId?: AtmospherePresetId,
  out: PostFxParams = {
    exposure: 1.02,
    bloomThreshold: 1.12,
    bloomStrength: 0.14,
    bloomRadius: 0.24,
  },
): PostFxParams {
  const isOled = presetId === 'oled_turnuva';
  const isRainy = presetId === 'yagmurlu_aksam' || atm.rainSignal;
  const isSunset = presetId === 'gun_batimi' || (atm.hour >= 17.0 && atm.hour <= 20.1);

  if (isOled) {
    out.exposure = clamp(atm.exposure, 1.04, 1.14);
    out.bloomThreshold = 0.98;
    out.bloomStrength = 0.3;
    out.bloomRadius = 0.28;
    return out;
  }

  if (isRainy) {
    out.exposure = clamp(atm.exposure, 1.04, 1.16);
    out.bloomThreshold = 1.02;
    out.bloomStrength = 0.26;
    out.bloomRadius = 0.27;
    return out;
  }

  if (atm.isNightLike) {
    out.exposure = clamp(atm.exposure, 1.06, 1.16);
    out.bloomThreshold = 1.02;
    out.bloomStrength = 0.25;
    out.bloomRadius = 0.26;
    return out;
  }

  if (isSunset) {
    out.exposure = clamp(atm.exposure, 0.98, 1.08);
    out.bloomThreshold = 1.08;
    out.bloomStrength = 0.21;
    out.bloomRadius = 0.24;
    return out;
  }

  // Bright daylight (Klasik Yalı / Öğle / Sabah): prevent white-ball blowout & keep frame crisp
  out.exposure = clamp(atm.exposure, 0.96, 1.05);
  out.bloomThreshold = 1.16;
  out.bloomStrength = 0.14;
  out.bloomRadius = 0.22;
  return out;
}

/**
 * Quantized environment signature so PMREMGenerator.fromScene(...) only runs
 * when atmosphere lighting shifts noticeably, never every frame.
 */
export function computeEnvSignature(
  atm: AtmosphereState,
  presetId?: AtmospherePresetId,
): string {
  const q = (v: number, step = 10) => Math.round(v * step);
  return [
    presetId ?? 'default',
    atm.bosphorusMood,
    atm.isNightLike ? 1 : 0,
    atm.rainSignal ? 1 : 0,
    q(atm.sunPos[1], 2),
    q(atm.sunIntensity, 4),
    q(atm.sunColor[0], 8),
    q(atm.sunColor[1], 8),
    q(atm.tableLampIntensity, 2),
    q(atm.floorLampShadeEmissive, 2),
    q(atm.hemiSky[0], 8),
    q(atm.hemiSky[2], 8),
  ].join('|');
}

/**
 * Lightweight procedural miniature Scene representing the sky window walls,
 * interior warm/cool bounce walls, ceiling downlight strip, and corner floor lamp.
 * Fed into PMREMGenerator.fromScene(...) with strict render-target disposal.
 */
export class DynamicRoomEnvManager {
  private readonly envScene: THREE.Scene;
  private readonly leftSkyMat: THREE.MeshBasicMaterial;
  private readonly backSkyMat: THREE.MeshBasicMaterial;
  private readonly sunsetBandMat: THREE.MeshBasicMaterial;
  private readonly wallMat: THREE.MeshBasicMaterial;
  private readonly floorMat: THREE.MeshBasicMaterial;
  private readonly ceilingMat: THREE.MeshBasicMaterial;
  private readonly downlightStripMat: THREE.MeshBasicMaterial;
  private readonly floorLampGlowMat: THREE.MeshBasicMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private currentTarget: THREE.WebGLRenderTarget | null = null;
  private lastSignature = '';
  private lastUpdateTime = -Infinity;
  private disposed = false;

  constructor() {
    this.envScene = new THREE.Scene();
    this.envScene.background = new THREE.Color(0x282420);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const makePanel = (
      w: number,
      h: number,
      px: number,
      py: number,
      pz: number,
      rx: number,
      ry: number,
      mat: THREE.MeshBasicMaterial,
    ) => {
      const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, 0);
      this.envScene.add(m);
      return m;
    };

    this.leftSkyMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe4c4, side: THREE.DoubleSide }));
    this.backSkyMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xbcd4f2, side: THREE.DoubleSide }));
    this.sunsetBandMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xff9a52, side: THREE.DoubleSide, transparent: true, opacity: 0.0 }),
    );
    this.wallMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x6c6055, side: THREE.DoubleSide }));
    this.floorMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x453121, side: THREE.DoubleSide }));
    this.ceilingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x767067, side: THREE.DoubleSide }));
    this.downlightStripMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe8c4, side: THREE.DoubleSide }));
    this.floorLampGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffbe66 }));

    // Enclosure sized cleanly around origin (represents Yalı room + panoramic windows)
    makePanel(12, 5, -6, 1.5, 0, 0, Math.PI / 2, this.leftSkyMat); // Left panoramic glass
    makePanel(10, 5, 0, 1.5, -6, 0, 0, this.backSkyMat); // Back panoramic glass
    makePanel(11.6, 1.15, -5.85, 0.75, 0, 0, Math.PI / 2, this.sunsetBandMat); // Low horizon glow strip
    makePanel(9.6, 1.1, 0, 0.75, -5.85, 0, 0, this.sunsetBandMat);
    makePanel(12, 5, 6, 1.5, 0, 0, -Math.PI / 2, this.wallMat); // Right interior wall
    makePanel(10, 5, 0, 1.5, 6, 0, Math.PI, this.wallMat); // Front wall
    makePanel(12, 12, 0, -1.0, 0, -Math.PI / 2, 0, this.floorMat); // Warm parquet floor bounce
    makePanel(12, 12, 0, 4.0, 0, Math.PI / 2, 0, this.ceilingMat); // Ceiling bounce

    // Overhead table downlight softbox strips (creates natural specular strip on table & lacquer)
    makePanel(1.9, 0.42, 0, 3.85, 0, Math.PI / 2, 0, this.downlightStripMat);
    makePanel(0.45, 0.45, -2.0, 3.85, -1.6, Math.PI / 2, 0, this.downlightStripMat);
    makePanel(0.45, 0.45, 2.0, 3.85, -1.6, Math.PI / 2, 0, this.downlightStripMat);

    // Corner standing floor lamp accent orb
    const lampOrb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.55, 10, 8)), this.floorLampGlowMat);
    lampOrb.position.set(2.4, 1.8, -4.4);
    this.envScene.add(lampOrb);
  }

  /**
   * Generates a procedural studio environment for non-living-room arenas.
   */
  public applyStudioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
    if (this.disposed || this.lastSignature === '__studio__') return;
    this.lastSignature = '__studio__';
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const nextTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    this.swapTarget(scene, nextTarget);
  }

  /**
   * Rebuilds `scene.environment` only when atmosphere bucket shifts meaningfully
   * and respecting throttle cooldown (`force` skips cooldown on preset switch/init).
   */
  public maybeUpdateFromAtmosphere(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    atm: AtmosphereState,
    presetId: AtmospherePresetId | undefined,
    nowSec: number,
    force = false,
  ): boolean {
    if (this.disposed) return false;
    const sig = computeEnvSignature(atm, presetId);
    if (!force && sig === this.lastSignature) return false;
    if (!force && nowSec - this.lastUpdateTime < ENV_UPDATE_MIN_INTERVAL_SEC) return false;

    this.lastSignature = sig;
    this.lastUpdateTime = nowSec;

    // Tint sky/window panels in linear HDR space so reflections match sunset/rain/night/OLED
    const skyScale = atm.isNightLike ? 0.55 : presetId === 'oled_turnuva' ? 0.25 : 1.0 + Math.min(0.65, atm.sunIntensity * 0.22);
    this.leftSkyMat.color.setRGB(
      atm.sunColor[0] * skyScale,
      atm.sunColor[1] * skyScale,
      atm.sunColor[2] * skyScale,
    );
    const backScale = atm.isNightLike ? 0.48 : 0.92;
    this.backSkyMat.color.setRGB(
      atm.hemiSky[0] * backScale,
      atm.hemiSky[1] * backScale,
      atm.hemiSky[2] * backScale,
    );

    const isWarmHorizon =
      presetId === 'gun_batimi' ||
      atm.bosphorusMood === 'sunset' ||
      atm.bosphorusMood === 'dawn';
    if (isWarmHorizon && !atm.isNightLike) {
      this.sunsetBandMat.color.setRGB(1.45, 0.72, 0.34);
      this.sunsetBandMat.opacity = 0.85;
    } else if (atm.isNightLike && atm.cityLightsEmissive > 0.3) {
      this.sunsetBandMat.color.setRGB(0.95, 0.65, 0.3);
      this.sunsetBandMat.opacity = 0.24 * Math.min(1, atm.cityLightsEmissive);
    } else {
      this.sunsetBandMat.opacity = 0.0;
    }

    const wallScale = presetId === 'oled_turnuva' ? 0.28 : atm.isNightLike ? 0.42 : 0.72;
    this.wallMat.color.setRGB(
      (atm.hemiGround[0] * 0.65 + atm.hemiSky[0] * 0.35) * wallScale,
      (atm.hemiGround[1] * 0.65 + atm.hemiSky[1] * 0.35) * wallScale,
      (atm.hemiGround[2] * 0.65 + atm.hemiSky[2] * 0.35) * wallScale,
    );
    this.floorMat.color.setRGB(
      atm.hemiGround[0] * (presetId === 'oled_turnuva' ? 0.35 : 0.75),
      atm.hemiGround[1] * (presetId === 'oled_turnuva' ? 0.35 : 0.75),
      atm.hemiGround[2] * (presetId === 'oled_turnuva' ? 0.35 : 0.75),
    );
    this.ceilingMat.color.setRGB(
      atm.hemiSky[0] * (presetId === 'oled_turnuva' ? 0.25 : 0.58),
      atm.hemiSky[1] * (presetId === 'oled_turnuva' ? 0.25 : 0.58),
      atm.hemiSky[2] * (presetId === 'oled_turnuva' ? 0.25 : 0.58),
    );

    const lampGain = clamp(atm.tableLampIntensity * 0.42, 0.16, 1.15);
    this.downlightStripMat.color.setRGB(
      atm.tableLampColor[0] * lampGain,
      atm.tableLampColor[1] * lampGain,
      atm.tableLampColor[2] * lampGain,
    );
    const floorLampGain = clamp(atm.floorLampShadeEmissive * 0.65, 0.06, 0.72);
    this.floorLampGlowMat.color.setRGB(
      atm.floorLampColor[0] * floorLampGain,
      atm.floorLampColor[1] * floorLampGain,
      atm.floorLampColor[2] * floorLampGain,
    );
    if (this.envScene.background instanceof THREE.Color) {
      this.envScene.background.setRGB(
        atm.bgColor[0] * 0.65,
        atm.bgColor[1] * 0.65,
        atm.bgColor[2] * 0.65,
      );
    }

    const pmrem = new THREE.PMREMGenerator(renderer);
    const nextTarget = pmrem.fromScene(this.envScene, 0.045);
    pmrem.dispose();
    this.swapTarget(scene, nextTarget);
    return true;
  }

  public resetCache(): void {
    this.lastSignature = '';
  }

  private swapTarget(scene: THREE.Scene, nextTarget: THREE.WebGLRenderTarget): void {
    const prev = this.currentTarget;
    this.currentTarget = nextTarget;
    scene.environment = nextTarget.texture;
    prev?.dispose();
  }

  public dispose(scene?: THREE.Scene): void {
    if (this.disposed) return;
    this.disposed = true;
    if (scene && this.currentTarget && scene.environment === this.currentTarget.texture) {
      scene.environment = null;
    }
    this.currentTarget?.dispose();
    this.currentTarget = null;
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}

/**
 * Single-tone-mapping EffectComposer pipeline:
 * RenderPass (linear HDR HalfFloat target) -> UnrealBloomPass (selective, half-res) -> OutputPass (ACES + sRGB once).
 * Automatically bypasses to direct `renderer.render(scene, camera)` on Düşük quality,
 * software WebGL, or low adaptive DPR.
 */
export class PostFxPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private readonly params: PostFxParams = {
    exposure: 1.02,
    bloomThreshold: 1.12,
    bloomStrength: 0.14,
    bloomRadius: 0.24,
  };
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    pixelRatio: number,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = Math.max(0.75, pixelRatio);

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.round(this.width * 0.5)), Math.max(1, Math.round(this.height * 0.5))),
      this.params.bloomStrength,
      this.params.bloomRadius,
      this.params.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public applyAtmosphere(atm: AtmosphereState, presetId?: AtmospherePresetId): PostFxParams {
    resolvePostFxParams(atm, presetId, this.params);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.params.exposure;
    this.bloomPass.threshold = this.params.bloomThreshold;
    this.bloomPass.strength = this.params.bloomStrength;
    this.bloomPass.radius = this.params.bloomRadius;
    return this.params;
  }

  public getParams(): Readonly<PostFxParams> {
    return this.params;
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    if (this.disposed) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = Math.max(0.75, pixelRatio);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.bloomPass.resolution.set(
      Math.max(1, Math.round(this.width * 0.5)),
      Math.max(1, Math.round(this.height * 0.5)),
    );
  }

  /**
   * Renders the active frame cleanly. Uses EffectComposer + OutputPass when allowed,
   * otherwise bypasses directly to `renderer.render(scene, camera)` with zero double tone mapping.
   */
  public render(gate: PostFxGateInput): boolean {
    if (this.disposed) return false;
    if (shouldUsePostFx(gate)) {
      this.composer.render();
      return true;
    }
    this.renderer.render(this.scene, this.camera);
    return false;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderPass.dispose?.();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.composer.renderTarget1?.dispose();
    this.composer.renderTarget2?.dispose();
    this.composer.dispose();
  }
}
