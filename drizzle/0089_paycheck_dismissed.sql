-- A paycheck filled in from a bank deposit that the person removed stays as a note, so the next sync doesn't put it back. Safe to re-run.
ALTER TABLE "paychecks" ADD COLUMN IF NOT EXISTS "dismissed_at" timestamp with time zone;
