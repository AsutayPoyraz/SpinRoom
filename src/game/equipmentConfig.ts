import { loadEconomy, saveEconomy, spendCoins } from './economy';

export const STORAGE_KEY_EQUIPMENT = 'spinroom.equipment';

export type BladeId = 'classic_wood' | 'fast_carbon' | 'pro_allround' | 'golden_handle';
export type RubberId = 'standard_control' | 'tacky_spin' | 'defensive_chop';

export interface BladeConfig {
  id: BladeId;
  name: string;
  desc: string;
  price: number;
  speedMult: number;
  spinMult: number;
  controlMult: number;
  woodHex: number;
  handleHex: number;
  badgeColor: string;
  tournamentOnly?: boolean;
}

export interface RubberConfig {
  id: RubberId;
  name: string;
  desc: string;
  price: number;
  speedMult: number;
  spinMult: number;
  controlMult: number;
  magnusMult: number;
  topspinBias: number;
  rubberHex: number;
  badgeColor: string;
}

export const EQUIPMENT_CONFIG = {
  blades: [
    {
      id: 'classic_wood',
      name: 'Dengeli Başlangıç',
      desc: 'Doğal his ve güvenilir kontrol sunan klasik ahşap tahta',
      price: 0,
      speedMult: 1.0,
      spinMult: 1.0,
      controlMult: 1.08,
      woodHex: 0xc29362,
      handleHex: 0x6b4226,
      badgeColor: '#94a3b8',
    },
    {
      id: 'fast_carbon',
      name: 'Hızlı Karbon Tahta',
      desc: 'Yüksek geri tepme (restitution) ve agresif smaç gücü',
      price: 220,
      speedMult: 1.15,
      spinMult: 1.05,
      controlMult: 0.9,
      woodHex: 0x334155,
      handleHex: 0x0f172a,
      badgeColor: '#f59e0b',
    },
    {
      id: 'pro_allround',
      name: 'Pro Turnuva Tahtası',
      desc: 'Yüksek tempo ile dengeli kontrolü birleştiren üst seviye gövde',
      price: 360,
      speedMult: 1.08,
      spinMult: 1.12,
      controlMult: 1.12,
      woodHex: 0x854d27,
      handleHex: 0x1e3a8a,
      badgeColor: '#38bdf8',
    },
    {
      id: 'golden_handle',
      name: 'Altın Saplı Raket',
      desc: '8’li Turnuva Şampiyonlarına özel koleksiyon tahtası',
      price: 0,
      speedMult: 1.12,
      spinMult: 1.15,
      controlMult: 1.15,
      woodHex: 0x78350f,
      handleHex: 0xfacc15,
      badgeColor: '#facc15',
      tournamentOnly: true,
    },
  ] as readonly BladeConfig[],
  rubbers: [
    {
      id: 'standard_control',
      name: 'Standart Kontrol Lastiği',
      desc: 'Geniş hata toleransı ve dengeli top çıkışı',
      price: 0,
      speedMult: 1.0,
      spinMult: 1.0,
      controlMult: 1.1,
      magnusMult: 1.0,
      topspinBias: 0,
      rubberHex: 0xb91c1c,
      badgeColor: '#94a3b8',
    },
    {
      id: 'tacky_spin',
      name: 'Yapışkan Yüksek-Falso Lastik',
      desc: 'Güçlü falso transferi ve belirgin Magnus eğrisi',
      price: 260,
      speedMult: 1.06,
      spinMult: 1.32,
      controlMult: 0.92,
      magnusMult: 1.24,
      topspinBias: 0.48,
      rubberHex: 0xdc2626,
      badgeColor: '#f43f5e',
    },
    {
      id: 'defensive_chop',
      name: 'Defansif Kontrol Lastiği',
      desc: 'Yumuşak frenleme, uzun süzülme ve yüksek kontrol',
      price: 200,
      speedMult: 0.9,
      spinMult: 1.22,
      controlMult: 1.25,
      magnusMult: 1.14,
      topspinBias: -0.45,
      rubberHex: 0x1d4ed8,
      badgeColor: '#60a5fa',
    },
  ] as readonly RubberConfig[],
} as const;

