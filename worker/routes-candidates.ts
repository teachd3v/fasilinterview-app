import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { asc, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { candidates, interviews } from '../src/db/schema';
import { requireRole, type AppEnv } from './auth';
import { isUniqueViolation } from './errors';

const optionalText = z.string().trim().max(500).nullish().transform((v) => (v ? v : null));

const candidateSchema = z.object({
  candidateName: z.string().trim().min(2, 'Nama minimal 2 karakter').max(150),
  jenisKelamin: optionalText,
  posisiLamaran: optionalText,
  wilayahPendaftaran: optionalText,
  kampus: optionalText,
  prodi: optionalText,
  ipk: optionalText,
  lamaStudi: optionalText,
  tautanBerkas: optionalText,
});
const importSchema = z.object({ rows: z.array(candidateSchema).min(1, 'Tidak ada baris untuk diimpor').max(500, 'Maksimal 500 baris per impor') });

// Kelola data master kandidat. Dashboard hasil wawancara tetap memakai GET /api/candidates.
export const candidateManageRoutes = new Hono<AppEnv>();

// Admin boleh membaca (memilih kandidat saat membuat jadwal); mengubah hanya super admin.
candidateManageRoutes.get('/', requireRole('admin', 'super_admin'), async (c) => {
  const db = drizzle(c.env.DB);
  const rows = await db.select().from(candidates).orderBy(asc(candidates.candidateName));
  const counts = await db.select({ candidateId: interviews.candidateId, n: count() }).from(interviews).groupBy(interviews.candidateId);
  const byId = new Map(counts.map((r) => [r.candidateId, r.n]));
  return c.json({
    success: true,
    data: rows.map(({ photoUrl: _photo, ...r }) => ({ ...r, interviewCount: byId.get(r.id) ?? 0 })),
  });
});

candidateManageRoutes.post('/', requireRole('super_admin'), async (c) => {
  const parsed = candidateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Input tidak valid' }, 400);
  try {
    const [created] = await drizzle(c.env.DB).insert(candidates).values(parsed.data).returning();
    return c.json({ success: true, data: created }, 201);
  } catch (e) {
    if (isUniqueViolation(e)) return c.json({ error: 'Nama kandidat sudah ada' }, 409);
    throw e;
  }
});

candidateManageRoutes.post('/import', requireRole('super_admin'), async (c) => {
  const parsed = importSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Data impor tidak valid' }, 400);

  const db = drizzle(c.env.DB);
  const existing = new Set((await db.select({ n: candidates.candidateName }).from(candidates)).map((r) => r.n.toLowerCase()));
  const seen = new Set<string>();
  const fresh = parsed.data.rows.filter((r) => {
    const key = r.candidateName.toLowerCase();
    if (existing.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Satu batch = satu transaksi; hanya kandidat baru yang ditambahkan, yang sudah ada dilewati.
  if (fresh.length > 0) {
    await c.env.DB.batch(
      fresh.map((r) =>
        c.env.DB
          .prepare(
            'INSERT INTO candidates (candidate_name, jenis_kelamin, posisi_lamaran, wilayah_pendaftaran, kampus, prodi, ipk, lama_studi, tautan_berkas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(r.candidateName, r.jenisKelamin, r.posisiLamaran, r.wilayahPendaftaran, r.kampus, r.prodi, r.ipk, r.lamaStudi, r.tautanBerkas),
      ),
    );
  }
  return c.json({ success: true, added: fresh.length, skipped: parsed.data.rows.length - fresh.length });
});

candidateManageRoutes.patch('/:id', requireRole('super_admin'), async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = candidateSchema.safeParse(await c.req.json().catch(() => null));
  if (!Number.isInteger(id) || !parsed.success) {
    return c.json({ error: parsed.success ? 'Input tidak valid' : (parsed.error.issues[0]?.message ?? 'Input tidak valid') }, 400);
  }
  try {
    const [updated] = await drizzle(c.env.DB).update(candidates).set(parsed.data).where(eq(candidates.id, id)).returning();
    if (!updated) return c.json({ error: 'Not found' }, 404);
    return c.json({ success: true, data: updated });
  } catch (e) {
    if (isUniqueViolation(e)) return c.json({ error: 'Nama kandidat sudah ada' }, 409);
    throw e;
  }
});

candidateManageRoutes.delete('/:id', requireRole('super_admin'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: 'Input tidak valid' }, 400);

  const db = drizzle(c.env.DB);
  const [{ n }] = await db.select({ n: count() }).from(interviews).where(eq(interviews.candidateId, id));
  if (n > 0) {
    return c.json({ error: 'Kandidat sudah punya hasil wawancara. Hapus lewat Dashboard (tombol Hapus) agar nilai ikut terhapus.' }, 409);
  }
  const result = await db.delete(candidates).where(eq(candidates.id, id)).returning({ id: candidates.id });
  if (result.length === 0) return c.json({ error: 'Not found' }, 404);
  await c.env.PHOTOS.delete(`candidates/${id}`);
  return c.json({ success: true });
});
