import { grantIdempotentReward } from './economy';
import { equipBlade, loadEquipmentState, saveEquipmentState } from './equipmentConfig';
import type { AiPlayStyle, OpponentLevel } from './types';

export const STORAGE_KEY_TOURNAMENT_V2 = 'spinroom.tournament_v2';
export const TOURNAMENT_CHAMPION_COINS = 350;

export interface BracketSeed {
  id: string;
  name: string;
  /** Portrait/character key to reuse existing 3D model & portrait */
  modelId: 'can' | 'deniz' | 'kerem';
  level: OpponentLevel;
  style: AiPlayStyle;
  isPlayer?: boolean;
  rating: number;
}

export interface BracketMatch {
  id: string;
  round: 0 | 1 | 2; // 0: Çeyrek Final, 1: Yarı Final, 2: Final
  slot: number;
  p1: BracketSeed | null;
  p2: BracketSeed | null;
  winnerId: string | null;
  scoreLabel?: string;
}

export interface TournamentBracketState {
  id: string;
  status: 'active' | 'won' | 'eliminated';
  currentRound: 0 | 1 | 2;
  matches: BracketMatch[];
  championships: number;
  goldenHandleUnlocked: boolean;
  lastRewardCoins?: number;
}

export const TOURNAMENT_AI_POOL: readonly BracketSeed[] = [
  { id: 'ai_can', name: 'Can', modelId: 'can', level: 'Kolay', style: 'auto', rating: 55 },
  { id: 'ai_efe', name: 'Efe', modelId: 'can', level: 'Kolay', style: 'kesmeci', rating: 60 },
  { id: 'ai_deniz', name: 'Deniz', modelId: 'deniz', level: 'Orta', style: 'auto', rating: 72 },
  { id: 'ai_bora', name: 'Bora', modelId: 'deniz', level: 'Orta', style: 'kose_avcisi', rating: 75 },
  { id: 'ai_emre', name: 'Emre', modelId: 'deniz', level: 'Orta', style: 'smacci', rating: 78 },
  { id: 'ai_mert', name: 'Mert', modelId: 'kerem', level: 'Zor', style: 'kesmeci', rating: 86 },
  { id: 'ai_kerem', name: 'Kerem', modelId: 'kerem', level: 'Zor', style: 'smacci', rating: 92 },
];

export const PLAYER_SEED: BracketSeed = {
  id: 'player',
  name: 'Siz',
  modelId: 'deniz',
  level: 'Orta',
  style: 'auto',
  isPlayer: true,
  rating: 80,
};

export const ROUND_NAMES: Record<0 | 1 | 2, string> = {
  0: 'Çeyrek Final',
  1: 'Yarı Final',
  2: 'Final',
};

export function createNewBracket(prevChampionships = 0, prevGolden = false): TournamentBracketState {
  const ai = [...TOURNAMENT_AI_POOL];
  // Pairings give a smooth difficulty curve toward the final
  const matches: BracketMatch[] = [
    // QF (round 0)
    { id: 'qf-0', round: 0, slot: 0, p1: PLAYER_SEED, p2: ai[0], winnerId: null },
    { id: 'qf-1', round: 0, slot: 1, p1: ai[2], p2: ai[1], winnerId: null },
    { id: 'qf-2', round: 0, slot: 2, p1: ai[3], p2: ai[4], winnerId: null },
    { id: 'qf-3', round: 0, slot: 3, p1: ai[5], p2: ai[6], winnerId: null },
    // SF (round 1)
    { id: 'sf-0', round: 1, slot: 0, p1: null, p2: null, winnerId: null },
    { id: 'sf-1', round: 1, slot: 1, p1: null, p2: null, winnerId: null },
    // Final (round 2)
    { id: 'f-0', round: 2, slot: 0, p1: null, p2: null, winnerId: null },
  ];
  return {
    id: `t_${Date.now().toString(36)}`,
    status: 'active',
    currentRound: 0,
    matches,
    championships: Math.max(0, prevChampionships),
    goldenHandleUnlocked: prevGolden,
  };
}

export function getPlayerCurrentMatch(state: TournamentBracketState): BracketMatch | null {
  if (state.status !== 'active') return null;
  return (
    state.matches.find(
      (m) =>
        m.round === state.currentRound &&
        !m.winnerId &&
        (m.p1?.id === 'player' || m.p2?.id === 'player'),
    ) ?? null
  );
}

export function getOpponentForMatch(match: BracketMatch): BracketSeed | null {
  if (match.p1?.id === 'player') return match.p2;
  if (match.p2?.id === 'player') return match.p1;
  return null;
}

function advanceWinnerToNextRound(matches: BracketMatch[], match: BracketMatch, winner: BracketSeed): void {
  if (match.round === 0) {
    const sf = matches.find((m) => m.round === 1 && m.slot === Math.floor(match.slot / 2));
    if (!sf) return;
    if (match.slot % 2 === 0) sf.p1 = winner;
    else sf.p2 = winner;
  } else if (match.round === 1) {
    const fin = matches.find((m) => m.round === 2 && m.slot === 0);
    if (!fin) return;
    if (match.slot === 0) fin.p1 = winner;
    else fin.p2 = winner;
  }
}

