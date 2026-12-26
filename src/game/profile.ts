import { applyMatchReward, loadEconomy, saveEconomy } from './economy';

export type OpponentId = 'can' | 'deniz' | 'kerem';

export interface OpponentRecord {
  wins: number;
  losses: number;
}

export type DailyTaskKey = 'rally' | 'aces' | 'clean' | 'juggle';

export interface Daily {
  date: string;
  rally: number;
  aces: number;
  clean: number;
  juggle: number;
  claimed: DailyTaskKey[];
}

export interface Profile {
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  trophies: number;
  opponents: Record<OpponentId, OpponentRecord>;
  bestJuggle: number;
  bestSpeedKmh: number;
  bestRally: number;
  bestDartDarts?: number;
  bestStoneSkips?: number;
  arenaPlays: Record<string, number>;
  daily: Daily;
}

export const DAILY_TASKS = [
  { key: 'rally', target: 10, label: '10 vuruşluk ralli yap', rewardCoins: 40 },
  { key: 'aces', target: 2, label: 'Bir maçta 2 as at', rewardCoins: 50 },
  { key: 'clean', target: 1, label: 'Rakibe en çok 2 sayı verip kazan', rewardCoins: 65 },
  { key: 'juggle', target: 5, label: '5 kez top sektir', rewardCoins: 35 },
] as const;

export type DailyTaskDef = (typeof DAILY_TASKS)[number];

const VALID_DAILY_KEYS = new Set<DailyTaskKey>(['rally', 'aces', 'clean', 'juggle']);

export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD tarihine göre deterministik olarak 3 günlük görev seçer. */
export function getActiveDailyTasks(dateStr = today()): DailyTaskDef[] {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  const skipIdx = hash % DAILY_TASKS.length;
  return DAILY_TASKS.filter((_, idx) => idx !== skipIdx);
}

const emptyDaily = (date = today()): Daily => ({
  date,
  rally: 0,
  aces: 0,
  clean: 0,
  juggle: 0,
  claimed: [],
});

export const dailyFor = (p: Profile, dateStr = today()): Daily =>
  p.daily.date === dateStr ? p.daily : emptyDaily(dateStr);

/** Günün en iyi değerlerini saklar */
export function recordDaily(values: Partial<Omit<Daily, 'date' | 'claimed'>>): void {
  try {
    const p = loadProfile();
    const cur = dailyFor(p);
    const daily: Daily = { ...cur, claimed: [...cur.claimed] };
    for (const k of ['rally', 'aces', 'clean', 'juggle'] as const) {
      daily[k] = Math.max(daily[k], nonNegInt(values[k]));
    }
    const bestJuggle = Math.max(p.bestJuggle, nonNegInt(values.juggle));
    const bestRally = Math.max(p.bestRally, nonNegInt(values.rally));
    localStorage.setItem(KEY, JSON.stringify({ ...p, daily, bestJuggle, bestRally }));
  } catch {
    /* depolama kapalı */
  }
}

export function canClaimDailyTask(p: Profile, key: DailyTaskKey, dateStr = today()): boolean {
  const active = getActiveDailyTasks(dateStr);
  const task = active.find((t) => t.key === key);
  if (!task) return false;
  const d = dailyFor(p, dateStr);
  return d[key] >= task.target && !d.claimed.includes(key);
}

/** Saf fonksiyon: görevi tek seferlik olarak "alındı" işaretler. */
export function applyDailyTaskClaim(
  p: Profile,
  key: DailyTaskKey,
  dateStr = today(),
): { ok: boolean; profile: Profile; rewardCoins: number } {
  const active = getActiveDailyTasks(dateStr);
  const task = active.find((t) => t.key === key);
  if (!task) return { ok: false, profile: p, rewardCoins: 0 };
  const d = dailyFor(p, dateStr);
  if (d[key] < task.target || d.claimed.includes(key)) {
    return { ok: false, profile: p, rewardCoins: 0 };
  }
  const nextDaily: Daily = {
    ...d,
    date: dateStr,
    claimed: [...d.claimed, key],
  };
  return {
    ok: true,
    profile: { ...p, daily: nextDaily },
    rewardCoins: task.rewardCoins,
  };
}

