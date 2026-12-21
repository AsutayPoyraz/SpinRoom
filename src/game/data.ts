import type { CharacterData, GameSettings, GraphicsQuality, OpponentProfile } from './types';

export const STORAGE_KEY_CHARACTER = 'masa_tenisi_karakter_v1';
export const STORAGE_KEY_SETTINGS = 'masa_tenisi_ayarlar_v1';

export const OPPONENTS: OpponentProfile[] = [
  {
    id: 'can',
    ad: 'Can',
    seviye: 'Kolay',
    oyun_stili: 'Defansif',
    tepki_gecikmesi: 0.24,
    hata_orani: 0.28,
    vurus_hizi_carpani: 0.82,
    profil_rengi: '#22c55e',
    rozet_bg: 'rgba(34, 197, 94, 0.28)',
    rozet_border: 'rgba(74, 222, 128, 0.72)',
    rozet_text: '#dcfce7',
    portre: '/assets/portraits/can.jpg',
    replikler_oyuncu_kazandi: [
      'Harika vuruş, yakalayamadım!',
      'Bu tur çok iyiydin!',
      'Tebrikler, güzel sayı!',
      'Böyle devam edersen işim zor.',
    ],
    replikler_rakip_kazandi: [
      'Güzel ralli oldu!',
      'Bir sayı daha kaptım.',
      'Sabırlı oynamak işe yarıyor.',
      'Hazır mısın? Top bende.',
    ],
    skinHex: '#e6bfa3',
    hairHex: '#6c4d35',
    hairStyle: 1,
    shirtHex: '#3f7648',
    shirtAccentHex: '#315d39',
    shortsHex: '#1f2329',
    eyeHex: '#5b87a4',
  },
  {
    id: 'deniz',
    ad: 'Deniz',
    seviye: 'Orta',
    oyun_stili: 'Dengeli',
    tepki_gecikmesi: 0.14,
    hata_orani: 0.14,
    vurus_hizi_carpani: 1.0,
    profil_rengi: '#f59e0b',
    rozet_bg: 'rgba(217, 119, 6, 0.34)',
    rozet_border: 'rgba(251, 191, 36, 0.78)',
    rozet_text: '#fef3c7',
    portre: '/assets/portraits/deniz.jpg',
    replikler_oyuncu_kazandi: [
      'Bu tur iyiydin!',
      'İyi vuruş!',
      'Keskin köşe, helal olsun.',
      'Tam zamanında karşıladın!',
    ],
    replikler_rakip_kazandi: [
      'Dengeli oyun kazandırır.',
      'Fena değildi, bir daha deneyelim.',
      'Ritim bende şimdi.',
      'İyi mücadele, devam!',
    ],
    skinHex: '#d9b091',
    hairHex: '#2f2017',
    hairStyle: 0,
    shirtHex: '#1e505e',
    shirtAccentHex: '#183f4b',
    shortsHex: '#181b20',
    eyeHex: '#4f3524',
  },
  {
    id: 'kerem',
    ad: 'Kerem',
    seviye: 'Zor',
    oyun_stili: 'Hücumcu',
    tepki_gecikmesi: 0.08,
    hata_orani: 0.06,
    vurus_hizi_carpani: 1.2,
    profil_rengi: '#ef4444',
    rozet_bg: 'rgba(220, 38, 38, 0.34)',
    rozet_border: 'rgba(248, 113, 113, 0.78)',
    rozet_text: '#fee2e2',
    portre: '/assets/portraits/kerem.jpg',
    replikler_oyuncu_kazandi: [
      'Vay be, bunu nasıl çıkardın?',
      'Şimdi ciddileşiyorum!',
      'Sağlam refleks, tebrikler.',
      'Bir dahaki sefere o top geçmez!',
    ],
    replikler_rakip_kazandi: [
      'Hızımı yakalaman lazım!',
      'Sert smaç, temiz sayı.',
      'Tempo yükseliyor, hazır ol!',
      'İşte bu! Devam edelim.',
    ],
    skinHex: '#8d5b3e',
    hairHex: '#181412',
    hairStyle: 2,
    shirtHex: '#9f2a2b',
    shirtAccentHex: '#222428',
    shortsHex: '#17191d',
    eyeHex: '#281b14',
  },
];

