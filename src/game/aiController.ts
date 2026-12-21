/** Rakip karar mantığı (saf fonksiyonlar). */
export function planReturn(errorRate: number, rallyCount: number, rng: () => number = Math.random): boolean {
  const fatigue = Math.min(0.18, rallyCount * 0.014);
  return rng() < errorRate + fatigue; // true: rakip hata yapacak
}

export function opponentMoveSpeed(id: string): number {
  return id === 'can' ? 2.55 : id === 'kerem' ? 4.25 : 3.25;
}

export function predictTargetX(
  ball: { x: number; z: number },
  vel: { x: number; z: number },
  oppZ: number,
  plannedError: boolean,
): number {
  const time = Math.max(0.05, (oppZ - ball.z) / Math.min(-0.2, vel.z));
  const predicted = ball.x + vel.x * Math.min(0.65, time);
  const offset = plannedError ? (predicted > 0 ? -0.78 : 0.78) : 0;
  return Math.max(-1.25, Math.min(1.25, predicted + offset));
}
