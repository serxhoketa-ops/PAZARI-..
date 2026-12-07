/* API-ja e Pazarit — e pavarur nga platforma (merr Request, kthen Response). */
import { createHash, randomBytes } from 'node:crypto';
import type { Shop, ShopSettings, SubPayment } from '../../src/types.ts';
import { PLAN_LABELS } from '../../src/types.ts';
import type { PlanKey } from '../../src/types.ts';
import { MODULES } from '../../src/data/modules.ts';
import { addMonths, pad, shopStatus } from '../../src/lib/format.ts';
import { buildSystemPrompt, generateReply } from '../../src/lib/ai.ts';
import type { KV } from './kv.ts';
import { hashPassword, pwVersion, randomPassword, signToken, verifyPassword, verifyToken } from './auth.ts';
import type { TokenPayload } from './auth.ts';
import {
  HttpError, applyDataOp, cleanSettingsPatch, cleanShopPatch, collectDataUrls, defaultSettings, emptyData, isDataOp, LIMITS, mediaUrl, str, num
} from './clean.ts';
import type { Data, Op, Profile } from './clean.ts';

export interface Env {
  ip: string;
  origin: string;
  env: Record<string, string | undefined>;
}

const TOKEN_DAYS = 30;
const MODULE_KEYS = MODULES.map((m) => m.key);

/** Data e sotme në Tiranë (serveri punon në UTC) */
export function todayTirane(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tirane', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  });
}

/* ——— konfigurimi i serverit (sekreti i sesioneve + fjalëkalimi i administratorit) ——— */
interface Config {
  secret: string;
  adminHash: string;
  adminDefault: boolean;
}

async function getConfig(kv: KV, env: Env): Promise<Config> {
  let cur = await kv.getJSON<Config>('config');
  if (!cur) {
    const fresh: Config = {
      secret: randomBytes(32).toString('hex'),
      adminHash: hashPassword(env.env.ADMIN_PASSWORD || 'admin123'),
      adminDefault: !env.env.ADMIN_PASSWORD
    };
    await kv.casJSON('config', fresh, null);
    cur = await kv.getJSON<Config>('config');
    if (!cur) throw new HttpError(500, 'Konfigurimi i serverit dështoi.');
  }
  return { ...cur.data, secret: env.env.SESSION_SECRET || cur.data.secret };
}

/* ——— ruajtje me shkrim optimist (CAS) ——— */
async function updateJSON<T>(kv: KV, key: string, fn: (doc: T) => T | void, notFound = 'Nuk u gjet.'): Promise<T> {
  for (let i = 0; i < 10; i++) {
    const cur = await kv.getJSON<T>(key);
    if (!cur) throw new HttpError(404, notFound);
    const doc = structuredClone(cur.data);
    const out = fn(doc);
    const next = (out === undefined ? doc : out) as T;
    if (await kv.casJSON(key, next, cur.etag)) return next;
    await sleep(15 + Math.random() * 60);
  }
  throw new HttpError(409, 'Ruajtja u ndërpre nga një ndryshim tjetër. Provoni përsëri.');
}

const pKey = (id: string) => `profile:${id}`;
const dKey = (id: string) => `data:${id}`;
const uKey = (u: string) => `user:${u.toLowerCase()}`;

async function loadShop(kv: KV, id: string): Promise<{ profile: Profile; data: Data; version: string } | null> {
  const [p, d] = await Promise.all([kv.getJSON<Profile>(pKey(id)), kv.getJSON<Data>(dKey(id))]);
  if (!p) return null;
  const data = d?.data || emptyData();
  data.seq ||= { res: 0, inv: 0 };
  return { profile: p.data, data, version: `${p.etag}|${d?.etag || ''}` };
}

/** Shop i plotë për pronarin (pa hash fjalëkalimi) */
function ownerShop(p: Profile, d: Data): Shop {
  const { passHash: _h, ...rest } = p;
  return { ...rest, items: d.items, reservations: d.reservations, chats: d.chats, posts: d.posts };
}

