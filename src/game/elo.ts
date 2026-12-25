export type LeagueId = 'bronz' | 'gumus' | 'altin' | 'elmas' | 'salon_ustasi';

export interface LeagueInfo {
  id: LeagueId;
  label: string;
  minElo: number;
  maxElo: number | null;
  colorHex: string;
  badgeClass: string;
}

export const DEFAULT_ELO = 1000;
export const ELO_FLOOR = 100;
export const ELO_K_STANDARD = 32;
export const ELO_K_PLACEMENT = 40;

export const LEAGUES: readonly LeagueInfo[] = [
  {
    id: 'bronz',
    label: 'Bronz',
    minElo: 0,
    maxElo: 1099,
    colorHex: '#cd7f32',
    badgeClass: 'bg-orange-950/70 text-orange-300 border-orange-500/45',
  },
  {
    id: 'gumus',
    label: 'Gümüş',
    minElo: 1100,
    maxElo: 1299,
    colorHex: '#cbd5e1',
    badgeClass: 'bg-slate-800/80 text-slate-200 border-slate-400/45',
  },
  {
    id: 'altin',
    label: 'Altın',
    minElo: 1300,
    maxElo: 1499,
    colorHex: '#fbbf24',
    badgeClass: 'bg-amber-950/75 text-amber-300 border-amber-400/50',
  },
  {
    id: 'elmas',
    label: 'Elmas',
    minElo: 1500,
    maxElo: 1699,
    colorHex: '#38bdf8',
    badgeClass: 'bg-sky-950/75 text-sky-300 border-sky-400/50',
  },
  {
    id: 'salon_ustasi',
    label: 'Salon Ustası',
    minElo: 1700,
    maxElo: null,
    colorHex: '#c084fc',
    badgeClass: 'bg-purple-950/80 text-purple-200 border-purple-400/55',
  },
] as const;

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  elo: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  weekKey: string;
  updatedAt: number;
  league: LeagueInfo;
}

export function getLeagueForElo(elo: number): LeagueInfo {
  const safe = Number.isFinite(elo) ? elo : DEFAULT_ELO;
  for (let i = LEAGUES.length - 1; i >= 0; i--) {
    if (safe >= LEAGUES[i].minElo) {
      return LEAGUES[i];
    }
  }
  return LEAGUES[0];
}

export function expectedEloScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function computeEloDelta(
  ratingA: number,
  ratingB: number,
  actualScoreA: 0 | 0.5 | 1,
  gamesPlayedA = 10,
): number {
  const k = gamesPlayedA < 10 ? ELO_K_PLACEMENT : ELO_K_STANDARD;
  const expected = expectedEloScore(ratingA, ratingB);
  return Math.round(k * (actualScoreA - expected));
}

export function applyEloMatch(
  eloA: number,
  eloB: number,
  winner: 'A' | 'B' | 'draw',
  gamesA = 10,
  gamesB = 10,
): { nextA: number; nextB: number; deltaA: number; deltaB: number } {
  const scoreA: 0 | 0.5 | 1 = winner === 'A' ? 1 : winner === 'B' ? 0 : 0.5;
  const scoreB: 0 | 0.5 | 1 = winner === 'B' ? 1 : winner === 'A' ? 0 : 0.5;
  const deltaA = computeEloDelta(eloA, eloB, scoreA, gamesA);
  const deltaB = computeEloDelta(eloB, eloA, scoreB, gamesB);
  const nextA = Math.max(ELO_FLOOR, Math.round(eloA + deltaA));
  const nextB = Math.max(ELO_FLOOR, Math.round(eloB + deltaB));
  return {
    nextA,
    nextB,
    deltaA: nextA - eloA,
    deltaB: nextB - eloB,
  };
}

/** ISO week key (e.g. "2026-W52") used for weekly leaderboard bucketing. */
export function getCurrentWeekKey(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Party matches and custom/unranked rooms never affect player ELO. */
export function isRankedMatchEligible(opts: {
  isPartyMatch: boolean;
  isCustomRoom?: boolean;
  roomMode?: 'singles' | 'doubles';
}): boolean {
  if (opts.isPartyMatch) return false;
  if (opts.isCustomRoom) return false;
  if (opts.roomMode === 'doubles') return false;
  return true;
}
