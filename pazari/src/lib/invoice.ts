import type { Reservation, Shop, SubPayment } from '../types.ts';
import { fmtDate, money } from './format.ts';

export function rentalInvoiceText(shop: Shop, r: Reservation): string {
  const s = shop.settings;
  const remaining = r.value + r.extra - r.paid;
  const lines = [
    `🧾 *Faturë ${r.invoiceNo || r.number}* — ${shop.name}`,
    `Klienti: ${r.clientName}${r.clientPhone ? ' (' + r.clientPhone + ')' : ''}`,
    `Artikulli: ${r.itemLabel}`,
    `Afati: ${fmtDate(r.pickupDate)} → ${fmtDate(r.returnDate)}`,
    r.fittingDate ? `Prova: ${fmtDate(r.fittingDate)}` : '',
    `Vlera: ${money(r.value, s.currency)}`,
    r.extra > 0 ? `Shtesa: ${money(r.extra, s.currency)}` : '',
    `Paguar: ${money(r.paid, s.currency)}`,
    `Mbetur: ${money(Math.max(0, remaining), s.currency)}`,
    r.deposit > 0 ? `Depozita: ${money(r.deposit, s.currency)}` : '',
    '',
    `Faleminderit! 🙏 ${shop.name}${s.phone ? ' · ' + s.phone : ''}`
  ];
  return lines.filter((l, i) => l !== '' || i === lines.length - 2).join('\n');
}

export function subInvoiceText(shop: Shop, p: SubPayment): string {
  return [
    `🧾 *Faturë abonimi ${p.invoiceNo}* — Pazari`,
    `Dyqani: ${shop.name}${shop.settings.ownerName ? ' (' + shop.settings.ownerName + ')' : ''}`,
    `Periudha: ${fmtDate(p.periodFrom)} — ${fmtDate(p.periodTo)}`,
    `Shuma: ${money(p.amount, shop.settings.currency)} · ${p.method}`,
    `Data e pagesës: ${fmtDate(p.date)}`,
    '',
    'Faleminderit që përdorni Pazari! 🙏'
  ].join('\n');
}

/** Lidhje WhatsApp (wa.me) me kodin e shtetit */
export function waLink(phone: string, countryCode: string, text: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  const code = (countryCode || '355').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = code + digits.slice(1);
  else if (!digits.startsWith(code)) digits = code + digits;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
