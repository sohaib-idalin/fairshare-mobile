CREATE TABLE `activity` (
	`id` text PRIMARY KEY NOT NULL,
	`ts` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`subtitle` text,
	`amount_minor` integer,
	`currency` text,
	`link` text
);
--> statement-breakpoint
CREATE INDEX `activity_ts` ON `activity` (`ts`);--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`width` integer,
	`height` integer,
	`uri` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `attachments_owner` ON `attachments` (`owner_type`,`owner_id`);--> statement-breakpoint
CREATE TABLE `expense_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`expense_id` text NOT NULL,
	`group_id` text NOT NULL,
	`author_uid` text NOT NULL,
	`author_name` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` integer NOT NULL,
	`server_updated_at` integer,
	`deleted_at` text,
	`rev` integer DEFAULT 1 NOT NULL,
	`last_edited_by` text NOT NULL,
	`tier` text DEFAULT 'local' NOT NULL,
	`synced_updated_at` integer,
	`cloud_retired` integer
);
--> statement-breakpoint
CREATE INDEX `comments_expense` ON `expense_comments` (`expense_id`);--> statement-breakpoint
CREATE TABLE `custom_categories` (
	`key` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `edit_history` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`ts` integer NOT NULL,
	`by` text NOT NULL,
	`changes` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `history_entity` ON `edit_history` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `expense_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`name` text NOT NULL,
	`title` text,
	`category` text,
	`amount_minor` integer,
	`split_method` text NOT NULL,
	`payers` text NOT NULL,
	`splits` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`type` text NOT NULL,
	`title` text,
	`category` text,
	`occurred_on` text NOT NULL,
	`note` text,
	`currency` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`split_method` text NOT NULL,
	`payers` text NOT NULL,
	`splits` text NOT NULL,
	`rate` text,
	`created_at` text NOT NULL,
	`updated_at` integer NOT NULL,
	`server_updated_at` integer,
	`deleted_at` text,
	`rev` integer DEFAULT 1 NOT NULL,
	`last_edited_by` text NOT NULL,
	`tier` text DEFAULT 'local' NOT NULL,
	`synced_updated_at` integer,
	`cloud_retired` integer
);
--> statement-breakpoint
CREATE INDEX `expenses_group` ON `expenses` (`group_id`);--> statement-breakpoint
CREATE INDEX `expenses_date` ON `expenses` (`occurred_on`);--> statement-breakpoint
CREATE TABLE `friend_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`friend_id` text NOT NULL,
	`type` text NOT NULL,
	`settlement_payer` text,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`occurred_on` text NOT NULL,
	`note` text,
	`category` text,
	`created_at` text NOT NULL,
	`updated_at` integer NOT NULL,
	`server_updated_at` integer,
	`deleted_at` text,
	`rev` integer DEFAULT 1 NOT NULL,
	`last_edited_by` text NOT NULL,
	`tier` text DEFAULT 'local' NOT NULL,
	`synced_updated_at` integer,
	`cloud_retired` integer
);
--> statement-breakpoint
CREATE INDEX `ftx_friend` ON `friend_transactions` (`friend_id`);--> statement-breakpoint
CREATE INDEX `ftx_date` ON `friend_transactions` (`occurred_on`);--> statement-breakpoint
CREATE TABLE `friends` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`note` text,
	`avatar_color` text,
	`phone` text,
	`default_currency` text,
	`archived` integer DEFAULT false NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`pair_slot` text,
	`pair_status` text,
	`peer_name` text,
	`created_at` text NOT NULL,
	`updated_at` integer NOT NULL,
	`server_updated_at` integer,
	`deleted_at` text,
	`rev` integer DEFAULT 1 NOT NULL,
	`last_edited_by` text NOT NULL,
	`tier` text DEFAULT 'local' NOT NULL,
	`synced_updated_at` integer,
	`cloud_retired` integer
);
--> statement-breakpoint
CREATE INDEX `friends_name` ON `friends` (`name`);--> statement-breakpoint
CREATE TABLE `group_members` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`display_name` text NOT NULL,
	`kind` text NOT NULL,
	`linked_friend_id` text,
	`default_weight` real DEFAULT 1 NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`uid` text,
	`joined_at` text,
	`left_at` text,
	`created_at` text NOT NULL,
	`updated_at` integer NOT NULL,
	`server_updated_at` integer,
	`deleted_at` text,
	`rev` integer DEFAULT 1 NOT NULL,
	`last_edited_by` text NOT NULL,
	`tier` text DEFAULT 'local' NOT NULL,
	`synced_updated_at` integer,
	`cloud_retired` integer
);
--> statement-breakpoint
CREATE INDEX `members_group` ON `group_members` (`group_id`);--> statement-breakpoint
CREATE INDEX `members_friend` ON `group_members` (`linked_friend_id`);--> statement-breakpoint
CREATE TABLE `groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`emoji` text,
	`color` text,
	`currency` text NOT NULL,
	`note` text,
	`archived` integer DEFAULT false NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` integer NOT NULL,
	`server_updated_at` integer,
	`deleted_at` text,
	`rev` integer DEFAULT 1 NOT NULL,
	`last_edited_by` text NOT NULL,
	`tier` text DEFAULT 'local' NOT NULL,
	`synced_updated_at` integer,
	`cloud_retired` integer
);
--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text
);
