-- HQ's new Home (owner, 2026-12-01): this week's goal (one row, set by the COO) and the notes Duet passed to the COO.
-- Owner operations data, no user content, no RLS (like the other hq_* tables). Safe to re-run.
CREATE TABLE IF NOT EXISTS "hq_goal" (
  "id" text PRIMARY KEY DEFAULT 'goal' NOT NULL,
  "title" text NOT NULL,
  "target" integer NOT NULL,
  "done" integer DEFAULT 0 NOT NULL,
  "next_step" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hq_duet_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "said" text NOT NULL,
  "source" text NOT NULL,
  "status" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_duet_notes_created_idx" ON "hq_duet_notes" USING btree ("created_at");
