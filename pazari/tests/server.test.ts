/* Testet e serverit (pa Netlify): node tests/server.test.ts  — kërkon Node ≥ 22.18 */
import assert from 'node:assert/strict';
import { handle } from '../netlify/lib/core.ts';
import { memoryKV } from './memory-kv.ts';

const kv = memoryKV();
const env = { ip: '1.2.3.4', origin: 'https://x.netlify.app', env: {} as Record<string, string | undefined> };

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await handle(
    new Request('https://x.netlify.app' + path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined
    }),
    kv,
    env
  );
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, json: ct.includes('json') ? await res.json() : null, res };
}

let passed = 0;
async function t(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log('  ✓', name);
}

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
let admin = '';
let shopTok = '';
let shopId = '';

console.log('Pazari server');

await t('hyrja e adminit me fjalëkalimin fillestar + paralajmërim', async () => {
  const bad = await call('POST', '/api/login', { username: 'admin', password: 'gabim' });
  assert.equal(bad.status, 401);
  const r = await call('POST', '/api/login', { username: 'admin', password: 'admin123' });
  assert.equal(r.status, 200);
  admin = r.json.token;
  const st = await call('GET', '/api/state', undefined, admin);
  assert.equal(st.json.adminDefaultPassword, true);
});

await t('pa token → 401', async () => {
  assert.equal((await call('GET', '/api/state')).status, 401);
});

await t('admini krijon dyqan; username i dyfishtë refuzohet', async () => {
  const r = await call('POST', '/api/admin/shops', { name: 'ALTE', module: 'veshje_femrash', username: 'Eris@Gmail.com', password: 'sekret1', plan: '1m', price: 1500, paid: 1500, payDate: new Date().toISOString().slice(0, 10), ownerName: 'Eris' }, admin);
  assert.equal(r.status, 200);
  shopId = r.json.shop.id;
  assert.equal(r.json.shop.subscription.payments[0].invoiceNo, 'AB-00001');
  assert.equal(r.json.shop.passHash, undefined);
  const dup = await call('POST', '/api/admin/shops', { name: 'X', username: 'eris@gmail.com', password: 'sekret1', plan: '1m' }, admin);
  assert.equal(dup.status, 409);
  const weak = await call('POST', '/api/admin/shops', { name: 'X', username: 'abc', password: '123', plan: '1m' }, admin);
  assert.equal(weak.status, 400);
});

await t('dyqani hyn (username pa rëndësi shkronjash) dhe sheh vetëm të dhënat e veta', async () => {
  const bad = await call('POST', '/api/login', { username: 'eris@gmail.com', password: 'gabim' });
  assert.equal(bad.status, 401);
  const r = await call('POST', '/api/login', { username: 'ERIS@gmail.com', password: 'sekret1' });
  assert.equal(r.status, 200);
  shopTok = r.json.token;
  const st = await call('GET', '/api/state', undefined, shopTok);
  assert.equal(st.json.shops.length, 1);
  assert.equal(st.json.shops[0].passHash, undefined);
  const again = await call('GET', `/api/state?v=${encodeURIComponent(st.json.version)}`, undefined, shopTok);
  assert.equal(again.json.unchanged, true);
});

await t('dyqani nuk ka akses te rrugët e adminit', async () => {
  assert.equal((await call('POST', '/api/admin/shops', { name: 'Z', username: 'zzz', password: '123456', plan: '1m' }, shopTok)).status, 403);
  assert.equal((await call('DELETE', `/api/admin/shops/${shopId}`, undefined, shopTok)).status, 403);
});

