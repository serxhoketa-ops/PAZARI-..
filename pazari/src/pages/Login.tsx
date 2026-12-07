import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { consumeNotice, login, useSession } from '../store/store';

export default function Login() {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() => consumeNotice());
  const session = useSession();

  useEffect(() => {
    if (session) nav(session.role === 'admin' ? '/admin' : '/', { replace: true });
  }, [session, nav]);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await login(username, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Gabim hyrjeje.');
      return;
    }
    nav(username.trim().toLowerCase() === 'admin' ? '/admin' : '/');
    window.location.hash = username.trim().toLowerCase() === 'admin' ? '#/admin' : '#/';
  }

  return (
    <div className="min-h-screen bg-ink-900 flex items-center justify-center p-4">
      {/* sfond dekorativ */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -left-32 w-[480px] h-[480px] rounded-full bg-wine-600/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-24 w-[560px] h-[560px] rounded-full bg-wine-800/30 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="bg-white rounded-3xl shadow-pop p-8 fade-up">
          <div className="w-16 h-16 rounded-2xl bg-wine-600 flex items-center justify-center text-3xl mb-5 shadow-lg">🛍️</div>
          <h1 className="text-3xl font-extrabold tracking-tight">Pazari</h1>
          <p className="text-zinc-500 mt-2 text-sm leading-relaxed">
            Platforma për dyqane dhe evente. Llogaritë i hap administratori — me abonim, fatura online, Instagram marketing dhe Chat AI.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="label">Email ose username</label>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="p.sh. admin ose eris@gmail.com"
                autoFocus
                required
              />
            </div>
            <div>
              <label className="label">Fjalëkalimi</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">{error}</div>
            )}

            <button className="btn-primary w-full py-3 text-base" disabled={busy}>
              {busy ? 'Duke hyrë…' : 'Hyrë'}
            </button>
          </form>

          <button className="text-sm text-wine-600 underline mt-4" onClick={() => setForgot(!forgot)}>
            Harrova fjalëkalimin
          </button>
          {forgot && (
            <div className="mt-3 rounded-xl bg-zinc-50 border border-zinc-200 text-sm text-zinc-600 px-4 py-3">
              Kontaktoni administratorin e platformës për rikthimin e fjalëkalimit. Administratori gjithashtu mund t'ju krijojë një
              fjalëkalim të ri nga paneli <b>Llogaritë</b>.
            </div>
          )}
        </div>

        <p className="text-center text-zinc-500 text-xs mt-6">
          © {new Date().getFullYear()} Pazari — Super app për dyqane me qira &amp; evente · PWA për Android &amp; iPhone
        </p>
      </div>
    </div>
  );
}