export interface EffectiveEquipmentPhysics {
  speed: number;
  spin: number;
  control: number;
  magnus: number;
  topspinBias: number;
  equalized: boolean;
}

export const STANDARD_EQUAL_RACKET_STATS: EffectiveEquipmentPhysics = {
  speed: 1.0,
  spin: 1.0,
  control: 1.08,
  magnus: 1.0,
  topspinBias: 0,
  equalized: true,
};

export interface EquipmentStorageState {
  ownedBlades: BladeId[];
  ownedRubbers: RubberId[];
  equippedBlade: BladeId;
  equippedRubber: RubberId;
}

const VALID_BLADES = new Set<string>(EQUIPMENT_CONFIG.blades.map((b) => b.id));
const VALID_RUBBERS = new Set<string>(EQUIPMENT_CONFIG.rubbers.map((r) => r.id));

export function getBladeConfig(id: BladeId): BladeConfig {
  return EQUIPMENT_CONFIG.blades.find((b) => b.id === id) ?? EQUIPMENT_CONFIG.blades[0];
}

export function getRubberConfig(id: RubberId): RubberConfig {
  return EQUIPMENT_CONFIG.rubbers.find((r) => r.id === id) ?? EQUIPMENT_CONFIG.rubbers[0];
}

export function getEffectiveEquipmentPhysics(
  bladeId: BladeId,
  rubberId: RubberId,
  equalMode = false,
): EffectiveEquipmentPhysics {
  if (equalMode) {
    return { ...STANDARD_EQUAL_RACKET_STATS };
  }
  const blade = getBladeConfig(bladeId);
  const rubber = getRubberConfig(rubberId);
  return {
    speed: blade.speedMult * rubber.speedMult,
    spin: blade.spinMult * rubber.spinMult,
    control: blade.controlMult * rubber.controlMult,
    magnus: rubber.magnusMult,
    topspinBias: rubber.topspinBias,
    equalized: false,
  };
}

export function defaultEquipmentState(): EquipmentStorageState {
  return {
    ownedBlades: ['classic_wood'],
    ownedRubbers: ['standard_control'],
    equippedBlade: 'classic_wood',
    equippedRubber: 'standard_control',
  };
}

export function sanitizeEquipmentState(raw: unknown): EquipmentStorageState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const ownedBladesSet = new Set<BladeId>(['classic_wood']);
  if (Array.isArray(src.ownedBlades)) {
    for (const id of src.ownedBlades) {
      if (typeof id === 'string' && VALID_BLADES.has(id)) {
        ownedBladesSet.add(id as BladeId);
      }
    }
  }
  const ownedRubbersSet = new Set<RubberId>(['standard_control']);
  if (Array.isArray(src.ownedRubbers)) {
    for (const id of src.ownedRubbers) {
      if (typeof id === 'string' && VALID_RUBBERS.has(id)) {
        ownedRubbersSet.add(id as RubberId);
      }
    }
  }
  const equippedBlade =
    typeof src.equippedBlade === 'string' && ownedBladesSet.has(src.equippedBlade as BladeId)
      ? (src.equippedBlade as BladeId)
      : 'classic_wood';
  const equippedRubber =
    typeof src.equippedRubber === 'string' && ownedRubbersSet.has(src.equippedRubber as RubberId)
      ? (src.equippedRubber as RubberId)
      : 'standard_control';

  return {
    ownedBlades: Array.from(ownedBladesSet),
    ownedRubbers: Array.from(ownedRubbersSet),
    equippedBlade,
    equippedRubber,
  };
}

export function loadEquipmentState(): EquipmentStorageState {
  try {
    return sanitizeEquipmentState(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_EQUIPMENT) ?? '{}'),
    );
  } catch {
    return defaultEquipmentState();
  }
}

export function saveEquipmentState(state: EquipmentStorageState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY_EQUIPMENT,
      JSON.stringify(sanitizeEquipmentState(state)),
    );
  } catch {
    // depolama kapalı
  }
}

