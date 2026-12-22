import type { MatchStats } from '../game/matchStats';
import { badges, loadProfile } from '../game/profile';

export function MatchStatsPanel({ stats }: { stats: MatchStats }) {
  const p = loadProfile();
  const max = Math.max(1, ...stats.heat);
  const badgeList = badges(p);
  return (
    <div className="mt-4 rounded-xl bg-white/5 border border-white/10 p-3 text-left text-xs text-white/90">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 tabular-nums">
          <div>
            En hızlı top: <span className="font-bold text-white">{stats.maxSpeedKmh} km/s</span>
          </div>
          <div>
            Ace: <span className="font-bold text-white">{stats.aces}</span> · Kaybedilen sayı:{' '}
            <span className="font-bold text-white">{stats.errors}</span>
          </div>
          <div className="pt-1 text-white/75">
            Profil: <span className="font-semibold text-white">{p.wins}G / {p.losses}M</span> · En iyi seri{' '}
            <span className="font-semibold text-white">{p.bestStreak}</span>
          </div>
          {badgeList.length > 0 && (
            <div className="text-amber-300 font-medium">{badgeList.join(' · ')}</div>
          )}
        </div>
        <div className="shrink-0">
          <div className="text-[11px] text-white/70 mb-1">Sekme haritası (üst: rakip)</div>
          <div className="grid grid-cols-3 gap-px w-24 rounded overflow-hidden border border-white/15">
            {stats.heat.map((v, i) => (
              <div
                key={i}
                title={`${v} sekme`}
                className={`h-5 ${i === 6 || i === 7 || i === 8 ? 'border-t-2 border-white' : ''}`}
                style={{ background: `rgba(251,146,60,${0.12 + (v / max) * 0.88})` }}
              />
            ))}
          </div>
        </div>
        <div className="shrink-0">
          <div className="text-[11px] text-white/70 mb-1">Düşme noktaları (üst: rakip)</div>
          <svg viewBox="-6 -6 164 286" className="w-24" role="img" aria-label="Topun masaya düşme noktaları">
            <rect width="152.5" height="274" fill="#1f3657" stroke="#fff" strokeWidth="3" />
            <path d="M76.25 0V274" stroke="#ffffff66" strokeWidth="1.5" />
            <path d="M-5 137H157.5" stroke="#fff" strokeWidth="4" />
            {stats.shots.map((s, i) => (
              <circle
                key={i}
                cx={s.x * 152.5}
                cy={s.z * 274}
                r={s.winning ? 7 : 3.5}
                fill={s.side === 'player' ? '#38bdf8' : '#fb923c'}
                stroke={s.winning ? '#fde047' : 'none'}
                strokeWidth="3"
              />
            ))}
            {stats.shots.length === 0 && (
              <text x="76" y="90" textAnchor="middle" fill="#fff" fontSize="18">Kayıt yok</text>
            )}
          </svg>
          <div className="text-[10px] text-white/60">
            <span className="text-sky-400">●</span> Siz <span className="text-orange-400">●</span> Rakip · sarı halka: sayı
          </div>
        </div>
      </div>
    </div>
  );
}
