/* Pastrimi/validimi i të dhënave nga klienti + zbatimi i operacioneve mbi dokumentin e dyqanit */
import type { ChatMessage, ChatThread, Item, Post, Reservation, Shop, ShopSettings } from '../../src/types.ts';
import { pad } from '../../src/lib/format.ts';

export interface Profile {
  id: string;
  name: string;
  module: Shop['module'];
  username: string;
  passHash: string;
  active: boolean;
  suspended: boolean;
  createdAt: string;
  subscription: Shop['subscription'];
  settings: ShopSettings;
  aiEnabled: boolean;
  aiAutoPost: boolean;
  aiKey: string;
  igToken: string;
  igUserId: string;
}

export interface Data {
  items: Item[];
  reservations: Reservation[];
  chats: ChatThread[];
  posts: Post[];
  seq: { res: number; inv: number };
}

export const LIMITS = { items: 5000, reservations: 20000, chats: 1000, posts: 1000, messages: 400 };

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const emptyData = (): Data => ({ items: [], reservations: [], chats: [], posts: [], seq: { res: 0, inv: 0 } });

export const defaultSettings = (ownerName = ''): ShopSettings => ({
  ownerName,
  phone: '',
  address: '',
  currency: 'Lek',
  whatsappCode: '355',
  instagram: '',
  color: '#8a2b46',
  logo: ''
});

/* ——— primitivat ——— */
export const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : v == null ? '' : String(v).trim().slice(0, max));
export const num = (v: unknown, min = 0, max = 1e9): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0;
};
export const bool = (v: unknown): boolean => v === true || v === 'true' || v === 1;
export const oneOf = <T extends string>(v: unknown, list: readonly T[], dflt: T): T => (list.includes(v as T) ? (v as T) : dflt);
export const isoDate = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');
const isoStamp = (v: unknown): string => (typeof v === 'string' && !isNaN(Date.parse(v)) ? v.slice(0, 40) : new Date().toISOString());
const id64 = (v: unknown): string => {
  const s = str(v, 64);
  if (!/^[\w.-]{1,64}$/.test(s)) throw new HttpError(400, 'ID e pavlefshme.');
  return s;
};

