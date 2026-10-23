import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { eq, desc } from 'drizzle-orm';
import { candidates, interviews, interviewScores } from '../src/db/schema';
import { authenticate, requireRole, sameOrigin, type AppEnv } from './auth';
import { authRoutes } from './routes-auth';
import { userRoutes } from './routes-users';

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

const app = new Hono<AppEnv>();

const STAFF = ['admin', 'super_admin'] as const;

app.onError((err, c) => {
  console.error(JSON.stringify({ msg: 'unhandled error', path: c.req.path, error: err.message }));
  return c.json({ error: 'Internal Server Error' }, 500);
});

app.use('/api/*', sameOrigin, authenticate);
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

// Ubah query builder Drizzle menjadi prepared statement agar bisa digabung dalam D1 batch (atomik).
const prep = (d1: D1Database, q: { toSQL(): { sql: string; params: unknown[] } }) => {
  const { sql, params } = q.toSQL();
  return d1.prepare(sql).bind(...params);
};

const isUniqueViolation = (e: unknown) => String((e as Error)?.message ?? e).includes('UNIQUE constraint failed');

function scoreStatements(
  d1: D1Database,
  interviewId: number | null,
  match: { candidateId: number; interviewerName: string },
  evaluation: Record<string, { score: number; note?: string }>,
) {
  // Saat interviewId belum diketahui (insert baru dalam batch yang sama), ambil lewat subquery.
  const idExpr = interviewId === null ? '(SELECT id FROM interviews WHERE candidate_id = ? AND interviewer_name = ?)' : '?';
  return Object.entries(evaluation).map(([indicatorId, data]) => {
    const binds: unknown[] = interviewId === null ? [match.candidateId, match.interviewerName] : [interviewId];
    binds.push(indicatorId, data.score, data.note || null);
    return d1
      .prepare(`INSERT INTO interview_scores (interview_id, indicator_id, score, note) VALUES (${idExpr}, ?, ?, ?)`)
      .bind(...binds);
  });
}

app.get('/api/candidates', requireRole(...STAFF), async (c) => {
  const db = drizzle(c.env.DB);
  const allCandidates = await db.select().from(candidates).orderBy(desc(candidates.createdAt));
  const allInterviews = await db.select().from(interviews);

  const results = allCandidates.map((candidate) => {
    const candidateInterviews = allInterviews.filter((i) => i.candidateId === candidate.id);

    let averageScore = 0;
    let hasRedFlag = false;
    let combinedAspects: { interviewerName: string; interviewId: number; aspectResults: unknown }[] = [];
    let interviewerNames: string[] = [];

    if (candidateInterviews.length > 0) {
      const total = candidateInterviews.reduce((acc, curr) => acc + curr.totalScore, 0);
      averageScore = total / candidateInterviews.length;
      hasRedFlag = candidateInterviews.some((i) => i.hasRedFlag);
      interviewerNames = candidateInterviews.map((i) => i.interviewerName);
      combinedAspects = candidateInterviews.map((i) => ({
        interviewerName: i.interviewerName,
        interviewId: i.id,
        aspectResults: i.aspectResults,
      }));
    }

    return {
      id: candidate.id,
      candidateName: candidate.candidateName,
      jenisKelamin: candidate.jenisKelamin,
      kampus: candidate.kampus,
      posisiLamaran: candidate.posisiLamaran,
      wilayahPendaftaran: candidate.wilayahPendaftaran,
      ipk: candidate.ipk,
      lamaStudi: candidate.lamaStudi,
      tautanBerkas: candidate.tautanBerkas,
      status: candidate.status,
      photoUrl: candidate.photoUrl,
      createdAt: candidate.createdAt,
      // Aggregated interview data
      interviews: candidateInterviews,
      interviewerNames: interviewerNames.join(' & '),
      totalScore: averageScore,
      hasRedFlag,
      combinedAspects,
    };
  });

  // Admin Dashboard hanya menampilkan kandidat yang sudah dinilai
  const evaluated = results.filter((r) => r.interviews.length > 0);
  evaluated.sort((a, b) => b.totalScore - a.totalScore);

  return c.json({ success: true, data: evaluated });
});

