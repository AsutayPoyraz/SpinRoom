export interface Aabb2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type InteractableId =
  | 'table'
  | 'training_robot'
  | 'wardrobe'
  | 'arena_board'
  | 'sideboard'
  | 'sofa'
  | 'tv_radio'
  | 'trophy_shelf';

export interface InteractablePoint {
  id: InteractableId;
  label: string;
  actionHint: string;
  x: number;
  z: number;
  radius: number;
}

export const LIVING_ROOM_BOUNDS: RoomBounds = {
  minX: -4.18,
  maxX: 4.18,
  minZ: -5.75,
  maxZ: 6.18,
};

export const PLAYER_COLLISION_RADIUS = 0.28;

export const LIVING_ROOM_COLLIDERS: readonly Aabb2D[] = [
  // Masa tenisi masası (merkez 0,0)
  { id: 'table', minX: -0.82, maxX: 0.82, minZ: -1.42, maxZ: 1.42 },
  // TV ünitesi
  { id: 'tv_console', minX: -1.0, maxX: 1.0, minZ: -5.75, maxZ: -5.26 },
  // Kitaplık
  { id: 'bookshelf', minX: -2.95, maxX: -1.75, minZ: -5.72, maxZ: -5.32 },
  // 3'lü koltuk
  { id: 'sofa', minX: 1.84, maxX: 2.86, minZ: -5.36, maxZ: -3.44 },
  // Orta sehpa
  { id: 'coffee_table', minX: 0.2, maxX: 1.16, minZ: -4.75, maxZ: -4.15 },
  // Oyuncu sandalyesi
  { id: 'accent_chair', minX: 0.74, maxX: 1.3, minZ: -3.7, maxZ: -3.14 },
  // Ahşap çıta bölücü
  { id: 'slat_divider', minX: 1.54, maxX: 4.02, minZ: -2.64, maxZ: -2.46 },
  // Raket komodini
  { id: 'sideboard', minX: 3.52, maxX: 4.18, minZ: -1.96, maxZ: -0.94 },
  // Saksılar & lambader
  { id: 'plant_mid', minX: 2.08, maxX: 2.68, minZ: -2.48, maxZ: -1.88 },
  { id: 'plant_back_left', minX: -3.75, maxX: -3.15, minZ: -4.45, maxZ: -3.85 },
  { id: 'floor_lamp', minX: 1.2, maxX: 1.56, minZ: -5.38, maxZ: -5.02 },
  // Gardırop ve boy aynası (sağ ön duvar)
  { id: 'wardrobe', minX: 3.48, maxX: 4.18, minZ: 3.28, maxZ: 4.62 },
];

export const LIVING_ROOM_INTERACTABLES: readonly InteractablePoint[] = [
  {
    id: 'table',
    label: 'Masa Tenisi Masası',
    actionHint: 'Maçı Başlat',
    x: 0,
    z: 0,
    radius: 2.15,
  },
  {
    id: 'wardrobe',
    label: 'Gardırop ve Ayna',
    actionHint: 'Karakter Düzenle',
    x: 3.45,
    z: 3.95,
    radius: 1.65,
  },
  {
    id: 'arena_board',
    label: 'Ortam Panosu',
    actionHint: 'Ortam Mağazasını Aç',
    x: 3.85,
    z: 2.15,
    radius: 1.55,
  },
  {
    id: 'sideboard',
    label: 'Raket Komodini',
    actionHint: 'Raket & Ekipman',
    x: 3.45,
    z: -1.45,
    radius: 1.55,
  },
  {
    id: 'sofa',
    label: 'Oturma Alanı',
    actionHint: 'Rakip Seç',
    x: 1.75,
    z: -4.4,
    radius: 1.9,
  },
  {
    id: 'training_robot',
    label: 'Antrenman Robotu',
    actionHint: 'Robotla Çalış',
    x: -1.15,
    z: -1.55,
    radius: 1.65,
  },
  {
    id: 'tv_radio',
    label: 'TV & Radyo',
    actionHint: 'Radyo Kumandasını Aç',
    x: 0,
    z: -4.95,
    radius: 1.75,
  },
  {
    id: 'trophy_shelf',
    label: 'Kupa & Başarım Rafı',
    actionHint: 'Kupaları İncele',
    x: -0.95,
    z: -4.85,
    radius: 1.35,
  },
];

function resolveCircleVsAabb(
  x: number,
  z: number,
  radius: number,
  box: Aabb2D,
): { x: number; z: number } {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x, z };
  }

  // Merkez AABB içindeyse en yakın kenardan dışarı it
  if (distSq < 1e-10) {
    const dLeft = Math.abs(x - box.minX);
    const dRight = Math.abs(box.maxX - x);
    const dMinZ = Math.abs(z - box.minZ);
    const dMaxZ = Math.abs(box.maxZ - z);
    const m = Math.min(dLeft, dRight, dMinZ, dMaxZ);
    if (m === dLeft) return { x: box.minX - radius, z };
    if (m === dRight) return { x: box.maxX + radius, z };
    if (m === dMinZ) return { x, z: box.minZ - radius };
    return { x, z: box.maxZ + radius };
  }

  const dist = Math.sqrt(distSq);
  const push = radius - dist;
  return {
    x: x + (dx / dist) * push,
    z: z + (dz / dist) * push,
  };
}

/**
 * Oyuncuyu oda sınırları içinde tutar ve mobilyalara çarptığında takılmadan kaydırır.
 */
export function clampAndSlidePosition(
  targetX: number,
  targetZ: number,
  radius: number = PLAYER_COLLISION_RADIUS,
  colliders: readonly Aabb2D[] = LIVING_ROOM_COLLIDERS,
  bounds: RoomBounds = LIVING_ROOM_BOUNDS,
): { x: number; z: number } {
  let x = Math.max(bounds.minX + radius, Math.min(targetX, bounds.maxX - radius));
  let z = Math.max(bounds.minZ + radius, Math.min(targetZ, bounds.maxZ - radius));

  // Köşe ve yakın mobilyalar için 2 geçiş kararlı çözüm sağlar
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const res = resolveCircleVsAabb(x, z, radius, colliders[i]);
      x = res.x;
      z = res.z;
    }
    x = Math.max(bounds.minX + radius, Math.min(x, bounds.maxX - radius));
    z = Math.max(bounds.minZ + radius, Math.min(z, bounds.maxZ - radius));
  }

  return { x, z };
}

export function findNearestInteractable(
  x: number,
  z: number,
  interactables: readonly InteractablePoint[] = LIVING_ROOM_INTERACTABLES,
): InteractablePoint | null {
  let best: InteractablePoint | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < interactables.length; i++) {
    const it = interactables[i];
    const dist = Math.hypot(x - it.x, z - it.z);
    if (dist <= it.radius) {
      // Yarıçapa göre normalize mesafe seçimi dar nesnelerin büyük nesneler altında ezilmesini önler
      const score = dist / Math.max(0.2, it.radius);
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
  }
  return best;
}
