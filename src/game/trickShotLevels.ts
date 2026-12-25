import { TABLE_HALF_L, TABLE_HALF_W, TABLE_HEIGHT } from './rules';

export type TrickShotSpinReq = 'any' | 'topspin' | 'backspin' | 'sidespin';

export interface TrickShotCupDef {
  id: string;
  x: number;
  z: number;
  /** Optional elevated offset above TABLE_HEIGHT (e.g. stacked pyramid layer) */
  yOffset?: number;
  color?: number;
}

export interface TrickShotRingDef {
  id: string;
  x: number;
  /** Center height above TABLE_HEIGHT */
  yOffset: number;
  z: number;
  radius: number;
}

export interface TrickShotObstacleDef {
  id: string;
  x: number;
  /** Center height above TABLE_HEIGHT */
  yOffset: number;
  z: number;
  width: number;
  height: number;
  depth?: number;
  moveAxis?: 'x' | 'y';
  moveAmp?: number;
  moveSpeed?: number;
  phase?: number;
}

export interface TrickShotLevel {
  id: number;
  title: string;
  hint: string;
  ballLimit: number;
  /** 3 stars earned when ballsUsed <= threeStarMaxBalls, 2 when <= twoStarMaxBalls, else 1 */
  threeStarMaxBalls: number;
  twoStarMaxBalls: number;
  requiredSpin: TrickShotSpinReq;
  coinPerStar: number;
  firstClearBonus: number;
  cups: TrickShotCupDef[];
  rings: TrickShotRingDef[];
  obstacles: TrickShotObstacleDef[];
}

export interface TrickShotHudSnapshot {
  levelId: number;
  title: string;
  hint: string;
  requiredSpin: TrickShotSpinReq;
  ballsLeft: number;
  ballsLimit: number;
  ballsUsed: number;
  cupsHit: number;
  cupsTotal: number;
  ringsHit: number;
  ringsTotal: number;
  status: 'playing' | 'won' | 'failed';
  stars: number;
  feedback?: string;
  grantedCoins?: number;
}

export const CUP_HEIGHT = 0.135;
export const CUP_RADIUS_TOP = 0.044;
export const CUP_RADIUS_BOTTOM = 0.032;

const CUP_RED = 0xe11d48;
const CUP_AMBER = 0xf59e0b;
const CUP_SKY = 0x0ea5e9;
const CUP_EMERALD = 0x10b981;
const CUP_VIOLET = 0x8b5cf6;

export const SPIN_REQ_LABELS: Record<TrickShotSpinReq, string> = {
  any: 'Serbest Vuruş',
  topspin: 'Topspin (İleri Falso)',
  backspin: 'Backspin (Kesme Falso)',
  sidespin: 'Yan Falso',
};