/** Pamja e administratorit: pa të dhëna private të dyqanit dhe pa çelësa */
function adminShop(p: Profile): Shop {
  const { passHash: _h, ...rest } = p;
  return { ...rest, aiKey: '', igToken: '', igUserId: '', items: [], reservations: [], chats: [], posts: [] };
}

/* ——— autentikimi ——— */
type Principal = { role: 'admin'; username: string; cfg: Config } | { role: 'shop'; username: string; shopId: string; profile: Profile; cfg: Config };

function bearer(req: Request): string {
  const h = req.headers.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

export function blockedReason(p: Profile, today: string): string {
  const st = shopStatus(p, today);
  if (st === 'çaktivizuar') return 'Llogaria është çaktivizuar. Kontaktoni administratorin.';
  if (st === 'skaduar') return 'Abonimi ka skaduar. Kontaktoni administratorin për pagesën e radhës.';
  return '';
}

async function authenticate(req: Request, kv: KV, env: Env): Promise<Principal> {
  const cfg = await getConfig(kv, env);
  const payload = verifyToken(bearer(req), cfg.secret);
  if (!payload) throw new HttpError(401, 'Sesioni ka skaduar. Hyni përsëri.', 'auth');
  if (payload.r === 'admin') {
    if (payload.pv !== pwVersion(cfg.adminHash)) throw new HttpError(401, 'Sesioni ka skaduar. Hyni përsëri.', 'auth');
    return { role: 'admin', username: 'admin', cfg };
  }
  const cur = await kv.getJSON<Profile>(pKey(payload.s));
  if (!cur || payload.pv !== pwVersion(cur.data.passHash)) throw new HttpError(401, 'Sesioni ka skaduar. Hyni përsëri.', 'auth');
  const why = blockedReason(cur.data, todayTirane());
  if (why) throw new HttpError(403, why, 'blocked');
  return { role: 'shop', username: cur.data.username, shopId: cur.data.id, profile: cur.data, cfg };
}

const needAdmin = (p: Principal) => {
  if (p.role !== 'admin') throw new HttpError(403, 'Vetëm administratori ka akses.');
  return p;
};
const needShop = (p: Principal) => {
  if (p.role !== 'shop') throw new HttpError(403, 'Vetëm dyqani ka akses.');
  return p;
};

function issue(cfg: Config, p: TokenPayload['r'], shopId: string, username: string, hash: string): string {
  return signToken({ r: p, s: shopId, u: username, e: Date.now() + TOKEN_DAYS * 86400000, pv: pwVersion(hash) }, cfg.secret);
}

/* ——— kufizim kërkesash ——— */
async function allow(kv: KV, key: string, max: number, windowSec: number): Promise<boolean> {
  const k = 'rl:' + createHash('sha1').update(key).digest('hex');
  const now = Date.now();
  const cur = await kv.getJSON<{ t: number; n: number }>(k);
  if (!cur || now - cur.data.t > windowSec * 1000) {
    await kv.putJSON(k, { t: now, n: 1 });
    return true;
  }
  if (cur.data.n >= max) return false;
  await kv.putJSON(k, { t: cur.data.t, n: cur.data.n + 1 });
  return true;
}

/* ——— media ——— */
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

async function saveMedia(kv: KV, shopId: string, dataUrl: string): Promise<string> {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Format i pavlefshëm fotoje (lejohen JPG, PNG, WEBP, GIF).');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) throw new HttpError(413, 'Foto është shumë e madhe (maksimumi 4 MB).');
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 32);
  const key = `media:${shopId}:${hash}`;
  if (!(await kv.hasBin(key))) await kv.putBin(key, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, m[1]);
  return `/api/media/${shopId}/${hash}.${EXT[m[1]]}`;
}

async function resolveMedia(kv: KV, shopId: string, ops: Op[]) {
  for (const op of ops) for (const ref of collectDataUrls(op)) ref.set(await saveMedia(kv, shopId, ref.get()));
}

