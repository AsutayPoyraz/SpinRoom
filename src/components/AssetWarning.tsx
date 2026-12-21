import { useEffect, useRef, useState } from 'react';
import { subscribeAssetErrors, type AssetFailure } from '../game/assetErrors';

export function AssetWarning() {
  const [list, setList] = useState<AssetFailure[]>([]);
  const [closed, setClosed] = useState(false);
  const seenKeysRef = useRef<Set<string>>(new Set());

  useEffect(
    () =>
      subscribeAssetErrors((next) => {
        let hasNew = false;
        for (const item of next) {
          const key = `${item.kind}:${item.url}:${item.reason}`;
          if (!seenKeysRef.current.has(key)) {
            seenKeysRef.current.add(key);
            hasNew = true;
          }
        }
        setList(next);
        if (hasNew && next.length > 0) {
          setClosed(false);
        }
      }),
    [],
  );

  if (closed || list.length === 0) return null;
  return (
    <div role="alert" className="absolute left-1/2 top-3 -translate-x-1/2 z-50 flex items-start gap-3 max-w-[90vw] px-4 py-2 rounded-lg bg-black/85 text-sm text-white">
      <div>
        {list.some((f) => f.kind === 'ses') && <div>Bazı ses dosyaları yüklenemedi; yedek sesle devam ediliyor.</div>}
        {list.some((f) => f.kind === 'model') && <div>Bazı 3B modeller yüklenemedi; varsayılan görünüm kullanılıyor.</div>}
      </div>
      <button type="button" aria-label="Uyarıyı kapat" onClick={() => setClosed(true)} className="cursor-pointer">✕</button>
    </div>
  );
}
