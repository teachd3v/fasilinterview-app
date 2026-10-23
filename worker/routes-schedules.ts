import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
  SCHEDULE_STATUSES,
  candidates,
  interviewSchedules,
  interviewers,
  interviews,
  scheduleCandidates,
  scheduleInterviewers,
} from '../src/db/schema';
import { requireRole, type AppEnv } from './auth';

const MAX_INTERVIEWERS_PER_SCHEDULE = 3;
const MAX_CANDIDATES_PER_SCHEDULE = 30;

const text = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
const idList = (min: number, max: number, label: string) =>
  z
    .array(z.number().int().positive())
    .min(min, `Pilih minimal ${min} ${label}`)
    .max(max, `Maksimal ${max} ${label} per jadwal`)
    .refine((ids) => new Set(ids).size === ids.length, `${label} tidak boleh dobel`);

const scheduleSchema = z.object({
  title: text(150),
  scheduledAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Tanggal/jam tidak valid'),
  location: text(300),
  notes: text(1000),
  status: z.enum(SCHEDULE_STATUSES).default('scheduled'),
  candidateIds: idList(1, MAX_CANDIDATES_PER_SCHEDULE, 'kandidat'),
  interviewerIds: idList(1, MAX_INTERVIEWERS_PER_SCHEDULE, 'interviewer'),
});

export const scheduleRoutes = new Hono<AppEnv>();
scheduleRoutes.use('*', requireRole('admin', 'super_admin'));

async function listSchedules(c: { env: Env }, onlyId?: number) {
  const db = drizzle(c.env.DB);
  const schedules = onlyId
    ? await db.select().from(interviewSchedules).where(eq(interviewSchedules.id, onlyId))
    : await db.select().from(interviewSchedules).orderBy(asc(interviewSchedules.scheduledAt));
  const cands = await db
    .select({ scheduleId: scheduleCandidates.scheduleId, id: candidates.id, name: candidates.candidateName })
    .from(scheduleCandidates)
    .innerJoin(candidates, eq(candidates.id, scheduleCandidates.candidateId))
    .orderBy(asc(candidates.candidateName));
  const ivs = await db
    .select({ scheduleId: scheduleInterviewers.scheduleId, id: interviewers.id, name: interviewers.name })
    .from(scheduleInterviewers)
    .innerJoin(interviewers, eq(interviewers.id, scheduleInterviewers.interviewerId))
    .orderBy(asc(interviewers.name));

  return schedules.map((s) => ({
    ...s,
    candidates: cands.filter((x) => x.scheduleId === s.id).map(({ id, name }) => ({ id, name })),
    interviewers: ivs.filter((x) => x.scheduleId === s.id).map(({ id, name }) => ({ id, name })),
  }));
}

// Pastikan semua id kandidat/interviewer benar-benar ada sebelum disimpan.
async function validateRefs(c: { env: Env }, candidateIds: number[], interviewerIds: number[]) {
  const db = drizzle(c.env.DB);
  const foundC = await db.select({ id: candidates.id }).from(candidates).where(inArray(candidates.id, candidateIds));
  const foundI = await db.select({ id: interviewers.id }).from(interviewers).where(inArray(interviewers.id, interviewerIds));
  if (foundC.length !== candidateIds.length) return 'Ada kandidat yang tidak ditemukan';
  if (foundI.length !== interviewerIds.length) return 'Ada interviewer yang tidak ditemukan';
  return null;
}

function participantStatements(d1: D1Database, scheduleId: number, candidateIds: number[], interviewerIds: number[]) {
  return [
    ...candidateIds.map((id) => d1.prepare('INSERT INTO schedule_candidates (schedule_id, candidate_id) VALUES (?, ?)').bind(scheduleId, id)),
    ...interviewerIds.map((id) => d1.prepare('INSERT INTO schedule_interviewers (schedule_id, interviewer_id) VALUES (?, ?)').bind(scheduleId, id)),
  ];
}

scheduleRoutes.get('/', async (c) => c.json({ success: true, data: await listSchedules(c) }));

