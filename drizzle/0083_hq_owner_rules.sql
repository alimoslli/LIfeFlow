-- "Say it once, it's a rule" (owner, 2026-11-29; IDEAS-APPROVED.md idea 7; Track 1 step 8). The owner's standing rules for
-- the team, in his own words, saved only by his tap on one of his own messages and ended only by him. Owner operations data
-- like the other hq_* tables (no user_id, no row-level security), reached only through services/hq-owner-rules.ts. Never an
-- app user's content. Safe to re-run.
CREATE TABLE IF NOT EXISTS "hq_owner_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"scope" text NOT NULL,
	"role" text,
	"source_message_id" uuid,
	"created_by_email" text NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_owner_rules" ADD CONSTRAINT "hq_owner_rules_scope_check" CHECK (("scope" = 'everyone' AND "role" IS NULL) OR ("scope" = 'agent' AND "role" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_owner_rules" ADD CONSTRAINT "hq_owner_rules_source_fk" FOREIGN KEY ("source_message_id") REFERENCES "hq_room_messages"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_owner_rules_source_uq" ON "hq_owner_rules" USING btree ("source_message_id") WHERE "source_message_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_owner_rules_active_idx" ON "hq_owner_rules" USING btree ("created_at") WHERE "ended_at" IS NULL;
