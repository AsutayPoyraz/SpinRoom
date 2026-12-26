import type {
  AiPlayStyle,
  CharacterData,
  GameSettings,
  GraphicsQuality,
  HitControlMode,
  MatchFormat,
  OpponentProfile,
  RoomLightingTheme,
} from './types';
import {
  sanitizeAtmospherePreset,
  sanitizeAtmosphereTimeMode,
} from './atmosphere';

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
      'Vay, o neydi öyle? Süperdi!',
      'Tamam tamam, bunu alkışlarım!',
      'Bu tur... çok iyiydin!',
      'Güzel sayı, tebrikler.',
      'Böyle devam edersen işim zor... hazır olayım.',
    ],
    replikler_rakip_kazandi: [
      'Güzel ralli oldu, keyifliydi!',
      'Yaşasın, bu da benim!',
      'Oley! Isınıyorum galiba.',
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
      'Temiz sayı. Not ettim.',
      'Güzel okudun oyunu.',
      'İyi vuruş, hakkını vereyim.',
      'Keskin köşe... helal olsun.',
      'Tam zamanında karşıladın, tebrikler.',
    ],
    replikler_rakip_kazandi: [
      'Dengeli oyun kazandırır.',
      'Plan işliyor.',
      'Sakin kalan kazanır.',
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
      'Bu sefer senin olsun.',
      'Hmm. Sıkı vuruştu.',
      'Şimdi ciddileşiyorum!',
      'Sağlam refleks, tebrikler.',
      'Bir dahaki sefere... o top geçmez!',
    ],
    replikler_rakip_kazandi: [
      'Hızımı yakalaman lazım!',
      'Geçit yok.',
      'Daha sert gelmen lazım.',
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

/** Rakibin bakış açısından ek replik havuzları */
export const OPPONENT_EXTRA_LINES: Record<
  string,
  { selam: string; ralli_kazandi: string[]; ralli_kaybetti: string[]; mac_zafer: string[]; mac_yenilgi: string[] }
> = {
  can: {
    selam: 'Selaam, ben Can! Hadi eğlenelim!',
    ralli_kazandi: ['Ne ralliydi ama! Bayıldım!', 'Nefesim kesildi, yine yapalım!'],
    ralli_kaybetti: ['Off, o kadar uğraştım! Harikaydın!', 'Kolum koptu ama değdi!'],
    mac_zafer: ['Kazandım! İnanamıyorum!', 'Ne maçtı! Bir daha oynayalım!'],
    mac_yenilgi: ['Helal olsun, çok iyi oynadın!', 'Bu sefer senin, rövanş isterim!'],
  },
  deniz: {
    selam: 'Merhaba, ben Deniz. İyi bir maç olsun.',
    ralli_kazandi: ['Uzun ralli, sabır kazandı.', 'Güzel tempoydu, sonunu ben getirdim.'],
    ralli_kaybetti: ['O ralliyi hak ettin.', 'Uzun sürdü ama sen daha sabırlıydın.'],
    mac_zafer: ['İyi maçtı. Denge bende kaldı.', 'Teşekkürler, güzel oynadın.'],
    mac_yenilgi: ['Tebrikler, maçı hak ettin.', 'Bugün sen daha iyiydin.'],
  },
  kerem: {
    selam: 'Kerem. Hazırsan başlayalım. Acımam.',
    ralli_kazandi: ['Sonuna kadar dayanamazsın.', 'Uzattın... ama bitiren benim.'],
    ralli_kaybetti: ['O ralli... saygı duydum.', 'Beni yordun. Az kişi başarır.'],
    mac_zafer: ['Maç bitti. Daha çok çalış.', 'Söylemiştim. Bu masa benim.'],
    mac_yenilgi: ['Bugün kazandın. Unutmayacağım.', 'İyiydin. Rövanşta görürüz.'],
  },
};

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
  lastik_stili: 0,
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
  kiyafet_renkleri: ['#22385f', '#e7eaf0', '#1d2126', '#9e2a2b', '#0f766e', '#b45309'],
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
  efekt_sesi: 100,
  muzik_sesi: 42,
  altyazi_acik: true,
  sesli_replik: true,
  secili_ses_uri: '',
  iki_fark_sarti: false,
  kural_modu: 'casual',
  vurus_modu: 'yardimli',
  mac_formati: 'single',
  oda_temasi: 'afternoon',
  masa_temasi: 'mavi',
  kamera_acisi: 'birinci',
  fare_hassasiyet: 100,
  dokunmatik_kontrol: 'oto',
  dokunmatik_hassasiyet: 100,
  kamera_sarsintisi: true,
  ai_stili: 'auto',
  hava_durumu: 'sunset',
  ptt_key: 'KeyV',
  top_rengi: 'white',
};

