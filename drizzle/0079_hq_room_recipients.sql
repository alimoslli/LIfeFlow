-- Headquarters is one screen (owner, 2026-11-29; ONE-SCREEN.md, Track 1 step 4): who one of the owner's room messages is
-- for. Null is everyone; otherwise the heads he picked on the To: row (roles). The COO always gets a copy for the record.
-- The agents' inbox carries a room message only to its picked heads and the COO. Safe to re-run.
ALTER TABLE "hq_room_messages" ADD COLUMN IF NOT EXISTS "recipients" text[];
