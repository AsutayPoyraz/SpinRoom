import { TABLE_THEMES } from '../game/data';
import type { TableTheme } from '../game/types';
import { useRef, useState } from 'react';
import { Play, Sliders, Trash2, Upload, UserCheck, Volume2, X } from 'lucide-react';
import type { VoiceOptionInfo } from '../game/audio';
import { ROOM_LIGHTING_THEMES } from '../game/data';
import { ATMOSPHERE_PRESETS, ATMOSPHERE_TIME_MODES } from '../game/atmosphere';
import { PTT_KEY_OPTIONS } from '../game/voiceChat';
import { PWAInstallButton } from './PwaControls';
import { SaveBackupSection } from './SaveBackupSection';
import type {
  CharacterKey,
  CharacterRenderMode,
  CustomSfxKey,
  CustomVoiceMeta,
  GameSettings,
  GraphicsQuality,
  HitControlMode,
  OpponentProfile,
  RoomLightingTheme,
  RuleMode,
  SpeechMode,
} from '../game/types';

type SettingsTab = 'gorunum' | 'ses' | 'grafik';

interface SettingsModalProps {
  settings: GameSettings;
  opponent: OpponentProfile;
  voices: VoiceOptionInfo[];
  glbNames: Record<CharacterKey, string>;
  voiceClips: Record<'can' | 'deniz' | 'kerem', CustomVoiceMeta[]>;
  customSfxNames: Record<CustomSfxKey, string>;
  onChange: (next: GameSettings) => void;
  onTestVoice: () => 'custom' | 'folder' | 'tts' | 'subtitle_only' | 'none';
  onUploadVoices: (opponentId: 'can' | 'deniz' | 'kerem', files: FileList) => Promise<number>;
  onClearVoices: (opponentId: 'can' | 'deniz' | 'kerem') => Promise<void>;
  onPreviewClip: (opponentId: 'can' | 'deniz' | 'kerem', clipId: string) => Promise<boolean>;
  onUpdateClipSubtitle: (
    opponentId: 'can' | 'deniz' | 'kerem',
    clipId: string,
    subtitle: string,
  ) => Promise<void>;
  onDeleteClip: (opponentId: 'can' | 'deniz' | 'kerem', clipId: string) => Promise<void>;
  onUploadGlb: (key: CharacterKey, file: File) => Promise<boolean>;
  onClearGlb: (key: CharacterKey) => Promise<void>;
  onUploadSfx: (key: CustomSfxKey, file: File) => Promise<boolean>;
  onClearSfx: (key: CustomSfxKey) => Promise<void>;
  onSaveImported?: () => void;
  onStartTutorial?: () => void;
  onClose: () => void;
}

const QUALITY_LEVELS: GraphicsQuality[] = ['Düşük', 'Orta', 'Yüksek', 'Ultra', 'Otomatik'];

const RENDER_MODES: Array<{ id: CharacterRenderMode; label: string; hint: string }> = [
  { id: 'articulated_3d', label: 'Eklemli 3D Karakter', hint: 'Varsayılan · Tam eklem hiyerarşili 3D iskelet' },
  { id: 'glb', label: 'Özel 3D Model (.GLB)', hint: 'Mixamo / Blender rigged model' },
];

const SPEECH_MODES: Array<{ id: SpeechMode; label: string; hint: string }> = [
  { id: 'auto_tts', label: 'Yüklenen Ses + Yedek TTS', hint: 'Kayıt varsa onu, yoksa Türkçe sesi çal' },
  { id: 'uploaded_only', label: 'Sadece Yüklenen Ses + Altyazı', hint: 'TTS kapalı, yalnızca kendi kayıtlarınız' },
  { id: 'subtitle_only', label: 'Sessiz (Sadece Altyazı)', hint: 'Konuşma sesi tamamen kapalı' },
];

const HIT_MODES: Array<{ id: HitControlMode; label: string; hint: string }> = [
  { id: 'yardimli', label: 'Yardımlı (Varsayılan)', hint: 'Raket topa yakınsa otomatik karşılar; tıkla sert vur' },
  { id: 'manuel', label: 'Manuel Zamanlama', hint: 'Yalnızca Tık / Space / Vur zamanlamasıyla topa vur' },
];

