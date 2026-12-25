import { useState } from 'react';
import { Check, Coins, Home, Layers, Shield, X } from 'lucide-react';
import {
  EQUIPMENT_CONFIG,
  type BladeId,
  type EquipmentStorageState,
  type RubberId,
} from '../game/equipmentConfig';
import {
  DECORATION_ITEMS,
  type DecorationId,
  type DecorationStorageState,
} from '../game/decorations';

interface EquipmentShopOverlayProps {
  coins: number;
  equipment: EquipmentStorageState;
  decorations: DecorationStorageState;
  initialTab?: 'blades' | 'rubbers' | 'decorations';
  onBuyOrEquipBlade: (id: BladeId) => { ok: boolean; reason?: string };
  onBuyOrEquipRubber: (id: RubberId) => { ok: boolean; reason?: string };
  onBuyOrToggleDecoration: (id: DecorationId) => { ok: boolean; reason?: string };
  onClose: () => void;
}

export function EquipmentShopOverlay({
  coins,
  equipment,
  decorations,
  initialTab = 'blades',
  onBuyOrEquipBlade,
  onBuyOrEquipRubber,
  onBuyOrToggleDecoration,
  onClose,
}: EquipmentShopOverlayProps) {
  const [tab, setTab] = useState<'blades' | 'rubbers' | 'decorations'>(initialTab);
  const [error, setError] = useState<string | null>(null);

  const handleAction = (res: { ok: boolean; reason?: string }) => {
    setError(res.ok ? null : res.reason ?? 'İşlem tamamlanamadı.');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      data-ui-interactive="true"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl p-5 sm:p-6 text-white shadow-2xl border border-white/15"
        style={{ background: 'linear-gradient(180deg, rgba(24,30,40,0.97) 0%, rgba(14,18,25,0.99) 100%)' }}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/12 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold">Komidin Ekipman &amp; Ev Dekorasyonu</h2>
            <p className="text-xs text-white/65">
              Seçili raketin rengi ve fizik değerleri maçlarda otomatik uygulanır.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold text-sm inline-flex items-center gap-1.5 tabular-nums">
              <Coins className="w-4 h-4 text-amber-300" />
              <span>{coins}</span>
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
        </div>

        <div className="mt-3 flex gap-2 shrink-0">
          {[
            { id: 'blades', label: 'Tahtalar (Raket)', icon: Shield },
            { id: 'rubbers', label: 'Lastikler', icon: Layers },
            { id: 'decorations', label: 'Ev Dekorasyonu', icon: Home },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setError(null);
                setTab(id as typeof tab);
              }}
              className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-white/8 text-white/80 hover:bg-white/14'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200 shrink-0">
            {error}
          </div>
        )}

        <div className="mt-4 overflow-y-auto pr-1 space-y-2.5 flex-1">
          {tab === 'blades' &&
            EQUIPMENT_CONFIG.blades.map((b) => {
              const owned = equipment.ownedBlades.includes(b.id);
              const equipped = equipment.equippedBlade === b.id;
              return (
                <div
                  key={b.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    equipped
                      ? 'bg-sky-500/15 border-sky-400/60'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: `#${b.woodHex.toString(16).padStart(6, '0')}` }}
                      />
                      <span className="font-bold text-sm">{b.name}</span>
                      {equipped && (
                        <span className="px-2 py-0.5 rounded bg-sky-500/30 text-sky-200 text-[10px] font-bold">
                          KUŞANILDI
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-white/70">{b.desc}</p>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-white/80 tabular-nums">
                      <span>Hız: ×{b.speedMult.toFixed(2)}</span>
                      <span>Falso: ×{b.spinMult.toFixed(2)}</span>
                      <span>Kontrol: ×{b.controlMult.toFixed(2)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAction(onBuyOrEquipBlade(b.id))}
                    className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                      equipped
                        ? 'bg-emerald-600/40 text-emerald-200 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 hover:bg-white/25 text-white'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Aktif
                      </>
                    ) : owned ? (
                      'Kuşan'
                    ) : (
                      `${b.price} Coin`
                    )}
                  </button>
                </div>
              );
            })}

          {tab === 'rubbers' &&
            EQUIPMENT_CONFIG.rubbers.map((r) => {
              const owned = equipment.ownedRubbers.includes(r.id);
              const equipped = equipment.equippedRubber === r.id;
              return (
                <div
                  key={r.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    equipped
                      ? 'bg-rose-500/15 border-rose-400/60'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: `#${r.rubberHex.toString(16).padStart(6, '0')}` }}
                      />
                      <span className="font-bold text-sm">{r.name}</span>
                      {equipped && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/30 text-rose-200 text-[10px] font-bold">
                          KUŞANILDI
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-white/70">{r.desc}</p>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-white/80 tabular-nums">
                      <span>Hız: ×{r.speedMult.toFixed(2)}</span>
                      <span>Falso: ×{r.spinMult.toFixed(2)}</span>
                      <span>Magnus: ×{r.magnusMult.toFixed(2)}</span>
                      <span>Kontrol: ×{r.controlMult.toFixed(2)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAction(onBuyOrEquipRubber(r.id))}
                    className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                      equipped
                        ? 'bg-emerald-600/40 text-emerald-200 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 hover:bg-white/25 text-white'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Aktif
                      </>
                    ) : owned ? (
                      'Kuşan'
                    ) : (
                      `${r.price} Coin`
                    )}
                  </button>
                </div>
              );
            })}

          {tab === 'decorations' &&
            DECORATION_ITEMS.map((d) => {
              const owned = decorations.ownedIds.includes(d.id);
              const active =
                d.kind === 'rug'
                  ? decorations.rugStyle === d.rugStyle
                  : decorations.enabledIds.includes(d.id);
              return (
                <div
                  key={d.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400/60'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{d.name}</span>
                      {active && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-200 text-[10px] font-bold">
                          SALONDA
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-white/70">{d.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAction(onBuyOrToggleDecoration(d.id))}
                    className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white/15 hover:bg-white/25 text-white'
                        : owned
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    {active ? 'Gizle / Kaldır' : owned ? 'Salonda Göster' : `${d.price} Coin`}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
