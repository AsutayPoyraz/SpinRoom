export const MEMORY_WALL_SLOT_COUNT = 4;
export const MEMORY_WALL_MAX_DIM = 1024;
const DB_NAME = 'spinroom-memory-wall-db';
const STORE_NAME = 'frames';
const DB_VERSION = 1;

export type MemoryWallSlot = 0 | 1 | 2 | 3;

export interface MemoryFrameRecord {
  slot: MemoryWallSlot;
  dataUrl: string;
  caption: string;
  savedAt: number;
}

export interface MemoryWallOpResult {
  ok: boolean;
  warning?: string;
}

const memoryFallback = new Map<MemoryWallSlot, MemoryFrameRecord>();

export function isValidMemorySlot(slot: number): slot is MemoryWallSlot {
  return slot === 0 || slot === 1 || slot === 2 || slot === 3;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openMemoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('INDEXEDDB_OPEN_FAILED'));
    } catch (err) {
      reject(err);
    }
  });
}

export async function saveMemoryFrame(
  record: MemoryFrameRecord,
): Promise<MemoryWallOpResult> {
  if (!isValidMemorySlot(record.slot) || !record.dataUrl.startsWith('data:image/')) {
    return { ok: false, warning: 'Geçersiz fotoğraf verisi.' };
  }
  const clean: MemoryFrameRecord = {
    slot: record.slot,
    dataUrl: record.dataUrl,
    caption: record.caption.slice(0, 64) || `Anı #${record.slot + 1}`,
    savedAt: Number.isFinite(record.savedAt) ? record.savedAt : Date.now(),
  };
  memoryFallback.set(clean.slot, clean);

  if (!hasIndexedDb()) {
    return {
      ok: false,
      warning: 'Tarayıcı depolaması (IndexedDB) kullanılamıyor; fotoğraf yalnızca bu oturum için duvarda kalacak.',
    };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openMemoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(clean);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('TX_FAILED'));
      tx.onabort = () => reject(tx.error ?? new Error('TX_ABORTED'));
    });
    return { ok: true };
  } catch {
    return {
      ok: false,
      warning: 'Gizli sekme veya depolama kısıtı nedeniyle fotoğraf kalıcı kaydedilemedi (oturum boyunca duvarda kalır).',
    };
  } finally {
    db?.close();
  }
}

export async function loadAllMemoryFrames(): Promise<Record<MemoryWallSlot, MemoryFrameRecord | null>> {
  const out: Record<MemoryWallSlot, MemoryFrameRecord | null> = {
    0: memoryFallback.get(0) ?? null,
    1: memoryFallback.get(1) ?? null,
    2: memoryFallback.get(2) ?? null,
    3: memoryFallback.get(3) ?? null,
  };
  if (!hasIndexedDb()) return out;

  let db: IDBDatabase | null = null;
  try {
    db = await openMemoryDb();
    const rows = await new Promise<unknown[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error('READ_FAILED'));
    });
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Partial<MemoryFrameRecord>;
      if (
        typeof r.slot === 'number' &&
        isValidMemorySlot(r.slot) &&
        typeof r.dataUrl === 'string' &&
        r.dataUrl.startsWith('data:image/')
      ) {
        const rec: MemoryFrameRecord = {
          slot: r.slot,
          dataUrl: r.dataUrl,
          caption: typeof r.caption === 'string' ? r.caption : `Anı #${r.slot + 1}`,
          savedAt: typeof r.savedAt === 'number' ? r.savedAt : Date.now(),
        };
        out[r.slot] = rec;
        memoryFallback.set(r.slot, rec);
      }
    }
  } catch {
    // Keep in-memory fallback gracefully
  } finally {
    db?.close();
  }
  return out;
}

export async function deleteMemoryFrame(slot: MemoryWallSlot): Promise<MemoryWallOpResult> {
  memoryFallback.delete(slot);
  if (!hasIndexedDb()) {
    return { ok: true };
  }
  let db: IDBDatabase | null = null;
  try {
    db = await openMemoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('DELETE_FAILED'));
    });
    return { ok: true };
  } catch {
    return {
      ok: false,
      warning: 'Kalıcı depolamadan silinemedi.',
    };
  } finally {
    db?.close();
  }
}

export async function clearAllMemoryFrames(): Promise<MemoryWallOpResult> {
  memoryFallback.clear();
  if (!hasIndexedDb()) return { ok: true };
  let db: IDBDatabase | null = null;
  try {
    db = await openMemoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('CLEAR_FAILED'));
    });
    return { ok: true };
  } catch {
    return { ok: false, warning: 'Anı duvarı veritabanı temizlenemedi.' };
  } finally {
    db?.close();
  }
}

/** Downscale an image File or HTMLCanvasElement to max 1024px JPEG/WebP DataURL. */
export function downscaleCanvasToDataUrl(
  source: HTMLCanvasElement,
  maxDim = MEMORY_WALL_MAX_DIM,
): string {
  const sw = Math.max(1, source.width);
  const sh = Math.max(1, source.height);
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const out = document.createElement('canvas');
  out.width = dw;
  out.height = dh;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, dw, dh);
  return out.toDataURL('image/jpeg', 0.88);
}

export function downscaleImageFileToDataUrl(
  file: File,
  maxDim = MEMORY_WALL_MAX_DIM,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('FILE_READ_ERROR'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl.startsWith('data:image/')) {
        reject(new Error('INVALID_IMAGE'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('IMAGE_DECODE_ERROR'));
      img.onload = () => {
        const sw = Math.max(1, img.naturalWidth || img.width);
        const sh = Math.max(1, img.naturalHeight || img.height);
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const dw = Math.max(1, Math.round(sw * scale));
        const dh = Math.max(1, Math.round(sh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = dw;
        canvas.height = dh;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, dw, dh);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function computeScaledDimensions(
  srcW: number,
  srcH: number,
  maxDim = MEMORY_WALL_MAX_DIM,
): { width: number; height: number } {
  const sw = Math.max(1, Math.round(srcW));
  const sh = Math.max(1, Math.round(srcH));
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  return {
    width: Math.max(1, Math.round(sw * scale)),
    height: Math.max(1, Math.round(sh * scale)),
  };
}
