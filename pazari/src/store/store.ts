/* Pazari — gjendja e aplikacionit me sinkronizim në server (Netlify Functions + Blobs).
   - Çdo ndryshim aplikohet menjëherë në pajisje (optimist) dhe dërgohet te serveri në sfond.
   - Çdo pajisje ku hyni me të njëjtin përdorues tërheq ndryshimet automatikisht.
   - Pa internet: ndryshimet ruhen në pajisje dhe dërgohen sapo kthehet lidhja. */
import { useSyncExternalStore } from 'react';
import { apiCall, TOKEN_KEY } from '../api';
import type { ChatThread, DB, Item, ModuleKey, PlanKey, Post, Reservation, Session, Shop, ShopSettings, SyncState } from '../types';
import { isoToday, pad, shopStatus } from '../lib/format';

export { shopStatus };

const SESSION_KEY = 'pazari_session';
const NOTICE_KEY = 'pazari_notice';
const POLL_MS = 25000;

type Collection = 'items' | 'reservations' | 'chats' | 'posts';
type Op =
  | { t: 'upsert'; c: Collection; r: unknown; invoice?: boolean }
  | { t: 'delete'; c: Collection; id: string }
  | { t: 'settings'; patch: Partial<ShopSettings> }
  | { t: 'shop'; patch: Record<string, unknown> }
  | { t: 'import'; data: unknown };

const initialSync = (): SyncState => ({ mode: 'cloud', status: 'ok', lastSync: '', pending: 0, error: '', supabaseUrl: '', supabaseKey: '' });

let state: DB = { shops: [], sync: initialSync(), adminDefaultPassword: false };
let session: Session | null = null;
let version = '';
let queue: Op[] = [];
let flushing = false;
let pulling = false;
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let retryDelay = 5000;
let started = false;
let channel: BroadcastChannel | null = null;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useApp = (): DB => useSyncExternalStore(subscribe, () => state);
export const useSession = (): Session | null => useSyncExternalStore(subscribe, () => session);

function setState(next: DB) {
  state = next;
  saveCache();
  emit();
}
function setSync(patch: Partial<SyncState>) {
  state = { ...state, sync: { ...state.sync, ...patch } };
  emit();
}

/* ——— ruajtja lokale (cache + radha e ndryshimeve) ——— */
const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* hapësira e plotë */
    }
  },
  del: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  }
};
const scope = () => (session ? (session.role === 'admin' ? 'admin' : session.shopId) : '');
const cacheKey = () => `pazari_cache_${scope()}`;
const queueKey = () => `pazari_ops_${scope()}`;

function saveCache() {
  if (!session) return;
  ls.set(cacheKey(), JSON.stringify({ shops: state.shops, version, adminDefaultPassword: state.adminDefaultPassword }));
}
function loadCache() {
  const raw = ls.get(cacheKey());
  if (!raw) return false;
  try {
    const c = JSON.parse(raw);
    if (Array.isArray(c.shops)) {
      state = { ...state, shops: c.shops, adminDefaultPassword: !!c.adminDefaultPassword };
      version = c.version || '';
      return true;
    }
  } catch {
    /* cache e prishur */
  }
  return false;
}
const saveQueue = () => ls.set(queueKey(), JSON.stringify(queue));
function loadQueue() {
  try {
    queue = JSON.parse(ls.get(queueKey()) || '[]');
    if (!Array.isArray(queue)) queue = [];
  } catch {
    queue = [];
  }
}

function setNotice(msg: string) {
  try {
    sessionStorage.setItem(NOTICE_KEY, msg);
  } catch {
    /* ignore */
  }
}
export function consumeNotice(): string {
  try {
    const m = sessionStorage.getItem(NOTICE_KEY) || '';
    sessionStorage.removeItem(NOTICE_KEY);
    return m;
  } catch {
    return '';
  }
}

/* ——— sesioni ——— */
function saveSession(s: Session | null) {
  session = s;
  if (s) {
    ls.set(SESSION_KEY, JSON.stringify(s));
    ls.set(TOKEN_KEY, s.token);
  } else {
    ls.del(SESSION_KEY);
    ls.del(TOKEN_KEY);
  }
}

