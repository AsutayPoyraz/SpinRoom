import { useEffect, useRef, useState } from 'react';
import {
  INTRO_END,
  INTRO_LINES,
  POST_SELECT_END,
  introStateAt,
  postSelectStateAt,
  type CutscenePhase,
} from '../game/cutsceneController';
import { Subtitle } from './Subtitle';

interface Props {
  mode?: 'intro' | 'post_select';
  onStart: () => void;
  onCue: (cue: 'line' | 'accent' | 'whoosh') => void;
  onFinish: () => void;
}

const PHASE_LABELS: Partial<Record<CutscenePhase, string>> = {
  INTRO_SEATING: 'Oturma alanı...',
  INTRO_STAND_AND_WALK: 'Komodine yürünüyor...',
  INTRO_DRAWER_GRAB: 'Raketler çekmeceden alınıyor...',
  INTRO_MOVE_TO_TABLE: 'Masanın başına geçiliyor...',
};

export function IntroCutsceneOverlay({ mode = 'intro', onStart, onCue, onFinish }: Props) {
  const [started, setStarted] = useState(mode === 'post_select');
  const [phase, setPhase] = useState<CutscenePhase>(() =>
    mode === 'post_select' ? 'INTRO_STAND_AND_WALK' : 'INTRO_SEATING',
  );
  const [lineIdx, setLineIdx] = useState(-1);
  const cb = useRef({ onCue, onFinish });
  cb.current = { onCue, onFinish };

  useEffect(() => {
    setStarted(mode === 'post_select');
    setPhase(mode === 'post_select' ? 'INTRO_STAND_AND_WALK' : 'INTRO_SEATING');
    setLineIdx(-1);
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' && e.code !== 'Space') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      cb.current.onFinish();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, []);

  useEffect(() => {
    if (!started) return;
    let t = 0;
    let last = performance.now();
    let key = '';
    const endAt = mode === 'post_select' ? POST_SELECT_END : INTRO_END;
    const id = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) t += Math.min(0.1, (now - last) / 1000);
      last = now;
      if (mode === 'post_select') {
        const s = postSelectStateAt(t);
        if (s.phase !== key) {
          key = s.phase;
          setPhase(s.phase);
          setLineIdx(-1);
          cb.current.onCue('whoosh');
        }
        if (t >= endAt) cb.current.onFinish();
      } else {
        const s = introStateAt(t);
        const curKey = `${s.phase}:${s.line}`;
        if (curKey !== key) {
          key = curKey;
          setPhase(s.phase);
          setLineIdx(s.line);
          if (s.line >= 0) cb.current.onCue(s.line === 2 ? 'accent' : 'line');
          else cb.current.onCue('whoosh');
        }
        if (t >= endAt) cb.current.onFinish();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [started, mode]);

  const line = lineIdx >= 0 ? INTRO_LINES[lineIdx] : undefined;
  const bar = 'absolute inset-x-0 h-[10vh] bg-black transition-transform duration-1000';
  const out = phase === 'INTRO_MOVE_TO_TABLE';
  const hint = PHASE_LABELS[phase];

  return (
    <div className="absolute inset-0 z-30 text-white">
      <div className={`${bar} top-0 ${out ? '-translate-y-full' : ''}`} />
      <div className={`${bar} bottom-0 ${out ? 'translate-y-full' : ''}`} />

      {line && <Subtitle speaker={line.name} text={line.text} bottom="12vh" />}
      {!line && started && hint && (
        <div className="absolute left-1/2 bottom-[12vh] -translate-x-1/2 px-4 py-1.5 rounded-full bg-black/55 border border-white/15 text-xs sm:text-sm font-semibold tracking-wide text-white/90">
          {hint}
        </div>
      )}

      {!started && mode === 'intro' && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
            setStarted(true);
          }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-8 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold cursor-pointer shadow-xl"
        >
          Odaya Gir
        </button>
      )}

      <button
        type="button"
        onClick={onFinish}
        className="absolute right-4 top-[12vh] px-4 py-2 rounded-lg bg-black/65 hover:bg-black/85 border border-white/20 text-sm font-semibold cursor-pointer"
      >
        Atla (Space / Esc)
      </button>
    </div>
  );
}
