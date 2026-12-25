import { useState } from 'react';
import { Download, Share, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'h-9 sm:h-10 px-3 rounded-lg bg-emerald-500/90 hover:bg-emerald-400 transition-colors text-xs sm:text-sm font-bold text-slate-950 cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5'
            : 'w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors'
        }
        title="Ana Ekrana Ekle"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Uygulamayı Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'h-9 sm:h-10 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-xs sm:text-sm font-bold text-emerald-200 cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5'
              : 'w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-100 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer'
          }
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>Ana Ekrana Ekle (iOS)</span>
        </button>

        {showIOSGuide && (
          <div
            data-ui-interactive="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="iPhone ve iPad Yükleme Rehberi"
          >
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-5 text-white shadow-2xl">
              <h3 className="text-base font-bold">Ana Ekrana Ekle (iOS Safari)</h3>
              <p className="mt-2 text-xs text-white/80 leading-relaxed">
                1. Safari araç çubuğundaki <strong>Paylaş</strong> simgesine dokun.
                <br />
                2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğini seç.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
              >
                Tamam
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-lg pointer-events-none"
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)', marginLeft: 'env(safe-area-inset-left, 0px)' }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Çevrimdışı Mod — Tek oyunculu &amp; antrenman aktif</span>
    </div>
  );
}
