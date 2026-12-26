import { useState } from 'react';
import { Check, Coins, Home, Layers, Palette, Shield, X } from 'lucide-react';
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
import {
  RUBBER_COLOR_OPTIONS,
  TABLE_RIM_PRESETS,
  type CustomDesignState,
  type TableEmblemId,
} from '../game/customDesign';

interface EquipmentShopOverlayProps {
  coins: number;
  equipment: EquipmentStorageState;
  decorations: DecorationStorageState;
  customDesign?: CustomDesignState;
  initialTab?: 'blades' | 'rubbers' | 'decorations' | 'custom';
  onBuyOrEquipBlade: (id: BladeId) => { ok: boolean; reason?: string };
  onBuyOrEquipRubber: (id: RubberId) => { ok: boolean; reason?: string };
  onBuyOrToggleDecoration: (id: DecorationId) => { ok: boolean; reason?: string };
  onChangeCustomDesign?: (next: CustomDesignState) => void;
  onClose: () => void;
}

export function EquipmentShopOverlay({
  coins,
  equipment,
  decorations,
  customDesign,
  initialTab = 'blades',
  onBuyOrEquipBlade,
  onBuyOrEquipRubber,
  onBuyOrToggleDecoration,
  onChangeCustomDesign,
  onClose,
}: EquipmentShopOverlayProps) {
  const [tab, setTab] = useState<'blades' | 'rubbers' | 'decorations' | 'custom'>(initialTab);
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

        <div className="mt-3 flex flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2 shrink-0">
          {[
            { id: 'blades', label: 'Tahtalar', icon: Shield },
            { id: 'rubbers', label: 'Lastikler', icon: Layers },
            { id: 'decorations', label: 'Dekorasyon', icon: Home },
            ...(customDesign && onChangeCustomDesign
              ? [{ id: 'custom', label: 'Özel Tasarım', icon: Palette }]
              : []),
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

          {tab === 'custom' && customDesign && onChangeCustomDesign && (
            <div className="space-y-4">
              {/* Live compact preview strip */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/12 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-14 h-14 rounded-full border-4 flex items-center justify-center text-[10px] font-black shadow-lg shrink-0"
                    style={{
                      backgroundColor:
                        RUBBER_COLOR_OPTIONS.find((r) => r.id === customDesign.rubberColorId)?.css ??
                        '#b92624',
                      borderColor: customDesign.edgeTapeColor,
                      color: customDesign.edgeTapeTextColor,
                    }}
                  >
                    {(customDesign.edgeTapeText || 'SR').slice(0, 6)}
                  </div>
                  <div>
                    <div className="text-sm font-bold">Canlı Atölye Önizleme</div>
                    <div
                      className="mt-1 inline-block px-2.5 py-0.5 rounded text-xs font-black tracking-wider border border-white/15"
                      style={{
                        backgroundColor: customDesign.edgeTapeColor,
                        color: customDesign.edgeTapeTextColor,
                      }}
                    >
                      {customDesign.edgeTapeText || 'KENAR BANDI'}
                    </div>
                  </div>
                </div>
                <div
                  className="px-3 py-1.5 rounded-lg bg-[#0d2440] text-xs font-black tracking-widest border-2"
                  style={{
                    borderColor: customDesign.tableRimColor,
                    color: customDesign.tableRimColor,
                  }}
                >
                  {customDesign.tableEmblem === 'anchor'
                    ? '⚓ '
                    : customDesign.tableEmblem === 'star'
                      ? '★ '
                      : customDesign.tableEmblem === 'crown'
                        ? '♛ '
                        : ''}
                  {customDesign.tableMonogram || 'MASA'}
                </div>
              </div>

              {/* Edge tape text & colors */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Raket Kenar Bandı
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="block sm:col-span-1">
                    <span className="text-[11px] text-white/70">Yazı (maks. 14)</span>
                    <input
                      type="text"
                      maxLength={14}
                      value={customDesign.edgeTapeText}
                      onChange={(e) =>
                        onChangeCustomDesign({
                          ...customDesign,
                          edgeTapeText: e.target.value.slice(0, 14),
                        })
                      }
                      placeholder="SPINROOM"
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/15 text-xs font-bold uppercase text-white outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-white/70">Bant Rengi</span>
                    <input
                      type="color"
                      value={customDesign.edgeTapeColor}
                      onChange={(e) =>
                        onChangeCustomDesign({ ...customDesign, edgeTapeColor: e.target.value })
                      }
                      className="mt-1 w-full h-8 rounded-lg bg-black/40 border border-white/15 cursor-pointer"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-white/70">Yazı Rengi</span>
                    <input
                      type="color"
                      value={customDesign.edgeTapeTextColor}
                      onChange={(e) =>
                        onChangeCustomDesign({ ...customDesign, edgeTapeTextColor: e.target.value })
                      }
                      className="mt-1 w-full h-8 rounded-lg bg-black/40 border border-white/15 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Modern rubber color */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Modern Lastik Rengi (Kozmetik)
                </div>
                <div className="flex flex-wrap gap-2">
                  {RUBBER_COLOR_OPTIONS.map((opt) => {
                    const active = customDesign.rubberColorId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangeCustomDesign({ ...customDesign, rubberColorId: opt.id })
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                          active
                            ? 'bg-white/20 border-white text-white'
                            : 'bg-black/30 border-white/10 text-white/75 hover:bg-white/10'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: opt.css }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Host table rim color & corner monogram/emblem */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Masa Kenar &amp; Monogram (Oda Kurucusu)
                </div>
                <div className="flex flex-wrap gap-2">
                  {TABLE_RIM_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      onClick={() =>
                        onChangeCustomDesign({ ...customDesign, tableRimColor: p.hex })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                        customDesign.tableRimColor.toLowerCase() === p.hex.toLowerCase()
                          ? 'bg-white/20 border-white text-white'
                          : 'bg-black/30 border-white/10 text-white/75'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/40"
                        style={{ backgroundColor: p.hex }}
                      />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] text-white/70">Köşe Monogram (maks. 12)</span>
                    <input
                      type="text"
                      maxLength={12}
                      value={customDesign.tableMonogram}
                      onChange={(e) =>
                        onChangeCustomDesign({
                          ...customDesign,
                          tableMonogram: e.target.value.slice(0, 12),
                        })
                      }
                      placeholder="YALI"
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/15 text-xs font-bold uppercase text-white outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </label>
                  <div>
                    <span className="text-[11px] text-white/70 block mb-1">Amblem</span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'none', label: 'Yok' },
                          { id: 'anchor', label: '⚓ Çapa' },
                          { id: 'star', label: '★ Yıldız' },
                          { id: 'crown', label: '♛ Taç' },
                        ] as { id: TableEmblemId; label: string }[]
                      ).map((em) => (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() =>
                            onChangeCustomDesign({ ...customDesign, tableEmblem: em.id })
                          }
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                            customDesign.tableEmblem === em.id
                              ? 'bg-sky-500 text-slate-950 border-sky-300'
                              : 'bg-black/30 text-white/80 border-white/10'
                          }`}
                        >
                          {em.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
