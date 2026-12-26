import { Crosshair, RotateCcw, Sparkles, Trophy, Waves, X } from 'lucide-react';
import type { Dart301Snapshot } from '../game/dartGame';

export interface MiniGameHudSnapshot {
  kind: 'dartboard' | 'stone_skip';
  dart?: Dart301Snapshot & {
    lastHitLabel: string;
  };
  stone?: {
    inFlight: boolean;
    gauge01: number; // 0..1 oscillating throw meter (sweet spot: 0.55..0.88)
    lastSkips: number | null;
    lastDistanceM: number | null;
    bestSkips: number;
  };
}

interface MiniGameOverlayProps {
  hud: MiniGameHudSnapshot;
  onDartThrow: () => void;
  onDartReset: () => void;
  onStoneThrow: () => void;
  onClose: () => void;
}

export function MiniGameOverlay({
  hud,
  onDartThrow,
  onDartReset,
  onStoneThrow,
  onClose,
}: MiniGameOverlayProps) {
  if (hud.kind === 'dartboard' && hud.dart) {
    const d = hud.dart;
    return (
      <div
        className="fixed inset-0 z-30 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-5"
        data-ui-interactive="true"
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-2">
          <div className="pointer-events-auto px-4 py-2.5 rounded-2xl bg-slate-950/85 border border-white/15 backdrop-blur-md text-white shadow-xl space-y-1">
            <div className="flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-amber-300" />
              <span className="text-xs sm:text-sm font-black tracking-wide">
                301 Dart Tahtası
              </span>
              {d.bestDarts !== null && (
                <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                  <Trophy className="w-3 h-3" /> En İyi: {d.bestDarts} ok
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-4">
              <span className="text-3xl sm:text-4xl font-black tabular-nums text-amber-300">
                {d.remaining}
              </span>
              <span className="text-[11px] text-white/70">
                Atılan: <strong className="text-white tabular-nums">{d.dartsThrown}</strong> · El:{' '}
                <strong className="text-white tabular-nums">{d.visitDarts}/3</strong>
              </span>
            </div>
            {d.lastHits.length > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] text-sky-200">
                {d.lastHits.map((lbl, idx) => (
                  <span
                    key={`${lbl}-${idx}`}
                    className="px-1.5 py-0.5 rounded bg-white/10 font-bold"
                  >
                    {lbl}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onDartReset}
              title="301'i Sıfırla"
              className="h-9 px-3 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Sıfırla</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Darttan Çık"
              className="w-9 h-9 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom controls */}
        <div className="pointer-events-auto self-center w-full max-w-md rounded-2xl p-3 bg-slate-950/85 border border-white/15 backdrop-blur-md text-white shadow-2xl flex items-center justify-between gap-3">
          <div className="text-[11px] text-white/75 leading-snug">
            {d.finished ? (
              <span className="text-emerald-300 font-bold inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Tebrikler! {d.dartsThrown} okla 301 bitti!
              </span>
            ) : d.busted ? (
              <span className="text-rose-300 font-bold">
                Taştı! Puan el başına ({d.turnStartScore}) döndü.
              </span>
            ) : (
              <span>Fareyle nişan al · Tıkla veya Space ile fırlat (Esc: Çık)</span>
            )}
          </div>
          <button
            type="button"
            onClick={onDartThrow}
            className="shrink-0 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer shadow-lg"
          >
            {d.finished ? 'Yeni 301 Başlat' : 'Ok Fırlat'}
          </button>
        </div>
      </div>
    );
  }

  if (hud.kind === 'stone_skip' && hud.stone) {
    const s = hud.stone;
    const pct = Math.round(s.gauge01 * 100);
    const inSweetSpot = s.gauge01 >= 0.58 && s.gauge01 <= 0.88;
    return (
      <div
        className="fixed inset-0 z-30 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-5"
        data-ui-interactive="true"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="pointer-events-auto px-4 py-2.5 rounded-2xl bg-slate-950/85 border border-white/15 backdrop-blur-md text-white shadow-xl space-y-1">
            <div className="flex items-center gap-2">
              <Waves className="w-4 h-4 text-sky-300" />
              <span className="text-xs sm:text-sm font-black">Boğazda Taş Sektirme</span>
              {s.bestSkips > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                  <Trophy className="w-3 h-3" /> Rekor: {s.bestSkips} sekme
                </span>
              )}
            </div>
            {s.lastSkips !== null ? (
              <div className="text-xs text-white/80">
                Son Atış:{' '}
                <strong className="text-sky-300 text-sm tabular-nums">{s.lastSkips} sekme</strong> ·{' '}
                <span className="tabular-nums">{s.lastDistanceM?.toFixed(1)} m</span>
              </div>
            ) : (
              <div className="text-[11px] text-white/65">
                İskele ucundan yassı taşı en fazla kaç kez sektirebilirsin?
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Taş Sektirmeden Çık"
            className="pointer-events-auto w-9 h-9 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="pointer-events-auto self-center w-full max-w-md rounded-2xl p-3.5 bg-slate-950/85 border border-white/15 backdrop-blur-md text-white shadow-2xl space-y-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-white/70">
              <span>Fırlatma Gücü &amp; Açısı</span>
              <span className={inSweetSpot ? 'text-emerald-300 font-bold' : 'text-white/70'}>
                {inSweetSpot ? 'Kusursuz Bölge!' : 'Yeşil bölgede bas'}
              </span>
            </div>
            <div className="relative h-4 rounded-full bg-white/10 overflow-hidden border border-white/15">
              {/* Sweet spot band 58% .. 88% */}
              <div
                className="absolute inset-y-0 bg-emerald-400/35 border-x border-emerald-300/60"
                style={{ left: '58%', width: '30%' }}
              />
              {/* Moving marker */}
              <div
                className={`absolute inset-y-0 w-2 rounded-full ${
                  inSweetSpot ? 'bg-emerald-300' : 'bg-amber-300'
                }`}
                style={{ left: `calc(${pct}% - 4px)` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-white/65">
              Space veya butonla fırlat (Esc: Çık)
            </span>
            <button
              type="button"
              disabled={s.inFlight}
              onClick={onStoneThrow}
              className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer shadow-lg"
            >
              {s.inFlight ? 'Sekiyor...' : 'Taşı Fırlat!'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
