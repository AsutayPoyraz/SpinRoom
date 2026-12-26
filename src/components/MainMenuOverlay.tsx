import { Coins, Footprints, Play, Settings, Shirt, ShoppingBag, Smartphone, Target, Trophy, User, Users } from 'lucide-react';
import { AI_PLAY_STYLES, OPPONENTS } from '../game/data';
import { DAILY_TASKS, dailyFor, loadProfile, type Profile } from '../game/profile';
import { clampTargetScore } from '../game/rules';
import { loadTournament, type TournamentProgress } from '../game/tournament';
import { DEFAULT_PARTY_MODIFIERS, type PartyModifiers } from '../game/partyModifiers';
import type { AiPlayStyle, BallColor, MatchFormat, OpponentProfile, RuleMode } from '../game/types';
import { PartyModifiersBar } from './PartyModifiersBar';
import { PWAInstallButton } from './PwaControls';

interface MainMenuOverlayProps {
  selectedOpponent: OpponentProfile;
  targetScore: number;
  matchFormat?: MatchFormat;
  ruleMode?: RuleMode;
  aiStyle?: AiPlayStyle;
  ballColor?: BallColor;
  partyModifiers?: PartyModifiers;
  tournamentProgress?: TournamentProgress;
  profile?: Profile;
  coins?: number;
  onSelectOpponent: (opp: OpponentProfile) => void;
  onChangeTargetScore: (score: number) => void;
  onChangeMatchFormat?: (format: MatchFormat) => void;
  onChangeRuleMode?: (mode: RuleMode) => void;
  onChangeAiStyle?: (style: AiPlayStyle) => void;
  onChangeBallColor?: (color: BallColor) => void;
  onChangePartyModifiers?: (modifiers: PartyModifiers) => void;
  onStartMatch: () => void;
  onOpenEditor: () => void;
  onOpenSettings: () => void;
  onOpenShop?: () => void;
  onOpenEquipment?: () => void;
  onOpenFreeRoam?: () => void;
  onOpenTrickShot?: () => void;
  onOpenOnline?: () => void;
  onOpenPhone?: () => void;
  onReplayIntro: () => void;
  onStartTournament: () => void;
}

const SCORE_PRESETS = [5, 11, 21];
const MATCH_FORMATS: Array<{ id: MatchFormat; label: string }> = [
  { id: 'single', label: 'Tek Maç' },
  { id: 'bo3', label: 'BO3' },
  { id: 'bo5', label: 'BO5' },
];