export const AI_PLAY_STYLES: ReadonlyArray<{
  id: AiPlayStyle;
  label: string;
  hint: string;
}> = [
  { id: 'auto', label: 'Varsayılan', hint: 'Rakibin doğal karakter stili' },
  { id: 'kesmeci', label: 'Kesmeci', hint: 'Defansif: geri çekilip uzun backspin kesmeler gönderir' },
  { id: 'smacci', label: 'Smaççı', hint: 'Agresif: yüksek topları sert smaçla köşelere vurur' },
  { id: 'kose_avcisi', label: 'Köşe Avcısı', hint: 'Falsocu: yüksek sidespin/topspin ile köşe açar' },
];

export const CAMERA_VIEWS = ['birinci', 'takip', 'tv'] as const;
export const CAMERA_LABELS = { birinci: '1. Şahıs', takip: 'Yakın Takip', tv: 'TV Yayını' } as const;
export const TABLE_THEMES = {
  mavi: { label: 'Klasik Mavi', surface: '#172c4a', line: '#f1f5f9' },
  yesil: { label: 'Yeşil Kulüp', surface: '#1e5a42', line: '#f1f5f9' },
  siyah_altin: { label: 'Siyah-Altın Pro', surface: '#17171b', line: '#d8ae4a' },
  kirmizi: { label: 'Kırmızı-Beyaz', surface: '#8e1f27', line: '#ffffff' },
} as const;

export const ROOM_LIGHTING_THEMES: Record<
  RoomLightingTheme,
  {
    label: string;
    hint: string;
    bgHex: number;
    fogHex: number;
    exposure: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    keyColor: number;
    keyIntensity: number;
    keyPos: [number, number, number];
    fillColor: number;
    fillIntensity: number;
    rimColor: number;
    rimIntensity: number;
    lampColor: number;
    lampIntensity: number;
    windowTint: number;
    shaftColor: number;
    shaftOpacity: number;
    dustColor: number;
    dustOpacity: number;
    downlightEmissive: number;
    downlightIntensity: number;
    lampShadeIntensity: number;
    envIntensity: number;
  }
> = {
  afternoon: {
    label: 'Öğleden Sonra',
    hint: 'Aydınlık, güneşli modern oda',
    bgHex: 0x9b8f80,
    fogHex: 0x9b8f80,
    exposure: 1.08,
    hemiSky: 0xdce6f2,
    hemiGround: 0x735234,
    hemiIntensity: 0.72,
    keyColor: 0xffe0b2,
    keyIntensity: 2.5,
    keyPos: [-6.2, 4.0, 1.4],
    fillColor: 0xc2d5ea,
    fillIntensity: 0.34,
    rimColor: 0xffebd0,
    rimIntensity: 0.55,
    lampColor: 0xffc97a,
    lampIntensity: 1.45,
    windowTint: 0xffffff,
    shaftColor: 0xffebc2,
    shaftOpacity: 0.055,
    dustColor: 0xfff3d4,
    dustOpacity: 0.24,
    downlightEmissive: 0xffe4b8,
    downlightIntensity: 0.9,
    lampShadeIntensity: 0.72,
    envIntensity: 0.55,
  },
  sunset: {
    label: 'Gün Batımı',
    hint: 'Altın saat, sıcak turuncu ışık',
    bgHex: 0x8b6756,
    fogHex: 0xd99e75,
    exposure: 1.04,
    hemiSky: 0xf4c49c,
    hemiGround: 0x593a27,
    hemiIntensity: 0.72,
    keyColor: 0xffa66b,
    keyIntensity: 2.55,
    keyPos: [-6.6, 2.55, 1.4],
    fillColor: 0x9fb5dc,
    fillIntensity: 0.44,
    rimColor: 0xffbe8c,
    rimIntensity: 0.58,
    lampColor: 0xffb35c,
    lampIntensity: 3.4,
    windowTint: 0xffb485,
    shaftColor: 0xffa054,
    shaftOpacity: 0.048,
    dustColor: 0xffcf94,
    dustOpacity: 0.24,
    downlightEmissive: 0xffd59c,
    downlightIntensity: 1.25,
    lampShadeIntensity: 1.55,
    envIntensity: 0.62,
  },
  night: {
    label: 'Gece Lambası',
    hint: 'Loş gece, sıcak masa ve köşe lambası',
    bgHex: 0x161f33,
    fogHex: 0x1d2b45,
    exposure: 1.12,
    hemiSky: 0x4c6696,
    hemiGround: 0x2d231b,
    hemiIntensity: 0.56,
    keyColor: 0x84a8de,
    keyIntensity: 1.0,
    keyPos: [-5.6, 3.6, 1.1],
    fillColor: 0xffd194,
    fillIntensity: 0.55,
    rimColor: 0xffc67d,
    rimIntensity: 0.72,
    lampColor: 0xffbe66,
    lampIntensity: 6.4,
    windowTint: 0x2d3b5c,
    shaftColor: 0x6f8ec9,
    shaftOpacity: 0.02,
    dustColor: 0xbdd1f2,
    dustOpacity: 0.14,
    downlightEmissive: 0xffe2ad,
    downlightIntensity: 2.15,
    lampShadeIntensity: 2.6,
    envIntensity: 0.36,
  },
};

