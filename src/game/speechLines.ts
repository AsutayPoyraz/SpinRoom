import { OPPONENTS, OPPONENT_EXTRA_LINES } from './data';
import type { InteractableId } from './colliders';
import type { TrickShotSpinReq } from './trickShotLevels';

export interface SpokenLineSpec {
  speakerId: string;
  speakerName: string;
  text: string;
}

export const OPPONENT_SELECT_REACTIONS: Record<'can' | 'deniz' | 'kerem', string[]> = {
  can: [
    'Harika seçim! Eğlenceli bir maç bizi bekliyor.',
    'Ben hazırım! Topu oyuna sokalım.',
  ],
  deniz: [
    'Güzel tercih. Dengeli ve keyifli bir maç olsun.',
    'Hazırım. Bakalım ritmi kim kuracak?',
  ],
  kerem: [
    'Cesur seçim. Masada acımam, haberin olsun.',
    'Tamam, kabul. Hızıma yetişebilecek misin bakalım.',
  ],
};

export const POST_SELECT_WALK_LINES: Record<'can' | 'deniz' | 'kerem', string> = {
  can: 'Hadi kalkalım! Raketler komodinin çekmecesindeydi.',
  deniz: 'Kalkalım bakalım, raketler komodinde duruyor.',
  kerem: 'Oyalanmayalım, komodinden raketleri alıp masaya geçelim.',
};

export const POST_SELECT_DRAWER_LINES: string[] = [
  'Raketler yerinde, herkes kendi raketini alıyor.',
  'İşte benim raketim. Tam elime göre!',
];

export const POST_SELECT_TABLE_LINES: Record<'can' | 'deniz' | 'kerem', string> = {
  can: 'Masa hazır! Isınmaya başlıyoruz, iyi şanslar!',
  deniz: 'Yerlerimizi aldık. Temiz bir maç olsun!',
  kerem: 'Masanın başındayız. İlk topu bekliyorum!',
};

export const EVENT_CALLOUTS = {
  letServe: [
    'Top fileye takıldı — Let! Servis tekrarlanıyor.',
    'File teması var, Let kararı. Servis yeniden atılacak.',
  ],
  serveFault: [
    'Servis hatası! Sayı karşı tarafa yazıldı.',
    'Top geçmedi, servis hatası.',
  ],
  diagonalFault: [
    'Çapraz servis kuralı ihlali! Sayı karşı tarafa.',
  ],
  acePlayer: [
    'Müthiş servis! Doğrudan Ace sayısı!',
    'Karşılanamayan servis — harika Ace!',
  ],
  aceOpponent: [
    'Sert servis, dokunamadın — Ace!',
    'Servis doğrudan sayı oldu!',
  ],
  smashPlayer: [
    'Çok sert smaç! Top adeta uçtu!',
    'Kusursuz zamanlama ve müthiş hız!',
  ],
  deuce: [
    'Skor eşitlendi! Uzatma oyununa giriyoruz, 2 fark şart!',
    'Denge bozulmuyor, şimdi uzatma heyecanı!',
  ],
  matchPointPlayer: [
    'Maç sayısı! Bir sayı daha alırsan maç senin!',
    'Kritik an — maç sayısı için servis başlıyor!',
  ],
  matchPointOpponent: [
    'Dikkat! Rakip maç sayısında, savunmayı sıkı tut!',
    'Kritik servis — rakip maçı bitirmek üzere!',
  ],
  comebackPlayer: [
    'İnanılmaz geri dönüş! Farkı eritip oyuna ortak oldun!',
    'Müthiş direnç, harika bir geri dönüş!',
  ],
  comebackOpponent: [
    'Rakip seri yakaladı ve geri döndü, tempoyu koru!',
  ],
  setWonPlayer: [
    'Harika set! Skor avantajı sende, bir sonraki sete geçiyoruz!',
  ],
  setWonOpponent: [
    'Bu set rakibin oldu, sonraki sette karşılık ver!',
  ],
};

export const FREE_ROAM_ENTER_LINE = 'Oda sakin görünüyor, etrafa göz atabilir veya masaya geçebilirsin.';

