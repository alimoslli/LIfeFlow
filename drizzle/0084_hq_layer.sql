-- The layer between the owner and his agents (owner, 2026-11-30; docs/design/2026-11-29-headquarters-platform/LAYER.md).
-- Owner operations data like the other hq_* tables (no user_id, no row-level security), reached only through
-- services/hq-room.ts and services/hq-layer.ts. Never an app user's content. Safe to re-run.
--
-- Every agent message may carry one level: question (needs him), heads_up (worth knowing), understood (the reply to his
-- message, with the brief the agent wrote for itself) or done (what was done, optionally with a picture).
ALTER TABLE "hq_room_messages" ADD COLUMN IF NOT EXISTS "level" text;--> statement-breakpoint
ALTER TABLE "hq_room_messages" ADD COLUMN IF NOT EXISTS "brief" text;--> statement-breakpoint
ALTER TABLE "hq_room_messages" ADD COLUMN IF NOT EXISTS "answered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hq_room_messages" ADD COLUMN IF NOT EXISTS "picture_id" uuid;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_level_check" CHECK ("level" IS NULL OR "level" IN ('question', 'heads_up', 'understood', 'done'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_brief_check" CHECK ("brief" IS NULL OR ("level" = 'understood' AND char_length("brief") <= 4000));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_picture_fk" FOREIGN KEY ("picture_id") REFERENCES "hq_files"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_room_messages_open_question_idx" ON "hq_room_messages" USING btree ("created_at") WHERE "level" = 'question' AND "answered_at" IS NULL AND NOT "held";--> statement-breakpoint
-- hq_head_settings: what each head tells him, set by the owner on that head's sheet. No row is "everything".
CREATE TABLE IF NOT EXISTS "hq_head_settings" (
	"role" text PRIMARY KEY NOT NULL,
	"trust" text DEFAULT 'everything' NOT NULL,
	"updated_by_email" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_head_settings" ADD CONSTRAINT "hq_head_settings_trust_check" CHECK ("trust" IN ('everything', 'quiet'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