export const GRAPHICS_PRESETS: Record<
  GraphicsQuality,
  {
    pixelRatioCap: number;
    shadows: boolean;
    shadowSize: number;
    anisotropy: number;
    fogDensity: number;
    dustCount: number;
    lightShafts: boolean;
  }
> = {
  'Düşük': { pixelRatioCap: 1, shadows: false, shadowSize: 512, anisotropy: 1, fogDensity: 0.0046, dustCount: 0, lightShafts: false },
  'Orta': { pixelRatioCap: 1.5, shadows: true, shadowSize: 1024, anisotropy: 4, fogDensity: 0.0038, dustCount: 24, lightShafts: true },
  'Yüksek': { pixelRatioCap: 2, shadows: true, shadowSize: 2048, anisotropy: 8, fogDensity: 0.003, dustCount: 44, lightShafts: true },
  'Ultra': { pixelRatioCap: 2, shadows: true, shadowSize: 3072, anisotropy: 16, fogDensity: 0.0024, dustCount: 68, lightShafts: true },
  'Otomatik': { pixelRatioCap: 2, shadows: true, shadowSize: 1024, anisotropy: 4, fogDensity: 0.0032, dustCount: 36, lightShafts: true },
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampIndex(val: unknown, length: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(length - 1, Math.round(val)));
}

function clampPercent(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(100, Math.round(val)));
}

function validHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

