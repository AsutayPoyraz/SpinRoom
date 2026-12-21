import { racketStats } from '../game/equipment';
import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Glasses,
  RotateCcw,
  RotateCw,
  Shirt,
  Smile,
  User,
} from 'lucide-react';
import { CHARACTER_OPTIONS } from '../game/data';
import type { CharacterData, EditorTab } from '../game/types';

interface CharacterEditorOverlayProps {
  data: CharacterData;
  onChange: (next: CharacterData) => void;
  onReset: () => void;
  onSaveAndReturn: () => void;
  onCancelReturn: () => void;
  onRotate: (deltaRad: number) => void;
}

const TABS: Array<{ id: EditorTab; label: string }> = [
  { id: 'sac', label: 'SAÇ' },
  { id: 'yuz', label: 'YÜZ' },
  { id: 'goz', label: 'GÖZ' },
  { id: 'kiyafet', label: 'KIYAFET' },
  { id: 'aksesuar', label: 'AKSESUAR' },
  { id: 'raket', label: 'RAKET' },
];

function TabIcon({ id, active }: { id: EditorTab; active: boolean }) {
  const cls = `w-5 h-5 ${active ? 'text-sky-300' : 'text-white/75'}`;
  switch (id) {
    case 'sac':
      return <User className={cls} />;
    case 'yuz':
      return <Smile className={cls} />;
    case 'goz':
      return <Eye className={cls} />;
    case 'kiyafet':
      return <Shirt className={cls} />;
    case 'aksesuar':
      return <Glasses className={cls} />;
    case 'raket':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.9">
          <ellipse cx="14" cy="9" rx="6" ry="7" transform="rotate(28 14 9)" />
          <path d="M9.5 14.5 4.5 19.5" strokeLinecap="round" strokeWidth="2.4" />
        </svg>
      );
  }
}

function cycleIndex(current: number, delta: number, length: number): number {
  return (current + delta + length) % length;
}

