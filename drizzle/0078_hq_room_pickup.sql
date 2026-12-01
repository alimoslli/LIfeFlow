-- Headquarters replies reach the team (owner, 2026-11-29; Track 1 step 3): when an agent's inbox first carried one of
-- the owner's room messages, so his bubble can say "Seen" from a record, never a guess. Safe to re-run.
ALTER TABLE "hq_room_messages" ADD COLUMN IF NOT EXISTS "picked_up_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_room_messages_owner_idx" ON "hq_room_messages" USING btree ("chat","created_at") WHERE from_role = 'owner';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_room_messages_reply_idx" ON "hq_room_messages" USING btree ("reply_to") WHERE reply_to IS NOT NULL;