export function sanitizeCharacterData(raw: Partial<CharacterData> | null | undefined): CharacterData {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    sac_stili: clampIndex(src.sac_stili, CHARACTER_OPTIONS.sac_stilleri.length, DEFAULT_CHARACTER.sac_stili),
    sac_rengi: validHex(src.sac_rengi, DEFAULT_CHARACTER.sac_rengi),
    sac_uzunlugu: clampPercent(src.sac_uzunlugu, DEFAULT_CHARACTER.sac_uzunlugu),
    yuz_sekli: clampIndex(src.yuz_sekli, CHARACTER_OPTIONS.yuz_sekilleri.length, DEFAULT_CHARACTER.yuz_sekli),
    sakal_stili: clampIndex(src.sakal_stili, CHARACTER_OPTIONS.sakal_stilleri.length, DEFAULT_CHARACTER.sakal_stili),
    sakal_yogunlugu: clampPercent(src.sakal_yogunlugu, DEFAULT_CHARACTER.sakal_yogunlugu),
    ten_rengi: validHex(src.ten_rengi, DEFAULT_CHARACTER.ten_rengi),
    goz_rengi: validHex(src.goz_rengi, DEFAULT_CHARACTER.goz_rengi),
    goz_buyuklugu: clampPercent(src.goz_buyuklugu, DEFAULT_CHARACTER.goz_buyuklugu),
    kiyafet_stili: clampIndex(src.kiyafet_stili, CHARACTER_OPTIONS.kiyafet_stilleri.length, DEFAULT_CHARACTER.kiyafet_stili),
    kiyafet_rengi: validHex(src.kiyafet_rengi, DEFAULT_CHARACTER.kiyafet_rengi),
    aksesuar_stili: clampIndex(src.aksesuar_stili, CHARACTER_OPTIONS.aksesuar_stilleri.length, DEFAULT_CHARACTER.aksesuar_stili),
    gozluk_stili: clampPercent(src.gozluk_stili, DEFAULT_CHARACTER.gozluk_stili),
    raket_stili: clampIndex(src.raket_stili, CHARACTER_OPTIONS.raket_stilleri.length, DEFAULT_CHARACTER.raket_stili),
    lastik_stili: clampIndex(src.lastik_stili, 3, 0),
    ...(typeof src.sort_rengi === 'string' && HEX_COLOR_RE.test(src.sort_rengi) ? { sort_rengi: src.sort_rengi } : {}),
    ...(typeof src.corap_rengi === 'string' && HEX_COLOR_RE.test(src.corap_rengi) ? { corap_rengi: src.corap_rengi } : {}),
    ...(typeof src.ayakkabi_rengi === 'string' && HEX_COLOR_RE.test(src.ayakkabi_rengi) ? { ayakkabi_rengi: src.ayakkabi_rengi } : {}),
    ...(typeof src.ayakkabi_aksan_rengi === 'string' && HEX_COLOR_RE.test(src.ayakkabi_aksan_rengi)
      ? { ayakkabi_aksan_rengi: src.ayakkabi_aksan_rengi }
      : {}),
    ...(typeof src.yaka_aksan_rengi === 'string' && HEX_COLOR_RE.test(src.yaka_aksan_rengi)
      ? { yaka_aksan_rengi: src.yaka_aksan_rengi }
      : {}),
    ...(typeof src.gogus_yaka_paneli === 'boolean' ? { gogus_yaka_paneli: src.gogus_yaka_paneli } : {}),
  };
}

