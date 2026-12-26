import * as THREE from 'three';
import { downscaleCanvasToDataUrl } from './memoryWallStore';

export interface PhotoModeSettings {
  exposure: number; // 0.65 .. 1.45
  vignette: number; // 0 .. 1
  warmth: number; // -0.5 .. +0.5
  bokeh: boolean;
  fov: number; // 28 .. 72
  timePreview: 'keep' | 'dawn' | 'day' | 'sunset' | 'night';
}

export const DEFAULT_PHOTO_SETTINGS: PhotoModeSettings = {
  exposure: 1.0,
  vignette: 0.35,
  warmth: 0.12,
  bokeh: false,
  fov: 48,
  timePreview: 'keep',
};

export interface PhotoCameraState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
}

const PHOTO_BOUNDS = {
  minX: -9.5,
  maxX: 4.05,
  minY: 0.35,
  maxY: 3.1,
  minZ: -5.6,
  maxZ: 6.0,
};

export function createPhotoCameraState(camera: THREE.PerspectiveCamera): PhotoCameraState {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const yaw = Math.atan2(-dir.x, -dir.z);
  const pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));
  return {
    x: THREE.MathUtils.clamp(camera.position.x, PHOTO_BOUNDS.minX, PHOTO_BOUNDS.maxX),
    y: THREE.MathUtils.clamp(camera.position.y, PHOTO_BOUNDS.minY, PHOTO_BOUNDS.maxY),
    z: THREE.MathUtils.clamp(camera.position.z, PHOTO_BOUNDS.minZ, PHOTO_BOUNDS.maxZ),
    yaw,
    pitch: THREE.MathUtils.clamp(pitch, -1.1, 1.1),
    fov: THREE.MathUtils.clamp(camera.fov, 28, 72),
  };
}

export function stepPhotoCamera(
  state: PhotoCameraState,
  input: { forward: number; strafe: number; up: number },
  dt: number,
): void {
  const safeDt = Math.max(0, Math.min(0.08, dt));
  const speed = 2.8;
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const dx = (-sinY * input.forward + cosY * input.strafe) * speed * safeDt;
  const dz = (-cosY * input.forward - sinY * input.strafe) * speed * safeDt;
  const dy = input.up * speed * 0.72 * safeDt;

  state.x = THREE.MathUtils.clamp(state.x + dx, PHOTO_BOUNDS.minX, PHOTO_BOUNDS.maxX);
  state.y = THREE.MathUtils.clamp(state.y + dy, PHOTO_BOUNDS.minY, PHOTO_BOUNDS.maxY);
  state.z = THREE.MathUtils.clamp(state.z + dz, PHOTO_BOUNDS.minZ, PHOTO_BOUNDS.maxZ);
}

export function applyPhotoCamera(
  state: PhotoCameraState,
  camera: THREE.PerspectiveCamera,
): void {
  camera.position.set(state.x, state.y, state.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(state.pitch, state.yaw, 0);
  if (Math.abs(camera.fov - state.fov) > 0.05) {
    camera.fov = state.fov;
    camera.updateProjectionMatrix();
  }
}

function renderPostcardCanvas(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  settings: PhotoModeSettings,
  targetPixelRatio?: number,
): HTMLCanvasElement | null {
  const prevPr = renderer.getPixelRatio();
  const prevExposure = renderer.toneMappingExposure;
  const targetPr =
    targetPixelRatio ??
    Math.min(
      2,
      Math.max(prevPr, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) * 1.25),
    );
  try {
    renderer.setPixelRatio(targetPr);
    renderer.toneMappingExposure = prevExposure * settings.exposure;
    renderer.render(scene, camera);

    const glCanvas = renderer.domElement;
    const out = document.createElement('canvas');
    out.width = glCanvas.width;
    out.height = glCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(glCanvas, 0, 0);

    // Subtle warmth color wash
    if (Math.abs(settings.warmth) > 0.01) {
      ctx.save();
      ctx.fillStyle =
        settings.warmth > 0
          ? `rgba(255, 168, 76, ${Math.min(0.24, settings.warmth * 0.36)})`
          : `rgba(96, 165, 250, ${Math.min(0.24, -settings.warmth * 0.36)})`;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.restore();
    }

    // Subtle vignette framing
    if (settings.vignette > 0.01) {
      const cx = out.width / 2;
      const cy = out.height / 2;
      const r = Math.hypot(cx, cy);
      const grad = ctx.createRadialGradient(cx, cy, r * 0.42, cx, cy, r);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(6,10,18,${Math.min(0.68, settings.vignette * 0.68)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, out.width, out.height);
    }

    // Discrete minimalist watermark stamp
    const pad = Math.max(20, Math.round(out.width * 0.02));
    ctx.font = `600 ${Math.max(16, Math.round(out.width * 0.015))}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('SpinRoom · İstanbul Boğazı', out.width - pad, out.height - pad);

    return out;
  } catch {
    return null;
  } finally {
    renderer.setPixelRatio(prevPr);
    renderer.toneMappingExposure = prevExposure;
  }
}

export function capturePostcardDataUrl(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  settings: PhotoModeSettings,
): string | null {
  const out = renderPostcardCanvas(renderer, scene, camera, settings, 1.25);
  if (!out) return null;
  const dataUrl = downscaleCanvasToDataUrl(out);
  return dataUrl || null;
}

/**
 * One-shot high-resolution PNG postcard export that respects `preserveDrawingBuffer: false`.
 * Renders synchronously onto the WebGL canvas (temporarily bumping pixel ratio up to 2x),
 * composites subtle postcard vignette & warmth on a 2D canvas, and triggers download.
 */
export async function exportPostcardPng(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  settings: PhotoModeSettings,
): Promise<boolean> {
  try {
    const out = renderPostcardCanvas(renderer, scene, camera, settings);
    if (!out) return false;

    const blob = await new Promise<Blob | null>((resolve) =>
      out.toBlob((b) => resolve(b), 'image/png'),
    );
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `spinroom-bogaz-${stamp}.png`;
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    } else {
      const dataUrl = out.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    return true;
  } catch {
    return false;
  }
}