/** 18 kademeli Trick Shot / Bardak Devirme bölümü. */
export const TRICK_SHOT_LEVELS: TrickShotLevel[] = [
  {
    id: 1,
    title: 'İlk Bardak',
    hint: 'Karşı masanın ortasındaki kırmızı bardağı devir.',
    ballLimit: 5,
    threeStarMaxBalls: 1,
    twoStarMaxBalls: 3,
    requiredSpin: 'any',
    coinPerStar: 15,
    firstClearBonus: 25,
    cups: [{ id: 'c1', x: 0, z: -0.92, color: CUP_RED }],
    rings: [],
    obstacles: [],
  },
  {
    id: 2,
    title: 'İkili Sıra',
    hint: 'Sol ve sağdaki iki bardağı temizle.',
    ballLimit: 6,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 15,
    firstClearBonus: 25,
    cups: [
      { id: 'c1', x: -0.34, z: -0.88, color: CUP_RED },
      { id: 'c2', x: 0.34, z: -0.88, color: CUP_SKY },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 3,
    title: 'Üçgen Kurulum',
    hint: 'Hafif köşe açılarıyla üç bardağı sırayla düşür.',
    ballLimit: 7,
    threeStarMaxBalls: 3,
    twoStarMaxBalls: 5,
    requiredSpin: 'any',
    coinPerStar: 20,
    firstClearBonus: 30,
    cups: [
      { id: 'c1', x: 0, z: -0.68, color: CUP_RED },
      { id: 'c2', x: -0.26, z: -1.04, color: CUP_AMBER },
      { id: 'c3', x: 0.26, z: -1.04, color: CUP_AMBER },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 4,
    title: 'Altın Halka',
    hint: 'Topu karşıdaki parlak halkanın içinden geçir.',
    ballLimit: 5,
    threeStarMaxBalls: 1,
    twoStarMaxBalls: 3,
    requiredSpin: 'any',
    coinPerStar: 20,
    firstClearBonus: 30,
    cups: [],
    rings: [{ id: 'r1', x: 0, yOffset: 0.28, z: -0.78, radius: 0.16 }],
    obstacles: [],
  },
  {
    id: 5,
    title: 'Halka ve Bardak',
    hint: 'Hem halkadan geç hem arka sıradaki bardağı devir.',
    ballLimit: 6,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 20,
    firstClearBonus: 35,
    cups: [{ id: 'c1', x: 0, z: -1.16, color: CUP_RED }],
    rings: [{ id: 'r1', x: 0, yOffset: 0.24, z: -0.58, radius: 0.16 }],
    obstacles: [],
  },
  {
    id: 6,
    title: 'Köşe Keskin Nişancı',
    hint: 'Masayı çapraz kesen iki uzak köşe bardağı.',
    ballLimit: 6,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 25,
    firstClearBonus: 35,
    cups: [
      { id: 'c1', x: -0.56, z: -1.18, color: CUP_EMERALD },
      { id: 'c2', x: 0.56, z: -1.18, color: CUP_EMERALD },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 7,
    title: 'Mini Piramit',
    hint: 'Alttaki iki ve üstteki tek bardaktan oluşan kuleyi yık.',
    ballLimit: 7,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 25,
    firstClearBonus: 40,
    cups: [
      { id: 'c1', x: -0.1, z: -0.96, color: CUP_RED },
      { id: 'c2', x: 0.1, z: -0.96, color: CUP_RED },
      { id: 'c3', x: 0, z: -0.96, yOffset: CUP_HEIGHT, color: CUP_AMBER },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 8,
    title: 'Hareketli Duvar',
    hint: 'Kayan engelin zamanlamasını yakalayıp arkadaki bardağı vur.',
    ballLimit: 7,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 25,
    firstClearBonus: 40,
    cups: [
      { id: 'c1', x: -0.32, z: -1.12, color: CUP_SKY },
      { id: 'c2', x: 0.32, z: -1.12, color: CUP_SKY },
    ],
    rings: [],
    obstacles: [
      { id: 'o1', x: 0, yOffset: 0.15, z: -0.62, width: 0.36, height: 0.28, moveAxis: 'x', moveAmp: 0.42, moveSpeed: 1.15 },
    ],
  },
  {
    id: 9,
    title: 'Topspin Avcısı',
    hint: 'İleri falso (topspin) vererek hedefleri devir.',
    ballLimit: 6,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'topspin',
    coinPerStar: 30,
    firstClearBonus: 45,
    cups: [
      { id: 'c1', x: -0.25, z: -0.98, color: CUP_RED },
      { id: 'c2', x: 0.25, z: -0.98, color: CUP_RED },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 10,
    title: 'İkiz Halkalar',
    hint: 'Farklı yükseklikteki iki halkadan da top geçir.',
    ballLimit: 6,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 30,
    firstClearBonus: 45,
    cups: [],
    rings: [
      { id: 'r1', x: -0.36, yOffset: 0.26, z: -0.66, radius: 0.15 },
      { id: 'r2', x: 0.36, yOffset: 0.36, z: -0.98, radius: 0.15 },
    ],
    obstacles: [],
  },
  {
    id: 11,
    title: 'Yan Falso Virajı',
    hint: 'Fareyi yana hızlı kaydırıp yan falso ile engelin etrafından dön.',
    ballLimit: 7,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'sidespin',
    coinPerStar: 30,
    firstClearBonus: 50,
    cups: [{ id: 'c1', x: 0, z: -1.16, color: CUP_VIOLET }],
    rings: [],
    obstacles: [
      { id: 'o1', x: 0, yOffset: 0.16, z: -0.66, width: 0.3, height: 0.3 },
    ],
  },
  {
    id: 12,
    title: 'Kesme Dokunuşu',
    hint: 'Backspin (kesme) vuruşla bardakları nazikçe indir.',
    ballLimit: 7,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'backspin',
    coinPerStar: 35,
    firstClearBonus: 50,
    cups: [
      { id: 'c1', x: -0.22, z: -0.76, color: CUP_SKY },
      { id: 'c2', x: 0.22, z: -0.76, color: CUP_SKY },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 13,
    title: 'Dörtlü Hat',
    hint: 'Tüm genişliğe yayılan dört bardağı tek tek devir.',
    ballLimit: 8,
    threeStarMaxBalls: 4,
    twoStarMaxBalls: 6,
    requiredSpin: 'any',
    coinPerStar: 35,
    firstClearBonus: 55,
    cups: [
      { id: 'c1', x: -0.52, z: -1.02, color: CUP_RED },
      { id: 'c2', x: -0.18, z: -1.02, color: CUP_AMBER },
      { id: 'c3', x: 0.18, z: -1.02, color: CUP_EMERALD },
      { id: 'c4', x: 0.52, z: -1.02, color: CUP_SKY },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 14,
    title: 'Asansör Bariyeri',
    hint: 'Yukarı-aşağı hareket eden bariyer açıldığında halka ve bardağa vur.',
    ballLimit: 7,
    threeStarMaxBalls: 2,
    twoStarMaxBalls: 4,
    requiredSpin: 'any',
    coinPerStar: 35,
    firstClearBonus: 60,
    cups: [{ id: 'c1', x: 0, z: -1.18, color: CUP_RED }],
    rings: [{ id: 'r1', x: 0, yOffset: 0.28, z: -0.82, radius: 0.15 }],
    obstacles: [
      { id: 'o1', x: 0, yOffset: 0.24, z: -0.5, width: 0.44, height: 0.16, moveAxis: 'y', moveAmp: 0.16, moveSpeed: 1.4 },
    ],
  },
  {
    id: 15,
    title: 'Büyük Piramit',
    hint: '6 bardaklık dev kule! Az topla tüm kuleyi devir.',
    ballLimit: 9,
    threeStarMaxBalls: 4,
    twoStarMaxBalls: 6,
    requiredSpin: 'any',
    coinPerStar: 40,
    firstClearBonus: 65,
    cups: [
      { id: 'c1', x: -0.22, z: -1.06, color: CUP_RED },
      { id: 'c2', x: 0, z: -1.06, color: CUP_RED },
      { id: 'c3', x: 0.22, z: -1.06, color: CUP_RED },
      { id: 'c4', x: -0.11, z: -1.06, yOffset: CUP_HEIGHT, color: CUP_AMBER },
      { id: 'c5', x: 0.11, z: -1.06, yOffset: CUP_HEIGHT, color: CUP_AMBER },
      { id: 'c6', x: 0, z: -1.06, yOffset: CUP_HEIGHT * 2, color: CUP_VIOLET },
    ],
    rings: [],
    obstacles: [],
  },
  {
    id: 16,
    title: 'Çapraz Devriye',
    hint: 'Ters yönde kayan iki bariyer arasından köşe hedeflerini indir.',
    ballLimit: 8,
    threeStarMaxBalls: 3,
    twoStarMaxBalls: 5,
    requiredSpin: 'any',
    coinPerStar: 40,
    firstClearBonus: 70,
    cups: [
      { id: 'c1', x: -0.46, z: -1.2, color: CUP_EMERALD },
      { id: 'c2', x: 0.46, z: -1.2, color: CUP_EMERALD },
    ],
    rings: [{ id: 'r1', x: 0, yOffset: 0.3, z: -0.94, radius: 0.145 }],
    obstacles: [
      { id: 'o1', x: -0.2, yOffset: 0.14, z: -0.52, width: 0.28, height: 0.24, moveAxis: 'x', moveAmp: 0.36, moveSpeed: 1.35, phase: 0 },
      { id: 'o2', x: 0.2, yOffset: 0.14, z: -0.78, width: 0.28, height: 0.24, moveAxis: 'x', moveAmp: 0.36, moveSpeed: 1.35, phase: Math.PI },
    ],
  },
  {
    id: 17,
    title: 'Falso Şampiyonu',
    hint: 'Yan falso ile iki halkadan sıyrılıp merkezdeki bardağı devir.',
    ballLimit: 8,
    threeStarMaxBalls: 3,
    twoStarMaxBalls: 5,
    requiredSpin: 'sidespin',
    coinPerStar: 45,
    firstClearBonus: 75,
    cups: [
      { id: 'c1', x: -0.26, z: -1.18, color: CUP_VIOLET },
      { id: 'c2', x: 0.26, z: -1.18, color: CUP_VIOLET },
    ],
    rings: [{ id: 'r1', x: 0, yOffset: 0.26, z: -0.68, radius: 0.145 }],
    obstacles: [
      { id: 'o1', x: 0, yOffset: 0.15, z: -0.94, width: 0.26, height: 0.28, moveAxis: 'x', moveAmp: 0.32, moveSpeed: 1.55 },
    ],
  },
  {
    id: 18,
    title: 'SpinRoom Finali',
    hint: 'Hareketli bariyerler, ikiz halkalar ve 3’lü kule — usta seviye!',
    ballLimit: 10,
    threeStarMaxBalls: 4,
    twoStarMaxBalls: 7,
    requiredSpin: 'any',
    coinPerStar: 50,
    firstClearBonus: 100,
    cups: [
      { id: 'c1', x: -0.45, z: -1.15, color: CUP_RED },
      { id: 'c2', x: 0.45, z: -1.15, color: CUP_RED },
      { id: 'c3', x: 0, z: -1.15, color: CUP_AMBER },
      { id: 'c4', x: 0, z: -1.15, yOffset: CUP_HEIGHT, color: CUP_VIOLET },
    ],
    rings: [
      { id: 'r1', x: -0.34, yOffset: 0.29, z: -0.78, radius: 0.14 },
      { id: 'r2', x: 0.34, yOffset: 0.29, z: -0.78, radius: 0.14 },
    ],
    obstacles: [
      { id: 'o1', x: 0, yOffset: 0.15, z: -0.5, width: 0.32, height: 0.25, moveAxis: 'x', moveAmp: 0.45, moveSpeed: 1.65 },
    ],
  },
];

export function getTrickShotLevel(levelId: number): TrickShotLevel {
  return TRICK_SHOT_LEVELS.find((l) => l.id === levelId) ?? TRICK_SHOT_LEVELS[0];
}

export function isOnOpponentTableBounds(x: number, z: number): boolean {
  return (
    Math.abs(x) <= TABLE_HALF_W - 0.04 &&
    z >= -TABLE_HALF_L + 0.05 &&
    z <= -0.15
  );
}

export function spinMatchesRequirement(
  req: TrickShotSpinReq,
  spinX: number,
  spinZ: number,
): boolean {
  if (req === 'any') return true;
  if (req === 'topspin') return spinX >= 0.35;
  if (req === 'backspin') return spinX <= -0.28;
  if (req === 'sidespin') return Math.abs(spinZ) >= 0.45;
  return true;
}

export function computeTrickShotStars(
  level: TrickShotLevel,
  clearedAll: boolean,
  ballsUsed: number,
): number {
  if (!clearedAll) return 0;
  if (ballsUsed <= level.threeStarMaxBalls) return 3;
  if (ballsUsed <= level.twoStarMaxBalls) return 2;
  return 1;
}

export function getTrickShotTableBaseY(): number {
  return TABLE_HEIGHT;
}
