/* Chat AI — motor me rregulla (falas) + kontekst për LLM opsional.
   Pjesa e pastër (pa DOM) përdoret edhe nga serveri për përgjigjet e faqes publike. */
import type { Item, Reservation, Shop } from '../types.ts';
import { getModule } from '../data/modules.ts';
import { addDays, fmtDate, isoToday, money, overlaps } from './format.ts';

export function norm(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/g, 'c');
}

const MONTHS = ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nentor', 'dhjetor'];

function p2(n: number) {
  return String(n).padStart(2, '0');
}

function mk(y: number, m: number, d: number, today: string): string {
  let iso = `${y}-${p2(m)}-${p2(d)}`;
  if (iso < today) iso = `${y + 1}-${p2(m)}-${p2(d)}`;
  return iso;
}

/** Nxjerr datat nga teksti: "nesër", "15 nëntor", "15-17 nëntor", "15.11", "15/11/2026" */
export function extractDates(text: string, today: string = isoToday()): { from: string; to: string; found: boolean } {
  const t = norm(text);
  const year = Number(today.slice(0, 4));
  const found: string[] = [];

  if (/pasneser/.test(t)) found.push(addDays(today, 2));
  else if (/neser/.test(t)) found.push(addDays(today, 1));
  else if (/\bsot\b/.test(t)) found.push(today);

  // 15-17 nentor
  const range = new RegExp(`(\\d{1,2})\\s*(?:-|–|deri(?:\\s+me)?|dhe)\\s*(\\d{1,2})\\s+(?:e\\s+)?(${MONTHS.join('|')})\\w*`).exec(t);
  if (range) {
    const mi = MONTHS.indexOf(range[3]) + 1;
    found.push(mk(year, mi, Number(range[1]), today), mk(year, mi, Number(range[2]), today));
  } else {
    const re = new RegExp(`(\\d{1,2})\\s+(?:e\\s+)?(${MONTHS.join('|')})\\w*`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) found.push(mk(year, MONTHS.indexOf(m[2]) + 1, Number(m[1]), today));
    const re2 = /(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?/g;
    while ((m = re2.exec(t))) {
      const d = Number(m[1]);
      const mo = Number(m[2]);
      if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
      if (m[3]) {
        const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        found.push(`${y}-${p2(mo)}-${p2(d)}`);
      } else found.push(mk(year, mo, d, today));
    }
  }
  if (!found.length) return { from: today, to: today, found: false };
  const sorted = [...found].sort();
  return { from: sorted[0], to: sorted[sorted.length - 1], found: true };
}

/** Gjen artikullin e përmendur (sipas kodit F-001 / F001 ose emrit) */
export function findItem(items: Item[], text: string): Item | null {
  const t = norm(text);
  const compact = t.replace(/[\s_-]/g, '');
  for (const it of items) {
    const code = norm(it.code).replace(/[\s_-]/g, '');
    if (code && compact.includes(code)) return it;
  }
  for (const it of items) {
    const name = norm(it.name).trim();
    if (name.length >= 3 && t.includes(name)) return it;
  }
  return null;
}

export function checkAvailability(
  item: Item,
  from: string,
  to: string,
  reservations: Reservation[]
): { free: boolean; reason?: string } {
  if (item.status === 'mirembajtje') return { free: false, reason: 'është në mirëmbajtje' };
  for (const r of reservations) {
    if (r.status === 'anuluar' || r.status === 'kthyer') continue;
    if (!r.itemIds.includes(item.id)) continue;
    if (overlaps(r.pickupDate, r.returnDate, from, to)) {
      return { free: false, reason: `është i rezervuar ${fmtDate(r.pickupDate)} – ${fmtDate(r.returnDate)}` };
    }
  }
  return { free: true };
}

function contactLine(shop: Shop): string {
  const s = shop.settings;
  const parts = [s.phone && `📞 ${s.phone}`, s.instagram && `📸 ${s.instagram}`, s.address && `📍 ${s.address}`].filter(Boolean);
  return parts.length ? '\n' + parts.join(' · ') : '';
}

function describe(shop: Shop, it: Item): string {
  const bits = [it.size && `masa ${it.size}`, it.color, it.kind].filter(Boolean).join(', ');
  return `${it.code} ${it.name}${bits ? ` (${bits})` : ''} — ${money(it.price, shop.settings.currency)}`;
}

/** Përgjigje me rregulla (sinkrone, falas) */
export function generateReply(shop: Shop, text: string, today: string = isoToday()): string {
  const t = norm(text);
  const mod = getModule(shop.module);
  const hello = /pershendetje|miredita|mire dita|mirembrema|mirëmëngjes|miremengjes|\bhello\b|\bhi\b|tung|ciao|c'kemi/.test(t);
  const item = findItem(shop.items, text);
  const dates = extractDates(text, today);
  const lines: string[] = [];

  lines.push(hello ? `Përshëndetje! 👋 Mirësevini te ${shop.name}.` : `Faleminderit që na shkruat te ${shop.name}! 💬`);

  if (item) {
    const av = checkAvailability(item, dates.from, dates.to, shop.reservations);
    const when = dates.found ? (dates.from === dates.to ? fmtDate(dates.from) : `${fmtDate(dates.from)} – ${fmtDate(dates.to)}`) : 'sot';
    lines.push(av.free ? `✅ ${describe(shop, item)} është i lirë për ${when}.` : `❌ Fatkeqësisht ${item.code} ${item.name} ${av.reason} për ${when}.`);
    if (av.free) lines.push('Për ta rezervuar na dërgoni emrin, numrin e telefonit dhe datat e marrjes e të kthimit.');
    else {
      const alt = shop.items.filter((x) => x.id !== item.id && x.kind === item.kind && checkAvailability(x, dates.from, dates.to, shop.reservations).free).slice(0, 3);
      if (alt.length) lines.push('Alternativa të lira për këto data:\n' + alt.map((x) => '• ' + describe(shop, x)).join('\n'));
    }
  } else if (/cmim|sa kushton|sa kosto|sa eshte|price/.test(t)) {
    const list = shop.items.slice(0, 5);
    lines.push(list.length ? 'Çmimet tona:\n' + list.map((x) => '• ' + describe(shop, x)).join('\n') : 'Çmimet i caktojmë sipas kërkesës — na tregoni çfarë ju intereson.');
  } else if (/orar|hapur|kur hapni|deri ne ora/.test(t)) {
    lines.push('Orari ynë dhe takimet caktohen sipas rezervimit. Na shkruani ditën që ju përshtatet.');
  } else if (/adres|ku ndodheni|ku jeni|lokacion|ku ndodhet/.test(t)) {
    lines.push(shop.settings.address ? `Ndodhemi në: ${shop.settings.address}.` : 'Adresën ua dërgojmë me telefon ose në mesazh privat.');
  } else if (/rezerv|dua ta marr|dua te marr|marr me qira|disponibel|lire/.test(t)) {
    const free = shop.items.filter((x) => checkAvailability(x, dates.from, dates.to, shop.reservations).free);
    lines.push(
      free.length
        ? `${mod.itemMany} të lira ${dates.found ? 'për datat e kërkuara' : 'tani'}:\n` + free.slice(0, 5).map((x) => '• ' + describe(shop, x)).join('\n')
        : `Për këto data nuk kemi ${mod.itemMany.toLowerCase()} të lira. Provoni data të tjera.`
    );
  } else {
    lines.push(`Na tregoni çfarë ${mod.itemOne.toLowerCase()} kërkoni dhe për cilat data, dhe ju përgjigjemi menjëherë.`);
  }

  const c = contactLine(shop);
  return lines.join('\n') + (c ? '\n' + c : '');
}

/** Konteksti për LLM: katalogu + disponueshmëria për datat e kërkuara */
export function buildSystemPrompt(shop: Shop, userText: string, today: string = isoToday()): string {
  const mod = getModule(shop.module);
  const dates = extractDates(userText, today);
  const catalog = shop.items
    .slice(0, 60)
    .map((i) => {
      const av = checkAvailability(i, dates.from, dates.to, shop.reservations);
      return `${i.code} | ${i.name} | masa ${i.size || '-'} | ${i.color || '-'} | ${money(i.price, shop.settings.currency)} | ${av.free ? 'LIRË' : 'E ZËNË'} për ${dates.from}${dates.to !== dates.from ? '→' + dates.to : ''}`;
    })
    .join('\n');
  return [
    `Ti je asistenti i ${shop.name} (${mod.title}). Përgjigju shkurt, miqësisht dhe VETËM në gjuhën shqipe.`,
    `Sot është ${today}. Përdor vetëm informacionin më poshtë; mos shpik çmime a data.`,
    `Kontakt: tel ${shop.settings.phone || '-'}, Instagram ${shop.settings.instagram || '-'}, adresa ${shop.settings.address || '-'}.`,
    `Katalogu (kodi | emri | masa | ngjyra | çmimi | disponueshmëria):\n${catalog || '(bosh)'}`,
    'Për rezervim kërko emrin, telefonin dhe datat e marrjes/kthimit.'
  ].join('\n');
}

/** Përgjigje "e zgjuar": serveri përdor çelësin OpenAI (nëse ka), përndryshe rregullat. */
export async function generateReplySmart(shop: Shop, text: string): Promise<string> {
  try {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pazari_session_token') : '';
    const res = await fetch('/api/ai/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text })
    });
    if (res.ok) {
      const j = await res.json();
      if (j && typeof j.reply === 'string' && j.reply) return j.reply;
    }
  } catch {
    /* kalon te rregullat */
  }
  return generateReply(shop, text);
}
