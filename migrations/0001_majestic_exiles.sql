CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`password_hash` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`must_change_password` integer DEFAULT false NOT NULL,
	`failed_attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);
--> statement-breakpoint
-- Super admin awal. Hanya hash PBKDF2 yang disimpan, bukan password-nya.
INSERT INTO `users` (`email`, `name`, `role`, `password_hash`, `is_active`, `must_change_password`) VALUES ('admin@etos.id', 'Super Admin', 'super_admin', 'pbkdf2-sha256$100000$mKQtqUqS/lsMBiUYsvdPQA==$z95zyi6LvLZC1rmDyaMf4imkuYTNBiaL8tkc618/1BA=', 1, 0);
