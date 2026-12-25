import { useState } from 'react';
import { Check, Copy, Play, RefreshCw, Users, Wifi, WifiOff, X } from 'lucide-react';
import type { NetRole, NetRoomState, NetRoomSummary } from '../game/networkTypes';

interface OnlineLobbyOverlayProps {
  connected: boolean;
  rttMs: number | null;
  playerName: string;
  rooms: NetRoomSummary[];
  currentRoom: NetRoomState | null;
  role: NetRole | null;
  error: string | null;
  onChangeName: (name: string) => void;
  onCreateRoom: (targetScore: number) => void;
  onJoinRoom: (code: string) => void;
  onRefreshRooms: () => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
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
  onChangeName,
  onCreateRoom,
  onJoinRoom,
  onRefreshRooms,
  onToggleReady,
  onStartMatch,
  onLeaveRoom,
  onClose,
}: OnlineLobbyOverlayProps) {
  const [joinCode, setJoinCode] = useState('');
  const [targetScore, setTargetScore] = useState(11);
  const [copied, setCopied] = useState(false);

  const me = currentRoom?.players.find((p) => p.role === role);
  const hasTwoPlayers = (currentRoom?.players.length ?? 0) >= 2;
  const guestReady = currentRoom?.players.find((p) => p.role === 'guest')?.ready ?? false;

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
        className="w-full max-w-lg rounded-2xl p-5 sm:p-6 text-white shadow-2xl border border-white/15"
        style={{ background: 'linear-gradient(180deg, rgba(24,30,40,0.96) 0%, rgba(15,19,26,0.98) 100%)' }}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/12">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" />
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">Çevrimiçi 1v1 Lobi</h2>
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
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onCreateRoom(targetScore)}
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
                  Bekleyen açık oda yok. Yeni bir oda kurabilirsin.
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {rooms.map((r) => (
                    <li
                      key={r.code}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{r.hostName}</div>
                        <div className="text-[11px] text-white/65 tabular-nums">
                          Kod: {r.code} · Hedef: {r.targetScore} · {r.playerCount}/2
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r.code)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                      >
                        Katıl
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-[11px] text-amber-200/80 text-center">
              Online 1v1 galibiyeti +200 Coin kazandırır.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white/5 border border-white/12">
              <div>
                <div className="text-xs text-white/65">Oda Kodu</div>
                <div className="text-2xl font-black tracking-[0.2em] text-sky-300 tabular-nums">
                  {currentRoom.code}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold">
                  Hedef: {currentRoom.targetScore}
                </span>
                <button
                  type="button"
                  onClick={() => copyCode(currentRoom.code)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {currentRoom.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        p.ready ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span className="font-bold text-sm">{p.name}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-white/10 text-white/80">
                      {p.role === 'host' ? 'Kurucu' : 'Misafir'}
                    </span>
                  </div>
                  <span className={`text-xs font-bold ${p.ready ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {p.ready ? 'Hazır' : 'Bekliyor'}
                  </span>
                </div>
              ))}
              {!hasTwoPlayers && (
                <div className="px-3.5 py-3 rounded-xl border border-dashed border-white/20 text-center text-xs text-white/60">
                  2. oyuncu bekleniyor... Oda kodunu arkadaşınla paylaş.
                </div>
              )}
            </div>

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
                  <span>{!hasTwoPlayers ? 'Rakip Bekleniyor' : !guestReady ? 'Rakip Hazır Değil' : 'Maçı Başlat'}</span>
                </button>
              ) : (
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
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
