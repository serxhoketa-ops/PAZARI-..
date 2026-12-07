import React, { useMemo, useState } from 'react';
import { useApp, getShop } from '../../store/store';
import { getModule } from '../../data/modules';
import { money, fmtDate, isoToday, daysBetween, cx } from '../../lib/format';
import { StatCard, Card, EmptyState, Badge } from '../../ui/kit';
import ReservationModal from './ReservationModal';
import InvoiceModal from './InvoiceModal';
import type { Reservation } from '../../types';

export default function Dashboard() {
  const db = useApp();
  const shop = getShop();
  const [editRes, setEditRes] = useState<Reservation | null>(null);
  const [invoice, setInvoice] = useState<Reservation | null>(null);
  void db;

  const stats = useMemo(() => {
    const active = (shop?.reservations || []).filter((r) => r.status === 'rezervuar' || r.status === 'dorezuar');
    const collected = (shop?.reservations || []).reduce((a, r) => a + r.paid, 0);
    const debts = (shop?.reservations || []).reduce((a, r) => a + Math.max(0, r.value + r.extra - r.paid), 0);
    return {
      items: shop?.items.length || 0,
      active: active.length,
      collected,
      debts
    };
  }, [shop, db]);

  if (!shop) return null;
  const mod = getModule(shop.module);
  const today = isoToday();

  const todayAndLate = shop.reservations
    .filter((r) => r.status !== 'anuluar' && r.status !== 'kthyer' && (r.returnDate <= today || r.pickupDate <= today))
    .sort((a, b) => a.returnDate.localeCompare(b.returnDate));

  const fittings = shop.reservations
    .filter((r) => r.fittingDate && r.fittingDate >= today && r.status !== 'anuluar' && r.status !== 'kthyer')
    .sort((a, b) => a.fittingDate.localeCompare(b.fittingDate));

  const cleaning = shop.items.filter((i) => i.status === 'pastrim' || i.status === 'mirembajtje');

  const recent = [...shop.reservations].sort((a, b) => (b.createdAt + b.number).localeCompare(a.createdAt + a.number)).slice(0, 6);

  return (
    <div className="space-y-6 fade-up">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={mod.itemMany} value={stats.items} />
        <StatCard label="Rezervime aktive" value={stats.active} tone="wine" />
        <StatCard label="Arkëtuar" value={money(stats.collected, shop.settings.currency)} tone="green" />
        <StatCard label="Detyrime" value={money(stats.debts, shop.settings.currency)} tone={stats.debts > 0 ? 'red' : 'default'} />
      </div>

      <Card>
        <h2 className="section-title mb-4">Sot dhe të vonuara</h2>
        {todayAndLate.length === 0 ? (
          <div className="text-center text-zinc-400 py-8">Asgjë për sot. Çdo gjë është në rregull.</div>
        ) : (
          <div className="space-y-2">
            {todayAndLate.map((r) => {
              const late = r.returnDate < today && r.status !== 'kthyer';
              return (
                <div
                  key={r.id}
                  className={cx(
                    'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3',
                    late ? 'border-red-200 bg-red-50' : 'border-zinc-200 bg-zinc-50'
                  )}
                >
                  <div>
                    <div className="font-semibold">
                      {r.number} · {r.clientName}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {r.itemLabel} · {fmtDate(r.pickupDate)} → {fmtDate(r.returnDate)}
                      {late && <span className="text-red-600 font-semibold"> · vonuar {daysBetween(r.returnDate, today)} ditë</span>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-ghost text-xs" onClick={() => setEditRes(r)}>
                      Ndrysho
                    </button>
                    {r.invoiceNo ? (
                      <button className="btn-primary text-xs" onClick={() => setInvoice(r)}>
                        Fatura
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="section-title mb-4">Provat e ardhshme</h2>
        {fittings.length === 0 ? (
          <div className="text-center text-zinc-400 py-8">Asnjë provë e planifikuar.</div>
        ) : (
          <div className="space-y-2">
            {fittings.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-zinc-200 px-4 py-3">
                <div>
                  <div className="font-semibold">
                    {fmtDate(r.fittingDate)} · {r.clientName}
                  </div>
                  <div className="text-xs text-zinc-500">{r.itemLabel}</div>
                </div>
                <button className="btn-ghost text-xs" onClick={() => setEditRes(r)}>
                  Hap
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="section-title mb-4">Për pastrim / kontroll</h2>
        {cleaning.length === 0 ? (
          <div className="text-center text-zinc-400 py-8">Asgjë në pastrim.</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {cleaning.map((i) => (
              <div key={i.id} className="rounded-xl border border-zinc-200 p-3">
                <div className="font-semibold text-sm">
                  {i.code} {i.name}
                </div>
                <div className="mt-1">
                  <Badge status={i.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="section-title mb-4">Rezervimet e fundit</h2>
        {recent.length === 0 ? (
          <EmptyState title="Nuk ka regjistrime" text="Krijoni rezervimin e parë me butonin + Rezervim i ri." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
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
                </tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50">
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
                    <td className="td text-right">{money(r.value, shop.settings.currency)}</td>
                    <td className="td text-right">{money(r.paid, shop.settings.currency)}</td>
                    <td className={cx('td text-right', r.value + r.extra - r.paid > 0 && 'text-red-600 font-semibold')}>
                      {money(Math.max(0, r.value + r.extra - r.paid), shop.settings.currency)}
                    </td>
                    <td className="td">
                      <Badge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ReservationModal open={!!editRes} onClose={() => setEditRes(null)} editing={editRes} />
      <InvoiceModal reservation={invoice} onClose={() => setInvoice(null)} />
    </div>
  );
}
