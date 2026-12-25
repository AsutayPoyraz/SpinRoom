import { useState } from 'react';
import { Bot, ChevronDown, ChevronUp, LogOut, Pause, Play } from 'lucide-react';
import type {
  RobotDirectionMode,
  RobotSpinType,
  TrainingRobotConfig,
} from '../game/trainingRobot';

interface TrainingHudOverlayProps {
  config: TrainingRobotConfig;
  running: boolean;
  ballsFired: number;
  returns: number;
  speedKmh?: number;
  heat?: number[];
  onChangeConfig: (next: Partial<TrainingRobotConfig>) => void;
  onToggleRunning: () => void;
  onExit: () => void;
}

const SPIN_OPTIONS: Array<{ id: RobotSpinType; label: string }> = [
  { id: 'flat', label: 'Düz' },
  { id: 'topspin', label: 'Topspin' },
  { id: 'backspin', label: 'Kesik' },
  { id: 'sidespin_left', label: 'Sol' },
  { id: 'sidespin_right', label: 'Sağ' },
];

const DIR_OPTIONS: Array<{ id: RobotDirectionMode; label: string }> = [
  { id: 'center', label: 'Orta' },
  { id: 'forehand', label: 'FH' },
  { id: 'backhand', label: 'BH' },
  { id: 'alternate', label: 'Sıralı' },
  { id: 'random', label: 'Rastgele' },
];

export function TrainingHudOverlay({
  config,
  running,
  ballsFired,
  returns,
  speedKmh,
  heat,
  onChangeConfig,
  onToggleRunning,
  onExit,
}: TrainingHudOverlayProps) {
  const [expanded, setExpanded] = useState(true);
  const maxHeat = heat ? Math.max(1, ...heat) : 1;

  return (
    <div
      className="fixed top-4 left-3 sm:left-4 z-30 flex flex-col gap-2 max-w-[285px] w-[calc(100vw-24px)] pointer-events-auto"
      data-ui-interactive="true"
    >
      <div
        className="rounded-2xl p-3 text-white shadow-2xl border border-sky-400/35 backdrop-blur-md"
        style={{ background: 'rgba(15, 22, 34, 0.90)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs sm:text-sm font-bold truncate">Antrenman Robotu</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Paneli Küçült' : 'Paneli Aç'}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onExit}
              aria-label="Antrenmandan Çık"
              title="Çıkış"
              className="w-7 h-7 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
          <div className="px-2 py-1 rounded-lg bg-black/35 border border-white/10 flex-1 text-center">
            <div className="text-[10px] text-white/60">Atılan</div>
            <div className="font-extrabold text-sm">{ballsFired}</div>
          </div>
          <div className="px-2 py-1 rounded-lg bg-black/35 border border-white/10 flex-1 text-center">
            <div className="text-[10px] text-white/60">Dönüş</div>
            <div className="font-extrabold text-sm text-emerald-300">{returns}</div>
          </div>
          <div className="px-2 py-1 rounded-lg bg-black/35 border border-white/10 flex-1 text-center">
            <div className="text-[10px] text-white/60">Hız</div>
            <div className="font-extrabold text-sm text-amber-300">
              {speedKmh ? `${Math.round(speedKmh)}` : '--'}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={onToggleRunning}
            className={`flex-1 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              running
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {running ? <Pause className="w-3.5 h-3.5 fill-slate-950" /> : <Play className="w-3.5 h-3.5 fill-slate-950" />}
            <span>{running ? 'Duraklat' : 'Başlat'}</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            Çıkış
          </button>
        </div>

        {expanded && (
          <div className="mt-3 pt-3 border-t border-white/12 space-y-2.5 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-white/80">
                <span>Atış Hızı</span>
                <span className="font-bold tabular-nums">×{config.speed.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.05}
                value={config.speed}
                onChange={(e) => onChangeConfig({ speed: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-white/80">
                <span>Atış Aralığı</span>
                <span className="font-bold tabular-nums">{config.intervalSec.toFixed(1)} sn</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={3.0}
                step={0.1}
                value={config.intervalSec}
                onChange={(e) => onChangeConfig({ intervalSec: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </label>

            <div>
              <div className="text-white/80 mb-1">Falso Tipi</div>
              <div className="grid grid-cols-5 gap-1">
                {SPIN_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeConfig({ spinType: opt.id })}
                    className={`py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      config.spinType === opt.id
                        ? 'bg-rose-500 text-white'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-white/80">
                <span>Falso Miktarı</span>
                <span className="font-bold tabular-nums">%{config.spinAmount}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={config.spinAmount}
                onChange={(e) => onChangeConfig({ spinAmount: Number(e.target.value) })}
                className="w-full accent-rose-400 cursor-pointer"
              />
            </label>

            <div>
              <div className="text-white/80 mb-1">Yön Modu</div>
              <div className="grid grid-cols-5 gap-1">
                {DIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeConfig({ direction: opt.id })}
                    className={`py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      config.direction === opt.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {heat && heat.length === 12 && (
              <div className="pt-1">
                <div className="text-[10px] text-white/65 mb-1">Sekme Isı Haritası</div>
                <div className="grid grid-cols-3 gap-0.5 rounded-md overflow-hidden bg-slate-900/70 p-0.5 border border-white/10">
                  {heat.map((v, i) => {
                    const alpha = v > 0 ? 0.18 + (v / maxHeat) * 0.78 : 0.05;
                    return (
                      <div
                        key={i}
                        className="h-2.5 rounded-[2px]"
                        style={{
                          backgroundColor:
                            v > 0
                              ? `rgba(56, 189, 248, ${alpha.toFixed(2)})`
                              : 'rgba(255,255,255,0.06)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
