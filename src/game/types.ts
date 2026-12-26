export type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover' | 'editor' | 'freeroam';

export type GameFlowState =
  | 'MENU'
  | 'EDITOR'
  | 'FREE_ROAM'
  | 'WAIT_SERVE'
  | 'RALLY'
  | 'POINT_END'
  | 'PICKUP'
  | 'RETURN_READY'
  | 'PAUSED'
  | 'MATCH_OVER';

export type OpponentLevel = 'Kolay' | 'Orta' | 'Zor';

export type AiPlayStyle = 'auto' | 'kesmeci' | 'smacci' | 'kose_avcisi';

export type GraphicsQuality = 'Düşük' | 'Orta' | 'Yüksek' | 'Ultra' | 'Otomatik';

export type Side = 'player' | 'opponent';

export type CharacterKey = 'can' | 'deniz' | 'kerem' | 'player';

export type CharacterRenderMode = 'articulated_3d' | 'glb';

export type SpeechMode = 'auto_tts' | 'uploaded_only' | 'subtitle_only';

export type HitControlMode = 'yardimli' | 'manuel';

export type MatchFormat = 'single' | 'bo3' | 'bo5';

export type RuleMode = 'casual' | 'official';

export type RoomLightingTheme = 'afternoon' | 'sunset' | 'night';

export type TimingQuality = 'Erken' | 'Kusursuz' | 'Geç';

export type CustomSfxKey = 'table_hit' | 'paddle_hit' | 'net_hit' | 'floor_bounce';

export interface CustomVoiceMeta {
  id: string;
  opponentId: 'can' | 'deniz' | 'kerem';
  fileName: string;
  subtitle: string;
  duration: number;
  createdAt: number;
}

export interface OpponentProfile {
  id: 'can' | 'deniz' | 'kerem';
  ad: string;
  seviye: OpponentLevel;
  oyun_stili: 'Defansif' | 'Dengeli' | 'Hücumcu';
  tepki_gecikmesi: number; // seconds
  hata_orani: number; // 0..1
  vurus_hizi_carpani: number;
  profil_rengi: string;
  rozet_bg: string;
  rozet_border: string;
  rozet_text: string;
  portre: string;
  replikler_oyuncu_kazandi: string[];
  replikler_rakip_kazandi: string[];
  // 3D appearance presets
  skinHex: string;
  hairHex: string;
  hairStyle: number;
  shirtHex: string;
  shirtAccentHex: string;
  shortsHex: string;
  sockHex: string;
  shoeUpperHex: string;
  shoeAccentHex: string;
  eyeHex: string;
}

export type EditorTab = 'sac' | 'yuz' | 'goz' | 'kiyafet' | 'aksesuar' | 'raket';

export interface CharacterData {
  sac_stili: number; // 0..3
  sac_rengi: string;
  sac_uzunlugu: number; // 0..100
  yuz_sekli: number; // 0..2
  sakal_stili: number; // 0..3
  sakal_yogunlugu: number; // 0..100
  ten_rengi: string;
  goz_rengi: string;
  goz_buyuklugu: number; // 0..100
  kiyafet_stili: number; // 0..3
  kiyafet_rengi: string;
  aksesuar_stili: number; // 0..3
  gozluk_stili: number; // 0..100
  raket_stili: number; // 0..2
  lastik_stili?: number; // 0..2 (Dengeli, Saldırı/Topspin, Savunma/Falso)
  // Optional overrides for opponent palettes
  sort_rengi?: string;
  corap_rengi?: string;
  ayakkabi_rengi?: string;
  ayakkabi_aksan_rengi?: string;
  yaka_aksan_rengi?: string;
  gogus_yaka_paneli?: boolean;
}

export interface GameSettings {
  grafik_kalitesi: GraphicsQuality;
  karakter_modu: CharacterRenderMode;
  konusma_modu: SpeechMode;
  ses_acik: boolean;
  ses_seviyesi: number; // 0..100 (Ana ses)
  efekt_sesi?: number; // 0..100 (Vuruş / SFX sesi)
  muzik_sesi?: number; // 0..100 (Ortam / Lo-Fi müziği)
  altyazi_acik: boolean;
  sesli_replik: boolean;
  secili_ses_uri: string;
  iki_fark_sarti: boolean;
  kural_modu: RuleMode;
  vurus_modu: HitControlMode;
  mac_formati: MatchFormat;
  oda_temasi: RoomLightingTheme;
  masa_temasi: TableTheme;
  kamera_acisi: CameraView;
  fare_hassasiyet?: number; // 50..200 (%)
  dokunmatik_kontrol?: 'oto' | 'acik' | 'kapali';
  dokunmatik_hassasiyet?: number; // 50..200 (%)
  kamera_sarsintisi?: boolean;
  ai_stili?: AiPlayStyle;
  hava_durumu?: 'auto' | 'dawn' | 'clear' | 'rain' | 'sunset' | 'night';
  atmosfer_preset?: 'klasik_yali' | 'gun_batimi' | 'yagmurlu_aksam' | 'oled_turnuva';
  zaman_modu?: 'auto' | 'sabah' | 'ogle' | 'gun_batimi' | 'gece';
  ptt_key?: string;
  top_rengi?: BallColor;
}

export type BallColor = 'white' | 'orange';

export interface SubtitleState {
  speaker: string;
  text: string;
  active: boolean;
}

export interface MatchHudSnapshot {
  oyuncu_skor: number;
  rakip_skor: number;
  oyuncu_set: number;
  rakip_set: number;
  mac_formati: MatchFormat;
  hedef_set: number;
  hedef_skor: number;
  servis_kimde: Side;
  faz: 'servis' | 'ralli' | 'top_alma' | 'bitti';
  kazanan: Side | null;
  ralli_sayisi: number;
  sektirme?: number;
  hiz?: { kmh: number; seq: number };
  sektirme_hazir?: boolean;
  toplam_ralli: number;
  en_uzun_ralli: number;
  sure_saniye: number;
  altyazi: SubtitleState | null;
  son_puan_kazanan: Side | null;
  puan_mesaji: string;
  set_mesaji: string;
  let_tekrar: boolean;
  kural_modu?: RuleMode;
  uzatma?: boolean;
  vurus_geri_bildirimi: { label: TimingQuality; seq: number } | null;
  coin_odul?: { granted: number; totalCoins: number; reason: string; rallyBonus: number } | null;
  coin_odul_bekliyor?: boolean;
  coin_odul_red?: string | null;
}

export type ArenaId = 'living_room' | 'rooftop_night' | 'neon_loft' | 'sunny_park';
export type TableTheme = 'mavi' | 'yesil' | 'siyah_altin' | 'kirmizi';
export type CameraView = 'birinci' | 'takip' | 'tv';

