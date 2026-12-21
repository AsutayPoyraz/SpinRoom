export type AssetKind = 'ses' | 'model';
export interface AssetFailure { kind: AssetKind; url: string; reason: string }

const failures = new Map<string, AssetFailure>();
const listeners = new Set<(list: AssetFailure[]) => void>();
const list = () => [...failures.values()];

export function reportAssetError(module: string, kind: AssetKind, url: string, reason: unknown): void {
  if (failures.has(url)) return;
  const text = reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason);
  console.warn('[asset]', { module, url, reason: text });
  failures.set(url, { kind, url, reason: text });
  listeners.forEach((cb) => cb(list()));
}

export function subscribeAssetErrors(cb: (list: AssetFailure[]) => void): () => void {
  listeners.add(cb);
  cb(list());
  return () => { listeners.delete(cb); };
}

/** İsteğe bağlı dosya kontrolü: yoksa sessizce false, gerçek hatada bildirir. */
export async function optionalAssetExists(module: string, kind: AssetKind, url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
    const html = (res.headers.get('content-type') || '').toLowerCase().includes('text/html');
    if (res.status === 404 || (res.ok && html)) {
      console.debug('[asset] isteğe bağlı dosya yok', { module, url });
      return false;
    }
    if (!res.ok) reportAssetError(module, kind, url, `HTTP ${res.status}`);
    return res.ok;
  } catch (e) {
    reportAssetError(module, kind, url, e);
    return false;
  }
}

export async function fetchAsset(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}
