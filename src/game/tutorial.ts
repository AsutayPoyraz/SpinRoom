export const STORAGE_KEY_TUTORIAL = 'spinroom.tutorial';

export type TutorialStepId = 'flat_hit' | 'spin_shot' | 'serve' | 'done';

export interface TutorialProgressState {
  completed: boolean;
  skipped: boolean;
  rewardClaimed: boolean;
  badgeUnlocked: boolean;
}

export interface TutorialStepDef {
  id: Exclude<TutorialStepId, 'done'>;
  title: string;
  instruction: string;
  hint: string;
  arrowDir: 'up' | 'curve' | 'serve';
  subtitle: string;
}

export const TUTORIAL_REWARD_COINS = 100;

export const TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'flat_hit',
    title: '1/3 · Düz Vuruş',
    instruction: 'Top masana geldiğinde fare/dokunmatik ile karşı sahaya düz vur.',
    hint: 'Tıkla / Space / Raket Savur',
    arrowDir: 'up',
    subtitle: 'Hoş geldin! İlk olarak topu karşı yarı sahaya düz bir vuruşla gönder.',
  },
  {
    id: 'spin_shot',
    title: '2/3 · Falso (Spin)',
    instruction: 'Vuruş anında Q/E veya hızlı yan hareketle topa kavisli falso ver.',
    hint: 'Q / E veya Hızlı Yana Kaydır',
    arrowDir: 'curve',
    subtitle: 'Harika! Şimdi ok yönünde falso vererek topu kavisle döndürmeyi dene.',
  },
  {
    id: 'serve',
    title: '3/3 · Servis',
    instruction: 'Servisi başlatıp topu önce kendi yarı sahana, sonra karşıya düşür.',
    hint: 'Sol Tık / Space ile Servis At',
    arrowDir: 'serve',
    subtitle: 'Son adım! Temiz bir servis at ve Boğaz Çırağı rozetini kap.',
  },
] as const;

export const DEFAULT_TUTORIAL_STATE: TutorialProgressState = {
  completed: false,
  skipped: false,
  rewardClaimed: false,
  badgeUnlocked: false,
};

export function sanitizeTutorialState(raw: unknown): TutorialProgressState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TUTORIAL_STATE };
  const obj = raw as Record<string, unknown>;
  return {
    completed: Boolean(obj.completed),
    skipped: Boolean(obj.skipped),
    rewardClaimed: Boolean(obj.rewardClaimed),
    badgeUnlocked: Boolean(obj.badgeUnlocked),
  };
}

export function loadTutorialState(): TutorialProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TUTORIAL);
    if (!raw) return { ...DEFAULT_TUTORIAL_STATE };
    return sanitizeTutorialState(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TUTORIAL_STATE };
  }
}

export function saveTutorialState(state: TutorialProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY_TUTORIAL, JSON.stringify(sanitizeTutorialState(state)));
  } catch {
    // ignore storage errors
  }
}