/** Deterministic CPU-vs-CPU resolution weighted slightly by rating. */
function resolveCpuMatch(m: BracketMatch, seedBias: number): { winner: BracketSeed; scoreLabel: string } {
  const p1 = m.p1 ?? TOURNAMENT_AI_POOL[0];
  const p2 = m.p2 ?? TOURNAMENT_AI_POOL[1];
  const diff = p1.rating - p2.rating;
  const p1Chance = 0.5 + Math.max(-0.35, Math.min(0.35, diff / 45));
  const roll = Math.abs(Math.sin(seedBias + m.slot * 3.17 + m.round * 7.13));
  const winner = roll < p1Chance ? p1 : p2;
  const loserPts = 5 + (Math.floor(roll * 5) % 5);
  return { winner, scoreLabel: `11-${loserPts}` };
}

export function applyBracketPlayerResult(
  state: TournamentBracketState,
  playerWon: boolean,
  scoreLabel = '',
): TournamentBracketState {
  if (state.status !== 'active') return state;
  const matches: BracketMatch[] = state.matches.map((m) => ({ ...m }));
  const curMatch = matches.find(
    (m) =>
      m.round === state.currentRound &&
      !m.winnerId &&
      (m.p1?.id === 'player' || m.p2?.id === 'player'),
  );
  if (!curMatch) return state;

  const opp = getOpponentForMatch(curMatch);
  const winner = playerWon ? PLAYER_SEED : (opp ?? TOURNAMENT_AI_POOL[0]);
  curMatch.winnerId = winner.id;
  curMatch.scoreLabel = scoreLabel || (playerWon ? '11-7' : '7-11');
  advanceWinnerToNextRound(matches, curMatch, winner);

  // Auto-resolve other CPU matches in the same round
  const seedBias = matches.filter((m) => m.winnerId).length * 1.9 + state.championships;
  for (const m of matches) {
    if (m.round === state.currentRound && !m.winnerId && m.p1 && m.p2) {
      const res = resolveCpuMatch(m, seedBias + m.slot);
      m.winnerId = res.winner.id;
      m.scoreLabel = res.scoreLabel;
      advanceWinnerToNextRound(matches, m, res.winner);
    }
  }

  if (!playerWon) {
    return {
      ...state,
      matches,
      status: 'eliminated',
    };
  }

  if (state.currentRound === 2) {
    return {
      ...state,
      matches,
      status: 'won',
      championships: state.championships + 1,
      goldenHandleUnlocked: true,
    };
  }

  return {
    ...state,
    matches,
    currentRound: (state.currentRound + 1) as 0 | 1 | 2,
  };
}

export function sanitizeBracketState(raw: unknown): TournamentBracketState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const championships =
    typeof src.championships === 'number' && Number.isFinite(src.championships)
      ? Math.max(0, Math.floor(src.championships))
      : 0;
  const goldenHandleUnlocked = Boolean(src.goldenHandleUnlocked) || championships > 0;
  if (
    !Array.isArray(src.matches) ||
    src.matches.length !== 7 ||
    (src.status !== 'active' && src.status !== 'won' && src.status !== 'eliminated')
  ) {
    return createNewBracket(championships, goldenHandleUnlocked);
  }
  const currentRound = src.currentRound === 1 ? 1 : src.currentRound === 2 ? 2 : 0;
  return {
    id: typeof src.id === 'string' && src.id ? src.id : `t_loaded`,
    status: src.status,
    currentRound,
    matches: src.matches as BracketMatch[],
    championships,
    goldenHandleUnlocked,
    lastRewardCoins:
      typeof src.lastRewardCoins === 'number' && Number.isFinite(src.lastRewardCoins)
        ? src.lastRewardCoins
        : undefined,
  };
}

export function loadBracketState(): TournamentBracketState {
  try {
    return sanitizeBracketState(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_TOURNAMENT_V2) ?? '{}'),
    );
  } catch {
    return createNewBracket(0, false);
  }
}

export function saveBracketState(state: TournamentBracketState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_TOURNAMENT_V2, JSON.stringify(state));
  } catch {
    // depolama kapalıysa sessiz geç
  }
}

export function awardTournamentChampionship(state: TournamentBracketState): {
  grantedCoins: number;
  state: TournamentBracketState;
} {
  const res = grantIdempotentReward(`tourney8:win:${state.id}`, TOURNAMENT_CHAMPION_COINS);
  // Unlock Golden Handle Blade automatically
  const eq = loadEquipmentState();
  if (!eq.ownedBlades.includes('golden_handle')) {
    saveEquipmentState({
      ...eq,
      ownedBlades: [...eq.ownedBlades, 'golden_handle'],
    });
  } else {
    equipBlade('golden_handle');
  }
  const next = { ...state, lastRewardCoins: res.granted, goldenHandleUnlocked: true };
  saveBracketState(next);
  return { grantedCoins: res.granted, state: next };
}