export function getShop(): Shop | null {
  if (!session || session.role !== 'shop') return null;
  return state.shops.find((s) => s.id === session!.shopId) || null;
}

function authFailed(r: { status: number; data: any }): boolean {
  if (r.status === 401) {
    setNotice('Sesioni ka skaduar. Hyni përsëri.');
    logout();
    return true;
  }
  if (r.status === 403 && r.data?.code === 'blocked') {
    setNotice(r.data.error || 'Llogaria është e bllokuar.');
    logout();
    return true;
  }
  return false;
}

export async function login(username: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const r = await apiCall('/api/login', { body: { username, password }, token: null });
  if (r.network) return { ok: false, error: 'Nuk u arrit serveri. Kontrolloni lidhjen me internetin.' };
  if (!r.ok) return { ok: false, error: r.data?.error || 'Gabim hyrjeje.' };
  state = { shops: [], sync: initialSync(), adminDefaultPassword: false };
  version = '';
  saveSession({ token: r.data.token, role: r.data.role, shopId: r.data.shopId || '', username: r.data.username });
  loadQueue();
  start();
  await pull(true);
  void flush();
  emit();
  return { ok: true };
}

export function logout() {
  clearTimeout(flushTimer);
  const key = cacheKey();
  if (session) ls.del(key);
  saveSession(null);
  version = '';
  state = { shops: [], sync: initialSync(), adminDefaultPassword: false };
  emit();
}

export async function initStore(): Promise<void> {
  const raw = ls.get(SESSION_KEY);
  if (raw) {
    try {
      session = JSON.parse(raw) as Session;
      ls.set(TOKEN_KEY, session.token);
    } catch {
      session = null;
    }
  }
  if (!session) return;
  loadQueue();
  const cached = loadCache();
  start();
  setSync({ pending: queue.length });
  if (cached) {
    void pull(true).then(() => flush());
  } else {
    await Promise.race([pull(true), new Promise((r) => setTimeout(r, 5000))]);
    void flush();
  }
}

/* ——— sinkronizimi ——— */
function start() {
  if (started) return;
  started = true;
  const tick = () => {
    if (document.visibilityState === 'visible') void flush().then(() => pull());
  };
  pollTimer = setInterval(tick, POLL_MS);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('focus', tick);
  window.addEventListener('online', () => void flush().then(() => pull(true)));
  window.addEventListener('offline', () => setSync({ status: 'offline' }));
  try {
    channel = new BroadcastChannel('pazari-sync');
    channel.onmessage = () => void pull(true);
  } catch {
    channel = null;
  }
  void pollTimer;
}

function applyServer(data: { version: string; shops: Shop[]; adminDefaultPassword?: boolean }) {
  version = data.version;
  state = {
    shops: data.shops,
    adminDefaultPassword: !!data.adminDefaultPassword,
    sync: { ...state.sync, status: 'ok', lastSync: new Date().toISOString(), pending: queue.length, error: '' }
  };
  saveCache();
  emit();
}

async function pull(force = false): Promise<void> {
  if (!session || pulling || flushing || queue.length) return;
  pulling = true;
  if (force) setSync({ status: 'sinkronizim' });
  const r = await apiCall(`/api/state?v=${encodeURIComponent(force ? '' : version)}`);
  pulling = false;
  if (!session) return;
  if (r.network) return setSync({ status: 'offline' });
  if (authFailed(r)) return;
  if (!r.ok) return setSync({ status: 'gabim', error: r.data?.error || 'Gabim sinkronizimi' });
  if (queue.length || flushing) return; // gjatë kohës u bë ndryshim lokal — mos e mbishkruaj
  if (r.data?.unchanged) return setSync({ status: 'ok', lastSync: new Date().toISOString(), error: '' });
  applyServer(r.data);
}

function compact(ops: Op[]): Op[] {
  const out: Op[] = [];
  for (const op of ops) {
    if (op.t === 'upsert') {
      const i = out.findIndex((o) => o.t === 'upsert' && o.c === op.c && (o.r as any)?.id === (op.r as any)?.id);
      if (i >= 0) {
        const prev = out[i] as Extract<Op, { t: 'upsert' }>;
        out[i] = { ...op, invoice: !!(op.invoice || prev.invoice) };
        continue;
      }
    }
    out.push(op);
  }
  return out;
}

