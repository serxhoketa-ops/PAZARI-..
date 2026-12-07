import React, { useState } from 'react';
import type { Item, ItemStatus } from '../../types';
import { useApp, getShop, saveItem, deleteItem } from '../../store/store';
import { getModule } from '../../data/modules';
import { money, uid, cx } from '../../lib/format';
import { readImage } from '../../lib/image';
import { Modal, Field, Input, TextArea, Select, Badge, Confirm, EmptyState } from '../../ui/kit';

const STATUS_LABELS: Record<ItemStatus, string> = {
  lire: 'I lirë',
  rezervuar: 'Rezervuar',
  me_qira: 'Me qira',
  pastrim: 'Në pastrim',
  mirembajtje: 'Mirëmbajtje'
};

export default function Inventory() {
  const db = useApp();
  const shop = getShop();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Item | null>(null);
  const [del, setDel] = useState<Item | null>(null);
  const [form, setForm] = useState<Item | null>(null);
  void db;

  if (!shop) return null;
  const mod = getModule(shop.module);

  const items = shop.items.filter(
    (i) => !q || [i.code, i.name, i.size, i.color, i.kind, i.designer].join(' ').toLowerCase().includes(q.toLowerCase())
  );

  function openNew() {
    setEdit(null);
    setForm({
      id: uid('item'),
      code: `${mod.itemOne.charAt(0).toUpperCase()}-${String(shop!.items.length + 1).padStart(3, '0')}`,
      name: '',
      size: '',
      color: '',
      kind: '',
      designer: '',
      price: 0,
      salePrice: 0,
      status: 'lire',
      photo: '',
      notes: '',
      createdAt: new Date().toISOString().slice(0, 10)
    });
    setOpen(true);
  }

  function openEdit(it: Item) {
    setEdit(it);
    setForm({ ...it });
    setOpen(true);
  }

  function onPhoto(file: File | undefined) {
    if (!file || !form) return;
    readImage(file, 900)
      .then((data) => setForm((f) => (f ? { ...f, photo: data } : f)))
      .catch(() => alert('Foto nuk u lexua. Provoni një foto tjetër.'));
  }

  return (
    <div className="space-y-5 fade-up">
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title">Inventari</h2>
            <p className="text-zinc-500 text-sm mt-1">
              {shop.items.length} {mod.itemMany.toLowerCase()} në katalog · {shop.items.filter((i) => i.status === 'lire').length} të lirë
            </p>
          </div>
          <div className="flex gap-2 flex-1 min-w-[240px] max-w-md">
            <input className="input" placeholder="Kërko…" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn-primary whitespace-nowrap" onClick={openNew}>
              + Shto {mod.itemOne.toLowerCase()}
            </button>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={mod.icon}
            title={shop.items.length === 0 ? `Asnjë ${mod.itemOne.toLowerCase()} akoma` : 'Asnjë rezultat'}
            text={shop.items.length === 0 ? `Shtoni ${mod.itemMany.toLowerCase()}t e para për të filluar rezervimet.` : 'Provoni një kërkim tjetër.'}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((it) => (
            <div key={it.id} className="card overflow-hidden flex flex-col">
              <div className="aspect-[3/4] bg-zinc-100 relative">
                {it.photo ? (
                  <img src={it.photo} alt={it.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-6xl opacity-40">{mod.icon}</div>
                )}
                <div className="absolute top-2 right-2">
                  <Badge status={it.status === 'lire' ? 'lire' : it.status} />
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <div className="font-bold">
                  {it.code} {it.name}
                </div>
                <div className="text-xs text-zinc-500 mt-1">
                  {it.size && `Masa ${it.size}`}
                  {it.size && it.color && ' · '}
                  {it.color}
                </div>
                <div className="text-wine-700 font-bold mt-2">{money(it.price, shop.settings.currency)}</div>
                {it.salePrice > 0 && <div className="text-xs text-emerald-700">Në shitje: {money(it.salePrice, shop.settings.currency)}</div>}
                <div className="flex gap-1.5 mt-3 pt-3 border-t border-zinc-100">
                  <button className="btn-primary text-xs px-3 py-1.5 flex-1" onClick={() => openEdit(it)}>
                    Ndrysho
                  </button>
                  <button className="btn-ghost text-xs px-3 py-1.5" onClick={() => setDel(it)}>
                    Fshi
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal — shto / ndrysho */}
      <Modal open={open} onClose={() => setOpen(false)} title={edit ? `Ndrysho ${mod.itemOne.toLowerCase()}` : `${mod.itemOne} i ri`} wide>
        {form && (
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Kodi *">
                <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </Field>
              <Field label="Emri *">
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Masa">
                <Input value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} />
              </Field>
              <Field label="Ngjyra">
                <Input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
              </Field>
              <Field label="Lloji">
                <Input value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} />
              </Field>
              <Field label="Dizajneri / marka">
                <Input value={form.designer} onChange={(e) => setForm({ ...form, designer: e.target.value })} />
              </Field>
              <Field label="Çmimi i qirasë">
                <Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
              </Field>
              <Field label="Çmimi në shitje (opsional)">
                <Input type="number" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })} />
              </Field>
              <Field label="Gjendja">
                <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ItemStatus })}>
                  {(Object.keys(STATUS_LABELS) as ItemStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {STATUS_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Foto">
                <input type="file" accept="image/*" className="input" onChange={(e) => onPhoto(e.target.files?.[0])} />
                {form.photo && <img src={form.photo} className="mt-2 w-20 h-20 rounded-xl object-cover" alt="" />}
              </Field>
            </div>
            <Field label="Shënime">
              <TextArea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <button
              className="btn-primary"
              onClick={() => {
                if (form.name.trim() && form.code.trim()) {
                  saveItem(shop.id, form);
                  setOpen(false);
                }
              }}
            >
              Ruaj
            </button>
          </div>
        )}
      </Modal>

      <Confirm
        open={!!del}
        text={`${del?.code} ${del?.name} do të fshihet nga katalogu.`}
        onNo={() => setDel(null)}
        onYes={() => {
          if (del) deleteItem(shop.id, del.id);
          setDel(null);
        }}
      />
    </div>
  );
}