// Jumlah interview per kandidat: dipakai form interviewer untuk menandai kandidat yang sudah dinilai 2 orang.
app.get('/api/candidate-progress', async (c) => {
  const db = drizzle(c.env.DB);
  const all = await db.select({ candidateId: interviews.candidateId, interviewerName: interviews.interviewerName }).from(interviews);
  const names = await db.select({ id: candidates.id, candidateName: candidates.candidateName }).from(candidates);
  const me = c.get('user').name;
  const data = names.map((n) => {
    const rows = all.filter((i) => i.candidateId === n.id);
    return { candidateName: n.candidateName, interviewCount: rows.length, evaluatedByMe: rows.some((r) => r.interviewerName === me) };
  });
  return c.json({ success: true, data });
});

app.get('/api/candidate-details', async (c) => {
  const interviewId = parseInt(c.req.query('id') ?? '');
  if (!interviewId) return c.json({ error: 'Missing id param' }, 400);

  const db = drizzle(c.env.DB);

  const [interview] = await db.select().from(interviews).where(eq(interviews.id, interviewId)).limit(1);
  if (!interview) return c.json({ error: 'Not found' }, 404);

  const user = c.get('user');
  if (user.role === 'interviewer' && interview.interviewerName !== user.name) return c.json({ error: 'Forbidden' }, 403);

  const [candidate] = await db.select().from(candidates).where(eq(candidates.id, interview.candidateId)).limit(1);
  const scoresData = await db.select().from(interviewScores).where(eq(interviewScores.interviewId, interviewId));

  // Reconstruct Zustand store scores format
  const scoresRecord: Record<string, { score: number; note: string }> = {};
  for (const s of scoresData) {
    scoresRecord[s.indicatorId] = { score: s.score, note: s.note || '' };
  }

  // Reconstruct aspect notes
  const aspectNotes: Record<string, string> = {};
  if (Array.isArray(interview.aspectResults)) {
    for (const r of interview.aspectResults as { id: string; note?: string }[]) {
      if (r.note) aspectNotes[r.id] = r.note;
    }
  }

  return c.json({
    success: true,
    data: {
      interviewId: interview.id,
      candidate: { ...candidate, interviewerName: interview.interviewerName },
      scores: scoresRecord,
      aspectNotes,
      totalScore: interview.totalScore,
      category: interview.category,
      hasRedFlag: interview.hasRedFlag,
      aspectResults: interview.aspectResults,
    },
  });
});

