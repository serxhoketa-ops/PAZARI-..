import React, { useState } from 'react';
import type { Reservation } from '../../types';
import { useApp, getShop, saveReservation } from '../../store/store';
import { getModule } from '../../data/modules';
import { money, fmtDate, isoToday, cx, uid } from '../../lib/format';
import { Card, Badge, EmptyState, Select, Input } from '../../ui/kit';
import ReservationModal from './ReservationModal';
import InvoiceModal from './InvoiceModal';

export default function Reservations({ onNew }: { onNew: () => void }) {
  const db = useApp();
  const shop = getShop();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('te_gjitha');
  const [edit, setEdit] = useState<Reservation | null>(null);
  const [invoice, setInvoice] = useState<Reservation | null>(null);
  void db;

  if (!shop) return null;
  const mod = getModule(shop.module);

  const rows = shop.reservations
    .filter((r) => {
      if (filter === 'aktive' && !(r.status === 'rezervuar' || r.status === 'dorezuar')) return false;
      if (filter === 'kthyer' && r.status !== 'kthyer') return false;
      if (filter === 'borxh' && r.value + r.extra - r.paid <= 0) return false;
      if (filter === 'vonuara' && !(r.returnDate < isoToday() && r.status !== 'kthyer' && r.status !== 'anuluar')) return false;
      return !q || [r.number, r.clientName, r.clientPhone, r.itemLabel].join(' ').toLowerCase().includes(q.toLowerCase());
    })
    .sort((a, b) => b.number.localeCompare(a.number));

  function quickPay(r: Reservation) {
    const remaining = r.value + r.extra - r.paid;
    const amountStr = prompt(`Pagesë për ${r.number} — mbetur ${remaining} Lek.\nShuani vlerën që paguhet:`, String(remaining));
    if (!amountStr) return;
    const amount = Number(amountStr) || 0;
    const updated: Reservation = {
      ...r,
      paid: r.paid + amount,
      payments: [...r.payments, { id: uid('pay'), date: isoToday(), amount, method: 'Para në dorë', note: 'Pagesë e shpejtë' }]
    };
    saveReservation(shop!.id, updated, false);
  }

  function setStatus(r: Reservation, status: Reservation['status']) {
    saveReservation(shop!.id, { ...r, status }, false);
  }

  return (
    <div className="space-y-5 fade-up">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title">Rezervimet</h2>
            <p className="text-zinc-500 text-sm mt-1">Pagesat dhe statuset · faturat gjenerohen automatikisht</p>
          </div>
          <button className="btn-primary" onClick={onNew}>
            + Rezervim i ri
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <input className="input max-w-xs" placeholder="Kërko klient, telefon…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input max-w-[180px]" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="te_gjitha">Të gjitha</option>
            <option value="aktive">Aktive</option>
            <option value="borxh">Me borxh</option>
            <option value="vonuara">Të vonuara</option>
            <option value="kthyer">Të kthyera</option>
          </select>
        </div>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon="⏱️" title="Asnjë rezervim" text="Shtoni rezervimin e parë me butonin + Rezervim i ri." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px]">
              <thead>
                <tr>
                  <th className="th">Nr</th>
                  <th className="th">{mod.clientLabel}</th>
                  <th className="th">{mod.itemOne}</th>
                  <th className="th">Afati</th>
                  <th className="th text-right">Vlera</th>
                  <th className="th text-right">Paguar</th>
                  <th className="th text-right">Mbetur</th>
                  <th className="th">Statusi</th>
                  <th className="th text-right">Veprime</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const remaining = Math.max(0, r.value + r.extra - r.paid);
                  const late = r.returnDate < isoToday() && r.status !== 'kthyer' && r.status !== 'anuluar';
                  return (
                    <tr key={r.id} className={cx('hover:bg-zinc-50', late && 'bg-red-50/40')}>
                      <td className="td font-semibold">{r.number}</td>
                      <td className="td">
                        {r.clientName}
                        <div className="text-xs text-zinc-400">{r.clientPhone}</div>
                      </td>
                      <td className="td">{r.itemLabel}</td>
                      <td className="td">
                        {fmtDate(r.pickupDate)}
                        <div className="text-xs text-zinc-400">{fmtDate(r.returnDate)}</div>
                      </td>
                      <td className="td text-right">{money(r.value + r.extra, shop.settings.currency)}</td>
                      <td className="td text-right text-emerald-700">{money(r.paid, shop.settings.currency)}</td>
                      <td className={cx('td text-right font-semibold', remaining > 0 ? 'text-red-600' : 'text-zinc-500')}>{money(remaining, shop.settings.currency)}</td>
                      <td className="td">
                        <Badge status={r.status} />
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap gap-1.5 justify-end">
                          {r.invoiceNo ? (
                            <button className="btn bg-wine-600 text-white text-xs px-3 py-1.5" onClick={() => setInvoice(r)}>
                              Faturë
                            </button>
                          ) : (
                            <button
                              className="btn-ghost text-xs px-3 py-1.5"
                              onClick={() => saveReservation(shop.id, r, true)}
                              title="Gjenero faturë"
                            >
                              + Faturë
                            </button>
                          )}
                          <button className="btn-ghost text-xs px-3 py-1.5" onClick={() => setEdit(r)}>
                            Ndrysho
                          </button>
                          {remaining > 0 && (
                            <button className="btn bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-3 py-1.5" onClick={() => quickPay(r)}>
                              + Pagesë
                            </button>
                          )}
                          {r.status === 'rezervuar' && (
                            <button className="btn-ghost text-xs px-3 py-1.5" onClick={() => setStatus(r, 'dorezuar')}>
                              Dorëzo
                            </button>
                          )}
                          {r.status === 'dorezuar' && (
                            <button className="btn-ghost text-xs px-3 py-1.5" onClick={() => setStatus(r, 'kthyer')}>
                              Kthe
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ReservationModal open={!!edit} onClose={() => setEdit(null)} editing={edit} />
      <InvoiceModal reservation={invoice} onClose={() => setInvoice(null)} />
    </div>
  );
}
