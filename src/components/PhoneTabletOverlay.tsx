import { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Gauge,
  MapPin,
  Music2,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Smartphone,
  Target,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { getArenaById } from '../game/arenas';
import type { LeaderboardEntry } from '../game/elo';
import {
  LOFI_TRACKS,
  sharedLofiRadio,
  type LofiRadioState,
} from '../game/lofiRadio';
import {
  badges,
  dailyFor,
  getActiveDailyTasks,
  getFavoriteArenaId,
  today,
  type DailyTaskKey,
  type Profile,
} from '../game/profile';
import type { ArenaId } from '../game/types';
import { SaveBackupSection } from './SaveBackupSection';

export type PhoneTabId = 'stats' | 'daily' | 'leaderboard' | 'radio';

interface PhoneTabletOverlayProps {
  profile: Profile;
  coins: number;
  initialTab?: PhoneTabId;
  onClaimDaily: (key: DailyTaskKey) => void;
  onSaveImported?: () => void;
  onClose: () => void;
}

export function PhoneTabletOverlay({
  profile,
  coins,
  initialTab = 'stats',
  onClaimDaily,
  onSaveImported,
  onClose,
}: PhoneTabletOverlayProps) {
  const [tab, setTab] = useState<PhoneTabId>(initialTab);
  const [radioState, setRadioState] = useState<LofiRadioState>(() =>
    sharedLofiRadio.getState(),
  );
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);
  const [lbScope, setLbScope] = useState<'weekly' | 'all'>('weekly');
  const [lbWeekKey, setLbWeekKey] = useState('');
  const [lbEntries, setLbEntries] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    return sharedLofiRadio.subscribe(setRadioState);
  }, []);

  useEffect(() => {
    if (!claimFeedback) return;
    const t = window.setTimeout(() => setClaimFeedback(null), 1800);
    return () => window.clearTimeout(t);
  }, [claimFeedback]);

  useEffect(() => {
    if (tab !== 'leaderboard') return;
    let cancelled = false;
    setLbLoading(true);
    setLbError('');
    fetch(`/api/leaderboard?scope=${lbScope}&limit=20`)
      .then((res) => {
        if (!res.ok) throw new Error('HTTP');
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setLbWeekKey(typeof data.weekKey === 'string' ? data.weekKey : '');
        setLbEntries(Array.isArray(data.entries) ? data.entries : []);
      })
      .catch(() => {
        if (!cancelled) setLbError('Liderlik tablosu alınamadı.');
      })
      .finally(() => {
        if (!cancelled) setLbLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, lbScope]);

  const dateKey = today();
  const activeDaily = dailyFor(profile, dateKey);
  const tasks = getActiveDailyTasks(dateKey);
  const track = LOFI_TRACKS[radioState.trackIndex] ?? LOFI_TRACKS[0];
  const totalMatches = profile.wins + profile.losses;
  const winRate = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;
  const favArenaId = getFavoriteArenaId(profile);
  const favArenaLabel = favArenaId ? getArenaById(favArenaId as ArenaId).ad : 'Henüz yok';
  const earnedBadges = badges(profile);

  const handleClaim = (key: DailyTaskKey, reward: number) => {
    onClaimDaily(key);
    setClaimFeedback(`+${reward} coin eklendi!`);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="SpinRoom Telefon"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-[30px] overflow-hidden text-white shadow-2xl flex flex-col max-h-[88vh]"
        style={{
          background: 'linear-gradient(165deg, rgba(17, 24, 39, 0.96) 0%, rgba(10, 14, 22, 0.98) 100%)',
          border: '2px solid rgba(255, 255, 255, 0.16)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255,255,255,0.12)',
        }}
      >
        {/* Status Bar & Notch */}
        <div className="px-5 pt-3 pb-2.5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            <span>SpinOS</span>
          </div>
          <div className="w-16 h-1.5 rounded-full bg-white/15" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              {coins}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Telefonu Kapat"
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
          {tab === 'stats' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black tracking-tight">İstatistikler &amp; Rekorlar</h2>
                <span className="text-[11px] font-semibold text-white/55">
                  {totalMatches} maç
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-1.5 text-[11px] text-sky-300 font-semibold">
                    <Gauge className="w-3.5 h-3.5" />
                    <span>En Hızlı Smaç</span>
                  </div>
                  <div className="mt-1 text-2xl font-black tabular-nums">
                    {profile.bestSpeedKmh > 0 ? `${profile.bestSpeedKmh}` : '—'}
                    {profile.bestSpeedKmh > 0 && (
                      <span className="text-xs font-semibold text-white/60 ml-1">km/s</span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-300 font-semibold">
                    <Flame className="w-3.5 h-3.5" />
                    <span>En Uzun Ralli</span>
                  </div>
                  <div className="mt-1 text-2xl font-black tabular-nums">
                    {profile.bestRally}
                    <span className="text-xs font-semibold text-white/60 ml-1">vuruş</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Galibiyet / Oran</span>
                  </div>
                  <div className="mt-1 text-xl font-black tabular-nums">
                    {profile.wins}
                    <span className="text-xs font-semibold text-white/55 ml-1.5">%{winRate}</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-1.5 text-[11px] text-violet-300 font-semibold">
                    <Award className="w-3.5 h-3.5" />
                    <span>Seri (En İyi)</span>
                  </div>
                  <div className="mt-1 text-xl font-black tabular-nums">
                    {profile.streak}
                    <span className="text-xs font-semibold text-white/55 ml-1.5">
                      ({profile.bestStreak})
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-rose-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-white/55 font-medium">Favori Ortam</div>
                    <div className="text-sm font-bold truncate">{favArenaLabel}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-white/55 font-medium">Kupa</div>
                  <div className="text-sm font-black text-amber-300 tabular-nums">
                    {profile.trophies}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                <span className="text-xs text-white/75 font-medium">En İyi Top Sektirme</span>
                <span className="text-sm font-black text-sky-300 tabular-nums">
                  {profile.bestJuggle}
                </span>
              </div>

              {earnedBadges.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-white/50 font-bold">
                    Rozetler
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {earnedBadges.map((b) => (
                      <span
                        key={b}
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/30"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <SaveBackupSection compact onImported={onSaveImported} />
            </>
          )}

          {tab === 'daily' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black tracking-tight">Günlük Görevler</h2>
                <span className="text-[11px] font-mono text-white/55">{dateKey}</span>
              </div>

              {claimFeedback && (
                <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold text-center">
                  {claimFeedback}
                </div>
              )}

              <div className="space-y-2.5">
                {tasks.map((task) => {
                  const val = Math.min(task.target, activeDaily[task.key]);
                  const pct = Math.min(100, Math.round((val / task.target) * 100));
                  const completed = activeDaily[task.key] >= task.target;
                  const claimed = activeDaily.claimed.includes(task.key);

                  return (
                    <div
                      key={task.key}
                      className="p-3 rounded-2xl border space-y-2"
                      style={{
                        background: claimed
                          ? 'rgba(16, 185, 129, 0.08)'
                          : 'rgba(255, 255, 255, 0.05)',
                        borderColor: claimed
                          ? 'rgba(52, 211, 153, 0.3)'
                          : completed
                            ? 'rgba(251, 191, 36, 0.45)'
                            : 'rgba(255, 255, 255, 0.1)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-snug">{task.label}</div>
                          <div className="text-[11px] text-amber-300 font-semibold inline-flex items-center gap-1 mt-0.5">
                            <Coins className="w-3 h-3" />
                            <span>+{task.rewardCoins} coin</span>
                          </div>
                        </div>
                        <span className="text-xs font-black tabular-nums text-white/75 shrink-0">
                          {val}/{task.target}
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            background: claimed
                              ? '#34d399'
                              : completed
                                ? '#fbbf24'
                                : '#38bdf8',
                          }}
                        />
                      </div>

                      {claimed ? (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Ödül alındı</span>
                        </div>
                      ) : completed ? (
                        <button
                          type="button"
                          onClick={() => handleClaim(task.key, task.rewardCoins)}
                          className="w-full h-8 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer transition-colors"
                        >
                          Ödülü Al (+{task.rewardCoins} Coin)
                        </button>
                      ) : (
                        <div className="text-[11px] text-white/45 font-medium">
                          Maçta veya antrenmanda tamamla
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'leaderboard' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black tracking-tight">Lig &amp; Liderlik</h2>
                  {lbScope === 'weekly' && lbWeekKey && (
                    <span className="text-[10px] font-mono text-white/50">{lbWeekKey}</span>
                  )}
                </div>
                <div className="flex gap-1 bg-white/5 p-0.5 rounded-lg border border-white/10">
                  {([
                    { id: 'weekly', label: 'Haftalık' },
                    { id: 'all', label: 'Genel' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLbScope(opt.id)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                        lbScope === opt.id
                          ? 'bg-sky-400 text-slate-950'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {lbLoading ? (
                <div className="py-8 text-center text-xs text-white/60">Yükleniyor...</div>
              ) : lbError ? (
                <div className="py-6 text-center text-xs text-rose-300 bg-rose-950/30 rounded-xl border border-rose-400/30">
                  {lbError}
                </div>
              ) : lbEntries.length === 0 ? (
                <div className="py-8 px-4 text-center space-y-1.5 rounded-2xl bg-white/5 border border-white/10">
                  <Crown className="w-7 h-7 text-amber-300/60 mx-auto" />
                  <div className="text-xs font-bold text-white/85">Henüz dereceli maç yok</div>
                  <div className="text-[11px] text-white/55">
                    Online 1v1 maçlar ELO puanını günceller (Party ve 2v2 hariç).
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {lbEntries.map((entry, idx) => (
                    <div
                      key={entry.playerId}
                      className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 text-xs font-black tabular-nums text-white/60 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{entry.name}</div>
                          <div className="text-[10px] text-white/55 tabular-nums">
                            {entry.wins}G - {entry.losses}M
                            {entry.streak >= 2 ? ` · ${entry.streak} seri` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${entry.league.badgeClass}`}>
                          {entry.league.label}
                        </span>
                        <span className="text-xs font-black tabular-nums text-white">
                          {entry.elo}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'radio' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black tracking-tight">TV &amp; Lo-Fi Radyo</h2>
                <span className="text-[11px] font-semibold text-white/55">
                  {radioState.playing ? 'Çalıyor' : 'Duraklatıldı'}
                </span>
              </div>

              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  background: `linear-gradient(145deg, ${track.accentHex}22 0%, rgba(15, 23, 42, 0.9) 100%)`,
                  borderColor: `${track.accentHex}55`,
                }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: `${track.accentHex}30`, color: track.accentHex }}
                  >
                    <Music2 className={`w-6 h-6 ${radioState.playing ? 'animate-pulse' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-black truncate">{track.title}</div>
                    <div className="text-xs text-white/65 truncate">
                      {track.mood} · {track.bpm} BPM
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => sharedLofiRadio.prevTrack()}
                    aria-label="Önceki Parça"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => sharedLofiRadio.togglePlay()}
                    aria-label={radioState.playing ? 'Duraklat' : 'Oynat'}
                    className="w-12 h-12 rounded-full text-slate-950 flex items-center justify-center cursor-pointer transition-transform active:scale-95 shadow-lg"
                    style={{ background: track.accentHex }}
                  >
                    {radioState.playing ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => sharedLofiRadio.nextTrack()}
                    aria-label="Sonraki Parça"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                {/* Volume */}
                <div className="flex items-center gap-2.5 pt-1">
                  <Volume2 className="w-4 h-4 text-white/70 shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(radioState.volume * 100)}
                    onChange={(e) => sharedLofiRadio.setVolume(Number(e.target.value) / 100)}
                    aria-label="Radyo Ses Seviyesi"
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold tabular-nums w-8 text-right text-white/75">
                    %{Math.round(radioState.volume * 100)}
                  </span>
                </div>
              </div>

              {/* Track List */}
              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider text-white/50 font-bold">
                  Çalma Listesi
                </div>
                {LOFI_TRACKS.map((item, idx) => {
                  const active = idx === radioState.trackIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        sharedLofiRadio.selectTrack(idx);
                        if (!radioState.playing) sharedLofiRadio.play();
                      }}
                      className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer border"
                      style={{
                        background: active ? `${item.accentHex}20` : 'rgba(255,255,255,0.04)',
                        borderColor: active ? `${item.accentHex}66` : 'rgba(255,255,255,0.08)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{item.title}</div>
                        <div className="text-[10px] text-white/55 truncate">{item.mood}</div>
                      </div>
                      <span className="text-[10px] font-mono text-white/60 shrink-0">
                        {item.bpm} BPM
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Bottom Dock Navigation */}
        <div className="px-2.5 py-2.5 border-t border-white/10 grid grid-cols-4 gap-1 bg-black/30">
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`py-2 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
              tab === 'stats'
                ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                : 'text-white/65 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Rekorlar</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`py-2 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
              tab === 'daily'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                : 'text-white/65 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Target className="w-4 h-4" />
            <span>Görevler</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`py-2 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
              tab === 'leaderboard'
                ? 'bg-purple-500/25 text-purple-200 border border-purple-400/40'
                : 'text-white/65 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Crown className="w-4 h-4" />
            <span>Lig</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('radio')}
            className={`py-2 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
              tab === 'radio'
                ? 'bg-violet-500/25 text-violet-200 border border-violet-400/40'
                : 'text-white/65 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>Radyo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
