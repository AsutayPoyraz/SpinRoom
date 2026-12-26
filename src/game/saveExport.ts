import { sanitizeAchievements, STORAGE_KEY_ACHIEVEMENTS } from './achievements';
import { sanitizeArenaState, STORAGE_KEY_ARENAS } from './arenas';
import {
  sanitizeCharacterData,
  sanitizeGameSettings,
  STORAGE_KEY_CHARACTER,
  STORAGE_KEY_SETTINGS,
} from './data';
import { sanitizeDecorationState, STORAGE_KEY_DECORATIONS } from './decorations';
import { sanitizeEconomy, STORAGE_KEY_ECONOMY } from './economy';
import { sanitizeEquipmentState, STORAGE_KEY_EQUIPMENT } from './equipmentConfig';
import { sanitizeProfile } from './profile';
import { sanitizeTournament, STORAGE_KEY_TOURNAMENT } from './tournament';
import { sanitizeBracketState, STORAGE_KEY_TOURNAMENT_V2 } from './tournamentBracket';
import { sanitizeTrickShotProgress, STORAGE_KEY_TRICKSHOT } from './trickShotState';
import { sanitizeCustomDesignState, STORAGE_KEY_CUSTOM_DESIGN } from './customDesign';
import { sanitizeTutorialState, STORAGE_KEY_TUTORIAL } from './tutorial';
import type { CharacterData, GameSettings } from './types';

export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_CODE_PREFIX = 'SPINROOM1.';
export const MAX_SAVE_BYTES = 256 * 1024;
export const MAX_SAFE_COINS = 10_000_000;

/**
 * All client-local storage keys included in portable backup bundles.
 * Server-side ELO / leaderboard records are intentionally excluded.
 */
export const EXPORTABLE_SAVE_KEYS = [
  STORAGE_KEY_CHARACTER,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_ECONOMY,
  STORAGE_KEY_ARENAS,
  STORAGE_KEY_EQUIPMENT,
  STORAGE_KEY_DECORATIONS,
  'spinroom.profile',
  STORAGE_KEY_TOURNAMENT,
  'spinroom.hasSeenIntro',
  STORAGE_KEY_TRICKSHOT,
  STORAGE_KEY_TOURNAMENT_V2,
  STORAGE_KEY_ACHIEVEMENTS,
  STORAGE_KEY_CUSTOM_DESIGN,
  STORAGE_KEY_TUTORIAL,
] as const;

export type ExportableSaveKey = (typeof EXPORTABLE_SAVE_KEYS)[number];

const ALLOWED_KEY_SET = new Set<string>(EXPORTABLE_SAVE_KEYS);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SpinRoomSaveBundle {
  app: 'SpinRoom';
  schemaVersion: 1;
  exportedAt: string;
  checksum: string;
  data: Partial<Record<ExportableSaveKey, unknown>>;
}

export interface SavePreviewSummary {
  keyCount: number;
  exportedAt: string;
  coins: number | null;
  wins: number | null;
  trophies: number | null;
  trickShotStars: number | null;
  achievementsUnlocked: number | null;
}

