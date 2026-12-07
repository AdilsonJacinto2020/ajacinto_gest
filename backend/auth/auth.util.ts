import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';

/** Senhas: scrypt com sal aleatório. Guarda-se "sal:hash"; nunca a senha. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex');
  const b = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Segredo para assinar as sessões. O ideal é definir AUTH_SECRET no servidor;
 * se não estiver definido, deriva-se da DATABASE_URL (que já é secreta).
 */
function secret(): string {
  return process.env.AUTH_SECRET || createHash('sha256').update('ajacinto-gest|' + (process.env.DATABASE_URL || 'dev')).digest('hex');
}

const b64 = (s: string) => Buffer.from(s).toString('base64url');

export function signToken(userId: string, days = 7): string {
  const payload = b64(JSON.stringify({ u: userId, e: Date.now() + days * 86400000 }));
  const sig = createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', secret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof u === 'string' && typeof e === 'number' && e > Date.now() ? u : null;
  } catch {
    return null;
  }
}
