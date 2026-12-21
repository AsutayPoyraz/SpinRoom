import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { optionalAssetExists, reportAssetError } from './assetErrors';

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  activeClipName: string;
}

let loaderPromise: Promise<GLTFLoader> | null = null;

function getGltfLoader(): Promise<GLTFLoader> {
  if (!loaderPromise) {
    loaderPromise = import('three/examples/jsm/loaders/GLTFLoader.js').then(
      ({ GLTFLoader: Loader }) => new Loader(),
    );
  }
  return loaderPromise;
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
  if (!(await optionalAssetExists('modelLoader', 'model', url))) return null;
  return loadModel(url, url, options);
}

function loadModel(
  url: string,
  label: string,
  options: { castShadow?: boolean; receiveShadow?: boolean },
): Promise<LoadedModel | null> {
  return new Promise((resolve) => {
    let settled = false;
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reportAssetError('modelLoader', 'model', label, reason);
      resolve(null);
    };
    const timer = setTimeout(() => fail('zaman aşımı (20 sn)'), 20000);
    getGltfLoader()
      .then((loader) => {
        if (settled) return;
        loader.load(
          url,
          (gltf) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { resolve(prepareGltfScene(gltf, options)); } catch (e) { fail(e); }
          },
          undefined,
          fail,
        );
      })
      .catch(fail);
  });
}

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'alphaMap',
  'envMap',
  'lightMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
  'specularMap',
  'specularColorMap',
] as const;

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const rec = m as unknown as Record<string, unknown>;
        for (const slot of TEXTURE_SLOTS) {
          const val = rec[slot];
          if (val instanceof THREE.Texture) {
            val.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

export function disposeLoadedModel(model: LoadedModel | null | undefined): void {
  if (!model) return;
  if (model.mixer) {
    model.mixer.stopAllAction();
    model.mixer.uncacheRoot(model.scene);
  }
  disposeObject3D(model.scene);
}

export async function loadGlbFromBlob(
  blob: Blob,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
  fileName?: string,
): Promise<LoadedModel | null> {
  const url = URL.createObjectURL(blob);
  const label = fileName?.trim() || (blob instanceof File && blob.name ? blob.name : 'yüklenen model');
  try {
    return await loadModel(url, label, options);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadGlbFromFile(
  file: File,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): Promise<LoadedModel | null> {
  return loadGlbFromBlob(file, options, file.name);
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
