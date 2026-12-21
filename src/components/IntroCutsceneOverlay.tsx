import { useEffect, useRef, useState } from 'react';
import { INTRO_END, INTRO_LINES, introStateAt } from '../game/cutsceneController';

interface Props {
  onStart: () => void;
  onCue: (cue: 'line' | 'accent' | 'whoosh') => void;
  onFinish: () => void;
}

export function IntroCutsceneOverlay({ onStart, onCue, onFinish }: Props) {
  const [started, setStarted] = useState(false);
  const [state, setState] = useState(() => introStateAt(0));
  const cb = useRef({ onCue, onFinish });
  cb.current = { onCue, onFinish };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' && e.code !== 'Space') return;
      e.preventDefault();
      cb.current.onFinish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!started) return;
    let t = 0, last = performance.now(), key = '';
    const id = window.setInterval(() => {
      const now = performance.now();
      // sekme gizliyken motorla birlikte bekle
      if (!document.hidden) t += Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = introStateAt(t);
      if (s.phase + s.line !== key) {
        key = s.phase + s.line;
        setState(s);
        if (s.line >= 0) cb.current.onCue(s.line === 2 ? 'accent' : 'line');
        cb.current.onCue('whoosh');
      }
      if (t >= INTRO_END) cb.current.onFinish();
    }, 50);
    return () => window.clearInterval(id);
  }, [started]);

  const line = INTRO_LINES[state.line];
  const bar = 'absolute inset-x-0 h-[10vh] bg-black transition-transform duration-1000';
  const out = state.phase === 'intro_transition';
  return (
    <div className="absolute inset-0 z-30 text-white">
      <div className={`${bar} top-0 ${out ? '-translate-y-full' : ''}`} />
      <div className={`${bar} bottom-0 ${out ? 'translate-y-full' : ''}`} />
      {line && (
        <div className="absolute bottom-[12vh] inset-x-4 text-center drop-shadow-lg" aria-live="polite">
          <div className="text-amber-300 font-bold">{line.name}</div>
          <div className="text-lg">{line.text}</div>
        </div>
      )}
      {!started && (
        <button
          type="button"
          onClick={(e) => { e.currentTarget.blur(); onStart(); setStarted(true); }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-8 py-3 rounded-lg bg-amber-400 text-black font-bold cursor-pointer"
        >
          Odaya Gir
        </button>
      )}
      <button type="button" onClick={onFinish} className="absolute right-4 top-[12vh] px-4 py-2 rounded-lg bg-black/60 cursor-pointer">
        Geç (Space / Esc)
      </button>
    </div>
  );
}
