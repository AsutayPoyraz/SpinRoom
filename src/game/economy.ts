import type { OpponentLevel } from './types.ts';

export const STORAGE_KEY_ECONOMY = 'spinroom.economy';

export const ECONOMY_CONFIG = {
  rewards: {
    aiWin: {
      Kolay: 50,
      Orta: 100,
      Zor: 175,
    } as Record<OpponentLevel, number>,
    onlineWin: 200,
    /** Opsiyonel teselli ödülü (maçı kaybetme) */
    consolationLoss: 15,
    /** En uzun ralli başına ekstra bonus (her 5 vuruşta +5, üst sınırla) */
    rallyBonusThreshold: 5,
    rallyBonusPerTier: 5,
    rallyBonusCap: 25,
  },
  arenas: {
    living_room: 0,
    rooftop_night: 250,
    neon_loft: 500,
    sunny_park: 850,
  },
} as const;

export type RewardMode = 'ai' | 'online';

export interface MatchRewardBreakdown {
  base: number;
  rallyBonus: number;
  total: number;
  reason: string;
}

export interface EconomyState {
  coins: number;
  redeemedMatchIds: string[];
}

const MAX_REDEEMED_IDS = 60;

function nonNegInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export function sanitizeEconomy(raw: unknown): EconomyState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const ids = Array.isArray(src.redeemedMatchIds)
    ? src.redeemedMatchIds
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
        .slice(-MAX_REDEEMED_IDS)
    : [];
  return {
    coins: nonNegInt(src.coins),
    redeemedMatchIds: ids,
  };
}

export function loadEconomy(): EconomyState {
  try {
    return sanitizeEconomy(JSON.parse(window.localStorage.getItem(STORAGE_KEY_ECONOMY) ?? '{}'));
  } catch {
    return { coins: 0, redeemedMatchIds: [] };
  }
}

export function saveEconomy(state: EconomyState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_ECONOMY, JSON.stringify(sanitizeEconomy(state)));
  } catch {
    // depolama kapalıysa sessiz geç
  }
}

export function calculateMatchReward(
  mode: RewardMode,
  won: boolean,
  opponentLevel: OpponentLevel,
  bestRally = 0,
): MatchRewardBreakdown {
  const cfg = ECONOMY_CONFIG.rewards;
  const base = won
    ? mode === 'online'
      ? cfg.onlineWin
      : cfg.aiWin[opponentLevel]
    : cfg.consolationLoss;

  const tiers = Math.floor(Math.max(0, bestRally) / cfg.rallyBonusThreshold);
  const rallyBonus = Math.min(cfg.rallyBonusCap, tiers * cfg.rallyBonusPerTier);

  const reason = won
    ? mode === 'online'
      ? 'Online 1v1 Galibiyeti'
      : `${opponentLevel} AI Galibiyeti`
    : 'Maç Katılım Ödülü';

  return {
    base,
    rallyBonus,
    total: base + rallyBonus,
    reason,
  };
}

/** Saf fonksiyon: aynı matchId iki kez ödüllendirilmez (duplicate/refresh koruması). */
export function applyMatchReward(
  state: EconomyState,
  matchId: string,
  reward: MatchRewardBreakdown,
): { state: EconomyState; granted: number; duplicate: boolean } {
  if (!matchId || state.redeemedMatchIds.includes(matchId)) {
    return { state, granted: 0, duplicate: true };
  }
  const granted = nonNegInt(reward.total);
  const nextIds = [...state.redeemedMatchIds, matchId].slice(-MAX_REDEEMED_IDS);
  return {
    state: {
      coins: state.coins + granted,
      redeemedMatchIds: nextIds,
    },
    granted,
    duplicate: false,
  };
}

export function rewardMatchOnce(
  matchId: string,
  mode: RewardMode,
  won: boolean,
  opponentLevel: OpponentLevel,
  bestRally = 0,
): { coins: number; granted: number; duplicate: boolean; breakdown: MatchRewardBreakdown } {
  const breakdown = calculateMatchReward(mode, won, opponentLevel, bestRally);
  const current = loadEconomy();
  const res = applyMatchReward(current, matchId, breakdown);
  if (!res.duplicate) {
    saveEconomy(res.state);
  }
  return {
    coins: res.state.coins,
    granted: res.granted,
    duplicate: res.duplicate,
    breakdown,
  };
}

/** Sunucu tarafından imzalanıp onaylanmış online ödülünü tek seferlik uygular. */
export function applyVerifiedOnlineReward(claim: {
  matchId: string;
  base: number;
  rallyBonus: number;
  total: number;
  reason: string;
  signature: string;
}): {
  ok: boolean;
  coins: number;
  granted: number;
  duplicate: boolean;
  breakdown: MatchRewardBreakdown;
} {
  const current = loadEconomy();
  if (
    !claim ||
    typeof claim.matchId !== 'string' ||
    claim.matchId.trim().length < 6 ||
    typeof claim.signature !== 'string' ||
    claim.signature.length < 16 ||
    !Number.isFinite(claim.total) ||
    claim.total < 0
  ) {
    return {
      ok: false,
      coins: current.coins,
      granted: 0,
      duplicate: false,
      breakdown: { base: 0, rallyBonus: 0, total: 0, reason: 'Geçersiz ödül imzası' },
    };
  }
  const base = nonNegInt(claim.base);
  const rallyBonus = nonNegInt(claim.rallyBonus);
  const total = Math.min(500, Math.max(nonNegInt(claim.total), base));
  const breakdown: MatchRewardBreakdown = {
    base,
    rallyBonus,
    total,
    reason: typeof claim.reason === 'string' && claim.reason ? claim.reason : 'Online 1v1 Galibiyeti',
  };
  const res = applyMatchReward(current, claim.matchId, breakdown);
  if (!res.duplicate) {
    saveEconomy(res.state);
  }
  return {
    ok: !res.duplicate,
    coins: res.state.coins,
    granted: res.granted,
    duplicate: res.duplicate,
    breakdown,
  };
}

export function spendCoins(
  state: EconomyState,
  amount: number,
): { ok: boolean; state: EconomyState } {
  const cost = nonNegInt(amount);
  if (state.coins < cost) {
    return { ok: false, state };
  }
  return {
    ok: true,
    state: {
      ...state,
      coins: state.coins - cost,
    },
  };
}

/** Tek seferlik, duplicate korumalı ödül coin ekler (Trick Shot, Turnuva, Başarım). */
export function grantIdempotentReward(
  rewardId: string,
  amount: number,
): { coins: number; granted: number; duplicate: boolean } {
  const current = loadEconomy();
  const safeAmount = nonNegInt(amount);
  if (!rewardId || safeAmount <= 0 || current.redeemedMatchIds.includes(rewardId)) {
    return { coins: current.coins, granted: 0, duplicate: true };
  }
  const next: EconomyState = {
    coins: current.coins + safeAmount,
    redeemedMatchIds: [...current.redeemedMatchIds, rewardId].slice(-MAX_REDEEMED_IDS),
  };
  saveEconomy(next);
  return { coins: next.coins, granted: safeAmount, duplicate: false };
}
