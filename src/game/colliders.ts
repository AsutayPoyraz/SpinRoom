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
  | 'wardrobe'
  | 'arena_board'
  | 'sideboard'
  | 'sofa'
  | 'tv_radio'
  | 'trophy_shelf'
  | 'sliding_door'
  | 'tea_tray'
  | 'workbench'
  | 'ferry_wave'
  | 'cat'
  | 'memory_frame_0'
  | 'memory_frame_1'
  | 'memory_frame_2'
  | 'memory_frame_3'
  | 'dartboard'
  | 'stone_skip';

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
  {
    id: 'memory_frame_0',
    label: 'Anı Duvarı · Çerçeve #1',
    actionHint: 'İncele / Değiştir',
    x: -2.1,
    z: 5.55,
    radius: 1.05,
  },
  {
    id: 'memory_frame_1',
    label: 'Anı Duvarı · Çerçeve #2',
    actionHint: 'İncele / Değiştir',
    x: -0.7,
    z: 5.55,
    radius: 1.05,
  },
  {
    id: 'memory_frame_2',
    label: 'Anı Duvarı · Çerçeve #3',
    actionHint: 'İncele / Değiştir',
    x: 0.7,
    z: 5.55,
    radius: 1.05,
  },
  {
    id: 'memory_frame_3',
    label: 'Anı Duvarı · Çerçeve #4',
    actionHint: 'İncele / Değiştir',
    x: 2.1,
    z: 5.55,
    radius: 1.05,
  },
  {
    id: 'dartboard',
    label: '301 Dart Tahtası',
    actionHint: 'Dart Oyna',
    x: 3.65,
    z: 5.38,
    radius: 1.45,
  },
  {
    id: 'stone_skip',
    label: 'Boğazda Taş Sektirme',
    actionHint: 'Taş Sektir',
    x: -6.45,
    z: -0.65,
    radius: 1.45,
  },
];

export const SLIDING_DOOR_OPENING = {
  x: -4.2,
  minZ: -0.68,
  maxZ: 0.98,
} as const;

export const PIER_BOUNDS: RoomBounds = {
  minX: -6.95,
  maxX: 4.18,
  minZ: -5.75,
  maxZ: 6.18,
};

/** Glass wall segments blocking passage when the player walks out onto the pier. */
const LEFT_WALL_NORTH_SEG: Aabb2D = {
  id: 'glass_wall_left_north',
  minX: -4.34,
  maxX: -4.16,
  minZ: -5.85,
  maxZ: SLIDING_DOOR_OPENING.minZ + 0.04,
};
const LEFT_WALL_SOUTH_SEG: Aabb2D = {
  id: 'glass_wall_left_south',
  minX: -4.34,
  maxX: -4.16,
  minZ: SLIDING_DOOR_OPENING.maxZ - 0.04,
  maxZ: 6.25,
};
const SLIDING_DOOR_CLOSED_SEG: Aabb2D = {
  id: 'sliding_door_panel',
  minX: -4.34,
  maxX: -4.16,
  minZ: SLIDING_DOOR_OPENING.minZ,
  maxZ: SLIDING_DOOR_OPENING.maxZ,
};
const PIER_NORTH_RAIL: Aabb2D = {
  id: 'pier_rail_north',
  minX: -7.2,
  maxX: -4.16,
  minZ: -2.05,
  maxZ: -1.78,
};
const PIER_SOUTH_RAIL: Aabb2D = {
  id: 'pier_rail_south',
  minX: -7.2,
  maxX: -4.16,
  minZ: 2.08,
  maxZ: 2.35,
};
const PIER_TEA_TABLE_BOX: Aabb2D = {
  id: 'pier_tea_table',
  minX: -6.32,
  maxX: -5.48,
  minZ: 0.92,
  maxZ: 1.78,
};

export function getLivingRoomColliders(doorOpen: boolean): readonly Aabb2D[] {
  const base: Aabb2D[] = [
    ...LIVING_ROOM_COLLIDERS,
    LEFT_WALL_NORTH_SEG,
    LEFT_WALL_SOUTH_SEG,
    PIER_NORTH_RAIL,
    PIER_SOUTH_RAIL,
    PIER_TEA_TABLE_BOX,
  ];
  if (!doorOpen) {
    base.push(SLIDING_DOOR_CLOSED_SEG);
  }
  return base;
}

export function getLivingRoomInteractables(
  doorOpen: boolean,
  ferryWaveReady = false,
  catSpot?: { x: number; z: number } | null,
): readonly InteractablePoint[] {
  const list: InteractablePoint[] = [
    ...LIVING_ROOM_INTERACTABLES,
    {
      id: 'sliding_door',
      label: 'Sürgülü Cam Kapı',
      actionHint: doorOpen ? 'Kapıyı Kapat' : 'İskeleye Çık (Aç)',
      x: -3.95,
      z: 0.15,
      radius: 1.45,
    },
    {
      id: 'tea_tray',
      label: 'Boğaz Çay Tepsisi',
      actionHint: 'Bir Yudum Çay İç',
      x: -5.75,
      z: 1.15,
      radius: 1.45,
    },
    {
      id: 'workbench',
      label: 'Raket & Masa Atölyesi',
      actionHint: 'Özel Tasarımı Aç',
      x: 3.15,
      z: -0.15,
      radius: 1.35,
    },
  ];
  if (ferryWaveReady) {
    list.push({
      id: 'ferry_wave',
      label: 'Boğaz Vapuru',
      actionHint: 'Vapura El Salla',
      x: -6.55,
      z: -0.35,
      radius: 1.65,
    });
  }
  if (catSpot) {
    list.push({
      id: 'cat',
      label: 'Tekir Yalı Kedisi',
      actionHint: 'Sev',
      x: catSpot.x,
      z: catSpot.z,
      radius: 1.35,
    });
  }
  return list;
}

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
  yaw?: number,
): InteractablePoint | null {
  let best: InteractablePoint | null = null;
  let bestScore = Infinity;
  const hasYaw = typeof yaw === 'number' && Number.isFinite(yaw);
  const lookX = hasYaw ? -Math.sin(yaw) : 0;
  const lookZ = hasYaw ? -Math.cos(yaw) : 0;

  for (let i = 0; i < interactables.length; i++) {
    const it = interactables[i];
    const dx = it.x - x;
    const dz = it.z - z;
    const dist = Math.hypot(dx, dz);
    if (dist <= it.radius) {
      // Yarıçapa göre normalize mesafe seçimi + isteğe bağlı bakış yönü önceliği
      let score = dist / Math.max(0.2, it.radius);
      if (hasYaw && dist > 0.08) {
        const dot = (dx * lookX + dz * lookZ) / dist; // -1..1
        // Baktığı yöndeki nesneler önceliklenir, arkadaki nesnelere hafif ceza verilir
        score -= dot * 0.28;
      }
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
  }
  return best;
}