/* ——— AI ——— */
async function smartReply(shop: Shop, text: string, env: Env): Promise<string> {
  const key = shop.aiKey || env.env.OPENAI_API_KEY;
  if (!key) return generateReply(shop, text, todayTirane());
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: env.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.4,
        max_tokens: 350,
        messages: [
          { role: 'system', content: buildSystemPrompt(shop, text, todayTirane()) },
          { role: 'user', content: text }
        ]
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (res.ok) {
      const j: any = await res.json();
      const out = j?.choices?.[0]?.message?.content;
      if (typeof out === 'string' && out.trim()) return out.trim();
    }
  } catch {
    /* kalon te rregullat */
  }
  return generateReply(shop, text, todayTirane());
}

/* ——— abonimi ——— */
async function claimSubInvoice(kv: KV): Promise<string> {
  const hint = (await kv.getJSON<{ n: number }>('seq:ab'))?.data.n || 0;
  for (let n = hint + 1; n < hint + 500; n++) {
    if (await kv.casJSON(`claim:ab:${n}`, { at: Date.now() }, null)) {
      await kv.putJSON('seq:ab', { n });
      return `AB-${pad(n)}`;
    }
  }
  throw new HttpError(500, 'Numri i faturës nuk u caktua.');
}

const PLANS = Object.keys(PLAN_LABELS) as PlanKey[];

async function makePayment(kv: KV, amount: number, method: string, from: string, to: string, today: string): Promise<SubPayment> {
  return { id: 'sp_' + randomBytes(6).toString('hex'), invoiceNo: await claimSubInvoice(kv), amount, date: today, method, periodFrom: from, periodTo: to };
}

async function createShopRecord(
  kv: KV,
  input: { name: string; module: string; username: string; password: string; plan: PlanKey; price: number; paid: number; payDate: string; ownerName: string; method?: string }
): Promise<Profile> {
  const today = todayTirane();
  const username = input.username.trim();
  if (!input.name) throw new HttpError(400, 'Shkruani emrin e dyqanit.');
  if (!/^\S{3,80}$/.test(username) || username.toLowerCase() === 'admin') throw new HttpError(400, 'Username i pavlefshëm (minimumi 3 shenja, pa hapësira).');
  if (input.password.length < 6) throw new HttpError(400, 'Fjalëkalimi duhet të ketë të paktën 6 shenja.');
  const id = 'shop_' + randomBytes(5).toString('hex');
  const claimed = await kv.casJSON(uKey(username), { id }, null);
  if (!claimed) throw new HttpError(409, 'Ky username ekziston tashmë.');
  const plan = PLAN_LABELS[input.plan];
  const payDate = /^\d{4}-\d{2}-\d{2}$/.test(input.payDate) ? input.payDate : today;
  const expiresAt = addMonths(payDate, plan.months);
  const payments = input.paid > 0 ? [await makePayment(kv, input.paid, input.method || 'Para në dorë', payDate, expiresAt, payDate)] : [];
  const profile: Profile = {
    id,
    name: input.name,
    module: (MODULE_KEYS as string[]).includes(input.module) ? (input.module as Profile['module']) : MODULE_KEYS[0],
    username,
    passHash: hashPassword(input.password),
    active: true,
    suspended: false,
    createdAt: today,
    subscription: { plan: input.plan, price: input.price, startedAt: payDate, expiresAt, payments },
    settings: defaultSettings(input.ownerName),
    aiEnabled: true,
    aiAutoPost: false,
    aiKey: '',
    igToken: '',
    igUserId: ''
  };
  await kv.putJSON(pKey(id), profile);
  await kv.putJSON(dKey(id), emptyData());
  return profile;
}

/* ——— ruterat ——— */
type Handler = (ctx: { req: Request; kv: KV; env: Env; params: string[]; url: URL; body: any }) => Promise<Response>;

const routes: Array<{ method: string; re: RegExp; auth: 'none' | 'any'; h: Handler }> = [];
const route = (method: string, pattern: string, auth: 'none' | 'any', h: Handler) =>
  routes.push({ method, re: new RegExp('^' + pattern.replace(/:[a-z]+/gi, '([^/]+)') + '/?$'), auth, h });

