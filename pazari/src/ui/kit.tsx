import React, { useEffect } from 'react';
import { cx } from '../lib/format';

// ——— Butona & karta ———
export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('card p-5', className)}>{children}</div>;
}

export function StatCard({
  label,
  value,
  tone = 'default',
  sub
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'green' | 'red' | 'wine';
  sub?: string;
}) {
  const color =
    tone === 'green' ? 'text-emerald-600' : tone === 'red' ? 'text-red-600' : tone === 'wine' ? 'text-wine-600' : 'text-zinc-900';
  return (
    <div className="card p-5">
      <div className="stat-label">{label}</div>
      <div className={cx('stat-value', color)}>{value}</div>
      {sub && <div className="text-xs text-zinc-400 mt-1">{sub}</div>}
    </div>
  );
}

// ——— Modal ———
export function Modal({
  open,
  onClose,
  title,
  children,
  wide
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('modal-box fade-up', wide && 'max-w-4xl')}>
        <div className="flex items-center justify-between px-6 pt-6 pb-2">
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="w-9 h-9 rounded-xl border border-zinc-200 text-zinc-500 hover:bg-zinc-50 text-lg leading-none">
            ✕
          </button>
        </div>
        <div className="px-6 pb-6">{children}</div>
      </div>
    </div>
  );
}

// ——— Fusha ———
export function Field({
  label,
  children,
  className = '',
  hint
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  hint?: string;
}) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint && <div className="text-xs text-zinc-400 mt-1">{hint}</div>}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx('input', props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx('input min-h-[80px]', props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx('input', props.className)} />;
}

// ——— Tabela ———
export function EmptyState({ icon = '✨', title, text }: { icon?: string; title: string; text?: string }) {
  return (
    <div className="text-center py-12 text-zinc-400">
      <div className="text-4xl mb-3">{icon}</div>
      <div className="font-semibold text-zinc-500">{title}</div>
      {text && <div className="text-sm mt-1">{text}</div>}
    </div>
  );
}

export function Badge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Aktiv: 'pill-green',
    aktiv: 'pill-green',
    Kthyer: 'pill-green',
    kthyer: 'pill-green',
    I_lire: 'pill-green',
    lirë: 'pill-green',
    Skaduar: 'pill-amber',
    skaduar: 'pill-amber',
    Çaktivizuar: 'pill-red',
    çaktivizuar: 'pill-red',
    Anuluar: 'pill-gray',
    anuluar: 'pill-gray',
    Rezervuar: 'pill-wine',
    rezervuar: 'pill-wine',
    Dorëzuar: 'pill-amber',
    dorezuar: 'pill-amber',
    me_qira: 'pill-amber',
    pastrim: 'pill-blue',
    mirembajtje: 'pill-red',
    lire: 'pill-green',
    publikuar: 'pill-green',
    planifikuar: 'pill-wine',
    draft: 'pill-gray',
    demo: 'pill-amber'
  };
  const cls = map[status] || 'pill-gray';
  const label = status.replace('_', ' ');
  return <span className={cls}>{label.charAt(0).toUpperCase() + label.slice(1)}</span>;
}

export function Tabs({
  tabs,
  active,
  onChange
}: {
  tabs: { key: string; label: string }[];
  active: string;
  onChange: (k: string) => void;
}) {
  return (
    <div className="flex gap-2 flex-wrap">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={cx('btn', active === t.key ? 'bg-wine-600 text-white' : 'bg-white border border-zinc-300 text-zinc-600 hover:bg-zinc-50')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Confirm({
  open,
  text,
  onYes,
  onNo
}: {
  open: boolean;
  text: string;
  onYes: () => void;
  onNo: () => void;
}) {
  if (!open) return null;
  return (
    <div className="modal-overlay">
      <div className="modal-box max-w-md fade-up p-6">
        <div className="text-lg font-bold mb-2">Jeni i sigurt?</div>
        <div className="text-sm text-zinc-600 mb-5">{text}</div>
        <div className="flex gap-2 justify-end">
          <button className="btn-ghost" onClick={onNo}>
            Anulo
          </button>
          <button className="btn-danger" onClick={onYes}>
            Po, vazhdo
          </button>
        </div>
      </div>
    </div>
  );
}