export async function flush(): Promise<void> {
  if (!session || session.role !== 'shop' || flushing || !queue.length) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return setSync({ status: 'offline', pending: queue.length });
  flushing = true;
  setSync({ status: 'sinkronizim', pending: queue.length });
  const sent = queue.length > 50 ? queue.slice(0, 50) : queue.slice();
  const r = await apiCall('/api/shop/ops', { body: { ops: compact(sent) } });
  flushing = false;
  if (!session) return;
  if (r.network || r.status >= 500 || r.status === 409 || r.status === 429) {
    setSync({ status: r.network ? 'offline' : 'gabim', error: r.data?.error || '', pending: queue.length });
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => void flush(), retryDelay);
    retryDelay = Math.min(retryDelay * 2, 60000);
    return;
  }
  if (authFailed(r)) return;
  retryDelay = 5000;
  queue = queue.slice(sent.length);
  saveQueue();
  if (!r.ok) {
    // gabim validimi: ky grup hidhet poshtë që të mos bllokojë radhën; gjendja e serverit rikthehet
    setSync({ status: 'gabim', error: r.data?.error || 'Ndryshimi nuk u pranua nga serveri.', pending: queue.length });
    if (queue.length) return void flush();
    return void pull(true);
  }
  if (queue.length) return void flush();
  applyServer(r.data);
  channel?.postMessage('changed');
}

function enqueue(op: Op) {
  queue.push(op);
  saveQueue();
  setSync({ pending: queue.length, status: navigator.onLine === false ? 'offline' : 'sinkronizim' });
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flush(), 500);
}

export async function syncNow(): Promise<void> {
  await flush();
  await pull(true);
}

/* ——— ndryshime lokale (optimiste) ——— */
function mutateShop(fn: (s: Shop) => Shop) {
  if (!session || session.role !== 'shop') return;
  setState({ ...state, shops: state.shops.map((s) => (s.id === session!.shopId ? fn(s) : s)) });
}

function upsert<T extends { id: string }>(list: T[], rec: T): T[] {
  return list.some((x) => x.id === rec.id) ? list.map((x) => (x.id === rec.id ? rec : x)) : [...list, rec];
}

export function saveItem(_shopId: string, item: Item) {
  mutateShop((s) => ({ ...s, items: upsert(s.items, item) }));
  enqueue({ t: 'upsert', c: 'items', r: item });
}
export function deleteItem(_shopId: string, id: string) {
  mutateShop((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }));
  enqueue({ t: 'delete', c: 'items', id });
}

function maxSeq(list: string[], prefix: string): number {
  let m = 0;
  for (const v of list) {
    const x = new RegExp(`^${prefix}(\\d+)$`).exec(v || '');
    if (x) m = Math.max(m, Number(x[1]));
  }
  return m;
}
export function nextInvoiceNo(_shopId?: string): string {
  const s = getShop();
  return 'F-' + pad(maxSeq((s?.reservations || []).map((r) => r.invoiceNo), 'F-') + 1);
}

export function saveReservation(_shopId: string, res: Reservation, makeInvoice = false) {
  const s = getShop();
  if (!s) return;
  const existing = s.reservations.find((r) => r.id === res.id);
  const r: Reservation = { ...res };
  if (existing) {
    r.number = existing.number;
    r.invoiceNo = existing.invoiceNo;
    r.invoiceAt = existing.invoiceAt;
  } else if (!r.number || r.number === 'F-00000' || s.reservations.some((x) => x.number === r.number)) {
    r.number = 'R-' + pad(maxSeq(s.reservations.map((x) => x.number), 'R-') + 1);
  }
  if (makeInvoice && !r.invoiceNo) {
    r.invoiceNo = nextInvoiceNo();
    r.invoiceAt = isoToday();
  }
  mutateShop((sh) => ({ ...sh, reservations: upsert(sh.reservations, r) }));
  enqueue({ t: 'upsert', c: 'reservations', r, invoice: makeInvoice });
}
export function deleteReservation(_shopId: string, id: string) {
  mutateShop((s) => ({ ...s, reservations: s.reservations.filter((r) => r.id !== id) }));
  enqueue({ t: 'delete', c: 'reservations', id });
}