/** Günlük görev ödülünü profil + ekonomi claim kilidiyle tek seferlik verir. */
export function claimDailyTaskReward(
  key: DailyTaskKey,
  dateStr = today(),
): { ok: boolean; coins: number; granted: number; profile: Profile } {
  const current = loadProfile();
  const res = applyDailyTaskClaim(current, key, dateStr);
  const eco = loadEconomy();
  if (!res.ok) {
    return { ok: false, coins: eco.coins, granted: 0, profile: current };
  }
  const ledgerId = `daily:${dateStr}:${key}`;
  const ecoRes = applyMatchReward(eco, ledgerId, {
    base: res.rewardCoins,
    rallyBonus: 0,
    total: res.rewardCoins,
    reason: 'Günlük Görev Ödülü',
  });
  try {
    localStorage.setItem(KEY, JSON.stringify(res.profile));
  } catch {
    /* depolama kapalı */
  }
  if (!ecoRes.duplicate) {
    saveEconomy(ecoRes.state);
  }
  return {
    ok: true,
    coins: ecoRes.state.coins,
    granted: ecoRes.granted,
    profile: res.profile,
  };
}

const KEY = 'spinroom.profile';

function emptyOpponents(): Record<OpponentId, OpponentRecord> {
  return {
    can: { wins: 0, losses: 0 },
    deniz: { wins: 0, losses: 0 },
    kerem: { wins: 0, losses: 0 },
  };
}

function createEmptyProfile(): Profile {
  return {
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    trophies: 0,
    opponents: emptyOpponents(),
    bestJuggle: 0,
    bestSpeedKmh: 0,
    bestRally: 0,
    arenaPlays: {},
    daily: emptyDaily(''),
  };
}

export function applyResult(
  p: Profile,
  won: boolean,
  opponentId?: OpponentId,
  arenaId?: string,
): Profile {
  const streak = won ? p.streak + 1 : 0;
  const opponents: Record<OpponentId, OpponentRecord> = {
    can: { ...p.opponents.can },
    deniz: { ...p.opponents.deniz },
    kerem: { ...p.opponents.kerem },
  };
  if (opponentId && opponentId in opponents) {
    opponents[opponentId] = {
      wins: opponents[opponentId].wins + (won ? 1 : 0),
      losses: opponents[opponentId].losses + (won ? 0 : 1),
    };
  }
  const arenaPlays: Record<string, number> = { ...p.arenaPlays };
  if (arenaId && arenaId.length > 0) {
    arenaPlays[arenaId] = nonNegInt(arenaPlays[arenaId]) + 1;
  }
  return {
    ...p,
    wins: p.wins + (won ? 1 : 0),
    losses: p.losses + (won ? 0 : 1),
    streak,
    bestStreak: Math.max(p.bestStreak, streak),
    trophies: p.trophies,
    opponents,
    arenaPlays,
  };
}

export function getFavoriteArenaId(p: Profile): string | null {
  let bestId: string | null = null;
  let bestCount = 0;
  for (const [id, count] of Object.entries(p.arenaPlays ?? {})) {
    const n = nonNegInt(count);
    if (n > bestCount) {
      bestCount = n;
      bestId = id;
    }
  }
  return bestId;
}

export function applyTournamentTrophy(p: Profile): Profile {
  return {
    ...p,
    trophies: p.trophies + 1,
    opponents: {
      can: { ...p.opponents.can },
      deniz: { ...p.opponents.deniz },
      kerem: { ...p.opponents.kerem },
    },
  };
}

export const badges = (p: Profile): string[] =>
  [
    p.wins >= 1 && 'İlk Galibiyet',
    p.bestStreak >= 3 && '3 Maçlık Seri',
    p.wins >= 10 && '10 Galibiyet',
    p.trophies >= 1 && 'Turnuva Şampiyonu',
  ].filter(Boolean) as string[];

function nonNegInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export function sanitizeProfile(raw: unknown): Profile {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const streak = nonNegInt(src.streak);
  const bestStreak = Math.max(streak, nonNegInt(src.bestStreak));
  const rawOpp =
    src.opponents && typeof src.opponents === 'object'
      ? (src.opponents as Record<string, unknown>)
      : {};
  const opponents = emptyOpponents();
  for (const id of ['can', 'deniz', 'kerem'] as const) {
    const rec =
      rawOpp[id] && typeof rawOpp[id] === 'object'
        ? (rawOpp[id] as Record<string, unknown>)
        : {};
    opponents[id] = {
      wins: nonNegInt(rec.wins),
      losses: nonNegInt(rec.losses),
    };
  }
  const rawPlays =
    src.arenaPlays && typeof src.arenaPlays === 'object'
      ? (src.arenaPlays as Record<string, unknown>)
      : {};
  const arenaPlays: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawPlays)) {
    const n = nonNegInt(v);
    if (k.length > 0 && n > 0) arenaPlays[k] = n;
  }
  const d = (src.daily && typeof src.daily === 'object' ? src.daily : {}) as Record<string, unknown>;
  const claimed = Array.isArray(d.claimed)
    ? Array.from(
        new Set(
          d.claimed.filter(
            (k): k is DailyTaskKey => typeof k === 'string' && VALID_DAILY_KEYS.has(k as DailyTaskKey),
          ),
        ),
      )
    : [];
  const rally = nonNegInt(d.rally);
  const dartRec = nonNegInt(src.bestDartDarts);
  const stoneRec = nonNegInt(src.bestStoneSkips);
  const result: Profile = {
    bestJuggle: nonNegInt(src.bestJuggle),
    bestSpeedKmh: nonNegInt(src.bestSpeedKmh),
    bestRally: Math.max(rally, nonNegInt(src.bestRally)),
    arenaPlays,
    daily: {
      date: typeof d.date === 'string' ? d.date : '',
      rally,
      aces: nonNegInt(d.aces),
      clean: nonNegInt(d.clean),
      juggle: nonNegInt(d.juggle),
      claimed,
    },
    wins: nonNegInt(src.wins),
    losses: nonNegInt(src.losses),
    streak,
    bestStreak,
    trophies: nonNegInt(src.trophies),
    opponents,
  };
  if (dartRec > 0) result.bestDartDarts = dartRec;
  if (stoneRec > 0) result.bestStoneSkips = stoneRec;
  return result;
}

export function loadProfile(): Profile {
  try {
    return sanitizeProfile(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return createEmptyProfile();
  }
}

export function recordProfileRecords(patch: {
  speedKmh?: number;
  rally?: number;
  dartDarts?: number;
  stoneSkips?: number;
}): void {
  try {
    const p = loadProfile();
    const nextSpeed = Math.max(p.bestSpeedKmh, nonNegInt(patch.speedKmh));
    const nextRally = Math.max(p.bestRally, nonNegInt(patch.rally));
    const candDart = nonNegInt(patch.dartDarts);
    const nextDart =
      candDart > 0
        ? p.bestDartDarts
          ? Math.min(p.bestDartDarts, candDart)
          : candDart
        : p.bestDartDarts;
    const candStone = nonNegInt(patch.stoneSkips);
    const nextStone =
      candStone > 0 ? Math.max(p.bestStoneSkips ?? 0, candStone) : p.bestStoneSkips;

    if (
      nextSpeed === p.bestSpeedKmh &&
      nextRally === p.bestRally &&
      nextDart === p.bestDartDarts &&
      nextStone === p.bestStoneSkips
    ) {
      return;
    }
    const updated: Profile = {
      ...p,
      bestSpeedKmh: nextSpeed,
      bestRally: nextRally,
    };
    if (nextDart && nextDart > 0) updated.bestDartDarts = nextDart;
    if (nextStone && nextStone > 0) updated.bestStoneSkips = nextStone;
    localStorage.setItem(KEY, JSON.stringify(updated));
  } catch {
    /* depolama kapalı */
  }
}

export function recordMatch(won: boolean, opponentId?: OpponentId, arenaId?: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(applyResult(loadProfile(), won, opponentId, arenaId)));
  } catch {
    /* depolama kapalı */
  }
}

export function recordTournamentTrophy(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(applyTournamentTrophy(loadProfile())));
  } catch {
    /* depolama kapalı */
  }
}

