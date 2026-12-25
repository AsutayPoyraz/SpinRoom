import { Award, Play, RefreshCw, Sparkles, Trophy, X } from 'lucide-react';
import {
  ROUND_NAMES,
  TOURNAMENT_CHAMPION_COINS,
  getOpponentForMatch,
  getPlayerCurrentMatch,
  type BracketMatch,
  type TournamentBracketState,
} from '../game/tournamentBracket';
import { ACHIEVEMENTS_CONFIG, type AchievementState } from '../game/achievements';

interface TournamentBracketOverlayProps {
  bracket: TournamentBracketState;
  onStartNextMatch: (match: BracketMatch) => void;
  onNewTournament: () => void;
  onClose: () => void;
}

function MatchCard({ match, highlight }: { match: BracketMatch; highlight: boolean }) {
  const p1Won = Boolean(match.winnerId && match.p1 && match.winnerId === match.p1.id);
  const p2Won = Boolean(match.winnerId && match.p2 && match.winnerId === match.p2.id);

  return (
    <div
      className={`rounded-xl border p-2 text-xs transition-all ${
        highlight
          ? 'bg-amber-500/15 border-amber-400/75 shadow-lg'
          : 'bg-black/35 border-white/12'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 py-1 px-1.5 rounded ${
          p1Won
            ? 'bg-emerald-500/20 text-emerald-200 font-bold'
            : match.p1?.isPlayer
              ? 'text-sky-200 font-bold'
              : 'text-white/80'
        }`}
      >
        <span className="truncate">{match.p1 ? match.p1.name : '—'}</span>
        {match.p1 && !match.p1.isPlayer && (
          <span className="text-[10px] text-white/50 shrink-0">{match.p1.level}</span>
        )}
      </div>
      <div className="my-0.5 border-t border-white/10" />
      <div
        className={`flex items-center justify-between gap-2 py-1 px-1.5 rounded ${
          p2Won
            ? 'bg-emerald-500/20 text-emerald-200 font-bold'
            : match.p2?.isPlayer
              ? 'text-sky-200 font-bold'
              : 'text-white/80'
        }`}
      >
        <span className="truncate">{match.p2 ? match.p2.name : '—'}</span>
        {match.p2 && !match.p2.isPlayer && (
          <span className="text-[10px] text-white/50 shrink-0">{match.p2.level}</span>
        )}
      </div>
      {match.scoreLabel && (
        <div className="mt-1 text-[10px] text-right text-white/45 tabular-nums">
          Skor: {match.scoreLabel}
        </div>
      )}
    </div>
  );
}

