import { Check, Coins, Lock, MapPin, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { ARENAS, type ArenaStorageState } from '../game/arenas';
import type { ArenaId } from '../game/types';

interface ArenaShopOverlayProps {
  coins: number;
  arenaState: ArenaStorageState;
  onPurchase: (id: ArenaId) => { ok: boolean; reason?: 'already_unlocked' | 'insufficient_coins' };
  onSelect: (id: ArenaId) => void;
  onClose: () => void;
}

export function ArenaShopOverlay({
  coins,
  arenaState,
  onPurchase,
  onSelect,
  onClose,
}: ArenaShopOverlayProps) {
  const [notice, setNotice] = useState<{ text: string; tone: 'error' | 'ok' } | null>(null);

  const handleBuy = (id: ArenaId, ad: string, fiyat: number) => {
    const res = onPurchase(id);
    if (!res.ok) {
      if (res.reason === 'insufficient_coins') {
        setNotice({
          text: `Yetersiz bakiye! "${ad}" için ${fiyat} coin gerekiyor (mevcut: ${coins}).`,
          tone: 'error',
        });
      }
      return;
    }
    setNotice({ text: `"${ad}" açıldı ve seçildi!`, tone: 'ok' });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 pointer-events-auto"
      style={{ background: 'rgba(10, 14, 22, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Ortam Mağazası"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl p-5 sm:p-6 text-white"
        style={{
          background: 'rgba(24, 29, 38, 0.96)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          boxShadow: '0 28px 60px rgba(0, 0, 0, 0.58)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-wide">Ortam Mağazası</h2>
              <p className="text-xs text-white/65">Maç kazanarak coin topla ve yeni arenalar aç.</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-300/40 text-amber-200 font-bold text-sm tabular-nums">
              <Coins className="w-4 h-4 text-amber-300" />
              <span>{coins}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {notice && (
          <div
            className={`mt-4 px-3.5 py-2.5 rounded-xl text-sm font-semibold border ${
              notice.tone === 'error'
                ? 'bg-red-500/15 border-red-400/45 text-red-200'
                : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ARENAS.map((arena) => {
            const unlocked = arenaState.unlocked.includes(arena.id);
            const selected = arenaState.selected === arena.id;
            const canAfford = coins >= arena.fiyat;

            return (
              <div
                key={arena.id}
                className="rounded-xl overflow-hidden border transition-all flex flex-col"
                style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  borderColor: selected
                    ? arena.vurguRengi
                    : 'rgba(255, 255, 255, 0.12)',
                }}
              >
                <div
                  className="h-24 p-3 flex items-start justify-between"
                  style={{ background: arena.kartBg }}
                >
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-black/45 text-white/90">
                    {arena.etiket}
                  </span>
                  {selected ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/90 text-white">
                      <Check className="w-3 h-3" /> Seçili
                    </span>
                  ) : !unlocked ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-black/60 text-amber-200">
                      <Lock className="w-3 h-3" /> Kilitli
                    </span>
                  ) : null}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-base flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 shrink-0" style={{ color: arena.vurguRengi }} />
                        <span>{arena.ad}</span>
                      </h3>
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 tabular-nums shrink-0">
                        {arena.fiyat === 0 ? 'Ücretsiz' : (
                          <>
                            <Coins className="w-3.5 h-3.5" /> {arena.fiyat}
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-white/70 leading-relaxed">{arena.aciklama}</p>
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      disabled={selected}
                      onClick={() => {
                        onSelect(arena.id);
                        setNotice({ text: `"${arena.ad}" aktif ortam olarak seçildi.`, tone: 'ok' });
                      }}
                      className={`w-full py-2 rounded-lg text-sm font-bold transition-colors ${
                        selected
                          ? 'bg-white/10 text-emerald-300 cursor-default'
                          : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                      }`}
                    >
                      {selected ? 'Aktif Ortam' : 'Seç'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuy(arena.id, arena.ad, arena.fiyat)}
                      className={`w-full py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                        canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-black'
                          : 'bg-white/10 hover:bg-white/15 text-amber-200/80 border border-amber-300/30'
                      }`}
                    >
                      {canAfford ? `Satın Al (${arena.fiyat} Coin)` : `Yetersiz Bakiye (${arena.fiyat} Coin)`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
