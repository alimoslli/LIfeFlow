-- The company key may speak for the chat that is calling (owner's yes, 2026-11-30).
-- Every LifeFlow chat shares one key, which the cloud environment injects, so no chat could ever answer the owner in the
-- room: only a key tied to one head could speak (rulebook step 5). A key flagged here speaks as the head the owner mapped
-- the calling chat to (hq_chats.role), and as nobody when the chat has no head. Owner operations data, no user content.
-- Safe to re-run: the existing shared keys are flagged only in the run that adds the column.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'hq_keys' AND column_name = 'speaks_for_chat') THEN
    ALTER TABLE "hq_keys" ADD COLUMN "speaks_for_chat" boolean NOT NULL DEFAULT false;
    UPDATE "hq_keys" SET "speaks_for_chat" = true WHERE "role" IS NULL AND "revoked_at" IS NULL;
  END IF;
END $$;
