import { ArrowLeft, Hand, Mouse } from 'lucide-react';
import type { InteractablePoint } from '../game/colliders';

interface FreeRoamHudOverlayProps {
  nearest: InteractablePoint | null;
  pointerLocked: boolean;
  onInteract: () => void;
  onExit: () => void;
  onVirtualMove?: (forward: number, strafe: number) => void;
}

export function FreeRoamHudOverlay({
  nearest,
  pointerLocked,
  onInteract,
  onExit,
  onVirtualMove,
}: FreeRoamHudOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* Minimal center reticle */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-white/80 bg-white/30"
        aria-hidden="true"
      />

      {/* Top-left compact controls guide */}
      <div
        className="absolute left-3.5 top-3.5 sm:left-5 sm:top-5 px-3 py-2 rounded-xl text-[11px] sm:text-xs font-medium text-white/90 flex flex-col gap-0.5"
        style={{
          background: 'rgba(18, 22, 28, 0.72)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
        }}
      >
        <span className="font-bold text-amber-300">Evde Serbest Gezinme</span>
        <span className="hidden sm:inline text-white/80">
          WASD: Yürü · Shift: Koş · Fare: Bak · E: Etkileşim · Esc: Menü
        </span>
        {!pointerLocked && (
          <span className="hidden sm:inline-flex items-center gap-1 text-sky-300 mt-0.5">
            <Mouse className="w-3 h-3" />
            Bakış için ekrana tıkla veya sürükle
          </span>
        )}
      </div>

      {/* Top-right Return to Menu */}
      <button
        type="button"
        onClick={onExit}
        className="pointer-events-auto absolute right-3.5 top-3.5 sm:right-5 sm:top-5 h-9 sm:h-10 px-3.5 rounded-xl bg-black/65 hover:bg-black/85 border border-white/20 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Menüye Dön</span>
      </button>

      {/* Contextual [E] interaction prompt */}
      {nearest && (
        <button
          type="button"
          onClick={onInteract}
          className="pointer-events-auto absolute left-1/2 bottom-20 sm:bottom-10 -translate-x-1/2 px-5 py-2.5 rounded-2xl text-white flex items-center gap-3 cursor-pointer transition-transform active:scale-95 shadow-2xl"
          style={{
            background: 'rgba(18, 26, 38, 0.88)',
            border: '1px solid rgba(96, 178, 255, 0.7)',
            boxShadow: '0 0 24px rgba(59, 130, 246, 0.35)',
          }}
        >
          <span className="w-7 h-7 rounded-lg bg-sky-500 text-slate-950 font-black text-sm inline-flex items-center justify-center shrink-0">
            E
          </span>
          <span className="flex flex-col text-left leading-tight">
            <span className="text-[11px] uppercase tracking-wider text-sky-300 font-semibold">
              {nearest.label}
            </span>
            <span className="text-sm font-bold">{nearest.actionHint}</span>
          </span>
          <Hand className="w-4 h-4 text-sky-200 ml-0.5 shrink-0" />
        </button>
      )}

      {/* Compact mobile touch pad */}
      {onVirtualMove && (
        <div className="sm:hidden pointer-events-auto absolute left-4 bottom-4 grid grid-cols-3 gap-1.5 w-32">
          <div />
          <button
            type="button"
            aria-label="İleri"
            onPointerDown={() => onVirtualMove(1, 0)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerCancel={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-9 rounded-lg bg-black/55 border border-white/20 text-white text-xs font-bold"
          >
            ▲
          </button>
          <div />
          <button
            type="button"
            aria-label="Sol"
            onPointerDown={() => onVirtualMove(0, -1)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerCancel={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-9 rounded-lg bg-black/55 border border-white/20 text-white text-xs font-bold"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Geri"
            onPointerDown={() => onVirtualMove(-1, 0)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerCancel={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-9 rounded-lg bg-black/55 border border-white/20 text-white text-xs font-bold"
          >
            ▼
          </button>
          <button
            type="button"
            aria-label="Sağ"
            onPointerDown={() => onVirtualMove(0, 1)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerCancel={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-9 rounded-lg bg-black/55 border border-white/20 text-white text-xs font-bold"
          >
            ▶
          </button>
        </div>
      )}
    </div>
  );
}
