-- Standing yeses (owner, 2026-11-29; docs/design/2026-11-29-headquarters-platform IDEAS-APPROVED.md idea 1; Track 1 step
-- 6). The owner gives one head a lasting yes for one kind of work, with an end date (default 14 days, max 90) and a limit
-- (how many times, and dollars where a price exists). A card that fits is answered yes by HQ itself, recorded as his
-- standing yes, and told to him after in the room with "Pull it back". Owner operations data like the other hq_* tables
-- (no user_id, no row-level security), reached only through services/hq-standing-yes.ts. Never an app user's content.
-- Safe to re-run.
CREATE TABLE IF NOT EXISTS "hq_standing_yeses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" text NOT NULL,
	"kind" text NOT NULL,
	"what" text NOT NULL,
	"max_uses" integer,
	"max_cents" integer,
	"uses" integer DEFAULT 0 NOT NULL,
	"cents_used" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_by_email" text NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by_email" text,
	"end_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_standing_yeses" ADD CONSTRAINT "hq_standing_yeses_limits_check" CHECK (("max_uses" IS NOT NULL OR "max_cents" IS NOT NULL) AND ("max_uses" IS NULL OR "max_uses" > 0) AND ("max_cents" IS NULL OR "max_cents" >= 0));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_standing_yeses" ADD CONSTRAINT "hq_standing_yeses_used_check" CHECK ("uses" >= 0 AND "cents_used" >= 0 AND ("max_uses" IS NULL OR "uses" <= "max_uses") AND ("max_cents" IS NULL OR "cents_used" <= "max_cents"));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_standing_yeses" ADD CONSTRAINT "hq_standing_yeses_kind_check" CHECK ("kind" NOT IN ('deploy', 'v3_merge', 'destructive', 'security'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_standing_yeses" ADD CONSTRAINT "hq_standing_yeses_end_check" CHECK ("end_reason" IS NULL OR "end_reason" IN ('ended', 'pulled_back', 'replaced'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_standing_yeses_open_uq" ON "hq_standing_yeses" USING btree ("role", "kind") WHERE "ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_standing_yeses_role_idx" ON "hq_standing_yeses" USING btree ("role", "created_at");--> statement-breakpoint
-- The card it answered, so it is clear the yes was his standing one and not a live tap; what the card said it costs; and
-- when he pulled it back.
ALTER TABLE "hq_approvals" ADD COLUMN IF NOT EXISTS "cost_cents" integer;--> statement-breakpoint
ALTER TABLE "hq_approvals" ADD COLUMN IF NOT EXISTS "standing_yes_id" uuid;--> statement-breakpoint
ALTER TABLE "hq_approvals" ADD COLUMN IF NOT EXISTS "pulled_back_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_approvals" ADD CONSTRAINT "hq_approvals_standing_yes_id_fk" FOREIGN KEY ("standing_yes_id") REFERENCES "hq_standing_yeses"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_approvals" ADD CONSTRAINT "hq_approvals_cost_check" CHECK ("cost_cents" IS NULL OR "cost_cents" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_approvals_standing_idx" ON "hq_approvals" USING btree ("standing_yes_id") WHERE "standing_yes_id" IS NOT NULL;
