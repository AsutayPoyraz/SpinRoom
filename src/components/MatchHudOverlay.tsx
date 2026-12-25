import { CAMERA_LABELS, CAMERA_VIEWS } from '../game/data';
import { useEffect, useState } from 'react';
import { Download, Film, HelpCircle, Maximize2, Minimize2, Mic, Pause,
  Camera, RotateCcw, SkipForward, Smartphone, Trophy, Volume2, VolumeX } from 'lucide-react';
import { MatchStatsPanel } from './MatchStatsPanel';
import { Subtitle } from './Subtitle';
import {
  ONLINE_EMOTES,
  type EmoteSlot,
  type NetEmoteEvent,
  type NetRole,
} from '../game/networkTypes';
import type { MatchStats } from '../game/matchStats';
import { listActivePartyLabels, type PartyModifiers } from '../game/partyModifiers';
import type { ReplayHudSnapshot } from '../game/replayBuffer';
import type { DoublesHudSnapshot } from '../game/doublesRules';
import { formatPttKeyLabel, type VoiceChatState } from '../game/voiceChat';
import type {
  CharacterData,
  GameSettings,
  GraphicsQuality,
  MatchHudSnapshot,
  OpponentProfile,
  ScreenMode,
} from '../game/types';

export interface OnlineMatchHudInfo {
  roomCode: string;
  rttMs: number | null;
  opponentName: string;
  hostName?: string;
  role: NetRole | null;
  spectatorCount?: number;
  winnerStays?: boolean;
}

interface MatchHudOverlayProps {
  mode: ScreenMode;
  opponent: OpponentProfile;
  characterData: CharacterData;
  settings: GameSettings;
  hud: MatchHudSnapshot;
  matchStats?: MatchStats | null;
  partyModifiers?: PartyModifiers | null;
  muted: boolean;
  onToggleMute: () => void;
  onChangeSettings: (next: GameSettings) => void;
  onTogglePause: () => void;
  onRestart: () => void;
  tournamentNote?: string;
  restartLabel?: string;
  onReturnMenu: () => void;
  onServeNow: () => void;
  onJuggle: () => void;
  onOpenSettings: () => void;
  onlineInfo?: OnlineMatchHudInfo | null;
  onlineEmotes?: NetEmoteEvent[];
  onSendEmote?: (slot: EmoteSlot) => void;
  touchUiActive?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  replayHud?: ReplayHudSnapshot | null;
  onWatchReplay?: () => void;
  onSkipReplay?: () => void;
  onDownloadReplay?: () => void;
  doublesHud?: DoublesHudSnapshot | null;
  voiceState?: VoiceChatState | null;
  onVoiceTransmit?: (active: boolean) => void;
}

const QUALITY_LEVELS: GraphicsQuality[] = ['Düşük', 'Orta', 'Yüksek', 'Ultra'];

function PlayerMiniAvatar({ data }: { data: CharacterData }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className="w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-white/25 shrink-0 bg-[#1a222c]"
      aria-hidden="true"
    >
      {/* Shirt shoulders */}
      <path d="M5 36 C5 27 11 24 18 24 C25 24 31 27 31 36 Z" fill={data.kiyafet_rengi} />
      {data.kiyafet_stili === 0 && (
        <path d="M13 24 L18 29 L23 24 Z" fill="#e6eaef" opacity="0.9" />
      )}
      {/* Head */}
      <ellipse cx="18" cy="15.5" rx="6.8" ry="7.6" fill={data.ten_rengi} />
      {/* Hair cap */}
      <path d="M10.8 14.5 C10.8 8.2 25.2 8.2 25.2 14.5 C23.5 11.4 12.5 11.4 10.8 14.5 Z" fill={data.sac_rengi} />
      {/* Eyes */}
      <circle cx="15.3" cy="15.5" r="1.05" fill={data.goz_rengi} />
      <circle cx="20.7" cy="15.5" r="1.05" fill={data.goz_rengi} />
      {/* Glasses */}
      {data.aksesuar_stili === 1 && (
        <g stroke="#14171c" strokeWidth="1.2" fill="none">
          <rect x="12.5" y="13.8" width="4.8" height="3.2" rx="1" />
          <rect x="18.7" y="13.8" width="4.8" height="3.2" rx="1" />
          <line x1="17.3" y1="15.2" x2="18.7" y2="15.2" />
        </g>
      )}
      {/* Headband */}
      {data.aksesuar_stili === 2 && (
        <rect x="11.2" y="10.4" width="13.6" height="2.2" rx="1" fill="#1e4b86" />
      )}
    </svg>
  );
}