/* — hyrja — */
route('POST', '/api/login', 'none', async ({ kv, env, body }) => {
  const username = str(body?.username, 80).toLowerCase();
  const password = typeof body?.password === 'string' ? body.password.slice(0, 200) : '';
  if (!username || !password) throw new HttpError(400, 'Shkruani përdoruesin dhe fjalëkalimin.');
  if (!(await allow(kv, `login:${env.ip}:${username}`, 8, 900))) throw new HttpError(429, 'Shumë përpjekje. Provoni pas 15 minutash.');
  const cfg = await getConfig(kv, env);
  const bad = async () => {
    await sleep(500);
    return new HttpError(401, 'Përdoruesi ose fjalëkalimi është i gabuar.');
  };
  if (username === 'admin') {
    if (!verifyPassword(password, cfg.adminHash)) throw await bad();
    return json(200, { token: issue(cfg, 'admin', '', 'admin', cfg.adminHash), role: 'admin', shopId: '', username: 'admin' });
  }
  const ref = await kv.getJSON<{ id: string }>(uKey(username));
  const prof = ref ? (await kv.getJSON<Profile>(pKey(ref.data.id)))?.data : null;
  if (!prof || !verifyPassword(password, prof.passHash)) throw await bad();
  const why = blockedReason(prof, todayTirane());
  if (why) throw new HttpError(403, why, 'blocked');
  return json(200, { token: issue(cfg, 'shop', prof.id, prof.username, prof.passHash), role: 'shop', shopId: prof.id, username: prof.username });
});

/* — gjendja — */
route('GET', '/api/state', 'any', async ({ kv, env, req, url }) => {
  const me = await authenticate(req, kv, env);
  const since = url.searchParams.get('v') || '';
  if (me.role === 'admin') {
    const ids = (await kv.list('profile:')).map((k) => k.slice('profile:'.length));
    const docs = (await Promise.all(ids.map((id) => kv.getJSON<Profile>(pKey(id))))).filter(Boolean) as Array<{ data: Profile; etag: string }>;
    docs.sort((a, b) => a.data.createdAt.localeCompare(b.data.createdAt) || a.data.name.localeCompare(b.data.name));
    const version = 'A|' + docs.map((d) => d.data.id + ':' + d.etag).join(',') + '|' + (me.cfg.adminDefault ? 'd' : '');
    if (since === version) return json(200, { unchanged: true });
    return json(200, { version, shops: docs.map((d) => adminShop(d.data)), adminDefaultPassword: me.cfg.adminDefault });
  }
  const [pe, de] = await Promise.all([kv.etag(pKey(me.shopId)), kv.etag(dKey(me.shopId))]);
  const ver = `${pe}|${de || ''}`;
  if (since && since === ver) return json(200, { unchanged: true });
  const s = await loadShop(kv, me.shopId);
  if (!s) throw new HttpError(404, 'Dyqani nuk u gjet.');
  return json(200, { version: s.version, shops: [ownerShop(s.profile, s.data)] });
});

/* — operacionet e dyqanit — */
route('POST', '/api/shop/ops', 'any', async ({ kv, env, req, body }) => {
  const me = needShop(await authenticate(req, kv, env));
  const ops: Op[] = Array.isArray(body?.ops) ? body.ops.slice(0, 100) : [];
  if (!ops.length) throw new HttpError(400, 'Asnjë operacion.');
  for (const op of ops) if (!op || typeof op !== 'object' || !['upsert', 'delete', 'settings', 'shop', 'import'].includes((op as any).t)) throw new HttpError(400, 'Operacion i pavlefshëm.');
  await resolveMedia(kv, me.shopId, ops);
  const today = todayTirane();

  const dataOps = ops.filter(isDataOp);
  if (dataOps.length) {
    await updateJSON<Data>(
      kv,
      dKey(me.shopId),
      (d) => {
        d.seq ||= { res: 0, inv: 0 };
        for (const op of dataOps) applyDataOp(d, op, today);
        return d;
      },
      'Dyqani nuk u gjet.'
    );
  }
  const profOps = ops.filter((o) => o.t === 'settings' || o.t === 'shop' || (o.t === 'import' && (o as any).data?.settings));
  if (profOps.length) {
    await updateJSON<Profile>(kv, pKey(me.shopId), (p) => {
      for (const op of profOps) {
        if (op.t === 'settings') Object.assign(p.settings, cleanSettingsPatch(op.patch));
        else if (op.t === 'shop') Object.assign(p, cleanShopPatch(op.patch));
        else if (op.t === 'import') {
          Object.assign(p.settings, cleanSettingsPatch((op as any).data.settings));
        }
      }
      return p;
    });
  }
  const s = await loadShop(kv, me.shopId);
  return json(200, { version: s!.version, shops: [ownerShop(s!.profile, s!.data)] });
});

