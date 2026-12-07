import React, { useMemo, useState } from 'react';
import { useApp, getShop } from '../../store/store';
import { getModule } from '../../data/modules';
import { money, fmtDate, isoToday, cx } from '../../lib/format';
import { StatCard, Card, Badge, EmptyState } from '../../ui/kit';
import InvoiceModal from './InvoiceModal';
import type { Reservation } from '../../types';

export default function Finances() {
  const db = useApp();
  const shop = getShop();
  const [invoice, setInvoice] = useState<Reservation | null>(null);
  void db;

  const totals = useMemo(() => {
    const rs = shop?.reservations || [];
    const value = rs.filter((r) => r.status !== 'anuluar').reduce((a, r) => a + r.value + r.extra, 0);
    const paid = rs.reduce((a, r) => a + r.paid, 0);
    const remaining = Math.max(0, value - paid);
    const deposits = rs.filter((r) => r.status !== 'kthyer' && r.status !== 'anuluar').reduce((a, r) => a + r.deposit, 0);
    return { value, paid, remaining, deposits };
  }, [shop, db]);

  const byMonth = useMemo(() => {
    const map: Record<string, { count: number; value: number; paid: number }> = {};
    for (const r of shop?.reservations || []) {
      if (r.status === 'anuluar') continue;
      const m = r.pickupDate.slice(0, 7);
      if (!map[m]) map[m] = { count: 0, value: 0, paid: 0 };
      map[m].count++;
      map[m].value += r.value + r.extra;
      map[m].paid += r.paid;
    }
    return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0]));
  }, [shop, db]);

  if (!shop) return null;
  const mod = getModule(shop.module);
  const cur = shop.settings.currency;

  const debtors = shop.reservations.filter((r) => r.status !== 'anuluar' && r.value + r.extra - r.paid > 0);

  return (
    <div className="space-y-6 fade-up">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Vlera totale" value={money(totals.value, cur)} />
        <StatCard label="Paguar" value={money(totals.paid, cur)} tone="green" />
        <StatCard label="Mbetur" value={money(totals.remaining, cur)} tone={totals.remaining > 0 ? 'red' : 'default'} />
        <StatCard label="Depozita aktive" value={money(totals.deposits, cur)} tone="wine" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="section-title mb-4">Sipas muajve</h2>
          {byMonth.length === 0 ? (
            <EmptyState title="Nuk ka të dhëna" />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Muaji</th>
                  <th className="th text-right">Nr.</th>
                  <th className="th text-right">Vlera</th>
                  <th className="th text-right">Arkëtuar</th>
                </tr>
              </thead>
              <tbody>
                {byMonth.map(([m, v]) => (
                  <tr key={m}>
                    <td className="td font-semibold">{m}</td>
                    <td className="td text-right">{v.count}</td>
                    <td className="td text-right">{money(v.value, cur)}</td>
                    <td className="td text-right text-emerald-700">{money(v.paid, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card>
          <h2 className="section-title mb-4">Klientët me borxh</h2>
          {debtors.length === 0 ? (
            <div className="text-center text-zinc-400 py-10">Askush nuk ka borxh.</div>
          ) : (
            <div className="space-y-2">
              {debtors.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl border border-red-100 bg-red-50 px-4 py-3">
                  <div>
                    <div className="font-semibold">{r.clientName}</div>
                    <div className="text-xs text-zinc-500">
                      {r.number} · {r.clientPhone}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-red-600">{money(r.value + r.extra - r.paid, cur)}</div>
                    <button className="text-xs text-wine-600 underline mt-1" onClick={() => setInvoice(r)}>
                      Fatura
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="section-title mb-4">Pasqyra financiare</h2>
        {shop.reservations.length === 0 ? (
          <EmptyState title="Nuk ka rezervime" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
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
                {shop.reservations.map((r) => (
                  <tr key={r.id}>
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
                    <td className="td text-right">{money(r.value, cur)}</td>
                    <td className="td text-right">{money(r.paid, cur)}</td>
                    <td className={cx('td text-right', r.value + r.extra - r.paid > 0 && 'text-red-600 font-semibold')}>
                      {money(Math.max(0, r.value + r.extra - r.paid), cur)}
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

      <InvoiceModal reservation={invoice} onClose={() => setInvoice(null)} />
    </div>
  );
}