export function TournamentBracketOverlay({
  bracket,
  onStartNextMatch,
  onNewTournament,
  onClose,
}: TournamentBracketOverlayProps) {
  const qf = bracket.matches.filter((m) => m.round === 0);
  const sf = bracket.matches.filter((m) => m.round === 1);
  const fin = bracket.matches.filter((m) => m.round === 2);
  const currentMatch = getPlayerCurrentMatch(bracket);
  const nextOpp = currentMatch ? getOpponentForMatch(currentMatch) : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/72 backdrop-blur-sm"
      data-ui-interactive="true"
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl p-5 sm:p-6 text-white shadow-2xl border border-amber-400/30"
        style={{
          background:
            'linear-gradient(180deg, rgba(24,28,38,0.97) 0%, rgba(12,16,24,0.98) 100%)',
        }}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/12">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                8&apos;li Tek Oyunculu Turnuva Ağacı
              </h2>
              <p className="text-xs text-white/65">
                Şampiyonluk Ödülü: +{TOURNAMENT_CHAMPION_COINS} Coin · Şampiyona Kupası · Altın Saplı Raket
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold tabular-nums">
              Kupa: {bracket.championships}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Visual Bracket Grid */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 text-center">
              {ROUND_NAMES[0]}
            </div>
            {qf.map((m) => (
              <MatchCard key={m.id} match={m} highlight={currentMatch?.id === m.id} />
            ))}
          </div>

          <div className="space-y-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 text-center">
              {ROUND_NAMES[1]}
            </div>
            {sf.map((m) => (
              <MatchCard key={m.id} match={m} highlight={currentMatch?.id === m.id} />
            ))}
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-yellow-300 text-center">
              {ROUND_NAMES[2]}
            </div>
            {fin.map((m) => (
              <MatchCard key={m.id} match={m} highlight={currentMatch?.id === m.id} />
            ))}
            {bracket.goldenHandleUnlocked && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Altın Saplı Raket kilidi açık!</span>
              </div>
            )}
          </div>
        </div>

        {/* Status Footer Actions */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          {bracket.status === 'active' && currentMatch && nextOpp ? (
            <>
              <div className="text-xs sm:text-sm text-white/85">
                Sıradaki Maç ({ROUND_NAMES[bracket.currentRound]}):{' '}
                <strong className="text-amber-300">
                  {nextOpp.name} ({nextOpp.level})
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onNewTournament}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sıfırla
                </button>
                <button
                  type="button"
                  onClick={() => onStartNextMatch(currentMatch)}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  Maça Çık
                </button>
              </div>
            </>
          ) : bracket.status === 'won' ? (
            <>
              <div className="text-sm font-black text-amber-300">
                Şampiyon Oldun! Kupa rafına eklendi
                {bracket.lastRewardCoins ? ` (+${bracket.lastRewardCoins} Coin)` : ''}.
              </div>
              <button
                type="button"
                onClick={onNewTournament}
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-black cursor-pointer"
              >
                Yeni Turnuva Başlat
              </button>
            </>
          ) : (
            <>
              <div className="text-sm font-bold text-rose-300">
                Turnuvadan elendin. Tekrar deneyebilirsin!
              </div>
              <button
                type="button"
                onClick={onNewTournament}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-black cursor-pointer"
              >
                Yeni Turnuva Başlat
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface TrophyShelfModalProps {
  achievements: AchievementState;
  championships: number;
  onClose: () => void;
}

export function TrophyShelfModal({
  achievements,
  championships,
  onClose,
}: TrophyShelfModalProps) {
  const unlockedCount = Object.keys(achievements.unlocked).length;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      data-ui-interactive="true"
    >
      <div
        className="w-full max-w-lg rounded-2xl p-5 sm:p-6 text-white shadow-2xl border border-amber-400/30"
        style={{
          background:
            'linear-gradient(180deg, rgba(24,28,38,0.97) 0%, rgba(12,16,24,0.98) 100%)',
        }}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/12">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-black">Başarım &amp; Kupa Rafı</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-white/75">
          <span>
            Açılan Başarım: <strong className="text-amber-300">{unlockedCount}/{ACHIEVEMENTS_CONFIG.length}</strong>
          </span>
          <span>
            Şampiyona Kupası: <strong className="text-yellow-300">{championships}</strong>
          </span>
        </div>

        <div className="mt-3 space-y-2 max-h-[60vh] overflow-y-auto pr-1">
          {ACHIEVEMENTS_CONFIG.map((a) => {
            const done = Boolean(achievements.unlocked[a.id]);
            return (
              <div
                key={a.id}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  done
                    ? 'bg-amber-500/15 border-amber-400/45'
                    : 'bg-black/30 border-white/10 opacity-75'
                }`}
              >
                <div className="min-w-0">
                  <div className={`text-sm font-bold ${done ? 'text-amber-200' : 'text-white/80'}`}>
                    {a.title}
                  </div>
                  <div className="text-[11px] text-white/60">{a.desc}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                    done
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-white/10 text-white/60'
                  }`}
                >
                  {done ? 'Kazanıldı' : `+${a.coinReward} Coin`}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 text-[11px] text-white/55 text-center tabular-nums">
          En Yüksek Smaç: {achievements.maxSmashKmh} km/s · En Uzun Ralli: {achievements.maxRally}
        </div>
      </div>
    </div>
  );
}
