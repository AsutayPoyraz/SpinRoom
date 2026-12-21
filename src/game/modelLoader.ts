import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  activeClipName: string;
}

const loader = new GLTFLoader();

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.toLowerCase().includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

function prepareGltfScene(
  gltf: GLTF,
  options: { castShadow?: boolean; receiveShadow?: boolean },
): LoadedModel {
  const root = gltf.scene;
  const cast = options.castShadow ?? true;
  const receive = options.receiveShadow ?? true;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if ('map' in m && m.map instanceof THREE.Texture) {
            m.map.colorSpace = THREE.SRGBColorSpace;
          }
        }
      }
    }
  });
  const animations = gltf.animations ?? [];
  const mixer = animations.length > 0 ? new THREE.AnimationMixer(root) : null;
  return {
    scene: root,
    animations,
    mixer,
    activeClipName: '',
  };
}

/**
 * Loads an optional .glb / .gltf asset from public/models/ (e.g. /models/deniz.glb).
 * Returns null cleanly if absent.
 */
export async function loadOptionalGlb(
  url: string,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): Promise<LoadedModel | null> {
  const exists = await assetExists(url);
  if (!exists) return null;

  return new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => resolve(prepareGltfScene(gltf, options)),
      undefined,
      () => resolve(null),
    );
  });
}

export async function loadGlbFromBlob(
  blob: Blob,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): Promise<LoadedModel | null> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<LoadedModel | null>((resolve) => {
      loader.load(
        url,
        (gltf) => resolve(prepareGltfScene(gltf, options)),
        undefined,
        () => resolve(null),
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadGlbFromFile(
  file: File,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): Promise<LoadedModel | null> {
  return loadGlbFromBlob(file, options);
}

/**
 * Normalizes a loaded humanoid GLB so its feet rest cleanly at y = 0 at ~1.76m height.
 */
export function normalizeHumanoidGlb(scene: THREE.Group, targetHeight = 1.76): void {
  scene.scale.setScalar(1);
  scene.position.set(0, 0, 0);
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0.05) {
    const scale = targetHeight / size.y;
    scene.scale.setScalar(scale);
    scene.updateMatrixWorld(true);
    box.setFromObject(scene);
    scene.position.y = -box.min.y;
  }
}

const CLIP_KEYWORDS: Record<'idle' | 'walk' | 'pickup' | 'hit', string[]> = {
  idle: ['idle', 'stand', 'breathe', 'ready'],
  walk: ['walk', 'run', 'strafe', 'move', 'jog'],
  pickup: ['pickup', 'pick', 'bend', 'crouch', 'kneel', 'reach'],
  hit: ['hit', 'swing', 'forehand', 'backhand', 'attack', 'punch', 'serve'],
};

/**
 * Smoothly cross-fades to the best matching animation clip (falls back to first clip).
 */
export function playMatchingGlbClip(
  model: LoadedModel | null,
  desired: 'idle' | 'walk' | 'pickup' | 'hit',
): void {
  if (!model || !model.mixer || model.animations.length === 0) return;
  const kws = CLIP_KEYWORDS[desired];
  let matched: THREE.AnimationClip | undefined;
  for (const kw of kws) {
    matched = model.animations.find((c) => c.name.toLowerCase().includes(kw));
    if (matched) break;
  }
  const clip = matched ?? model.animations[0];
  if (!clip || model.activeClipName === clip.name) return;

  model.activeClipName = clip.name;
  const next = model.mixer.clipAction(clip);
  next.reset().fadeIn(0.18).play();
  if (desired === 'hit') {
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
  } else {
    next.setLoop(THREE.LoopRepeat, Infinity);
  }
  for (const other of model.animations) {
    if (other.name !== clip.name) {
      model.mixer.clipAction(other).fadeOut(0.18);
    }
  }
}
