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

/**
 * Oyuncu yarı sahasındaki (satır 2..3) ısı haritası ve sayı kayıp bölgelerinden
 * rakibin hedefleyeceği zayıf sütunu (-1 sol, 0 orta, 1 sağ) döner.
 */
export function pickWeakColumnFromHeat(
  heat: number[],
  playerLossZones: [number, number, number] = [0, 0, 0],
): -1 | 0 | 1 | null {
  const leftHeat = (heat[6] ?? 0) + (heat[9] ?? 0);
  const centerHeat = (heat[7] ?? 0) + (heat[10] ?? 0);
  const rightHeat = (heat[8] ?? 0) + (heat[11] ?? 0);

  const totalLoss = playerLossZones[0] + playerLossZones[1] + playerLossZones[2];
  const totalHeat = leftHeat + centerHeat + rightHeat;
  if (totalLoss === 0 && totalHeat < 3) return null;

  const scores: [number, number, number] = [
    playerLossZones[0] * 3 + leftHeat * 0.4,
    playerLossZones[1] * 3 + centerHeat * 0.4,
    playerLossZones[2] * 3 + rightHeat * 0.4,
  ];
  let bestCol = 0;
  if (scores[1] > scores[bestCol]) bestCol = 1;
  if (scores[2] > scores[bestCol]) bestCol = 2;
  return bestCol === 0 ? -1 : bestCol === 2 ? 1 : 0;
}

/**
 * Karakter kişiliğine ve ısı haritası zayıflığına göre rakip servis hedefi ve spini üretir.
 */
export function computeOpponentServePlan(
  opponentId: 'can' | 'deniz' | 'kerem',
  targetColumnBias: -1 | 0 | 1 | null = null,
  rng: () => number = Math.random,
): { aimX: number; aimZ: number; spinZ: number; spinX: number; flightTime: number } {
  const r1 = rng();
  const r2 = rng();
  const r3 = rng();

  if (opponentId === 'can') {
    return {
      aimX: (r1 - 0.5) * 0.52,
      aimZ: 0.72 + r2 * 0.28,
      spinZ: (r1 - 0.5) * 0.3,
      spinX: -0.15 + r3 * 0.3,
      flightTime: 0.88 + r3 * 0.08,
    };
  }

  if (opponentId === 'kerem') {
    const col = targetColumnBias !== null && r3 < 0.75 ? targetColumnBias : (r1 < 0.5 ? -1 : 1);
    const aimX = col === 0 ? (r1 - 0.5) * 0.24 : col * (0.42 + r2 * 0.16);
    return {
      aimX,
      aimZ: 0.82 + r2 * 0.3,
      spinZ: (aimX >= 0 ? -1 : 1) * (0.9 + r3 * 0.6),
      spinX: r3 < 0.3 ? -0.65 : 0.75 + r3 * 0.4,
      flightTime: 0.76 + r2 * 0.06,
    };
  }

  const col = targetColumnBias !== null && r3 < 0.4 ? targetColumnBias : null;
  const aimX = col === null ? (r1 - 0.5) * 0.92 : col * (0.34 + r2 * 0.14);
  return {
    aimX,
    aimZ: 0.74 + r2 * 0.32,
    spinZ: (r1 - 0.5) * 0.9,
    spinX: (r3 - 0.45) * 0.7,
    flightTime: 0.82 + r2 * 0.07,
  };
}
