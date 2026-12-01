-- Messages between heads that change something (owner, 2026-12-01): hand_off, blocked, disagreement and win join the four
-- levels. Owner operations data like the other hq_* tables; only the level check changes. Safe to run twice.
ALTER TABLE "hq_room_messages" DROP CONSTRAINT IF EXISTS "hq_room_messages_level_check";--> statement-breakpoint
ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_level_check" CHECK ("level" IS NULL OR "level" IN ('question', 'heads_up', 'understood', 'done', 'hand_off', 'blocked', 'disagreement', 'win'));
