CREATE TABLE `outbox` (
	`key` text PRIMARY KEY NOT NULL,
	`entity` text NOT NULL,
	`id` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer NOT NULL,
	`code` text NOT NULL,
	`error` text NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `outbox_status` ON `outbox` (`status`);--> statement-breakpoint
CREATE TABLE `safety_exports` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`reason` text NOT NULL,
	`json` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `safety_created` ON `safety_exports` (`created_at`);