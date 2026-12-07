ALTER TABLE `draft_posts` ADD COLUMN `raw_copy` text;
--> statement-breakpoint
ALTER TABLE `draft_posts` ADD COLUMN `writers_copy` text;
--> statement-breakpoint
ALTER TABLE `draft_posts` ADD COLUMN `writers_notes` text;
--> statement-breakpoint
ALTER TABLE `draft_posts` ADD COLUMN `claims_pass` integer;
--> statement-breakpoint
ALTER TABLE `draft_posts` ADD COLUMN `writers_status` text DEFAULT 'pending' NOT NULL;
--> statement-breakpoint
ALTER TABLE `draft_posts` ADD COLUMN `writers_reviewed_at` integer;
--> statement-breakpoint
UPDATE `draft_posts` SET `raw_copy` = `draft_copy` WHERE `raw_copy` IS NULL;
--> statement-breakpoint
UPDATE `draft_posts` SET `writers_status` = 'bypass' WHERE `status` = 'packaged';
