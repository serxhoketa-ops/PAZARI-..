import React from 'react';
import type { Reservation } from '../../types';
import { getShop } from '../../store/store';
import { Modal } from '../../ui/kit';
import { money, fmtDate } from '../../lib/format';
import { rentalInvoiceText, waLink } from '../../lib/invoice';

export default function InvoiceModal({ reservation, onClose }: { reservation: Reservation | null; onClose: () => void }) {
  const shop = getShop();
  if (!shop || !reservation) return null;
  const s = shop.settings;
  const r = reservation;
  const remaining = r.value + r.extra - r.paid;
  const text = rentalInvoiceText(shop, r);

  return (
    <Modal open={!!reservation} onClose={onClose} title="Fatura" wide>
      <div className="printable">
        {/* Koka e faturës */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-wine-600">
          <div className="flex items-center gap-3">
            {s.logo ? (
              <img src={s.logo} className="w-16 h-16 rounded-xl object-cover" alt="" />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-wine-600 text-white flex items-center justify-center text-2xl">🛍️</div>
            )}
            <div>
              <div className="text-2xl font-extrabold">{shop.name}</div>
              <div className="text-zinc-500">{s.ownerName}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xl font-extrabold">Faturë / Mandatpagese</div>
            <div className="text-zinc-600">{r.invoiceNo || r.number}</div>
            <div className="text-zinc-500 text-sm">Data: {fmtDate(r.invoiceAt || r.pickupDate)}</div>
          </div>
        </div>

        {/* Klienti & Afati */}
        <div className="grid grid-cols-2 gap-8 py-4">
          <div>
            <div className="font-bold text-sm">Klientja:</div>
            <div className="text-zinc-700">{r.clientName}</div>
            {r.clientPhone && <div className="text-zinc-500 text-sm">{r.clientPhone}</div>}
          </div>
          <div>
            <div className="font-bold text-sm">Afati:</div>
            <div className="text-zinc-700">
              {fmtDate(r.pickupDate)} deri {fmtDate(r.returnDate)}
            </div>
            <div className="text-zinc-500 text-sm capitalize">Statusi: {r.status}</div>
          </div>
        </div>

        {/* Artikulli */}
        <table className="w-full">
          <thead>
            <tr>
              <th className="th">Artikulli</th>
              <th className="th">Detaje</th>
              <th className="th text-right">Vlera</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="td">{r.itemLabel}</td>
              <td className="td text-zinc-500">
                {r.description || '—'}
                {r.accessories ? ` · ${r.accessories}` : ''}
              </td>
              <td className="td text-right font-semibold">{money(r.value, s.currency)}</td>
            </tr>
          </tbody>
        </table>

        {/* Totali */}
        <div className="flex justify-end mt-4">
          <div className="w-full max-w-xs space-y-1.5">
            {r.extra > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Shtesa</span>
                <span className="font-semibold">{money(r.extra, s.currency)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="font-bold">Vlera</span>
              <span className="font-bold">{money(r.value, s.currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Paguar</span>
              <span className="font-semibold text-emerald-700">{money(r.paid, s.currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Mbetur</span>
              <span className={remaining > 0 ? 'font-semibold text-red-600' : 'font-semibold'}>{money(remaining, s.currency)}</span>
            </div>
            {r.deposit > 0 && (
              <div className="flex justify-between">
                <span className="text-zinc-600">Depozita</span>
                <span className="font-semibold">{money(r.deposit, s.currency)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Nënshkrimet */}
        <div className="grid grid-cols-2 gap-12 mt-10">
          <div className="border-t border-zinc-400 pt-2 text-center text-sm text-zinc-600">Dyqani</div>
          <div className="border-t border-zinc-400 pt-2 text-center text-sm text-zinc-600">Klienti</div>
        </div>
      </div>

      {/* Butonat — nuk printohen */}
      <div className="flex flex-wrap gap-2 mt-6 no-print">
        <button className="btn-primary" onClick={() => window.print()}>
          🖨️ Printo / Ruaj PDF
        </button>
        <a className="btn-green" href={waLink(r.clientPhone, s.whatsappCode, text)} target="_blank" rel="noreferrer">
          📲 Dërgo në WhatsApp
        </a>
        <button
          className="btn-ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              alert('U kopjua!');
            } catch {
              /* ignore */
            }
          }}
        >
          📋 Kopjo tekstin
        </button>
        <button className="btn-ghost ml-auto" onClick={onClose}>
          Mbyll
        </button>
      </div>
    </Modal>
  );
}
