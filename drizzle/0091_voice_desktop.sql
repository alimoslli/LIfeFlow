-- A call from LifeFlow for Mac is the only call given the look tool (owner's yes, 2026-12-03): the server remembers which calls those are,
-- so a look is counted only for them. No content. Safe to re-run.
ALTER TABLE "voice_sessions" ADD COLUMN IF NOT EXISTS "desktop" boolean DEFAULT false NOT NULL;
