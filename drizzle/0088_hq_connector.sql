-- The HQ connector (owner, 2026-12-01): the one secret link Claude Duet reads HQ through (only its hash is kept), and what a
-- note left through it carries (how soon, and that it came that way). Owner operations data, no user content, no RLS. Safe to re-run.
CREATE TABLE IF NOT EXISTS "hq_connector_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL,
  "created_by_email" text NOT NULL,
  "last_used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_connector_links_hash_uq" ON "hq_connector_links" USING btree ("token_hash");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_connector_links_one_live" ON "hq_connector_links" USING btree ((true)) WHERE "revoked_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "hq_duet_notes" ADD COLUMN IF NOT EXISTS "urgency" text DEFAULT 'normal' NOT NULL;
--> statement-breakpoint
ALTER TABLE "hq_duet_notes" ADD COLUMN IF NOT EXISTS "via" text;
