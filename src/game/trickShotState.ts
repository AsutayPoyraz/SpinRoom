import { grantIdempotentReward } from './economy';
import { TRICK_SHOT_LEVELS, getTrickShotLevel } from './trickShotLevels';

export const STORAGE_KEY_TRICKSHOT = 'spinroom.trickshot';

export interface TrickShotProgress {
  starsByLevel: Record<number, number>;
  bestBallsByLevel: Record<number, number>;
  unlockedLevel: number;
}

export const DEFAULT_TRICKSHOT_PROGRESS: TrickShotProgress = {
  starsByLevel: {},
  bestBallsByLevel: {},
  unlockedLevel: 1,
};

export function sanitizeTrickShotProgress(raw: unknown): TrickShotProgress {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const starsByLevel: Record<number, number> = {};
  const bestBallsByLevel: Record<number, number> = {};

  if (src.starsByLevel && typeof src.starsByLevel === 'object') {
    for (const [k, v] of Object.entries(src.starsByLevel as Record<string, unknown>)) {
      const id = Math.floor(Number(k));
      const stars = Math.floor(Number(v));
      if (id >= 1 && id <= TRICK_SHOT_LEVELS.length && Number.isFinite(stars) && stars > 0) {
        starsByLevel[id] = Math.min(3, stars);
      }
    }
  }
  if (src.bestBallsByLevel && typeof src.bestBallsByLevel === 'object') {
    for (const [k, v] of Object.entries(src.bestBallsByLevel as Record<string, unknown>)) {
      const id = Math.floor(Number(k));
      const balls = Math.floor(Number(v));
      if (id >= 1 && id <= TRICK_SHOT_LEVELS.length && Number.isFinite(balls) && balls > 0) {
        bestBallsByLevel[id] = balls;
      }
    }
  }

  let highestCleared = 0;
  for (const [k, stars] of Object.entries(starsByLevel)) {
    if (stars >= 1) highestCleared = Math.max(highestCleared, Number(k));
  }
  const rawUnlocked = Math.floor(Number(src.unlockedLevel));
  const unlockedLevel = Math.max(
    1,
    Math.min(
      TRICK_SHOT_LEVELS.length,
      Math.max(Number.isFinite(rawUnlocked) ? rawUnlocked : 1, highestCleared + 1),
    ),
  );

  return { starsByLevel, bestBallsByLevel, unlockedLevel };
}

export function loadTrickShotProgress(): TrickShotProgress {
  try {
    return sanitizeTrickShotProgress(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_TRICKSHOT) ?? '{}'),
    );
  } catch {
    return { ...DEFAULT_TRICKSHOT_PROGRESS, starsByLevel: {}, bestBallsByLevel: {} };
  }
}

export function saveTrickShotProgress(progress: TrickShotProgress): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY_TRICKSHOT,
      JSON.stringify(sanitizeTrickShotProgress(progress)),
    );
  } catch {
    // depolama kapalıysa sessiz geç
  }
}

export function getTotalTrickShotStars(progress: TrickShotProgress): number {
  let sum = 0;
  for (const stars of Object.values(progress.starsByLevel)) {
    sum += stars;
  }
  return sum;
}

/**
 * Pure update for Trick Shot completion + duplicate-safe coin reward calculation.
 * Awards firstClearBonus only on first completion and coinPerStar only for newly earned stars.
 */
export function applyTrickShotResult(
  current: TrickShotProgress,
  levelId: number,
  starsEarned: number,
  ballsUsed: number,
): {
  progress: TrickShotProgress;
  coinsToGrant: number;
  newStars: number;
  firstClear: boolean;
} {
  const safeStars = Math.max(0, Math.min(3, Math.floor(starsEarned)));
  if (safeStars <= 0) {
    return { progress: current, coinsToGrant: 0, newStars: 0, firstClear: false };
  }
  const level = getTrickShotLevel(levelId);
  const prevStars = current.starsByLevel[level.id] ?? 0;
  const firstClear = prevStars === 0;
  const newStars = Math.max(0, safeStars - prevStars);
  const coinsToGrant =
    (firstClear ? level.firstClearBonus : 0) + newStars * level.coinPerStar;

  const nextStars = { ...current.starsByLevel, [level.id]: Math.max(prevStars, safeStars) };
  const prevBestBalls = current.bestBallsByLevel[level.id];
  const nextBestBalls = {
    ...current.bestBallsByLevel,
    [level.id]:
      prevBestBalls === undefined ? Math.max(1, ballsUsed) : Math.min(prevBestBalls, Math.max(1, ballsUsed)),
  };
  const unlockedLevel = Math.min(
    TRICK_SHOT_LEVELS.length,
    Math.max(current.unlockedLevel, level.id + 1),
  );

  return {
    progress: {
      starsByLevel: nextStars,
      bestBallsByLevel: nextBestBalls,
      unlockedLevel,
    },
    coinsToGrant,
    newStars,
    firstClear,
  };
}

export function recordTrickShotWin(
  levelId: number,
  starsEarned: number,
  ballsUsed: number,
): { progress: TrickShotProgress; grantedCoins: number } {
  const current = loadTrickShotProgress();
  const res = applyTrickShotResult(current, levelId, starsEarned, ballsUsed);
  saveTrickShotProgress(res.progress);

  let grantedCoins = 0;
  if (res.firstClear) {
    grantedCoins += grantIdempotentReward(
      `trickshot:clear:${levelId}`,
      getTrickShotLevel(levelId).firstClearBonus,
    ).granted;
  }
  const prevStars = current.starsByLevel[levelId] ?? 0;
  for (let s = prevStars + 1; s <= starsEarned && s <= 3; s++) {
    grantedCoins += grantIdempotentReward(
      `trickshot:star:${levelId}:${s}`,
      getTrickShotLevel(levelId).coinPerStar,
    ).granted;
  }

  return { progress: res.progress, grantedCoins };
}
