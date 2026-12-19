CREATE SCHEMA "switchqr";
--> statement-breakpoint
CREATE TABLE "switchqr"."access_changes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"code_id" uuid,
	"occurred_at" timestamp (3) with time zone NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_ref" text NOT NULL,
	"action" text NOT NULL,
	CONSTRAINT "actor_kind" CHECK ("switchqr"."access_changes"."actor_kind" IN ('owner','system','support')),
	CONSTRAINT "action" CHECK ("switchqr"."access_changes"."action" IN ('plan_changed','selection_locked','paused','resumed','restricted','released'))
);
--> statement-breakpoint
CREATE TABLE "switchqr"."accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"auth_user_id" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"selection_state" text DEFAULT 'none' NOT NULL,
	"selection_limit" integer,
	CONSTRAINT "accounts_auth_user_id_unique" UNIQUE("auth_user_id"),
	CONSTRAINT "selection" CHECK (("switchqr"."accounts"."selection_state"='none' AND "switchqr"."accounts"."selection_limit" IS NULL) OR
 ("switchqr"."accounts"."selection_state" IN ('pending','locked') AND "switchqr"."accounts"."selection_limit" IS NOT NULL AND "switchqr"."accounts"."selection_limit">0))
);
--> statement-breakpoint
CREATE TABLE "switchqr"."destination_changes" (
	"code_id" uuid NOT NULL,
	"code_version" integer NOT NULL,
	"actor_id" uuid NOT NULL,
	"changed_at" timestamp (3) with time zone NOT NULL,
	"change_type" text NOT NULL,
	CONSTRAINT "destination_changes_code_id_code_version_pk" PRIMARY KEY("code_id","code_version"),
	CONSTRAINT "change_version" CHECK ("switchqr"."destination_changes"."code_version">0),
	CONSTRAINT "change_type" CHECK ("switchqr"."destination_changes"."change_type" IN ('created','destination_changed'))
);
--> statement-breakpoint
CREATE TABLE "switchqr"."editable_codes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"create_key" uuid NOT NULL,
	"create_fingerprint" text NOT NULL,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"destination" text NOT NULL,
	"design_version" integer DEFAULT 1 NOT NULL,
	"foreground" text DEFAULT '#14231F' NOT NULL,
	"logo_key" text,
	"folder_id" uuid,
	"paused" boolean DEFAULT false NOT NULL,
	"restricted" boolean DEFAULT false NOT NULL,
	"free_slot" integer,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"updated_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "editable_codes_slug_unique" UNIQUE("slug"),
	CONSTRAINT "editable_codes_owner_id_id_unique" UNIQUE("owner_id","id"),
	CONSTRAINT "editable_codes_owner_id_create_key_unique" UNIQUE("owner_id","create_key"),
	CONSTRAINT "editable_codes_owner_id_free_slot_unique" UNIQUE("owner_id","free_slot"),
	CONSTRAINT "slug_format" CHECK ("switchqr"."editable_codes"."slug" ~ '^[0-9a-f]{32}$'),
	CONSTRAINT "fingerprint_format" CHECK ("switchqr"."editable_codes"."create_fingerprint" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "content" CHECK ("switchqr"."editable_codes"."content_type" IN ('website','whatsapp','social')),
	CONSTRAINT "color" CHECK ("switchqr"."editable_codes"."foreground" ~ '^#[0-9A-F]{6}$'),
	CONSTRAINT "positive_versions" CHECK ("switchqr"."editable_codes"."design_version">0 AND "switchqr"."editable_codes"."version">0 AND "switchqr"."editable_codes"."free_slot">0),
	CONSTRAINT "code_times" CHECK ("switchqr"."editable_codes"."updated_at">="switchqr"."editable_codes"."created_at")
);
--> statement-breakpoint
CREATE TABLE "switchqr"."folders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	CONSTRAINT "folders_owner_id_id_unique" UNIQUE("owner_id","id"),
	CONSTRAINT "folders_owner_id_name_key_unique" UNIQUE("owner_id","name_key")
);
--> statement-breakpoint
CREATE TABLE "switchqr"."abuse_reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"category" text NOT NULL,
	"description" text,
	"submitted_at" timestamp (3) with time zone NOT NULL,
	"review_state" text DEFAULT 'pending' NOT NULL,
	CONSTRAINT "category" CHECK ("switchqr"."abuse_reports"."category" IN ('phishing','malware','spam','other')),
	CONSTRAINT "review_state" CHECK ("switchqr"."abuse_reports"."review_state" IN ('pending','dismissed','upheld'))
);
--> statement-breakpoint
CREATE TABLE "switchqr"."daily_scans" (
	"code_id" uuid NOT NULL,
	"utc_day" date NOT NULL,
	"request_count" bigint NOT NULL,
	"last_request_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "daily_scans_code_id_utc_day_pk" PRIMARY KEY("code_id","utc_day"),
	CONSTRAINT "positive_count" CHECK ("switchqr"."daily_scans"."request_count">0),
	CONSTRAINT "same_day" CHECK (("switchqr"."daily_scans"."last_request_at" AT TIME ZONE 'UTC')::date="switchqr"."daily_scans"."utc_day")
);
--> statement-breakpoint
CREATE TABLE "switchqr"."subscriptions" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"provider_ref" text,
	"plan" text DEFAULT 'free' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"paid_through" timestamp (3) with time zone,
	"cancel_at_end" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "subscriptions_provider_ref_unique" UNIQUE("provider_ref"),
	CONSTRAINT "subscription_version" CHECK ("switchqr"."subscriptions"."version">0),
	CONSTRAINT "valid_status" CHECK ("switchqr"."subscriptions"."status" IN ('active','expired')),
	CONSTRAINT "valid_term" CHECK (("switchqr"."subscriptions"."plan"='free' AND "switchqr"."subscriptions"."status"='active' AND "switchqr"."subscriptions"."paid_through" IS NULL AND NOT "switchqr"."subscriptions"."cancel_at_end") OR
 ("switchqr"."subscriptions"."plan"='pro' AND "switchqr"."subscriptions"."paid_through" IS NOT NULL AND ("switchqr"."subscriptions"."status"='active' OR NOT "switchqr"."subscriptions"."cancel_at_end")))
);
--> statement-breakpoint
ALTER TABLE "switchqr"."access_changes" ADD CONSTRAINT "access_changes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "switchqr"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."access_changes" ADD CONSTRAINT "access_changes_account_id_code_id_editable_codes_owner_id_id_fk" FOREIGN KEY ("account_id","code_id") REFERENCES "switchqr"."editable_codes"("owner_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."destination_changes" ADD CONSTRAINT "destination_changes_actor_id_code_id_editable_codes_owner_id_id_fk" FOREIGN KEY ("actor_id","code_id") REFERENCES "switchqr"."editable_codes"("owner_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."editable_codes" ADD CONSTRAINT "editable_codes_owner_id_accounts_id_fk" FOREIGN KEY ("owner_id") REFERENCES "switchqr"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."editable_codes" ADD CONSTRAINT "editable_codes_owner_id_folder_id_folders_owner_id_id_fk" FOREIGN KEY ("owner_id","folder_id") REFERENCES "switchqr"."folders"("owner_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."folders" ADD CONSTRAINT "folders_owner_id_accounts_id_fk" FOREIGN KEY ("owner_id") REFERENCES "switchqr"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."abuse_reports" ADD CONSTRAINT "abuse_reports_slug_editable_codes_slug_fk" FOREIGN KEY ("slug") REFERENCES "switchqr"."editable_codes"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."daily_scans" ADD CONSTRAINT "daily_scans_code_id_editable_codes_id_fk" FOREIGN KEY ("code_id") REFERENCES "switchqr"."editable_codes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "switchqr"."subscriptions" ADD CONSTRAINT "subscriptions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "switchqr"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_activity" ON "switchqr"."access_changes" USING btree ("account_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "owner_page" ON "switchqr"."editable_codes" USING btree ("owner_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "membership" ON "switchqr"."editable_codes" USING btree ("owner_id","folder_id");--> statement-breakpoint
CREATE INDEX "review_queue" ON "switchqr"."abuse_reports" USING btree ("review_state","submitted_at","id");