const RULE_MODES: Array<{ id: RuleMode; label: string; hint: string }> = [
  { id: 'casual', label: 'Rahat Mod', hint: 'Hızlı kurallar, isteğe bağlı 2 fark ve serbest servis' },
  {
    id: 'official',
    label: 'Resmi Mod',
    hint: '2 sayıda servis değişimi, 10-10 uzatma + 2 fark, çapraz servis ve Let tekrarı',
  },
];

const LIGHTING_THEME_IDS: RoomLightingTheme[] = ['afternoon', 'sunset', 'night'];

const CHARACTER_LIST: Array<{ key: CharacterKey; label: string }> = [
  { key: 'can', label: 'Can (Kolay)' },
  { key: 'deniz', label: 'Deniz (Orta)' },
  { key: 'kerem', label: 'Kerem (Zor)' },
  { key: 'player', label: 'Oyuncu (Siz)' },
];

const SFX_LIST: Array<{ key: CustomSfxKey; label: string }> = [
  { key: 'paddle_hit', label: 'Raket Vuruşu' },
  { key: 'table_hit', label: 'Masa Sekmesi' },
  { key: 'net_hit', label: 'File Teması' },
  { key: 'floor_bounce', label: 'Zemin Sekmesi' },
];

export function SettingsModal({
  settings,
  opponent,
  voices,
  glbNames,
  voiceClips,
  customSfxNames,
  onChange,
  onTestVoice,
  onUploadVoices,
  onClearVoices,
  onPreviewClip,
  onUpdateClipSubtitle,
  onDeleteClip,
  onUploadGlb,
  onClearGlb,
  onSaveImported,
  onStartTutorial,
  onUploadSfx,
  onClearSfx,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('gorunum');
  const [voiceTarget, setVoiceTarget] = useState<'can' | 'deniz' | 'kerem'>(opponent.id);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [dragActive, setDragActive] = useState(false);

  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const sfxInputRef = useRef<HTMLInputElement | null>(null);
  const pendingGlbKey = useRef<CharacterKey>('deniz');
  const pendingSfxKey = useRef<CustomSfxKey>('paddle_hit');

  const toggle = (key: 'ses_acik' | 'altyazi_acik' | 'sesli_replik' | 'iki_fark_sarti') => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  const handleTest = () => {
    const mode = onTestVoice();
    if (mode === 'custom') {
      setStatusMsg(`${opponent.ad} için yüklediğiniz kayıt çalınıyor.`);
    } else if (mode === 'folder') {
      setStatusMsg(`${opponent.ad} klasöründeki ses kaydı çalınıyor.`);
    } else if (mode === 'tts') {
      setStatusMsg(`${opponent.ad} Türkçe konuşma sesiyle test ediliyor.`);
    } else if (mode === 'subtitle_only') {
      setStatusMsg('Konuşma modu "Sessiz" veya "Sadece Yüklenen Ses" durumunda.');
    } else {
      setStatusMsg('Tarayıcı konuşma sesi bu ortamda kullanılamıyor.');
    }
  };

  const handleVoiceFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const count = await onUploadVoices(voiceTarget, files);
    const label = CHARACTER_LIST.find((c) => c.key === voiceTarget)?.label ?? voiceTarget;
    if (count > 0) {
      setStatusMsg(`${label} için ${count} ses kaydı kaydedildi (IndexedDB).`);
    } else {
      setStatusMsg('Ses dosyası okunamadı veya depolamaya kaydedilemedi (.mp3 / .wav / .ogg).');
    }
  };

  const handleGlbPick = (key: CharacterKey) => {
    pendingGlbKey.current = key;
    glbInputRef.current?.click();
  };

  const handleSfxPick = (key: CustomSfxKey) => {
    pendingSfxKey.current = key;
    sfxInputRef.current?.click();
  };

  const clipsForTarget = voiceClips[voiceTarget] ?? [];

  return (
    <div
      data-ui-interactive="true"
      className="fixed inset-0 z-30 flex items-center justify-center px-4 pt-4 pb-20 sm:pb-24"
      style={{ background: 'rgba(10, 14, 20, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Oyun Ayarları"
    >
      {/* Hidden shared pickers */}
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const key = pendingGlbKey.current;
          const ok = await onUploadGlb(key, file);
          setStatusMsg(
            ok
              ? `${key.toUpperCase()} için 3D model kaydedildi: ${file.name}`
              : 'GLB modeli okunamadı veya kaydedilemedi. Geçerli bir .glb / .gltf seçin.',
          );
        }}
      />
      <input
        ref={sfxInputRef}
        type="file"
        accept="audio/wav,audio/mpeg,audio/ogg,.wav,.mp3,.ogg"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const key = pendingSfxKey.current;
          const ok = await onUploadSfx(key, file);
          setStatusMsg(
            ok
              ? `Ses efekti güncellendi: ${file.name}`
              : 'Ses efekti okunamadı veya depolamaya kaydedilemedi.',
          );
        }}
      />

      <div
        className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl overflow-hidden"
        style={{
          background: 'rgba(22, 28, 36, 0.98)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          boxShadow: '0 26px 56px rgba(0, 0, 0, 0.6)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/12">
          <h2 className="text-lg sm:text-xl font-bold text-white">Ayarlar</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Organized Tabs */}
        <div className="grid grid-cols-3 gap-1.5 px-6 pt-3 pb-2 border-b border-white/10">
          {(
            [
              { id: 'gorunum', label: 'Görünüm Modu', icon: UserCheck },
              { id: 'ses', label: 'Ses & Replikler', icon: Volume2 },
              { id: 'grafik', label: 'Grafik & Oynanış', icon: Sliders },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setStatusMsg('');
                }}
                aria-selected={active}
                className="flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                style={{
                  background: active ? '#2563eb' : 'rgba(255,255,255,0.06)',
                  border: active
                    ? '1px solid rgba(147,197,253,0.8)'
                    : '1px solid rgba(255,255,255,0.1)',
                  color: active ? '#fff' : 'rgba(255,255,255,0.78)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* ── TAB 1: GÖRÜNÜM MODU ── */}
          {tab === 'gorunum' && (
            <>
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-white/60">
                  Karakter Render Modu
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {RENDER_MODES.map((m) => {
                    const active = settings.karakter_modu === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChange({ ...settings, karakter_modu: m.id })}
                        aria-pressed={active}
                        className="text-left p-3 rounded-xl cursor-pointer transition-colors"
                        style={{
                          background: active ? 'rgba(37, 99, 235, 0.28)' : 'rgba(255,255,255,0.05)',
                          border: active
                            ? '1px solid rgba(96, 165, 250, 0.85)'
                            : '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        <div className="text-sm font-bold text-white leading-snug">{m.label}</div>
                        <div className="text-[11px] text-white/65 mt-0.5">{m.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean info note about true articulated 3D skeleton */}
              <div className="rounded-xl p-3.5 bg-white/5 border border-white/10 space-y-1">
                <div className="text-xs font-semibold text-white/90">
                  Gerçek Eklemli 3D Karakter Sistemi
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Tüm rakipler (Can, Deniz, Kerem) ve oyuncu karakteri, tam eklem hiyerarşisine
                  sahip gerçek 3D uzayda hacimli modeller olarak oluşturulur. Raket sağ el içindeki
                  bağlantı noktasına kilitlenir; portre görselleri yalnızca ana menü kartları ve
                  skor panelinde kullanılır.
                </p>
              </div>

              {/* Custom .GLB Model Upload Cards (IndexedDB Persistent) */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-white/60">
                  Özel 3D Model (.GLB Yükle · IndexedDB Kalıcı)
                </span>
                <div className="space-y-2">
                  {CHARACTER_LIST.map(({ key, label }) => {
                    const glbName = glbNames[key];
                    return (
                      <div
                        key={key}
                        className="rounded-xl px-3.5 py-2.5 bg-white/5 border border-white/12 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white">{label}</div>
                          <div className="text-[11px] text-white/60 truncate">
                            {glbName ? `Yüklü: ${glbName}` : 'Varsayılan Eklemli 3D'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleGlbPick(key)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-sky-100 bg-sky-500/20 hover:bg-sky-500/32 border border-sky-400/35 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            .GLB Yükle
                          </button>
                          {glbName && (
                            <button
                              type="button"
                              onClick={() => {
                                void onClearGlb(key);
                                setStatusMsg(`${label} .GLB modeli kaldırıldı.`);
                              }}
                              title={`Kaldır: ${glbName}`}
                              aria-label={`${label} .GLB kaldır`}
                              className="p-1.5 rounded-lg text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ── TAB 2: SES & REPLİKLER ── */}
          {tab === 'ses' && (
            <>
              {/* Master Volume, SFX Volume, Ambient/Lo-Fi Volume Sliders */}
              <div className="rounded-xl p-3.5 bg-white/5 border border-white/10 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Ana Ses Seviyesi</span>
                    <span className="tabular-nums text-white/75">
                      {settings.ses_acik ? `${settings.ses_seviyesi}%` : 'Sessiz'}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Ana Ses Seviyesi"
                    min={0}
                    max={100}
                    value={settings.ses_acik ? settings.ses_seviyesi : 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onChange({
                        ...settings,
                        ses_seviyesi: val,
                        ses_acik: val > 0,
                      });
                    }}
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white/90">Vuruş &amp; Efekt Sesi (SFX)</span>
                    <span className="tabular-nums text-white/75">{settings.efekt_sesi ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Vuruş ve Efekt Sesi"
                    min={0}
                    max={100}
                    value={settings.efekt_sesi ?? 100}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        efekt_sesi: Number(e.target.value),
                      })
                    }
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white/90">Ortam &amp; Lo-Fi Müziği Sesi</span>
                    <span className="tabular-nums text-white/75">{settings.muzik_sesi ?? 42}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Ortam Müziği Sesi"
                    min={0}
                    max={100}
                    value={settings.muzik_sesi ?? 42}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        muzik_sesi: Number(e.target.value),
                      })
                    }
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              </div>

              {/* 3-Mode Speech Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-white/60">
                  Rakip Konuşma Modu
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SPEECH_MODES.map((m) => {
                    const active = settings.konusma_modu === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChange({ ...settings, konusma_modu: m.id })}
                        aria-pressed={active}
                        className="text-left p-2.5 rounded-xl cursor-pointer transition-colors"
                        style={{
                          background: active ? 'rgba(37, 99, 235, 0.28)' : 'rgba(255,255,255,0.05)',
                          border: active
                            ? '1px solid rgba(96, 165, 250, 0.85)'
                            : '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        <div className="text-xs font-bold text-white leading-snug">{m.label}</div>
                        <div className="text-[11px] text-white/60 mt-0.5">{m.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Turkish TTS Voice Picker + Test */}
              <div className="rounded-xl p-3.5 bg-white/5 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Yedek Türkçe Konuşma Sesi (Web Speech)
                  </span>
                  <button
                    type="button"
                    onClick={handleTest}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer hover:brightness-110"
                    style={{
                      background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
                      border: '1px solid rgba(147, 197, 253, 0.72)',
                    }}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Sesi Test Et
                  </button>
                </div>

                <select
                  aria-label="Tarayıcı Türkçe Sesi Seç"
                  value={settings.secili_ses_uri}
                  onChange={(e) => onChange({ ...settings, secili_ses_uri: e.target.value })}
                  className="w-full rounded-lg px-3 py-2 text-xs text-white bg-[#131820] border border-white/18 outline-none focus:border-blue-400"
                >
                  <option value="">Otomatik (En Doğal Türkçe)</option>
                  {voices.map((v) => (
                    <option key={v.uri} value={v.uri}>
                      {v.isTurkish ? '[TR] ' : ''}
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              {/* Per-Opponent Persistent Voice Upload + Editable Subtitles */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/60">
                    Gerçek Ses Kayıtları (IndexedDB Kalıcı)
                  </span>
                  <div className="flex items-center gap-1">
                    {(['can', 'deniz', 'kerem'] as const).map((id) => {
                      const active = voiceTarget === id;
                      const cnt = voiceClips[id]?.length ?? 0;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setVoiceTarget(id)}
                          className="px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer capitalize"
                          style={{
                            background: active ? '#2563eb' : 'rgba(255,255,255,0.08)',
                            color: active ? '#fff' : 'rgba(255,255,255,0.75)',
                          }}
                        >
                          {id} {cnt > 0 ? `(${cnt})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    void handleVoiceFiles(e.dataTransfer.files);
                  }}
                  className="rounded-xl p-3 text-center transition-colors"
                  style={{
                    background: dragActive ? 'rgba(37, 99, 235, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                    border: dragActive
                      ? '1px dashed rgba(96, 165, 250, 0.9)'
                      : '1px dashed rgba(255, 255, 255, 0.22)',
                  }}
                >
                  <input
                    ref={voiceInputRef}
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleVoiceFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => voiceInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-white/10 hover:bg-white/16 border border-white/18 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {voiceTarget.toUpperCase()} için Ses Yükle (.mp3 / .wav / .ogg)
                    </button>
                    {clipsForTarget.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void onClearVoices(voiceTarget);
                          setStatusMsg(`${voiceTarget.toUpperCase()} kayıtları silindi.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Tümünü Sil
                      </button>
                    )}
                  </div>
                </div>

                {/* Clip List with Play, Subtitle Input, Delete */}
                {clipsForTarget.length > 0 && (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {clipsForTarget.map((clip) => (
                      <div
                        key={clip.id}
                        className="flex items-center gap-2 p-2 rounded-lg bg-white/5 border border-white/10"
                      >
                        <button
                          type="button"
                          onClick={() => void onPreviewClip(voiceTarget, clip.id)}
                          aria-label={`Önizle ${clip.fileName}`}
                          className="p-1.5 rounded-md bg-blue-500/25 hover:bg-blue-500/40 text-blue-200 cursor-pointer shrink-0"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="text-[10px] text-white/50 truncate">
                            {clip.fileName}
                          </div>
                          <input
                            type="text"
                            value={clip.subtitle}
                            onChange={(e) =>
                              void onUpdateClipSubtitle(voiceTarget, clip.id, e.target.value)
                            }
                            placeholder="Bu kaydın altyazısı..."
                            aria-label={`${clip.fileName} altyazı metni`}
                            className="w-full mt-0.5 px-2 py-1 rounded text-xs text-white bg-[#131820] border border-white/14 outline-none focus:border-blue-400"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteClip(voiceTarget, clip.id)}
                          aria-label={`Sil ${clip.fileName}`}
                          className="p-1.5 rounded-md text-rose-200 hover:bg-rose-500/25 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Real SFX Upload */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-white/60">
                  İsteğe Bağlı Gerçek Efekt Sesleri (.wav / .mp3)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SFX_LIST.map(({ key, label }) => {
                    const name = customSfxNames[key];
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white/90">{label}</div>
                          <div className="text-[10px] text-white/50 truncate">
                            {name || 'Akustik motor'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSfxPick(key)}
                            className="px-2 py-1 rounded text-[11px] bg-white/10 hover:bg-white/16 text-white cursor-pointer"
                          >
                            Yükle
                          </button>
                          {name && (
                            <button
                              type="button"
                              onClick={() => void onClearSfx(key)}
                              aria-label={`${label} temizle`}
                              className="p-1 rounded text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ── TAB 3: GRAFİK KALİTESİ ── */}
          {tab === 'grafik' && (
            <div className="space-y-4">
              <div>
                <span className="block text-sm font-medium text-white/85 mb-2">
                  Görüntü &amp; Gölge Kalitesi
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {QUALITY_LEVELS.map((q) => {
                    const active = settings.grafik_kalitesi === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onChange({ ...settings, grafik_kalitesi: q })}
                        aria-pressed={active}
                        className="py-2 px-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors"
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
                <p className="text-[11px] text-white/55 mt-1.5">
                  Adaptive DPR etkin: FPS 45&apos;in altına düşerse çözünürlük ölçeği kademeli olarak 1.0&apos;a düşürülüp akıcılık korunur.
                </p>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2">
                <span className="block text-sm font-medium text-white/85">
                  Oda Atmosferi
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {LIGHTING_THEME_IDS.map((themeId) => {
                    const preset = ROOM_LIGHTING_THEMES[themeId];
                    const active = settings.oda_temasi === themeId;
                    const mappedWeather =
                      themeId === 'afternoon' ? 'clear' : themeId === 'sunset' ? 'sunset' : 'night';
                    const mappedAtm =
                      themeId === 'afternoon'
                        ? 'klasik_yali'
                        : themeId === 'sunset'
                          ? 'gun_batimi'
                          : 'yagmurlu_aksam';
                    const mappedTime =
                      themeId === 'afternoon'
                        ? 'ogle'
                        : themeId === 'sunset'
                          ? 'gun_batimi'
                          : 'gece';
                    return (
                      <button
                        key={themeId}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...settings,
                            oda_temasi: themeId,
                            hava_durumu: mappedWeather,
                            atmosfer_preset: mappedAtm,
                            zaman_modu: mappedTime,
                          })
                        }
                        aria-pressed={active}
                        className="text-left p-2.5 rounded-xl cursor-pointer transition-colors"
                        style={{
                          background: active ? 'rgba(217, 119, 6, 0.28)' : 'rgba(255,255,255,0.05)',
                          border: active
                            ? '1px solid rgba(251, 191, 36, 0.85)'
                            : '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        <div className="text-xs font-bold text-white leading-snug">{preset.label}</div>
                        <div className="text-[11px] text-white/60 mt-0.5">{preset.hint}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2">
                  <span className="block text-xs font-semibold text-white/75 mb-1.5">
                    Hazır Atmosfer Preset&apos;leri
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ATMOSPHERE_PRESETS.map((p) => {
                      const active = settings.atmosfer_preset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              atmosfer_preset: p.id,
                              zaman_modu: p.defaultTimeMode,
                              oda_temasi: p.mappedTheme,
                              hava_durumu: p.mappedWeather,
                            })
                          }
                          aria-pressed={active}
                          className="text-left p-2.5 rounded-xl cursor-pointer transition-colors"
                          style={{
                            background: active
                              ? p.id === 'oled_turnuva'
                                ? 'rgba(56, 189, 248, 0.22)'
                                : 'rgba(245, 158, 11, 0.24)'
                              : 'rgba(255,255,255,0.05)',
                            border: active
                              ? p.id === 'oled_turnuva'
                                ? '1px solid rgba(125, 211, 252, 0.85)'
                                : '1px solid rgba(251, 191, 36, 0.85)'
                              : '1px solid rgba(255,255,255,0.12)',
                          }}
                        >
                          <div className="text-xs font-bold text-white leading-snug">{p.label}</div>
                          <div className="text-[11px] text-white/60 mt-0.5">{p.hint}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="pt-2">
                  <span className="block text-xs font-semibold text-white/75 mb-1.5">
                    Zaman Döngüsü
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ATMOSPHERE_TIME_MODES.map((tm) => {
                      const active = (settings.zaman_modu ?? (settings.hava_durumu === 'auto' ? 'auto' : undefined)) === tm.id;
                      return (
                        <button
                          key={tm.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onChange({
                              ...settings,
                              zaman_modu: tm.id,
                              hava_durumu:
                                tm.id === 'auto'
                                  ? 'auto'
                                  : tm.id === 'sabah'
                                    ? 'dawn'
                                    : tm.id === 'ogle'
                                      ? 'clear'
                                      : tm.id === 'gun_batimi'
                                        ? 'sunset'
                                        : 'night',
                              oda_temasi:
                                tm.id === 'ogle'
                                  ? 'afternoon'
                                  : tm.id === 'gece'
                                    ? 'night'
                                    : tm.id === 'auto'
                                      ? settings.oda_temasi
                                      : 'sunset',
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/12'
                          }`}
                        >
                          {tm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="pt-2">
                  <span className="block text-xs font-semibold text-white/75 mb-1.5">
                    Pencere Hava Durumu
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'Oto (Saat)' },
                        { id: 'dawn', label: 'Şafak' },
                        { id: 'clear', label: 'Açık' },
                        { id: 'rain', label: 'Yağmurlu' },
                        { id: 'sunset', label: 'Gün Batımı' },
                        { id: 'night', label: 'Gece' },
                      ] as const
                    ).map((w) => {
                      const active = (settings.hava_durumu ?? 'sunset') === w.id;
                      const mappedTheme =
                        w.id === 'sunset' || w.id === 'dawn'
                          ? 'sunset'
                          : w.id === 'night'
                            ? 'night'
                            : w.id === 'clear' || w.id === 'rain'
                              ? 'afternoon'
                              : settings.oda_temasi;
                      const mappedTime =
                        w.id === 'auto'
                          ? 'auto'
                          : w.id === 'dawn'
                            ? 'sabah'
                            : w.id === 'clear'
                              ? 'ogle'
                              : w.id === 'sunset'
                                ? 'gun_batimi'
                                : 'gece';
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              hava_durumu: w.id,
                              oda_temasi: mappedTheme,
                              zaman_modu: mappedTime,
                              ...(w.id === 'rain' ? { atmosfer_preset: 'yagmurlu_aksam' as const } : {}),
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/12'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="pt-2 border-t border-white/10">
                  <span className="block text-xs font-semibold text-white/80 mb-1.5">
                    Bas-Konuş Tuşu (Online Sesli Sohbet)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PTT_KEY_OPTIONS.map((opt) => {
                      const active = (settings.ptt_key ?? 'KeyV') === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => onChange({ ...settings, ptt_key: opt.code })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/12'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <label className="pt-2 border-t border-white/10 flex items-center justify-between gap-3 text-sm font-medium text-white/85">
                Masa Teması
                <select
                  value={settings.masa_temasi}
                  onChange={(e) => onChange({ ...settings, masa_temasi: e.target.value as TableTheme })}
                  className="rounded-lg bg-slate-800 text-white text-xs p-2 border border-white/15"
                >
                  {Object.entries(TABLE_THEMES).map(([id, t]) => (
                    <option key={id} value={id}>{t.label}</option>
                  ))}
                </select>
              </label>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                <div>
                  <span className="block text-sm font-medium text-white/85">Top Rengi</span>
                  <span className="block text-[11px] text-white/55">
                    Turuncu top iz renklerini yüksek kontrastlı hale getirir.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(
                    [
                      { id: 'white', label: 'Beyaz', dot: 'bg-white' },
                      { id: 'orange', label: 'Turuncu', dot: 'bg-orange-500' },
                    ] as const
                  ).map((opt) => {
                    const active = (settings.top_rengi ?? 'white') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...settings, top_rengi: opt.id })}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                          active
                            ? 'bg-sky-500/30 border-sky-400 text-white'
                            : 'bg-white/5 border-white/15 text-white/75 hover:bg-white/10'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${opt.dot} shadow`} />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2">
                <span className="block text-sm font-medium text-white/85">
                  Vuruş Kontrolü
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {HIT_MODES.map((m) => {
                    const active = settings.vurus_modu === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChange({ ...settings, vurus_modu: m.id })}
                        aria-pressed={active}
                        className="text-left p-2.5 rounded-xl cursor-pointer transition-colors"
                        style={{
                          background: active ? 'rgba(37, 99, 235, 0.28)' : 'rgba(255,255,255,0.05)',
                          border: active
                            ? '1px solid rgba(96, 165, 250, 0.85)'
                            : '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        <div className="text-xs font-bold text-white leading-snug">{m.label}</div>
                        <div className="text-[11px] text-white/60 mt-0.5">{m.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2">
                <span className="block text-sm font-medium text-white/85">
                  Kural Modu
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RULE_MODES.map((m) => {
                    const active = settings.kural_modu === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...settings,
                            kural_modu: m.id,
                            iki_fark_sarti: m.id === 'official' ? true : settings.iki_fark_sarti,
                          })
                        }
                        aria-pressed={active}
                        className="text-left p-2.5 rounded-xl cursor-pointer transition-colors"
                        style={{
                          background: active
                            ? m.id === 'official'
                              ? 'rgba(217, 119, 6, 0.28)'
                              : 'rgba(37, 99, 235, 0.28)'
                            : 'rgba(255,255,255,0.05)',
                          border: active
                            ? m.id === 'official'
                              ? '1px solid rgba(251, 191, 36, 0.85)'
                              : '1px solid rgba(96, 165, 250, 0.85)'
                            : '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        <div className="text-xs font-bold text-white leading-snug">{m.label}</div>
                        <div className="text-[11px] text-white/60 mt-0.5">{m.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-3">
                {(
                  [
                    ['ses_acik', 'Ses Efektleri'],
                    ['sesli_replik', 'Konuşma Sesi: Açık / Kapalı'],
                    ['altyazi_acik', 'Altyazılar (Diyalog & Tepkiler)'],
                    ['iki_fark_sarti', '2 Fark Kuralı (Deuce)'],
                  ] as const
                ).map(([key, label]) => {
                  const lockedOfficial = key === 'iki_fark_sarti' && settings.kural_modu === 'official';
                  const checked = lockedOfficial ? true : settings[key];
                  return (
                    <label
                      key={key}
                      className={`flex items-center justify-between select-none py-0.5 ${
                        lockedOfficial ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      <span className="text-sm text-white/88">
                        {label}
                        {lockedOfficial ? ' (Resmi modda açık)' : ''}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        disabled={lockedOfficial}
                        aria-checked={checked}
                        aria-label={label}
                        onClick={() => !lockedOfficial && toggle(key)}
                        className="w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                        style={{
                          background: checked ? '#2563eb' : 'rgba(255,255,255,0.2)',
                        }}
                      >
                        <span
                          className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
                          style={{
                            transform: checked ? 'translateX(20px)' : 'translateX(0)',
                          }}
                        />
                      </button>
                    </label>
                  );
                })}

                <label className="flex items-center justify-between select-none py-0.5 cursor-pointer">
                  <span className="text-sm text-white/88">Kamera Sarsıntısı (Vuruş Efekti)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.kamera_sarsintisi !== false}
                    aria-label="Kamera Sarsıntısı"
                    onClick={() =>
                      onChange({
                        ...settings,
                        kamera_sarsintisi: settings.kamera_sarsintisi === false,
                      })
                    }
                    className="w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer"
                    style={{
                      background:
                        settings.kamera_sarsintisi !== false ? '#2563eb' : 'rgba(255,255,255,0.2)',
                    }}
                  >
                    <span
                      className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
                      style={{
                        transform:
                          settings.kamera_sarsintisi !== false ? 'translateX(20px)' : 'translateX(0)',
                      }}
                    />
                  </button>
                </label>
              </div>

              {/* Mouse, Touch Controls & PWA Install */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-white/85">Fare Hassasiyeti (Raket &amp; Bakış)</span>
                    <span className="tabular-nums text-white/75">
                      %{settings.fare_hassasiyet ?? 100}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Fare Hassasiyeti"
                    min={50}
                    max={200}
                    step={5}
                    value={settings.fare_hassasiyet ?? 100}
                    onChange={(e) =>
                      onChange({ ...settings, fare_hassasiyet: Number(e.target.value) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>

                <div>
                  <span className="block text-sm font-medium text-white/85 mb-2">
                    Dokunmatik Kontroller (Mobil &amp; Tablet)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'oto', label: 'Otomatik' },
                        { id: 'acik', label: 'Her Zaman Açık' },
                        { id: 'kapali', label: 'Kapalı' },
                      ] as const
                    ).map((opt) => {
                      const active = (settings.dokunmatik_kontrol ?? 'oto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChange({ ...settings, dokunmatik_kontrol: opt.id })}
                          aria-pressed={active}
                          className="py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                          style={{
                            background: active ? '#2563eb' : 'rgba(255,255,255,0.08)',
                            border: active
                              ? '1px solid rgba(147,197,253,0.85)'
                              : '1px solid rgba(255,255,255,0.16)',
                            color: active ? '#fff' : 'rgba(255,255,255,0.8)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-white/85">Dokunmatik Kaydırma Hassasiyeti</span>
                    <span className="tabular-nums text-white/75">
                      %{settings.dokunmatik_hassasiyet ?? 100}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Dokunmatik Hassasiyet"
                    min={50}
                    max={200}
                    step={5}
                    value={settings.dokunmatik_hassasiyet ?? 100}
                    onChange={(e) =>
                      onChange({ ...settings, dokunmatik_hassasiyet: Number(e.target.value) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>

                <PWAInstallButton />
                {onStartTutorial && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartTutorial();
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    60 sn Hızlı Eğitimi Başlat
                  </button>
                )}
                <SaveBackupSection onImported={onSaveImported} />
              </div>
            </div>
          )}

          {statusMsg && (
            <div className="rounded-lg px-3 py-2 text-xs text-blue-100 bg-blue-500/20 border border-blue-400/35">
              {statusMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer hover:brightness-110"
            style={{
              background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)',
              border: '1px solid rgba(147, 197, 253, 0.8)',
            }}
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
}
