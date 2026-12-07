/* Klienti HTTP për serverin e Pazarit (Netlify Functions → /api/*) */

export const TOKEN_KEY = 'pazari_session_token';

export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data: any;
  /** true kur kërkesa nuk arriti fare te serveri (offline / timeout) */
  network: boolean;
}

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export async function apiCall<T = any>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null; timeoutMs?: number } = {}
): Promise<ApiResult<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 25000);
  try {
    const token = opts.token === undefined ? getToken() : opts.token;
    const res = await fetch(path, {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
      cache: 'no-store'
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data, network: false };
  } catch {
    return { ok: false, status: 0, data: null, network: true };
  } finally {
    clearTimeout(timer);
  }
}
