/* Shtresa e ruajtjes. Në prodhim përdor Netlify Blobs (me konsistencë të fortë);
   në teste zëvendësohet me një memorie të thjeshtë. */
import { getStore } from '@netlify/blobs';

export interface KV {
  getJSON<T = any>(key: string): Promise<{ data: T; etag: string } | null>;
  /** Shkruan vetëm nëse etag përputhet (ose nëse çelësi nuk ekziston kur etag=null). Kthen etag-un e ri ose null nëse ka konflikt. */
  casJSON(key: string, data: unknown, etag: string | null): Promise<string | null>;
  putJSON(key: string, data: unknown): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
  etag(key: string): Promise<string | null>;
  getBin(key: string): Promise<{ data: ArrayBuffer; type: string } | null>;
  putBin(key: string, data: ArrayBuffer, type: string): Promise<void>;
  hasBin(key: string): Promise<boolean>;
}

export function blobKV(name = 'pazari'): KV {
  const store = getStore({ name, consistency: 'strong' });
  return {
    async getJSON(key) {
      const r = await store.getWithMetadata(key, { type: 'json' });
      if (!r) return null;
      return { data: r.data, etag: r.etag || '' };
    },
    async casJSON(key, data, etag) {
      const res = etag === null ? await store.setJSON(key, data, { onlyIfNew: true }) : await store.setJSON(key, data, { onlyIfMatch: etag });
      return res.modified ? res.etag || 'ok' : null;
    },
    async putJSON(key, data) {
      await store.setJSON(key, data);
    },
    async del(key) {
      await store.delete(key);
    },
    async list(prefix) {
      const keys: string[] = [];
      for await (const page of store.list({ prefix, paginate: true })) {
        for (const b of page.blobs) keys.push(b.key);
      }
      return keys;
    },
    async etag(key) {
      const m = await store.getMetadata(key);
      return m ? m.etag || '' : null;
    },
    async getBin(key) {
      const r = await store.getWithMetadata(key, { type: 'arrayBuffer' });
      if (!r) return null;
      return { data: r.data, type: String((r.metadata as any)?.type || 'application/octet-stream') };
    },
    async putBin(key, data, type) {
      await store.set(key, data, { metadata: { type } });
    },
    async hasBin(key) {
      return (await store.getMetadata(key)) !== null;
    }
  };
}
