import { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react';
import {
  MEMORY_WALL_SLOT_COUNT,
  type MemoryFrameRecord,
  type MemoryWallSlot,
} from '../game/memoryWallStore';

interface MemoryFrameModalProps {
  initialSlot: MemoryWallSlot;
  frames: Record<MemoryWallSlot, MemoryFrameRecord | null>;
  warning: string | null;
  onSelectSlot: (slot: MemoryWallSlot) => void;
  onUploadFile: (slot: MemoryWallSlot, file: File) => Promise<void>;
  onClearSlot: (slot: MemoryWallSlot) => Promise<void>;
  onOpenPhotoMode: () => void;
  onClose: () => void;
}

export function MemoryFrameModal({
  initialSlot,
  frames,
  warning,
  onSelectSlot,
  onUploadFile,
  onClearSlot,
  onOpenPhotoMode,
  onClose,
}: MemoryFrameModalProps) {
  const [slot, setSlot] = useState<MemoryWallSlot>(initialSlot);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeFrame = frames[slot];

  const handleSlotChange = (next: MemoryWallSlot) => {
    setSlot(next);
    onSelectSlot(next);
  };

  const handleFilePicked = async (file: File | null) => {
    if (!file) return;
    setLocalError(null);
    if (!file.type.startsWith('image/')) {
      setLocalError('Lütfen yalnızca görsel dosyası seçin.');
      return;
    }
    setBusy(true);
    try {
      await onUploadFile(slot, file);
    } catch {
      setLocalError('Görsel işlenemedi; başka bir fotoğraf deneyin.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleClear = async () => {
    if (!activeFrame || busy) return;
    setBusy(true);
    setLocalError(null);
    try {
      await onClearSlot(slot);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm select-none"
      data-ui-interactive="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-slate-950/95 border border-white/15 text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div>
            <h2 className="text-sm sm:text-base font-black text-amber-300">
              Anı Duvarı · Çerçeve #{slot + 1}
            </h2>
            <p className="text-[11px] text-white/60">
              Salon duvarındaki 4 çerçeveden birini incele veya güncelle
            </p>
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

        <div className="p-4 space-y-3">
          {/* 4-slot gallery switcher */}
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: MEMORY_WALL_SLOT_COUNT }, (_, idx) => {
              const s = idx as MemoryWallSlot;
              const filled = Boolean(frames[s]);
              const selected = s === slot;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSlotChange(s)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-white/5 text-white/80 border-white/12 hover:bg-white/10'
                  }`}
                >
                  #{s + 1} {filled ? '●' : '○'}
                </button>
              );
            })}
          </div>

          {/* Framed preview */}
          <div className="aspect-[4/3] w-full rounded-xl bg-slate-900/90 border-4 border-amber-900/70 overflow-hidden flex items-center justify-center relative">
            {activeFrame ? (
              <img
                src={activeFrame.dataUrl}
                alt={activeFrame.caption}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center px-6 space-y-1.5">
                <p className="text-xs font-bold text-white/75">Bu çerçeve şu an boş</p>
                <p className="text-[11px] text-white/50">
                  Fotoğraf Modu&apos;nda (P) Boğaz manzaralı bir kare çekip doğrudan duvara asabilir ya da cihazından görsel yükleyebilirsin.
                </p>
              </div>
            )}
          </div>

          {activeFrame && (
            <div className="flex items-center justify-between text-[11px] text-white/60 px-1">
              <span className="truncate font-semibold text-white/80">{activeFrame.caption}</span>
              <span>{new Date(activeFrame.savedAt).toLocaleDateString('tr-TR')}</span>
            </div>
          )}

          {(warning || localError) && (
            <div className="px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/35 text-[11px] text-amber-100">
              {localError ?? warning}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="flex-1 min-w-[160px] py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>{busy ? 'İşleniyor...' : 'Bilgisayardan Fotoğraf Yükle'}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleFilePicked(e.target.files?.[0] ?? null)}
            />

            <button
              type="button"
              onClick={onOpenPhotoMode}
              className="py-2 px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Fotoğraf Modu (P)</span>
            </button>

            {activeFrame && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClear()}
                aria-label="Çerçeveyi Boşalt"
                className="py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Boşalt</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
