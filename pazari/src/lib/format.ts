/* Funksione të përbashkëta (përdoren edhe nga serveri) */
import type { Shop } from '../types.ts';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function pad(n: number, len = 5): string {
  return String(n).padStart(len, '0');
}

export function uid(prefix = 'id'): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rnd}`;
}

export function money(n: number, currency = 'Lek'): string {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const s = v.toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, '.');
  return `${s} ${currency}`;
}

/** Data lokale e pajisjes në formatin YYYY-MM-DD */
export function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return `${pad(d.getDate(), 2)}.${pad(d.getMonth() + 1, 2)}.${d.getFullYear()} ${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}`;
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function toIso(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
}

/** Shton muaj duke ruajtur ditën (31 jan + 1 muaj = 28/29 shkurt) */
export function addMonths(iso: string, months: number): string {
  const d = parseIso(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toIso(d);
}

export function addDays(iso: string, days: number): string {
  const d = parseIso(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Ditë nga a → b (pozitive nëse b është pas a) */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

/** A kryqëzohen intervalet [aFrom,aTo] dhe [bFrom,bTo] (përfshirë skajet) */
export function overlaps(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom <= bTo && bFrom <= aTo;
}

export type ShopStatus = 'aktiv' | 'skaduar' | 'çaktivizuar';

export function shopStatus(s: Pick<Shop, 'active' | 'suspended' | 'subscription'>, today = isoToday()): ShopStatus {
  if (!s.active || s.suspended) return 'çaktivizuar';
  if (s.subscription.expiresAt < today) return 'skaduar';
  return 'aktiv';
}
