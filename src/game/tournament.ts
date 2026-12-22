/** Turnuva kuralları (saf fonksiyonlar). round: 0 tabanlı tur numarası. */
export type TournamentStep = 'next' | 'champion' | 'eliminated';

export function tournamentStep(round: number, rounds: number, won: boolean): TournamentStep {
  if (!won) return 'eliminated';
  return round + 1 < rounds ? 'next' : 'champion';
}

export const nextRound = (round: number, step: TournamentStep) => (step === 'next' ? round + 1 : 0);

export const STORAGE_KEY_TOURNAMENT = 'spinroom.tournament';

export interface TournamentProgress {
  currentRound: number;
  inProgress: boolean;
  trophies: number;
  lastChampionAt: number | null;
}

export function createEmptyTournament(): TournamentProgress {
  return {
    currentRound: 0,
    inProgress: false,
    trophies: 0,
    lastChampionAt: null,
  };
}

export function sanitizeTournament(raw: unknown, maxRounds = 3): TournamentProgress {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const round =
    typeof src.currentRound === 'number' && Number.isFinite(src.currentRound)
      ? Math.max(0, Math.min(Math.max(1, maxRounds) - 1, Math.floor(src.currentRound)))
      : 0;
  const trophies =
    typeof src.trophies === 'number' && Number.isFinite(src.trophies)
      ? Math.max(0, Math.floor(src.trophies))
      : 0;
  const inProgress = typeof src.inProgress === 'boolean' ? src.inProgress : false;
  const lastChampionAt =
    typeof src.lastChampionAt === 'number' && Number.isFinite(src.lastChampionAt) && src.lastChampionAt > 0
      ? Math.floor(src.lastChampionAt)
      : null;
  return { currentRound: round, inProgress, trophies, lastChampionAt };
}

export function applyTournamentResult(
  state: TournamentProgress,
  round: number,
  rounds: number,
  won: boolean,
  now = Date.now(),
): { state: TournamentProgress; step: TournamentStep } {
  const step = tournamentStep(round, rounds, won);
  if (step === 'next') {
    return {
      step,
      state: {
        ...state,
        currentRound: round + 1,
        inProgress: true,
      },
    };
  }
  if (step === 'champion') {
    return {
      step,
      state: {
        currentRound: 0,
        inProgress: false,
        trophies: state.trophies + 1,
        lastChampionAt: now,
      },
    };
  }
  return {
    step,
    state: {
      ...state,
      currentRound: 0,
      inProgress: false,
    },
  };
}

export function loadTournament(maxRounds = 3): TournamentProgress {
  try {
    return sanitizeTournament(JSON.parse(localStorage.getItem(STORAGE_KEY_TOURNAMENT) ?? '{}'), maxRounds);
  } catch {
    return createEmptyTournament();
  }
}

export function saveTournament(state: TournamentProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY_TOURNAMENT, JSON.stringify(sanitizeTournament(state)));
  } catch {
    /* depolama kapalı */
  }
}