/** Lejohen vetëm URL-të e mediave tona ose lidhje https; `data:` zëvendësohet më parë me URL */
export const mediaUrl = (v: unknown): string => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '';
  if (/^\/api\/media\/[\w-]+\/[\w.-]+$/.test(s)) return s;
  if (/^https:\/\/[^\s"'<>]{1,500}$/.test(s)) return s;
  return '';
};

/* ——— sanitizuesit e regjistrimeve ——— */
export function cleanItem(r: any, today: string): Item {
  return {
    id: id64(r?.id),
    code: str(r?.code, 40),
    name: str(r?.name, 120),
    size: str(r?.size, 60),
    color: str(r?.color, 60),
    kind: str(r?.kind, 60),
    designer: str(r?.designer, 80),
    price: num(r?.price),
    salePrice: num(r?.salePrice),
    status: oneOf(r?.status, ['lire', 'rezervuar', 'me_qira', 'pastrim', 'mirembajtje'] as const, 'lire'),
    photo: mediaUrl(r?.photo),
    notes: str(r?.notes, 2000),
    createdAt: isoDate(r?.createdAt) || today
  };
}

export function cleanReservation(r: any, today: string): Reservation {
  const payments = (Array.isArray(r?.payments) ? r.payments : []).slice(0, 200).map((p: any) => ({
    id: str(p?.id, 64) || 'pay_' + Math.random().toString(36).slice(2, 10),
    date: isoDate(p?.date) || today,
    amount: num(p?.amount),
    method: str(p?.method, 40),
    note: str(p?.note, 200)
  }));
  return {
    id: id64(r?.id),
    number: str(r?.number, 24),
    clientName: str(r?.clientName, 120),
    clientPhone: str(r?.clientPhone, 40),
    itemIds: (Array.isArray(r?.itemIds) ? r.itemIds : []).slice(0, 60).map((x: unknown) => str(x, 64)).filter(Boolean),
    itemLabel: str(r?.itemLabel, 600),
    pickupDate: isoDate(r?.pickupDate) || today,
    returnDate: isoDate(r?.returnDate) || isoDate(r?.pickupDate) || today,
    fittingDate: isoDate(r?.fittingDate),
    description: str(r?.description, 2000),
    accessories: str(r?.accessories, 500),
    value: num(r?.value),
    extra: num(r?.extra),
    paid: num(r?.paid),
    deposit: num(r?.deposit),
    status: oneOf(r?.status, ['rezervuar', 'dorezuar', 'kthyer', 'anuluar'] as const, 'rezervuar'),
    payments,
    invoiceNo: str(r?.invoiceNo, 24),
    invoiceAt: isoDate(r?.invoiceAt),
    notes: str(r?.notes, 2000),
    createdAt: isoDate(r?.createdAt) || today
  };
}

export function cleanMessage(m: any): ChatMessage {
  return {
    id: id64(m?.id),
    from: oneOf(m?.from, ['klient', 'ai', 'dyqan'] as const, 'klient'),
    text: str(m?.text, 2000),
    at: isoStamp(m?.at)
  };
}

export function cleanThread(r: any): ChatThread {
  const seen = new Set<string>();
  const messages: ChatMessage[] = [];
  for (const m of (Array.isArray(r?.messages) ? r.messages : []).slice(-LIMITS.messages)) {
    const c = cleanMessage(m);
    if (!seen.has(c.id)) {
      seen.add(c.id);
      messages.push(c);
    }
  }
  const name = str(r?.name, 80) || 'Klient';
  return {
    id: id64(r?.id),
    name,
    phone: str(r?.phone, 40),
    channel: oneOf(r?.channel, ['instagram', 'whatsapp', 'faqja'] as const, 'faqja'),
    avatar: str(r?.avatar, 4) || name.slice(0, 1).toUpperCase(),
    unread: Math.round(num(r?.unread, 0, 9999)),
    autoReply: r?.autoReply !== false,
    messages,
    createdAt: isoStamp(r?.createdAt)
  };
}

export function cleanPost(r: any, today: string): Post {
  return {
    id: id64(r?.id),
    kind: oneOf(r?.kind, ['manual', 'auto-produkt', 'auto-kombinim', 'auto-promo'] as const, 'manual'),
    image: mediaUrl(r?.image),
    caption: str(r?.caption, 4000),
    status: oneOf(r?.status, ['draft', 'planifikuar', 'publikuar', 'demo'] as const, 'draft'),
    scheduledAt: isoDate(r?.scheduledAt) || today,
    publishedAt: isoDate(r?.publishedAt),
    likes: Math.round(num(r?.likes, 0, 1e7)),
    comments: Math.round(num(r?.comments, 0, 1e7)),
    igMediaId: str(r?.igMediaId, 80),
    itemIds: (Array.isArray(r?.itemIds) ? r.itemIds : []).slice(0, 60).map((x: unknown) => str(x, 64)).filter(Boolean)
  };
}

export function cleanSettingsPatch(p: any): Partial<ShopSettings> {
  const out: Partial<ShopSettings> = {};
  if (!p || typeof p !== 'object') return out;
  if ('ownerName' in p) out.ownerName = str(p.ownerName, 80);
  if ('phone' in p) out.phone = str(p.phone, 40);
  if ('address' in p) out.address = str(p.address, 200);
  if ('currency' in p) out.currency = str(p.currency, 12) || 'Lek';
  if ('whatsappCode' in p) out.whatsappCode = str(p.whatsappCode, 6).replace(/\D/g, '') || '355';
  if ('instagram' in p) out.instagram = str(p.instagram, 60);
  if ('color' in p) out.color = /^#[0-9a-fA-F]{6}$/.test(String(p.color)) ? String(p.color) : '#8a2b46';
  if ('logo' in p) out.logo = mediaUrl(p.logo);
  return out;
}

export function cleanShopPatch(p: any): Partial<Pick<Profile, 'name' | 'aiEnabled' | 'aiAutoPost' | 'aiKey' | 'igToken' | 'igUserId'>> {
  const out: any = {};
  if (!p || typeof p !== 'object') return out;
  if ('name' in p && str(p.name, 80)) out.name = str(p.name, 80);
  if ('aiEnabled' in p) out.aiEnabled = bool(p.aiEnabled);
  if ('aiAutoPost' in p) out.aiAutoPost = bool(p.aiAutoPost);
  if ('aiKey' in p) out.aiKey = str(p.aiKey, 200);
  if ('igToken' in p) out.igToken = str(p.igToken, 800);
  if ('igUserId' in p) out.igUserId = str(p.igUserId, 60);
  return out;
}

/* ——— numërimi (brenda një shkrimi atomik të dokumentit) ——— */
function tail(s: string): number {
  const m = /(\d+)$/.exec(s);
  return m ? Number(m[1]) : 0;
}

export function claimNumber(data: Data, kind: 'res' | 'inv', desired = ''): string {
  const prefix = kind === 'res' ? 'R-' : 'F-';
  const used = new Set(data.reservations.map((r) => (kind === 'res' ? r.number : r.invoiceNo)).filter(Boolean));
  if (desired && new RegExp(`^${prefix}\\d{5}$`).test(desired) && !used.has(desired)) {
    data.seq[kind] = Math.max(data.seq[kind], tail(desired));
    return desired;
  }
  let n = data.seq[kind] + 1;
  while (used.has(prefix + pad(n))) n++;
  data.seq[kind] = n;
  return prefix + pad(n);
}

export function recomputeSeq(data: Data) {
  let res = 0;
  let inv = 0;
  for (const r of data.reservations) {
    if (r.number.startsWith('R-')) res = Math.max(res, tail(r.number));
    if (r.invoiceNo.startsWith('F-')) inv = Math.max(inv, tail(r.invoiceNo));
  }
  data.seq = { res: Math.max(data.seq?.res || 0, res), inv: Math.max(data.seq?.inv || 0, inv) };
}

/* ——— operacionet ——— */
export type Op =
  | { t: 'upsert'; c: 'items' | 'reservations' | 'chats' | 'posts'; r: any; invoice?: boolean }
  | { t: 'delete'; c: 'items' | 'reservations' | 'chats' | 'posts'; id: string }
  | { t: 'settings'; patch: any }
  | { t: 'shop'; patch: any }
  | { t: 'import'; data: any };

const COLS = ['items', 'reservations', 'chats', 'posts'] as const;

export function isDataOp(op: Op): boolean {
  return op.t === 'upsert' || op.t === 'delete' || op.t === 'import';
}

function upsertById<T extends { id: string }>(list: T[], rec: T, limit: number, label: string): T[] {
  const i = list.findIndex((x) => x.id === rec.id);
  if (i >= 0) {
    const copy = list.slice();
    copy[i] = rec;
    return copy;
  }
  if (list.length >= limit) throw new HttpError(413, `U arrit kufiri i ${label}.`);
  return [...list, rec];
}

export function applyDataOp(data: Data, op: Op, today: string): void {
  if (op.t === 'delete') {
    if (!COLS.includes(op.c)) throw new HttpError(400, 'Koleksion i panjohur.');
    (data as any)[op.c] = (data as any)[op.c].filter((x: { id: string }) => x.id !== op.id);
    return;
  }
  if (op.t === 'import') {
    const d = op.data || {};
    const items = (Array.isArray(d.items) ? d.items : []).slice(0, LIMITS.items).map((x: any) => cleanItem(x, today));
    const reservations = (Array.isArray(d.reservations) ? d.reservations : []).slice(0, LIMITS.reservations).map((x: any) => cleanReservation(x, today));
    const chats = (Array.isArray(d.chats) ? d.chats : []).slice(0, LIMITS.chats).map(cleanThread);
    const posts = (Array.isArray(d.posts) ? d.posts : []).slice(0, LIMITS.posts).map((x: any) => cleanPost(x, today));
    const uniq = <T extends { id: string }>(l: T[]) => [...new Map(l.map((x) => [x.id, x])).values()];
    data.items = uniq(items);
    data.reservations = uniq(reservations);
    data.chats = uniq(chats);
    data.posts = uniq(posts);
    // numrat e dyfishtë (nga importi i të dhënave të vjetra) rinumërohen
    const seen = new Set<string>();
    for (const r of data.reservations) {
      if (!r.number || seen.has(r.number)) r.number = '';
      if (r.number) seen.add(r.number);
    }
    recomputeSeq(data);
    for (const r of data.reservations) if (!r.number) r.number = claimNumber(data, 'res');
    return;
  }
  if (op.t !== 'upsert') return;
  switch (op.c) {
    case 'items':
      data.items = upsertById(data.items, cleanItem(op.r, today), LIMITS.items, 'artikujve');
      break;
    case 'posts':
      data.posts = upsertById(data.posts, cleanPost(op.r, today), LIMITS.posts, 'postimeve');
      break;
    case 'chats': {
      const inc = cleanThread(op.r);
      const cur = data.chats.find((c) => c.id === inc.id);
      if (cur) {
        // bashkim mesazhesh: mos humbasim mesazhe të reja të klientëve nga pajisje/faqe tjetër
        const have = new Set(inc.messages.map((m) => m.id));
        const extra = cur.messages.filter((m) => !have.has(m.id));
        const messages = [...inc.messages, ...extra].sort((a, b) => a.at.localeCompare(b.at)).slice(-LIMITS.messages);
        inc.messages = messages;
        inc.unread = inc.unread + extra.filter((m) => m.from === 'klient').length;
      }
      data.chats = upsertById(data.chats, inc, LIMITS.chats, 'bisedave');
      break;
    }
    case 'reservations': {
      const rec = cleanReservation(op.r, today);
      const cur = data.reservations.find((r) => r.id === rec.id);
      if (cur) {
        rec.number = cur.number || claimNumber(data, 'res', rec.number);
        rec.invoiceNo = cur.invoiceNo;
        rec.invoiceAt = cur.invoiceAt;
      } else {
        rec.number = claimNumber(data, 'res', rec.number);
        rec.invoiceNo = '';
        rec.invoiceAt = '';
      }
      if (op.invoice && !rec.invoiceNo) {
        rec.invoiceNo = claimNumber(data, 'inv', str(op.r?.invoiceNo, 24));
        rec.invoiceAt = isoDate(op.r?.invoiceAt) || today;
      }
      const byId = new Map(data.items.map((i) => [i.id, i]));
      const labels = rec.itemIds.map((id) => byId.get(id)).filter(Boolean).map((i) => `${i!.code} ${i!.name}`.trim());
      if (labels.length) rec.itemLabel = labels.join(', ');
      data.reservations = upsertById(data.reservations, rec, LIMITS.reservations, 'rezervimeve');
      break;
    }
    default:
      throw new HttpError(400, 'Koleksion i panjohur.');
  }
}

/** Gjen dhe zëvendëson të gjitha `data:` URL në operacione — thirret para shkrimit */
export function collectDataUrls(op: Op): Array<{ get: () => string; set: (u: string) => void }> {
  const out: Array<{ get: () => string; set: (u: string) => void }> = [];
  const add = (obj: any, key: string) => {
    if (obj && typeof obj[key] === 'string' && obj[key].startsWith('data:')) out.push({ get: () => obj[key], set: (u) => (obj[key] = u) });
  };
  if (op.t === 'upsert') {
    add(op.r, 'photo');
    add(op.r, 'image');
  } else if (op.t === 'settings') add(op.patch, 'logo');
  else if (op.t === 'import') {
    for (const i of op.data?.items || []) add(i, 'photo');
    for (const p of op.data?.posts || []) add(p, 'image');
    add(op.data?.settings, 'logo');
  }
  return out;
}
