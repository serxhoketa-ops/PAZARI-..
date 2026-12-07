import React, { useMemo, useState } from 'react';
import type { Reservation, Payment } from '../../types';
import { useApp, getShop, saveReservation, deleteReservation, nextInvoiceNo } from '../../store/store';
import { Modal, Field, Input, TextArea, Select } from '../../ui/kit';
import { money, isoToday, uid, fmtDate, cx, overlaps } from '../../lib/format';
import { getModule } from '../../data/modules';
import InvoiceModal from './InvoiceModal';

interface Props {
  open: boolean;
  onClose: () => void;
  editing?: Reservation | null;
}

export default function ReservationModal({ open, onClose, editing }: Props) {
  const db = useApp();
  const shop = getShop();
  const mod = shop ? getModule(shop.module) : null;
  const [clientName, setClientName] = useState(editing?.clientName || '');
  const [clientPhone, setClientPhone] = useState(editing?.clientPhone || '');
  const [itemIds, setItemIds] = useState<string[]>(editing?.itemIds || []);
  const [pickupDate, setPickupDate] = useState(editing?.pickupDate || isoToday());
  const [returnDate, setReturnDate] = useState(editing?.returnDate || isoToday());
  const [fittingDate, setFittingDate] = useState(editing?.fittingDate || '');
  const [description, setDescription] = useState(editing?.description || '');
  const [accessories, setAccessories] = useState(editing?.accessories || '');
  const [value, setValue] = useState(String(editing?.value ?? ''));
  const [extra, setExtra] = useState(String(editing?.extra ?? '0'));
  const [paid, setPaid] = useState(String(editing?.paid ?? '0'));
  const [deposit, setDeposit] = useState(String(editing?.deposit ?? '0'));
  const [status, setStatus] = useState<Reservation['status']>(editing?.status || 'rezervuar');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [invoice, setInvoice] = useState<Reservation | null>(null);
  void db;

  if (!shop || !mod) return null;

  // Artikujt e zënë në intervalin e zgjedhur (përveç rezervimit aktual)
  const busyIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of shop.reservations) {
      if (r.status === 'anuluar' || r.status === 'kthyer') continue;
      if (editing && r.id === editing.id) continue;
      if (overlaps(r.pickupDate, r.returnDate, pickupDate, returnDate)) r.itemIds.forEach((i) => set.add(i));
    }
    return set;
  }, [shop.reservations, pickupDate, returnDate, editing, open]);

  function toggleItem(id: string) {
    setItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function calcValue() {
    const sum = shop!.items.filter((i) => itemIds.includes(i.id)).reduce((a, b) => a + b.price, 0);
    setValue(String(sum));
  }

  function submit(makeInvoice: boolean) {
    const items = shop!.items.filter((i) => itemIds.includes(i.id));
    const res: Reservation = {
      id: editing?.id || uid('res'),
      number: editing?.number || 'F-00000',
      clientName,
      clientPhone,
      itemIds,
      itemLabel: items.map((i) => `${i.code} ${i.name}`).join(', ') || '—',
      pickupDate,
      returnDate,
      fittingDate,
      description,
      accessories,
      value: Number(value) || 0,
      extra: Number(extra) || 0,
      paid: Number(paid) || 0,
      deposit: Number(deposit) || 0,
      status,
      payments: editing?.payments || (Number(paid) > 0 ? [{ id: uid('pay'), date: isoToday(), amount: Number(paid), method: 'Para në dorë', note: '' }] : []),
      invoiceNo: editing?.invoiceNo || '',
      invoiceAt: editing?.invoiceAt || '',
      notes,
      createdAt: editing?.createdAt || isoToday()
    };
    saveReservation(shop!.id, res, makeInvoice && !res.invoiceNo);
    if (makeInvoice) {
      // lexo versionin e ruajtur me numër fature
      const saved = getShop()?.reservations.find((r) => r.id === res.id);
      setInvoice(saved || res);
    }
    onClose();
    if (!makeInvoice) resetForm();
  }

  function resetForm() {
    setClientName('');
    setClientPhone('');
    setItemIds([]);
    setValue('');
    setExtra('0');
    setPaid('0');
    setDeposit('0');
    setNotes('');
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title={editing ? `Ndrysho ${editing.number}` : `Rezervim i ri — ${mod.itemOne}`} wide>
        <div className="space-y-5">
          {/* Klienti */}
          <div>
            <h3 className="font-bold text-sm uppercase tracking-wide text-zinc-500 mb-3">Të dhënat e klientit</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label={`${mod.clientLabel} *`}>
                <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Emri i klientit" />
              </Field>
              <Field label="Telefoni">
                <Input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="069xxxxxxx" />
              </Field>
            </div>
          </div>

          {/* Artikujt */}
          <div>
            <h3 className="font-bold text-sm uppercase tracking-wide text-zinc-500 mb-3">
              Zgjidh {mod.itemMany.toLowerCase()} ({itemIds.length} të zgjedhur)
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {shop.items.map((it) => {
                const busy = busyIds.has(it.id);
                const sel = itemIds.includes(it.id);
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => !busy && toggleItem(it.id)}
                    className={cx(
                      'text-left rounded-xl border-2 p-3 transition-all',
                      sel ? 'border-wine-600 bg-wine-50' : busy ? 'border-zinc-200 bg-zinc-100 opacity-50' : 'border-zinc-200 hover:border-zinc-300'
                    )}
                  >
                    <div className="font-semibold text-sm">
                      {it.code} {it.name}
                    </div>
                    <div className="text-xs text-zinc-500 mt-1">
                      {money(it.price, shop.settings.currency)}
                      {busy && <span className="text-red-600 font-semibold"> · i zënë</span>}
                    </div>
                  </button>
                );
              })}
              {shop.items.length === 0 && <div className="text-sm text-zinc-400 col-span-3 py-4">Shtoni artikuj te {mod.navItem} fillimisht.</div>}
            </div>
            <button type="button" className="btn-ghost text-xs mt-2" onClick={calcValue}>
              🧮 Llogarit vlerën automatikisht
            </button>
          </div>

          {/* Datat */}
          <div>
            <h3 className="font-bold text-sm uppercase tracking-wide text-zinc-500 mb-3">Datat</h3>
            <div className="grid md:grid-cols-3 gap-4">
              <Field label="Marja *">
                <Input type="date" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} />
              </Field>
              <Field label="Kthimi *">
                <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
              </Field>
              <Field label="Data e provës">
                <Input type="date" value={fittingDate} onChange={(e) => setFittingDate(e.target.value)} />
              </Field>
            </div>
          </div>

          {/* Detajet */}
          <div>
            <h3 className="font-bold text-sm uppercase tracking-wide text-zinc-500 mb-3">Detajet e rezervimit</h3>
            <div className="space-y-4">
              <Field label="Përshkrim / ndryshime">
                <TextArea value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
              <Field label="Aksesorë të përfshirë">
                <Input value={accessories} onChange={(e) => setAccessories(e.target.value)} />
              </Field>
            </div>
          </div>

          {/* Pagesa */}
          <div>
            <h3 className="font-bold text-sm uppercase tracking-wide text-zinc-500 mb-3">Pagesa</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Vlera">
                <Input type="number" value={value} onChange={(e) => setValue(e.target.value)} />
              </Field>
              <Field label="Shtesa (transport, gjobë, ekstra)">
                <Input type="number" value={extra} onChange={(e) => setExtra(e.target.value)} />
              </Field>
              <Field label="Paguar">
                <Input type="number" value={paid} onChange={(e) => setPaid(e.target.value)} />
              </Field>
              <Field label="Depozita">
                <Input type="number" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
              </Field>
              <Field label="Statusi">
                <Select value={status} onChange={(e) => setStatus(e.target.value as Reservation['status'])}>
                  <option value="rezervuar">Rezervuar</option>
                  <option value="dorezuar">Dorëzuar</option>
                  <option value="kthyer">Kthyer</option>
                  <option value="anuluar">Anuluar</option>
                </Select>
              </Field>
              <Field label="Shënim">
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
            <div className="mt-3 rounded-xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-sm flex flex-wrap gap-x-6 gap-y-1">
              <span>
                Totali: <b>{money(Number(value) + Number(extra), shop.settings.currency)}</b>
              </span>
              <span>
                Mbetur: <b className="text-red-600">{money(Number(value) + Number(extra) - Number(paid), shop.settings.currency)}</b>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button className="btn-primary" onClick={() => submit(true)}>
              💾 Ruaj dhe krijo faturën
            </button>
            <button className="btn-ghost" onClick={() => submit(false)}>
              Ruaj pa faturë
            </button>
            {editing && (
              <button
                className="btn-danger ml-auto"
                onClick={() => {
                  deleteReservation(shop.id, editing.id);
                  onClose();
                }}
              >
                Fshi rezervimin
              </button>
            )}
          </div>
        </div>
      </Modal>

      <InvoiceModal reservation={invoice} onClose={() => setInvoice(null)} />
    </>
  );
}
