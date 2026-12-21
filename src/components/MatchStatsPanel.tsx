import type { MatchStats } from '../game/matchStats';
import { badges, loadProfile } from '../game/profile';

export function MatchStatsPanel({ stats }: { stats: MatchStats }) {
  const p = loadProfile();
  const max = Math.max(1, ...stats.heat);
  return (
    <div className="absolute left-3 bottom-3 z-30 w-56 max-h-[60vh] overflow-auto rounded-lg bg-black/80 p-3 text-xs text-white">
      <div>En hızlı top: {stats.maxSpeedKmh} km/sa</div>
      <div>En uzun ralli: {stats.maxRally} vuruş</div>
      <div>Ace: {stats.aces} · Kaybedilen sayı: {stats.errors}</div>
      <div className="mt-2">Sekme haritası (üst: rakip)</div>
      <div className="grid grid-cols-3 gap-px w-24 my-1">
        {stats.heat.map((v, i) => (
          <div key={i} title={`${v} sekme`} className={`h-8 ${i === 6 || i === 7 || i === 8 ? 'border-t-2 border-white' : ''}`} style={{ background: `rgba(251,146,60,${0.12 + (v / max) * 0.88})` }} />
        ))}
      </div>
      <div className="mt-2">Profil: {p.wins}G / {p.losses}M · En iyi seri {p.bestStreak}</div>
      <div className="text-amber-300">{badges(p).join(' · ')}</div>
    </div>
  );
}