export const FREE_ROAM_INTERACTABLE_LINES: Record<InteractableId, SpokenLineSpec[]> = {
  sofa: [
    { speakerId: 'can', speakerName: 'Can', text: 'Burası çok rahat ama bir maç atmaya her zaman varım!' },
    { speakerId: 'deniz', speakerName: 'Deniz', text: 'İstersen menüden rakibini seç, masada buluşalım.' },
    { speakerId: 'kerem', speakerName: 'Kerem', text: 'Koltukta dinlenmek güzel de asıl heyecan masada.' },
  ],
  table: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Masa ve file tam ayarında, hemen maça çıkabilirim.' },
  ],
  wardrobe: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Gardıroptan tarzımı ve formamı değiştirebilirim.' },
  ],
  sideboard: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Komodinde tahta, lastik ve oda dekorları duruyor.' },
  ],
  arena_board: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Buradan farklı sahalar ve açık hava arenaları açabilirim.' },
  ],
  tv_radio: [
    { speakerId: 'player', speakerName: 'Sen', text: 'TV skor ekranı hazır, radyodan Lo-Fi müzik de açabilirim.' },
  ],
  trophy_shelf: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Kupa rafı kazanılan şampiyonluklar ve başarımları bekliyor!' },
  ],
  sliding_door: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Sürgülü camı açıp Boğaz havası alabilirim.' },
  ],
  tea_tray: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Boğaz manzarasına karşı sıcacık bir çay harika gider!' },
  ],
  workbench: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Buradan kenar bandını, lastik rengini ve masa monogramını düzenleyebilirim.' },
  ],
  ferry_wave: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Vapur tam karşımızdan geçiyor — kaptana el sallayabilirim!' },
  ],
  cat: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Mırrr... Bizim yalının tekiri keyfine bakıyor!' },
  ],
  memory_frame_0: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Anı Duvarı — Fotoğraf Modundan (P) veya bilgisayardan kareler asabilirim.' },
  ],
  memory_frame_1: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Anı Duvarı — Boğaz manzaralı kareleri burada sergileyebilirim.' },
  ],
  memory_frame_2: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Anı Duvarı — İstediğim fotoğrafı çerçeveye yerleştirebilirim.' },
  ],
  memory_frame_3: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Anı Duvarı — Her çerçeve tarayıcı hafızasında güvenle saklanır.' },
  ],
  dartboard: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Maç öncesi el ısıtmak için birkaç 301 dart atışı yapabilirim.' },
  ],
  stone_skip: [
    { speakerId: 'player', speakerName: 'Sen', text: 'Boğazın sakin sularında yassı taş sektirme vakti!' },
  ],
};

export const TRICK_SHOT_LINES = {
  cupHit: ['Tam isabet! Bardak devrildi!', 'Temiz vuruş, bir bardak daha düştü!'],
  ringHit: ['Harika açı! Top halkadan geçti!', 'Tam ortasından, halkadan geçirdin!'],
  win: ['Mükemmel atış! Bölümü başarıyla tamamladın!', 'Şahane bitiriş, hedefler temizlendi!'],
  fail: ['Toplar tükendi, açıyı ayarlayıp tekrar dene!', 'Az farkla kaçtı, bir daha deneyelim!'],
  spinReq: (label: string) => `Bu bölüm için ${label} falso vermen gerekiyor!`,
};

export function pickRandomLine(lines: readonly string[], prevIdx = -1): { text: string; index: number } {
  if (lines.length === 0) return { text: '', index: -1 };
  let idx = Math.floor(Math.random() * lines.length);
  if (lines.length > 1 && idx === prevIdx) {
    idx = (idx + 1) % lines.length;
  }
  return { text: lines[idx], index: idx };
}

/**
 * Klasör bazlı (/audio/voices/{id}/) sabit ses dosyaları çaldığında boş metin yerine
 * karaktere uygun Türkçe altyazı döndürür.
 */
export function resolveFolderClipSubtitle(
  opponentId: string,
  clipIndex: number,
  fallbackText?: string,
): string {
  const cleanFallback = fallbackText?.trim();
  if (cleanFallback) return cleanFallback;

  const opp = OPPONENTS.find((o) => o.id === opponentId);
  const extra = OPPONENT_EXTRA_LINES[opponentId];
  const pool: string[] = [];
  if (extra?.selam) pool.push(extra.selam);
  if (opp) {
    pool.push(...opp.replikler_oyuncu_kazandi, ...opp.replikler_rakip_kazandi);
  }
  if (pool.length === 0) return 'Güzel ralli!';
  const safeIdx = Math.abs(Math.floor(clipIndex)) % pool.length;
  return pool[safeIdx];
}

export function buildTournamentMatchCallout(roundIndex: number, opponentName: string): string {
  if (roundIndex === 0) {
    return `Turnuva çeyrek finali başlıyor! İlk rakibin ${opponentName}.`;
  }
  if (roundIndex === 1) {
    return `Yarı final zamanı! Karşında ${opponentName} var, başarılar!`;
  }
  return `Büyük final başlıyor! Şampiyonluk için rakibin ${opponentName}!`;
}

export function describeSpinRequirement(req: TrickShotSpinReq, label: string): string {
  if (req === 'any') return '';
  return TRICK_SHOT_LINES.spinReq(label);
}
