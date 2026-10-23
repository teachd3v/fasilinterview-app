import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { sessions, users } from '../src/db/schema';
import { DUMMY_HASH, createSession, destroySession, hashPassword, verifyPassword, type AppEnv } from './auth';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
export const passwordSchema = z.string().min(8, 'Password minimal 8 karakter').max(200);
const changeSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: passwordSchema });

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/login', async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Email atau password salah' }, 401);
  const { email, password } = parsed.data;

  const db = drizzle(c.env.DB);
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return c.json({ error: 'Terlalu banyak percobaan gagal. Coba lagi beberapa menit lagi.' }, 429);
  }

  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !user.isActive) {
    if (user) {
      const attempts = user.failedAttempts + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;
      await db
        .update(users)
        .set({ failedAttempts: lock ? 0 : attempts, lockedUntil: lock ? new Date(Date.now() + LOCK_MS) : user.lockedUntil })
        .where(eq(users.id, user.id));
    }
    return c.json({ error: 'Email atau password salah' }, 401);
  }

  await db.update(users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
  await createSession(c, user.id);

  return c.json({
    success: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, interviewerId: user.interviewerId, mustChangePassword: user.mustChangePassword },
  });
});

authRoutes.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ success: true });
});

authRoutes.get('/me', (c) => c.json({ success: true, user: c.get('user') }));

authRoutes.post('/change-password', async (c) => {
  const parsed = changeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Input tidak valid' }, 400);

  const db = drizzle(c.env.DB);
  const me = c.get('user');
  const [user] = await db.select().from(users).where(eq(users.id, me.id)).limit(1);
  if (!(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return c.json({ error: 'Password saat ini salah' }, 400);
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return c.json({ error: 'Password baru harus berbeda dari password saat ini' }, 400);
  }

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.newPassword), mustChangePassword: false })
    .where(eq(users.id, me.id));
  // Cabut semua sesi lain milik akun ini; sesi yang sedang dipakai tetap berlaku.
  await db.delete(sessions).where(and(eq(sessions.userId, me.id), ne(sessions.id, c.get('sessionId'))));

  return c.json({ success: true });
});
