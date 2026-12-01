-- Headquarters rulebook core (owner, 2026-11-29; docs/design/2026-11-29-headquarters-platform RULEBOOK.md 1, 9 and the
-- ladder; Track 1 step 5). Owner operations data like the other hq_* tables (no user_id, no row-level security), reached
-- only through services/hq-rules.ts. Never an app user's content. Safe to re-run.
--
-- hq_pauses: the owner's "Hold on" (one head) and "Pause everything" (the company), and the automatic pause at a budget.
-- A row is the log: who paused, why and when, and who let them carry on and when. One open row per scope.
CREATE TABLE IF NOT EXISTS "hq_pauses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"role" text,
	"reason" text NOT NULL,
	"by_kind" text NOT NULL,
	"by_email" text,
	"resumed_at" timestamp with time zone,
	"resumed_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_pauses" ADD CONSTRAINT "hq_pauses_scope_check" CHECK (("scope" = 'company' AND "role" IS NULL) OR ("scope" = 'agent' AND "role" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_pauses" ADD CONSTRAINT "hq_pauses_by_check" CHECK ("by_kind" IN ('owner', 'auto'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_pauses_open_uq" ON "hq_pauses" USING btree ("scope", coalesce("role", '')) WHERE "resumed_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_pauses_created_idx" ON "hq_pauses" USING btree ("created_at");--> statement-breakpoint
-- hq_budgets: each head's monthly budget in cents, set by the owner. No row (or null) is off: spend is still recorded.
CREATE TABLE IF NOT EXISTS "hq_budgets" (
	"role" text PRIMARY KEY NOT NULL,
	"monthly_cents" integer,
	"updated_by_email" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_budgets" ADD CONSTRAINT "hq_budgets_cents_check" CHECK ("monthly_cents" IS NULL OR "monthly_cents" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
-- hq_spend: what a head set aside before a paid step and what it really cost (the ai-gate pattern: reserve, settle,
-- release; a hold nobody settles counts as used once it expires). One row per head and key, so a retry never counts twice.
CREATE TABLE IF NOT EXISTS "hq_spend" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" text NOT NULL,
	"month" text NOT NULL,
	"key" text NOT NULL,
	"cents" integer NOT NULL,
	"state" text NOT NULL,
	"note" text,
	"expires_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_spend" ADD CONSTRAINT "hq_spend_state_check" CHECK ("state" IN ('held', 'settled', 'released'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_spend" ADD CONSTRAINT "hq_spend_cents_check" CHECK ("cents" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_spend_key_uq" ON "hq_spend" USING btree ("role", "key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_spend_month_idx" ON "hq_spend" USING btree ("role", "month");--> statement-breakpoint
-- hq_consequences: the consequence log. Append only: every breach with its ladder step (warning, pause, revoke, retire),
-- how serious it was and who decided. The database refuses any change or delete of a row.
CREATE TABLE IF NOT EXISTS "hq_consequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" text,
	"rule" text NOT NULL,
	"step" text NOT NULL,
	"severity" text NOT NULL,
	"detail" text NOT NULL,
	"decided_by" text NOT NULL,
	"by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_consequences" ADD CONSTRAINT "hq_consequences_step_check" CHECK ("step" IN ('warning', 'pause', 'revoke', 'retire'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_consequences" ADD CONSTRAINT "hq_consequences_severity_check" CHECK ("severity" IN ('minor', 'serious', 'critical'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_consequences" ADD CONSTRAINT "hq_consequences_by_check" CHECK ("decided_by" IN ('auto', 'owner', 'coo'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_consequences_role_idx" ON "hq_consequences" USING btree ("role", "created_at");--> statement-breakpoint
CREATE OR REPLACE FUNCTION "hq_consequences_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'hq_consequences is append only';
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "hq_consequences_no_change" ON "hq_consequences";--> statement-breakpoint
CREATE TRIGGER "hq_consequences_no_change" BEFORE UPDATE OR DELETE ON "hq_consequences" FOR EACH ROW EXECUTE FUNCTION "hq_consequences_append_only"();
