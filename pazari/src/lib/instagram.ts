/* Instagram (Meta Graph API) — thirrjet bëhen nga serveri, tokeni nuk del në rrjet publik */
import type { Shop } from '../types.ts';
import { apiCall } from '../api';

export function igConfigured(shop: Pick<Shop, 'igToken' | 'igUserId'>): boolean {
  return !!(shop.igToken && shop.igUserId);
}

export async function igTestConnection(cfg: { token: string; userId: string }): Promise<{ ok: boolean; message: string }> {
  const r = await apiCall('/api/ig/test', { body: cfg });
  if (r.network) return { ok: false, message: 'Nuk u arrit serveri. Kontrolloni internetin.' };
  return { ok: !!r.data?.ok, message: r.data?.message || (r.ok ? 'OK' : 'Gabim') };
}

export async function igPublish(
  cfg: { token: string; userId: string },
  imageUrl: string,
  caption: string
): Promise<{ ok: boolean; id?: string; message?: string }> {
  const r = await apiCall('/api/ig/publish', { body: { ...cfg, imageUrl, caption } });
  if (r.network) return { ok: false, message: 'Nuk u arrit serveri. Kontrolloni internetin.' };
  return { ok: !!r.data?.ok, id: r.data?.id, message: r.data?.message };
}

/** Kthen URL publike të fotos (Meta kërkon URL publike). Argumentet e tjera mbeten për përputhshmëri. */
export async function uploadImageForIg(image: string, _legacyUrl?: string, _legacyKey?: string): Promise<string> {
  if (!image) return '';
  if (/^https?:\/\//.test(image)) return image;
  if (image.startsWith('/api/media/')) return location.origin + image;
  if (image.startsWith('data:')) {
    const r = await apiCall('/api/media', { body: { dataUrl: image } });
    if (r.ok && r.data?.url) return location.origin + r.data.url;
  }
  return '';
}
