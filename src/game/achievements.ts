import { grantIdempotentReward } from './economy';

export const STORAGE_KEY_ACHIEVEMENTS = 'spinroom.achievements';

export type AchievementId =
  | 'first_win'
  | 'streak_10'
  | 'smash_120'
  | 'trickshot_10'
  | 'tournament_champ'
  | 'rally_20';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  desc: string;
  coinReward: number;
  colorHex: number;
}

export const ACHIEVEMENTS_CONFIG: readonly AchievementDef[] = [
  {
    id: 'first_win',
    title: 'İlk Zafer',
    desc: 'İlk tek oyunculu maçını kazan.',
    coinReward: 40,
    colorHex: 0x38bdf8,
  },
  {
    id: 'streak_10',
    title: '10 Maçlık Seri',
    desc: 'Üst üste 10 galibiyet serisine ulaş.',
    coinReward: 150,
    colorHex: 0xf43f5e,
  },
  {
    id: 'smash_120',
    title: '120 km/s Smaç',
    desc: 'En az 120 km/s hızında bir smaç vur.',
    coinReward: 120,
    colorHex: 0xf59e0b,
  },
  {
    id: 'trickshot_10',
    title: 'Bardak Ustası',
    desc: 'Trick Shot modunda toplam 10 yıldız topla.',
    coinReward: 100,
    colorHex: 0x10b981,
  },
  {
    id: 'rally_20',
    title: 'Maraton Rallisi',
    desc: 'Tek sayıda 20 vuruşluk ralliye ulaş.',
    coinReward: 90,
    colorHex: 0x8b5cf6,
  },
  {
    id: 'tournament_champ',
    title: 'Şampiyona Kupası',
    desc: '8’li Turnuvada şampiyon ol.',
    coinReward: 200,
    colorHex: 0xeab308,
  },
];

export interface AchievementState {
  unlocked: Partial<Record<AchievementId, number>>;
  maxSmashKmh: number;
  maxRally: number;
}

export const DEFAULT_ACHIEVEMENTS_STATE: AchievementState = {
  unlocked: {},
  maxSmashKmh: 0,
  maxRally: 0,
};

const VALID_IDS = new Set<string>(ACHIEVEMENTS_CONFIG.map((a) => a.id));

export function sanitizeAchievements(raw: unknown): AchievementState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const unlocked: Partial<Record<AchievementId, number>> = {};
  if (src.unlocked && typeof src.unlocked === 'object') {
    for (const [k, v] of Object.entries(src.unlocked as Record<string, unknown>)) {
      if (VALID_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        unlocked[k as AchievementId] = v;
      }
    }
  }
  const maxSmashKmh =
    typeof src.maxSmashKmh === 'number' && Number.isFinite(src.maxSmashKmh)
      ? Math.max(0, Math.min(200, Math.round(src.maxSmashKmh)))
      : 0;
  const maxRally =
    typeof src.maxRally === 'number' && Number.isFinite(src.maxRally)
      ? Math.max(0, Math.floor(src.maxRally))
      : 0;
  return { unlocked, maxSmashKmh, maxRally };
}

export function loadAchievements(): AchievementState {
  try {
    return sanitizeAchievements(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_ACHIEVEMENTS) ?? '{}'),
    );
  } catch {
    return { unlocked: {}, maxSmashKmh: 0, maxRally: 0 };
  }
}

export function saveAchievements(state: AchievementState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY_ACHIEVEMENTS,
      JSON.stringify(sanitizeAchievements(state)),
    );
  } catch {
    // depolama kapalıysa sessiz geç
  }
}

export function unlockAchievementPure(
  state: AchievementState,
  id: AchievementId,
  now = Date.now(),
): { state: AchievementState; newlyUnlocked: boolean } {
  if (state.unlocked[id]) {
    return { state, newlyUnlocked: false };
  }
  return {
    state: {
      ...state,
      unlocked: { ...state.unlocked, [id]: now },
    },
    newlyUnlocked: true,
  };
}

export function unlockAchievement(id: AchievementId): {
  newlyUnlocked: boolean;
  grantedCoins: number;
  state: AchievementState;
} {
  const cur = loadAchievements();
  const res = unlockAchievementPure(cur, id);
  if (!res.newlyUnlocked) {
    return { newlyUnlocked: false, grantedCoins: 0, state: cur };
  }
  saveAchievements(res.state);
  const def = ACHIEVEMENTS_CONFIG.find((a) => a.id === id);
  const coins = def ? grantIdempotentReward(`ach:${id}`, def.coinReward).granted : 0;
  return { newlyUnlocked: true, grantedCoins: coins, state: res.state };
}

export function recordAchievementMetrics(metrics: {
  wins?: number;
  bestStreak?: number;
  smashKmh?: number;
  rally?: number;
  trickShotStars?: number;
  championships?: number;
}): { newlyUnlocked: AchievementId[]; state: AchievementState } {
  const cur = loadAchievements();
  let next: AchievementState = {
    ...cur,
    maxSmashKmh: Math.max(cur.maxSmashKmh, Math.round(metrics.smashKmh ?? 0)),
    maxRally: Math.max(cur.maxRally, Math.floor(metrics.rally ?? 0)),
  };
  saveAchievements(next);

  const checks: Array<[AchievementId, boolean]> = [
    ['first_win', (metrics.wins ?? 0) >= 1],
    ['streak_10', (metrics.bestStreak ?? 0) >= 10],
    ['smash_120', next.maxSmashKmh >= 120],
    ['rally_20', next.maxRally >= 20],
    ['trickshot_10', (metrics.trickShotStars ?? 0) >= 10],
    ['tournament_champ', (metrics.championships ?? 0) >= 1],
  ];

  const newlyUnlocked: AchievementId[] = [];
  for (const [id, ok] of checks) {
    if (ok && !next.unlocked[id]) {
      const res = unlockAchievement(id);
      if (res.newlyUnlocked) {
        newlyUnlocked.push(id);
        next = res.state;
      }
    }
  }
  return { newlyUnlocked, state: next };
}
