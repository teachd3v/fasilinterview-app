import { sql } from "drizzle-orm";
import { sqliteTable, integer, text, real, uniqueIndex } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const candidates = sqliteTable("candidates", {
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
});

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

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role", { enum: ROLES }).notNull(),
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
