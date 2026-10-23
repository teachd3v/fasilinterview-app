import { sql } from "drizzle-orm";
import { sqliteTable, integer, text, real, uniqueIndex, primaryKey } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const candidates = sqliteTable(
  "candidates",
  {
  id: integer("id").primaryKey({ autoIncrement: true }),
  candidateName: text("candidate_name").notNull(),
  jenisKelamin: text("jenis_kelamin"),
  posisiLamaran: text("posisi_lamaran"),
  wilayahPendaftaran: text("wilayah_pendaftaran"),
  kampus: text("kampus"),
  prodi: text("prodi"),
  ipk: text("ipk"),
  lamaStudi: text("lama_studi"),
  tautanBerkas: text("tautan_berkas"),
  photoUrl: text("photo_url"), // URL ke /api/photos/:id (objek disimpan di R2)
  status: text("status"),
  createdAt: createdAt(),
  },
  (t) => [uniqueIndex("candidates_name_uq").on(t.candidateName)],
);

export const interviews = sqliteTable(
  "interviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    candidateId: integer("candidate_id")
      .references(() => candidates.id, { onDelete: "cascade" })
      .notNull(),
    interviewerName: text("interviewer_name").notNull(),
    totalScore: real("total_score").notNull(),
    category: text("category").notNull(),
    hasRedFlag: integer("has_red_flag", { mode: "boolean" }).notNull(),
    aspectResults: text("aspect_results", { mode: "json" }), // Storing aspect summary snapshot
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("interviews_candidate_interviewer_uq").on(t.candidateId, t.interviewerName)],
);

export const interviewScores = sqliteTable("interview_scores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  interviewId: integer("interview_id")
    .references(() => interviews.id, { onDelete: "cascade" })
    .notNull(),
  indicatorId: text("indicator_id").notNull(),
  score: integer("score").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const ROLES = ["super_admin", "admin", "interviewer"] as const;
export type Role = (typeof ROLES)[number];

// Data master interviewer. Akun login (users) untuk peran interviewer dibuat dengan memilih salah satu dari sini.
export const interviewers = sqliteTable("interviewers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  email: text("email").unique(),
  createdAt: createdAt(),
});

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role", { enum: ROLES }).notNull(),
  interviewerId: integer("interviewer_id")
    .references(() => interviewers.id)
    .unique(),
  passwordHash: text("password_hash").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 dari token di cookie
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
});

export const SCHEDULE_STATUSES = ["scheduled", "done", "cancelled"] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

// Satu jadwal = satu sesi wawancara. Semua interviewer di jadwal mewawancarai semua kandidat di jadwal itu.
export const interviewSchedules = sqliteTable("interview_schedules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title"),
  scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }).notNull(),
  location: text("location"),
  notes: text("notes"),
  status: text("status", { enum: SCHEDULE_STATUSES }).notNull().default("scheduled"),
  createdAt: createdAt(),
});

export const scheduleCandidates = sqliteTable(
  "schedule_candidates",
  {
    scheduleId: integer("schedule_id")
      .references(() => interviewSchedules.id, { onDelete: "cascade" })
      .notNull(),
    candidateId: integer("candidate_id")
      .references(() => candidates.id, { onDelete: "cascade" })
      .notNull(),
  },
  (t) => [primaryKey({ columns: [t.scheduleId, t.candidateId] })],
);

export const scheduleInterviewers = sqliteTable(
  "schedule_interviewers",
  {
    scheduleId: integer("schedule_id")
      .references(() => interviewSchedules.id, { onDelete: "cascade" })
      .notNull(),
    interviewerId: integer("interviewer_id")
      .references(() => interviewers.id)
      .notNull(),
  },
  (t) => [primaryKey({ columns: [t.scheduleId, t.interviewerId] })],
);
