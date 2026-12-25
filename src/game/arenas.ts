import { ECONOMY_CONFIG, loadEconomy, saveEconomy, spendCoins } from './economy';
import type { ArenaId } from './types';

export const STORAGE_KEY_ARENAS = 'spinroom.arenas';

export interface ArenaCatalogItem {
  id: ArenaId;
  ad: string;
  aciklama: string;
  fiyat: number;
  vurguRengi: string;
  etiket: string;
  /** Ortam ambiyans rengi (mağaza kartı önizleme gradyanı) */
  kartBg: string;
}

export const ARENAS: ArenaCatalogItem[] = [
  {
    id: 'living_room',
    ad: 'Modern Ev Salonu',
    aciklama: 'Sıcak meşe parke, gün ışığı alan pencereler ve konforlu oturma alanı.',
    fiyat: ECONOMY_CONFIG.arenas.living_room,
    vurguRengi: '#60a5fa',
    etiket: 'Varsayılan',
    kartBg: 'linear-gradient(135deg, #5a4c3e 0%, #8f7e69 55%, #304258 100%)',
  },
  {
    id: 'rooftop_night',
    ad: 'Gece Çatı Terası',
    aciklama: 'Sıcak dize ışıklar, şehir silüeti ve serin akşam esintisi.',
    fiyat: ECONOMY_CONFIG.arenas.rooftop_night,
    vurguRengi: '#fbbf24',
    etiket: 'Gece',
    kartBg: 'linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #7c4a1d 100%)',
  },
  {
    id: 'neon_loft',
    ad: 'Retro Neon Loft',
    aciklama: 'Tuğla duvarlar, ahşap zemin ve yumuşak pembe-turkuaz LED vurgular.',
    fiyat: ECONOMY_CONFIG.arenas.neon_loft,
    vurguRengi: '#f472b6',
    etiket: 'Oyun Salonu',
    kartBg: 'linear-gradient(135deg, #27122f 0%, #172544 55%, #0f4c5c 100%)',
  },
  {
    id: 'sunny_park',
    ad: 'Güneşli Bahçe / Park',
    aciklama: 'Gündüz gökyüzü, çim ve ağaç silüetleri, açık hava ışığı ve doğa sesi.',
    fiyat: ECONOMY_CONFIG.arenas.sunny_park,
    vurguRengi: '#4ade80',
    etiket: 'Dış Mekan',
    kartBg: 'linear-gradient(135deg, #38bdf8 0%, #86efac 55%, #166534 100%)',
  },
];

export interface ArenaStorageState {
  unlocked: ArenaId[];
  selected: ArenaId;
}

const VALID_ARENA_IDS = new Set<ArenaId>(ARENAS.map((a) => a.id));

export function getArenaById(id: ArenaId): ArenaCatalogItem {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}

export function sanitizeArenaState(raw: unknown): ArenaStorageState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(src.unlocked)
    ? src.unlocked.filter((id): id is ArenaId => typeof id === 'string' && VALID_ARENA_IDS.has(id as ArenaId))
    : [];
  const unlockedSet = new Set<ArenaId>(['living_room', ...list]);
  const rawSel = typeof src.selected === 'string' ? (src.selected as ArenaId) : 'living_room';
  const selected: ArenaId = VALID_ARENA_IDS.has(rawSel) && unlockedSet.has(rawSel) ? rawSel : 'living_room';
  return {
    unlocked: Array.from(unlockedSet),
    selected,
  };
}

export function loadArenaState(): ArenaStorageState {
  try {
    return sanitizeArenaState(JSON.parse(window.localStorage.getItem(STORAGE_KEY_ARENAS) ?? '{}'));
  } catch {
    return { unlocked: ['living_room'], selected: 'living_room' };
  }
}

export function saveArenaState(state: ArenaStorageState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_ARENAS, JSON.stringify(sanitizeArenaState(state)));
  } catch {
    // depolama kapalı
  }
}

export function purchaseArena(id: ArenaId): {
  ok: boolean;
  reason?: 'already_unlocked' | 'insufficient_coins';
  coins: number;
  arenaState: ArenaStorageState;
} {
  const item = getArenaById(id);
  const arenaState = loadArenaState();
  const eco = loadEconomy();

  if (arenaState.unlocked.includes(id)) {
    return { ok: false, reason: 'already_unlocked', coins: eco.coins, arenaState };
  }
  const spend = spendCoins(eco, item.fiyat);
  if (!spend.ok) {
    return { ok: false, reason: 'insufficient_coins', coins: eco.coins, arenaState };
  }

  const nextArenaState: ArenaStorageState = {
    unlocked: Array.from(new Set<ArenaId>([...arenaState.unlocked, id])),
    selected: id,
  };
  saveEconomy(spend.state);
  saveArenaState(nextArenaState);
  return { ok: true, coins: spend.state.coins, arenaState: nextArenaState };
}

export function selectArena(id: ArenaId): ArenaStorageState {
  const current = loadArenaState();
  if (!current.unlocked.includes(id)) return current;
  const next: ArenaStorageState = { ...current, selected: id };
  saveArenaState(next);
  return next;
}
