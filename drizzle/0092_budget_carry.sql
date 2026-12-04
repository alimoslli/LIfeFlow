-- A monthly limit the person sets keeps going into later months (owner's yes, 2026-12-04; docs/backlog/2026-12-04-skyling-budgets.md).
-- carry_cents: what this row's limit carries into the months after it that have no row of their own (null = nothing carries);
-- removed: the limit ends from this month on. Existing limits carry what they had. Safe to re-run.
ALTER TABLE "budgets" ADD COLUMN IF NOT EXISTS "carry_cents" bigint;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN IF NOT EXISTS "removed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "budgets" SET "carry_cents" = "limit_cents" WHERE "carry_cents" IS NULL AND "removed" = false;