scheduleRoutes.post('/', async (c) => {
  const parsed = scheduleSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Input tidak valid' }, 400);
  const { candidateIds, interviewerIds, scheduledAt, ...fields } = parsed.data;

  const refError = await validateRefs(c, candidateIds, interviewerIds);
  if (refError) return c.json({ error: refError }, 400);

  const db = drizzle(c.env.DB);
  const [created] = await db
    .insert(interviewSchedules)
    .values({ ...fields, scheduledAt: new Date(scheduledAt) })
    .returning({ id: interviewSchedules.id });
  try {
    await c.env.DB.batch(participantStatements(c.env.DB, created.id, candidateIds, interviewerIds));
  } catch (e) {
    await db.delete(interviewSchedules).where(eq(interviewSchedules.id, created.id));
    throw e;
  }
  return c.json({ success: true, data: (await listSchedules(c, created.id))[0] }, 201);
});

scheduleRoutes.put('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = scheduleSchema.safeParse(await c.req.json().catch(() => null));
  if (!Number.isInteger(id) || !parsed.success) {
    return c.json({ error: parsed.success ? 'Input tidak valid' : (parsed.error.issues[0]?.message ?? 'Input tidak valid') }, 400);
  }
  const { candidateIds, interviewerIds, scheduledAt, ...fields } = parsed.data;

  const db = drizzle(c.env.DB);
  const [current] = await db.select({ id: interviewSchedules.id }).from(interviewSchedules).where(eq(interviewSchedules.id, id)).limit(1);
  if (!current) return c.json({ error: 'Not found' }, 404);

  const refError = await validateRefs(c, candidateIds, interviewerIds);
  if (refError) return c.json({ error: refError }, 400);

  const { sql: updateSql, params } = db
    .update(interviewSchedules)
    .set({ ...fields, scheduledAt: new Date(scheduledAt) })
    .where(eq(interviewSchedules.id, id))
    .toSQL();

  await c.env.DB.batch([
    c.env.DB.prepare(updateSql).bind(...params),
    c.env.DB.prepare('DELETE FROM schedule_candidates WHERE schedule_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM schedule_interviewers WHERE schedule_id = ?').bind(id),
    ...participantStatements(c.env.DB, id, candidateIds, interviewerIds),
  ]);
  return c.json({ success: true, data: (await listSchedules(c, id))[0] });
});

scheduleRoutes.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: 'Input tidak valid' }, 400);
  const result = await drizzle(c.env.DB).delete(interviewSchedules).where(eq(interviewSchedules.id, id)).returning({ id: interviewSchedules.id });
  if (result.length === 0) return c.json({ error: 'Not found' }, 404);
  return c.json({ success: true });
});

// Kandidat yang boleh dinilai interviewer yang sedang login (dari jadwal yang tidak dibatalkan).
export const assignmentRoutes = new Hono<AppEnv>();
assignmentRoutes.get('/', requireRole('interviewer'), async (c) => {
  const user = c.get('user');
  if (user.interviewerId === null) return c.json({ success: true, data: [] });

  const { results } = await c.env.DB
    .prepare(
      `SELECT c.id AS id, c.candidate_name AS candidateName, c.jenis_kelamin AS jenisKelamin, c.posisi_lamaran AS posisiLamaran,
              c.wilayah_pendaftaran AS wilayahPendaftaran, c.kampus AS kampus, c.prodi AS prodi, c.ipk AS ipk,
              c.lama_studi AS lamaStudi, c.tautan_berkas AS tautanBerkas,
              s.id AS scheduleId, s.title AS scheduleTitle, s.scheduled_at AS scheduledAt, s.location AS location
       FROM schedule_interviewers si
       JOIN interview_schedules s ON s.id = si.schedule_id AND s.status != 'cancelled'
       JOIN schedule_candidates sc ON sc.schedule_id = s.id
       JOIN candidates c ON c.id = sc.candidate_id
       WHERE si.interviewer_id = ?
       ORDER BY s.scheduled_at ASC, c.candidate_name ASC`,
    )
    .bind(user.interviewerId)
    .all<Record<string, unknown> & { id: number }>();

  const mine = await drizzle(c.env.DB)
    .select({ candidateId: interviews.candidateId })
    .from(interviews)
    .where(eq(interviews.interviewerName, user.name));
  const evaluated = new Set(mine.map((m) => m.candidateId));

  // Satu kandidat bisa muncul di beberapa jadwal; ambil yang paling awal.
  const seen = new Set<number>();
  const data = results
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    .map((r) => ({ ...r, evaluatedByMe: evaluated.has(r.id) }));
  return c.json({ success: true, data });
});
