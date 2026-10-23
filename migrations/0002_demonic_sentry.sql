CREATE TABLE `interview_schedules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text,
	`scheduled_at` integer NOT NULL,
	`location` text,
	`notes` text,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `interviewers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `interviewers_name_unique` ON `interviewers` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `interviewers_email_unique` ON `interviewers` (`email`);--> statement-breakpoint
CREATE TABLE `schedule_candidates` (
	`schedule_id` integer NOT NULL,
	`candidate_id` integer NOT NULL,
	PRIMARY KEY(`schedule_id`, `candidate_id`),
	FOREIGN KEY (`schedule_id`) REFERENCES `interview_schedules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`candidate_id`) REFERENCES `candidates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `schedule_interviewers` (
	`schedule_id` integer NOT NULL,
	`interviewer_id` integer NOT NULL,
	PRIMARY KEY(`schedule_id`, `interviewer_id`),
	FOREIGN KEY (`schedule_id`) REFERENCES `interview_schedules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`interviewer_id`) REFERENCES `interviewers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `users` ADD `interviewer_id` integer REFERENCES interviewers(id);--> statement-breakpoint
CREATE UNIQUE INDEX `users_interviewer_id_unique` ON `users` (`interviewer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `candidates_name_uq` ON `candidates` (`candidate_name`);
--> statement-breakpoint
-- Seed: data interviewer awal (email diisi super admin) dan kandidat dari CSV (dilewati bila nama sudah ada).
INSERT OR IGNORE INTO `interviewers` (`name`) VALUES ('Bayu Candra Winata'), ('Dwi Nurfitriani'), ('Akbar Alghifary'), ('Rista Damayanti');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Liliana Mualiem', 'Perempuan', 'ADM', 'Makassar', 'UNHASS', 'Psikologi', '3.84', '3.5 tahun (2022-2025)', 'https://drive.google.com/drive/folders/1Bj6_y_omLf5Vvf_qXCiadOjA8Yq5N0Yq?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Munawwara Ildana', 'Perempuan', 'ADM', 'Makassar', 'UNHASS', 'Ilmu Peternakan', '3.78', '4 tahun (2018-2022)', 'https://drive.google.com/drive/folders/1T6MxvJQgTokqx1RQyCQ5XUiHW2Vxzkbp?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Septianindi', 'Perempuan', 'ADM', 'Palu', 'UNTAD', 'Gizi', '3.86', '4 tahun (2020-2024)', 'https://drive.google.com/drive/folders/1uwkmHlGw1ySBUrq7BC4r7oOv7Fy2zQRG?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Maghfira', 'Perempuan', 'ADM', 'Palu', 'UNTAD', 'Kesehatan Masyarakat', '3.94', '4 tahun (2021-2025)', 'https://drive.google.com/drive/folders/1Y89AFb1IvvmozH2yp6ecujPsVQ-R-w-H?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Merlin', 'Perempuan', 'ADM', 'Palu', 'UNTAD', 'Agribisnis', '3.84', '4 tahun (2019-2023)', 'https://drive.google.com/drive/folders/1YlUfOWcCVB7y00z3zI53oKqyyMtqG0N8?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Muhammad Khaikal Marbun', 'Laki-laki', 'TL', 'Padang', 'UNAND', 'Ilmu Fisika', '3.56', '4 tahun (2028-2022)', 'https://drive.google.com/drive/folders/1v0H2bqBrhGDoUlB-Hz4APKoz-P3T7C8H?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Fajar Septian', 'Laki-laki', 'TL', 'Padang', 'UNAND', 'Peternakan', '3.45', '4 tahun (2020-2024)', 'https://drive.google.com/drive/folders/1IUKJNTKucoTgArZTkQv6UzMluapRJCci?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Aditya Muhammad Farhan', 'Laki-laki', 'TL', 'Padang', 'UNAND', 'Kimia', '0', 'Belum Lulus (2018-Sekarang)', 'https://drive.google.com/drive/folders/1xihYERsMxWccEtYic2Js-xZtCX7d06xR?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Safarillah Marilau', 'Perempuan', 'ADM', 'Palu', 'UNTAD', 'Agribisnis', '3.91', '3 tahun (2022-2025)', 'https://drive.google.com/drive/folders/1iAg12_8Hegl9LrAnAkQxUwF0uwBEinxO?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Sarlina', 'Perempuan', 'ADM', 'Kendari', 'UHO', 'Akuntansi', '3.54', '4 tahun (2021-2025)', 'https://drive.google.com/file/u/0/d/1N3qtUaUmBNx5q0UMT42Ku7kO2ETtGRC6/view?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Hasmita Sari', 'Perempuan', 'ADM', 'Kendari', 'UHO', 'Pendidikan Matematika', NULL, 'S1 (2020-2024), S2 Ongoing', 'https://drive.google.com/file/d/1Whsy_NiygyBPratV00BlP-wWCBxngmgZ/view?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Silmasari Ayu Safilda', 'Perempuan', 'ADM', 'Kendari', 'UNY', 'Pend Teknik Sipil & Perencanaan', NULL, '(2017-2022)', 'https://drive.google.com/file/d/1BeS0A0bMlzzIKe_pjoJkBqokIDGpc4bZ/view?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Sri Rezeki Wulandari', 'Perempuan', 'ADM', 'Kendari', 'UHO', 'Manajemen', '3.76', '(2020-2024)', 'https://drive.google.com/file/d/1glCl4Yq3EyO-tsSgCsU4c4rL8Lz3rNVd/view?usp=sharing');
--> statement-breakpoint
INSERT OR IGNORE INTO `candidates` (`candidate_name`,`jenis_kelamin`,`posisi_lamaran`,`wilayah_pendaftaran`,`kampus`,`prodi`,`ipk`,`lama_studi`,`tautan_berkas`) VALUES ('Dewi Lestari', 'Perempuan', 'ADM', 'Kendari', 'UHO', 'Bioteknologi', '3.75', '2028-2022', 'https://drive.google.com/file/d/1tjEg5fesrB8PSq7NPuyaZCxmV77c6_9j/view?usp=sharing');
