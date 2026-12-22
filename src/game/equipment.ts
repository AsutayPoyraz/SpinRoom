import type { Profile } from './profile';

/** raket_stili sırasıyla: Pro Karbon, Klasik Ahşap, Hız Serisi */
export const RACKETS = [
  { speed: 1, spin: 1.15, control: 1 },
  { speed: 0.93, spin: 1, control: 1.25 },
  { speed: 1.12, spin: 0.9, control: 0.82 },
];
export const racketStats = (style: number) => RACKETS[style] ?? RACKETS[0];

export interface RacketRubberProfile {
  id: 'balanced' | 'attack_topspin' | 'defense_chop';
  name: string;
  desc: string;
  speed: number;
  spin: number;
  control: number;
  /** Topspin/backspin eğilim çarpanı */
  topspinBias: number;
  unlockWins: number;
  unlockTournament: boolean;
  unlockLabel: string;
}

/** lastik_stili sırasıyla: Dengeli/Kontrol, Saldırı/Topspin, Savunma/Falso */
export const RACKET_RUBBERS: RacketRubberProfile[] = [
  {
    id: 'balanced',
    name: 'Dengeli / Kontrol',
    desc: 'Geniş hata toleransı ve dengeli tempo',
    speed: 1.0,
    spin: 1.0,
    control: 1.22,
    topspinBias: 0,
    unlockWins: 0,
    unlockTournament: false,
    unlockLabel: 'Açık',
  },
  {
    id: 'attack_topspin',
    name: 'Saldırı / Topspin',
    desc: 'Yüksek hız ve aşağı çöken agresif topspin',
    speed: 1.14,
    spin: 1.32,
    control: 0.88,
    topspinBias: 0.55,
    unlockWins: 2,
    unlockTournament: false,
    unlockLabel: '2 galibiyet',
  },
  {
    id: 'defense_chop',
    name: 'Savunma / Falso',
    desc: 'Süzülen frenleyici backspin ve yüksek kontrol',
    speed: 0.88,
    spin: 1.25,
    control: 1.2,
    topspinBias: -0.55,
    unlockWins: 0,
    unlockTournament: true,
    unlockLabel: '1 turnuva kupası',
  },
];

export const rubberStats = (style: number | undefined): RacketRubberProfile =>
  RACKET_RUBBERS[style ?? 0] ?? RACKET_RUBBERS[0];

export function combineEquipmentStats(racketStyle: number, rubberStyle?: number) {
  const blade = racketStats(racketStyle);
  const rubber = rubberStats(rubberStyle);
  return {
    speed: blade.speed * rubber.speed,
    spin: blade.spin * rubber.spin,
    control: blade.control * rubber.control,
    topspinBias: rubber.topspinBias,
  };
}

export interface UnlockRequirement {
  wins: number;
  bestStreak: number;
  trophies: number;
  label: string;
}

export const ACCESSORY_UNLOCKS: UnlockRequirement[] = [
  { wins: 0, bestStreak: 0, trophies: 0, label: 'Açık' }, // 0: Yok
  { wins: 0, bestStreak: 0, trophies: 0, label: 'Açık' }, // 1: Spor Gözlük
  { wins: 1, bestStreak: 0, trophies: 0, label: '1 galibiyet' }, // 2: Alın Bandı
  { wins: 0, bestStreak: 0, trophies: 1, label: '1 turnuva kupası' }, // 3: Bileklik Seti
];

export const SHIRT_COLOR_UNLOCKS: Record<string, UnlockRequirement> = {
  '#22385f': { wins: 0, bestStreak: 0, trophies: 0, label: 'Açık' },
  '#e7eaf0': { wins: 0, bestStreak: 0, trophies: 0, label: 'Açık' },
  '#1d2126': { wins: 0, bestStreak: 0, trophies: 0, label: 'Açık' },
  '#9e2a2b': { wins: 0, bestStreak: 0, trophies: 0, label: 'Açık' },
  '#0f766e': { wins: 0, bestStreak: 3, trophies: 0, label: '3 maçlık seri' },
  '#b45309': { wins: 0, bestStreak: 0, trophies: 1, label: '1 turnuva kupası' },
};

function meetsReq(req: UnlockRequirement, p: Profile): boolean {
  return p.wins >= req.wins && p.bestStreak >= req.bestStreak && p.trophies >= req.trophies;
}

export function isRubberUnlocked(index: number, profile: Profile): boolean {
  const r = RACKET_RUBBERS[index] ?? RACKET_RUBBERS[0];
  return (
    profile.wins >= r.unlockWins &&
    (!r.unlockTournament || profile.trophies >= 1)
  );
}

export function isAccessoryUnlocked(index: number, profile: Profile): boolean {
  const req = ACCESSORY_UNLOCKS[index];
  return req ? meetsReq(req, profile) : true;
}

export function getAccessoryUnlockLabel(index: number): string {
  return ACCESSORY_UNLOCKS[index]?.label ?? 'Açık';
}

export function isShirtColorUnlocked(hex: string, profile: Profile): boolean {
  const req = SHIRT_COLOR_UNLOCKS[hex.toLowerCase()];
  return req ? meetsReq(req, profile) : true;
}

export function getShirtColorUnlockLabel(hex: string): string {
  return SHIRT_COLOR_UNLOCKS[hex.toLowerCase()]?.label ?? 'Açık';
}