export function saveThread(_shopId: string, t: ChatThread) {
  mutateShop((s) => ({ ...s, chats: upsert(s.chats, t) }));
  enqueue({ t: 'upsert', c: 'chats', r: t });
}

export function savePost(_shopId: string, p: Post) {
  mutateShop((s) => ({ ...s, posts: upsert(s.posts, p) }));
  enqueue({ t: 'upsert', c: 'posts', r: p });
}
export function deletePost(_shopId: string, id: string) {
  mutateShop((s) => ({ ...s, posts: s.posts.filter((p) => p.id !== id) }));
  enqueue({ t: 'delete', c: 'posts', id });
}

export function updateShopSettings(_shopId: string, patch: Partial<ShopSettings>) {
  mutateShop((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  enqueue({ t: 'settings', patch });
}

/** Dyqani: ndryshon emrin, AI, Instagram. Administratori: ndryshon modulin. */
export function updateShop(id: string, patch: Partial<Shop>) {
  if (!session) return;
  if (session.role === 'admin') {
    setState({ ...state, shops: state.shops.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
    void adminCall(`/api/admin/shops/${id}`, 'PATCH', { module: patch.module, name: patch.name, active: patch.active, suspended: patch.suspended });
    return;
  }
  const allowed: Record<string, unknown> = {};
  for (const k of ['name', 'aiEnabled', 'aiAutoPost', 'aiKey', 'igToken', 'igUserId'] as const) if (k in patch) allowed[k] = (patch as any)[k];
  if ('items' in patch || 'reservations' in patch || 'chats' in patch || 'posts' in patch) {
    // fshirja/zëvendësimi në masë (Konfigurimi → Fshi të gjitha)
    mutateShop((s) => ({ ...s, ...patch }));
    const cur = getShop();
    enqueue({ t: 'import', data: { items: cur?.items, reservations: cur?.reservations, chats: cur?.chats, posts: cur?.posts } });
  }
  if (Object.keys(allowed).length) {
    mutateShop((s) => ({ ...s, ...(allowed as Partial<Shop>) }));
    enqueue({ t: 'shop', patch: allowed });
  }
}

/* ——— administratori ——— */
async function adminCall(path: string, method: string, body?: unknown): Promise<{ ok: boolean; error?: string; data?: any }> {
  const r = await apiCall(path, { method, body: body ?? {} });
  if (r.network) {
    setSync({ status: 'offline' });
    return { ok: false, error: 'Nuk u arrit serveri. Kontrolloni internetin.' };
  }
  if (authFailed(r)) return { ok: false, error: r.data?.error };
  if (!r.ok) {
    setSync({ status: 'gabim', error: r.data?.error || '' });
    void pull(true);
    return { ok: false, error: r.data?.error || 'Gabim' };
  }
  if (r.data?.shop) {
    const sh = r.data.shop as Shop;
    setState({ ...state, shops: upsert(state.shops, sh) });
    version = '';
  }
  setSync({ status: 'ok', lastSync: new Date().toISOString(), error: '' });
  return { ok: true, data: r.data };
}

export async function createShop(input: {
  name: string;
  module: ModuleKey;
  username: string;
  password: string;
  plan: PlanKey;
  price: number;
  paid: number;
  payDate: string;
  ownerName: string;
}): Promise<{ ok: boolean; error?: string }> {
  const r = await adminCall('/api/admin/shops', 'POST', input);
  return { ok: r.ok, error: r.error };
}

export function deleteShop(id: string) {
  setState({ ...state, shops: state.shops.filter((s) => s.id !== id) });
  void adminCall(`/api/admin/shops/${id}`, 'DELETE');
}

export function toggleShopActive(id: string) {
  const s = state.shops.find((x) => x.id === id);
  if (!s) return;
  const on = s.active && !s.suspended;
  const patch = on ? { active: false, suspended: false } : { active: true, suspended: false };
  setState({ ...state, shops: state.shops.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  void adminCall(`/api/admin/shops/${id}`, 'PATCH', patch);
}

export async function extendSubscription(id: string, plan: PlanKey, amount: number, method: string): Promise<{ ok: boolean; error?: string }> {
  const r = await adminCall(`/api/admin/shops/${id}/extend`, 'POST', { plan, amount, method });
  return { ok: r.ok, error: r.error };
}

/** Fjalëkalim i ri: administratori për një dyqan, ose dyqani për veten */
export async function resetShopPassword(id: string, password: string): Promise<string | undefined> {
  if (!session) return 'Hyni përsëri.';
  if (session.role === 'admin') {
    const r = await adminCall(`/api/admin/shops/${id}/password`, 'POST', { password });
    return r.ok ? undefined : r.error;
  }
  const r = await apiCall('/api/shop/password', { body: { password } });
  if (r.network) return 'Nuk u arrit serveri. Kontrolloni internetin.';
  if (!r.ok) return r.data?.error || 'Gabim';
  saveSession({ ...session, token: r.data.token });
  return undefined;
}

export async function changeAdminPassword(oldPassword: string, newPassword: string): Promise<string | undefined> {
  if (!session || session.role !== 'admin') return 'Vetëm administratori.';
  const r = await apiCall('/api/admin/password', { body: { oldPassword, newPassword } });
  if (r.network) return 'Nuk u arrit serveri. Kontrolloni internetin.';
  if (!r.ok) return r.data?.error || 'Gabim';
  saveSession({ ...session, token: r.data.token });
  setState({ ...state, adminDefaultPassword: false });
  return undefined;
}

export function generatePasswordPlain(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

/* ——— backup ——— */
export function exportBackup(): string {
  if (session?.role === 'shop') return JSON.stringify({ app: 'pazari', exportedAt: new Date().toISOString(), shop: getShop() }, null, 2);
  return JSON.stringify({ app: 'pazari', exportedAt: new Date().toISOString(), shops: state.shops }, null, 2);
}

/** Importon një backup (edhe nga versioni i vjetër lokal) në dyqanin aktual */
export async function importBackup(text: string): Promise<string | undefined> {
  const s = getShop();
  if (!s) return 'Hyni si dyqan për të importuar.';
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    return 'Skedari nuk është JSON i vlefshëm.';
  }
  let src: any = j?.shop || null;
  if (!src && Array.isArray(j?.shops)) {
    src = j.shops.find((x: any) => x?.id === s.id) || j.shops.find((x: any) => String(x?.username || '').toLowerCase() === s.username.toLowerCase()) || (j.shops.length === 1 ? j.shops[0] : null);
  }
  if (!src && (Array.isArray(j?.items) || Array.isArray(j?.reservations))) src = j;
  if (!src) return 'Nuk u gjet asnjë dyqan në këtë backup.';
  const data = { items: src.items || [], reservations: src.reservations || [], chats: src.chats || [], posts: src.posts || [], settings: src.settings };
  mutateShop((sh) => ({ ...sh, items: data.items, reservations: data.reservations, chats: data.chats, posts: data.posts }));
  enqueue({ t: 'import', data });
  await flush();
  return state.sync.status === 'gabim' ? state.sync.error : undefined;
}

/** Administratori: krijon dyqanet nga një backup i vjetër; kthen fjalëkalimet e përkohshme */
export async function importAccounts(text: string): Promise<{ error?: string; created: Array<{ name: string; username: string; password: string }>; skipped: Array<{ name: string; reason: string }> }> {
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    return { error: 'Skedari nuk është JSON i vlefshëm.', created: [], skipped: [] };
  }
  const shops = Array.isArray(j?.shops) ? j.shops : j?.shop ? [j.shop] : [];
  if (!shops.length) return { error: 'Nuk u gjet asnjë dyqan në këtë backup.', created: [], skipped: [] };
  const r = await apiCall('/api/admin/import', { body: { shops } });
  if (r.network) return { error: 'Nuk u arrit serveri.', created: [], skipped: [] };
  if (!r.ok) return { error: r.data?.error || 'Gabim', created: [], skipped: [] };
  await pull(true);
  return { created: r.data.created || [], skipped: r.data.skipped || [] };
}
