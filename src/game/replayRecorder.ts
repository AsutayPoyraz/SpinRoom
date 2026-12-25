export interface ReplayRecorderHandle {
  stopAndDownload: (filename?: string) => void;
  cancel: () => void;
  readonly mimeType: string;
}

const PREFERRED_CODECS = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function pickSupportedWebmMimeType(): string | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }
  for (const mime of PREFERRED_CODECS) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // devam et
    }
  }
  return '';
}

export function startCanvasWebmRecording(
  canvas: HTMLCanvasElement,
  onDone: (info: { ok: boolean; error?: string }) => void,
  fps = 30,
): { handle: ReplayRecorderHandle | null; error?: string } {
  if (
    typeof window === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof canvas.captureStream !== 'function'
  ) {
    return {
      handle: null,
      error: 'Tarayıcınız video klip (.webm) kaydını desteklemiyor.',
    };
  }

  const mimeType = pickSupportedWebmMimeType();
  if (mimeType === null) {
    return {
      handle: null,
      error: 'Bu cihazda uygun WebM kodeği bulunamadı.',
    };
  }

  let stream: MediaStream;
  try {
    stream = canvas.captureStream(fps);
  } catch {
    return {
      handle: null,
      error: 'Ekran görüntüsü yakalama başlatılamadı.',
    };
  }

  let recorder: MediaRecorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    return {
      handle: null,
      error: 'MediaRecorder başlatılamadı.',
    };
  }

  const chunks: BlobPart[] = [];
  let cancelled = false;
  let desiredFilename = `spinroom-replay-${Date.now()}.webm`;

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (cancelled || chunks.length === 0) {
      onDone({ ok: false, error: cancelled ? undefined : 'Klip verisi oluşturulamadı.' });
      return;
    }
    try {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = desiredFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onDone({ ok: true });
    } catch {
      onDone({ ok: false, error: 'Klip indirilirken hata oluştu.' });
    }
  };

  try {
    recorder.start(100);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    return { handle: null, error: 'Video kaydı başlatılamadı.' };
  }

  return {
    handle: {
      mimeType: mimeType || 'video/webm',
      stopAndDownload(filename?: string) {
        if (filename) desiredFilename = filename;
        cancelled = false;
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      },
      cancel() {
        cancelled = true;
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          stream.getTracks().forEach((t) => t.stop());
        }
      },
    },
  };
}
