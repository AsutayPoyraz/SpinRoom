import { useState } from 'react';
import { Check, Copy, Eye, Mic, MicOff, Play, RefreshCw, Users, Volume2, VolumeX, Wifi, WifiOff, X, Zap } from 'lucide-react';
import {
  DEFAULT_PARTY_MODIFIERS,
  countActivePartyModifiers,
  listActivePartyLabels,
  type PartyModifiers,
} from '../game/partyModifiers';
import {
  ONLINE_EMOTES,
  type EmoteSlot,
  type NetEmoteEvent,
  type NetRole,
  type NetRoomState,
  type NetRoomSummary,
} from '../game/networkTypes';
import type { DoublesTeam, RoomMode } from '../game/doublesRules';
import { formatPttKeyLabel, type VoiceChatState } from '../game/voiceChat';
import { PartyModifiersBar } from './PartyModifiersBar';

interface OnlineLobbyOverlayProps {
  connected: boolean;
  rttMs: number | null;
  playerName: string;
  rooms: NetRoomSummary[];
  currentRoom: NetRoomState | null;
  role: NetRole | null;
  error: string | null;
  emotes?: NetEmoteEvent[];
  onChangeName: (name: string) => void;
  onCreateRoom: (
    targetScore: number,
    equalRackets: boolean,
    ruleMode: 'casual' | 'official',
    winnerStays: boolean,
    partyModifiers: PartyModifiers,
    roomMode: RoomMode,
  ) => void;
  onChangeTeam?: (team: DoublesTeam) => void;
  onChangeModifiers?: (modifiers: PartyModifiers) => void;
  onJoinRoom: (code: string) => void;
  onQuickMatch: () => void;
  onRefreshRooms: () => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onSendEmote?: (slot: EmoteSlot) => void;
  voiceState?: VoiceChatState | null;
  pttKey?: string;
  onToggleVoice?: () => void;
  onToggleMutePeer?: (peerId: string) => void;
  onClose: () => void;
}

const TARGET_PRESETS = [5, 11, 21];

