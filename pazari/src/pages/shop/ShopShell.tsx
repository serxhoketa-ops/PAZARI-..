import React, { useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Link } from 'react-router-dom';
import { useApp, useSession, getShop, logout, syncNow } from '../../store/store';
import { getModule } from '../../data/modules';
import { fmtDateTime, cx } from '../../lib/format';
import Dashboard from './Dashboard';
import Inventory from './Inventory';
import Reservations from './Reservations';
import Marketing from './Marketing';
import ChatAI from './ChatAI';
import Finances from './Finances';
import Reports from './Reports';
import Settings from './Settings';
import ReservationModal from './ReservationModal';

const NAV = [
  { path: '/', icon: '📊', label: 'Paneli' },
  { path: '/artikuj', icon: '👗', label: '', key: 'items' },
  { path: '/rezervimet', icon: '⏱️', label: 'Rezervimet' },
  { path: '/marketing', icon: '📸', label: 'Instagram & Marketing' },
  { path: '/chat', icon: '🤖', label: 'Chat AI' },
  { path: '/financat', icon: '💶', label: 'Financat' },
  { path: '/raportet', icon: '📋', label: 'Raportet' },
  { path: '/konfigurimi', icon: '⚙️', label: 'Konfigurimi' }
];

export default function ShopShell() {
  const db = useApp();
  const session = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const shop = getShop();
  const [newRes, setNewRes] = useState(false);

  if (!shop || !session) return <Navigate to="/hyr" replace />;
  const mod = getModule(shop.module);

  const navItems = NAV.map((n) => (n.key === 'items' ? { ...n, label: mod.navItem } : n));

  const syncLabel =
    db.sync.status === 'sinkronizim'
      ? 'Duke sinkronizuar…'
      : db.sync.status === 'offline'
      ? `Pa internet${db.sync.pending ? ` · ${db.sync.pending} në pritje` : ''}`
      : db.sync.status === 'gabim'
      ? 'Gabim sinkronizimi'
      : 'Sinkronizuar';
  return (
    <div className="min-h-screen bg-zinc-100 lg:flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-[260px] bg-ink-900 min-h-screen p-4 shrink-0">
        <Link to="/" className="flex items-center gap-3 px-2 py-3 mb-4">
          {shop.settings.logo ? (
            <img src={shop.settings.logo} className="w-11 h-11 rounded-xl object-cover" alt="" />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-wine-600 flex items-center justify-center text-white text-xl">{mod.icon}</div>
          )}
          <div>
            <div className="text-white font-extrabold text-lg leading-tight">{shop.name}</div>
            <div className="text-zinc-400 text-xs">{mod.title}</div>
          </div>
        </Link>

        <nav className="flex-1 space-y-1">
          {navItems.map((n) => {
            const active = loc.pathname === n.path || (n.path !== '/' && loc.pathname.startsWith(n.path));
            return (
              <button key={n.path} onClick={() => nav(n.path)} className={cx('nav-item w-full text-left', active && 'nav-active')}>
                <span>{n.key === 'items' ? mod.icon : n.icon}</span>
                <span>{n.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <Link to={`/faqja/${shop.id}`} className="nav-item" target="_blank">
            <span>🌐</span>
            <span>Faqja ime publike</span>
          </Link>
          <button
            className="nav-item w-full text-left"
            onClick={() => {
              logout();
              nav('/hyr');
            }}
          >
            <span>🚪</span>
            <span>Dil</span>
          </button>
        </div>
      </aside>

      {/* Përmbajtja */}
      <div className="flex-1 min-w-0">
        {/* Topbar */}
        <header className="bg-zinc-100/90 backdrop-blur sticky top-0 z-30 px-4 lg:px-8 pt-5 pb-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              {/* logo mobile */}
              <div className="lg:hidden w-10 h-10 rounded-xl bg-ink-900 flex items-center justify-center text-white">{mod.icon}</div>
              <div>
                <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">
                  {navItems.find((n) => loc.pathname === n.path || (n.path !== '/' && loc.pathname.startsWith(n.path)))?.label || 'Paneli'}
                </h1>
                <div className="text-zinc-500 text-sm">
                  {mod.icon} {shop.name} ·{' '}
                  {loc.pathname === '/' ? 'Përmbledhja e biznesit' : loc.pathname.startsWith('/artikuj') ? 'Katalogu yt' : mod.title}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                className="btn-ghost text-xs"
                title="Sinkronizimi automatik"
                onClick={() => void syncNow()}
              >
                ☁️ {syncLabel}
                {db.sync.lastSync ? ` · ${fmtDateTime(db.sync.lastSync)}` : ''}
              </button>
              <button className="btn-primary" onClick={() => setNewRes(true)}>
                + Rezervim i ri
              </button>
            </div>
          </div>
        </header>

        <main className="px-4 lg:px-8 pb-28 lg:pb-10">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/artikuj" element={<Inventory />} />
            <Route path="/rezervimet" element={<Reservations onNew={() => setNewRes(true)} />} />
            <Route path="/marketing" element={<Marketing />} />
            <Route path="/chat" element={<ChatAI />} />
            <Route path="/financat" element={<Finances />} />
            <Route path="/raportet" element={<Reports />} />
            <Route path="/konfigurimi" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        {/* Navigim poshtë për celular */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-zinc-200 px-2 py-2 flex overflow-x-auto gap-1">
          {navItems.slice(0, 6).map((n) => {
            const active = loc.pathname === n.path || (n.path !== '/' && loc.pathname.startsWith(n.path));
            return (
              <button
                key={n.path}
                onClick={() => nav(n.path)}
                className={cx('flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl min-w-[64px]', active ? 'bg-wine-600 text-white' : 'text-zinc-500')}
              >
                <span className="text-lg leading-none">{n.key === 'items' ? mod.icon : n.icon}</span>
                <span className="text-[10px] font-semibold">{n.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <ReservationModal open={newRes} onClose={() => setNewRes(false)} />
    </div>
  );
}