export function applyBladePurchase(
  state: EquipmentStorageState,
  coins: number,
  bladeId: BladeId,
): { ok: boolean; reason?: string; state: EquipmentStorageState; coins: number } {
  const cfg = getBladeConfig(bladeId);
  if (state.ownedBlades.includes(bladeId)) {
    return {
      ok: true,
      state: { ...state, equippedBlade: bladeId },
      coins,
    };
  }
  const spend = spendCoins({ coins, redeemedMatchIds: [] }, cfg.price);
  if (!spend.ok) {
    return { ok: false, reason: 'Yetersiz Coin.', state, coins };
  }
  return {
    ok: true,
    state: {
      ...state,
      ownedBlades: [...state.ownedBlades, bladeId],
      equippedBlade: bladeId,
    },
    coins: spend.state.coins,
  };
}

export function applyRubberPurchase(
  state: EquipmentStorageState,
  coins: number,
  rubberId: RubberId,
): { ok: boolean; reason?: string; state: EquipmentStorageState; coins: number } {
  const cfg = getRubberConfig(rubberId);
  if (state.ownedRubbers.includes(rubberId)) {
    return {
      ok: true,
      state: { ...state, equippedRubber: rubberId },
      coins,
    };
  }
  const spend = spendCoins({ coins, redeemedMatchIds: [] }, cfg.price);
  if (!spend.ok) {
    return { ok: false, reason: 'Yetersiz Coin.', state, coins };
  }
  return {
    ok: true,
    state: {
      ...state,
      ownedRubbers: [...state.ownedRubbers, rubberId],
      equippedRubber: rubberId,
    },
    coins: spend.state.coins,
  };
}

export function purchaseBlade(bladeId: BladeId) {
  const eco = loadEconomy();
  const cur = loadEquipmentState();
  const cfg = getBladeConfig(bladeId);
  if (cur.ownedBlades.includes(bladeId)) {
    const next = { ...cur, equippedBlade: bladeId };
    saveEquipmentState(next);
    return { ok: true, coins: eco.coins, state: next };
  }
  const spent = spendCoins(eco, cfg.price);
  if (cfg.tournamentOnly) {
    return {
      ok: false,
      reason: 'Bu raket 8’li Turnuvayı kazanınca açılır.',
      coins: eco.coins,
      state: cur,
    };
  }
  if (!spent.ok) {
    return { ok: false, reason: 'Yetersiz Coin.', coins: eco.coins, state: cur };
  }
  saveEconomy(spent.state);
  const next: EquipmentStorageState = {
    ...cur,
    ownedBlades: [...cur.ownedBlades, bladeId],
    equippedBlade: bladeId,
  };
  saveEquipmentState(next);
  return { ok: true, coins: spent.state.coins, state: next };
}

export function purchaseRubber(rubberId: RubberId) {
  const eco = loadEconomy();
  const cur = loadEquipmentState();
  const cfg = getRubberConfig(rubberId);
  if (cur.ownedRubbers.includes(rubberId)) {
    const next = { ...cur, equippedRubber: rubberId };
    saveEquipmentState(next);
    return { ok: true, coins: eco.coins, state: next };
  }
  const spent = spendCoins(eco, cfg.price);
  if (!spent.ok) {
    return { ok: false, reason: 'Yetersiz Coin.', coins: eco.coins, state: cur };
  }
  saveEconomy(spent.state);
  const next: EquipmentStorageState = {
    ...cur,
    ownedRubbers: [...cur.ownedRubbers, rubberId],
    equippedRubber: rubberId,
  };
  saveEquipmentState(next);
  return { ok: true, coins: spent.state.coins, state: next };
}

export function equipBlade(bladeId: BladeId): EquipmentStorageState {
  const cur = loadEquipmentState();
  if (!cur.ownedBlades.includes(bladeId)) return cur;
  const next = { ...cur, equippedBlade: bladeId };
  saveEquipmentState(next);
  return next;
}

export function equipRubber(rubberId: RubberId): EquipmentStorageState {
  const cur = loadEquipmentState();
  if (!cur.ownedRubbers.includes(rubberId)) return cur;
  const next = { ...cur, equippedRubber: rubberId };
  saveEquipmentState(next);
  return next;
}
