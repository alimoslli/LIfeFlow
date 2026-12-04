-- A monthly limit the person sets keeps going into later months (owner's yes, 2026-12-04; docs/backlog/2026-12-04-skyling-budgets.md).
-- carry_cents: what this row's limit carries into the months after it that have no row of their own (null = nothing carries);
-- removed: the limit ends from this month on.
ALTER TABLE "budgets" ADD COLUMN IF NOT EXISTS "carry_cents" bigint;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN IF NOT EXISTS "removed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Only a limit set for the current month carries on (COO, 2026-12-04): an older one-month row stays in its month and never comes
-- back as a live limit. A re-run changes nothing: a category that already carries something is left alone.
UPDATE "budgets" b SET "carry_cents" = b."limit_cents"
WHERE b."carry_cents" IS NULL AND b."removed" = false AND b."month" = date_trunc('month', now())::date
  AND NOT EXISTS (SELECT 1 FROM "budgets" o WHERE o."user_id" = b."user_id" AND o."category_id" = b."category_id" AND o."carry_cents" IS NOT NULL);