await t('artikull me foto → foto ruhet si media me URL publike', async () => {
  const r = await call('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'items', r: { id: 'item_1', code: 'F-001', name: 'Fustan i kuq', size: 'M', color: 'e kuqe', kind: 'fustan', price: 3000, status: 'lire', photo: png } }] }, shopTok);
  assert.equal(r.status, 200);
  const item = r.json.shops[0].items[0];
  assert.match(item.photo, /^\/api\/media\/shop_[a-f0-9]+\/[a-f0-9]{32}\.png$/);
  const m = await call('GET', item.photo);
  assert.equal(m.status, 200);
  assert.equal(m.res.headers.get('content-type'), 'image/png');
  assert.equal((await call('GET', '/api/media/' + shopId + '/' + 'f'.repeat(32) + '.png')).status, 404);
});

await t('rezervim: numër automatik R-00001, faturë F-00001, numra unikë edhe me konflikt', async () => {
  const base = { id: 'res_1', number: 'F-00000', clientName: 'Elira', clientPhone: '0690000000', itemIds: ['item_1'], pickupDate: '2030-11-15', returnDate: '2030-11-17', value: 3000, extra: 0, paid: 1000, deposit: 0, status: 'rezervuar' };
  const a = await call('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'reservations', r: base, invoice: true }] }, shopTok);
  const r1 = a.json.shops[0].reservations[0];
  assert.equal(r1.number, 'R-00001');
  assert.equal(r1.invoiceNo, 'F-00001');
  assert.equal(r1.itemLabel, 'F-001 Fustan i kuq');
  // pajisje tjetër propozon të njëjtin numër për rezervim tjetër → serveri e zhvendos
  const b = await call('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'reservations', r: { ...base, id: 'res_2', number: 'R-00001' }, invoice: true }] }, shopTok);
  const nums = b.json.shops[0].reservations.map((r: any) => r.number).sort();
  assert.deepEqual(nums, ['R-00001', 'R-00002']);
  const invs = b.json.shops[0].reservations.map((r: any) => r.invoiceNo).sort();
  assert.deepEqual(invs, ['F-00001', 'F-00002']);
  // ndryshimi i rezervimit ekzistues nuk e ndryshon numrin
  const c = await call('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'reservations', r: { ...base, number: 'R-09999', paid: 3000 } }] }, shopTok);
  const same = c.json.shops[0].reservations.find((r: any) => r.id === 'res_1');
  assert.equal(same.number, 'R-00001');
  assert.equal(same.paid, 3000);
});

await t('shkrime të njëkohshme nga dy pajisje nuk humbasin të dhëna', async () => {
  const ops = Array.from({ length: 12 }, (_, i) => call('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'items', r: { id: 'it_' + i, code: 'X-' + i, name: 'Artikull ' + i, price: 100 + i } }] }, shopTok));
  const res = await Promise.all(ops);
  assert.ok(res.every((r) => r.status === 200));
  const st = await call('GET', '/api/state', undefined, shopTok);
  assert.equal(st.json.shops[0].items.length, 13);
});

await t('faqja publike: katalog + mesazh me përgjigje AI që kontrollon disponueshmërinë', async () => {
  const p = await call('GET', `/api/public/${shopId}`);
  assert.equal(p.status, 200);
  assert.equal(p.json.shop.name, 'ALTE');
  assert.equal(p.json.shop.passHash, undefined);
  assert.equal(p.json.shop.aiKey, undefined);
  const m = await call('POST', `/api/public/${shopId}/message`, { name: 'Klient', phone: '0691111111', text: 'A është i lirë F-001 më 15 nëntor?' });
  assert.equal(m.status, 200);
  assert.match(m.json.reply, /rezervuar/);
  const st = await call('GET', '/api/state', undefined, shopTok);
  assert.equal(st.json.shops[0].chats.length, 1);
  assert.equal(st.json.shops[0].chats[0].unread, 1);
  // pronari i përgjigjet nga pajisja tjetër ndërsa klienti shkruan prapë → mesazhet bashkohen
  const thread = st.json.shops[0].chats[0];
  await call('POST', `/api/public/${shopId}/message`, { name: 'Klient', phone: '0691111111', text: 'Faleminderit' });
  const merged = await call('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'chats', r: { ...thread, unread: 0, messages: [...thread.messages, { id: 'm_own', from: 'dyqan', text: 'Mirë', at: new Date().toISOString() }] } }] }, shopTok);
  const ids = merged.json.shops[0].chats[0].messages.map((x: any) => x.text);
  assert.ok(ids.includes('Faleminderit') && ids.includes('Mirë'));
});

await t('admini nuk sheh të dhënat private të dyqanit', async () => {
  const st = await call('GET', '/api/state', undefined, admin);
  const s = st.json.shops[0];
  assert.equal(s.items.length, 0);
  assert.equal(s.reservations.length, 0);
  assert.equal(s.igToken, '');
  assert.equal(s.passHash, undefined);
});

await t('cilësimet dhe IG/AI ruhen; vlerat e dëmshme pastrohen', async () => {
  const r = await call('POST', '/api/shop/ops', { ops: [{ t: 'settings', patch: { phone: '069 123 4567', color: 'red; x', logo: 'javascript:alert(1)' } }, { t: 'shop', patch: { igToken: 'TOK', passHash: 'hack', active: false } }] }, shopTok);
  const s = r.json.shops[0];
  assert.equal(s.settings.phone, '069 123 4567');
  assert.equal(s.settings.color, '#8a2b46');
  assert.equal(s.settings.logo, '');
  assert.equal(s.igToken, 'TOK');
  assert.equal(s.active, true);
});

await t('zgjatja e abonimit + faturë AB-00002; skadimi bllokon hyrjen', async () => {
  const r = await call('POST', `/api/admin/shops/${shopId}/extend`, { plan: '3m', amount: 4000, method: 'Transfer bankar' }, admin);
  assert.equal(r.status, 200);
  assert.equal(r.json.shop.subscription.payments.at(-1).invoiceNo, 'AB-00002');
  // çaktivizo
  const off = await call('PATCH', `/api/admin/shops/${shopId}`, { active: false }, admin);
  assert.equal(off.json.shop.active, false);
  const blocked = await call('GET', '/api/state', undefined, shopTok);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.code, 'blocked');
  assert.equal((await call('POST', '/api/login', { username: 'eris@gmail.com', password: 'sekret1' })).status, 403);
  assert.equal((await call('GET', `/api/public/${shopId}`)).status, 404);
  await call('PATCH', `/api/admin/shops/${shopId}`, { active: true }, admin);
  assert.equal((await call('GET', '/api/state', undefined, shopTok)).status, 200);
});

await t('fjalëkalimi i ri e bën tokenin e vjetër të pavlefshëm', async () => {
  const r = await call('POST', '/api/shop/password', { password: 'sekret2' }, shopTok);
  assert.equal(r.status, 200);
  assert.equal((await call('GET', '/api/state', undefined, shopTok)).status, 401);
  assert.equal((await call('GET', '/api/state', undefined, r.json.token)).status, 200);
  shopTok = r.json.token;
  assert.equal((await call('POST', '/api/login', { username: 'eris@gmail.com', password: 'sekret2' })).status, 200);
});

await t('importi i backup-it të vjetër nga admini', async () => {
  const old = { shops: [{ name: 'Dyqan i vjetër', username: 'vjeter@x.al', module: 'kepuce', subscription: { plan: '1y', expiresAt: '2031-01-01', price: 14000 }, settings: { phone: '069', ownerName: 'Ali' }, items: [{ id: 'a1', code: 'K-1', name: 'Këpucë', price: 500, photo: png }], reservations: [{ id: 'r1', number: 'F-00007', clientName: 'A', pickupDate: '2030-01-01', returnDate: '2030-01-02' }, { id: 'r2', number: 'F-00007', clientName: 'B', pickupDate: '2030-02-01', returnDate: '2030-02-02' }], chats: [], posts: [] }, { name: 'ALTE', username: 'eris@gmail.com' }] };
  const r = await call('POST', '/api/admin/import', old, admin);
  assert.equal(r.json.created.length, 1);
  assert.equal(r.json.skipped.length, 1);
  const cred = r.json.created[0];
  const login = await call('POST', '/api/login', { username: cred.username, password: cred.password });
  assert.equal(login.status, 200);
  const st = await call('GET', '/api/state', undefined, login.json.token);
  const s = st.json.shops[0];
  assert.equal(s.items.length, 1);
  assert.match(s.items[0].photo, /^\/api\/media\//);
  assert.equal(s.subscription.expiresAt, '2031-01-01');
  assert.equal(s.reservations.length, 2);
  assert.notEqual(s.reservations[0].number, s.reservations[1].number);
});

await t('fshirja e dyqanit heq të gjitha të dhënat dhe mediat', async () => {
  assert.equal((await call('DELETE', `/api/admin/shops/${shopId}`, undefined, admin)).status, 200);
  assert.equal((await call('GET', '/api/state', undefined, shopTok)).status, 401);
  assert.equal((await kv.list(`media:${shopId}:`)).length, 0);
  assert.equal((await kv.list(`data:${shopId}`)).length, 0);
});

await t('ndryshimi i fjalëkalimit të adminit', async () => {
  const bad = await call('POST', '/api/admin/password', { oldPassword: 'x', newPassword: 'i-ri-123' }, admin);
  assert.equal(bad.status, 400);
  const ok = await call('POST', '/api/admin/password', { oldPassword: 'admin123', newPassword: 'i-ri-123' }, admin);
  assert.equal(ok.status, 200);
  assert.equal((await call('GET', '/api/state', undefined, admin)).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'admin', password: 'admin123' })).status, 401);
  const re = await call('POST', '/api/login', { username: 'admin', password: 'i-ri-123' });
  assert.equal(re.status, 200);
  assert.equal((await call('GET', '/api/state', undefined, re.json.token)).json.adminDefaultPassword, false);
});

await t('kufizimi i përpjekjeve të hyrjes', async () => {
  let last = 0;
  for (let i = 0; i < 10; i++) last = (await call('POST', '/api/login', { username: 'viktima', password: 'x' })).status;
  assert.equal(last, 429);
});

console.log(`\n${passed} teste kaluan.`);
