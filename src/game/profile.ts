export type OpponentId = 'can' | 'deniz' | 'kerem';

export interface OpponentRecord {
  wins: number;
  losses: number;
}

export interface Profile {
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  trophies: number;
  opponents: Record<OpponentId, OpponentRecord>;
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
  return { wins: 0, losses: 0, streak: 0, bestStreak: 0, trophies: 0, opponents: emptyOpponents() };
}

export function applyResult(p: Profile, won: boolean, opponentId?: OpponentId): Profile {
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
  return {
    wins: p.wins + (won ? 1 : 0),
    losses: p.losses + (won ? 0 : 1),
    streak,
    bestStreak: Math.max(p.bestStreak, streak),
    trophies: p.trophies,
    opponents,
  };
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
  const rawOpp = src.opponents && typeof src.opponents === 'object'
    ? (src.opponents as Record<string, unknown>)
    : {};
  const opponents = emptyOpponents();
  for (const id of ['can', 'deniz', 'kerem'] as const) {
    const rec = rawOpp[id] && typeof rawOpp[id] === 'object'
      ? (rawOpp[id] as Record<string, unknown>)
      : {};
    opponents[id] = {
      wins: nonNegInt(rec.wins),
      losses: nonNegInt(rec.losses),
    };
  }
  return {
    wins: nonNegInt(src.wins),
    losses: nonNegInt(src.losses),
    streak,
    bestStreak,
    trophies: nonNegInt(src.trophies),
    opponents,
  };
}

export function loadProfile(): Profile {
  try {
    return sanitizeProfile(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return createEmptyProfile();
  }
}

export function recordMatch(won: boolean, opponentId?: OpponentId): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(applyResult(loadProfile(), won, opponentId)));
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
