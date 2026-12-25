import { Sparkles } from 'lucide-react';
import {
  countActivePartyModifiers,
  type BallScaleMode,
  type PartyModifiers,
} from '../game/partyModifiers';

interface PartyModifiersBarProps {
  value: PartyModifiers;
  onChange: (next: PartyModifiers) => void;
  readOnly?: boolean;
  compact?: boolean;
}

const SCALE_OPTIONS: Array<{ id: BallScaleMode; label: string }> = [
  { id: 'micro', label: 'Mikro' },
  { id: 'normal', label: 'Normal' },
  { id: 'giant', label: 'Dev' },
];

export function PartyModifiersBar({
  value,
  onChange,
  readOnly = false,
  compact = false,
}: PartyModifiersBarProps) {
  const activeCount = countActivePartyModifiers(value);

  const toggle = (key: 'doubleBall' | 'escalatingRally' | 'lowGravity' | 'neonDarkRoom') => {
    if (readOnly) return;
    onChange({ ...value, [key]: !value[key] });
  };

  return (
    <div
      className={`rounded-xl border border-fuchsia-400/25 bg-slate-950/55 ${
        compact ? 'px-3 py-2 space-y-2' : 'p-3 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-200">
          <Sparkles className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
          <span>Eğlence (Party) Modifikatörleri</span>
          {activeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/25 text-fuchsia-200 text-[10px]">
              {activeCount} aktif
            </span>
          )}
        </div>
        <span className="text-[10px] text-white/60">
          {readOnly
            ? 'Yalnızca masa kurucusu değiştirebilir'
            : activeCount > 0
              ? 'ELO puanını etkilemez'
              : 'Birden fazlası kombinlenebilir'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={readOnly}
          aria-pressed={value.doubleBall}
          onClick={() => toggle('doubleBall')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-default ${
            value.doubleBall
              ? 'bg-pink-500 text-white border border-pink-300 shadow-sm'
              : 'bg-white/6 text-white/80 hover:bg-white/12 border border-white/15'
          }`}
        >
          Çift Top
        </button>

        <button
          type="button"
          disabled={readOnly}
          aria-pressed={value.escalatingRally}
          onClick={() => toggle('escalatingRally')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-default ${
            value.escalatingRally
              ? 'bg-amber-400 text-slate-950 border border-amber-200 shadow-sm'
              : 'bg-white/6 text-white/80 hover:bg-white/12 border border-white/15'
          }`}
        >
          Hızlanan Ralli (+%5)
        </button>

        <button
          type="button"
          disabled={readOnly}
          aria-pressed={value.lowGravity}
          onClick={() => toggle('lowGravity')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-default ${
            value.lowGravity
              ? 'bg-sky-400 text-slate-950 border border-sky-200 shadow-sm'
              : 'bg-white/6 text-white/80 hover:bg-white/12 border border-white/15'
          }`}
        >
          Düşük Yerçekimi
        </button>

        <button
          type="button"
          disabled={readOnly}
          aria-pressed={value.neonDarkRoom}
          onClick={() => toggle('neonDarkRoom')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-default ${
            value.neonDarkRoom
              ? 'bg-cyan-400 text-slate-950 border border-cyan-200 shadow-sm'
              : 'bg-white/6 text-white/80 hover:bg-white/12 border border-white/15'
          }`}
        >
          Neon Top (Karanlık)
        </button>

        <div className="inline-flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-white/15">
          <span className="text-[10px] text-white/65 mr-1">Top:</span>
          {SCALE_OPTIONS.map((opt) => {
            const active = value.ballScaleMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={readOnly}
                aria-pressed={active}
                onClick={() => {
                  if (!readOnly) onChange({ ...value, ballScaleMode: opt.id });
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-default ${
                  active
                    ? 'bg-violet-400 text-slate-950'
                    : 'bg-white/6 text-white/75 hover:bg-white/12'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {value.lowGravity && (
        <div className="flex items-center gap-2.5 pt-0.5 text-[11px] text-sky-200">
          <span className="shrink-0">Yerçekimi (g):</span>
          <input
            type="range"
            min={45}
            max={90}
            step={1}
            disabled={readOnly}
            value={Math.round(value.lowGravityMult * 100)}
            onChange={(e) => {
              if (!readOnly) {
                onChange({ ...value, lowGravityMult: Number(e.target.value) / 100 });
              }
            }}
            className="tt-slider flex-1"
            aria-label="Yerçekimi çarpanı"
          />
          <span className="tabular-nums font-bold w-10 text-right">
            {value.lowGravityMult.toFixed(2)}x
          </span>
        </div>
      )}
    </div>
  );
}
