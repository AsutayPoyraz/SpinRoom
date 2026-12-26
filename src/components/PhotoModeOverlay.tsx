import { useState } from 'react';
import { Camera, Check, Frame, SlidersHorizontal, X } from 'lucide-react';
import type { PhotoModeSettings } from '../game/photoMode';
import type { MemoryWallSlot } from '../game/memoryWallStore';

interface PhotoModeOverlayProps {
  settings: PhotoModeSettings;
  isOnlineSnapshot?: boolean;
  onChange: (next: PhotoModeSettings) => void;
  onCapture: () => Promise<boolean>;
  onPinToWall?: (slot: MemoryWallSlot) => Promise<{ ok: boolean; warning?: string }>;
  onClose: () => void;
}

const TIME_OPTIONS: { id: PhotoModeSettings['timePreview']; label: string }[] = [
  { id: 'keep', label: 'Mevcut' },
  { id: 'dawn', label: 'Şafak' },
  { id: 'day', label: 'Gündüz' },
  { id: 'sunset', label: 'Gün Batımı' },
  { id: 'night', label: 'Gece' },
];

export function PhotoModeOverlay({
  settings,
  isOnlineSnapshot = false,
  onChange,
  onCapture,
  onPinToWall,
  onClose,
}: PhotoModeOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [targetSlot, setTargetSlot] = useState<MemoryWallSlot>(0);
  const [pinning, setPinning] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<string | null>(null);

  const handleCapture = async () => {
    if (saving) return;
    setSaving(true);
    const ok = await onCapture();
    setSaving(false);
    if (ok) {
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 1800);
    }
  };

  const handlePin = async () => {
    if (!onPinToWall || pinning) return;
    setPinning(true);
    setPinFeedback(null);
    const res = await onPinToWall(targetSlot);
    setPinning(false);
    if (res.ok) {
      setPinFeedback(`Çerçeve #${targetSlot + 1}'e asıldı.`);
      window.setTimeout(() => setPinFeedback(null), 2400);
    } else if (res.warning) {
      setPinFeedback(res.warning);
    } else {
      setPinFeedback('Fotoğraf duvara asılamadı.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none select-none"
      data-ui-interactive="true"
    >
      {/* Subtle live CSS vignette preview matching exported PNG */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            settings.vignette > 0.01
              ? `radial-gradient(circle at center, transparent 42%, rgba(6,10,18,${Math.min(
                  0.68,
                  settings.vignette * 0.68,
                )}) 100%)`
              : undefined,
          backdropFilter: settings.bokeh ? 'blur(0.6px)' : undefined,
        }}
      />

      {/* Top minimal bar */}
      <div className="absolute top-3 inset-x-3 sm:top-5 sm:inset-x-5 flex items-center justify-between gap-2">
        <div className="px-3 py-1.5 rounded-xl bg-slate-950/75 border border-white/15 text-xs text-white/90 flex items-center gap-2">
          <Camera className="w-4 h-4 text-amber-300" />
          <span className="font-bold">Fotoğraf Modu</span>
          <span className="hidden sm:inline text-white/60">
            · WASD / Q-E: Hareket · Sürükle: Bak · Tekerlek: Zoom · P/Esc: Çık
          </span>
          {isOnlineSnapshot && (
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-bold">
              Yerel Kare
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="h-9 px-3 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{collapsed ? 'Ayarlar' : 'Gizle'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fotoğraf Modundan Çık"
            className="w-9 h-9 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom sleek postcard panel */}
      {!collapsed && (
        <div className="pointer-events-auto absolute bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-2xl rounded-2xl p-3.5 sm:p-4 bg-slate-950/85 border border-white/15 backdrop-blur-md text-white shadow-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TIME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange({ ...settings, timePreview: t.id })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  settings.timePreview === t.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-white/80 hover:bg-white/15'
                }`}
              >
                {t.label}
              </button>
            ))}
            <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/85 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.bokeh}
                onChange={(e) => onChange({ ...settings, bokeh: e.target.checked })}
                className="accent-amber-400 cursor-pointer"
              />
              <span>Yumuşak Bokeh</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
            <label className="block">
              <span className="text-white/70 flex justify-between">
                <span>Pozlama</span>
                <span className="tabular-nums">{settings.exposure.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0.65}
                max={1.45}
                step={0.02}
                value={settings.exposure}
                onChange={(e) => onChange({ ...settings, exposure: Number(e.target.value) })}
                className="w-full accent-amber-400 mt-1"
              />
            </label>
            <label className="block">
              <span className="text-white/70 flex justify-between">
                <span>Vinyet</span>
                <span className="tabular-nums">{Math.round(settings.vignette * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={settings.vignette}
                onChange={(e) => onChange({ ...settings, vignette: Number(e.target.value) })}
                className="w-full accent-amber-400 mt-1"
              />
            </label>
            <label className="block">
              <span className="text-white/70 flex justify-between">
                <span>Sıcaklık</span>
                <span className="tabular-nums">{settings.warmth > 0 ? '+' : ''}{Math.round(settings.warmth * 100)}</span>
              </span>
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.02}
                value={settings.warmth}
                onChange={(e) => onChange({ ...settings, warmth: Number(e.target.value) })}
                className="w-full accent-amber-400 mt-1"
              />
            </label>
            <label className="block">
              <span className="text-white/70 flex justify-between">
                <span>Zoom (FOV)</span>
                <span className="tabular-nums">{Math.round(settings.fov)}°</span>
              </span>
              <input
                type="range"
                min={28}
                max={72}
                step={1}
                value={settings.fov}
                onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
                className="w-full accent-amber-400 mt-1"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {onPinToWall && (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Anı Duvarı Çerçevesi"
                  value={targetSlot}
                  onChange={(e) => setTargetSlot(Number(e.target.value) as MemoryWallSlot)}
                  className="h-9 px-2.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  <option value={0} className="bg-slate-900">Çerçeve 1</option>
                  <option value={1} className="bg-slate-900">Çerçeve 2</option>
                  <option value={2} className="bg-slate-900">Çerçeve 3</option>
                  <option value={3} className="bg-slate-900">Çerçeve 4</option>
                </select>
                <button
                  type="button"
                  disabled={pinning}
                  onClick={() => void handlePin()}
                  className="h-9 px-3 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Frame className="w-4 h-4" />
                  <span>{pinning ? 'Asılıyor...' : 'Duvara As'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={handleCapture}
              className="ml-auto px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer shadow-lg"
            >
              {savedToast ? <Check className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              <span>{saving ? 'Kaydediliyor...' : savedToast ? 'Kartpostal İndirildi' : 'PNG Kartpostal İndir'}</span>
            </button>
          </div>

          {pinFeedback && (
            <div className="text-[11px] font-semibold text-sky-200 bg-sky-500/15 border border-sky-400/30 rounded-lg px-2.5 py-1.5">
              {pinFeedback}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