app.post('/api/evaluate', async (c) => {
  const { interviewId, candidate, evaluation, finalScore, category, hasRedFlag, aspectResults } = await c.req.json();
  const user = c.get('user');
  const db = drizzle(c.env.DB);
  const isStaff = user.role !== 'interviewer';

  // Edit: interviewer hanya boleh mengubah penilaiannya sendiri; admin boleh mengubah semua.
  // Penilaian baru: hanya interviewer, dan nama interviewer selalu diambil dari akun yang login.
  let existingInterview: typeof interviews.$inferSelect | undefined;
  if (interviewId) {
    [existingInterview] = await db.select().from(interviews).where(eq(interviews.id, interviewId)).limit(1);
    if (!existingInterview) return c.json({ error: 'Not found' }, 404);
    if (!isStaff && existingInterview.interviewerName !== user.name) return c.json({ error: 'Forbidden' }, 403);
  } else if (isStaff) {
    return c.json({ error: 'Forbidden', details: 'Hanya interviewer yang dapat membuat penilaian baru.' }, 403);
  }
  const interviewerName = existingInterview ? existingInterview.interviewerName : user.name;

  // Upsert kandidat berdasarkan nama (data kandidat bersumber dari CSV).
  // Data kandidat yang sudah ada hanya boleh diubah oleh admin, bukan lewat form interviewer.
  const candidateFields = {
    jenisKelamin: candidate.jenisKelamin,
    posisiLamaran: candidate.posisiLamaran,
    wilayahPendaftaran: candidate.wilayahPendaftaran,
    kampus: candidate.kampus,
    prodi: candidate.prodi,
    ipk: candidate.ipk,
    lamaStudi: candidate.lamaStudi,
    tautanBerkas: candidate.tautanBerkas,
  };

  let candId: number;
  const [existing] = await db.select().from(candidates).where(eq(candidates.candidateName, candidate.candidateName)).limit(1);
  if (existing) {
    candId = existing.id;
    if (isStaff) await db.update(candidates).set(candidateFields).where(eq(candidates.id, candId));
  } else {
    const [created] = await db
      .insert(candidates)
      .values({ candidateName: candidate.candidateName, ...candidateFields })
      .returning({ id: candidates.id });
    candId = created.id;
  }

  const interviewFields = { totalScore: finalScore, category, hasRedFlag, aspectResults };

  if (existingInterview) {
    // Update interview + ganti seluruh skor secara atomik
    await c.env.DB.batch([
      prep(c.env.DB, db.update(interviews).set(interviewFields).where(eq(interviews.id, existingInterview.id))),
      prep(c.env.DB, db.delete(interviewScores).where(eq(interviewScores.interviewId, existingInterview.id))),
      ...scoreStatements(c.env.DB, existingInterview.id, { candidateId: candId, interviewerName }, evaluation),
    ]);

    return c.json({ success: true, message: 'Evaluation saved successfully', interviewId: existingInterview.id });
  }

  // Interviewer yang sama tidak boleh menilai kandidat yang sama dua kali (dijaga unique index).
  // Satu kandidat dinilai maksimal 2 interviewer.
  const [{ n }] = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM interviews WHERE candidate_id = ?').bind(candId).all<{ n: number }>().then((r) => r.results);
  if (n >= 2) {
    return c.json({ error: 'Conflict', details: 'Kandidat ini sudah dievaluasi oleh 2 interviewer.' }, 409);
  }

  try {
    await c.env.DB.batch([
      prep(c.env.DB, db.insert(interviews).values({ candidateId: candId, interviewerName, ...interviewFields })),
      ...scoreStatements(c.env.DB, null, { candidateId: candId, interviewerName }, evaluation),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) {
      return c.json(
        {
          error: 'Conflict',
          details: `Interviewer ${interviewerName} sudah pernah mengevaluasi kandidat ini. Silakan gunakan fitur Edit di Admin Dashboard jika ingin mengubah nilai.`,
        },
        409,
      );
    }
    throw e;
  }

  const [created] = await db
    .select({ id: interviews.id })
    .from(interviews)
    .where(eq(interviews.candidateId, candId))
    .orderBy(desc(interviews.id))
    .limit(1);

  return c.json({ success: true, message: 'Evaluation saved successfully', interviewId: created.id });
});

app.post('/api/candidate-status', requireRole(...STAFF), async (c) => {
  const { candidateId, status } = await c.req.json();
  if (!candidateId || !status) return c.json({ error: 'Bad Request: Missing parameters' }, 400);

  await drizzle(c.env.DB).update(candidates).set({ status }).where(eq(candidates.id, candidateId));
  return c.json({ success: true, message: 'Status updated' });
});

app.post('/api/delete', requireRole('super_admin'), async (c) => {
  const { candidateId } = await c.req.json();
  if (!candidateId) return c.json({ error: 'Missing candidateId' }, 400);

  // interviews & interview_scores ikut terhapus lewat ON DELETE CASCADE
  await drizzle(c.env.DB).delete(candidates).where(eq(candidates.id, candidateId));
  await c.env.PHOTOS.delete(`candidates/${candidateId}`);

  return c.json({ success: true, message: 'Data deleted successfully' });
});

app.post('/api/upload-photo', requireRole(...STAFF), async (c) => {
  const { candidateId, photoBase64 } = await c.req.json();
  if (!candidateId || !photoBase64) return c.json({ error: 'Missing required fields' }, 400);

  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(photoBase64);
  if (!match) return c.json({ error: 'Invalid image data' }, 400);

  const bytes = Uint8Array.from(atob(match[2]), (ch) => ch.charCodeAt(0));
  if (bytes.byteLength > MAX_PHOTO_BYTES) return c.json({ error: 'Image too large' }, 413);

  await c.env.PHOTOS.put(`candidates/${candidateId}`, bytes, { httpMetadata: { contentType: match[1] } });

  // ?v= mencegah cache lama saat foto diganti
  const photoUrl = `/api/photos/${candidateId}?v=${Date.now()}`;
  await drizzle(c.env.DB).update(candidates).set({ photoUrl }).where(eq(candidates.id, candidateId));

  return c.json({ success: true, message: 'Photo uploaded successfully', photoUrl });
});

app.get('/api/photos/:id', requireRole(...STAFF), async (c) => {
  const object = await c.env.PHOTOS.get(`candidates/${c.req.param('id')}`);
  if (!object) return c.json({ error: 'Not found' }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'private, max-age=31536000, immutable');
  return new Response(object.body, { headers });
});

app.notFound((c) => c.json({ error: 'Not Found' }, 404));

export default app;
