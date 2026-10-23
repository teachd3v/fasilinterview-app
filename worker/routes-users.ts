import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { and, asc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { ROLES, sessions, users } from '../src/db/schema';
import { hashPassword, requireRole, type AppEnv } from './auth';
import { passwordSchema } from './routes-auth';

const publicFields = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  isActive: users.isActive,
  mustChangePassword: users.mustChangePassword,
  createdAt: users.createdAt,
};

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid'),
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  role: z.enum(ROLES),
  password: passwordSchema,
});
const updateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
});
const resetSchema = z.object({ password: passwordSchema });

export const userRoutes = new Hono<AppEnv>();
userRoutes.use('*', requireRole('super_admin'));

userRoutes.get('/', async (c) => {
  const rows = await drizzle(c.env.DB).select(publicFields).from(users).orderBy(asc(users.role), asc(users.name));
  return c.json({ success: true, data: rows });
});

userRoutes.post('/', async (c) => {
  const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Input tidak valid' }, 400);
  const { email, name, role, password } = parsed.data;

  const db = drizzle(c.env.DB);
  const [dupe] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (dupe) return c.json({ error: 'Email sudah terdaftar' }, 409);

  // Nama dipakai sebagai identitas interviewer pada data penilaian, jadi harus unik.
  const [nameDupe] = await db.select({ id: users.id }).from(users).where(eq(users.name, name)).limit(1);
  if (nameDupe) return c.json({ error: 'Nama sudah dipakai akun lain' }, 409);

  const [created] = await db
    .insert(users)
    .values({ email, name, role, passwordHash: await hashPassword(password), mustChangePassword: true })
    .returning(publicFields);
  return c.json({ success: true, data: created }, 201);
});

// Pastikan selalu tersisa minimal satu super admin aktif.
async function otherActiveSuperAdmins(c: { env: Env }, exceptId: number) {
  const rows = await drizzle(c.env.DB)
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'super_admin'), eq(users.isActive, true), ne(users.id, exceptId)));
  return rows.length;
}

userRoutes.patch('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => null));
  if (!Number.isInteger(id) || !parsed.success) return c.json({ error: 'Input tidak valid' }, 400);

  const db = drizzle(c.env.DB);
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return c.json({ error: 'Not found' }, 404);

  const me = c.get('user');
  const { name, role, isActive } = parsed.data;
  const losesSuperAdmin = target.role === 'super_admin' && target.isActive && (role && role !== 'super_admin' || isActive === false);
  if (id === me.id && (role && role !== target.role || isActive === false)) {
    return c.json({ error: 'Tidak dapat mengubah peran atau menonaktifkan akun sendiri' }, 400);
  }
  if (losesSuperAdmin && (await otherActiveSuperAdmins(c, id)) === 0) {
    return c.json({ error: 'Harus tersisa minimal satu super admin aktif' }, 400);
  }
  if (name && name !== target.name) {
    const [nameDupe] = await db.select({ id: users.id }).from(users).where(eq(users.name, name)).limit(1);
    if (nameDupe) return c.json({ error: 'Nama sudah dipakai akun lain' }, 409);
  }

  const [updated] = await db.update(users).set(parsed.data).where(eq(users.id, id)).returning(publicFields);
  if (isActive === false || (role && role !== target.role)) {
    await db.delete(sessions).where(eq(sessions.userId, id));
  }
  return c.json({ success: true, data: updated });
});

userRoutes.post('/:id/reset-password', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = resetSchema.safeParse(await c.req.json().catch(() => null));
  if (!Number.isInteger(id) || !parsed.success) return c.json({ error: parsed.error?.issues[0]?.message ?? 'Input tidak valid' }, 400);

  const db = drizzle(c.env.DB);
  const result = await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.password), mustChangePassword: true, failedAttempts: 0, lockedUntil: null })
    .where(eq(users.id, id))
    .returning({ id: users.id });
  if (result.length === 0) return c.json({ error: 'Not found' }, 404);

  await db.delete(sessions).where(eq(sessions.userId, id));
  return c.json({ success: true });
});

userRoutes.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: 'Input tidak valid' }, 400);
  if (id === c.get('user').id) return c.json({ error: 'Tidak dapat menghapus akun sendiri' }, 400);

  const db = drizzle(c.env.DB);
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return c.json({ error: 'Not found' }, 404);
  if (target.role === 'super_admin' && target.isActive && (await otherActiveSuperAdmins(c, id)) === 0) {
    return c.json({ error: 'Harus tersisa minimal satu super admin aktif' }, 400);
  }

  await db.delete(users).where(eq(users.id, id));
  return c.json({ success: true });
});
