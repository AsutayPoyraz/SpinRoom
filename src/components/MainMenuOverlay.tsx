import { Play, Settings, Shirt, User } from 'lucide-react';
import { OPPONENTS } from '../game/data';
import { clampTargetScore } from '../game/rules';
import type { OpponentProfile } from '../game/types';

interface MainMenuOverlayProps {
  selectedOpponent: OpponentProfile;
  targetScore: number;
  onSelectOpponent: (opp: OpponentProfile) => void;
  onChangeTargetScore: (score: number) => void;
  onStartMatch: () => void;
  onOpenEditor: () => void;
  onOpenSettings: () => void;
  onReplayIntro: () => void;
  onStartTournament: () => void;
}

const SCORE_PRESETS = [5, 11, 21];

export function MainMenuOverlay({
  selectedOpponent,
  targetScore,
  onSelectOpponent,
  onChangeTargetScore,
  onStartMatch,
  onOpenEditor,
  onOpenSettings,
  onReplayIntro,
  onStartTournament,
}: MainMenuOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-5 sm:px-8 sm:py-6 pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse at center, rgba(24, 30, 38, 0.08) 0%, rgba(16, 20, 26, 0.34) 100%)',
      }}
    >
      {/* Top Right Utility Icons ONLY (no "< ANA MENÜ" on top-left per user instruction) */}
      <div className="w-full flex items-center justify-end gap-2.5 pointer-events-auto">
        <button type="button" onClick={onStartTournament} className="h-10 px-3 rounded-lg bg-amber-400 text-sm font-bold text-black cursor-pointer">
          Turnuva
        </button>
        <button type="button" onClick={onReplayIntro} className="h-10 px-3 rounded-lg bg-black/50 text-sm text-white cursor-pointer">
          Hikayeyi İzle
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Ayarlar"
          title="Ayarlar"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-white/90 hover:text-white transition-transform hover:scale-105 cursor-pointer"
          style={{
            background: 'rgba(32, 36, 42, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
          }}
        >
          <Settings className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onOpenEditor}
          aria-label="Karakter Düzenle"
          title="Karakter Düzenle"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-white/90 hover:text-white transition-transform hover:scale-105 cursor-pointer"
          style={{
            background: 'rgba(32, 36, 42, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
          }}
        >
          <User className="w-5 h-5" />
        </button>
      </div>

      {/* Main Center Stack */}
      <div className="flex flex-col items-center w-full max-w-5xl -mt-3 sm:-mt-5">
        {/* Title & Subtitle */}
        <h1
          className="text-4xl sm:text-6xl font-black italic tracking-wide text-white uppercase leading-none"
          style={{
            textShadow: '0 4px 18px rgba(0, 0, 0, 0.55), 0 1px 2px rgba(0, 0, 0, 0.7)',
          }}
        >
          MASA TENİSİ
        </h1>
        <p
          className="mt-2 text-lg sm:text-2xl font-bold tracking-[0.06em] text-white/95 uppercase"
          style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.55)' }}
        >
          RAKİBİNİ SEÇ
        </p>

        {/* 3 Opponent Cards Side-by-Side */}
        <div
          className="mt-5 sm:mt-7 grid grid-cols-3 items-center gap-3 sm:gap-6 w-full max-w-[920px] pointer-events-auto"
          role="radiogroup"
          aria-label="Rakip seçimi"
        >
          {OPPONENTS.map((opp) => {
            const isSelected = opp.id === selectedOpponent.id;
            return (
              <button
                key={opp.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${opp.ad}, ${opp.seviye}, ${opp.oyun_stili}`}
                onClick={() => onSelectOpponent(opp)}
                className="group relative flex flex-col text-left rounded-xl overflow-hidden transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                style={{
                  background: isSelected
                    ? 'linear-gradient(180deg, rgba(44, 72, 108, 0.84) 0%, rgba(28, 38, 52, 0.90) 100%)'
                    : 'linear-gradient(180deg, rgba(50, 52, 56, 0.78) 0%, rgba(34, 37, 43, 0.88) 100%)',
                  border: isSelected
                    ? '2px solid rgba(96, 178, 255, 0.95)'
                    : '1px solid rgba(255, 255, 255, 0.22)',
                  boxShadow: isSelected
                    ? '0 0 28px rgba(59, 130, 246, 0.52), 0 18px 36px rgba(0, 0, 0, 0.44)'
                    : '0 12px 26px rgba(0, 0, 0, 0.36)',
                  transform: isSelected ? 'scale(1.06)' : 'scale(0.95)',
                  zIndex: isSelected ? 2 : 1,
                }}
              >
                {/* Top-Left SEÇİLDİ tag when active */}
                {isSelected && (
                  <span
                    className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded text-[11px] font-bold tracking-wide text-white uppercase"
                    style={{
                      background: 'rgba(30, 64, 110, 0.9)',
                      border: '1px solid rgba(125, 200, 255, 0.7)',
                    }}
                  >
                    SEÇİLDİ
                  </span>
                )}

                {/* Portrait */}
                <div className="relative w-full aspect-[1.08/1] overflow-hidden bg-slate-800/60">
                  <img
                    src={opp.portre}
                    alt={opp.ad}
                    draggable={false}
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div
                    className="absolute inset-x-0 bottom-0 h-14 pointer-events-none"
                    style={{
                      background: isSelected
                        ? 'linear-gradient(180deg, rgba(28,38,52,0) 0%, rgba(28,38,52,0.88) 100%)'
                        : 'linear-gradient(180deg, rgba(34,37,43,0) 0%, rgba(34,37,43,0.88) 100%)',
                    }}
                  />
                </div>

                {/* Card Details */}
                <div className="px-3.5 sm:px-4 pt-2 pb-3.5 sm:pb-4">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                    <span className="text-lg sm:text-2xl font-bold text-white leading-tight">
                      {opp.ad}
                    </span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold leading-snug"
                      style={{
                        background: opp.rozet_bg,
                        border: `1px solid ${opp.rozet_border}`,
                        color: opp.rozet_text,
                      }}
                    >
                      {opp.seviye}
                    </span>
                  </div>

                  <div className="mt-2 space-y-1 text-xs sm:text-sm">
                    <div className="flex items-center justify-between text-white/80">
                      <span>Seviye:</span>
                      <span className="font-semibold text-white">{opp.seviye}</span>
                    </div>
                    <div className="flex items-center justify-between text-white/80">
                      <span>Stil:</span>
                      <span className="font-semibold text-white">{opp.oyun_stili}</span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Target Score Selector Bar */}
        <div
          className="relative mt-5 sm:mt-6 flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 rounded-xl pointer-events-auto"
          style={{
            background: 'rgba(30, 35, 42, 0.84)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.32)',
          }}
        >
          <span className="text-sm sm:text-base font-medium text-white/85 mr-1">
            Hedef Skor:
          </span>
          {SCORE_PRESETS.map((val) => {
            const active = targetScore === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => onChangeTargetScore(val)}
                aria-pressed={active}
                className="min-w-[54px] px-3.5 py-1.5 rounded-lg text-sm sm:text-base font-bold tabular-nums transition-all cursor-pointer"
                style={{
                  background: active
                    ? 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)'
                    : 'rgba(255, 255, 255, 0.08)',
                  border: active
                    ? '1px solid rgba(147, 197, 253, 0.9)'
                    : '1px solid rgba(255, 255, 255, 0.18)',
                  color: active ? '#ffffff' : 'rgba(255, 255, 255, 0.86)',
                  boxShadow: active ? '0 0 14px rgba(59, 130, 246, 0.55)' : 'none',
                }}
              >
                {val}
              </button>
            );
          })}
          {/* Optional custom SpinBox */}
          <label className="flex items-center gap-1.5 ml-1 text-xs text-white/70">
            <span className="sr-only">Özel hedef skor</span>
            <input
              type="number"
              min={1}
              max={99}
              value={targetScore}
              onChange={(e) => onChangeTargetScore(clampTargetScore(Number(e.target.value)))}
              aria-label="Özel hedef skor"
              className="w-14 px-2 py-1.5 rounded-lg text-center text-sm font-semibold tabular-nums text-white outline-none focus:ring-2 focus:ring-sky-400"
              style={{
                background: 'rgba(15, 20, 26, 0.65)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
              }}
            />
          </label>
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="flex items-center justify-center gap-3.5 sm:gap-5 pointer-events-auto pb-1">
        <button
          type="button"
          onClick={onOpenEditor}
          className="flex items-center gap-2.5 px-6 sm:px-8 py-3 rounded-xl text-sm sm:text-base font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
          style={{
            background: 'rgba(34, 38, 42, 0.88)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
          }}
        >
          <Shirt className="w-4 h-4 text-white/90" />
          <span>Karakter Düzenle</span>
        </button>

        <button
          type="button"
          data-start="true"
          onClick={onStartMatch}
          className="flex items-center gap-2.5 px-8 sm:px-11 py-3 rounded-xl text-sm sm:text-base font-bold text-white transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
          style={{
            background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
            border: '1px solid rgba(147, 197, 253, 0.85)',
            boxShadow: '0 0 22px rgba(59, 130, 246, 0.45), 0 8px 22px rgba(0, 0, 0, 0.35)',
          }}
        >
          <Play className="w-4 h-4 fill-white" />
          <span>Maça Başla</span>
        </button>
      </div>
    </div>
  );
}
