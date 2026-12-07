import { blobKV } from '../lib/kv.ts';
import { handle } from '../lib/core.ts';

export default async (req: Request, context: { ip?: string }) => {
  const url = new URL(req.url);
  const env: Record<string, string | undefined> = {
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    SESSION_SECRET: process.env.SESSION_SECRET,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    OPENAI_MODEL: process.env.OPENAI_MODEL
  };
  return handle(req, blobKV(), { ip: context?.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown', origin: url.origin, env });
};

export const config = { path: '/api/*' };
