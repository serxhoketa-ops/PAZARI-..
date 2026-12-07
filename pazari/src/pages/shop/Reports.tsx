import React, { useMemo, useState } from 'react';
import { useApp, getShop } from '../../store/store';
import { getModule } from '../../data/modules';
import { money, fmtDate, isoToday } from '../../lib/format';
import { StatCard, Card, Badge } from '../../ui/kit';

export default function Reports() {
  const db = useApp();
  const shop = getShop();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('te_gjitha');
  void db;

  const rows = useMemo(
    () =>
      (shop?.reservations || [])
        .filter((r) => {
          if (from && r.pickupDate < from) return false;
          if (to && r.pickupDate > to) return false;
          if (status !== 'te_gjitha' && r.status !== status) return false;
          return true;
        })
        .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate)),
    [shop, db, from, to, status]
  );

  const totals = useMemo(() => {
    const value = rows.reduce((a, r) => a + r.value + r.extra, 0);
    const paid = rows.reduce((a, r) => a + r.paid, 0);
    return { value, paid, remaining: Math.max(0, value - paid), count: rows.length };
  }, [rows]);

  const topItems = useMemo(() => {
    const map: Record<string, { n: number; v: number }> = {};
    for (const r of rows) {
      const key = r.itemLabel;
      if (!map[key]) map[key] = { n: 0, v: 0 };
      map[key].n++;
      map[key].v += r.value;
    }
    return Object.entries(map)
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 6);
  }, [rows]);

  const byStatus = useMemo(() => {
    const map: Record<string, number> = { rezervuar: 0, dorezuar: 0, kthyer: 0, anuluar: 0 };
    for (const r of rows) map[r.status] = (map[r.status] || 0) + 1;
    return map;
  }, [rows]);

  if (!shop) return null;
  const mod = getModule(shop.module);
  const cur = shop.settings.currency;

  const period = `${from ? fmtDate(from) : 'fillimi'} — ${to ? fmtDate(to) : 'sot'}`;

  return (
    <div className="space-y-6 fade-up">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Filtrat e raportit</h2>
          <button className="btn-primary" onClick={() => window.print()}>
            🖨️ Printo raportin
          </button>
        </div>
        <div className="flex flex-wrap gap-3 mt-4">
          <input type="date" className="input max-w-[180px]" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" className="input max-w-[180px]" value={to} onChange={(e) => setTo(e.target.value)} />
          <select className="input max-w-[180px]" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="te_gjitha">Të gjitha statuset</option>
            <option value="rezervuar">Rezervuar</option>
            <option value="dorezuar">Dorëzuar</option>
            <option value="kthyer">Kthyer</option>
            <option value="anuluar">Anuluar</option>
          </select>
        </div>
      </Card>

      <div className="printable bg-white rounded-2xl border border-zinc-200 p-6">
        <div className="text-center pb-6">
          <div className="text-2xl font-extrabold">{shop.name}</div>
          <div className="text-zinc-500">{shop.settings.ownerName}</div>
          <div className="font-bold mt-2">Raport rezervimesh dhe pagesash</div>
          <div className="text-zinc-500 text-sm">Periudha: {period}</div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Rezervimet" value={totals.count} />
          <StatCard label="Vlera" value={money(totals.value, cur)} />
          <StatCard label="Arkëtuar" value={money(totals.paid, cur)} />
          <StatCard label="Mbetur" value={money(totals.remaining, cur)} tone={totals.remaining > 0 ? 'red' : 'default'} />
        </div>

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
              {rows.map((r) => (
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
                  <td className="td text-right">{money(Math.max(0, r.value + r.extra - r.paid), cur)}</td>
                  <td className="td">
                    <Badge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid md:grid-cols-2 gap-6 mt-8">
          <div>
            <h3 className="font-bold mb-3">{mod.itemMany} më të kërkuara</h3>
            <table className="w-full">
              <tbody>
                {topItems.map(([name, v]) => (
                  <tr key={name}>
                    <td className="td">{name}</td>
                    <td className="td text-right">{v.n}x</td>
                    <td className="td text-right">{money(v.v, cur)}</td>
                  </tr>
                ))}
                {topItems.length === 0 && (
                  <tr>
                    <td className="td text-zinc-400">Nuk ka të dhëna.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div>
            <h3 className="font-bold mb-3">Sipas statusit</h3>
            <table className="w-full">
              <tbody>
                {Object.entries(byStatus).map(([k, v]) => (
                  <tr key={k}>
                    <td className="td capitalize">{k}</td>
                    <td className="td text-right font-semibold">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
