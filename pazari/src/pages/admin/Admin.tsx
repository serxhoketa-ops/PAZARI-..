import React, { useMemo, useRef, useState } from 'react';
import type { ModuleKey, PlanKey, Shop } from '../../types';
import { MODULES, getModule } from '../../data/modules';
import { PLAN_LABELS } from '../../types';
import {
  useApp,
  createShop,
  deleteShop,
  toggleShopActive,
  extendSubscription,
  resetShopPassword,
  updateShop,
  logout,
  shopStatus,
  changeAdminPassword,
  exportBackup,
  importAccounts,
  generatePasswordPlain
} from '../../store/store';
import { money, fmtDate, isoToday, addMonths, uid, cx, pad } from '../../lib/format';
import { Modal, Field, Input, Select, StatCard, Badge, Confirm, EmptyState } from '../../ui/kit';
import { subInvoiceText, waLink } from '../../lib/invoice';

export default function Admin() {
  const db = useApp();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const [module, setModule] = useState<ModuleKey>('veshje_femrash');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [plan, setPlan] = useState<PlanKey>('1m');
  const [price, setPrice] = useState(String(PLAN_LABELS['1m'].price));
  const [paid, setPaid] = useState(String(PLAN_LABELS['1m'].price));
  const [payDate, setPayDate] = useState(isoToday());
  const [msg, setMsg] = useState('');
  const [confirmDel, setConfirmDel] = useState<Shop | null>(null);
  const [extendShop, setExtendShop] = useState<Shop | null>(null);
  const [extPlan, setExtPlan] = useState<PlanKey>('1m');
  const [extAmount, setExtAmount] = useState(String(PLAN_LABELS['1m'].price));
  const [extMethod, setExtMethod] = useState('Transfer bankar');
  const [invoiceShop, setInvoiceShop] = useState<Shop | null>(null);
  const [pwModal, setPwModal] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [resetShop, setResetShop] = useState<Shop | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [importRes, setImportRes] = useState<{ created: Array<{ name: string; username: string; password: string }>; skipped: Array<{ name: string; reason: string }> } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    const total = db.shops.length;
    const active = db.shops.filter((s) => shopStatus(s) === 'aktiv').length;
    const off = db.shops.filter((s) => shopStatus(s) !== 'aktiv').length;
    const cats = new Set(db.shops.map((s) => s.module)).size;
    return { total, active, off, cats };
  }, [db]);

  const byCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of MODULES) map[m.key] = 0;
    for (const s of db.shops) map[s.module] = (map[s.module] || 0) + 1;
    return map;
  }, [db]);

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !username.trim() || password.length < 6) {
      setMsg('❌ Plotësoni emrin, username-in dhe një fjalëkalim me të paktën 6 shenja.');
      return;
    }
    if (db.shops.some((s) => s.username.toLowerCase() === username.trim().toLowerCase())) {
      setMsg('❌ Ky username ekziston tashmë.');
      return;
    }
    const res = await createShop({
      name,
      module,
      username,
      password,
      plan,
      price: Number(price) || 0,
      paid: Number(paid) || 0,
      payDate,
      ownerName: owner
    });
    if (!res.ok) {
      setMsg('❌ ' + (res.error || 'Llogaria nuk u krijua.'));
      return;
    }
    setMsg(`✅ Llogaria "${name}" u krijua! Afati: ${PLAN_LABELS[plan].label} (deri më ${fmtDate(addMonths(payDate, PLAN_LABELS[plan].months))}).`);
    setName('');
    setOwner('');
    setUsername('');
    setPassword('');
    setShowCreate(false);
    setTimeout(() => setMsg(''), 6000);
  }

  async function onImport(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const r = await importAccounts(await f.text());
    if (r.error) setMsg('❌ ' + r.error);
    else setImportRes({ created: r.created, skipped: r.skipped });
  }

  function downloadBackup() {
    const blob = new Blob([exportBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pazari-backup-${isoToday()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="min-h-screen bg-zinc-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* Koka */}
        <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Administrimi</h1>
            <p className="text-zinc-500 mt-1">Pazari · Llogaritë e dyqaneve, abonimet dhe aktivizimi</p>
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={downloadBackup}>
              💾 Backup
            </button>
            <button className="btn-ghost" onClick={() => importRef.current?.click()} title="Importo dyqanet nga një backup i versionit të vjetër">
              📂 Importo backup
            </button>
            <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={onImport} />
            <button className="btn-dark" onClick={() => setPwModal(true)}>
              🔒 Ndrysho fjalëkalimin
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                logout();
                window.location.hash = '#/hyr';
              }}
            >
              Dil
            </button>
          </div>
        </div>

        {db.adminDefaultPassword && (
          <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 px-5 py-4 text-sm flex flex-wrap items-center justify-between gap-3">
            <span>
              ⚠️ <b>Fjalëkalimi i administratorit është ende ai fillestar (admin123).</b> Ndryshojeni tani, përndryshe çdokush mund të hyjë.
            </span>
            <button className="btn-dark text-xs" onClick={() => setPwModal(true)}>
              Ndrysho fjalëkalimin
            </button>
          </div>
        )}

        {msg && (
          <div
            className={cx(
              'mb-6 rounded-2xl border px-5 py-4 text-sm',
              msg.startsWith('❌') ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            )}
          >
            {msg}
          </div>
        )}

        {importRes && (
          <div className="mb-6 rounded-2xl bg-white border border-zinc-200 p-5 text-sm">
            <div className="font-bold mb-1">Importi u krye — {importRes.created.length} dyqane të reja</div>
            <div className="text-zinc-500 mb-3">Ruajini këto fjalëkalime të përkohshme tani (nuk shfaqen më). Dyqanet mund t'i ndryshojnë te Konfigurimi.</div>
            {importRes.created.length > 0 && (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="th">Dyqani</th>
                    <th className="th">Username</th>
                    <th className="th">Fjalëkalimi i përkohshëm</th>
                  </tr>
                </thead>
                <tbody>
                  {importRes.created.map((c) => (
                    <tr key={c.username}>
                      <td className="td font-semibold">{c.name}</td>
                      <td className="td">{c.username}</td>
                      <td className="td font-mono">{c.password}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {importRes.skipped.length > 0 && (
              <div className="mt-3 text-amber-800">Të anashkaluara: {importRes.skipped.map((s) => `${s.name} (${s.reason})`).join(', ')}</div>
            )}
            <button className="btn-ghost text-xs mt-3" onClick={() => setImportRes(null)}>
              Mbyll
            </button>
          </div>
        )}

        {/* Statistikat */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <StatCard label="Dyqane" value={stats.total} />
          <StatCard label="Aktive" value={stats.active} tone="green" />
          <StatCard label="Të çaktivizuara / skaduar" value={stats.off} tone={stats.off ? 'red' : 'default'} />
          <StatCard label="Kategori në përdorim" value={stats.cats} />
          <StatCard
            label="Të ardhura abonimesh"
            value={money(db.shops.reduce((a, s) => a + s.subscription.payments.reduce((x, p) => x + p.amount, 0), 0))}
            tone="wine"
          />
        </div>

        {/* Krijo llogari */}
        <div className="card p-6 mb-8">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="section-title">Krijo llogari të re</h2>
              <p className="text-zinc-500 text-sm mt-1">
                Zgjidhni kategorinë e biznesit: çdo kategori ka panelin, fushat dhe emërtimet e veta. Pronari hyn menjëherë, pa email.
                Afati i abonimit llogaritet automatikisht nga pagesa.
              </p>
            </div>
            <button className="btn-primary" onClick={() => setShowCreate(!showCreate)}>
              {showCreate ? 'Mbyll' : '+ Krijo llogari'}
            </button>
          </div>

          {showCreate && (
            <form onSubmit={submitCreate} className="mt-6 space-y-5 fade-up">
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Emri i dyqanit / biznesit">
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="p.sh. ALTE" />
                </Field>
                <Field label="Pronari (për faturë)">
                  <Input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="p.sh. Ali Demi" />
                </Field>
              </div>

              <div>
                <label className="label">1. Zgjidh modulin (kategorinë)</label>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  {MODULES.map((m) => (
                    <button
                      type="button"
                      key={m.key}
                      onClick={() => setModule(m.key)}
                      className={cx(
                        'text-left rounded-2xl border-2 p-3.5 transition-all',
                        module === m.key ? 'border-wine-600 bg-wine-50 shadow-card' : 'border-zinc-200 bg-white hover:border-zinc-300'
                      )}
                    >
                      <div className="font-bold text-sm">
                        {m.icon} {m.title}
                      </div>
                      <div className="text-xs text-zinc-500 mt-1.5 leading-relaxed line-clamp-3">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label">2. Afati i abonimit (sipas pagesës)</label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(PLAN_LABELS) as PlanKey[]).map((p) => (
                    <button
                      type="button"
                      key={p}
                      onClick={() => {
                        setPlan(p);
                        setPrice(String(PLAN_LABELS[p].price));
                        setPaid(String(PLAN_LABELS[p].price));
                      }}
                      className={cx('btn', plan === p ? 'bg-wine-600 text-white' : 'bg-white border border-zinc-300 text-zinc-600')}
                    >
                      {PLAN_LABELS[p].label}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-zinc-500 mt-2">
                  Skadon automatikisht më: <b className="text-wine-700">{fmtDate(addMonths(payDate, PLAN_LABELS[plan].months))}</b> · Çmimi i
                  sugjeruar: {money(PLAN_LABELS[plan].price)}
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Data e pagesës">
                  <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                </Field>
                <Field label="Vlera e abonimit">
                  <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
                </Field>
                <Field label="E paguar">
                  <Input type="number" value={paid} onChange={(e) => setPaid(e.target.value)} />
                </Field>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Email ose username">
                  <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="p.sh. eris@gmail.com" />
                </Field>
                <Field label="Fjalëkalimi (min. 6 shenja)">
                  <div className="flex gap-2">
                    <Input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" />
                    <button
                      type="button"
                      className="btn-ghost whitespace-nowrap"
                      onClick={() => setPassword(generatePasswordPlain())}
                    >
                      Gjenero
                    </button>
                  </div>
                </Field>
              </div>

              <button className="btn-primary px-8 py-3">Krijo llogarinë</button>
            </form>
          )}
        </div>

        {/* Sipas kategorive */}
        <div className="card p-6 mb-8">
          <h2 className="section-title mb-4">Sipas kategorive</h2>
          <div className="divide-y divide-zinc-100">
            {MODULES.map((m) => (
              <div key={m.key} className="flex items-center justify-between py-2.5">
                <div className="text-sm font-medium">
                  {m.icon} {m.title}
                </div>
                <div className="text-sm font-bold text-zinc-700">{byCat[m.key] || 0}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Llogaritë */}
        <div className="card p-6 mb-8">
          <h2 className="section-title">Llogaritë</h2>
          <p className="text-zinc-500 text-sm mt-1 mb-4">
            Sheh vetëm emrin, kategorinë dhe gjendjen. Të dhënat brenda dyqanit janë private. Afati skadon automatikisht — dyqani bllokohet
            deri në pagesën e radhës.
          </p>

          {db.shops.length === 0 ? (
            <EmptyState title="Asnjë llogari akoma" text="Krijoni llogarinë e parë nga forma më lart." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr>
                    <th className="th">Dyqani</th>
                    <th className="th">Kategoria</th>
                    <th className="th">Hyrja</th>
                    <th className="th">Që nga</th>
                    <th className="th">Skadon më</th>
                    <th className="th">Gjendja</th>
                    <th className="th text-right">Veprime</th>
                  </tr>
                </thead>
                <tbody>
                  {db.shops.map((s) => {
                    const st = shopStatus(s);
                    const mod = getModule(s.module);
                    return (
                      <tr key={s.id} className="hover:bg-zinc-50/60">
                        <td className="td font-semibold">{s.name}</td>
                        <td className="td">
                          <select
                            className="input py-1.5 text-xs max-w-[220px]"
                            value={s.module}
                            onChange={(e) => updateShop(s.id, { module: e.target.value as ModuleKey })}
                          >
                            {MODULES.map((m) => (
                              <option key={m.key} value={m.key}>
                                {m.icon} {m.title}
                              </option>
                            ))}
                          </select>
                          <div className="text-xs text-zinc-400 mt-1">
                            {mod.icon} Panel: {mod.navItem}
                          </div>
                        </td>
                        <td className="td text-zinc-500">{s.username}</td>
                        <td className="td">{fmtDate(s.createdAt)}</td>
                        <td className="td">
                          <span className={cx('font-semibold', s.subscription.expiresAt < isoToday() ? 'text-red-600' : 'text-zinc-700')}>
                            {fmtDate(s.subscription.expiresAt)}
                          </span>
                          <div className="text-xs text-zinc-400">{PLAN_LABELS[s.subscription.plan].label}</div>
                        </td>
                        <td className="td">
                          <Badge status={st === 'aktiv' ? 'Aktiv' : st === 'skaduar' ? 'Skaduar' : 'Çaktivizuar'} />
                        </td>
                        <td className="td">
                          <div className="flex flex-wrap gap-1.5 justify-end">
                            <button
                              className="btn bg-wine-600 text-white text-xs px-3 py-1.5"
                              onClick={() => {
                                setExtendShop(s);
                                setExtPlan('1m');
                                setExtAmount(String(PLAN_LABELS['1m'].price));
                              }}
                            >
                              Zgjato / Pagesë
                            </button>
                            <button
                              className="btn-ghost text-xs px-3 py-1.5"
                              onClick={() => setInvoiceShop(s)}
                              title="Faturat e abonimit"
                            >
                              Fatura
                            </button>
                            <button className="btn-ghost text-xs px-3 py-1.5" onClick={() => toggleShopActive(s.id)}>
                              {s.suspended || !s.active ? 'Aktivizo' : 'Çaktivizo'}
                            </button>
                            <button
                              className="btn-ghost text-xs px-3 py-1.5"
                              onClick={() => {
                                setResetShop(s);
                                setResetPw(generatePasswordPlain());
                              }}
                            >
                              Fjalëkalim i ri
                            </button>
                            <button className="btn bg-red-50 text-red-600 border border-red-200 text-xs px-3 py-1.5" onClick={() => setConfirmDel(s)}>
                              Fshi
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-5 flex flex-wrap gap-3 items-center justify-between">
          <div className="text-sm text-zinc-500">
            💡 <b>Këshillë:</b> të gjitha të dhënat ruhen në serverin e Netlify dhe dalin automatikisht në çdo pajisje.
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setPwModal(true)}>
              Ndrysho fjalëkalimin tim
            </button>
            <button
              className="btn-dark"
              onClick={() => {
                logout();
                window.location.hash = '#/hyr';
              }}
            >
              Dil
            </button>
          </div>
        </div>
      </div>

      {/* Modal — zgjatimi i abonimit */}
      <Modal open={!!extendShop} onClose={() => setExtendShop(null)} title={`Zgjato abonimin — ${extendShop?.name || ''}`}>
        <div className="space-y-4">
          <div>
            <label className="label">Afati i ri</label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(PLAN_LABELS) as PlanKey[]).map((p) => (
                <button
                  key={p}
                  className={cx('btn', extPlan === p ? 'bg-wine-600 text-white' : 'bg-white border border-zinc-300 text-zinc-600')}
                  onClick={() => {
                    setExtPlan(p);
                    setExtAmount(String(PLAN_LABELS[p].price));
                  }}
                >
                  {PLAN_LABELS[p].label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Vlera e pagesës">
              <Input type="number" value={extAmount} onChange={(e) => setExtAmount(e.target.value)} />
            </Field>
            <Field label="Mënyra e pagesës">
              <Select value={extMethod} onChange={(e) => setExtMethod(e.target.value)}>
                <option>Transfer bankar</option>
                <option>Para në dorë</option>
                <option>Kartë krediti</option>
                <option>PayPal</option>
              </Select>
            </Field>
          </div>
          <div className="rounded-xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-sm text-zinc-600">
            Afati aktual: <b>{fmtDate(extendShop?.subscription.expiresAt)}</b> → i riu:{' '}
            <b className="text-wine-700">
              {fmtDate(
                addMonths(
                  extendShop && extendShop.subscription.expiresAt > isoToday() ? extendShop.subscription.expiresAt : isoToday(),
                  PLAN_LABELS[extPlan].months
                )
              )}
            </b>
            . Do të gjenerohet fatura e abonimit automatikisht.
          </div>
          <button
            className="btn-primary w-full"
            onClick={() => {
              if (extendShop) {
                extendSubscription(extendShop.id, extPlan, Number(extAmount) || 0, extMethod);
                setExtendShop(null);
              }
            }}
          >
            Ruaj pagesën + zgjato abonimin
          </button>
        </div>
      </Modal>

      {/* Modal — faturat e abonimit */}
      <Modal open={!!invoiceShop} onClose={() => setInvoiceShop(null)} title={`Faturat e abonimit — ${invoiceShop?.name || ''}`} wide>
        {invoiceShop && invoiceShop.subscription.payments.length === 0 ? (
          <EmptyState title="Asnjë pagesë akoma" />
        ) : (
          <div className="space-y-4">
            {invoiceShop?.subscription.payments
              .slice()
              .reverse()
              .map((p) => (
                <div key={p.id} className="rounded-2xl border border-zinc-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">
                        {p.invoiceNo} · {money(p.amount)}
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">
                        {fmtDate(p.date)} · {p.method} · Periudha {fmtDate(p.periodFrom)} — {fmtDate(p.periodTo)}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button className="btn-ghost text-xs" onClick={() => window.print()}>
                        Printo
                      </button>
                      <a
                        className="btn-green text-xs"
                        href={waLink(invoiceShop.settings.phone, invoiceShop.settings.whatsappCode, subInvoiceText(invoiceShop, p))}
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>
                  <pre className="mt-3 whitespace-pre-wrap text-xs text-zinc-600 bg-zinc-50 rounded-xl p-3 printable">{subInvoiceText(invoiceShop, p)}</pre>
                </div>
              ))}
          </div>
        )}
      </Modal>

      {/* Modal — fjalëkalim admin */}
      <Modal open={pwModal} onClose={() => setPwModal(false)} title="Ndrysho fjalëkalimin tim">
        <div className="space-y-4">
          <Field label="Fjalëkalimi aktual">
            <Input type="password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
          </Field>
          <Field label="Fjalëkalimi i ri (min. 6 shenja)">
            <Input value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          </Field>
          {pwMsg && <div className="text-sm text-red-600">{pwMsg}</div>}
          <button
            className="btn-primary"
            onClick={async () => {
              const err = await changeAdminPassword(oldPw, newPw);
              if (err) setPwMsg(err);
              else {
                setPwMsg('');
                setPwModal(false);
                setOldPw('');
                setNewPw('');
              }
            }}
          >
            Ruaj
          </button>
        </div>
      </Modal>

      {/* Modal — fjalëkalim dyqani */}
      <Modal open={!!resetShop} onClose={() => setResetShop(null)} title={`Fjalëkalim i ri — ${resetShop?.name || ''}`}>
        <div className="space-y-4">
          <Field label="Fjalëkalimi i ri">
            <div className="flex gap-2">
              <Input value={resetPw} onChange={(e) => setResetPw(e.target.value)} />
              <button className="btn-ghost whitespace-nowrap" onClick={() => setResetPw(generatePasswordPlain())}>
                Gjenero
              </button>
            </div>
          </Field>
          <button
            className="btn-primary"
            onClick={async () => {
              if (resetShop && resetPw.length >= 6) {
                await resetShopPassword(resetShop.id, resetPw);
                setResetShop(null);
              }
            }}
          >
            Ruaj
          </button>
        </div>
      </Modal>

      <Confirm
        open={!!confirmDel}
        text={`Llogaria "${confirmDel?.name}" dhe të gjitha të dhënat e saj do të fshihen përfundimisht.`}
        onNo={() => setConfirmDel(null)}
        onYes={() => {
          if (confirmDel) deleteShop(confirmDel.id);
          setConfirmDel(null);
        }}
      />
    </div>
  );
}