export const DEFAULT_CHARACTER: CharacterData = {
  sac_stili: 0,
  sac_rengi: '#3a271c',
  sac_uzunlugu: 45,
  yuz_sekli: 0,
  sakal_stili: 0,
  sakal_yogunlugu: 12,
  ten_rengi: '#e1b596',
  goz_rengi: '#503725',
  goz_buyuklugu: 50,
  kiyafet_stili: 0,
  kiyafet_rengi: '#22385f',
  aksesuar_stili: 1,
  gozluk_stili: 55,
  raket_stili: 0,
};

export const CHARACTER_OPTIONS = {
  sac_stilleri: ['Kısa Dalgalı', 'Yandan Ayrık', 'Kısa Atletik', 'Geriye Taralı'],
  sac_renkleri: ['#181615', '#3a271c', '#5e432c', '#c8a96c'],
  yuz_sekilleri: ['Doğal Atletik', 'Keskin Çene', 'Yumuşak Oval'],
  sakal_stilleri: ['Doğal / Sinekkaydı', 'Kirli Sakal', 'Kısa Sakal', 'Çizgi Sakal'],
  ten_renkleri: ['#f0c9ad', '#e6bfa0', '#e1b596', '#c5906c', '#8f5e41'],
  goz_renkleri: ['#503725', '#7c6e46', '#4f8556', '#4982b8'],
  kiyafet_stilleri: [
    'Spor Polo - Lacivert / Beyaz',
    'Atletik Tişört',
    'Turnuva Forma',
    'Antrenman Üstü',
  ],
  kiyafet_renkleri: ['#22385f', '#e7eaf0', '#1d2126', '#9e2a2b'],
  aksesuar_stilleri: ['Yok', 'Spor Gözlük - Mat Siyah', 'Alın Bandı', 'Bileklik Seti'],
  raket_stilleri: [
    'Pro Karbon - Kırmızı / Siyah',
    'Klasik Ahşap - Kırmızı / Siyah',
    'Hız Serisi - Mavi / Kırmızı',
  ],
};

export const DEFAULT_SETTINGS: GameSettings = {
  grafik_kalitesi: 'Yüksek',
  ses_acik: true,
  altyazi_acik: true,
  sesli_replik: true,
  iki_fark_sarti: false,
};

export const GRAPHICS_PRESETS: Record<
  GraphicsQuality,
  { pixelRatioCap: number; shadows: boolean; shadowSize: number; fogDensity: number; dustCount: number }
> = {
  'Düşük': { pixelRatioCap: 1, shadows: false, shadowSize: 512, fogDensity: 0.015, dustCount: 0 },
  'Orta': { pixelRatioCap: 1.25, shadows: true, shadowSize: 1024, fogDensity: 0.012, dustCount: 24 },
  'Yüksek': { pixelRatioCap: 1.75, shadows: true, shadowSize: 1024, fogDensity: 0.01, dustCount: 42 },
  'Ultra': { pixelRatioCap: 2, shadows: true, shadowSize: 2048, fogDensity: 0.008, dustCount: 64 },
};

export function loadCharacterData(): CharacterData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CHARACTER);
    if (!raw) return { ...DEFAULT_CHARACTER };
    const parsed = JSON.parse(raw) as Partial<CharacterData>;
    return {
      ...DEFAULT_CHARACTER,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_CHARACTER };
  }
}

export function saveCharacterData(data: CharacterData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_CHARACTER, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGameSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function getOpponentById(id: string): OpponentProfile {
  return OPPONENTS.find((o) => o.id === id) ?? OPPONENTS[1];
}
