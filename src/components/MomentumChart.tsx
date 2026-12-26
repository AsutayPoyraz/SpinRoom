import { useMemo, useState } from 'react';
import { analyzeMomentum, type PointHistoryEntry } from '../game/matchStats';

interface MomentumChartProps {
  history: PointHistoryEntry[];
}

const VIEW_W = 360;
const VIEW_H = 128;
const PAD_X = 24;
const PAD_Y = 18;

export function MomentumChart({ history }: MomentumChartProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const analysis = useMemo(() => analyzeMomentum(history), [history]);

  if (history.length < 2) {
    return (
      <div className="rounded-lg bg-slate-950/40 border border-white/10 px-3 py-2 text-[11px] text-white/55">
        Momentum çizgisi için en az 2 sayı oynanmalıdır.
      </div>
    );
  }

  const plotW = VIEW_W - PAD_X * 2;
  const plotH = VIEW_H - PAD_Y * 2;
  const midY = PAD_Y + plotH / 2;
  const maxAbs = Math.max(2, analysis.maxAbsDiff);

  const getX = (i: number) =>
    PAD_X + (history.length <= 1 ? 0 : (i / (history.length - 1)) * plotW);
  const getY = (diff: number) => midY - (diff / maxAbs) * (plotH / 2 - 4);

  const linePoints = history.map((h, i) => `${getX(i).toFixed(1)},${getY(h.diff).toFixed(1)}`);
  const startLine = `M ${PAD_X.toFixed(1)} ${midY.toFixed(1)} L ${linePoints.join(' L ')}`;
  const areaPath = `${startLine} L ${getX(history.length - 1).toFixed(1)} ${midY.toFixed(1)} Z`;

  const streak = analysis.longestStreak;
  const activeIdx =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < history.length
      ? selectedIdx
      : streak
        ? streak.endIndex
        : history.length - 1;
  const activeEntry = history[activeIdx];
  const prevSameSet =
    activeIdx > 0 && history[activeIdx - 1].setNo === activeEntry.setNo
      ? history[activeIdx - 1]
      : null;

  let activeLabel: string;
  if (streak && activeIdx >= streak.startIndex && activeIdx <= streak.endIndex && selectedIdx === null) {
    activeLabel = `En uzun seri: ${streak.label}`;
  } else {
    const before = prevSameSet ? `${prevSameSet.playerScore}-${prevSameSet.opponentScore}` : '0-0';
    const diffStr = activeEntry.diff > 0 ? `+${activeEntry.diff}` : String(activeEntry.diff);
    const who = activeEntry.winner === 'player' ? 'Siz' : 'Rakip';
    activeLabel = `${activeEntry.setNo}. Set · ${before} → ${activeEntry.playerScore}-${activeEntry.opponentScore} (${who}, fark ${diffStr})`;
  }

  return (
    <div className="rounded-lg bg-slate-950/45 border border-white/10 px-3 py-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="uppercase tracking-wider font-bold text-white/80">
          Maç Momentum Çizgisi
        </span>
        <span className="text-white/60 tabular-nums truncate">
          {streak ? streak.label : `${history.length} sayı`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Maç momentum çizgisi grafiği"
      >
        <defs>
          <clipPath id="momentum-clip-top">
            <rect x="0" y="0" width={VIEW_W} height={midY} />
          </clipPath>
          <clipPath id="momentum-clip-bot">
            <rect x="0" y={midY} width={VIEW_W} height={VIEW_H - midY} />
          </clipPath>
        </defs>

        {/* Set ayırıcı çizgileri */}
        {history.map((h, i) => {
          if (i === 0 || h.setNo === history[i - 1].setNo) return null;
          const x = getX(i) - plotW / Math.max(1, history.length - 1) / 2;
          return (
            <line
              key={`set-${i}`}
              x1={x}
              y1={PAD_Y - 4}
              x2={x}
              y2={VIEW_H - PAD_Y + 4}
              stroke="rgba(255,255,255,0.22)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}

        {/* 0 eşitlik ekseni ve üst/alt etiketler */}
        <line
          x1={PAD_X}
          y1={midY}
          x2={VIEW_W - PAD_X}
          y2={midY}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1"
        />
        <text x={PAD_X - 6} y={midY + 3} textAnchor="end" fontSize="9" fill="rgba(255,255,255,0.55)">
          0
        </text>
        <text x={PAD_X - 6} y={PAD_Y + 4} textAnchor="end" fontSize="8" fill="#38bdf8">
          +{maxAbs}
        </text>
        <text x={PAD_X - 6} y={VIEW_H - PAD_Y + 2} textAnchor="end" fontSize="8" fill="#fb923c">
          -{maxAbs}
        </text>

        {/* Üst alan (Oyuncu önde) & Alt alan (Rakip önde) */}
        <path d={areaPath} fill="rgba(56,189,248,0.2)" clipPath="url(#momentum-clip-top)" />
        <path d={areaPath} fill="rgba(251,146,60,0.2)" clipPath="url(#momentum-clip-bot)" />

        {/* En uzun seri vurgusu */}
        {streak && (
          <polyline
            points={history
              .slice(streak.startIndex, streak.endIndex + 1)
              .map((h, idx) => {
                const realIdx = streak.startIndex + idx;
                return `${getX(realIdx).toFixed(1)},${getY(h.diff).toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="#fde047"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.45"
          />
        )}

        {/* Ana momentum çizgisi */}
        <path
          d={startLine}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="1.9"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Kırılma / geri dönüş işaretleri */}
        {analysis.breakIndices.map((idx) => (
          <circle
            key={`brk-${idx}`}
            cx={getX(idx)}
            cy={getY(history[idx].diff)}
            r="3.2"
            fill="#f43f5e"
            stroke="#fff"
            strokeWidth="1"
          />
        ))}

        {/* Seçili / Hover noktası */}
        <circle
          cx={getX(activeIdx)}
          cy={getY(activeEntry.diff)}
          r="4.2"
          fill={activeEntry.winner === 'player' ? '#38bdf8' : '#fb923c'}
          stroke="#fef08a"
          strokeWidth="1.5"
        />

        {/* Tıklanabilir / üzerine gelinebilir şeffaf alanlar */}
        {history.map((_, i) => {
          const x = getX(i);
          const hitW = Math.max(6, plotW / Math.max(1, history.length));
          return (
            <rect
              key={`hit-${i}`}
              x={x - hitW / 2}
              y={PAD_Y - 6}
              width={hitW}
              height={plotH + 12}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setSelectedIdx(i)}
              onClick={() => setSelectedIdx(i)}
            />
          );
        })}
      </svg>

      <div className="flex items-center justify-between gap-2 text-[10px] text-white/70 tabular-nums">
        <span className="truncate">{activeLabel}</span>
        <span className="shrink-0 flex items-center gap-2 text-white/55">
          <span><span className="text-sky-400">▲</span> Siz</span>
          <span><span className="text-orange-400">▼</span> Rakip</span>
          <span><span className="text-rose-400">●</span> Kırılma</span>
        </span>
      </div>
    </div>
  );
}
