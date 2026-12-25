import { ArrowRight, Lock, RotateCcw, Star, Target, Trophy, X } from 'lucide-react';
import {
  SPIN_REQ_LABELS,
  TRICK_SHOT_LEVELS,
  type TrickShotHudSnapshot,
} from '../game/trickShotLevels';
import {
  getTotalTrickShotStars,
  type TrickShotProgress,
} from '../game/trickShotState';

interface TrickShotPickerProps {
  progress: TrickShotProgress;
  onSelectLevel: (levelId: number) => void;
  onClose: () => void;
}

export function TrickShotPickerModal({
  progress,
  onSelectLevel,
  onClose,
}: TrickShotPickerProps) {
  const totalStars = getTotalTrickShotStars(progress);
  const maxStars = TRICK_SHOT_LEVELS.length * 3;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      data-ui-interactive="true"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl p-5 sm:p-6 text-white shadow-2xl border border-amber-400/25"
        style={{
          background:
            'linear-gradient(180deg, rgba(24,28,38,0.97) 0%, rgba(12,16,24,0.98) 100%)',
        }}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/12">
          <div className="flex items-center gap-2.5">
            <Target className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Trick Shot / Bardak Devirme
              </h2>
              <p className="text-xs text-white/65">
                {TRICK_SHOT_LEVELS.length} seviye · Yıldız başına ve ilk tamamlamada coin ödülü
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-1 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {totalStars}/{maxStars}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
          {TRICK_SHOT_LEVELS.map((lvl) => {
            const stars = progress.starsByLevel[lvl.id] ?? 0;
            const unlocked = lvl.id <= progress.unlockedLevel;
            return (
              <button
                key={lvl.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectLevel(lvl.id)}
                className={`relative p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex flex-col justify-between min-h-[96px] ${
                  stars === 3
                    ? 'bg-amber-500/15 border-amber-400/55 hover:bg-amber-500/25'
                    : unlocked
                      ? 'bg-white/6 border-white/15 hover:bg-white/12 hover:border-sky-400/55'
                      : 'bg-black/30 border-white/8'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-black tabular-nums">{lvl.id}</span>
                  {!unlocked ? (
                    <Lock className="w-3.5 h-3.5 text-white/45" />
                  ) : lvl.requiredSpin !== 'any' ? (
                    <span className="px-1 py-0.5 rounded bg-fuchsia-500/25 text-fuchsia-200 text-[9px] font-bold">
                      Falso
                    </span>
                  ) : null}
                </div>
                <div className="text-[11px] font-semibold leading-tight text-white/90 line-clamp-2 my-1">
                  {lvl.title}
                </div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= stars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-white/20'
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface TrickShotHudOverlayProps {
  snapshot: TrickShotHudSnapshot;
  onShoot: () => void;
  onRetry: () => void;
  onNextLevel: () => void;
  onOpenLevels: () => void;
  onExit: () => void;
}

export function TrickShotHudOverlay({
  snapshot,
  onShoot,
  onRetry,
  onNextLevel,
  onOpenLevels,
  onExit,
}: TrickShotHudOverlayProps) {
  const hasNext = snapshot.levelId < TRICK_SHOT_LEVELS.length;

  return (
    <div className="fixed inset-0 z-25 pointer-events-none safe-inset-pad">
      {/* Top Bar */}
      <div className="absolute top-3 inset-x-3 flex flex-wrap items-start justify-between gap-2">
        <div
          className="px-3.5 py-2 rounded-xl border border-amber-400/35 text-white max-w-md pointer-events-auto"
          style={{ background: 'rgba(18, 22, 32, 0.88)' }}
        >
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-black text-sm">
              Seviye {snapshot.levelId}: {snapshot.title}
            </span>
          </div>
          <p className="text-[11px] text-white/75 mt-0.5">{snapshot.hint}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
            {snapshot.cupsTotal > 0 && (
              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-400/35">
                Bardak: {snapshot.cupsHit}/{snapshot.cupsTotal}
              </span>
            )}
            {snapshot.ringsTotal > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/35">
                Halka: {snapshot.ringsHit}/{snapshot.ringsTotal}
              </span>
            )}
            <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/35">
              Top: {snapshot.ballsLeft}/{snapshot.ballsLimit}
            </span>
            {snapshot.requiredSpin !== 'any' && (
              <span className="px-2 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/35">
                {SPIN_REQ_LABELS[snapshot.requiredSpin]}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-2 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Yeniden</span>
          </button>
          <button
            type="button"
            onClick={onOpenLevels}
            className="px-3 py-2 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-white/20 text-xs font-bold text-white cursor-pointer"
          >
            Seviyeler
          </button>
          <button
            type="button"
            onClick={onExit}
            className="px-3 py-2 rounded-lg bg-rose-600/85 hover:bg-rose-500 border border-rose-300/35 text-xs font-bold text-white cursor-pointer"
          >
            Çıkış
          </button>
        </div>
      </div>

      {/* Live Feedback Toast */}
      {snapshot.status === 'playing' && snapshot.feedback && (
        <div
          className="absolute top-28 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold text-white shadow-xl"
          style={{
            background: 'rgba(15, 23, 42, 0.88)',
            border: '1px solid rgba(251, 191, 36, 0.55)',
          }}
        >
          {snapshot.feedback}
        </div>
      )}

      {/* Bottom Shoot Hint / Button */}
      {snapshot.status === 'playing' && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onShoot}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:brightness-105 text-slate-950 font-black text-sm shadow-xl cursor-pointer active:scale-95"
          >
            Atış Yap (Tık / Space)
          </button>
          <span className="px-2.5 py-0.5 rounded bg-black/60 text-[11px] text-white/80">
            Fare ile nişan al · Hızlı kaydırarak falso ver
          </span>
        </div>
      )}

      {/* Level Complete / Failed Modal */}
      {snapshot.status !== 'playing' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto">
          <div
            className="w-full max-w-sm rounded-2xl p-6 text-center text-white border shadow-2xl"
            style={{
              background: 'rgba(20, 26, 36, 0.96)',
              borderColor:
                snapshot.status === 'won'
                  ? 'rgba(251, 191, 36, 0.6)'
                  : 'rgba(248, 113, 113, 0.5)',
            }}
          >
            <div className="mx-auto w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mb-3">
              {snapshot.status === 'won' ? (
                <Trophy className="w-6 h-6 text-amber-300" />
              ) : (
                <Target className="w-6 h-6 text-rose-300" />
              )}
            </div>
            <h3 className="text-2xl font-black">
              {snapshot.status === 'won' ? 'Bölüm Tamamlandı!' : 'Top Kalmadı'}
            </h3>
            <p className="text-xs text-white/70 mt-1">
              Seviye {snapshot.levelId}: {snapshot.title}
            </p>

            {snapshot.status === 'won' && (
              <>
                <div className="mt-4 flex items-center justify-center gap-2">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-9 h-9 ${
                        s <= snapshot.stars
                          ? 'fill-amber-400 text-amber-300 drop-shadow-md'
                          : 'text-white/20'
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-2 text-xs text-white/80 tabular-nums">
                  Kullanılan Top: {snapshot.ballsUsed}/{snapshot.ballsLimit}
                </p>
                {(snapshot.grantedCoins ?? 0) > 0 ? (
                  <div className="mt-2 inline-flex px-3.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 font-extrabold text-sm">
                    +{snapshot.grantedCoins} Coin
                  </div>
                ) : (
                  <div className="mt-2 text-[11px] text-white/55">
                    Bu yıldızların coin ödülü daha önce alındı.
                  </div>
                )}
              </>
            )}

            <div className="mt-5 flex flex-col gap-2">
              {snapshot.status === 'won' && hasNext && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Sonraki Seviye</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onRetry}
                className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {snapshot.status === 'won' ? 'Tekrar Dene' : 'Baştan Başla'}
              </button>
              <button
                type="button"
                onClick={onOpenLevels}
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
              >
                Seviye Seçimine Dön
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
