import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getModule } from '../data/modules';
import { money, fmtDate } from '../lib/format';
import { apiCall } from '../api';
import type { ModuleKey, ShopSettings } from '../types';

interface PublicShop {
  id: string;
  name: string;
  module: ModuleKey;
  settings: Pick<ShopSettings, 'color' | 'logo' | 'phone' | 'instagram' | 'address' | 'currency' | 'whatsappCode' | 'ownerName'>;
  aiEnabled: boolean;
  posts: Array<{ id: string; image: string; caption: string; likes: number; comments: number; publishedAt: string; scheduledAt: string }>;
  items: Array<{ id: string; code: string; name: string; size: string; color: string; kind: string; price: number; photo: string; status: string }>;
}

/** Faqja publike e dyqanit — postimet + katalogu + rezervime / mesazhe (të dhënat vijnë nga serveri) */
export default function PublicPage() {
  const { shopId } = useParams();
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'offline'>('loading');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState('');
  const [sending, setSending] = useState(false);
  const [openItem, setOpenItem] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const r = await apiCall(`/api/public/${encodeURIComponent(shopId || '')}`, { token: null });
      if (!alive) return;
      if (r.network) return setState('offline');
      if (!r.ok) return setState('missing');
      setShop(r.data.shop);
      setState('ok');
    })();
    return () => {
      alive = false;
    };
  }, [shopId]);

  if (state === 'loading') {
    return <div className="min-h-screen bg-zinc-100 flex items-center justify-center text-zinc-400">Duke ngarkuar…</div>;
  }

  if (state !== 'ok' || !shop) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4">🛍️</div>
          <div className="text-xl font-bold">{state === 'offline' ? 'Nuk ka lidhje me internetin' : 'Dyqani nuk u gjet'}</div>
          <Link to="/hyr" className="text-wine-600 underline text-sm mt-2 inline-block">
            Shko te hyrja
          </Link>
        </div>
      </div>
    );
  }

  const mod = getModule(shop.module);
  const s = shop.settings;
  const posts = shop.posts;
  const catalog = shop.items;

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    const text = msg.trim() || `Përshëndetje! Jam ${name}, më intereson ${mod.itemOne.toLowerCase()}.`;
    const r = await apiCall(`/api/public/${encodeURIComponent(shop!.id)}/message`, { token: null, body: { name, phone, text } });
    setSending(false);
    if (r.network) return setSent('Nuk u dërgua — kontrolloni internetin dhe provoni përsëri.');
    if (!r.ok) return setSent(r.data?.error || 'Mesazhi nuk u dërgua.');
    setSent(r.data.reply);
    setMsg('');
  }

  return (
    <div className="min-h-screen bg-zinc-100">
      {/* Koka */}
      <header className="text-white" style={{ background: s.color || '#8a2b46' }}>
        <div className="max-w-5xl mx-auto px-4 py-12">
          <div className="flex items-center gap-4">
            {s.logo ? (
              <img src={s.logo} className="w-20 h-20 rounded-2xl object-cover shadow-lg" alt="" />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-white/20 flex items-center justify-center text-4xl">{mod.icon}</div>
            )}
            <div>
              <h1 className="text-4xl font-extrabold">{shop.name}</h1>
              <p className="opacity-90 mt-1">{mod.title}</p>
              <div className="flex flex-wrap gap-3 mt-3 text-sm">
                {s.phone && <span className="bg-white/20 rounded-full px-3 py-1">📞 {s.phone}</span>}
                {s.instagram && <span className="bg-white/20 rounded-full px-3 py-1">📸 {s.instagram}</span>}
                {s.address && <span className="bg-white/20 rounded-full px-3 py-1">📍 {s.address}</span>}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-10 space-y-12">
        {/* Postimet / Instagram feed */}
        <section>
          <h2 className="text-2xl font-extrabold mb-1">📸 Postimet tona</h2>
          <p className="text-zinc-500 mb-5">Reklamat dhe risitë — publikohen automatikisht nga sistemi.</p>
          {posts.length === 0 ? (
            <div className="card p-10 text-center text-zinc-400">Së shpejti postime të reja…</div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {posts.map((p) => (
                <div key={p.id} className="card overflow-hidden">
                  {p.image ? (
                    <img src={p.image} className="w-full aspect-square object-cover" alt="" />
                  ) : (
                    <div className="w-full aspect-square bg-zinc-100 flex items-center justify-center text-4xl">{mod.icon}</div>
                  )}
                  <div className="p-3 text-xs text-zinc-600 line-clamp-3">{p.caption.split('\n')[0]}</div>
                  <div className="px-3 pb-3 text-[11px] text-zinc-400">
                    ❤️ {p.likes} · 💬 {p.comments} · {fmtDate(p.publishedAt || p.scheduledAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Katalogu */}
        <section>
          <h2 className="text-2xl font-extrabold mb-1">
            {mod.icon} {mod.navItem}
          </h2>
          <p className="text-zinc-500 mb-5">Zgjidhni artikullin dhe na shkruani për ta rezervuar.</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {catalog.map((it) => (
              <button key={it.id} onClick={() => setOpenItem(openItem === it.id ? null : it.id)} className="card overflow-hidden text-left">
                <div className="aspect-[3/4] bg-zinc-100">
                  {it.photo ? (
                    <img src={it.photo} className="w-full h-full object-cover" alt="" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-5xl opacity-30">{mod.icon}</div>
                  )}
                </div>
                <div className="p-3">
                  <div className="font-bold text-sm">
                    {it.code} {it.name}
                  </div>
                  <div className="text-wine-700 font-bold text-sm mt-1">{money(it.price, s.currency)}</div>
                  {openItem === it.id && (
                    <div className="text-xs text-zinc-500 mt-2 space-y-1">
                      {it.size && <div>Masa: {it.size}</div>}
                      {it.color && <div>Ngjyra: {it.color}</div>}
                      {it.kind && <div>Lloji: {it.kind}</div>}
                      <div className={it.status === 'lire' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                        {it.status === 'lire' ? '✅ I lirë për rezervim' : '⏳ Aktualisht i zënë'}
                      </div>
                    </div>
                  )}
                </div>
              </button>
            ))}
            {catalog.length === 0 && <div className="card p-8 col-span-4 text-center text-zinc-400">Katalogu së shpejti…</div>}
          </div>
        </section>

        {/* Rezervimi / mesazhi */}
        <section className="card p-8">
          <h2 className="text-2xl font-extrabold">💬 Rezervoni / pyesni</h2>
          <p className="text-zinc-500 mt-1 mb-6">
            Shkruani këtu — asistenti ynë automatik kontrollon menjëherë disponueshmërinë dhe ju përgjigjet.
          </p>
          <form onSubmit={sendMessage} className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="label">Emri juaj</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="label">Telefoni</label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="069xxxxxxx" required />
            </div>
            <div className="md:col-span-2">
              <label className="label">Mesazhi</label>
              <textarea
                className="input min-h-[110px]"
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                placeholder={`p.sh. Përshëndetje! A është i lirë ${mod.itemOne.toLowerCase()} F-001 për 15 nëntor?`}
              />
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-2">
              <button className="btn-primary px-8 py-3" disabled={sending}>
                {sending ? 'Duke dërguar…' : 'Dërgo mesazhin'}
              </button>
              {s.phone && (
                <a
                  className="btn-green px-8 py-3"
                  href={`https://wa.me/${s.whatsappCode}${s.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Përshëndetje! Jam i interesuar për ${mod.title} te ${shop.name}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  📲 Shkruaj në WhatsApp
                </a>
              )}
            </div>
          </form>
          {sent && (
            <div className="mt-6 rounded-2xl bg-wine-50 border border-wine-200 p-5">
              <div className="text-xs font-bold text-wine-700 mb-1">🤖 PËRGJIGJE AUTOMATIKE</div>
              <div className="text-sm text-zinc-700 whitespace-pre-wrap">{sent}</div>
            </div>
          )}
        </section>
      </main>

      <footer className="bg-ink-900 text-zinc-400 py-8 mt-8">
        <div className="max-w-5xl mx-auto px-4 text-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            © {new Date().getFullYear()} {shop.name} · {mod.title}
          </div>
          <div className="flex items-center gap-4">
            {s.instagram && <a href={`https://instagram.com/${s.instagram.replace('@', '')}`} target="_blank" rel="noreferrer" className="hover:text-white">{s.instagram}</a>}
            <Link to="/hyr" className="hover:text-white opacity-70">
              Hyrje stafi
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