export function CharacterEditorOverlay({
  data,
  onChange,
  onReset,
  onSaveAndReturn,
  onCancelReturn,
  onRotate,
}: CharacterEditorOverlayProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('kiyafet');

  const update = <K extends keyof CharacterData>(key: K, val: CharacterData[K]) => {
    onChange({ ...data, [key]: val });
  };

  const renderSelector = (label: string, valueText: string, onPrev: () => void, onNext: () => void) => (
    <div className="flex items-center justify-between gap-2 sm:gap-3 py-1.5">
      <span className="text-xs sm:text-sm text-white/78 shrink-0">{label}</span>
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial sm:min-w-[205px] justify-end sm:justify-between">
        <button
          type="button"
          onClick={onPrev}
          aria-label={`${label} önceki`}
          className="p-1 text-white/70 hover:text-white cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs sm:text-sm font-semibold text-white text-center truncate">
          {valueText}
        </span>
        <button
          type="button"
          onClick={onNext}
          aria-label={`${label} sonraki`}
          className="p-1 text-white/70 hover:text-white cursor-pointer shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const renderSwatches = (
    label: string,
    colors: string[],
    selected: string,
    onPick: (hex: string) => void,
  ) => (
    <div className="flex items-center justify-between gap-2 sm:gap-3 py-1.5">
      <span className="text-xs sm:text-sm text-white/78 shrink-0">{label}</span>
      <div className="flex items-center flex-wrap gap-2 min-w-0 sm:min-w-[205px] justify-end sm:justify-start">
        {colors.map((hex) => {
          const isSel = selected.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${label} ${hex}`}
              aria-pressed={isSel}
              onClick={() => onPick(hex)}
              className="w-7 h-7 rounded-full transition-transform hover:scale-110 cursor-pointer"
              style={{
                backgroundColor: hex,
                border: isSel ? '2px solid #ffffff' : '1.5px solid rgba(255,255,255,0.28)',
                boxShadow: isSel ? '0 0 0 2px rgba(96, 178, 255, 0.85)' : 'none',
              }}
            />
          );
        })}
      </div>
    </div>
  );

  const renderSlider = (label: string, value: number, onSlide: (v: number) => void) => (
    <div className="flex items-center justify-between gap-2 sm:gap-3 py-1.5">
      <span className="text-xs sm:text-sm text-white/78 w-[108px] sm:w-[124px] shrink-0">{label}</span>
      <div className="flex-1 flex items-center gap-2 sm:gap-3 min-w-0">
        <input
          type="range"
          min={0}
          max={100}
          value={value}
          onChange={(e) => onSlide(Number(e.target.value))}
          aria-label={label}
          className="tt-slider"
        />
        <span className="text-xs sm:text-sm font-medium text-white/90 tabular-nums w-9 sm:w-10 text-right shrink-0">
          {value}%
        </span>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col sm:flex-row items-stretch justify-between p-2.5 sm:p-7 gap-2 sm:gap-4">
      {/* Top (mobile) / Left (desktop) Region: Open 3D Character Viewport + Turntable Controls */}
      <div className="relative flex-1 min-h-[36vh] sm:min-h-0 flex flex-col justify-end pointer-events-none">
        {/* Quick Rotate buttons */}
        <div className="flex items-center justify-between sm:justify-center sm:gap-64 mb-2 sm:mb-16 sm:mr-44 px-1 pointer-events-auto">
          <button
            type="button"
            onClick={() => onRotate(-0.5)}
            aria-label="Sola döndür"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/25 text-white/90 hover:text-white text-xs font-medium cursor-pointer"
          >
            <span className="opacity-70">[</span>
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="opacity-70">]</span>
          </button>
          <button
            type="button"
            onClick={() => onRotate(0.5)}
            aria-label="Sağa döndür"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/25 text-white/90 hover:text-white text-xs font-medium cursor-pointer"
          >
            <span className="opacity-70">[</span>
            <RotateCw className="w-3.5 h-3.5" />
            <span className="opacity-70">]</span>
          </button>
        </div>

        <div className="hidden sm:flex relative items-center justify-between pb-0.5 pr-6">
          <span
            className="text-xs font-medium text-white/90 tracking-wide"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.75)' }}
          >
            [ A / D ] Döndür &nbsp;|&nbsp; [ Fare Sol Klik ] Sürükle
          </span>
          <span
            className="hidden sm:block absolute left-1/2 -translate-x-[calc(50%+88px)] text-sm font-medium text-white/95"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.75)' }}
          >
            Döndürmek için sürükle
          </span>
        </div>
      </div>

      {/* Bottom (mobile) / Right (desktop) Panel: Dark Translucent Customization Drawer */}
      <aside
        data-ui-interactive="true"
        className="w-full sm:w-[390px] md:w-[445px] max-h-[56vh] sm:max-h-full sm:h-full rounded-2xl flex flex-col overflow-hidden pointer-events-auto shrink-0"
        style={{
          background: 'linear-gradient(180deg, rgba(42, 48, 56, 0.90) 0%, rgba(30, 34, 42, 0.93) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          boxShadow: '0 22px 48px rgba(0, 0, 0, 0.45)',
        }}
        aria-label="Karakter Düzenleme Paneli"
      >
        {/* Top Header */}
        <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-2.5 sm:pb-3">
          <button
            type="button"
            onClick={onCancelReturn}
            className="text-xs sm:text-sm font-medium text-white/80 hover:text-white cursor-pointer"
          >
            [ Esc ] Geri
          </button>
          <div className="mt-2 sm:mt-3 flex items-center gap-2.5">
            <User className="w-5 h-5 sm:w-6 sm:h-6 text-white/90" />
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-wide text-white uppercase">
              KARAKTER DÜZENLE
            </h1>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-white/68">Oyuncunu Özelleştir</p>
        </div>

        {/* 6 Category Tabs */}
        <div
          className="grid grid-cols-6 px-2 sm:px-4 border-b border-white/14"
          role="tablist"
          aria-label="Özelleştirme sekmeleri"
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className="flex flex-col items-center gap-1 pt-2 pb-2.5 border-b-2 transition-colors cursor-pointer"
                style={{
                  borderBottomColor: active ? '#38bdf8' : 'transparent',
                }}
              >
                <TabIcon id={t.id} active={active} />
                <span
                  className={`text-[9.5px] sm:text-[11px] font-bold tracking-normal sm:tracking-wide truncate max-w-full px-0.5 ${
                    active ? 'text-sky-200' : 'text-white/70'
                  }`}
                >
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Controls List (All key controls always accessible matching Reference 4!) */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 sm:py-4 space-y-1">
          {(activeTab === 'sac' || activeTab === 'kiyafet') && (
            <>
              {renderSelector(
                'Saç Stili',
                CHARACTER_OPTIONS.sac_stilleri[data.sac_stili],
                () => update('sac_stili', cycleIndex(data.sac_stili, -1, CHARACTER_OPTIONS.sac_stilleri.length)),
                () => update('sac_stili', cycleIndex(data.sac_stili, 1, CHARACTER_OPTIONS.sac_stilleri.length)),
              )}
              {renderSwatches(
                'Saç Rengi',
                CHARACTER_OPTIONS.sac_renkleri,
                data.sac_rengi,
                (c) => update('sac_rengi', c),
              )}
            </>
          )}

          {(activeTab === 'yuz' || activeTab === 'kiyafet') && (
            <>
              {renderSelector(
                'Yüz / Sakal',
                CHARACTER_OPTIONS.sakal_stilleri[data.sakal_stili],
                () => update('sakal_stili', cycleIndex(data.sakal_stili, -1, CHARACTER_OPTIONS.sakal_stilleri.length)),
                () => update('sakal_stili', cycleIndex(data.sakal_stili, 1, CHARACTER_OPTIONS.sakal_stilleri.length)),
              )}
              {activeTab === 'yuz' &&
                renderSelector(
                  'Yüz Şekli',
                  CHARACTER_OPTIONS.yuz_sekilleri[data.yuz_sekli],
                  () => update('yuz_sekli', cycleIndex(data.yuz_sekli, -1, CHARACTER_OPTIONS.yuz_sekilleri.length)),
                  () => update('yuz_sekli', cycleIndex(data.yuz_sekli, 1, CHARACTER_OPTIONS.yuz_sekilleri.length)),
                )}
              {renderSwatches(
                'Ten Rengi',
                CHARACTER_OPTIONS.ten_renkleri,
                data.ten_rengi,
                (c) => update('ten_rengi', c),
              )}
            </>
          )}

          {(activeTab === 'goz' || activeTab === 'kiyafet') && (
            <>
              {renderSwatches(
                'Göz Rengi',
                CHARACTER_OPTIONS.goz_renkleri,
                data.goz_rengi,
                (c) => update('goz_rengi', c),
              )}
              {activeTab === 'goz' &&
                renderSlider('Göz Büyüklüğü', data.goz_buyuklugu, (v) =>
                  update('goz_buyuklugu', v),
                )}
            </>
          )}

          {activeTab === 'kiyafet' && (
            <>
              {renderSelector(
                'Kıyafet',
                CHARACTER_OPTIONS.kiyafet_stilleri[data.kiyafet_stili],
                () =>
                  update(
                    'kiyafet_stili',
                    cycleIndex(data.kiyafet_stili, -1, CHARACTER_OPTIONS.kiyafet_stilleri.length),
                  ),
                () =>
                  update(
                    'kiyafet_stili',
                    cycleIndex(data.kiyafet_stili, 1, CHARACTER_OPTIONS.kiyafet_stilleri.length),
                  ),
              )}
              {renderSwatches(
                'Kıyafet Rengi',
                CHARACTER_OPTIONS.kiyafet_renkleri,
                data.kiyafet_rengi,
                (c) => update('kiyafet_rengi', c),
              )}
            </>
          )}

          {(activeTab === 'aksesuar' || activeTab === 'kiyafet') && (
            renderSelector(
              'Aksesuar',
              CHARACTER_OPTIONS.aksesuar_stilleri[data.aksesuar_stili],
              () =>
                update(
                  'aksesuar_stili',
                  cycleIndex(data.aksesuar_stili, -1, CHARACTER_OPTIONS.aksesuar_stilleri.length),
                ),
              () =>
                update(
                  'aksesuar_stili',
                  cycleIndex(data.aksesuar_stili, 1, CHARACTER_OPTIONS.aksesuar_stilleri.length),
                ),
            )
          )}

          {(activeTab === 'raket' || activeTab === 'kiyafet') && (
            renderSelector(
              'Raket',
              `${CHARACTER_OPTIONS.raket_stilleri[data.raket_stili]} · hız ${Math.round(racketStats(data.raket_stili).speed * 100)} spin ${Math.round(racketStats(data.raket_stili).spin * 100)} kontrol ${Math.round(racketStats(data.raket_stili).control * 100)}`,
              () =>
                update(
                  'raket_stili',
                  cycleIndex(data.raket_stili, -1, CHARACTER_OPTIONS.raket_stilleri.length),
                ),
              () =>
                update(
                  'raket_stili',
                  cycleIndex(data.raket_stili, 1, CHARACTER_OPTIONS.raket_stilleri.length),
                ),
            )
          )}

          <div className="pt-2 border-t border-white/10 space-y-1">
            {(activeTab === 'sac' || activeTab === 'kiyafet') &&
              renderSlider('Saç Uzunluğu', data.sac_uzunlugu, (v) => update('sac_uzunlugu', v))}
            {(activeTab === 'yuz' || activeTab === 'kiyafet') &&
              renderSlider('Sakal Yoğunluğu', data.sakal_yogunlugu, (v) =>
                update('sakal_yogunlugu', v),
              )}
            {(activeTab === 'aksesuar' || activeTab === 'kiyafet') &&
              renderSlider('Gözlük Stili', data.gozluk_stili, (v) => update('gozluk_stili', v))}
          </div>
        </div>

        {/* Bottom Buttons */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 flex items-center gap-2.5 sm:gap-3 border-t border-white/12">
          <button
            type="button"
            onClick={onReset}
            className="flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold text-white/90 cursor-pointer hover:bg-white/12 transition-colors"
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
            }}
          >
            Varsayılana Sıfırla
          </button>
          <button
            type="button"
            onClick={onSaveAndReturn}
            className="flex-1 py-2.5 px-4 rounded-xl text-sm font-bold text-white cursor-pointer hover:brightness-110 transition-all"
            style={{
              background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
              border: '1px solid rgba(147, 197, 253, 0.85)',
              boxShadow: '0 0 18px rgba(59, 130, 246, 0.38)',
            }}
          >
            [ Enter ] Kaydet ve Dön
          </button>
        </div>
      </aside>
    </div>
  );
}
