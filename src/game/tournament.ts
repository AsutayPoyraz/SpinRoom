/** Turnuva kuralları (saf fonksiyonlar). round: 0 tabanlı tur numarası. */
export type TournamentStep = 'next' | 'champion' | 'eliminated';

export function tournamentStep(round: number, rounds: number, won: boolean): TournamentStep {
  if (!won) return 'eliminated';
  return round + 1 < rounds ? 'next' : 'champion';
}

export const nextRound = (round: number, step: TournamentStep) => (step === 'next' ? round + 1 : 0);