export type SaveParseResult =
  | { ok: true; bundle: SpinRoomSaveBundle; summary: SavePreviewSummary }
  | { ok: false; error: string };

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** Deterministic FNV-1a 32-bit checksum over canonicalized payload JSON. */
export function computeSaveChecksum(payload: {
  app: 'SpinRoom';
  schemaVersion: number;
  exportedAt: string;
  data: Partial<Record<ExportableSaveKey, unknown>>;
}): string {
  const input = stableStringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function sanitizeSaveEntry(
  key: ExportableSaveKey,
  raw: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  switch (key) {
    case STORAGE_KEY_ECONOMY: {
      if (!isPlainObject(raw)) {
        return { ok: false, error: 'Ekonomi verisi geçersiz formatta.' };
      }
      if ('coins' in raw) {
        const coins = raw.coins;
        if (
          typeof coins !== 'number' ||
          !Number.isFinite(coins) ||
          coins < 0 ||
          coins > MAX_SAFE_COINS
        ) {
          return {
            ok: false,
            error: `Coin değeri geçersiz (0–${MAX_SAFE_COINS.toLocaleString('tr-TR')} arası olmalı).`,
          };
        }
      }
      return { ok: true, value: sanitizeEconomy(raw) };
    }
    case STORAGE_KEY_ARENAS:
      if (!isPlainObject(raw)) return { ok: false, error: 'Ortam verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeArenaState(raw) };
    case STORAGE_KEY_EQUIPMENT:
      if (!isPlainObject(raw)) return { ok: false, error: 'Ekipman verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeEquipmentState(raw) };
    case STORAGE_KEY_DECORATIONS:
      if (!isPlainObject(raw)) return { ok: false, error: 'Dekorasyon verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeDecorationState(raw) };
    case STORAGE_KEY_CHARACTER:
      if (!isPlainObject(raw)) return { ok: false, error: 'Karakter verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeCharacterData(raw as Partial<CharacterData>) };
    case STORAGE_KEY_SETTINGS:
      if (!isPlainObject(raw)) return { ok: false, error: 'Ayarlar verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeGameSettings(raw as Partial<GameSettings>) };
    case 'spinroom.profile':
      if (!isPlainObject(raw)) return { ok: false, error: 'Profil verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeProfile(raw) };
    case STORAGE_KEY_TOURNAMENT:
      if (!isPlainObject(raw)) return { ok: false, error: 'Turnuva verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeTournament(raw) };
    case STORAGE_KEY_TOURNAMENT_V2:
      if (!isPlainObject(raw)) return { ok: false, error: 'Turnuva ağacı verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeBracketState(raw) };
    case STORAGE_KEY_TRICKSHOT:
      if (!isPlainObject(raw)) return { ok: false, error: 'Trick Shot verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeTrickShotProgress(raw) };
    case STORAGE_KEY_ACHIEVEMENTS:
      if (!isPlainObject(raw)) return { ok: false, error: 'Başarım verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeAchievements(raw) };
    case STORAGE_KEY_CUSTOM_DESIGN:
      if (!isPlainObject(raw)) return { ok: false, error: 'Özel tasarım verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeCustomDesignState(raw) };
    case STORAGE_KEY_TUTORIAL:
      if (!isPlainObject(raw)) return { ok: false, error: 'Eğitim verisi geçersiz formatta.' };
      return { ok: true, value: sanitizeTutorialState(raw) };
    case 'spinroom.hasSeenIntro':
      return { ok: true, value: raw === '1' || raw === true ? '1' : '0' };
  }
}

export function buildSaveBundle(
  storage: StorageLike | null = getDefaultStorage(),
  nowIso: string = new Date().toISOString(),
): SpinRoomSaveBundle {
  const data: Partial<Record<ExportableSaveKey, unknown>> = {};
  if (storage) {
    for (const key of EXPORTABLE_SAVE_KEYS) {
      const raw = storage.getItem(key);
      if (raw === null) continue;
      if (key === 'spinroom.hasSeenIntro') {
        data[key] = raw === '1' ? '1' : '0';
        continue;
      }
      try {
        const parsed = JSON.parse(raw);
        const sanitized = sanitizeSaveEntry(key, parsed);
        if (sanitized.ok) {
          data[key] = sanitized.value;
        }
      } catch {
        // Bozuk tekil anahtarı dışa aktarmada atla
      }
    }
  }
  const core = {
    app: 'SpinRoom' as const,
    schemaVersion: SAVE_SCHEMA_VERSION as 1,
    exportedAt: nowIso,
    data,
  };
  return {
    ...core,
    checksum: computeSaveChecksum(core),
  };
}

export function exportSaveJson(storage?: StorageLike | null): string {
  return JSON.stringify(buildSaveBundle(storage), null, 2);
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSaveCode(bundle: SpinRoomSaveBundle): string {
  return `${SAVE_CODE_PREFIX}${toBase64Url(JSON.stringify(bundle))}`;
}

export function exportSaveCode(storage?: StorageLike | null): string {
  return encodeSaveCode(buildSaveBundle(storage));
}

export function buildSavePreview(bundle: SpinRoomSaveBundle): SavePreviewSummary {
  const econ = bundle.data[STORAGE_KEY_ECONOMY] as { coins?: number } | undefined;
  const prof = bundle.data['spinroom.profile'] as { wins?: number; trophies?: number } | undefined;
  const trick = bundle.data[STORAGE_KEY_TRICKSHOT] as
    | { starsByLevel?: Record<string, number> }
    | undefined;
  const ach = bundle.data[STORAGE_KEY_ACHIEVEMENTS] as
    | { unlocked?: Record<string, number> }
    | undefined;

  const trickShotStars = trick?.starsByLevel
    ? Object.values(trick.starsByLevel).reduce((acc, n) => acc + (typeof n === 'number' ? n : 0), 0)
    : null;
  const achievementsUnlocked = ach?.unlocked ? Object.keys(ach.unlocked).length : null;

  return {
    keyCount: Object.keys(bundle.data).length,
    exportedAt: bundle.exportedAt,
    coins: typeof econ?.coins === 'number' ? econ.coins : null,
    wins: typeof prof?.wins === 'number' ? prof.wins : null,
    trophies: typeof prof?.trophies === 'number' ? prof.trophies : null,
    trickShotStars,
    achievementsUnlocked,
  };
}

/**
 * Validates either a raw JSON backup or a compact SPINROOM1.<code> string.
 * Enforces size limit, version check, checksum match, strict key allowlist,
 * and schema/range validation before allowing import.
 */
export function validateAndParseSave(rawInput: string): SaveParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'İçe aktarılacak kayıt kodu veya JSON boş.' };
  }
  if (trimmed.length > MAX_SAVE_BYTES) {
    return { ok: false, error: 'Kayıt dosyası boyut sınırını aşıyor.' };
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(SAVE_CODE_PREFIX)) {
    try {
      jsonText = fromBase64Url(trimmed.slice(SAVE_CODE_PREFIX.length));
    } catch {
      return { ok: false, error: 'Kayıt kodu çözülemedi. Kod eksik veya bozuk olabilir.' };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'JSON formatı bozuk. Geçerli bir SpinRoom yedeği girin.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Kayıt yapısı geçersiz.' };
  }
  if (parsed.app !== 'SpinRoom') {
    return { ok: false, error: 'Bu dosya bir SpinRoom kaydı değil.' };
  }
  if (parsed.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Desteklenmeyen kayıt sürümü: ${String(parsed.schemaVersion)}.`,
    };
  }
  if (typeof parsed.exportedAt !== 'string' || Number.isNaN(Date.parse(parsed.exportedAt))) {
    return { ok: false, error: 'Kayıt tarihi geçersiz.' };
  }
  if (typeof parsed.checksum !== 'string' || !/^[0-9a-f]{8}$/.test(parsed.checksum)) {
    return { ok: false, error: 'Doğrulama kodu (checksum) eksik veya geçersiz.' };
  }
  if (!isPlainObject(parsed.data)) {
    return { ok: false, error: 'Kayıt içeriği (data) geçersiz.' };
  }

  // Verify checksum against exact raw payload data before sanitizing
  const rawDataForHash: Partial<Record<ExportableSaveKey, unknown>> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (ALLOWED_KEY_SET.has(k)) {
      rawDataForHash[k as ExportableSaveKey] = v;
    } else {
      return {
        ok: false,
        error: `Kayıt dosyasında desteklenmeyen alan bulundu (${k}).`,
      };
    }
  }

  const expectedChecksum = computeSaveChecksum({
    app: 'SpinRoom',
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: parsed.exportedAt,
    data: rawDataForHash,
  });

  if (parsed.checksum !== expectedChecksum) {
    return {
      ok: false,
      error: 'Bütünlük kontrolü başarısız! Kayıt değiştirilmiş veya bozulmuş olabilir.',
    };
  }

  const cleanData: Partial<Record<ExportableSaveKey, unknown>> = {};
  for (const [k, v] of Object.entries(rawDataForHash)) {
    const key = k as ExportableSaveKey;
    const res = sanitizeSaveEntry(key, v);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    cleanData[key] = res.value;
  }

  if (Object.keys(cleanData).length === 0) {
    return { ok: false, error: 'Yedek dosyasında aktarılacak veri bulunamadı.' };
  }

  const bundle: SpinRoomSaveBundle = {
    app: 'SpinRoom',
    schemaVersion: 1,
    exportedAt: parsed.exportedAt,
    checksum: parsed.checksum,
    data: cleanData,
  };

  return {
    ok: true,
    bundle,
    summary: buildSavePreview(bundle),
  };
}

export function applyImportedSave(
  bundle: SpinRoomSaveBundle,
  storage: StorageLike | null = getDefaultStorage(),
): ExportableSaveKey[] {
  if (!storage) return [];
  const written: ExportableSaveKey[] = [];
  for (const key of EXPORTABLE_SAVE_KEYS) {
    if (!(key in bundle.data)) continue;
    const value = bundle.data[key];
    if (key === 'spinroom.hasSeenIntro') {
      storage.setItem(key, value === '1' ? '1' : '0');
    } else {
      storage.setItem(key, JSON.stringify(value));
    }
    written.push(key);
  }
  return written;
}

export function downloadSaveFile(storage?: StorageLike | null): string {
  const json = exportSaveJson(storage);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `spinroom-yedek-${dateStamp}.json`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