route('POST', '/api/shop/password', 'any', async ({ kv, env, req, body }) => {
  const me = needShop(await authenticate(req, kv, env));
  const pw = typeof body?.password === 'string' ? body.password : '';
  if (pw.length < 6) throw new HttpError(400, 'Fjalëkalimi duhet të ketë të paktën 6 shenja.');
  const p = await updateJSON<Profile>(kv, pKey(me.shopId), (x) => {
    x.passHash = hashPassword(pw);
    return x;
  });
  return json(200, { ok: true, token: issue(me.cfg, 'shop', p.id, p.username, p.passHash) });
});

/* — media — */
route('POST', '/api/media', 'any', async ({ kv, env, req, body }) => {
  const me = needShop(await authenticate(req, kv, env));
  return json(200, { url: await saveMedia(kv, me.shopId, String(body?.dataUrl || '')) });
});

route('GET', '/api/media/:shop/:file', 'none', async ({ kv, params }) => {
  const [shopId, file] = params;
  const hash = file.replace(/\.\w+$/, '');
  if (!/^[\w-]+$/.test(shopId) || !/^[a-f0-9]{32}$/.test(hash)) return new Response('Not found', { status: 404 });
  const m = await kv.getBin(`media:${shopId}:${hash}`);
  if (!m) return new Response('Not found', { status: 404 });
  return new Response(m.data, {
    headers: { 'Content-Type': m.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' }
  });
});

/* — AI & Instagram — */
route('POST', '/api/ai/reply', 'any', async ({ kv, env, req, body }) => {
  const me = needShop(await authenticate(req, kv, env));
  const text = str(body?.text, 1000);
  if (!text) throw new HttpError(400, 'Mesazh bosh.');
  if (!(await allow(kv, `ai:${me.shopId}`, 60, 3600))) throw new HttpError(429, 'Kufiri i përgjigjeve AI për orën u arrit.');
  const s = await loadShop(kv, me.shopId);
  return json(200, { reply: await smartReply(ownerShop(s!.profile, s!.data), text, env) });
});

const GRAPH = 'https://graph.facebook.com/v21.0';

route('POST', '/api/ig/test', 'any', async ({ kv, env, req, body }) => {
  needShop(await authenticate(req, kv, env));
  const token = str(body?.token, 800);
  const userId = str(body?.userId, 60);
  if (!token || !userId) return json(200, { ok: false, message: 'Vendosni Access Token dhe User ID.' });
  try {
    const r = await fetch(`${GRAPH}/${encodeURIComponent(userId)}?fields=username&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(12000) });
    const j: any = await r.json();
    if (r.ok && j.username) return json(200, { ok: true, message: `Lidhja u krye: @${j.username}` });
    return json(200, { ok: false, message: j?.error?.message || 'Lidhja dështoi.' });
  } catch {
    return json(200, { ok: false, message: 'Meta nuk u arrit. Provoni përsëri.' });
  }
});

route('POST', '/api/ig/publish', 'any', async ({ kv, env, req, body }) => {
  needShop(await authenticate(req, kv, env));
  const token = str(body?.token, 800);
  const userId = str(body?.userId, 60);
  const imageUrl = str(body?.imageUrl, 600);
  const caption = str(body?.caption, 2200);
  if (!/^https:\/\//.test(imageUrl)) return json(200, { ok: false, message: 'Instagram kërkon URL publike me HTTPS (përdoreni faqen e publikuar në Netlify).' });
  try {
    const c = await fetch(`${GRAPH}/${encodeURIComponent(userId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ image_url: imageUrl, caption, access_token: token }),
      signal: AbortSignal.timeout(20000)
    });
    const cj: any = await c.json();
    if (!c.ok || !cj.id) return json(200, { ok: false, message: cj?.error?.message || 'Krijimi i postimit dështoi.' });
    let last = 'Publikimi dështoi.';
    for (let i = 0; i < 5; i++) {
      const p = await fetch(`${GRAPH}/${encodeURIComponent(userId)}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ creation_id: cj.id, access_token: token }),
        signal: AbortSignal.timeout(20000)
      });
      const pj: any = await p.json();
      if (p.ok && pj.id) return json(200, { ok: true, id: pj.id });
      last = pj?.error?.message || last;
      await sleep(1500);
    }
    return json(200, { ok: false, message: last });
  } catch {
    return json(200, { ok: false, message: 'Meta nuk u arrit. Provoni përsëri.' });
  }
});

/* — faqja publike — */
route('GET', '/api/public/:shop', 'none', async ({ kv, params }) => {
  const s = await loadShop(kv, params[0]);
  if (!s || blockedReason(s.profile, todayTirane())) return json(404, { error: 'Dyqani nuk u gjet.' });
  const { profile: p, data: d } = s;
  const st = p.settings;
  return json(200, {
    shop: {
      id: p.id,
      name: p.name,
      module: p.module,
      settings: { color: st.color, logo: st.logo, phone: st.phone, instagram: st.instagram, address: st.address, currency: st.currency, whatsappCode: st.whatsappCode, ownerName: st.ownerName },
      aiEnabled: p.aiEnabled,
      posts: d.posts.filter((x) => x.status !== 'draft').slice(-9).reverse().map((x) => ({ id: x.id, image: x.image, caption: x.caption, likes: x.likes, comments: x.comments, publishedAt: x.publishedAt, scheduledAt: x.scheduledAt })),
      items: d.items.slice(0, 12).map((i) => ({ id: i.id, code: i.code, name: i.name, size: i.size, color: i.color, kind: i.kind, price: i.price, photo: i.photo, status: i.status }))
    }
  });
});

route('POST', '/api/public/:shop/message', 'none', async ({ kv, env, params, body }) => {
  const shopId = params[0];
  const s = await loadShop(kv, shopId);
  if (!s || blockedReason(s.profile, todayTirane())) throw new HttpError(404, 'Dyqani nuk u gjet.');
  if (!(await allow(kv, `msg:${env.ip}:${shopId}`, 12, 600))) throw new HttpError(429, 'Shumë mesazhe. Provoni pak më vonë.');
  const name = str(body?.name, 80) || 'Klient faqjeje';
  const phone = str(body?.phone, 40);
  const text = str(body?.text, 1000) || `Përshëndetje! Jam ${name}, më intereson një artikull.`;
  const shop = ownerShop(s.profile, s.data);
  const reply = s.profile.aiEnabled ? await smartReply(shop, text, env) : '';
  const now = new Date();
  const mk = (from: 'klient' | 'ai', t: string, off: number) => ({ id: 'm_' + randomBytes(6).toString('hex'), from, text: t, at: new Date(now.getTime() + off).toISOString() });
  await updateJSON<Data>(kv, dKey(shopId), (d) => {
    const msgs = [mk('klient', text, 0), ...(reply ? [mk('ai', reply, 1)] : [])];
    const t = phone ? d.chats.find((c) => c.phone === phone) : undefined;
    if (t) {
      t.messages = [...t.messages, ...msgs].slice(-LIMITS.messages);
      t.unread += 1;
    } else {
      if (d.chats.length >= LIMITS.chats) throw new HttpError(429, 'Kutia e mesazheve është plot. Na kontaktoni me telefon.');
      d.chats.push({ id: 'chat_' + randomBytes(6).toString('hex'), name, phone, channel: 'faqja', avatar: name.slice(0, 1).toUpperCase(), unread: 1, autoReply: true, messages: msgs, createdAt: now.toISOString() });
    }
    return d;
  });
  return json(200, { ok: true, reply: reply || 'Faleminderit! Do t\'ju kthejmë përgjigje shumë shpejt.' });
});

/* — administratori — */
route('POST', '/api/admin/shops', 'any', async ({ kv, env, req, body }) => {
  needAdmin(await authenticate(req, kv, env));
  const plan = PLANS.includes(body?.plan) ? (body.plan as PlanKey) : '1m';
  const p = await createShopRecord(kv, {
    name: str(body?.name, 80),
    module: str(body?.module, 40),
    username: str(body?.username, 80),
    password: typeof body?.password === 'string' ? body.password.slice(0, 200) : '',
    plan,
    price: num(body?.price),
    paid: num(body?.paid),
    payDate: str(body?.payDate, 10),
    ownerName: str(body?.ownerName, 80),
    method: str(body?.method, 40)
  });
  return json(200, { shop: adminShop(p) });
});

route('PATCH', '/api/admin/shops/:id', 'any', async ({ kv, env, req, params, body }) => {
  needAdmin(await authenticate(req, kv, env));
  const p = await updateJSON<Profile>(kv, pKey(params[0]), (x) => {
    if (typeof body?.module === 'string' && (MODULE_KEYS as string[]).includes(body.module)) x.module = body.module as Profile['module'];
    if (typeof body?.name === 'string' && str(body.name, 80)) x.name = str(body.name, 80);
    if (typeof body?.active === 'boolean') x.active = body.active;
    if (typeof body?.suspended === 'boolean') x.suspended = body.suspended;
    return x;
  });
  return json(200, { shop: adminShop(p) });
});

route('DELETE', '/api/admin/shops/:id', 'any', async ({ kv, env, req, params }) => {
  needAdmin(await authenticate(req, kv, env));
  const id = params[0];
  const cur = await kv.getJSON<Profile>(pKey(id));
  if (!cur) throw new HttpError(404, 'Dyqani nuk u gjet.');
  await kv.del(pKey(id));
  await kv.del(dKey(id));
  await kv.del(uKey(cur.data.username));
  for (const k of await kv.list(`media:${id}:`)) await kv.del(k);
  return json(200, { ok: true });
});

route('POST', '/api/admin/shops/:id/extend', 'any', async ({ kv, env, req, params, body }) => {
  needAdmin(await authenticate(req, kv, env));
  const plan = PLANS.includes(body?.plan) ? (body.plan as PlanKey) : '1m';
  const amount = num(body?.amount);
  const method = str(body?.method, 40) || 'Para në dorë';
  const today = todayTirane();
  const cur = await kv.getJSON<Profile>(pKey(params[0]));
  if (!cur) throw new HttpError(404, 'Dyqani nuk u gjet.');
  const base = cur.data.subscription.expiresAt > today ? cur.data.subscription.expiresAt : today;
  const to = addMonths(base, PLAN_LABELS[plan].months);
  const pay = await makePayment(kv, amount, method, base, to, today);
  const p = await updateJSON<Profile>(kv, pKey(params[0]), (x) => {
    const b = x.subscription.expiresAt > today ? x.subscription.expiresAt : today;
    x.subscription.plan = plan;
    x.subscription.price = amount;
    x.subscription.expiresAt = addMonths(b, PLAN_LABELS[plan].months);
    x.subscription.payments = [...x.subscription.payments, { ...pay, periodFrom: b, periodTo: x.subscription.expiresAt }];
    return x;
  });
  return json(200, { shop: adminShop(p) });
});

route('POST', '/api/admin/shops/:id/password', 'any', async ({ kv, env, req, params, body }) => {
  needAdmin(await authenticate(req, kv, env));
  const pw = typeof body?.password === 'string' ? body.password : '';
  if (pw.length < 6) throw new HttpError(400, 'Fjalëkalimi duhet të ketë të paktën 6 shenja.');
  await updateJSON<Profile>(kv, pKey(params[0]), (x) => {
    x.passHash = hashPassword(pw);
    return x;
  });
  return json(200, { ok: true });
});

route('POST', '/api/admin/password', 'any', async ({ kv, env, req, body }) => {
  const me = needAdmin(await authenticate(req, kv, env));
  const oldPw = typeof body?.oldPassword === 'string' ? body.oldPassword : '';
  const newPw = typeof body?.newPassword === 'string' ? body.newPassword : '';
  if (!verifyPassword(oldPw, me.cfg.adminHash)) throw new HttpError(400, 'Fjalëkalimi aktual është i gabuar.');
  if (newPw.length < 6) throw new HttpError(400, 'Fjalëkalimi i ri duhet të ketë të paktën 6 shenja.');
  const raw = (await kv.getJSON<Config>('config'))!;
  const next: Config = { ...raw.data, adminHash: hashPassword(newPw), adminDefault: false };
  if (!(await kv.casJSON('config', next, raw.etag))) throw new HttpError(409, 'Provoni përsëri.');
  return json(200, { ok: true, token: issue({ ...me.cfg, adminHash: next.adminHash }, 'admin', '', 'admin', next.adminHash) });
});

/** Importi i një backup-i të vjetër (aplikacioni lokal): krijon dyqanet që mungojnë me fjalëkalim të përkohshëm */
route('POST', '/api/admin/import', 'any', async ({ kv, env, req, body }) => {
  needAdmin(await authenticate(req, kv, env));
  const list: any[] = Array.isArray(body?.shops) ? body.shops.slice(0, 200) : [];
  const created: Array<{ name: string; username: string; password: string }> = [];
  const skipped: Array<{ name: string; reason: string }> = [];
  const today = todayTirane();
  for (const s of list) {
    const name = str(s?.name, 80);
    const username = str(s?.username, 80);
    try {
      const password = randomPassword(10);
      const plan = PLANS.includes(s?.subscription?.plan) ? (s.subscription.plan as PlanKey) : '1m';
      const p = await createShopRecord(kv, { name, module: str(s?.module, 40), username, password, plan, price: num(s?.subscription?.price), paid: 0, payDate: today, ownerName: str(s?.settings?.ownerName, 80) });
      const exp = /^\d{4}-\d{2}-\d{2}/.test(s?.subscription?.expiresAt || '') ? String(s.subscription.expiresAt).slice(0, 10) : p.subscription.expiresAt;
      const ops: Op[] = [{ t: 'import', data: { items: s.items, reservations: s.reservations, chats: s.chats, posts: s.posts, settings: s.settings } }];
      await resolveMedia(kv, p.id, ops);
      await updateJSON<Data>(kv, dKey(p.id), (d) => {
        applyDataOp(d, ops[0], today);
        return d;
      });
      await updateJSON<Profile>(kv, pKey(p.id), (x) => {
        x.subscription.expiresAt = exp;
        x.subscription.startedAt = /^\d{4}-\d{2}-\d{2}/.test(s?.subscription?.startedAt || '') ? String(s.subscription.startedAt).slice(0, 10) : x.subscription.startedAt;
        Object.assign(x.settings, cleanSettingsPatch(s?.settings));
        Object.assign(x, cleanShopPatch({ aiEnabled: s?.aiEnabled ?? true }));
        return x;
      });
      created.push({ name, username, password });
    } catch (e) {
      skipped.push({ name: name || username || '?', reason: e instanceof HttpError ? e.message : 'Gabim' });
    }
  }
  return json(200, { created, skipped });
});

/* ——— hyrja kryesore ——— */
export async function handle(req: Request, kv: KV, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  try {
    const len = Number(req.headers.get('content-length') || 0);
    if (len > 5.5 * 1024 * 1024) throw new HttpError(413, 'Kërkesa është shumë e madhe.');
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(path);
      if (!m) continue;
      let body: any = null;
      if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') {
        try {
          body = await req.json();
        } catch {
          body = null;
        }
      }
      return await r.h({ req, kv, env, params: m.slice(1).map(decodeURIComponent), url, body });
    }
    return json(404, { error: 'Rruga nuk ekziston.' });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message, code: e.code });
    console.error('API error', e);
    return json(500, { error: 'Gabim i brendshëm i serverit.' });
  }
}

export { mediaUrl };
export type { ShopSettings };
