import { useSyncExternalStore } from 'react';
import { subtitleManager, type ActiveSubtitle } from '../game/subtitleManager';

const SPEAKER_COLORS: Record<string, string> = {
  Can: '#86efac',
  Deniz: '#fcd34d',
  Kerem: '#fca5a5',
  Sen: '#93c5fd',
  Spiker: '#f8fafc',
  Turnuva: '#fde047',
};

export function useActiveSubtitle(): ActiveSubtitle | null {
  return useSyncExternalStore(
    subtitleManager.subscribe,
    subtitleManager.getSnapshot,
    () => null,
  );
}

/** Hikaye ve maç için tek altyazı bileşeni. Görünüm index.css içindeki .subtitle. */
export function Subtitle({
  speaker,
  text,
  bottom,
}: {
  speaker: string;
  text: string;
  bottom?: string;
}) {
  return (
    <div className="subtitle" role="status" aria-live="polite" style={bottom ? { bottom } : undefined}>
      <div className="subtitle-speaker" style={{ color: SPEAKER_COLORS[speaker] ?? '#f8fafc' }}>
        {speaker}
      </div>
      <div>{text}</div>
    </div>
  );
}

export function SubtitleOverlay({ bottom }: { bottom?: string }) {
  const active = useActiveSubtitle();
  if (!active) return null;
  return <Subtitle speaker={active.speakerName} text={active.text} bottom={bottom} />;
}
