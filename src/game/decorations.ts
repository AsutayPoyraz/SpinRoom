import { loadEconomy, saveEconomy, spendCoins } from './economy';

export const STORAGE_KEY_DECORATIONS = 'spinroom.decorations';

export type DecorationId =
  | 'trophy_cabinet'
  | 'rug_geometric'
  | 'rug_emerald'
  | 'wall_clock'
  | 'sideboard_lamp';

export type RugStyle = 'classic' | 'geometric' | 'emerald';

export interface DecorationItem {
  id: DecorationId;
  name: string;
  desc: string;
  price: number;
  kind: 'toggle' | 'rug';
  rugStyle?: RugStyle;
}

export const DECORATION_ITEMS: readonly DecorationItem[] = [
  {
    id: 'trophy_cabinet',
    name: 'Altın Kupa Rafı',
    desc: 'Salon duvarındaki kupa rafını vurgulu çerçeve ve ışıkla parlatır',
    price: 150,
    kind: 'toggle',
  },
  {
    id: 'wall_clock',
    name: 'Minimal Duvar Saati',
    desc: 'Oturma alanı duvarına canlı akrep-yelkovanlı şık saat ekler',
    price: 90,
    kind: 'toggle',
  },
  {
    id: 'sideboard_lamp',
    name: 'Sıcak Masa Lambası',
    desc: 'Komodin üzerine dekoratif sıcak abajur yerleştirir',
    price: 110,
    kind: 'toggle',
  },
  {
    id: 'rug_geometric',
    name: 'Geometrik Halı',
    desc: 'Salon halısını modern krem-lacivert çizgili desenle yeniler',
    price: 120,
    kind: 'rug',
    rugStyle: 'geometric',
  },
  {
    id: 'rug_emerald',
    name: 'Zümrüt Modern Halı',
    desc: 'Salon halısına yumuşak zümrüt yeşili doku kazandırır',
    price: 160,
    kind: 'rug',
    rugStyle: 'emerald',
  },
] as const;

export interface DecorationStorageState {
  ownedIds: DecorationId[];
  enabledIds: DecorationId[];
  rugStyle: RugStyle;
}

const VALID_DECO = new Set<string>(DECORATION_ITEMS.map((d) => d.id));
const VALID_RUGS = new Set<string>(['classic', 'geometric', 'emerald']);

export function defaultDecorationState(): DecorationStorageState {
  return {
    ownedIds: [],
    enabledIds: [],
    rugStyle: 'classic',
  };
}

export function sanitizeDecorationState(raw: unknown): DecorationStorageState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const owned = new Set<DecorationId>();
  if (Array.isArray(src.ownedIds)) {
    for (const id of src.ownedIds) {
      if (typeof id === 'string' && VALID_DECO.has(id)) owned.add(id as DecorationId);
    }
  }
  const enabled = new Set<DecorationId>();
  if (Array.isArray(src.enabledIds)) {
    for (const id of src.enabledIds) {
      if (typeof id === 'string' && owned.has(id as DecorationId)) {
        enabled.add(id as DecorationId);
      }
    }
  }
  let rugStyle: RugStyle = 'classic';
  if (typeof src.rugStyle === 'string' && VALID_RUGS.has(src.rugStyle)) {
    if (
      src.rugStyle === 'classic' ||
      (src.rugStyle === 'geometric' && owned.has('rug_geometric')) ||
      (src.rugStyle === 'emerald' && owned.has('rug_emerald'))
    ) {
      rugStyle = src.rugStyle;
    }
  }
  return {
    ownedIds: Array.from(owned),
    enabledIds: Array.from(enabled),
    rugStyle,
  };
}

export function loadDecorationState(): DecorationStorageState {
  try {
    return sanitizeDecorationState(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_DECORATIONS) ?? '{}'),
    );
  } catch {
    return defaultDecorationState();
  }
}

export function saveDecorationState(state: DecorationStorageState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY_DECORATIONS,
      JSON.stringify(sanitizeDecorationState(state)),
    );
  } catch {
    // depolama kapalı
  }
}

export function purchaseDecoration(id: DecorationId): {
  ok: boolean;
  reason?: string;
  coins: number;
  state: DecorationStorageState;
} {
  const item = DECORATION_ITEMS.find((d) => d.id === id);
  const eco = loadEconomy();
  const cur = loadDecorationState();
  if (!item) return { ok: false, reason: 'Dekorasyon bulunamadı.', coins: eco.coins, state: cur };

  if (cur.ownedIds.includes(id)) {
    const next = toggleDecoration(id);
    return { ok: true, coins: eco.coins, state: next };
  }

  const spent = spendCoins(eco, item.price);
  if (!spent.ok) {
    return { ok: false, reason: 'Yetersiz Coin.', coins: eco.coins, state: cur };
  }
  saveEconomy(spent.state);
  const next: DecorationStorageState = {
    ownedIds: [...cur.ownedIds, id],
    enabledIds: item.kind === 'toggle' ? [...cur.enabledIds, id] : cur.enabledIds,
    rugStyle: item.kind === 'rug' && item.rugStyle ? item.rugStyle : cur.rugStyle,
  };
  saveDecorationState(next);
  return { ok: true, coins: spent.state.coins, state: next };
}

export function toggleDecoration(id: DecorationId): DecorationStorageState {
  const item = DECORATION_ITEMS.find((d) => d.id === id);
  const cur = loadDecorationState();
  if (!item || !cur.ownedIds.includes(id)) return cur;

  let next: DecorationStorageState;
  if (item.kind === 'rug' && item.rugStyle) {
    next = {
      ...cur,
      rugStyle: cur.rugStyle === item.rugStyle ? 'classic' : item.rugStyle,
    };
  } else {
    const active = cur.enabledIds.includes(id);
    next = {
      ...cur,
      enabledIds: active ? cur.enabledIds.filter((x) => x !== id) : [...cur.enabledIds, id],
    };
  }
  saveDecorationState(next);
  return next;
}

export function selectClassicRug(): DecorationStorageState {
  const cur = loadDecorationState();
  const next: DecorationStorageState = { ...cur, rugStyle: 'classic' };
  saveDecorationState(next);
  return next;
}
