CREATE TABLE IF NOT EXISTS "app_store_notifications" (
	"notification_uuid" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"subtype" text,
	"outcome" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_store_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text DEFAULT 'apple' NOT NULL,
	"product_id" text NOT NULL,
	"original_transaction_id" text NOT NULL,
	"environment" text NOT NULL,
	"status" text NOT NULL,
	"expires_at" timestamp with time zone,
	"grace_expires_at" timestamp with time zone,
	"auto_renew" boolean DEFAULT true NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_signed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_store_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "app_account_token" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "apple_pro_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "apple_charging" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app_store_subscriptions" ADD CONSTRAINT "app_store_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_store_subs_otid_uq" ON "app_store_subscriptions" USING btree ("original_transaction_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_store_subs_user_idx" ON "app_store_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_app_account_token_uq" ON "users" USING btree ("app_account_token");--> statement-breakpoint
DROP POLICY IF EXISTS "owner_isolation" ON "app_store_subscriptions";--> statement-breakpoint
CREATE POLICY "owner_isolation" ON "app_store_subscriptions" AS PERMISSIVE FOR ALL TO public USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
-- Found by its original transaction id before any user is known (a notification from Apple): read-only, only the row this transaction names. Every write runs under app.user_id.
DROP POLICY IF EXISTS "otid_lookup" ON "app_store_subscriptions";--> statement-breakpoint
CREATE POLICY "otid_lookup" ON "app_store_subscriptions" AS PERMISSIVE FOR SELECT TO public USING (original_transaction_id = nullif(current_setting('app.apple_otid', true), ''));--> statement-breakpoint
-- FORCE RLS (see 0001).
ALTER TABLE "app_store_subscriptions" FORCE ROW LEVEL SECURITY;
