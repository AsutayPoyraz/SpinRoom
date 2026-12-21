import type { CharacterKey, CustomSfxKey } from './types';

const DB_NAME = 'masa_tenisi_assets_v1';
const DB_VERSION = 1;

const STORE_GLBS = 'characterGlbs';
const STORE_VOICES = 'voiceClips';
const STORE_SFX = 'sfxClips';

export interface StoredCharacterGlb {
  key: CharacterKey;
  fileName: string;
  blob: Blob;
  updatedAt: number;
}

export interface StoredVoiceClip {
  id: string;
  opponentId: 'can' | 'deniz' | 'kerem';
  fileName: string;
  subtitle: string;
  duration: number;
  blob: Blob;
  createdAt: number;
}

export interface StoredSfxClip {
  key: CustomSfxKey;
  fileName: string;
  blob: Blob;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_GLBS)) {
          db.createObjectStore(STORE_GLBS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_VOICES)) {
          const store = db.createObjectStore(STORE_VOICES, { keyPath: 'id' });
          store.createIndex('opponentId', 'opponentId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SFX)) {
          db.createObjectStore(STORE_SFX, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  return openDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = op(store);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

// ── Character GLB Models ──
export async function getStoredCharacterGlb(
  key: CharacterKey,
): Promise<StoredCharacterGlb | null> {
  return runTx<StoredCharacterGlb>(STORE_GLBS, 'readonly', (s) => s.get(key));
}

export async function saveStoredCharacterGlb(record: StoredCharacterGlb): Promise<boolean> {
  const res = await runTx(STORE_GLBS, 'readwrite', (s) => s.put(record));
  return res !== null;
}

export async function deleteStoredCharacterGlb(key: CharacterKey): Promise<void> {
  await runTx(STORE_GLBS, 'readwrite', (s) => s.delete(key));
}

export async function getAllStoredGlbKeys(): Promise<Record<CharacterKey, string>> {
  const out: Record<CharacterKey, string> = { can: '', deniz: '', kerem: '', player: '' };
  const all = await runTx<StoredCharacterGlb[]>(STORE_GLBS, 'readonly', (s) => s.getAll());
  if (all) {
    for (const item of all) {
      out[item.key] = item.fileName;
    }
  }
  return out;
}

// ── Opponent Voice Clips (with editable subtitle text) ──
export async function getStoredVoiceClips(
  opponentId?: 'can' | 'deniz' | 'kerem',
): Promise<StoredVoiceClip[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_VOICES, 'readonly');
      const store = tx.objectStore(STORE_VOICES);
      const req = opponentId
        ? store.index('opponentId').getAll(opponentId)
        : store.getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredVoiceClip[]) ?? [];
        list.sort((a, b) => a.createdAt - b.createdAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveStoredVoiceClip(clip: StoredVoiceClip): Promise<boolean> {
  const res = await runTx(STORE_VOICES, 'readwrite', (s) => s.put(clip));
  return res !== null;
}

export async function updateStoredVoiceSubtitle(id: string, subtitle: string): Promise<boolean> {
  const existing = await runTx<StoredVoiceClip>(STORE_VOICES, 'readonly', (s) => s.get(id));
  if (!existing) return false;
  existing.subtitle = subtitle;
  const res = await runTx(STORE_VOICES, 'readwrite', (s) => s.put(existing));
  return res !== null;
}

export async function deleteStoredVoiceClip(id: string): Promise<void> {
  await runTx(STORE_VOICES, 'readwrite', (s) => s.delete(id));
}

export async function clearOpponentStoredVoices(
  opponentId: 'can' | 'deniz' | 'kerem',
): Promise<void> {
  const list = await getStoredVoiceClips(opponentId);
  for (const c of list) {
    await deleteStoredVoiceClip(c.id);
  }
}

// ── Custom SFX Clips ──
export async function getAllStoredSfx(): Promise<StoredSfxClip[]> {
  const all = await runTx<StoredSfxClip[]>(STORE_SFX, 'readonly', (s) => s.getAll());
  return all ?? [];
}

export async function saveStoredSfx(record: StoredSfxClip): Promise<boolean> {
  const res = await runTx(STORE_SFX, 'readwrite', (s) => s.put(record));
  return res !== null;
}

export async function deleteStoredSfx(key: CustomSfxKey): Promise<void> {
  await runTx(STORE_SFX, 'readwrite', (s) => s.delete(key));
}

const INTRO_KEY = 'spinroom.hasSeenIntro';
export function hasSeenIntro(): boolean {
  try { return localStorage.getItem(INTRO_KEY) === '1'; } catch { return false; }
}
export function markIntroSeen(): void {
  try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* depolama kapalı */ }
}
