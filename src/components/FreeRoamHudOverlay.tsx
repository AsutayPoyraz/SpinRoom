import { useRef, useState } from 'react';
import { ArrowLeft, Hand, Maximize2, Minimize2, Mouse, Smartphone, Zap } from 'lucide-react';
import type { InteractablePoint } from '../game/colliders';
import { computeJoystickVector } from '../game/touchControls';

interface FreeRoamHudOverlayProps {
  nearest: InteractablePoint | null;
  pointerLocked: boolean;
  touchUiActive?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onInteract: () => void;
  onExit: () => void;
  onOpenPhone?: () => void;
  onVirtualMove?: (forward: number, strafe: number, sprint?: boolean) => void;
}

const JOYSTICK_RADIUS = 44;

export function FreeRoamHudOverlay({
  nearest,
  pointerLocked,
  touchUiActive = false,
  isFullscreen = false,
  onToggleFullscreen,
  onInteract,
  onExit,
  onOpenPhone,
  onVirtualMove,
}: FreeRoamHudOverlayProps) {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);
  const lastMoveRef = useRef<{ forward: number; strafe: number }>({ forward: 0, strafe: 0 });

  const updateJoystick = (clientX: number, clientY: number, sprintFlag = sprintLocked) => {
    const el = joyRef.current;
    if (!el || !onVirtualMove) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const vec = computeJoystickVector(clientX - cx, clientY - cy, JOYSTICK_RADIUS);
    setKnobOffset({ x: vec.normX * JOYSTICK_RADIUS, y: vec.normY * JOYSTICK_RADIUS });
    lastMoveRef.current = { forward: vec.forward, strafe: vec.strafe };
    onVirtualMove(vec.forward, vec.strafe, sprintFlag);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    lastMoveRef.current = { forward: 0, strafe: 0 };
    onVirtualMove?.(0, 0, sprintLocked);
  };

  const toggleSprint = () => {
    setSprintLocked((prev) => {
      const next = !prev;
      onVirtualMove?.(lastMoveRef.current.forward, lastMoveRef.current.strafe, next);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none safe-inset-pad">
      {/* Minimal center reticle */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-white/80 bg-white/30"
        aria-hidden="true"
      />

      {/* Responsive non-overlapping top header bar */}
      <div className="absolute top-0 inset-x-0 flex items-start justify-between gap-2 px-3 pt-3 sm:px-5 sm:pt-5">
        <div className="min-w-0 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-[11px] sm:text-xs font-medium text-white/90 flex flex-col gap-0.5 bg-slate-950/75 border border-white/15">
          <span className="font-bold text-amber-300 truncate">Evde Serbest Gezinme</span>
          {touchUiActive ? (
            <span className="text-white/80 leading-snug">
              Sol Joystick: Yürü · Sağ Ekran: Bak
            </span>
          ) : (
            <span className="hidden sm:inline text-white/80">
              WASD: Yürü · Shift: Koş · Fare: Bak · E: Etkileşim · T/Tab: Telefon · Esc: Menü
            </span>
          )}
          {!pointerLocked && !touchUiActive && (
            <span className="hidden sm:inline-flex items-center gap-1 text-sky-300 mt-0.5">
              <Mouse className="w-3 h-3" />
              Bakış için ekrana tıkla veya sürükle
            </span>
          )}
        </div>

        {/* Top-right Fullscreen, Phone & Return to Menu */}
        <div className="pointer-events-auto shrink-0 flex items-center gap-1.5 sm:gap-2">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
              title={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-black/65 hover:bg-black/85 border border-white/20 text-white inline-flex items-center justify-center cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
          {onOpenPhone && (
            <button
              type="button"
              onClick={onOpenPhone}
              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-sky-500/85 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="Telefonu Aç (T / Tab)"
            >
              <Smartphone className="w-4 h-4" />
              <span className="hidden sm:inline">Telefon</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl bg-black/65 hover:bg-black/85 border border-white/20 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Menü</span>
          </button>
        </div>
      </div>

      {/* Contextual [E] interaction prompt */}
      {nearest && (
        <button
          type="button"
          onClick={onInteract}
          className="pointer-events-auto absolute left-1/2 bottom-36 sm:bottom-10 -translate-x-1/2 px-5 py-2.5 rounded-2xl text-white flex items-center gap-3 cursor-pointer transition-transform active:scale-95 shadow-2xl bg-slate-950/90 border border-sky-400/70"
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

      {/* Smooth Touch Analog Virtual Joystick + Sprint button */}
      {onVirtualMove && (
        <div
          data-ui-interactive="true"
          className={`${touchUiActive ? 'flex' : 'flex sm:hidden'} pointer-events-auto absolute left-4 bottom-4 items-end gap-3 touch-none`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            ref={joyRef}
            role="application"
            aria-label="Serbest gezinme yürüyüş joystick"
            data-ui-interactive="true"
            onPointerDown={(e) => {
              e.stopPropagation();
              joyPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerId.current !== e.pointerId) return;
              e.stopPropagation();
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joyPointerId.current !== e.pointerId) return;
              e.stopPropagation();
              resetJoystick();
            }}
            onPointerCancel={(e) => {
              if (joyPointerId.current !== e.pointerId) return;
              e.stopPropagation();
              resetJoystick();
            }}
            className="relative w-28 h-28 rounded-full bg-slate-950/55 border border-white/25 backdrop-blur-sm flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
          >
            <div className="w-12 h-12 rounded-full border border-white/15 pointer-events-none" />
            <div
              className="absolute w-11 h-11 rounded-full bg-sky-400/85 border-2 border-white shadow-lg pointer-events-none"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>

          <button
            type="button"
            data-ui-interactive="true"
            aria-pressed={sprintLocked}
            aria-label="Koşu modu"
            onPointerDown={(e) => {
              e.stopPropagation();
              toggleSprint();
            }}
            className={`h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer select-none ${
              sprintLocked
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-slate-950/65 text-white/90 border-white/20'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Koş</span>
          </button>
        </div>
      )}
    </div>
  );
}
