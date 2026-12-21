import { X } from 'lucide-react';
import type { GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const QUALITY_LEVELS: GraphicsQuality[] = ['Düşük', 'Orta', 'Yüksek', 'Ultra'];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const toggle = (key: 'ses_acik' | 'altyazi_acik' | 'sesli_replik' | 'iki_fark_sarti') => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  return (
    <div
      data-ui-interactive="true"
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(12, 16, 22, 0.62)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Oyun Ayarları"
    >
      <div
        className="w-full max-w-md rounded-2xl p-6"
        style={{
          background: 'rgba(30, 36, 44, 0.96)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/12">
          <h2 className="text-xl font-bold text-white">Ayarlar</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Graphics Quality */}
          <div>
            <span className="block text-sm font-medium text-white/85 mb-2">Grafik Kalitesi</span>
            <div className="grid grid-cols-4 gap-2">
              {QUALITY_LEVELS.map((q) => {
                const active = settings.grafik_kalitesi === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChange({ ...settings, grafik_kalitesi: q })}
                    aria-pressed={active}
                    className="py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                    style={{
                      background: active ? '#2563eb' : 'rgba(255,255,255,0.08)',
                      border: active
                        ? '1px solid rgba(147,197,253,0.85)'
                        : '1px solid rgba(255,255,255,0.16)',
                      color: active ? '#fff' : 'rgba(255,255,255,0.8)',
                    }}
                  >
                    {q}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggles */}
          {(
            [
              ['ses_acik', 'Ses Efektleri'],
              ['altyazi_acik', 'Sayı Sonrası Altyazılar'],
              ['sesli_replik', 'Türkçe Rakip Sesi'],
              ['iki_fark_sarti', '2 Fark Kuralı (Deuce)'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between cursor-pointer select-none py-1"
            >
              <span className="text-sm text-white/88">{label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={settings[key]}
                aria-label={label}
                onClick={() => toggle(key)}
                className="w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer"
                style={{
                  background: settings[key] ? '#2563eb' : 'rgba(255,255,255,0.2)',
                }}
              >
                <span
                  className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
                  style={{
                    transform: settings[key] ? 'translateX(20px)' : 'translateX(0)',
                  }}
                />
              </button>
            </label>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer hover:brightness-110"
          style={{
            background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
            border: '1px solid rgba(147, 197, 253, 0.8)',
          }}
        >
          Tamam
        </button>
      </div>
    </div>
  );
}
