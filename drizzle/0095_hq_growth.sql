-- HQ's Growth page (owner, 2026-12-07): where the App Store listing stands, the last AI-answers check, and the numbers read from
-- Search Console, visit counting and App Store Connect. Owner operations data, no user content, no RLS (like the other hq_* tables). Safe to re-run.
CREATE TABLE IF NOT EXISTS "hq_growth" (
  "key" text PRIMARY KEY NOT NULL,
  "data" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
