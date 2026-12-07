/* Test i klientit (store.ts) kundër serverit real në memorie — bundlohet me esbuild */
import assert from 'node:assert/strict';
import { handle } from '../netlify/lib/core.ts';
import { memoryKV } from './memory-kv.ts';
import * as store from '../src/store/store';

const kv = memoryKV();
const env = { ip: '9.9.9.9', origin: 'http://localhost', env: {} as Record<string, string | undefined> };

/* — mjedisi i shfletuesit — */
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).sessionStorage = (globalThis as any).localStorage;
const winListeners: Record<string, Array<() => void>> = {};
(globalThis as any).window = { addEventListener: (e: string, f: () => void) => (winListeners[e] ||= []).push(f) };
(globalThis as any).document = { visibilityState: 'visible', addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
let offline = false;
(globalThis as any).fetch = async (path: string, init: any = {}) => {
  if (offline) throw new TypeError('network down');
  return handle(new Request('http://localhost' + path, { method: init.method || 'GET', headers: init.headers, body: init.body }), kv, env);
};
(globalThis as any).location = { origin: 'http://localhost' };

async function api(method: string, path: string, body?: unknown, token?: string) {
  const r = await handle(new Request('http://localhost' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }), kv, env);
  return { status: r.status, json: await r.json() };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (m: string) => console.log('  ✓', m, ++n && '');

const adm = (await api('POST', '/api/login', { username: 'admin', password: 'admin123' })).json.token;
await api('POST', '/api/admin/shops', { name: 'ALTE', module: 'veshje_femrash', username: 'alte', password: 'sekret1', plan: '1y', price: 1, paid: 1 }, adm);

console.log('Pazari client store');

// 1. hyrja
const bad = await store.login('alte', 'gabim');
assert.equal(bad.ok, false);
const good = await store.login('alte', 'sekret1');
assert.equal(good.ok, true);
assert.equal(store.getShop()?.name, 'ALTE');
ok('hyrja dhe tërheqja e gjendjes');

// 2. ndryshim optimist + sinkronizim
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const shopId = store.getShop()!.id;
store.saveItem(shopId, { id: 'i1', code: 'F-001', name: 'Fustan', size: 'M', color: '', kind: 'fustan', designer: '', price: 2000, salePrice: 0, status: 'lire', photo: png, notes: '', createdAt: '2030-01-01' });
assert.equal(store.getShop()!.items.length, 1, 'shfaqet menjëherë');
assert.equal(store.getShop()!.items[0].photo.startsWith('data:'), true);
await store.syncNow();
assert.equal(store.getShop()!.items[0].photo.startsWith('/api/media/'), true, 'foto zëvendësohet me URL nga serveri');
ok('artikulli ruhet në server, foto bëhet URL publike');

// 3. rezervim me numërim lokal = numërimi i serverit
const base: any = { id: 'r1', number: 'F-00000', clientName: 'Elira', clientPhone: '069', itemIds: ['i1'], itemLabel: 'F-001 Fustan', pickupDate: '2030-05-01', returnDate: '2030-05-03', fittingDate: '', description: '', accessories: '', value: 2000, extra: 0, paid: 500, deposit: 0, status: 'rezervuar', payments: [], invoiceNo: '', invoiceAt: '', notes: '', createdAt: '2030-01-01' };
store.saveReservation(shopId, base, true);
const local = store.getShop()!.reservations[0];
assert.equal(local.number, 'R-00001');
assert.equal(local.invoiceNo, 'F-00001');
await store.syncNow();
assert.equal(store.getShop()!.reservations[0].number, 'R-00001');
ok('numrat provizorë përputhen me ata të serverit');

// 4. pa internet: ruhet në radhë, dërgohet kur kthehet lidhja
offline = true;
store.saveItem(shopId, { ...store.getShop()!.items[0], id: 'i2', code: 'F-002', name: 'Fustan 2', photo: '' });
await store.flush();
assert.equal(store.getShop()!.items.length, 2);
assert.equal(JSON.parse(mem.get('pazari_ops_' + shopId)!).length, 1, 'ndryshimi ruhet në radhë në pajisje');
offline = false;
await store.flush();
const srv = (await api('GET', '/api/state', undefined, JSON.parse(mem.get('pazari_session')!).token)).json.shops[0];
assert.equal(srv.items.length, 2);
assert.equal(JSON.parse(mem.get('pazari_ops_' + shopId)!).length, 0);
ok('pa internet → radhë → dërgohet kur kthehet lidhja');

// 5. pajisje tjetër shton të dhëna → dalin këtu pas sinkronizimit
const tok = JSON.parse(mem.get('pazari_session')!).token;
await api('POST', '/api/shop/ops', { ops: [{ t: 'upsert', c: 'items', r: { id: 'i3', code: 'F-003', name: 'Nga telefoni', price: 1 } }] }, tok);
await store.syncNow();
assert.equal(store.getShop()!.items.some((i) => i.name === 'Nga telefoni'), true);
ok('ndryshimi nga pajisja tjetër shfaqet këtu');

// 6. dalje + hyrje: gjithçka rikthehet nga serveri
store.logout();
assert.equal(store.getShop(), null);
assert.equal(mem.get('pazari_cache_' + shopId), undefined, 'cache pastrohet pas daljes');
await store.login('alte', 'sekret1');
assert.equal(store.getShop()!.items.length, 3);
assert.equal(store.getShop()!.reservations.length, 1);
ok('pas daljes dhe hyrjes të dhënat janë aty');

// 7. abonimi skadon / çaktivizohet gjatë punës → dalje automatike me njoftim
await api('PATCH', `/api/admin/shops/${shopId}`, { active: false }, adm);
await store.syncNow();
assert.equal(store.getShop(), null);
assert.match(store.consumeNotice(), /çaktivizuar/);
ok('llogaria e çaktivizuar nxjerr përdoruesin jashtë me mesazh');

// 8. admini
await api('PATCH', `/api/admin/shops/${shopId}`, { active: true }, adm);
assert.equal((await store.login('admin', 'admin123')).ok, true);
const c = await store.createShop({ name: 'Dyqan 2', module: 'kepuce', username: 'dy2', password: '123456', plan: '3m', price: 1, paid: 1, payDate: '2030-01-01', ownerName: '' });
assert.equal(c.ok, true);
const dup = await store.createShop({ name: 'Dyqan 2', module: 'kepuce', username: 'dy2', password: '123456', plan: '3m', price: 1, paid: 1, payDate: '2030-01-01', ownerName: '' });
assert.equal(dup.ok, false);
assert.match(dup.error || '', /ekziston/);
ok('administratori krijon dyqane dhe merr gabimet nga serveri');

console.log(`\n${n} teste të klientit kaluan.`);
process.exit(0);
