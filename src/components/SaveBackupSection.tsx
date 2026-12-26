import { useRef, useState } from 'react';
import { Check, Copy, Download, ShieldAlert, Upload } from 'lucide-react';
import {
  applyImportedSave,
  downloadSaveFile,
  exportSaveCode,
  MAX_SAVE_BYTES,
  validateAndParseSave,
  type SavePreviewSummary,
  type SpinRoomSaveBundle,
} from '../game/saveExport';

interface SaveBackupSectionProps {
  compact?: boolean;
  onImported?: () => void;
}

export function SaveBackupSection({ compact = false, onImported }: SaveBackupSectionProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, setPending] = useState<{
    bundle: SpinRoomSaveBundle;
    summary: SavePreviewSummary;
  } | null>(null);

  const handleCopyCode = async () => {
    setFeedback(null);
    try {
      const code = exportSaveCode();
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        setFeedback({ kind: 'ok', text: 'Kayıt kodu panoya kopyalandı.' });
        window.setTimeout(() => setCopied(false), 1800);
      } else {
        setImportText(code);
        setFeedback({
          kind: 'ok',
          text: 'Pano kullanılamıyor; kayıt kodu aşağıdaki kutuya yerleştirildi.',
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Kayıt kodu kopyalanamadı.' });
    }
  };

  const handleDownloadJson = () => {
    setFeedback(null);
    try {
      const filename = downloadSaveFile();
      setFeedback({ kind: 'ok', text: `${filename} indirildi.` });
    } catch {
      setFeedback({ kind: 'err', text: 'Yedek dosyası oluşturulamadı.' });
    }
  };

  const handleValidateInput = (raw: string) => {
    setFeedback(null);
    setPending(null);
    const res = validateAndParseSave(raw);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.error });
      return;
    }
    setPending({ bundle: res.bundle, summary: res.summary });
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setFeedback(null);
    setPending(null);
    if (file.size > MAX_SAVE_BYTES) {
      setFeedback({ kind: 'err', text: 'Seçilen dosya çok büyük (en fazla 256 KB).' });
      return;
    }
    try {
      const text = await file.text();
      setImportText(text);
      handleValidateInput(text);
    } catch {
      setFeedback({ kind: 'err', text: 'Dosya okunamadı.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleConfirmOverwrite = () => {
    if (!pending) return;
    const written = applyImportedSave(pending.bundle);
    setPending(null);
    setImportText('');
    setFeedback({
      kind: 'ok',
      text: `Kayıt başarıyla geri yüklendi (${written.length} bölüm güncellendi).`,
    });
    onImported?.();
  };

  return (
    <div
      className={`${compact ? 'p-3 rounded-2xl' : 'p-4 rounded-xl'} bg-white/5 border border-white/12 space-y-2.5`}
    >
      <div className="space-y-0.5">
        <div className="text-xs font-bold text-white/90">
          Kayıt Yedeği (Dışa / İçe Aktar)
        </div>
        <p className="text-[11px] text-white/55 leading-snug">
          İlerlemeni cihazlar arasında taşı. Sunucu ELO puanı ve tarayıcı içi Anı Duvarı fotoğrafları bu yedeğe dahil edilmez.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopyCode}
          className="py-2 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-100 cursor-pointer transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadJson}
          className="py-2 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>.json İndir</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <textarea
          value={importText}
          onChange={(e) => {
            setImportText(e.target.value);
            if (pending) setPending(null);
          }}
          rows={2}
          placeholder="SPINROOM1... kodunu veya .json içeriğini buraya yapıştır"
          className="w-full rounded-lg bg-black/35 border border-white/15 px-2.5 py-2 text-[11px] text-white/90 placeholder:text-white/35 focus:outline-none focus:border-sky-400/60 font-mono resize-none"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleValidateInput(importText)}
            className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/18 border border-white/20 text-white/90 cursor-pointer transition-colors"
          >
            Doğrula ve Önizle
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/18 border border-white/20 text-white/90 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>.json Yükle</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json,.txt"
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
          />
        </div>
      </div>

      {pending && (
        <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-400/40 space-y-2">
          <div className="flex items-start gap-1.5 text-[11px] text-amber-100">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Yedek doğrulandı — mevcut kaydın üzerine yazılacak</div>
              <div className="text-amber-100/80">
                {pending.summary.keyCount} bölüm
                {pending.summary.coins !== null ? ` · ${pending.summary.coins} coin` : ''}
                {pending.summary.wins !== null ? ` · ${pending.summary.wins} galibiyet` : ''}
                {pending.summary.trophies !== null ? ` · ${pending.summary.trophies} kupa` : ''}
                {pending.summary.trickShotStars !== null
                  ? ` · ${pending.summary.trickShotStars}★`
                  : ''}
              </div>
              <div className="text-[10px] text-amber-100/60">
                Tarih: {new Date(pending.summary.exportedAt).toLocaleString('tr-TR')}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleConfirmOverwrite}
              className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer transition-colors"
            >
              Üzerine Yaz ve Yükle
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer transition-colors"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
            feedback.kind === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
