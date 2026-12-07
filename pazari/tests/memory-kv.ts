import type { KV } from '../netlify/lib/kv.ts';

export function memoryKV(): KV {
  const docs = new Map<string, { data: string; etag: string }>();
  const bins = new Map<string, { data: ArrayBuffer; type: string }>();
  let n = 0;
  return {
    async getJSON(k) {
      const d = docs.get(k);
      return d ? { data: JSON.parse(d.data), etag: d.etag } : null;
    },
    async casJSON(k, data, etag) {
      const cur = docs.get(k);
      if (etag === null ? cur : !cur || cur.etag !== etag) return null;
      const e = 'e' + ++n;
      docs.set(k, { data: JSON.stringify(data), etag: e });
      return e;
    },
    async putJSON(k, data) {
      docs.set(k, { data: JSON.stringify(data), etag: 'e' + ++n });
    },
    async del(k) {
      docs.delete(k);
      bins.delete(k);
    },
    async list(prefix) {
      return [...docs.keys(), ...bins.keys()].filter((k) => k.startsWith(prefix));
    },
    async etag(k) {
      return docs.get(k)?.etag ?? null;
    },
    async getBin(k) {
      return bins.get(k) || null;
    },
    async putBin(k, data, type) {
      bins.set(k, { data, type });
    },
    async hasBin(k) {
      return bins.has(k);
    }
  };
}
