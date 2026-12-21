import { useState } from 'react';
import { HelpCircle, Pause, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import type { MatchHudSnapshot, OpponentProfile, ScreenMode } from '../game/types';

interface MatchHudOverlayProps {
  mode: ScreenMode;
  opponent: OpponentProfile;
  hud: MatchHudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnMenu: () => void;
  onServeNow: () => void;
  onOpenSettings: () => void;
}

export function MatchHudOverlay({
  mode,
  opponent,
  hud,
  muted,
  onToggleMute,
  onTogglePause,
  onRestart,
  onReturnMenu,
  onServeNow,
  onOpenSettings,
}: MatchHudOverlayProps) {
  const [showHelp, setShowHelp] = useState(false);
  const showVictoryModal = mode === 'gameover' || hud.faz === 'bitti';
  const showPauseModal = mode === 'paused' && !showVictoryModal;
  const playerWon = hud.kazanan === 'player';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Top-Center Compact Glass Scoreboard (Strictly top: 16px, never clipped!) */}
      <header className="absolute top-4 inset-x-0 flex flex-col items-center px-3">
        <div
          className="flex items-center overflow-hidden rounded-xl max-w-[94vw]"
          style={{
            background: 'linear-gradient(180deg, rgba(38, 46, 56, 0.90) 0%, rgba(22, 27, 34, 0.92) 100%)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            boxShadow: '0 8px 26px rgba(0, 0, 0, 0.4)',
          }}
        >
          {/* Opponent side */}
          <div className="flex items-center gap-2.5 pl-2.5 pr-3.5 sm:pr-5 py-1.5 min-w-[120px] sm:min-w-[170px]">
            <img
              src={opponent.portre}
              alt={opponent.ad}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-md object-cover object-top border border-white/25 shrink-0"
            />
            <div className="flex flex-col leading-tight">
              <span className="text-sm sm:text-base font-bold text-white whitespace-nowrap">
                {opponent.ad}
              </span>
              <span className="text-[11px] font-medium text-white/70 whitespace-nowrap">
                {opponent.seviye}
              </span>
            </div>
          </div>

          {/* Center Score Block */}
          <div
            className="flex items-center justify-center gap-2 sm:gap-3 px-4 sm:px-7 py-2 shrink-0"
            style={{
              background: 'rgba(14, 18, 24, 0.68)',
              borderLeft: '1px solid rgba(255,255,255,0.14)',
              borderRight: '1px solid rgba(255,255,255,0.14)',
            }}
          >
            <span
              className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums leading-none"
              aria-label={`Rakip skor ${hud.rakip_skor}`}
            >
              {hud.rakip_skor}
            </span>
            <span className="text-base sm:text-xl font-bold text-white/60 leading-none">-</span>
            <span
              className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums leading-none"
              aria-label={`Oyuncu skor ${hud.oyuncu_skor}`}
            >
              {hud.oyuncu_skor}
            </span>
          </div>

          {/* Player side ("Siz") */}
          <div className="flex items-center justify-center px-4 sm:px-6 py-2 min-w-[78px] sm:min-w-[140px]">
            <span className="text-sm sm:text-base font-bold text-white whitespace-nowrap">Siz</span>
          </div>
        </div>

        {/* Target Score tag hanging cleanly underneath */}
        <div
          className="px-4 py-0.5 rounded-b-lg text-[11px] sm:text-xs font-semibold text-white/90 tabular-nums"
          style={{
            background: 'rgba(24, 29, 36, 0.86)',
            borderLeft: '1px solid rgba(255,255,255,0.14)',
            borderRight: '1px solid rgba(255,255,255,0.14)',
            borderBottom: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          Hedef: {hud.hedef_skor}
        </div>
      </header>

      {/* Top-Right Compact Utility Buttons (Mute, Help ?, Restart, Pause) */}
      <div className="absolute top-4 right-4 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setShowHelp((s) => !s);
          }}
          aria-label="Kontrol İpuçları"
          title="Kontrol İpuçları"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: showHelp ? 'rgba(37, 99, 235, 0.85)' : 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <HelpCircle className="w-4 h-4" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
          title={muted ? 'Sesi Aç' : 'Sesi Kapat'}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          aria-label="Yeniden Başlat"
          title="Yeniden Başlat"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          aria-label="Duraklat"
          title="Duraklat (Esc)"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Expandable Compact Help Card (top-right below ? icon) */}
      {showHelp && (
        <div
          className="absolute top-15 right-4 rounded-xl px-4 py-3 text-xs text-white/90 space-y-1.5 pointer-events-auto max-w-[230px]"
          style={{
            background: 'rgba(24, 29, 36, 0.9)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.38)',
          }}
        >
          <div className="font-bold text-white mb-1">Kontroller</div>
          <div><span className="text-sky-300 font-semibold">Fare / A-D:</span> Raket yönü</div>
          <div><span className="text-sky-300 font-semibold">Tık / Space:</span> Servis &amp; Vuruş</div>
          <div><span className="text-sky-300 font-semibold">Esc / P:</span> Duraklat</div>
        </div>
      )}

      {/* Subtle, small translucent serve hint (NO big blocking blue button over racket!) */}
      {mode === 'playing' &&
        hud.faz === 'servis' &&
        hud.servis_kimde === 'player' &&
        !hud.altyazi?.active && (
          <button
            type="button"
            onClick={onServeNow}
            className="absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium text-white/92 cursor-pointer transition-opacity hover:opacity-100 pointer-events-auto"
            style={{
              background: 'rgba(20, 24, 30, 0.62)',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.28)',
            }}
          >
            Servis için Tık / Space
          </button>
        )}

      {/* Post-Point Speaker Subtitle Bar (Reference 2 & 3 style) */}
      {hud.altyazi?.active && (
        <div
          className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 px-5 py-2 rounded-lg max-w-[90vw]"
          role="status"
          aria-live="polite"
          style={{
            background: 'rgba(24, 27, 32, 0.86)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 10px 24px rgba(0, 0, 0, 0.4)',
          }}
        >
          <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-white/90 shrink-0" />
          <span className="text-sm sm:text-lg font-medium text-white tracking-wide whitespace-nowrap">
            {hud.altyazi.speaker}: &ldquo;{hud.altyazi.text}&rdquo;
          </span>
        </div>
      )}

      {/* Quiet flat control hint tucked cleanly in BOTTOM-LEFT corner */}
      {mode === 'playing' && (
        <div
          className="hidden sm:block absolute bottom-3 left-4 px-2.5 py-1 rounded-md text-[11px] font-medium text-white/90 tracking-wide whitespace-nowrap"
          style={{
            background: 'rgba(18, 22, 28, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
          }}
        >
          Fare / A-D Raket · Tık / Space Servis &amp; Vuruş · Esc Duraklat
        </div>
      )}

      {/* Pause Modal */}
      {showPauseModal && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-auto"
          style={{ background: 'rgba(12, 16, 22, 0.56)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Oyun Duraklatıldı"
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6 text-center"
            style={{
              background: 'rgba(30, 36, 44, 0.94)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.5)',
            }}
          >
            <h2 className="text-2xl font-extrabold text-white">Duraklatıldı</h2>
            <p className="mt-1 text-sm text-white/70">
              {opponent.ad} {hud.rakip_skor} - {hud.oyuncu_skor} Siz
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-2.5 rounded-xl font-bold text-white cursor-pointer hover:brightness-110"
                style={{
                  background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
                  border: '1px solid rgba(147, 197, 253, 0.75)',
                }}
              >
                Devam Et
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 rounded-xl font-semibold text-white/90 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                }}
              >
                Yeniden Başla
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2.5 rounded-xl font-semibold text-white/90 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                }}
              >
                Ayarlar &amp; Ses / .GLB
              </button>
              <button
                type="button"
                onClick={onReturnMenu}
                className="w-full py-2.5 rounded-xl font-semibold text-white/80 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                Ana Menüye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {showVictoryModal && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-auto"
          style={{ background: 'rgba(12, 16, 22, 0.6)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Maç Bitti"
        >
          <div
            className="w-full max-w-md rounded-2xl p-6 text-center"
            style={{
              background: 'rgba(30, 36, 44, 0.95)',
              border: playerWon
                ? '1px solid rgba(96, 178, 255, 0.75)'
                : '1px solid rgba(248, 113, 113, 0.55)',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.55)',
            }}
          >
            <div className="mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-3 bg-white/10">
              <Trophy className={`w-6 h-6 ${playerWon ? 'text-amber-300' : 'text-slate-300'}`} />
            </div>
            <h2 className="text-3xl font-black text-white">
              {playerWon ? 'Kazandın!' : 'Maçı Kaybettin'}
            </h2>
            <p className="mt-1 text-sm text-white/75">
              {opponent.ad} ({opponent.seviye}) karşısında maç sona erdi.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[11px] uppercase text-white/60 font-semibold">Skor</div>
                <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {hud.rakip_skor} - {hud.oyuncu_skor}
                </div>
              </div>
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[11px] uppercase text-white/60 font-semibold">En Uzun</div>
                <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {hud.en_uzun_ralli}
                </div>
              </div>
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[11px] uppercase text-white/60 font-semibold">Süre</div>
                <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {Math.round(hud.sure_saniye)}s
                </div>
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onReturnMenu}
                className="flex-1 py-2.5 rounded-xl font-semibold text-white/90 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                }}
              >
                Ana Menü
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="flex-1 py-2.5 rounded-xl font-bold text-white cursor-pointer hover:brightness-110"
                style={{
                  background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
                  border: '1px solid rgba(147, 197, 253, 0.8)',
                }}
              >
                Tekrar Oyna
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