export function MainMenuOverlay({
  selectedOpponent,
  targetScore,
  matchFormat = 'single',
  ruleMode = 'casual',
  aiStyle = 'auto',
  ballColor = 'white',
  partyModifiers = DEFAULT_PARTY_MODIFIERS,
  tournamentProgress,
  profile: profileProp,
  coins = 0,
  onSelectOpponent,
  onChangeTargetScore,
  onChangeMatchFormat,
  onChangeRuleMode,
  onChangeAiStyle,
  onChangeBallColor,
  onChangePartyModifiers,
  onStartMatch,
  onOpenEditor,
  onOpenSettings,
  onOpenShop,
  onOpenEquipment,
  onOpenFreeRoam,
  onOpenTrickShot,
  onOpenOnline,
  onOpenPhone,
  onReplayIntro,
  onStartTournament,
}: MainMenuOverlayProps) {
  const profile = profileProp ?? loadProfile();
  const tourney = tournamentProgress ?? loadTournament(OPPONENTS.length);
  const trophyCount = Math.max(profile.trophies, tourney.trophies);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between gap-2.5 overflow-y-auto px-3.5 py-4 sm:px-8 sm:pt-4 sm:pb-3 pointer-events-none safe-inset-pad"
      style={{
        background:
          'radial-gradient(ellipse at center, rgba(24, 30, 38, 0.08) 0%, rgba(16, 20, 26, 0.34) 100%)',
      }}
    >
      {/* Top Right Utility Icons ONLY (no "< ANA MENÜ" on top-left per user instruction) */}
      <div className="w-full flex flex-wrap items-center justify-end gap-2 sm:gap-2.5 pointer-events-auto shrink-0">
        <PWAInstallButton compact />
        <div
          className="h-9 sm:h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-amber-200 font-bold text-xs sm:text-sm tabular-nums"
          style={{
            background: 'rgba(32, 36, 42, 0.78)',
            border: '1px solid rgba(251, 191, 36, 0.45)',
          }}
          title="Coin Bakiyesi"
        >
          <Coins className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{coins}</span>
        </div>
        {onOpenOnline && (
          <button
            type="button"
            onClick={onOpenOnline}
            className="h-9 sm:h-10 px-3 rounded-lg bg-sky-500/90 hover:bg-sky-400 transition-colors text-xs sm:text-sm font-bold text-slate-950 cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Çevrimiçi 1v1</span>
          </button>
        )}
        {onOpenEquipment && (
          <button
            type="button"
            onClick={onOpenEquipment}
            className="h-9 sm:h-10 px-3 rounded-lg bg-rose-500/90 hover:bg-rose-400 transition-colors text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Ekipman &amp; Dekor</span>
          </button>
        )}
        {onOpenShop && (
          <button
            type="button"
            onClick={onOpenShop}
            className="h-9 sm:h-10 px-3 rounded-lg bg-indigo-500/90 hover:bg-indigo-400 transition-colors text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Ortam Mağazası</span>
          </button>
        )}
        <button
          type="button"
          onClick={onStartTournament}
          className="h-9 sm:h-10 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 transition-colors text-xs sm:text-sm font-bold text-black cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
        >
          <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>
            {tourney.inProgress
              ? `Turnuva (Tur ${tourney.currentRound + 1})`
              : 'Turnuva'}
            {trophyCount > 0 ? ` · ${trophyCount}` : ''}
          </span>
        </button>
        <button type="button" onClick={onReplayIntro} className="h-9 sm:h-10 px-3 rounded-lg bg-black/50 text-xs sm:text-sm text-white cursor-pointer whitespace-nowrap">
          Hikayeyi İzle
        </button>
        {onOpenPhone && (
          <button
            type="button"
            onClick={onOpenPhone}
            aria-label="Telefon ve Görevler"
            title="Telefon / Görevler / Radyo (T)"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-sky-300 hover:text-sky-200 transition-transform hover:scale-105 cursor-pointer"
            style={{
              background: 'rgba(32, 36, 42, 0.72)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
            }}
          >
            <Smartphone className="w-5 h-5" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Ayarlar"
          title="Ayarlar"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-white/90 hover:text-white transition-transform hover:scale-105 cursor-pointer"
          style={{
            background: 'rgba(32, 36, 42, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
          }}
        >
          <Settings className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onOpenEditor}
          aria-label="Karakter Düzenle"
          title="Karakter Düzenle"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-white/90 hover:text-white transition-transform hover:scale-105 cursor-pointer"
          style={{
            background: 'rgba(32, 36, 42, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
          }}
        >
          <User className="w-5 h-5" />
        </button>
      </div>

      {/* Main Center Stack */}
      <div className="flex flex-col items-center w-full max-w-5xl sm:-mt-2">
        {/* Title & Subtitle */}
        <h1
          className="text-3xl sm:text-5xl font-black italic tracking-wide text-white uppercase leading-none text-center"
          style={{
            textShadow: '0 4px 18px rgba(0, 0, 0, 0.55), 0 1px 2px rgba(0, 0, 0, 0.7)',
          }}
        >
          MASA TENİSİ
        </h1>
        <p
          className="mt-1 sm:mt-1.5 text-base sm:text-xl font-bold tracking-[0.06em] text-white/95 uppercase text-center"
          style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.55)' }}
        >
          RAKİBİNİ SEÇ
        </p>

        <ul aria-label="Günlük görevler" className="mt-2 flex flex-wrap justify-center gap-1.5 max-w-[920px] px-2 pointer-events-auto">
          {DAILY_TASKS.map((t) => {
            const value = Math.min(dailyFor(profile)[t.key], t.target);
            const done = value >= t.target;
            return (
              <li key={t.key} className={`px-2 py-1 rounded-md text-[11px] text-white ${done ? 'bg-emerald-700/80' : 'bg-black/55'}`}>
                {done ? '✓ ' : ''}{t.label}{!done && t.target > 1 ? ` (${value}/${t.target})` : ''}
              </li>
            );
          })}
        </ul>

        {/* 3 Opponent Cards: Stacked compact rows on <640px, Side-by-Side on >=640px */}
        <div
          className="mt-3 sm:mt-4 grid grid-cols-1 sm:grid-cols-3 items-center gap-2.5 sm:gap-6 w-full max-w-[920px] pointer-events-auto"
          role="radiogroup"
          aria-label="Rakip seçimi"
        >
          {OPPONENTS.map((opp) => {
            const isSelected = opp.id === selectedOpponent.id;
            return (
              <button
                key={opp.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${opp.ad}, ${opp.seviye}, ${opp.oyun_stili}`}
                onClick={() => onSelectOpponent(opp)}
                className={`group relative flex flex-row sm:flex-col text-left rounded-xl overflow-hidden transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                  isSelected ? 'sm:scale-[1.06]' : 'sm:scale-95'
                }`}
                style={{
                  background: isSelected
                    ? 'linear-gradient(180deg, rgba(44, 72, 108, 0.84) 0%, rgba(28, 38, 52, 0.90) 100%)'
                    : 'linear-gradient(180deg, rgba(50, 52, 56, 0.78) 0%, rgba(34, 37, 43, 0.88) 100%)',
                  border: isSelected
                    ? '2px solid rgba(96, 178, 255, 0.95)'
                    : '1px solid rgba(255, 255, 255, 0.22)',
                  boxShadow: isSelected
                    ? '0 0 28px rgba(59, 130, 246, 0.52), 0 18px 36px rgba(0, 0, 0, 0.44)'
                    : '0 12px 26px rgba(0, 0, 0, 0.36)',
                  zIndex: isSelected ? 2 : 1,
                }}
              >
                {/* Top-Left SEÇİLDİ tag when active */}
                {isSelected && (
                  <span
                    className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 z-10 px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-bold tracking-wide text-white uppercase"
                    style={{
                      background: 'rgba(30, 64, 110, 0.9)',
                      border: '1px solid rgba(125, 200, 255, 0.7)',
                    }}
                  >
                    SEÇİLDİ
                  </span>
                )}

                {/* Portrait */}
                <div className="relative w-24 h-24 sm:w-full sm:h-auto sm:aspect-[1.45/1] shrink-0 overflow-hidden bg-slate-800/60">
                  <img
                    src={opp.portre}
                    alt={opp.ad}
                    draggable={false}
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div
                    className="hidden sm:block absolute inset-x-0 bottom-0 h-14 pointer-events-none"
                    style={{
                      background: isSelected
                        ? 'linear-gradient(180deg, rgba(28,38,52,0) 0%, rgba(28,38,52,0.88) 100%)'
                        : 'linear-gradient(180deg, rgba(34,37,43,0) 0%, rgba(34,37,43,0.88) 100%)',
                    }}
                  />
                </div>

                {/* Card Details */}
                <div className="flex-1 min-w-0 px-3 sm:px-4 py-2 sm:pt-2 sm:pb-4 flex flex-col justify-center">
                  <div className="flex items-center justify-between gap-2 pb-1.5 sm:pb-2 border-b border-white/15">
                    <span className="text-base sm:text-2xl font-bold text-white leading-tight truncate">
                      {opp.ad}
                    </span>
                    <span
                      className="px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold leading-snug shrink-0"
                      style={{
                        background: opp.rozet_bg,
                        border: `1px solid ${opp.rozet_border}`,
                        color: opp.rozet_text,
                      }}
                    >
                      {opp.seviye}
                    </span>
                  </div>

                  <div className="mt-1.5 sm:mt-2 space-y-0.5 sm:space-y-1 text-xs sm:text-sm">
                    <div className="flex items-center justify-between text-white/80">
                      <span>Seviye:</span>
                      <span className="font-semibold text-white">{opp.seviye}</span>
                    </div>
                    <div className="flex items-center justify-between text-white/80">
                      <span>Stil:</span>
                      <span className="font-semibold text-white">{opp.oyun_stili}</span>
                    </div>
                    <div className="flex items-center justify-between text-white/75 pt-0.5 border-t border-white/10">
                      <span>Kayıt:</span>
                      <span className="font-semibold text-white tabular-nums">
                        {profile.opponents[opp.id].wins}G / {profile.opponents[opp.id].losses}M
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Target Score Selector Bar */}
        <div
          className="relative mt-3.5 sm:mt-4 flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 rounded-xl pointer-events-auto"
          style={{
            background: 'rgba(30, 35, 42, 0.84)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.32)',
          }}
        >
          <span className="text-sm sm:text-base font-medium text-white/85 mr-1">
            Hedef Skor:
          </span>
          {SCORE_PRESETS.map((val) => {
            const active = targetScore === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => onChangeTargetScore(val)}
                aria-pressed={active}
                className="min-w-[54px] px-3.5 py-1.5 rounded-lg text-sm sm:text-base font-bold tabular-nums transition-all cursor-pointer"
                style={{
                  background: active
                    ? 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)'
                    : 'rgba(255, 255, 255, 0.08)',
                  border: active
                    ? '1px solid rgba(147, 197, 253, 0.9)'
                    : '1px solid rgba(255, 255, 255, 0.18)',
                  color: active ? '#ffffff' : 'rgba(255, 255, 255, 0.86)',
                  boxShadow: active ? '0 0 14px rgba(59, 130, 246, 0.55)' : 'none',
                }}
              >
                {val}
              </button>
            );
          })}
          {/* Optional custom SpinBox */}
          <label className="flex items-center gap-1.5 ml-1 text-xs text-white/70">
            <span className="sr-only">Özel hedef skor</span>
            <input
              type="number"
              min={1}
              max={99}
              value={targetScore}
              onChange={(e) => onChangeTargetScore(clampTargetScore(Number(e.target.value)))}
              aria-label="Özel hedef skor"
              className="w-14 px-2 py-1.5 rounded-lg text-center text-sm font-semibold tabular-nums text-white outline-none focus:ring-2 focus:ring-sky-400"
              style={{
                background: 'rgba(15, 20, 26, 0.65)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
              }}
            />
          </label>

          {/* Match Format Selector */}
          {onChangeMatchFormat && (
            <div className="flex items-center gap-1.5 sm:pl-3 sm:ml-1 sm:border-l sm:border-white/15">
              <span className="text-xs sm:text-sm font-medium text-white/78 mr-0.5">Format:</span>
              {MATCH_FORMATS.map((fmt) => {
                const active = matchFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => onChangeMatchFormat(fmt.id)}
                    aria-pressed={active}
                    className="px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer"
                    style={{
                      background: active
                        ? 'linear-gradient(180deg, #f59e0b 0%, #d97706 100%)'
                        : 'rgba(255, 255, 255, 0.08)',
                      border: active
                        ? '1px solid rgba(253, 230, 138, 0.9)'
                        : '1px solid rgba(255, 255, 255, 0.18)',
                      color: active ? '#111827' : 'rgba(255, 255, 255, 0.86)',
                    }}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Rule Mode Selector */}
          {onChangeRuleMode && (
            <div className="flex items-center gap-1.5 sm:pl-3 sm:ml-1 sm:border-l sm:border-white/15">
              <span className="text-xs sm:text-sm font-medium text-white/78 mr-0.5">Kural:</span>
              {(
                [
                  { id: 'casual', label: 'Rahat' },
                  { id: 'official', label: 'Resmi' },
                ] as const
              ).map((rm) => {
                const active = ruleMode === rm.id;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => onChangeRuleMode(rm.id)}
                    aria-pressed={active}
                    className="px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer"
                    style={{
                      background: active
                        ? rm.id === 'official'
                          ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)'
                          : 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)'
                        : 'rgba(255, 255, 255, 0.08)',
                      border: active
                        ? rm.id === 'official'
                          ? '1px solid rgba(110, 231, 183, 0.9)'
                          : '1px solid rgba(147, 197, 253, 0.9)'
                        : '1px solid rgba(255, 255, 255, 0.18)',
                      color: active ? '#ffffff' : 'rgba(255, 255, 255, 0.86)',
                    }}
                  >
                    {rm.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* AI Play Style & Ball Color Selector */}
        {(onChangeAiStyle || onChangeBallColor) && (
          <div
            className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl pointer-events-auto"
            style={{
              background: 'rgba(26, 31, 38, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            {onChangeAiStyle && (
              <>
                <span className="text-xs font-semibold text-white/75 mr-1">AI Stili:</span>
                {AI_PLAY_STYLES.map((st) => {
                  const active = aiStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      title={st.hint}
                      onClick={() => onChangeAiStyle(st.id)}
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-amber-400 text-slate-950 border border-amber-200 shadow-sm'
                          : 'bg-white/5 text-white/80 hover:bg-white/10 border border-white/15'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </>
            )}
            {onChangeBallColor && (
              <div className="flex items-center gap-1.5 sm:pl-2.5 sm:ml-1 sm:border-l sm:border-white/15">
                <span className="text-xs font-semibold text-white/75">Top Rengi:</span>
                {(
                  [
                    { id: 'white', label: 'Beyaz Top', dot: 'bg-white' },
                    { id: 'orange', label: 'Turuncu Top', dot: 'bg-orange-500' },
                  ] as const
                ).map((bc) => {
                  const active = ballColor === bc.id;
                  return (
                    <button
                      key={bc.id}
                      type="button"
                      onClick={() => onChangeBallColor(bc.id)}
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? bc.id === 'orange'
                            ? 'bg-orange-500 text-slate-950 border border-orange-200 shadow-sm'
                            : 'bg-sky-100 text-slate-950 border border-white shadow-sm'
                          : 'bg-white/5 text-white/80 hover:bg-white/10 border border-white/15'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${bc.dot} border border-black/25`} />
                      {bc.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Party Modifiers Selector (combinable) */}
        {onChangePartyModifiers && (
          <div className="mt-2.5 w-full max-w-[820px] pointer-events-auto">
            <PartyModifiersBar
              value={partyModifiers}
              onChange={onChangePartyModifiers}
              compact
            />
          </div>
        )}

        {/* Compact Tournament Ladder Strip */}
        {(tourney.inProgress || trophyCount > 0) && (
          <div
            className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold text-white/90 pointer-events-auto"
            style={{
              background: 'rgba(28, 33, 40, 0.78)',
              border: '1px solid rgba(251, 191, 36, 0.35)',
            }}
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="text-amber-200 tabular-nums">Kupa: {trophyCount}</span>
            <span className="text-white/40 mx-0.5">|</span>
            {OPPONENTS.map((opp, idx) => {
              const isCurrent = tourney.inProgress && tourney.currentRound === idx;
              const isCleared = tourney.inProgress && idx < tourney.currentRound;
              return (
                <span key={opp.id} className="inline-flex items-center gap-1">
                  {idx > 0 && <span className="text-white/35">→</span>}
                  <span
                    className={
                      isCurrent
                        ? 'text-amber-300 font-extrabold underline decoration-amber-400/70 underline-offset-2'
                        : isCleared
                          ? 'text-emerald-300'
                          : 'text-white/75'
                    }
                  >
                    {opp.ad}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-5 pointer-events-auto mb-16 sm:mb-24 shrink-0">
        <button
          type="button"
          onClick={onOpenEditor}
          className="flex items-center gap-2 px-5 sm:px-8 py-2.5 sm:py-3 rounded-xl text-sm sm:text-base font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer whitespace-nowrap"
          style={{
            background: 'rgba(34, 38, 42, 0.88)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
          }}
        >
          <Shirt className="w-4 h-4 text-white/90" />
          <span>Karakter Düzenle</span>
        </button>

        {onOpenFreeRoam && (
          <button
            type="button"
            onClick={onOpenFreeRoam}
            className="flex items-center gap-2 px-5 sm:px-7 py-2.5 sm:py-3 rounded-xl text-sm sm:text-base font-semibold text-emerald-100 transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer whitespace-nowrap"
            style={{
              background: 'rgba(16, 72, 58, 0.86)',
              border: '1px solid rgba(52, 211, 153, 0.5)',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
            }}
          >
            <Footprints className="w-4 h-4 text-emerald-300" />
            <span>Evde Gezin</span>
          </button>
        )}

        {onOpenTrickShot && (
          <button
            type="button"
            onClick={onOpenTrickShot}
            className="flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl text-sm sm:text-base font-semibold text-amber-100 transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer whitespace-nowrap"
            style={{
              background: 'rgba(120, 53, 15, 0.86)',
              border: '1px solid rgba(251, 191, 36, 0.55)',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
            }}
          >
            <Target className="w-4 h-4 text-amber-300" />
            <span>Trick Shot</span>
          </button>
        )}

        <button
          type="button"
          data-start="true"
          onClick={onStartMatch}
          className="flex items-center gap-2.5 px-8 sm:px-11 py-3 rounded-xl text-sm sm:text-base font-bold text-white transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
          style={{
            background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
            border: '1px solid rgba(147, 197, 253, 0.85)',
            boxShadow: '0 0 22px rgba(59, 130, 246, 0.45), 0 8px 22px rgba(0, 0, 0, 0.35)',
          }}
        >
          <Play className="w-4 h-4 fill-white" />
          <span>Maça Başla</span>
        </button>
      </div>
    </div>
  );
}
