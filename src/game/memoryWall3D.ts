import * as THREE from 'three';
import { MEMORY_WALL_SLOT_COUNT, type MemoryWallSlot } from './memoryWallStore';

export const MEMORY_FRAME_X: readonly number[] = [-2.1, -0.7, 0.7, 2.1];
export const MEMORY_FRAME_Y = 1.64;
export const MEMORY_FRAME_Z = 6.18;

function drawPlaceholderFrameCanvas(slot: MemoryWallSlot): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Warm architectural gallery mat paper
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#f3efe6');
  bg.addColorStop(1, '#e6dfd0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  // Inner sky-and-Bosphorus minimalist silhouette
  const inner = ctx.createLinearGradient(44, 44, 44, 300);
  inner.addColorStop(0, '#d7e2ea');
  inner.addColorStop(0.65, '#f2d9b8');
  inner.addColorStop(1, '#9ab2c2');
  ctx.fillStyle = inner;
  ctx.fillRect(48, 44, 416, 250);

  // Stylized wave & bridge arch motif
  ctx.strokeStyle = 'rgba(42, 62, 82, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(48, 224);
  ctx.bezierCurveTo(160, 200, 350, 248, 464, 218);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(156, 220);
  ctx.lineTo(156, 128);
  ctx.moveTo(356, 220);
  ctx.lineTo(356, 128);
  ctx.moveTo(156, 134);
  ctx.quadraticCurveTo(256, 210, 356, 134);
  ctx.stroke();

  ctx.fillStyle = '#394552';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Anı Çerçevesi #${slot + 1}`, 256, 336);
  ctx.fillStyle = '#6f7985';
  ctx.font = '500 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('Fotoğraf Modu (P) veya [E] ile fotoğraf as', 256, 360);

  return canvas;
}

function drawCoverPhotoCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const sw = Math.max(1, img.naturalWidth || img.width);
  const sh = Math.max(1, img.naturalHeight || img.height);
  const targetRatio = 512 / 384;
  const srcRatio = sw / sh;

  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;
  if (srcRatio > targetRatio) {
    sWidth = sh * targetRatio;
    sx = (sw - sWidth) * 0.5;
  } else {
    sHeight = sw / targetRatio;
    sy = (sh - sHeight) * 0.5;
  }

  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 512, 384);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, 512, 384);
  return canvas;
}

export interface MemoryWallVisual {
  group: THREE.Group;
  setSlotPhoto: (slot: number, dataUrl: string | null) => void;
  dispose: () => void;
}

export function buildMemoryWallGallery(): MemoryWallVisual {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.name = 'memoryWallGallery';

  const walnutFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#462c1b', roughness: 0.42, metalness: 0.08 }),
  );
  const matBoardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f5f0e6', roughness: 0.92, metalness: 0.0 }),
  );
  const brassPlaqueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#c8a45c', roughness: 0.35, metalness: 0.72 }),
  );

  // Clean architectural proportions facing -Z from front wall (z = 6.18)
  const outerGeo = trackGeo(new THREE.BoxGeometry(0.96, 0.72, 0.042));
  const matGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.62, 0.048));
  const artGeo = trackGeo(new THREE.PlaneGeometry(0.76, 0.54));
  const plaqueGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.042, 0.015));

  const slotMats: THREE.MeshStandardMaterial[] = [];
  const slotTextures: (THREE.CanvasTexture | null)[] = [null, null, null, null];
  const slotPlaceholders: THREE.CanvasTexture[] = [];
  const slotTokens: number[] = [0, 0, 0, 0];

  for (let i = 0; i < MEMORY_WALL_SLOT_COUNT; i += 1) {
    const slot = i as MemoryWallSlot;
    const x = MEMORY_FRAME_X[i]!;

    const holder = new THREE.Group();
    holder.position.set(x, MEMORY_FRAME_Y, MEMORY_FRAME_Z);
    // Face -Z into the living room interior
    holder.rotation.y = Math.PI;

    const outer = new THREE.Mesh(outerGeo, walnutFrameMat);
    outer.castShadow = true;
    outer.receiveShadow = true;
    holder.add(outer);

    const matBoard = new THREE.Mesh(matGeo, matBoardMat);
    matBoard.position.z = 0.002;
    holder.add(matBoard);

    const phTex = new THREE.CanvasTexture(drawPlaceholderFrameCanvas(slot));
    phTex.colorSpace = THREE.SRGBColorSpace;
    slotPlaceholders.push(phTex);

    const artMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: phTex,
        roughness: 0.52,
        metalness: 0.02,
      }),
    );
    slotMats.push(artMat);

    const artMesh = new THREE.Mesh(artGeo, artMat);
    artMesh.position.z = 0.028;
    holder.add(artMesh);

    const plaque = new THREE.Mesh(plaqueGeo, brassPlaqueMat);
    plaque.position.set(0, -0.41, 0.008);
    holder.add(plaque);

    group.add(holder);
  }

  const setSlotPhoto = (slotIdx: number, dataUrl: string | null): void => {
    if (slotIdx < 0 || slotIdx >= MEMORY_WALL_SLOT_COUNT) return;
    slotTokens[slotIdx] += 1;
    const token = slotTokens[slotIdx];
    const mat = slotMats[slotIdx];
    const prevCustom = slotTextures[slotIdx];

    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      mat.map = slotPlaceholders[slotIdx];
      mat.needsUpdate = true;
      if (prevCustom) {
        prevCustom.dispose();
        slotTextures[slotIdx] = null;
      }
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (slotTokens[slotIdx] !== token) return;
      const canvas = drawCoverPhotoCanvas(img);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const old = slotTextures[slotIdx];
      slotTextures[slotIdx] = tex;
      mat.map = tex;
      mat.needsUpdate = true;
      if (old) old.dispose();
    };
    img.src = dataUrl;
  };

  return {
    group,
    setSlotPhoto,
    dispose: () => {
      slotTextures.forEach((t) => t?.dispose());
      slotPlaceholders.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
