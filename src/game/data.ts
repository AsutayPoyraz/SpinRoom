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
      'Harika vuruş... gerçekten yakalayamadım!',
      'Bu tur... çok iyiydin!',
      'Güzel sayı, tebrikler.',
      'Böyle devam edersen işim zor... hazır olayım.',
    ],
    replikler_rakip_kazandi: [
      'Güzel ralli oldu, keyifliydi!',
      'Bir sayı daha kaptım... devam!',
      'Sabırlı oynamak işe yarıyor.',
      'Hazır mısın? Şimdi benim sıram.',
    ],
    skinHex: '#e6bfa3',
    hairHex: '#7a5638',
    hairStyle: 1,
    shirtHex: '#3f7c48',
    shirtAccentHex: '#326339',
    shortsHex: '#30353d',
    sockHex: '#f1f3f6',
    shoeUpperHex: '#f2f4f7',
    shoeAccentHex: '#cfd4dc',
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
      'Bu tur... gerçekten iyiydin!',
      'İyi vuruş, hakkını vereyim.',
      'Keskin köşe... helal olsun.',
      'Tam zamanında karşıladın, tebrikler.',
    ],
    replikler_rakip_kazandi: [
      'Dengeli oyun kazandırır.',
      'Fena değildi... bir daha deneyelim.',
      'Ritim bende şimdi.',
      'İyi mücadele... hadi devam!',
    ],
    skinHex: '#d9b091',
    hairHex: '#2b1e16',
    hairStyle: 0,
    shirtHex: '#1d5663',
    shirtAccentHex: '#17434e',
    shortsHex: '#191c22',
    sockHex: '#f0f2f5',
    shoeUpperHex: '#f2f4f7',
    shoeAccentHex: '#1e3557',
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
      'Vay be... bunu nasıl çıkardın?',
      'Şimdi ciddileşiyorum!',
      'Sağlam refleks, tebrikler.',
      'Bir dahaki sefere... o top geçmez!',
    ],
    replikler_rakip_kazandi: [
      'Hızımı yakalaman lazım!',
      'Sert smaç... temiz sayı.',
      'Tempo yükseliyor, hazır ol!',
      'İşte bu. Şimdi benim sıram.',
    ],
    skinHex: '#8d5b3e',
    hairHex: '#151210',
    hairStyle: 2,
    shirtHex: '#1f2228',
    shirtAccentHex: '#b2292d',
    shortsHex: '#17191e',
    sockHex: '#181b20',
    shoeUpperHex: '#1c1f24',
    shoeAccentHex: '#363b42',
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
  karakter_modu: 'articulated_3d',
  konusma_modu: 'auto_tts',
  ses_acik: true,
  ses_seviyesi: 85,
  altyazi_acik: true,
  sesli_replik: true,
  secili_ses_uri: '',
  iki_fark_sarti: false,
};

export const GRAPHICS_PRESETS: Record<
  GraphicsQuality,
  {
    pixelRatioCap: number;
    shadows: boolean;
    shadowSize: number;
    fogDensity: number;
    dustCount: number;
    lightShafts: boolean;
  }
> = {
  'Düşük': { pixelRatioCap: 1, shadows: false, shadowSize: 512, fogDensity: 0.014, dustCount: 0, lightShafts: false },
  'Orta': { pixelRatioCap: 1.5, shadows: true, shadowSize: 1024, fogDensity: 0.011, dustCount: 24, lightShafts: false },
  'Yüksek': { pixelRatioCap: 2, shadows: true, shadowSize: 1024, fogDensity: 0.0085, dustCount: 44, lightShafts: true },
  'Ultra': { pixelRatioCap: 2, shadows: true, shadowSize: 2048, fogDensity: 0.0065, dustCount: 68, lightShafts: true },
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
    const validMode =
      parsed.karakter_modu === 'articulated_3d' || parsed.karakter_modu === 'glb'
        ? parsed.karakter_modu
        : DEFAULT_SETTINGS.karakter_modu;
    const validSpeech =
      parsed.konusma_modu === 'auto_tts' ||
      parsed.konusma_modu === 'uploaded_only' ||
      parsed.konusma_modu === 'subtitle_only'
        ? parsed.konusma_modu
        : DEFAULT_SETTINGS.konusma_modu;
    const rawVol = typeof parsed.ses_seviyesi === 'number' && Number.isFinite(parsed.ses_seviyesi)
      ? Math.max(0, Math.min(100, Math.round(parsed.ses_seviyesi)))
      : DEFAULT_SETTINGS.ses_seviyesi;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      ses_seviyesi: rawVol,
      karakter_modu: validMode,
      konusma_modu: validSpeech,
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
