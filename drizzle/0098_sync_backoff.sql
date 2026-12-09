ALTER TABLE "integrations" ADD COLUMN IF NOT EXISTS "last_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "integrations" ADD COLUMN IF NOT EXISTS "failure_count" integer DEFAULT 0 NOT NULL;
