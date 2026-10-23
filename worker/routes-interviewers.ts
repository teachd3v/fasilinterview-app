import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { interviewers, scheduleInterviewers, users } from '../src/db/schema';
import { requireRole, type AppEnv } from './auth';
import { isUniqueViolation } from './errors';

const emailField = z.string().trim().toLowerCase().email('Email tidak valid');
const createSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  email: emailField.nullish(),
});
const updateSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100).optional(),
  email: emailField.nullable().optional(),
});

export const interviewerRoutes = new Hono<AppEnv>();

// Dibaca admin juga: dipakai memilih interviewer saat membuat jadwal.
interviewerRoutes.get('/', requireRole('admin', 'super_admin'), async (c) => {
  const db = drizzle(c.env.DB);
  const rows = await db
    .select({ id: interviewers.id, name: interviewers.name, email: interviewers.email, accountId: users.id })
    .from(interviewers)
    .leftJoin(users, eq(users.interviewerId, interviewers.id))
    .orderBy(asc(interviewers.name));
  return c.json({ success: true, data: rows.map(({ accountId, ...r }) => ({ ...r, hasAccount: accountId !== null })) });
});

interviewerRoutes.post('/', requireRole('super_admin'), async (c) => {
  const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Input tidak valid' }, 400);

  try {
    const [created] = await drizzle(c.env.DB)
      .insert(interviewers)
      .values({ name: parsed.data.name, email: parsed.data.email ?? null })
      .returning();
    return c.json({ success: true, data: created }, 201);
  } catch (e) {
    if (isUniqueViolation(e)) return c.json({ error: 'Nama atau email sudah dipakai interviewer lain' }, 409);
    throw e;
  }
});

interviewerRoutes.patch('/:id', requireRole('super_admin'), async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => null));
  if (!Number.isInteger(id) || !parsed.success) return c.json({ error: parsed.success ? 'Input tidak valid' : (parsed.error.issues[0]?.message ?? 'Input tidak valid') }, 400);

  const db = drizzle(c.env.DB);
  const [current] = await db.select().from(interviewers).where(eq(interviewers.id, id)).limit(1);
  if (!current) return c.json({ error: 'Not found' }, 404);

  const [account] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.interviewerId, id)).limit(1);
  if (account && parsed.data.email !== undefined && parsed.data.email !== account.email) {
    return c.json({ error: 'Email sudah dipakai akun login. Ubah lewat Kelola Akun atau hapus akunnya dulu.' }, 400);
  }

  const next = { ...parsed.data };
  try {
    // Penilaian lama menyimpan nama interviewer sebagai teks, jadi nama di sana ikut diperbarui.
    const renamed = next.name && next.name !== current.name;
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE interviewers SET name = COALESCE(?, name), email = CASE WHEN ? THEN ? ELSE email END WHERE id = ?').bind(
        next.name ?? null,
        next.email !== undefined ? 1 : 0,
        next.email ?? null,
        id,
      ),
      ...(renamed
        ? [
            c.env.DB.prepare('UPDATE users SET name = ? WHERE interviewer_id = ?').bind(next.name, id),
            c.env.DB.prepare('UPDATE interviews SET interviewer_name = ? WHERE interviewer_name = ?').bind(next.name, current.name),
          ]
        : []),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) return c.json({ error: 'Nama atau email sudah dipakai interviewer lain' }, 409);
    throw e;
  }

  const [updated] = await db.select().from(interviewers).where(eq(interviewers.id, id)).limit(1);
  return c.json({ success: true, data: updated });
});

interviewerRoutes.delete('/:id', requireRole('super_admin'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: 'Input tidak valid' }, 400);

  const db = drizzle(c.env.DB);
  const [account] = await db.select({ id: users.id }).from(users).where(eq(users.interviewerId, id)).limit(1);
  if (account) return c.json({ error: 'Interviewer masih punya akun login. Hapus akunnya dulu.' }, 409);

  const [inSchedule] = await db
    .select({ s: scheduleInterviewers.scheduleId })
    .from(scheduleInterviewers)
    .where(eq(scheduleInterviewers.interviewerId, id))
    .limit(1);
  if (inSchedule) return c.json({ error: 'Interviewer masih terdaftar di jadwal wawancara. Lepaskan dari jadwal dulu.' }, 409);

  const result = await db.delete(interviewers).where(eq(interviewers.id, id)).returning({ id: interviewers.id });
  if (result.length === 0) return c.json({ error: 'Not found' }, 404);
  return c.json({ success: true });
});
