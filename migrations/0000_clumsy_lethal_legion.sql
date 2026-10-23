CREATE TABLE `candidates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`candidate_name` text NOT NULL,
	`jenis_kelamin` text,
	`posisi_lamaran` text,
	`wilayah_pendaftaran` text,
	`kampus` text,
	`prodi` text,
	`ipk` text,
	`lama_studi` text,
	`tautan_berkas` text,
	`photo_url` text,
	`status` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `interview_scores` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`interview_id` integer NOT NULL,
	`indicator_id` text NOT NULL,
	`score` integer NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`interview_id`) REFERENCES `interviews`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `interviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`candidate_id` integer NOT NULL,
	`interviewer_name` text NOT NULL,
	`total_score` real NOT NULL,
	`category` text NOT NULL,
	`has_red_flag` integer NOT NULL,
	`aspect_results` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`candidate_id`) REFERENCES `candidates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `interviews_candidate_interviewer_uq` ON `interviews` (`candidate_id`,`interviewer_name`);