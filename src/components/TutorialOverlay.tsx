import { ArrowUpRight, CheckCircle2, SkipForward, Sparkles } from 'lucide-react';
import { TUTORIAL_REWARD_COINS, TUTORIAL_STEPS, type TutorialStepId } from '../game/tutorial';

interface TutorialOverlayProps {
  step: TutorialStepId;
  onAdvance?: () => void;
  onSkip: () => void;
}

export function TutorialOverlay({ step, onAdvance, onSkip }: TutorialOverlayProps) {
  const activeIdx = TUTORIAL_STEPS.findIndex((s) => s.id === step);
  const def = activeIdx >= 0 ? TUTORIAL_STEPS[activeIdx] : null;

  return (
    <div
      className="fixed inset-x-0 top-16 sm:top-20 z-30 flex justify-center px-3 pointer-events-none select-none"
      data-ui-interactive="true"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-2xl p-3.5 sm:p-4 bg-slate-950/88 border border-amber-400/45 backdrop-blur-md text-white shadow-2xl space-y-2.5">
        {step === 'done' || !def ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-black text-emerald-300">
                  Boğaz Çırağı Rozeti Açıldı!
                </div>
                <div className="text-xs text-white/80">
                  Eğitim tamamlandı · +{TUTORIAL_REWARD_COINS} Coin hesabına eklendi.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSkip}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer shrink-0"
            >
              Harika
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                  {def.title}
                </span>
              </div>
              <button
                type="button"
                onClick={onSkip}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white/85 inline-flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3 h-3" />
                <span>Atla</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              {/* Crisp curved arrow guide */}
              <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                {def.arrowDir === 'curve' ? (
                  <svg viewBox="0 0 36 36" className="w-7 h-7 text-amber-300 fill-none stroke-current" strokeWidth="2.8" strokeLinecap="round">
                    <path d="M8 28 C10 12, 22 10, 28 10" />
                    <path d="M22 5 L29 10 L23 16" />
                  </svg>
                ) : def.arrowDir === 'serve' ? (
                  <svg viewBox="0 0 36 36" className="w-7 h-7 text-sky-300 fill-none stroke-current" strokeWidth="2.8" strokeLinecap="round">
                    <path d="M6 20 Q12 30 18 20 Q24 10 30 14" />
                    <circle cx="18" cy="20" r="2.2" className="fill-sky-300 stroke-none" />
                  </svg>
                ) : (
                  <ArrowUpRight className="w-6 h-6 text-emerald-300" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-semibold leading-snug text-white">
                  {def.instruction}
                </p>
                <div className="mt-1 text-[11px] text-sky-300 font-bold">{def.hint}</div>
              </div>
            </div>

            {/* Step progress strip + manual demo advance */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5 flex-1">
                {TUTORIAL_STEPS.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      idx < activeIdx
                        ? 'bg-emerald-400'
                        : idx === activeIdx
                          ? 'bg-amber-400'
                          : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
              {onAdvance && (
                <button
                  type="button"
                  onClick={onAdvance}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[11px] font-bold text-sky-200 cursor-pointer shrink-0"
                >
                  Tamamladım
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