export function MatchHudOverlay({
  mode,
  opponent,
  characterData,
  settings,
  hud,
  matchStats,
  partyModifiers,
  muted,
  onToggleMute,
  onChangeSettings,
  onTogglePause,
  onRestart,
  tournamentNote,
  restartLabel,
  onReturnMenu,
  onServeNow,
  onJuggle,
  onOpenSettings,
  onlineInfo,
  onlineEmotes = [],
  onSendEmote,
  touchUiActive = false,
  isFullscreen = false,
  onToggleFullscreen,
  replayHud,
  onWatchReplay,
  onSkipReplay,
  onDownloadReplay,
  doublesHud,
  voiceState,
  onVoiceTransmit,
}: MatchHudOverlayProps) {
  const [showHelp, setShowHelp] = useState(false);
  const [hideRotateHint, setHideRotateHint] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth && window.innerWidth < 640 : false,
  );
  useEffect(() => {
    const check = () => {
      setIsPortraitMobile(window.innerHeight > window.innerWidth && window.innerWidth < 640);
    };
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  const cycleCamera = () => {
    const i = CAMERA_VIEWS.indexOf(settings.kamera_acisi);
    onChangeSettings({ ...settings, kamera_acisi: CAMERA_VIEWS[(i + 1) % CAMERA_VIEWS.length] });
  };
  const replayActive = Boolean(replayHud?.active);
  const showVictoryModal = (mode === 'gameover' || hud.faz === 'bitti') && !replayActive;
  const showPauseModal = mode === 'paused' && !showVictoryModal && !replayActive;
  const playerWon = hud.kazanan === 'player';
  const isSpectator = onlineInfo?.role === 'spectator';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none safe-inset-pad">
      {/* Top Scoreboard: centered on portrait (<sm) and desktop (>=lg), left-aligned on landscape phones (sm..lg) so it never overlaps top-right utility buttons */}
      <header className="absolute top-3 lg:top-4 inset-x-0 flex flex-col items-center sm:items-start sm:pl-3 lg:items-center lg:pl-0 px-2 sm:px-3 pointer-events-none">
        {onlineInfo && (
          <div className="mb-1.5 px-3 py-0.5 rounded-full bg-slate-900/80 border border-sky-400/40 text-[11px] font-semibold text-sky-200 inline-flex flex-wrap items-center justify-center gap-2 tabular-nums">
            <span>Online · {onlineInfo.roomCode}</span>
            <span className="text-white/40">|</span>
            <span>
              {isSpectator
                ? `İzleyici (${onlineInfo.hostName ?? 'Ev Sahibi'} vs ${onlineInfo.opponentName})`
                : `vs ${onlineInfo.opponentName}`}
            </span>
            {(onlineInfo.spectatorCount ?? 0) > 0 && (
              <>
                <span className="text-white/40">|</span>
                <span className="text-amber-300">{onlineInfo.spectatorCount} izleyici</span>
              </>
            )}
            <span className="text-white/40">|</span>
            <span className="text-emerald-300">
              {onlineInfo.rttMs !== null ? `${onlineInfo.rttMs} ms` : '...'}
            </span>
            {voiceState?.enabled && (
              <>
                <span className="text-white/40">|</span>
                <button
                  type="button"
                  onPointerDown={() => onVoiceTransmit?.(true)}
                  onPointerUp={() => onVoiceTransmit?.(false)}
                  onPointerLeave={() => onVoiceTransmit?.(false)}
                  onPointerCancel={() => onVoiceTransmit?.(false)}
                  aria-label="Bas-Konuş mikrofonunu basılı tutarak aç"
                  className={`pointer-events-auto touch-none select-none inline-flex items-center gap-1 font-bold cursor-pointer px-1.5 py-0.5 rounded-full border transition ${
                    voiceState.transmitting
                      ? 'text-emerald-200 bg-emerald-500/25 border-emerald-400/60 animate-pulse'
                      : 'text-white/80 bg-white/5 border-white/15 hover:bg-white/15'
                  }`}
                >
                  <Mic className="w-3 h-3" />
                  {voiceState.transmitting
                    ? 'Konuşuyor...'
                    : `[${formatPttKeyLabel(settings.ptt_key)}] Bas-Konuş`}
                </button>
              </>
            )}
          </div>
        )}
        <div
          className="flex items-center overflow-hidden rounded-xl max-w-[94vw]"
          style={{
            background: 'linear-gradient(180deg, rgba(38, 46, 56, 0.90) 0%, rgba(22, 27, 34, 0.92) 100%)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            boxShadow: '0 8px 26px rgba(0, 0, 0, 0.4)',
          }}
        >
          {/* Opponent side */}
          <div className="flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-2.5 pr-2.5 sm:pr-5 py-1.5 min-w-0 sm:min-w-[165px]">
            <img
              src={opponent.portre}
              alt={opponent.ad}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-md object-cover object-top border border-white/25 shrink-0"
            />
            <div className="flex flex-col leading-tight min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-base font-bold text-white whitespace-nowrap truncate">
                {hud.servis_kimde === 'opponent' && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-300 shrink-0"
                    title="Servis"
                    aria-label="Servis rakipte"
                  />
                )}
                {opponent.ad}
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-white/70 whitespace-nowrap">
                {opponent.seviye}
              </span>
            </div>
          </div>

          {/* Center Score Block */}
          <div
            className="flex items-center justify-center gap-1.5 sm:gap-3 px-3 sm:px-7 py-2 shrink-0"
            style={{
              background: 'rgba(14, 18, 24, 0.68)',
              borderLeft: '1px solid rgba(255,255,255,0.14)',
              borderRight: '1px solid rgba(255,255,255,0.14)',
            }}
          >
            <span
              className="text-xl sm:text-3xl font-extrabold text-white tabular-nums leading-none"
              aria-label={`Rakip skor ${hud.rakip_skor}`}
            >
              {hud.rakip_skor}
            </span>
            <span className="text-sm sm:text-xl font-bold text-white/60 leading-none">-</span>
            <span
              className="text-xl sm:text-3xl font-extrabold text-white tabular-nums leading-none"
              aria-label={`Oyuncu skor ${hud.oyuncu_skor}`}
            >
              {hud.oyuncu_skor}
            </span>
          </div>

          {/* Player side ("Siz" + live customized mini avatar) */}
          <div className="flex items-center justify-end gap-2 sm:gap-2.5 pl-2.5 sm:pl-5 pr-2 sm:pr-3 py-1.5 min-w-0 sm:min-w-[140px]">
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-base font-bold text-white whitespace-nowrap">
              {hud.servis_kimde === 'player' && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-300 shrink-0"
                  title="Servis"
                  aria-label="Servis sizde"
                />
              )}
              Siz
            </span>
            <PlayerMiniAvatar data={characterData} />
          </div>
        </div>

        {/* Target Score & Set Score tag hanging cleanly underneath */}
        <div
          className="px-3.5 py-0.5 rounded-b-lg text-[11px] sm:text-xs font-semibold text-white/90 tabular-nums flex items-center gap-2 whitespace-nowrap"
          style={{
            background: 'rgba(24, 29, 36, 0.86)',
            borderLeft: '1px solid rgba(255,255,255,0.14)',
            borderRight: '1px solid rgba(255,255,255,0.14)',
            borderBottom: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          <span>Hedef: {hud.hedef_skor}</span>
          <span className="text-white/35">|</span>
          <span
            className={
              (hud.kural_modu ?? settings.kural_modu) === 'official'
                ? 'text-emerald-300 font-bold'
                : 'text-sky-200/90'
            }
          >
            {(hud.kural_modu ?? settings.kural_modu) === 'official' ? 'Resmi' : 'Rahat'}
          </span>
          {hud.uzatma && (hud.kural_modu ?? settings.kural_modu) === 'official' && (
            <>
              <span className="text-white/35">|</span>
              <span className="text-amber-300 font-extrabold tracking-wide">UZATMA</span>
            </>
          )}
          {hud.let_tekrar && (
            <>
              <span className="text-white/35">|</span>
              <span className="text-rose-300 font-extrabold tracking-wide">LET</span>
            </>
          )}
          {hud.mac_formati !== 'single' && (
            <>
              <span className="text-white/35">|</span>
              <span className="text-amber-300 font-bold">
                SET: {hud.rakip_set}-{hud.oyuncu_set} ({hud.mac_formati.toUpperCase()})
              </span>
            </>
          )}
        </div>
        {partyModifiers && (() => {
          const labels = listActivePartyLabels(partyModifiers);
          if (labels.length === 0) return null;
          return (
            <div className="mt-1 px-2.5 py-0.5 rounded-full bg-fuchsia-950/85 border border-fuchsia-400/45 text-[10px] font-bold text-fuchsia-200 max-w-[92vw] truncate">
              Party: {labels.join(' · ')}
            </div>
          );
        })()}
        {doublesHud?.active && (
          <div className="mt-1 flex flex-col items-center gap-1 max-w-[94vw]">
            <div className="px-3 py-0.5 rounded-full bg-slate-950/85 border border-sky-400/45 text-[10px] sm:text-[11px] font-bold flex flex-wrap items-center justify-center gap-2 text-white">
              <span className="text-sky-300">2v2 Çiftler</span>
              <span className="text-white/35">|</span>
              <span className="text-white/80">Servis: {doublesHud.serverSlot}</span>
              <span className="text-white/35">|</span>
              <span className={doublesHud.activeTeam === 'A' ? 'text-sky-300' : 'text-amber-300'}>
                Vuruş Sırası: {doublesHud.slotNames[doublesHud.activeHitterSlot] ?? doublesHud.activeHitterSlot}
              </span>
            </div>
            {doublesHud.warning && (
              <div className="px-3 py-0.5 rounded-full bg-rose-950/90 border border-rose-400/55 text-[10px] font-bold text-rose-200">
                {doublesHud.warning}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Top-Right Compact Utility Buttons (drops below scoreboard on portrait mobile, compact row on landscape phones) */}
      <div className="absolute top-[92px] sm:top-3 lg:top-4 right-3 lg:right-4 flex items-center gap-1.5 lg:gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            setShowHelp((s) => !s);
          }}
          aria-label="Kontrol İpuçları"
          title="Kontrol İpuçları"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: showHelp ? 'rgba(37, 99, 235, 0.85)' : 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <HelpCircle className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
          title={muted ? 'Sesi Aç' : 'Sesi Kapat'}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          aria-label="Yeniden Başlat"
          title="Yeniden Başlat"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            cycleCamera();
          }}
          aria-label={`Kamera açısı: ${CAMERA_LABELS[settings.kamera_acisi]}`}
          title={`Kamera: ${CAMERA_LABELS[settings.kamera_acisi]} (C)`}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <Camera className="w-4 h-4" />
        </button>
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
            title={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
            style={{
              background: 'rgba(28, 34, 42, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
            }}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          aria-label="Duraklat"
          title="Duraklat (Esc)"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          style={{
            background: 'rgba(28, 34, 42, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Expandable Compact Help Card (top-right below ? icon) */}
      {showHelp && (
        <div
          className="absolute top-[138px] sm:top-15 right-3 sm:right-4 rounded-xl px-4 py-3 text-xs text-white/90 space-y-1.5 pointer-events-auto max-w-[230px]"
          style={{
            background: 'rgba(24, 29, 36, 0.9)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.38)',
          }}
        >
          <div className="font-bold text-white mb-1">Kontroller</div>
          <div><span className="text-sky-300 font-semibold">Fare / A-D:</span> Raket yönü</div>
          <div><span className="text-sky-300 font-semibold">Tık / Space:</span> Servis &amp; Vuruş</div>
          <div><span className="text-sky-300 font-semibold">Esc / P:</span> Duraklat</div>
        </div>
      )}

      {/* LET Serve Replay Banner */}
      {mode === 'playing' && hud.let_tekrar && (
        <div
          role="status"
          className="absolute top-[138px] sm:top-[104px] left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-black tracking-wide uppercase pointer-events-none whitespace-nowrap"
          style={{
            background: 'rgba(217, 119, 6, 0.92)',
            color: '#fffbeb',
            border: '1px solid rgba(253, 230, 138, 0.8)',
            boxShadow: '0 8px 22px rgba(0, 0, 0, 0.4)',
          }}
        >
          LET — Servis Tekrarı
        </div>
      )}

      {/* Set Transition Banner */}
      {mode === 'playing' && !hud.let_tekrar && hud.set_mesaji && (
        <div
          role="status"
          className="absolute top-[138px] sm:top-[104px] left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold pointer-events-none max-w-[90vw] text-center"
          style={{
            background: 'rgba(30, 64, 175, 0.9)',
            color: '#ffffff',
            border: '1px solid rgba(147, 197, 253, 0.75)',
            boxShadow: '0 8px 22px rgba(0, 0, 0, 0.4)',
          }}
        >
          {hud.set_mesaji}
        </div>
      )}

      {/* Manual Mode Timing Feedback Badge */}
      {mode === 'playing' && hud.vurus_geri_bildirimi && (
        <div
          key={hud.vurus_geri_bildirimi.seq}
          className="absolute bottom-24 sm:bottom-14 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg text-xs sm:text-sm font-extrabold tracking-wide uppercase pointer-events-none"
          style={{
            background:
              hud.vurus_geri_bildirimi.label === 'Kusursuz'
                ? 'rgba(16, 185, 129, 0.9)'
                : hud.vurus_geri_bildirimi.label === 'Erken'
                  ? 'rgba(245, 158, 11, 0.9)'
                  : 'rgba(59, 130, 246, 0.9)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.35)',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.36)',
          }}
        >
          {hud.vurus_geri_bildirimi.label === 'Kusursuz'
            ? 'Kusursuz!'
            : hud.vurus_geri_bildirimi.label}
        </div>
      )}

      {/* Online Emote / Chat Bubbles */}
      {onlineInfo && onlineEmotes.length > 0 && (
        <div className="absolute left-3 sm:left-4 top-28 sm:top-20 flex flex-col gap-1.5 pointer-events-none max-w-[260px]">
          {onlineEmotes.slice(-4).map((em) => (
            <div
              key={em.id}
              className="px-3 py-1.5 rounded-2xl text-xs text-white shadow-lg flex items-center gap-2 backdrop-blur-md"
              style={{
                background: 'rgba(18, 25, 36, 0.86)',
                border: '1px solid rgba(96, 178, 255, 0.45)',
              }}
            >
              <span className="text-base leading-none">{em.icon}</span>
              <span className="min-w-0 truncate">
                <strong className="text-amber-300 mr-1">{em.name}:</strong>
                {em.text}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Online 1-4 Emote Quick Bar */}
      {onlineInfo && onSendEmote && mode === 'playing' && (
        <div className="absolute bottom-3 right-3 sm:right-4 pointer-events-auto flex items-center gap-1.5">
          {ONLINE_EMOTES.map((em) => (
            <button
              key={em.slot}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onSendEmote(em.slot);
              }}
              title={`[${em.slot}] ${em.text}`}
              className="h-9 px-2.5 rounded-xl bg-black/65 hover:bg-black/85 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer active:scale-95"
            >
              <span className="text-[10px] text-sky-300 font-mono">{em.slot}</span>
              <span>{em.icon}</span>
            </button>
          ))}
        </div>
      )}

      {/* Subtle, small translucent serve hint (NO big blocking button over racket!) */}
      {mode === 'playing' &&
        !touchUiActive &&
        !isSpectator &&
        hud.faz === 'servis' &&
        hud.servis_kimde === 'player' &&
        !hud.altyazi?.active && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onServeNow();
            }}
            className="hidden sm:block absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium text-white/92 cursor-pointer transition-opacity hover:opacity-100 pointer-events-auto whitespace-nowrap"
            style={{
              background: 'rgba(20, 24, 30, 0.62)',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.28)',
            }}
          >
            Servis için Tık / Space
          </button>
        )}

      {/* Post-Point Speaker Subtitle Bar (Responsive wrap, zero horizontal overflow) */}
      {hud.altyazi?.active && <Subtitle speaker={hud.altyazi.speaker} text={hud.altyazi.text} />}

      {/* Mobile Portrait Landscape Suggestion (dismissible) */}
      {mode === 'playing' && touchUiActive && isPortraitMobile && !hideRotateHint && (
        <div className="absolute top-[134px] left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/85 border border-sky-400/40 text-[11px] text-sky-100 whitespace-nowrap shadow-lg">
          <Smartphone className="w-3.5 h-3.5 text-sky-300 rotate-90 shrink-0" />
          <span>Yatay mod daha geniş görüş sağlar</span>
          <button
            type="button"
            onClick={() => setHideRotateHint(true)}
            className="text-white/70 hover:text-white font-bold px-1 cursor-pointer"
            aria-label="İpucunu gizle"
          >
            ✕
          </button>
        </div>
      )}

      {/* Mobile Touch Hit/Serve Button + Swipe Spin Hint (shown on touch devices even in landscape) */}
      {mode === 'playing' && !isSpectator && (
        <>
          <div
            className={`${touchUiActive ? 'block' : 'sm:hidden'} absolute bottom-4 left-3.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-white/85 pointer-events-none bg-slate-950/75 border border-white/15`}
          >
            Parmağını kaydır: Raket · Hızlı kaydır: Falso &amp; Vuruş
          </div>
          <button
            type="button"
            data-ui-interactive="true"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.stopPropagation();
              onServeNow();
            }}
            className={`${touchUiActive ? 'flex' : 'flex sm:hidden'} absolute ${onlineInfo ? 'bottom-14' : 'bottom-4'} right-4 w-20 h-16 rounded-2xl items-center justify-center text-sm font-extrabold tracking-wide text-white active:scale-95 pointer-events-auto select-none touch-none border border-white/35 shadow-2xl cursor-pointer`}
            style={{
              background:
                hud.faz === 'servis' && hud.servis_kimde === 'player'
                  ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)'
                  : 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
            }}
          >
            {hud.faz === 'servis' && hud.servis_kimde === 'player' ? 'SERVİS' : 'VUR'}
          </button>
        </>
      )}

      {/* Quiet flat control hint tucked cleanly in BOTTOM-LEFT corner */}
      {mode === 'playing' && !touchUiActive && (
        <div
          className="hidden sm:block absolute bottom-3 left-4 px-2.5 py-1 rounded-md text-[11px] font-medium text-white/90 tracking-wide whitespace-nowrap"
          style={{
            background: 'rgba(18, 22, 28, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
          }}
        >
          {isSpectator
            ? 'Koltuktan İzleyici Modu · C Kamera · 1–4 İfade · Esc Duraklat'
            : 'Fare / A-D Raket · Tık / Space Servis & Vuruş · Esc Duraklat'}
        </div>
      )}

      {/* Pause Modal with 1-Click Reset, Master SFX Volume, and Quality Selector */}
      {mode === 'playing' && !isSpectator && hud.sektirme_hazir && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onJuggle();
          }}
          className="absolute left-3 bottom-24 px-3 py-2 rounded-lg bg-black/60 text-xs font-bold text-white pointer-events-auto"
        >
          {hud.sektirme ? `Sektirme: ${hud.sektirme}` : '[Q] Top Sektir'}
        </button>
      )}

      {mode === 'playing' && !replayActive && hud.hiz && (
        <div
          key={hud.hiz.seq}
          className={`absolute right-3 bottom-24 px-3 py-1.5 rounded-lg text-sm font-black tabular-nums pointer-events-none ${hud.hiz.kmh >= 85 ? 'bg-amber-400 text-black' : 'bg-black/60 text-white'}`}
          style={{ animation: 'speed-badge 1.8s forwards' }}
        >
          {hud.hiz.kmh} km/s
        </div>
      )}

      {/* Slow-Mo Instant Replay Banner */}
      {replayActive && replayHud && (
        <div
          role="region"
          aria-label="Slow-Mo Tekrar"
          className="absolute bottom-5 left-1/2 -translate-x-1/2 w-[92vw] max-w-lg rounded-2xl px-4 py-3 pointer-events-auto shadow-2xl border border-amber-300/45 bg-slate-950/88 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-amber-300 truncate">
                  0.3x Yavaş Çekim · {replayHud.reasonLabel}
                </div>
                <div className="text-[11px] text-white/75 tabular-nums">
                  {replayHud.recording
                    ? 'WebM klip kaydediliyor...'
                    : `Anlık hız: ${replayHud.currentKmh} km/s (Tepe: ${replayHud.peakKmh} km/s)`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onDownloadReplay && !replayHud.recording && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onDownloadReplay();
                  }}
                  title="Klibi .webm olarak indir"
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Klip İndir</span>
                </button>
              )}
              {onSkipReplay && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSkipReplay();
                  }}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-white/15 hover:bg-white/25 border border-white/20 inline-flex items-center gap-1 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Atla
                </button>
              )}
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-rose-400 transition-[width] duration-75"
              style={{ width: `${Math.round(Math.min(1, Math.max(0, replayHud.progress)) * 100)}%` }}
            />
          </div>
          {replayHud.recordError && (
            <p className="mt-1.5 text-[11px] text-rose-300">{replayHud.recordError}</p>
          )}
        </div>
      )}

      {showPauseModal && (
        <div
          className="absolute inset-0 flex items-center justify-center p-4 pointer-events-auto"
          style={{ background: 'rgba(12, 16, 22, 0.56)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Oyun Duraklatıldı"
        >
          <div
            className="w-full max-w-sm rounded-2xl p-5 sm:p-6 text-center"
            style={{
              background: 'rgba(30, 36, 44, 0.96)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.5)',
            }}
          >
            <h2 className="text-2xl font-extrabold text-white">Duraklatıldı</h2>
            <p className="mt-1 text-sm text-white/70 tabular-nums">
              {opponent.ad} {hud.rakip_skor} - {hud.oyuncu_skor} Siz
            </p>

            {/* Quick 1-click Audio Level & Quality Controls */}
            <div className="mt-4 rounded-xl p-3 bg-white/5 border border-white/10 text-left space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs text-white/85 mb-1.5">
                  <span className="font-semibold">Ses / SFX Seviyesi</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-white/70">
                      {settings.ses_acik ? `${settings.ses_seviyesi}%` : 'Sessiz'}
                    </span>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
                      className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Ses Seviyesi"
                  min={0}
                  max={100}
                  value={settings.ses_acik ? settings.ses_seviyesi : 0}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onChangeSettings({
                      ...settings,
                      ses_seviyesi: val,
                      ses_acik: val > 0,
                    });
                  }}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-white/85 mb-1.5">
                  Grafik Kalitesi
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {QUALITY_LEVELS.map((q) => {
                    const active = settings.grafik_kalitesi === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onChangeSettings({ ...settings, grafik_kalitesi: q })}
                        aria-pressed={active}
                        className="py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                        style={{
                          background: active ? '#2563eb' : 'rgba(255,255,255,0.08)',
                          border: active
                            ? '1px solid rgba(147,197,253,0.85)'
                            : '1px solid rgba(255,255,255,0.14)',
                          color: active ? '#fff' : 'rgba(255,255,255,0.78)',
                        }}
                      >
                        {q}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-2.5 rounded-xl font-bold text-white cursor-pointer hover:brightness-110"
                style={{
                  background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
                  border: '1px solid rgba(147, 197, 253, 0.75)',
                }}
              >
                Devam Et
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 rounded-xl font-semibold text-white/95 cursor-pointer hover:bg-white/12"
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                }}
              >
                Maçı Sıfırla
              </button>
              {!onlineInfo && replayHud?.hasClip && onWatchReplay && (
                <button
                  type="button"
                  onClick={onWatchReplay}
                  className="w-full py-2 rounded-xl text-sm font-bold text-amber-200 cursor-pointer hover:bg-amber-400/20 inline-flex items-center justify-center gap-1.5"
                  style={{
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(251, 191, 36, 0.45)',
                  }}
                >
                  <Film className="w-4 h-4" />
                  Son Sayıyı Tekrar İzle
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2 rounded-xl text-sm font-semibold text-white/85 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                }}
              >
                Ayarlar &amp; Ses / .GLB
              </button>
              <button
                type="button"
                onClick={onReturnMenu}
                className="w-full py-2 rounded-xl text-sm font-semibold text-white/80 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                Menüye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {showVictoryModal && (
        <div
          className="absolute inset-0 flex items-center justify-center p-3 sm:p-4 pointer-events-auto"
          style={{ background: 'rgba(12, 16, 22, 0.6)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Maç Bitti"
        >
          <div
            className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl p-5 sm:p-6 text-center"
            style={{
              background: 'rgba(30, 36, 44, 0.96)',
              border: playerWon
                ? '1px solid rgba(96, 178, 255, 0.75)'
                : '1px solid rgba(248, 113, 113, 0.55)',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.55)',
            }}
          >
            <div className="mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-3 bg-white/10">
              <Trophy className={`w-6 h-6 ${playerWon ? 'text-amber-300' : 'text-slate-300'}`} />
            </div>
            <h2 className="text-3xl font-black text-white">
              {playerWon ? 'Kazandın!' : 'Maçı Kaybettin'}
            </h2>
            <p className="mt-1 text-sm text-white/75">
              {opponent.ad} ({opponent.seviye}) karşısında maç sona erdi.
            </p>
            {hud.mac_formati !== 'single' && (
              <p className="mt-1.5 text-sm font-bold text-sky-300 tabular-nums">
                Set Skoru: {hud.rakip_set} - {hud.oyuncu_set} ({hud.mac_formati.toUpperCase()})
              </p>
            )}
            {tournamentNote && <p className="mt-2 font-bold text-amber-300">{tournamentNote}</p>}
            {hud.coin_odul && hud.coin_odul.granted > 0 && (
              <div className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 font-extrabold text-sm animate-bounce shadow-lg">
                <span>+{hud.coin_odul.granted} Coin</span>
                {hud.coin_odul.rallyBonus > 0 && (
                  <span className="text-[11px] font-semibold text-amber-100/80">
                    (ralli +{hud.coin_odul.rallyBonus})
                  </span>
                )}
              </div>
            )}
            {!hud.coin_odul && hud.coin_odul_bekliyor && (
              <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-200 font-semibold text-xs">
                Sunucu ödül onayı doğrulanıyor...
              </div>
            )}
            {!hud.coin_odul && hud.coin_odul_red && (
              <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-200 font-semibold text-xs">
                {hud.coin_odul_red}
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[10px] uppercase text-white/60 font-semibold">Final Skoru</div>
                <div className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {hud.rakip_skor} - {hud.oyuncu_skor}
                </div>
              </div>
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[10px] uppercase text-white/60 font-semibold">Toplam Ralli</div>
                <div className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {hud.toplam_ralli}
                </div>
              </div>
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[10px] uppercase text-white/60 font-semibold">En Uzun Ralli</div>
                <div className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {hud.en_uzun_ralli}
                </div>
              </div>
              <div className="rounded-xl py-2.5 px-2 bg-white/5 border border-white/10">
                <div className="text-[10px] uppercase text-white/60 font-semibold">Süre</div>
                <div className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5">
                  {Math.round(hud.sure_saniye)}s
                </div>
              </div>
            </div>

            {matchStats && (
              <MatchStatsPanel stats={matchStats} aiPlayStyle={settings.ai_stili} />
            )}

            {!onlineInfo && replayHud?.hasClip && onWatchReplay && (
              <div className="mt-4 flex flex-col gap-1.5">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onWatchReplay}
                    className="flex-1 py-2 rounded-xl text-xs sm:text-sm font-bold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Film className="w-4 h-4" />
                    Son Sayıyı Tekrar İzle
                  </button>
                  {onDownloadReplay && (
                    <button
                      type="button"
                      onClick={onDownloadReplay}
                      className="px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      .webm
                    </button>
                  )}
                </div>
                {replayHud.recordError && (
                  <p className="text-[11px] text-rose-300">{replayHud.recordError}</p>
                )}
              </div>
            )}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={onReturnMenu}
                className="flex-1 py-2.5 rounded-xl font-semibold text-white/90 cursor-pointer hover:bg-white/10"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                }}
              >
                Menüye Dön
              </button>
              {(!onlineInfo ||
                onlineInfo.role === 'host' ||
                (onlineInfo.role === 'guest' && playerWon)) && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="flex-1 py-2.5 rounded-xl font-bold text-white cursor-pointer hover:brightness-110"
                  style={{
                    background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
                    border: '1px solid rgba(147, 197, 253, 0.8)',
                  }}
                >
                  {restartLabel ??
                    (onlineInfo?.winnerStays && (onlineInfo.spectatorCount ?? 0) > 0
                      ? 'Sonraki Maç (Kazanan Kalır)'
                      : 'Tekrar Oyna')}
                </button>
              )}
            </div>
            {onlineInfo &&
              (onlineInfo.role === 'spectator' ||
                (onlineInfo.role === 'guest' && !playerWon)) && (
                <p className="mt-2.5 text-xs text-sky-300/90">
                  {onlineInfo.winnerStays && (onlineInfo.spectatorCount ?? 0) > 0
                    ? 'Kazanan Kalır rotasyonu bekleniyor...'
                    : 'Maç kurucusu yeni eli başlattığında devam edilecek.'}
                </p>
              )}
          </div>
        </div>
      )}
    </div>
  );
}