export function OnlineLobbyOverlay({
  connected,
  rttMs,
  playerName,
  rooms,
  currentRoom,
  role,
  error,
  emotes = [],
  onChangeName,
  onCreateRoom,
  onChangeTeam,
  onChangeModifiers,
  onJoinRoom,
  onQuickMatch,
  onRefreshRooms,
  onToggleReady,
  onStartMatch,
  onLeaveRoom,
  onSendEmote,
  voiceState,
  pttKey,
  onToggleVoice,
  onToggleMutePeer,
  onClose,
}: OnlineLobbyOverlayProps) {
  const [joinCode, setJoinCode] = useState('');
  const [targetScore, setTargetScore] = useState(11);
  const [equalRackets, setEqualRackets] = useState(false);
  const [ruleMode, setRuleMode] = useState<'casual' | 'official'>('casual');
  const [roomMode, setRoomMode] = useState<RoomMode>('singles');
  const [winnerStays, setWinnerStays] = useState(true);
  const [draftModifiers, setDraftModifiers] = useState<PartyModifiers>({ ...DEFAULT_PARTY_MODIFIERS });
  const [copied, setCopied] = useState(false);

  const isDoublesRoom = currentRoom?.roomMode === 'doubles';
  const me = currentRoom?.players.find((p) => p.role === role);
  const guest = currentRoom?.players.find((p) => p.role === 'guest');
  const teamA = currentRoom?.players.filter((p) => p.team === 'A') ?? [];
  const teamB = currentRoom?.players.filter((p) => p.team === 'B') ?? [];
  const hasTwoPlayers = isDoublesRoom
    ? teamA.length >= 1 && teamB.length >= 1
    : Boolean(currentRoom?.players.some((p) => p.role === 'host') && guest);
  const guestReady = isDoublesRoom
    ? (currentRoom?.players.every((p) => p.role === 'host' || p.role === 'spectator' || p.ready) ?? false)
    : (guest?.ready ?? false);
  const spectators = currentRoom?.players.filter((p) => p.role === 'spectator') ?? [];

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // pano izni yoksa sessiz geç
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      data-ui-interactive="true"
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl p-5 sm:p-6 text-white shadow-2xl border border-white/15"
        style={{
          background:
            'linear-gradient(180deg, rgba(24,30,40,0.96) 0%, rgba(15,19,26,0.98) 100%)',
        }}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/12">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" />
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              Çevrimiçi Lobi (4 Kişilik)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
                connected
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {connected ? (rttMs !== null ? `${rttMs} ms` : 'Bağlı') : 'Bağlanıyor...'}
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

        {error && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs sm:text-sm text-rose-200">
            {error}
          </div>
        )}

        {!currentRoom ? (
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-white/75 uppercase tracking-wide">
                Oyuncu Adı
              </span>
              <input
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="Adını yaz"
                className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm font-medium text-white outline-none focus:ring-2 focus:ring-sky-400"
              />
            </label>

            {/* Quick Match */}
            <button
              type="button"
              disabled={!connected}
              onClick={onQuickMatch}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-105 disabled:opacity-50 text-slate-950 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <Zap className="w-4 h-4 fill-slate-950" />
              <span>Hızlı Eşleşme (Quick Match)</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Oda Kur */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="text-sm font-bold text-white">Oda Kur</div>
                <div className="flex items-center gap-1.5">
                  {TARGET_PRESETS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setTargetScore(s)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        targetScore === s
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-white/10 text-white/80 hover:bg-white/15'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {(['casual', 'official'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setRuleMode(m)}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        ruleMode === m
                          ? m === 'official'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-sky-500/85 text-slate-950'
                          : 'bg-white/10 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      {m === 'official' ? 'Resmi' : 'Rahat'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {([
                    { id: 'singles', label: '1v1 + İzleyici' },
                    { id: 'doubles', label: '2v2 Çiftler' },
                  ] as const).map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => setRoomMode(rm.id)}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        roomMode === rm.id
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-white/10 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      {rm.label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-[11px] text-white/85 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={equalRackets}
                    onChange={(e) => setEqualRackets(e.target.checked)}
                    className="w-3.5 h-3.5 accent-sky-400 rounded cursor-pointer"
                  />
                  <span>Eşit Raket (Standart İstatistik)</span>
                </label>
                {roomMode === 'singles' && (
                  <label className="flex items-center gap-2 text-[11px] text-white/85 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={winnerStays}
                      onChange={(e) => setWinnerStays(e.target.checked)}
                      className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer"
                    />
                    <span>Kazanan Kalır Rotasyonu</span>
                  </label>
                )}
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() =>
                    onCreateRoom(
                      targetScore,
                      equalRackets,
                      ruleMode,
                      winnerStays,
                      draftModifiers,
                      roomMode,
                    )
                  }
                  className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-sm font-bold cursor-pointer"
                >
                  Yeni Oda Oluştur
                </button>
              </div>

              {/* Koda Katıl */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="text-sm font-bold text-white">Kodla Katıl</div>
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ÖRN: AB12CD"
                  className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-sm font-bold tracking-widest uppercase text-center text-white outline-none focus:ring-2 focus:ring-emerald-400"
                />
                <p className="text-[11px] text-white/55 leading-snug">
                  İlk 2 kişi masaya geçer; 3. ve 4. kişiler koltuktan izler ve sırayla maça girer.
                </p>
                <button
                  type="button"
                  disabled={!connected || joinCode.trim().length < 4}
                  onClick={() => onJoinRoom(joinCode.trim().toUpperCase())}
                  className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-bold cursor-pointer"
                >
                  Odaya Katıl
                </button>
              </div>
            </div>

            <PartyModifiersBar
              value={draftModifiers}
              onChange={setDraftModifiers}
              compact
            />

            {/* Açık Odalar */}
            <div className="pt-2 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-white/75 uppercase tracking-wide">
                  Açık Odalar ({rooms.length})
                </span>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Yenile
                </button>
              </div>
              {rooms.length === 0 ? (
                <div className="text-center py-4 text-xs text-white/55 bg-black/25 rounded-xl border border-white/8">
                  Bekleyen açık oda yok. Hızlı Eşleşme veya Yeni Oda kullanabilirsin.
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {rooms.map((r) => (
                    <li
                      key={r.code}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          {r.hostName}
                          {r.status === 'playing' && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                              Canlı
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-white/65 tabular-nums">
                          Kod: {r.code} · Hedef: {r.targetScore}
                          {r.roomMode === 'doubles' ? ' · 2v2 Çiftler' : ''}
                          {r.ruleMode === 'official' ? ' · Resmi' : ' · Rahat'}
                          {r.equalRackets ? ' · Eşit Raket' : ''}
                          {r.winnerStays ? ' · Kazanan Kalır' : ''}
                          {r.partyModifiers && countActivePartyModifiers(r.partyModifiers) > 0
                            ? ` · Party (${countActivePartyModifiers(r.partyModifiers)})`
                            : ''} · {r.playerCount}/
                          {r.maxPlayers ?? 4}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r.code)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                      >
                        {r.playerCount >= 2 ? 'İzle' : 'Katıl'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-[11px] text-amber-200/80 text-center">
              Online galibiyeti +200 Coin kazandırır · Maçta 1–4 tuşlarıyla ifade gönder.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white/5 border border-white/12">
              <div>
                <div className="text-xs text-white/65">Oda Kodu ({currentRoom.players.length}/4)</div>
                <div className="text-2xl font-black tracking-[0.2em] text-sky-300 tabular-nums">
                  {currentRoom.code}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold">
                  Hedef: {currentRoom.targetScore}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    currentRoom.ruleMode === 'official'
                      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                      : 'bg-white/10 border-white/15 text-white/80'
                  }`}
                >
                  {currentRoom.ruleMode === 'official' ? 'Resmi Kural' : 'Rahat Mod'}
                </span>
                {currentRoom.winnerStays && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold">
                    Kazanan Kalır
                  </span>
                )}
                {currentRoom.equalRackets && (
                  <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-semibold">
                    Eşit Raket
                  </span>
                )}
                {currentRoom.partyModifiers &&
                countActivePartyModifiers(currentRoom.partyModifiers) > 0 ? (
                  <span
                    className="px-2.5 py-1 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 text-xs font-semibold"
                    title={listActivePartyLabels(currentRoom.partyModifiers).join(', ')}
                  >
                    Party · ELO Yok
                  </span>
                ) : currentRoom.roomMode === 'doubles' ? (
                  <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-semibold">
                    2v2 · ELO Yok
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/45 text-purple-200 text-xs font-semibold">
                    Dereceli (ELO)
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => copyCode(currentRoom.code)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
            </div>

            {isDoublesRoom ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  {(['A', 'B'] as const).map((teamId) => {
                    const list = teamId === 'A' ? teamA : teamB;
                    const accent = teamId === 'A' ? 'sky' : 'amber';
                    const canSwitch = Boolean(onChangeTeam && list.length < 2 && currentRoom.status === 'waiting');
                    return (
                      <div
                        key={teamId}
                        className={`p-2.5 rounded-xl border ${
                          accent === 'sky'
                            ? 'bg-sky-500/10 border-sky-400/35'
                            : 'bg-amber-500/10 border-amber-400/35'
                        } space-y-2`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-extrabold ${
                              accent === 'sky' ? 'text-sky-300' : 'text-amber-300'
                            }`}
                          >
                            Takım {teamId} ({list.length}/2)
                          </span>
                          {canSwitch && (
                            <button
                              type="button"
                              onClick={() => onChangeTeam?.(teamId)}
                              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white cursor-pointer"
                            >
                              Katıl
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {list.map((p) => (
                            <div
                              key={p.id}
                              className="px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/10 flex items-center justify-between gap-1.5"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{p.name}</div>
                                <div className="text-[10px] text-white/60">
                                  {p.doublesSlot ?? teamId} · {p.role === 'host' ? 'Kurucu' : p.ready ? 'Hazır' : 'Bekliyor'}
                                </div>
                              </div>
                            </div>
                          ))}
                          {list.length === 0 && (
                            <div className="text-[10px] text-white/45 text-center py-2">Oyuncu bekleniyor</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-white/65 text-center">
                  2v2 Çiftler kuralı: Aynı takımdaki oyuncular arka arkaya vuramaz; servis çapraz atılır ve sırayla döner.
                </p>
              </div>
            ) : (
            <div className="space-y-2">
              {currentRoom.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        p.role === 'spectator'
                          ? 'bg-sky-400'
                          : p.ready
                            ? 'bg-emerald-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    <span className="font-bold text-sm truncate">{p.name}</span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded shrink-0 ${
                        p.role === 'spectator'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-white/10 text-white/80'
                      }`}
                    >
                      {p.role === 'host'
                        ? 'Masa Kurucusu'
                        : p.role === 'guest'
                          ? 'Rakip'
                          : `Koltuk İzleyici ${(p.seatIndex ?? 0) + 1}`}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-bold shrink-0 ${
                      p.role === 'spectator'
                        ? 'text-sky-300'
                        : p.ready
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {p.role === 'spectator' ? 'İzliyor' : p.ready ? 'Hazır' : 'Bekliyor'}
                  </span>
                </div>
              ))}
              {!hasTwoPlayers && (
                <div className="px-3.5 py-3 rounded-xl border border-dashed border-white/20 text-center text-xs text-white/60">
                  2. oyuncu bekleniyor... Oda kodunu paylaş veya +2 izleyici koltuğunu doldur.
                </div>
              )}
              {role === 'spectator' && (
                <div className="px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs text-sky-100 flex items-center gap-2">
                  <Eye className="w-4 h-4 shrink-0 text-sky-300" />
                  <span>
                    3&apos;lü koltukta izleyici sırasındasın ({spectators.length}/2). Maç bittiğinde Kazanan Kalır rotasyonuyla masaya geçersin.
                  </span>
                </div>
              )}
            </div>
            )}

            <PartyModifiersBar
              value={currentRoom.partyModifiers ?? DEFAULT_PARTY_MODIFIERS}
              onChange={(next) => onChangeModifiers?.(next)}
              readOnly={role !== 'host' || !onChangeModifiers}
              compact
            />

            {/* WebRTC Bas-Konuş Sesli Sohbet (Varsayılan Kapalı) */}
            {onToggleVoice && voiceState && (
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    {voiceState.enabled ? (
                      <Mic className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <MicOff className="w-4 h-4 text-white/50" />
                    )}
                    <span>Sesli Sohbet (Bas-Konuş: {formatPttKeyLabel(pttKey)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleVoice}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      voiceState.enabled
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {voiceState.enabled ? 'Açık (Kapat)' : 'Aç'}
                  </button>
                </div>
                {voiceState.error && (
                  <p className="text-[11px] text-rose-300">{voiceState.error}</p>
                )}
                {voiceState.enabled && currentRoom.players.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {currentRoom.players.map((p) => {
                      const isSpeaking = voiceState.speakingPeers.includes(p.id);
                      const isMuted = voiceState.mutedPeers.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onToggleMutePeer?.(p.id)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                            isSpeaking
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                              : 'bg-black/30 border-white/10 text-white/75'
                          }`}
                        >
                          {isMuted ? (
                            <VolumeX className="w-3 h-3 text-rose-300" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-sky-300" />
                          )}
                          <span className="truncate max-w-[90px]">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Lobi Emote Bar & Son İfadeler */}
            {onSendEmote && (
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                {emotes.length > 0 && (
                  <div className="space-y-1 max-h-20 overflow-y-auto">
                    {emotes.slice(-3).map((em) => (
                      <div key={em.id} className="text-xs text-white/85 flex items-center gap-1.5">
                        <span className="font-bold text-amber-300">{em.name}:</span>
                        <span>{em.icon}</span>
                        <span>{em.text}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-4 gap-1.5">
                  {ONLINE_EMOTES.map((em) => (
                    <button
                      key={em.slot}
                      type="button"
                      onClick={() => onSendEmote(em.slot)}
                      className="px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer truncate"
                      title={`[${em.slot}] ${em.text}`}
                    >
                      <span>{em.icon}</span>
                      <span className="hidden sm:inline truncate">{em.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold cursor-pointer"
              >
                Odadan Ayrıl
              </button>
              {role === 'host' ? (
                <button
                  type="button"
                  disabled={!hasTwoPlayers || !guestReady}
                  onClick={onStartMatch}
                  className="flex-1 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>
                    {!hasTwoPlayers
                      ? 'Rakip Bekleniyor'
                      : !guestReady
                        ? 'Rakip Hazır Değil'
                        : 'Maçı Başlat'}
                  </span>
                </button>
              ) : role === 'guest' ? (
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-bold cursor-pointer ${
                    me?.ready
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  }`}
                >
                  {me?.ready ? 'Hazır İptal' : 'Hazırım!'}
                </button>
              ) : (
                <div className="flex-1 py-2.5 px-3 rounded-xl bg-sky-500/20 border border-sky-400/35 text-sky-200 text-xs font-bold text-center">
                  Maç Başlatılması Bekleniyor...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
