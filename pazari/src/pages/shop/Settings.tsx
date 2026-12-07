import React, { useState } from 'react';
import { useApp, getShop, updateShop, updateShopSettings, exportBackup, importBackup, logout, syncNow, resetShopPassword } from '../../store/store';
import { readImage } from '../../lib/image';
import { getModule } from '../../data/modules';
import { fmtDate, fmtDateTime, isoToday } from '../../lib/format';
import { PLAN_LABELS } from '../../types';
import { Card, Field, Input, Select } from '../../ui/kit';

export default function Settings() {
  const db = useApp();
  const shop = getShop();
  const [msg, setMsg] = useState('');
  const [newPw, setNewPw] = useState('');
  const [installTip, setInstallTip] = useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  if (!shop) return null;
  const mod = getModule(shop.module);
  const s = shop.settings;

  function flash(t: string) {
    setMsg(t);
    setTimeout(() => setMsg(''), 4000);
  }

  function onLogo(file: File | undefined) {
    if (!file) return;
    readImage(file, 480)
      .then((data) => {
        updateShopSettings(shop!.id, { logo: data });
        flash('✅ Logo-ja u ruajt.');
      })
      .catch(() => flash('⚠️ Foto nuk u lexua.'));
  }

  function downloadBackup() {
    const blob = new Blob([exportBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pazari-${shop!.name}-${isoToday()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    flash('💾 Backup-i u shkarkua.');
  }

  return (
    <div className="space-y-6 fade-up">
      {msg && <div className="rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-4 text-sm">{msg}</div>}

      {/* Të dhënat e dyqanit */}
      <Card>
        <h2 className="section-title">Të dhënat e dyqanit</h2>
        <div className="flex items-center gap-2 mt-2 mb-5 text-sm text-zinc-500">
          <span>Moduli:</span>
          <span className="pill-wine">
            {mod.icon} {mod.title}
          </span>
          <span className="text-xs">(caktohet nga administratori)</span>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Emri i dyqanit">
            <Input value={s.ownerName ? shop.name : shop.name} onChange={(e) => updateShop(shop.id, { name: e.target.value })} />
          </Field>
          <Field label="Telefoni">
            <Input value={s.phone} onChange={(e) => updateShopSettings(shop.id, { phone: e.target.value })} />
          </Field>
          <Field label="Pronari (shfaqet në faturë)">
            <Input value={s.ownerName} onChange={(e) => updateShopSettings(shop.id, { ownerName: e.target.value })} />
          </Field>
          <Field label="Adresa">
            <Input value={s.address} onChange={(e) => updateShopSettings(shop.id, { address: e.target.value })} />
          </Field>
          <Field label="Monedha (Lek, €, MKD…)">
            <Input value={s.currency} onChange={(e) => updateShopSettings(shop.id, { currency: e.target.value })} />
          </Field>
          <Field label="Kodi i shtetit për WhatsApp (p.sh. 355)">
            <Input value={s.whatsappCode} onChange={(e) => updateShopSettings(shop.id, { whatsappCode: e.target.value })} />
          </Field>
          <Field label="Instagram (@emri)">
            <Input value={s.instagram} onChange={(e) => updateShopSettings(shop.id, { instagram: e.target.value })} />
          </Field>
          <Field label="Ngjyra e dyqanit">
            <input
              type="color"
              value={s.color}
              onChange={(e) => updateShopSettings(shop.id, { color: e.target.value })}
              className="w-16 h-11 rounded-xl border border-zinc-300 cursor-pointer"
            />
          </Field>
          <Field label="Logo (shfaqet te fatura)">
            <input type="file" accept="image/*" className="input" onChange={(e) => onLogo(e.target.files?.[0])} />
            {s.logo && <img src={s.logo} className="mt-2 w-16 h-16 rounded-xl object-cover" alt="" />}
          </Field>
        </div>
      </Card>

      {/* Abonimi */}
      <Card>
        <h2 className="section-title">Abonimi</h2>
        <div className="grid md:grid-cols-3 gap-4 mt-4">
          <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4">
            <div className="text-sm text-zinc-500">Plani</div>
            <div className="text-xl font-bold">{PLAN_LABELS[shop.subscription.plan].label}</div>
          </div>
          <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4">
            <div className="text-sm text-zinc-500">Skadon më</div>
            <div className="text-xl font-bold">{fmtDate(shop.subscription.expiresAt)}</div>
          </div>
          <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4">
            <div className="text-sm text-zinc-500">Vlera</div>
            <div className="text-xl font-bold">{shop.subscription.price} {s.currency}</div>
          </div>
        </div>
        <p className="text-xs text-zinc-400 mt-3">
          Abonimi menaxhohet nga administratori. Kur afati skadon, hyrja bllokohet automatikisht deri në pagesën e radhës.
        </p>
      </Card>

      {/* Llogaria */}
      <Card>
        <h2 className="section-title">Llogaria</h2>
        <div className="text-sm text-zinc-600 mt-2">
          Hyrë si: <b>{shop.username}</b> · Të dhënat ruhen në server dhe shfaqen në çdo pajisje ku hyni me këtë përdorues.
        </div>
        <div className="grid md:grid-cols-2 gap-4 mt-4">
          <Field label="Fjalëkalim i ri (min. 6 shenja)">
            <Input value={newPw} onChange={(e) => setNewPw(e.target.value)} type="password" />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            className="btn-primary"
            onClick={async () => {
              if (newPw.length < 6) return flash('⚠️ Fjalëkalimi duhet të ketë të paktën 6 shenja.');
              const err = await resetShopPassword(shop.id, newPw);
              if (err) return flash('❌ ' + err);
              setNewPw('');
              flash('✅ Fjalëkalimi u ndryshua.');
            }}
          >
            Ndrysho fjalëkalimin
          </button>
          <button
            className="btn-dark"
            onClick={() => {
              logout();
              window.location.hash = '#/hyr';
            }}
          >
            Dil nga llogaria
          </button>
        </div>
      </Card>

      {/* App në celular */}
      <Card>
        <h2 className="section-title">Aplikacioni në celular (Android &amp; iPhone)</h2>
        <p className="text-sm text-zinc-500 mt-2">
          Pazari është aplikacion PWA — instalohet direkt nga shfletuesi pa dyqane aplikacionesh dhe funksionon si app i zakonshëm.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <button className="btn-primary" onClick={() => setInstallTip(!installTip)}>
            📱 Si ta instaloj në telefon?
          </button>
        </div>
        {installTip && (
          <div className="mt-4 rounded-2xl bg-zinc-50 border border-zinc-200 p-5 text-sm text-zinc-700 space-y-3">
            <div>
              <b>iPhone (Safari):</b>
              <ol className="list-decimal ml-5 mt-1 space-y-1">
                <li>Hapni faqen në Safari</li>
                <li>Shtypni butonin <b>Share</b> (□ me shigjetë)</li>
                <li>Zgjidhni <b>Shto në Ekranin Kryesor</b> → <b>Shto</b></li>
              </ol>
            </div>
            <div>
              <b>Android (Chrome):</b>
              <ol className="list-decimal ml-5 mt-1 space-y-1">
                <li>Hapni faqen në Chrome</li>
                <li>Menynë <b>⋮</b> → <b>Instalo aplikacionin</b> (ose "Shto në ekranin kryesor")</li>
                <li>Konfirmoni me <b>Instalo</b></li>
              </ol>
            </div>
            <div className="text-xs text-zinc-500">
              Pas instalimit, Pazari hapet si aplikacion i pavarur, me ikonën e vet, pa shfletues.
            </div>
          </div>
        )}
      </Card>

      {/* Sinkronizimi */}
      <Card>
        <h2 className="section-title">Sinkronizimi me serverin</h2>
        <p className="text-sm text-zinc-500 mt-2">
          Çdo ndryshim ruhet automatikisht në server dhe del menjëherë në telefon, kompjuter ose tabletin tuaj — hyni vetëm me të njëjtin përdorues.
          Pa internet, ndryshimet ruhen në pajisje dhe dërgohen sapo kthehet lidhja.
        </p>
        <div className="grid md:grid-cols-3 gap-4 mt-4">
          <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4">
            <div className="text-sm text-zinc-500">Gjendja</div>
            <div className="text-lg font-bold">
              {db.sync.status === 'ok' ? '✅ Sinkronizuar' : db.sync.status === 'sinkronizim' ? '🔄 Duke sinkronizuar…' : db.sync.status === 'offline' ? '📴 Pa internet' : '⚠️ Gabim'}
            </div>
          </div>
          <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4">
            <div className="text-sm text-zinc-500">Sinkronizimi i fundit</div>
            <div className="text-lg font-bold">{db.sync.lastSync ? fmtDateTime(db.sync.lastSync) : '—'}</div>
          </div>
          <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4">
            <div className="text-sm text-zinc-500">Ndryshime në pritje</div>
            <div className="text-lg font-bold">{db.sync.pending}</div>
          </div>
        </div>
        {db.sync.error && <div className="mt-3 text-sm text-red-600">{db.sync.error}</div>}
        <div className="flex flex-wrap gap-2 mt-4">
          <button
            className="btn-primary"
            onClick={async () => {
              await syncNow();
              flash('✅ Sinkronizimi u krye.');
            }}
          >
            🔄 Sinkronizo tani
          </button>
        </div>
      </Card>

      {/* Backup */}
      <Card>
        <h2 className="section-title">Backup</h2>
        <p className="text-sm text-zinc-500 mt-2">Eksportoni një backup çdo javë. Importi rikthen të gjitha të dhënat.</p>
        <div className="flex flex-wrap gap-2 mt-4">
          <button className="btn-primary" onClick={downloadBackup}>
            💾 Eksporto
          </button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}>
            📂 Importo
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const text = await f.text();
              const err = await importBackup(text);
              flash(err ? '❌ ' + err : '✅ Backup-i u importua.');
            }}
          />
          <button
            className="btn-danger"
            onClick={() => {
              if (confirm('Të fshihen të gjitha të dhënat e këtij dyqani? Kjo nuk kthehet.')) {
                updateShop(shop.id, { items: [], reservations: [], chats: [], posts: [] });
                flash('🗑️ Të dhënat e dyqanit u fshinë.');
              }
            }}
          >
            🗑️ Fshi të gjitha
          </button>
        </div>
      </Card>
    </div>
  );
}
