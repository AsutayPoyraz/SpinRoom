export interface Profile { wins: number; losses: number; streak: number; bestStreak: number }
const KEY = 'spinroom.profile';
const EMPTY: Profile = { wins: 0, losses: 0, streak: 0, bestStreak: 0 };

export function applyResult(p: Profile, won: boolean): Profile {
  const streak = won ? p.streak + 1 : 0;
  return { wins: p.wins + (won ? 1 : 0), losses: p.losses + (won ? 0 : 1), streak, bestStreak: Math.max(p.bestStreak, streak) };
}
export const badges = (p: Profile): string[] =>
  [p.wins >= 1 && 'İlk Galibiyet', p.bestStreak >= 3 && '3 Maçlık Seri', p.wins >= 10 && '10 Galibiyet'].filter(Boolean) as string[];

function nonNegInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export function sanitizeProfile(raw: unknown): Profile {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const streak = nonNegInt(src.streak);
  const bestStreak = Math.max(streak, nonNegInt(src.bestStreak));
  return {
    wins: nonNegInt(src.wins),
    losses: nonNegInt(src.losses),
    streak,
    bestStreak,
  };
}

export function loadProfile(): Profile {
  try {
    return sanitizeProfile(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return { ...EMPTY };
  }
}
export function recordMatch(won: boolean): void {
  try { localStorage.setItem(KEY, JSON.stringify(applyResult(loadProfile(), won))); } catch { /* depolama kapalı */ }
}
