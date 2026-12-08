-- The iPhone widget's own key (hash only) and the Live Activity tokens the phone registers (sealed). See docs/design/2026-12-07-iphone-widget.
CREATE TABLE IF NOT EXISTS "widget_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"device" text NOT NULL,
	"key_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "live_activity_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"device" text NOT NULL,
	"kind" text NOT NULL,
	"activity_ref" text DEFAULT '' NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "widget_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "live_activity_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "widget_keys" ADD CONSTRAINT "widget_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "live_activity_tokens" ADD CONSTRAINT "live_activity_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "widget_keys_hash_uq" ON "widget_keys" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "widget_keys_user_idx" ON "widget_keys" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "live_tokens_uq" ON "live_activity_tokens" USING btree ("user_id","device","kind","activity_ref");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "live_tokens_user_idx" ON "live_activity_tokens" USING btree ("user_id");--> statement-breakpoint
DO $$ BEGIN
 CREATE POLICY "owner_isolation" ON "widget_keys" AS PERMISSIVE FOR ALL TO public USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 CREATE POLICY "owner_isolation" ON "live_activity_tokens" AS PERMISSIVE FOR ALL TO public USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
-- The key is found by its hash before any user is known: this policy exposes only the row whose hash the one transaction names
-- (app.widget_key_hash). Without that setting it matches nothing.
DROP POLICY IF EXISTS "key_lookup" ON "widget_keys";--> statement-breakpoint
CREATE POLICY "key_lookup" ON "widget_keys" AS PERMISSIVE FOR ALL TO public USING (key_hash = nullif(current_setting('app.widget_key_hash', true), '')) WITH CHECK (key_hash = nullif(current_setting('app.widget_key_hash', true), ''));--> statement-breakpoint
-- FORCE RLS (see 0001).
ALTER TABLE "widget_keys" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "live_activity_tokens" FORCE ROW LEVEL SECURITY;
