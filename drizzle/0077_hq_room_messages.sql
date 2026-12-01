-- Headquarters room messages (owner, 2026-11-29; docs/design/2026-11-29-headquarters-platform, Track 1 step 1): the group
-- chat and each head's private line. The team's and the owner's own words only, never an app user's content. Owner
-- operations data like the other hq_* tables (no user_id, no row-level security), reached only through services/hq-room.ts.
-- hq_keys.role ties a key to one head, so a message's sender comes from the key, never from the message. Safe to re-run.
CREATE TABLE IF NOT EXISTS "hq_room_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chat" text NOT NULL,
	"from_role" text NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"reply_to" uuid,
	"approval_id" uuid,
	"mission_id" uuid,
	"session_id" text,
	"client_id" text,
	"held" boolean DEFAULT false NOT NULL,
	"held_reason" text,
	"released_at" timestamp with time zone,
	"released_by" text,
	"rewritten_from" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_reply_to_hq_room_messages_id_fk" FOREIGN KEY ("reply_to") REFERENCES "public"."hq_room_messages"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_approval_id_hq_approvals_id_fk" FOREIGN KEY ("approval_id") REFERENCES "public"."hq_approvals"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_mission_id_hq_missions_id_fk" FOREIGN KEY ("mission_id") REFERENCES "public"."hq_missions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "hq_room_messages" ADD CONSTRAINT "hq_room_messages_kind_check" CHECK ("kind" IN ('text', 'card', 'reply', 'system'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hq_room_messages_client_uq" ON "hq_room_messages" USING btree ("chat","client_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_room_messages_chat_idx" ON "hq_room_messages" USING btree ("chat","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hq_room_messages_held_idx" ON "hq_room_messages" USING btree ("created_at") WHERE held;--> statement-breakpoint
ALTER TABLE "hq_keys" ADD COLUMN IF NOT EXISTS "role" text;
