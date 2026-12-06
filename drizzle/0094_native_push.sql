-- Native phones that can be sent to (the iPhone app; server side of native push, docs/native-app-plan.md). One row per device token.
-- token is sealed at rest (AES-256-GCM, like memories); token_hash is a sha-256 used to find it and keep it unique.
CREATE TABLE IF NOT EXISTS "native_push_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"environment" text NOT NULL,
	"token" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "native_push_devices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "native_push_devices" ADD CONSTRAINT "native_push_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "native_push_token_uq" ON "native_push_devices" USING btree ("platform","token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "native_push_user_idx" ON "native_push_devices" USING btree ("user_id");--> statement-breakpoint
DO $$ BEGIN
 CREATE POLICY "owner_isolation" ON "native_push_devices" AS PERMISSIVE FOR ALL TO public USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
-- A phone that presents its own token takes it over from an earlier account (that session ended without the app's DELETE).
-- The one transaction that registers sets app.native_token_hash to the sha-256 of the token it was shown; this policy exposes only
-- rows with exactly that hash. Without the setting it matches nothing, so no other row is ever reachable.
DROP POLICY IF EXISTS "token_takeover" ON "native_push_devices";--> statement-breakpoint
CREATE POLICY "token_takeover" ON "native_push_devices" AS PERMISSIVE FOR ALL TO public USING (token_hash = nullif(current_setting('app.native_token_hash', true), '')) WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
-- FORCE RLS (see 0001).
ALTER TABLE "native_push_devices" FORCE ROW LEVEL SECURITY;
