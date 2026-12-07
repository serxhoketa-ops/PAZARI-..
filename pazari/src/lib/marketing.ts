/* Gjeneratori i reklamave (canvas) — foto + kornizë me emrin e faqes dhe kontaktin gjithmonë në kuadër */
import type { Item, Post, Shop } from '../types.ts';
import { getModule } from '../data/modules.ts';
import { money } from './format.ts';

export type Layout = 'single' | 'duo' | 'trio' | 'grid4';

const SIZE = 1080;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = '700') {
  let s = size;
  ctx.font = `${weight} ${s}px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`;
  while (ctx.measureText(text).width > maxW && s > 14) {
    s -= 2;
    ctx.font = `${weight} ${s}px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`;
  }
  return s;
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function cells(layout: Layout, n: number, x: number, y: number, w: number, h: number, gap: number) {
  const out: Array<[number, number, number, number]> = [];
  const lay: Layout = layout === 'single' && n > 1 ? (n >= 4 ? 'grid4' : n === 3 ? 'trio' : 'duo') : layout;
  if (lay === 'single' || n <= 1) out.push([x, y, w, h]);
  else if (lay === 'duo') {
    const cw = (w - gap) / 2;
    out.push([x, y, cw, h], [x + cw + gap, y, cw, h]);
  } else if (lay === 'trio') {
    const bw = (w - gap) * 0.6;
    const sw = w - gap - bw;
    const sh = (h - gap) / 2;
    out.push([x, y, bw, h], [x + bw + gap, y, sw, sh], [x + bw + gap, y + sh + gap, sw, sh]);
  } else {
    const cw = (w - gap) / 2;
    const ch = (h - gap) / 2;
    out.push([x, y, cw, ch], [x + cw + gap, y, cw, ch], [x, y + ch + gap, cw, ch], [x + cw + gap, y + ch + gap, cw, ch]);
  }
  return out;
}

export async function generateAdImage(shop: Shop, items: Item[], layout: Layout = 'single', headline = ''): Promise<string> {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext('2d')!;
  const color = shop.settings.color || '#8a2b46';
  const mod = getModule(shop.module);
  const use = items.slice(0, layout === 'single' ? 1 : layout === 'duo' ? 2 : layout === 'trio' ? 3 : 4);
  const list = use.length ? use : items.slice(0, 1);

  // sfondi
  const g = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  g.addColorStop(0, color);
  g.addColorStop(1, '#141419');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // koka: emri i faqes
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  const nameSize = fitText(ctx, shop.name.toUpperCase(), SIZE - 220, 54, '800');
  ctx.fillText(shop.name.toUpperCase(), 60, 70);
  ctx.globalAlpha = 0.8;
  ctx.font = '500 26px system-ui, sans-serif';
  ctx.fillText(`${mod.icon} ${mod.title}`, 60, 70 + nameSize * 0.75 + 10);
  ctx.globalAlpha = 1;

  const logo = await loadImage(shop.settings.logo);
  if (logo) {
    ctx.save();
    rr(ctx, SIZE - 60 - 84, 22, 84, 84, 18);
    ctx.clip();
    drawCover(ctx, logo, SIZE - 60 - 84, 22, 84, 84);
    ctx.restore();
  }

  // zona e fotove
  const ax = 60;
  const ay = 130;
  const aw = SIZE - 120;
  const ah = SIZE - 130 - 150;
  const slots = cells(layout, list.length, ax, ay, aw, ah, 16);
  for (let i = 0; i < slots.length && i < list.length; i++) {
    const [x, y, w, h] = slots[i];
    const it = list[i];
    ctx.save();
    rr(ctx, x, y, w, h, 28);
    ctx.clip();
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(x, y, w, h);
    const img = await loadImage(it.photo);
    if (img) drawCover(ctx, img, x, y, w, h);
    else {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `${Math.min(w, h) * 0.4}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(mod.icon, x + w / 2, y + h / 2);
      ctx.textAlign = 'left';
    }
    // etiketa
    const lh = Math.min(96, h * 0.22);
    const lg = ctx.createLinearGradient(0, y + h - lh * 1.6, 0, y + h);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(1, 'rgba(0,0,0,.75)');
    ctx.fillStyle = lg;
    ctx.fillRect(x, y + h - lh * 1.6, w, lh * 1.6);
    ctx.fillStyle = '#fff';
    const label = `${it.code} ${it.name}`.trim();
    fitText(ctx, label, w - 36, list.length > 2 ? 28 : 36, '700');
    ctx.fillText(label, x + 18, y + h - lh * 0.62);
    ctx.globalAlpha = 0.9;
    fitText(ctx, money(it.price, shop.settings.currency), w - 36, list.length > 2 ? 22 : 28, '600');
    ctx.fillText(money(it.price, shop.settings.currency), x + 18, y + h - lh * 0.22);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // titulli
  if (headline.trim()) {
    ctx.font = '800 34px system-ui, sans-serif';
    const tw = Math.min(ctx.measureText(headline.toUpperCase()).width + 48, aw - 40);
    ctx.fillStyle = '#facc15';
    rr(ctx, ax + 20, ay + 20, tw, 62, 31);
    ctx.fill();
    ctx.fillStyle = '#141419';
    fitText(ctx, headline.toUpperCase(), tw - 40, 34, '800');
    ctx.fillText(headline.toUpperCase(), ax + 40, ay + 51);
  }

  // kontakti — gjithmonë në kuadër
  const s = shop.settings;
  const contact = [s.phone && `📞 ${s.phone}`, s.instagram && `📸 ${s.instagram}`].filter(Boolean).join('   ');
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  rr(ctx, 40, SIZE - 140, SIZE - 80, 100, 26);
  ctx.fill();
  ctx.fillStyle = '#fff';
  if (contact) {
    fitText(ctx, contact, SIZE - 140, 38, '700');
    ctx.textAlign = 'center';
    ctx.fillText(contact, SIZE / 2, SIZE - 106);
  }
  if (s.address) {
    ctx.globalAlpha = 0.85;
    fitText(ctx, `📍 ${s.address}`, SIZE - 140, 26, '500');
    ctx.textAlign = 'center';
    ctx.fillText(`📍 ${s.address}`, SIZE / 2, SIZE - 62);
    ctx.globalAlpha = 1;
  } else if (!contact) {
    ctx.textAlign = 'center';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.fillText(shop.name, SIZE / 2, SIZE - 90);
  }
  ctx.textAlign = 'left';

  return c.toDataURL('image/jpeg', 0.86);
}

const TAGS: Record<string, string> = {
  veshje_femrash: '#fustane #fustanenuse #qiraefustaneve #moda #dasma #tirana',
  kostume_meshkuj: '#kostume #smoking #qiraekostumeve #dasma #tirana',
  kepuce: '#kepuce #qiraekepucave #moda #dasma',
  canta: '#canta #aksesore #moda #evente',
  aksesore: '#bizhuteri #kurora #nuse #dasma',
  pajisje: '#evente #pajisje #qira #dasma',
  dasma: '#dasma #sallador #dasmashqiptare #nuse',
  evente: '#evente #dekor #ditelindje #festa',
  dj: '#dj #muzike #dasma #evente',
  fotograf: '#fotograf #foto #video #dasma'
};

export function generateCaption(shop: Shop, items: Item[], kind: Post['kind'] = 'manual'): string {
  const mod = getModule(shop.module);
  const s = shop.settings;
  const head =
    kind === 'auto-promo'
      ? `🔥 OFERTË SPECIALE te ${shop.name}!`
      : kind === 'auto-kombinim'
      ? `✨ Kombinimi i ditës nga ${shop.name}`
      : `✨ ${mod.itemOne} i ri te ${shop.name}`;
  const lines = items.map((i) => `• ${i.code} ${i.name}${i.size ? ' (masa ' + i.size + ')' : ''} — ${money(i.price, s.currency)}`);
  const contact = [s.phone && `📞 ${s.phone}`, s.address && `📍 ${s.address}`, s.instagram && `📸 ${s.instagram}`].filter(Boolean).join('\n');
  return [head, '', ...lines, '', 'Rezervoni me mesazh privat ose në WhatsApp. 💬', contact, '', TAGS[shop.module] || '#evente'].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
}

/** Kombinime automatike (p.sh. fustan + këpucë + çantë) nga lloje të ndryshme */
export function buildCombos(items: Item[]): Item[][] {
  if (items.length < 2) return [];
  const groups = new Map<string, Item[]>();
  for (const it of items) {
    const k = (it.kind || 'tjetër').toLowerCase();
    groups.set(k, [...(groups.get(k) || []), it]);
  }
  const keys = [...groups.keys()];
  const combos: Item[][] = [];
  if (keys.length >= 2) {
    const n = Math.min(4, Math.max(...[...groups.values()].map((g) => g.length)));
    for (let i = 0; i < n; i++) {
      const combo = keys.slice(0, 3).map((k) => groups.get(k)![i % groups.get(k)!.length]);
      combos.push(combo);
    }
  } else {
    for (let i = 0; i + 1 < items.length && combos.length < 3; i += 3) combos.push(items.slice(i, i + 3));
  }
  return combos;
}

export function downloadDataUrl(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