export function sanitizeGameSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validQuality: GraphicsQuality =
    src.grafik_kalitesi === 'Düşük' ||
    src.grafik_kalitesi === 'Orta' ||
    src.grafik_kalitesi === 'Yüksek' ||
    src.grafik_kalitesi === 'Ultra' ||
    src.grafik_kalitesi === 'Otomatik'
      ? src.grafik_kalitesi
      : DEFAULT_SETTINGS.grafik_kalitesi;
  const validMode =
    src.karakter_modu === 'articulated_3d' || src.karakter_modu === 'glb'
      ? src.karakter_modu
      : DEFAULT_SETTINGS.karakter_modu;
  const validSpeech =
    src.konusma_modu === 'auto_tts' ||
    src.konusma_modu === 'uploaded_only' ||
    src.konusma_modu === 'subtitle_only'
      ? src.konusma_modu
      : DEFAULT_SETTINGS.konusma_modu;
  const validHitMode: HitControlMode =
    src.vurus_modu === 'yardimli' || src.vurus_modu === 'manuel'
      ? src.vurus_modu
      : DEFAULT_SETTINGS.vurus_modu;
  const validFormat: MatchFormat =
    src.mac_formati === 'single' || src.mac_formati === 'bo3' || src.mac_formati === 'bo5'
      ? src.mac_formati
      : DEFAULT_SETTINGS.mac_formati;
  const validTheme: RoomLightingTheme =
    src.oda_temasi === 'afternoon' || src.oda_temasi === 'sunset' || src.oda_temasi === 'night'
      ? src.oda_temasi
      : DEFAULT_SETTINGS.oda_temasi;
  const validRuleMode =
    src.kural_modu === 'casual' || src.kural_modu === 'official'
      ? src.kural_modu
      : DEFAULT_SETTINGS.kural_modu;
  return {
    grafik_kalitesi: validQuality,
    karakter_modu: validMode,
    konusma_modu: validSpeech,
    ses_acik: typeof src.ses_acik === 'boolean' ? src.ses_acik : DEFAULT_SETTINGS.ses_acik,
    ses_seviyesi: clampPercent(src.ses_seviyesi, DEFAULT_SETTINGS.ses_seviyesi),
    efekt_sesi: clampPercent(src.efekt_sesi, DEFAULT_SETTINGS.efekt_sesi ?? 100),
    muzik_sesi: clampPercent(src.muzik_sesi, DEFAULT_SETTINGS.muzik_sesi ?? 42),
    altyazi_acik: typeof src.altyazi_acik === 'boolean' ? src.altyazi_acik : DEFAULT_SETTINGS.altyazi_acik,
    sesli_replik: typeof src.sesli_replik === 'boolean' ? src.sesli_replik : DEFAULT_SETTINGS.sesli_replik,
    secili_ses_uri: typeof src.secili_ses_uri === 'string' ? src.secili_ses_uri : DEFAULT_SETTINGS.secili_ses_uri,
    iki_fark_sarti: typeof src.iki_fark_sarti === 'boolean' ? src.iki_fark_sarti : DEFAULT_SETTINGS.iki_fark_sarti,
    kural_modu: validRuleMode,
    vurus_modu: validHitMode,
    mac_formati: validFormat,
    oda_temasi: validTheme,
    hava_durumu:
      src.hava_durumu === 'dawn' ||
      src.hava_durumu === 'clear' ||
      src.hava_durumu === 'rain' ||
      src.hava_durumu === 'sunset' ||
      src.hava_durumu === 'night' ||
      src.hava_durumu === 'auto'
        ? src.hava_durumu
        : DEFAULT_SETTINGS.hava_durumu,
    ...(sanitizeAtmospherePreset(src.atmosfer_preset)
      ? { atmosfer_preset: sanitizeAtmospherePreset(src.atmosfer_preset) }
      : {}),
    ...(sanitizeAtmosphereTimeMode(src.zaman_modu)
      ? { zaman_modu: sanitizeAtmosphereTimeMode(src.zaman_modu) }
      : {}),
    ptt_key:
      typeof src.ptt_key === 'string' && /^[A-Za-z0-9]{2,16}$/.test(src.ptt_key)
        ? src.ptt_key
        : 'KeyV',
    top_rengi: src.top_rengi === 'orange' ? 'orange' : 'white',
    masa_temasi: Object.keys(TABLE_THEMES).includes(src.masa_temasi as string)
      ? src.masa_temasi!
      : DEFAULT_SETTINGS.masa_temasi,
    kamera_acisi: CAMERA_VIEWS.includes(src.kamera_acisi!) ? src.kamera_acisi! : DEFAULT_SETTINGS.kamera_acisi,
    fare_hassasiyet:
      typeof src.fare_hassasiyet === 'number' && Number.isFinite(src.fare_hassasiyet)
        ? Math.max(50, Math.min(200, Math.round(src.fare_hassasiyet)))
        : DEFAULT_SETTINGS.fare_hassasiyet,
    dokunmatik_kontrol:
      src.dokunmatik_kontrol === 'acik' ||
      src.dokunmatik_kontrol === 'kapali' ||
      src.dokunmatik_kontrol === 'oto'
        ? src.dokunmatik_kontrol
        : DEFAULT_SETTINGS.dokunmatik_kontrol,
    dokunmatik_hassasiyet:
      typeof src.dokunmatik_hassasiyet === 'number' && Number.isFinite(src.dokunmatik_hassasiyet)
        ? Math.max(50, Math.min(200, Math.round(src.dokunmatik_hassasiyet)))
        : DEFAULT_SETTINGS.dokunmatik_hassasiyet,
    kamera_sarsintisi:
      typeof src.kamera_sarsintisi === 'boolean'
        ? src.kamera_sarsintisi
        : DEFAULT_SETTINGS.kamera_sarsintisi,
    ai_stili:
      src.ai_stili === 'kesmeci' ||
      src.ai_stili === 'smacci' ||
      src.ai_stili === 'kose_avcisi' ||
      src.ai_stili === 'auto'
        ? src.ai_stili
        : DEFAULT_SETTINGS.ai_stili,
  };
}

export function loadCharacterData(): CharacterData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CHARACTER);
    if (!raw) return { ...DEFAULT_CHARACTER };
    const parsed = JSON.parse(raw) as Partial<CharacterData>;
    return sanitizeCharacterData(parsed);
  } catch {
    return { ...DEFAULT_CHARACTER };
  }
}

export function saveCharacterData(data: CharacterData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_CHARACTER, JSON.stringify(sanitizeCharacterData(data)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGameSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return sanitizeGameSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(sanitizeGameSettings(settings)));
  } catch {
    // ignore storage quota errors
  }
}

export function getOpponentById(id: string): OpponentProfile {
  return OPPONENTS.find((o) => o.id === id) ?? OPPONENTS[1];
}
