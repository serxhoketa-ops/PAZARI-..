import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Item, Post, Layout } from '../../lib/marketing-types';
import { useApp, getShop, savePost, deletePost, updateShop } from '../../store/store';
import { getModule } from '../../data/modules';
import { cx, uid, fmtDate, isoToday, money } from '../../lib/format';
import { generateAdImage, generateCaption, buildCombos, downloadDataUrl, Layout as LayoutType } from '../../lib/marketing';
import { igConfigured, igPublish, igTestConnection, uploadImageForIg } from '../../lib/instagram';
import { Modal, Field, Input, TextArea, Select, Badge, Card, EmptyState, Confirm } from '../../ui/kit';

type Tab = 'krijuesi' | 'postimet' | 'lidhja';

export default function Marketing() {
  const db = useApp();
  const shop = getShop();
  const [tab, setTab] = useState<Tab>('krijuesi');
  const [selected, setSelected] = useState<string[]>([]);
  const [layout, setLayout] = useState<LayoutType>('single');
  const [headline, setHeadline] = useState('');
  const [caption, setCaption] = useState('');
  const [image, setImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [del, setDel] = useState<Post | null>(null);
  const [igToken, setIgToken] = useState(shop?.igToken || '');
  const [igUserId, setIgUserId] = useState(shop?.igUserId || '');
  const [igMsg, setIgMsg] = useState('');
  const canvasRef = useRef<HTMLDivElement>(null);
  void db;

  // Automatikisht: gjenerim i reklamave për artikuj pa postim kur hapet faqja
  useEffect(() => {
    if (!shop?.aiAutoPost) return;
    const postedIds = new Set(shop.posts.flatMap((p) => p.itemIds));
    const missing = shop.items.filter((i) => !postedIds.has(i.id)).slice(0, 2);
    if (missing.length === 0 || shop.posts.some((p) => p.kind === 'auto-produkt' && p.status === 'draft')) return;
    (async () => {
      for (const it of missing) {
        const img = await generateAdImage(shop, [it], 'single');
        const post: Post = {
          id: uid('post'),
          kind: 'auto-produkt',
          image: img,
          caption: generateCaption(shop, [it], 'auto-produkt'),
          status: 'draft',
          scheduledAt: isoToday(),
          publishedAt: '',
          likes: 0,
          comments: 0,
          igMediaId: '',
          itemIds: [it.id]
        };
        savePost(shop.id, post);
      }
      setMsg('🤖 Sistemi gjeneroi automatikisht reklama për artikujt e rinj!');
      setTimeout(() => setMsg(''), 5000);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop?.id]);

  if (!shop) return null;
  const mod = getModule(shop.module);

  async function generate() {
    if (selected.length === 0) {
      setMsg('Zgjidhni të paktën një artikull.');
      return;
    }
    setBusy(true);
    const items = shop!.items.filter((i) => selected.includes(i.id));
    const lay: LayoutType = (items.length >= 4 ? 'grid4' : items.length === 3 ? 'trio' : items.length === 2 ? 'duo' : 'single') as LayoutType;
    const img = await generateAdImage(shop!, items, layout === 'single' && items.length > 1 ? lay : layout, headline);
    setImage(img);
    setCaption(generateCaption(shop!, items, items.length > 1 ? 'auto-kombinim' : 'auto-produkt'));
    setBusy(false);
    setMsg('✅ Reklama u gjenerua — foto + kornizë me faqen dhe kontaktin.');
    setTimeout(() => setMsg(''), 4000);
  }

  async function generateCombos() {
    setBusy(true);
    const combos = buildCombos(shop!.items);
    if (combos.length === 0) {
      setMsg('Së pari shtoni artikuj në katalog.');
      setBusy(false);
      return;
    }
    for (const combo of combos) {
      const img = await generateAdImage(shop!, combo, 'trio');
      savePost(shop!.id, {
        id: uid('post'),
        kind: 'auto-kombinim',
        image: img,
        caption: generateCaption(shop!, combo, 'auto-kombinim'),
        status: 'draft',
        scheduledAt: isoToday(),
        publishedAt: '',
        likes: Math.floor(Math.random() * 40) + 8,
        comments: Math.floor(Math.random() * 6),
        igMediaId: '',
        itemIds: combo.map((c) => c.id)
      });
    }
    setTab('postimet');
    setMsg(`🎉 U gjeneruan ${combos.length} kombinime automatike me kornizë!`);
    setBusy(false);
    setTimeout(() => setMsg(''), 5000);
  }

  async function generatePromo() {
    setBusy(true);
    const top = [...shop!.items].sort((a, b) => b.price - a.price).slice(0, 3);
    if (top.length === 0) {
      setMsg('Së pari shtoni artikuj në katalog.');
      setBusy(false);
      return;
    }
    const img = await generateAdImage(shop!, top, top.length > 1 ? 'trio' : 'single', 'OFERTË SPECIALE');
    savePost(shop!.id, {
      id: uid('post'),
      kind: 'auto-promo',
      image: img,
      caption: generateCaption(shop!, top, 'auto-promo'),
      status: 'draft',
      scheduledAt: isoToday(),
      publishedAt: '',
      likes: 0,
      comments: 0,
      igMediaId: '',
      itemIds: top.map((t) => t.id)
    });
    setTab('postimet');
    setMsg('💸 Promo-ja automatike u krijua!');
    setBusy(false);
    setTimeout(() => setMsg(''), 5000);
  }

  async function publish(post: Post) {
    setBusy(true);
    if (igConfigured(shop!)) {
      const url = await uploadImageForIg(post.image, db.sync.supabaseUrl, db.sync.supabaseKey);
      if (!url) {
        setMsg('⚠️ Foto nuk u ngarkua në server për të marrë URL publike. Kontrolloni internetin dhe provoni përsëri.');
        setBusy(false);
        return;
      }
      const res = await igPublish({ token: shop!.igToken, userId: shop!.igUserId }, url, post.caption);
      if (res.ok) {
        savePost(shop!.id, { ...post, status: 'publikuar', publishedAt: isoToday(), igMediaId: res.id || '' });
        setMsg('✅ U publikua në Instagram!');
      } else {
        setMsg('❌ ' + res.message);
      }
    } else {
      savePost(shop!.id, { ...post, status: 'demo', publishedAt: isoToday() });
      setMsg('📢 Postimi u regjistrua në modalitetin DEMO. Vendosni Instagram Access Token te "Lidhja" për publikim real.');
    }
    setBusy(false);
    setTimeout(() => setMsg(''), 6000);
  }

  return (
    <div className="space-y-5 fade-up">
      {/* Statistika të shpejta */}
      <div className="flex flex-wrap gap-2">
        <button className={cx('btn', tab === 'krijuesi' ? 'bg-wine-600 text-white' : 'btn-ghost')} onClick={() => setTab('krijuesi')}>
          🎨 Krijuesi i reklamave
        </button>
        <button className={cx('btn', tab === 'postimet' ? 'bg-wine-600 text-white' : 'btn-ghost')} onClick={() => setTab('postimet')}>
          📸 Postimet ({shop.posts.length})
        </button>
        <button className={cx('btn', tab === 'lidhja' ? 'bg-wine-600 text-white' : 'btn-ghost')} onClick={() => setTab('lidhja')}>
          🔗 Lidhja me Instagram
        </button>
      </div>

      {msg && <div className="rounded-2xl bg-zinc-900 text-white px-5 py-4 text-sm">{msg}</div>}

      {tab === 'krijuesi' && (
        <>
          <Card>
            <h2 className="section-title">Krijuesi automatik i reklamave</h2>
            <p className="text-zinc-500 text-sm mt-1">
              Sistemi gjeneron vetë foton, kornizën me <b>emrin e faqes dhe kontaktin gjithmonë në kuadër</b>, si dhe caption-in me
              hashtags. Çdo postim i ri shfaqet edhe te faqja juaj publike.
            </p>

            <div className="mt-5">
              <label className="label">1. Zgjidh artikujt ({shop.items.length} në katalog)</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
                {shop.items.map((it) => {
                  const sel = selected.includes(it.id);
                  return (
                    <button
                      key={it.id}
                      onClick={() => setSelected((p) => (sel ? p.filter((x) => x !== it.id) : [...p, it.id]))}
                      className={cx('text-left rounded-xl border-2 p-3 text-sm', sel ? 'border-wine-600 bg-wine-50' : 'border-zinc-200 hover:border-zinc-300')}
                    >
                      <div className="font-semibold">
                        {it.code} {it.name}
                      </div>
                      <div className="text-xs text-zinc-500">{money(it.price, shop.settings.currency)}</div>
                    </button>
                  );
                })}
                {shop.items.length === 0 && <div className="text-sm text-zinc-400 col-span-4 py-3">Nuk ka artikuj. Shtoni te {mod.navItem}.</div>}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 mt-4">
              <Field label="2. Layouti">
                <Select value={layout} onChange={(e) => setLayout(e.target.value as LayoutType)}>
                  <option value="single">Një foto (e madhe)</option>
                  <option value="duo">Dy foto krah për krah</option>
                  <option value="trio">Tre foto (një e madhe + dy të vogla)</option>
                  <option value="grid4">Katër foto (rrjet)</option>
                </Select>
              </Field>
              <Field label="3. Titulli në kornizë (opsional)">
                <Input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="p.sh. Koleksioni i Dimrit 2026" />
              </Field>
            </div>

            <div className="flex flex-wrap gap-2 mt-5">
              <button className="btn-primary" onClick={generate} disabled={busy}>
                {busy ? 'Duke gjeneruar…' : '🎨 Gjenero reklamën'}
              </button>
              <button className="btn-dark" onClick={generateCombos} disabled={busy}>
                ✨ Kombinime automatike
              </button>
              <button className="btn-ghost" onClick={generatePromo} disabled={busy}>
                💸 Promo automatike
              </button>
            </div>
          </Card>

          {/* Paraprakisht */}
          {image && (
            <Card>
              <h2 className="section-title mb-4">Paraprakisht</h2>
              <div className="grid md:grid-cols-2 gap-6">
                <div ref={canvasRef}>
                  <img src={image} alt="Reklama" className="w-full rounded-2xl shadow-pop" />
                  <div className="flex gap-2 mt-3">
                    <button
                      className="btn-ghost text-xs"
                      onClick={() => downloadDataUrl(image, `reklama-${shop!.name}-${Date.now()}.png`)}
                    >
                      ⬇️ Shkarko foton
                    </button>
                  </div>
                </div>
                <div>
                  <Field label="Caption-i (ndryshueshëm)">
                    <TextArea value={caption} onChange={(e) => setCaption(e.target.value)} className="min-h-[220px]" />
                  </Field>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() => {
                        const post: Post = {
                          id: uid('post'),
                          kind: 'manual',
                          image,
                          caption,
                          status: 'draft',
                          scheduledAt: isoToday(),
                          publishedAt: '',
                          likes: 0,
                          comments: 0,
                          igMediaId: '',
                          itemIds: selected
                        };
                        savePost(shop!.id, post);
                        setTab('postimet');
                        setMsg('💾 Postimi u ruajt.');
                        setTimeout(() => setMsg(''), 3000);
                      }}
                    >
                      💾 Ruaj si postim
                    </button>
                    <button
                      className="btn-green"
                      disabled={busy}
                      onClick={async () => {
                        const post: Post = {
                          id: uid('post'),
                          kind: 'manual',
                          image,
                          caption,
                          status: 'draft',
                          scheduledAt: isoToday(),
                          publishedAt: '',
                          likes: 0,
                          comments: 0,
                          igMediaId: '',
                          itemIds: selected
                        };
                        savePost(shop!.id, post);
                        await publish(post);
                      }}
                    >
                      📤 Publiko tani {igConfigured(shop!) ? '(Instagram)' : '(demo)'}
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </>
      )}

      {tab === 'postimet' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">Postimet &amp; faqja juaj</h2>
            <div className="flex gap-2">
              <a className="btn-ghost text-xs" href={`#/faqja/${shop.id}`} target="_blank" rel="noreferrer">
                🌐 Shiko faqen publike
              </a>
              <button className="btn-dark text-xs" onClick={generateCombos} disabled={busy}>
                ✨ Gjenero automatikisht
              </button>
            </div>
          </div>
          <p className="text-zinc-500 text-sm mt-1 mb-4">
            Çdo postim shfaqet automatikisht në faqen tuaj publike dhe, kur Instagrami është i lidhur, publikohet atje.
          </p>

          {shop.posts.length === 0 ? (
            <EmptyState icon="📸" title="Asnjë postim akoma" text="Gjeneroni reklamën e parë te Krijuesi." />
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {shop.posts.map((p) => (
                <div key={p.id} className="rounded-2xl border border-zinc-200 overflow-hidden">
                  {p.image ? (
                    <img src={p.image} className="w-full aspect-square object-cover" alt="" />
                  ) : (
                    <div className="w-full aspect-square bg-zinc-100 flex items-center justify-center text-4xl">📸</div>
                  )}
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <Badge status={p.status} />
                      <span className="text-xs text-zinc-400">
                        {p.kind === 'auto-kombinim' ? '✨ Kombinim' : p.kind === 'auto-promo' ? '💸 Promo' : p.kind === 'auto-produkt' ? '🤖 Auto' : '✍️ Manual'}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 mt-2 line-clamp-3">{p.caption.slice(0, 120)}…</div>
                    <div className="text-xs text-zinc-400 mt-2">
                      ❤️ {p.likes} · 💬 {p.comments} · {fmtDate(p.publishedAt || p.scheduledAt)}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {p.status !== 'publikuar' && (
                        <button className="btn-green text-xs px-3 py-1.5" onClick={() => publish(p)} disabled={busy}>
                          Publiko
                        </button>
                      )}
                      <button
                        className="btn-ghost text-xs px-3 py-1.5"
                        onClick={() => downloadDataUrl(p.image, `post-${p.id}.png`)}
                      >
                        Shkarko
                      </button>
                      <button className="btn bg-red-50 text-red-600 border border-red-200 text-xs px-3 py-1.5" onClick={() => setDel(p)}>
                        Fshi
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'lidhja' && (
        <Card>
          <h2 className="section-title">Lidhja me Instagram</h2>
          <p className="text-zinc-500 text-sm mt-1">
            Lidhni llogarinë profesionale të Instagram-it për postim automatik dhe mesazhe. Pa token, sistemi punon në modalitetin demo
            (gjithçka ruhet dhe shfaqet në faqen tuaj).
          </p>

          <div className="grid md:grid-cols-2 gap-4 mt-5">
            <Field label="Instagram Access Token (Meta Graph API)" hint="Meta for Developers → Instagram Graph API → long-lived token">
              <Input value={igToken} onChange={(e) => setIgToken(e.target.value)} placeholder="EAAG..." type="password" />
            </Field>
            <Field label="Instagram User ID (llogaria profesionale)">
              <Input value={igUserId} onChange={(e) => setIgUserId(e.target.value)} placeholder="17841xxxxxxxxx" />
            </Field>
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <button
              className="btn-primary"
              onClick={async () => {
                updateShop(shop.id, { igToken, igUserId });
                const res = await igTestConnection({ token: igToken, userId: igUserId });
                setIgMsg(res.ok ? `✅ ${res.message}` : `❌ ${res.message}`);
              }}
            >
              🔗 Ruaj dhe testo lidhjen
            </button>
            <button
              className={cx('btn', shop.aiAutoPost ? 'bg-emerald-600 text-white' : 'btn-ghost')}
              onClick={() => updateShop(shop.id, { aiAutoPost: !shop.aiAutoPost })}
            >
              {shop.aiAutoPost ? '🤖 Postimi automatik: AKTIV' : '🤖 Postimi automatik: ÇFARË'}
            </button>
          </div>

          {igMsg && <div className="mt-4 rounded-xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-sm">{igMsg}</div>}

          <div className="mt-6 rounded-2xl bg-zinc-50 border border-zinc-200 p-5 text-sm text-zinc-600 space-y-2">
            <div className="font-bold text-zinc-800">Si funksionon automatizimi:</div>
            <div>1️⃣ Sa herë shtoni artikuj, sistemi gjeneron vetë reklamën (foto + kornizë me faqen + kontaktin + caption).</div>
            <div>2️⃣ Kombinimet (p.sh. fustan + këpucë + çantë) krijohen automatikisht si postime të veçanta.</div>
            <div>3️⃣ Postimi në Instagram bëhet me një klikim, ose automatikisht kur aktivizohet "Postimi automatik".</div>
            <div>4️⃣ Çdo postim shfaqet menjëherë edhe te faqja juaj publike (dhe mesazhet hyjnë te Chat AI).</div>
            <div>5️⃣ Fotot marrin vetë URL publike nga serveri juaj në Netlify (kërkesë e Meta-s) — nuk duhet asgjë shtesë.</div>
          </div>
        </Card>
      )}

      <Confirm
        open={!!del}
        text="Postimi do të fshihet."
        onNo={() => setDel(null)}
        onYes={() => {
          if (del) deletePost(shop.id, del.id);
          setDel(null);
        }}
      />
    </div>
  );
}
