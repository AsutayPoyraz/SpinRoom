import type { MatchStats } from './matchStats';
import type { AiPlayStyle } from './types';

export interface MatchAnalysisReport {
  dominantSide: 'sol' | 'orta' | 'sağ' | 'dengeli';
  sidePcts: [number, number, number];
  totalPlayerBounces: number;
  spinBreakdown: {
    topspinPct: number;
    backspinPct: number;
    flatPct: number;
    total: number;
  };
  avgSmashKmh: number;
  netErrorPct: number;
  outErrorPct: number;
  backspinLossPct: number | null;
  coachingTips: string[];
  aiStyleLabel: string | null;
}

const STYLE_LABELS: Record<Exclude<AiPlayStyle, 'auto'>, string> = {
  kesmeci: 'Kesmeci (Defansif)',
  smacci: 'Smaççı (Agresif)',
  kose_avcisi: 'Köşe Avcısı (Falsocu)',
};

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

/**
 * Maç içi sekme ısı haritası, spin dağılımı ve hata türlerinden
 * Türkçe koçluk özeti ve sayısal analiz üretir (saf fonksiyon).
 */
export function analyzeMatchStats(
  stats: MatchStats,
  aiPlayStyle?: AiPlayStyle,
): MatchAnalysisReport {
  // Rakip yarı sahaya (satır 0..1) giden oyuncu sekmeleri; veri yoksa ısı haritası üst yarısına düş
  const colLeft =
    stats.playerTargetCols[0] + stats.playerTargetCols[1] + stats.playerTargetCols[2] > 0
      ? stats.playerTargetCols[0]
      : (stats.heat[0] ?? 0) + (stats.heat[3] ?? 0);
  const colCenter =
    stats.playerTargetCols[0] + stats.playerTargetCols[1] + stats.playerTargetCols[2] > 0
      ? stats.playerTargetCols[1]
      : (stats.heat[1] ?? 0) + (stats.heat[4] ?? 0);
  const colRight =
    stats.playerTargetCols[0] + stats.playerTargetCols[1] + stats.playerTargetCols[2] > 0
      ? stats.playerTargetCols[2]
      : (stats.heat[2] ?? 0) + (stats.heat[5] ?? 0);

  const totalPlayerBounces = colLeft + colCenter + colRight;
  const sidePcts: [number, number, number] = [
    pct(colLeft, totalPlayerBounces),
    pct(colCenter, totalPlayerBounces),
    pct(colRight, totalPlayerBounces),
  ];

  let dominantSide: MatchAnalysisReport['dominantSide'] = 'dengeli';
  if (totalPlayerBounces >= 3) {
    const maxPct = Math.max(sidePcts[0], sidePcts[1], sidePcts[2]);
    if (maxPct >= 50) {
      if (sidePcts[0] === maxPct && sidePcts[0] > sidePcts[2]) dominantSide = 'sol';
      else if (sidePcts[2] === maxPct && sidePcts[2] > sidePcts[0]) dominantSide = 'sağ';
      else if (sidePcts[1] === maxPct) dominantSide = 'orta';
    }
  }

  const totalSpins =
    stats.playerTopspinHits + stats.playerBackspinHits + stats.playerFlatHits;
  const spinBreakdown = {
    topspinPct: pct(stats.playerTopspinHits, totalSpins),
    backspinPct: pct(stats.playerBackspinHits, totalSpins),
    flatPct: pct(stats.playerFlatHits, totalSpins),
    total: totalSpins,
  };

  const avgSmashKmh =
    stats.playerSmashCount > 0
      ? Math.round(stats.playerSmashSpeedSum / stats.playerSmashCount)
      : stats.maxSpeedKmh;

  const totalTrackedErrors = Math.max(stats.errors, stats.netErrors + stats.outErrors + stats.otherErrors);
  const netErrorPct = pct(stats.netErrors, totalTrackedErrors);
  const outErrorPct = pct(stats.outErrors, totalTrackedErrors);

  const backspinLossPct =
    stats.backspinFaced >= 2 ? pct(stats.backspinLost, stats.backspinFaced) : null;

  const coachingTips: string[] = [];

  if (dominantSide === 'sağ') {
    coachingTips.push(
      `Vuruşlarının çoğu (%${sidePcts[2]}) sağ köşeye gitti; sol köşeyi daha sık dene.`,
    );
  } else if (dominantSide === 'sol') {
    coachingTips.push(
      `Vuruşlarının çoğu (%${sidePcts[0]}) sol köşeye gitti; ritmi bozmak için sağa aç.`,
    );
  } else if (dominantSide === 'orta') {
    coachingTips.push(
      `Topların %${sidePcts[1]} kadarı ortada kaldı; köşelere yönlendirmek sayı şansını artırır.`,
    );
  } else if (totalPlayerBounces >= 3) {
    coachingTips.push('Vuruşlarını masanın her bölgesine dengeli dağıttın.');
  }

  if (backspinLossPct !== null && backspinLossPct >= 50) {
    coachingTips.push(
      `Backspin karşılama oranın düşük (gelen kesmelerin %${backspinLossPct}'inde sayı kaybettin).`,
    );
  }

  if (netErrorPct >= 35 && stats.netErrors >= 2) {
    coachingTips.push(
      `File hatası oranın yüksek (%${netErrorPct}); raketini biraz daha yukarı eğimli tut.`,
    );
  } else if (outErrorPct >= 45 && stats.outErrors >= 2) {
    coachingTips.push(
      `Dışarı hata oranın yüksek (%${outErrorPct}); daha fazla topspin vererek topu masaya indir.`,
    );
  }

  if (totalSpins >= 4) {
    if (spinBreakdown.topspinPct >= 60) {
      coachingTips.push('Agresif topspin ağırlıklı oynadın; arada kısa backspin sürprizi etkili olur.');
    } else if (spinBreakdown.flatPct >= 75) {
      coachingTips.push('Vuruşların çoğunlukla düz (%' + spinBreakdown.flatPct + '); falso ekleyerek rakibi zorla.');
    }
  }

  if (stats.playerSmashCount >= 2 && avgSmashKmh >= 85) {
    coachingTips.push(`Smaç tempon güçlü: ortalama ${avgSmashKmh} km/s.`);
  }

  if (coachingTips.length === 0) {
    coachingTips.push('İyi tempo! Daha detaylı koçluk önerisi için biraz daha uzun ralliler oyna.');
  }

  return {
    dominantSide,
    sidePcts,
    totalPlayerBounces,
    spinBreakdown,
    avgSmashKmh,
    netErrorPct,
    outErrorPct,
    backspinLossPct,
    coachingTips: coachingTips.slice(0, 4),
    aiStyleLabel: aiPlayStyle && aiPlayStyle !== 'auto' ? STYLE_LABELS[aiPlayStyle] : null,
  };
}
