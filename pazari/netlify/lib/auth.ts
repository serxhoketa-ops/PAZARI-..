import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const h = scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${h}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [alg, salt, h] = (stored || '').split('$');
  if (alg !== 'scrypt' || !salt || !h) return false;
  const a = Buffer.from(scryptSync(password, salt, 32).toString('hex'));
  const b = Buffer.from(h);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Pjesë e hash-it që futet në token: kur ndryshon fjalëkalimi, tokenat e vjetër bëhen të pavlefshëm */
export function pwVersion(hash: string): string {
  return (hash || '').slice(-10);
}

export interface TokenPayload {
  r: 'admin' | 'shop';
  s: string;
  u: string;
  e: number;
  pv: string;
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');

export function signToken(p: TokenPayload, secret: string): string {
  const body = b64(JSON.stringify(p));
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string, secret: string): TokenPayload | null {
  const [body, sig] = (token || '').split('.');
  if (!body || !sig) return null;
  const expect = createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!p || typeof p.e !== 'number' || p.e < Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}

export function randomPassword(len = 10): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}
