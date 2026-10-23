import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq, gt } from 'drizzle-orm';
import { sessions, users, type Role } from '../src/db/schema';

export const SESSION_COOKIE = 'fasil_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Workers membatasi PBKDF2 maksimal 100.000 iterasi.
const PBKDF2_ITERATIONS = 100_000;

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  role: Role;
  interviewerId: number | null;
  mustChangePassword: boolean;
};

export type AppEnv = { Bindings: Env; Variables: { user: SessionUser; sessionId: string } };

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iter, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2-sha256' || !iter || !salt || !hash) return false;
  const derived = new Uint8Array(await pbkdf2(password, unb64(salt), Number(iter)));
  const expected = unb64(hash);
  return derived.byteLength === expected.byteLength && crypto.subtle.timingSafeEqual(derived, expected);
}

// Hash palsu untuk email yang tidak terdaftar, supaya waktu respons login tidak membocorkan keberadaan akun.
export const DUMMY_HASH = `pbkdf2-sha256$${PBKDF2_ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

const sessionIdFor = async (token: string) =>
  hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));

export async function createSession(c: Context<AppEnv>, userId: number) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const id = await sessionIdFor(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await drizzle(c.env.DB).insert(sessions).values({ id, userId, expiresAt });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    expires: expiresAt,
  });
  return id;
}

export async function destroySession(c: Context<AppEnv>) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await drizzle(c.env.DB).delete(sessions).where(eq(sessions.id, await sessionIdFor(token)));
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

const PUBLIC_PATHS = new Set(['/api/auth/login', '/api/auth/logout']);
const ALLOWED_WHILE_MUST_CHANGE = new Set(['/api/auth/me', '/api/auth/change-password']);

export const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (PUBLIC_PATHS.has(c.req.path)) return next();

  // /me dipanggil frontend saat halaman dibuka untuk mengecek sesi. Belum login bukan error,
  // jadi dijawab 200 + user null agar console browser tidak penuh 401.
  const unauthorized = () =>
    c.req.path === '/api/auth/me' ? c.json({ success: true, user: null }) : c.json({ error: 'Unauthorized' }, 401);

  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return unauthorized();

  const id = await sessionIdFor(token);
  const [row] = await drizzle(c.env.DB)
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      interviewerId: users.interviewerId,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date()), eq(users.isActive, true)))
    .limit(1);

  if (!row) {
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return unauthorized();
  }

  if (row.mustChangePassword && !ALLOWED_WHILE_MUST_CHANGE.has(c.req.path)) {
    return c.json({ error: 'PASSWORD_CHANGE_REQUIRED' }, 403);
  }

  c.set('user', row);
  c.set('sessionId', id);
  return next();
};

export const requireRole =
  (...roles: Role[]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    if (!roles.includes(c.get('user').role)) return c.json({ error: 'Forbidden' }, 403);
    return next();
  };

// Tolak request mutasi lintas-origin (pelengkap SameSite=Lax).
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) return next();
  const origin = c.req.header('origin');
  if (origin && new URL(origin).host !== new URL(c.req.url).host) return c.json({ error: 'Forbidden' }, 403);
  return next();
};
