CREATE TABLE "google_sign_in_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"state_hash" text NOT NULL,
	"code_challenge" text NOT NULL,
	"token_key_id" text NOT NULL,
	"encrypted_code_verifier" text NOT NULL,
	"nonce" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"state_consumed_at" timestamp with time zone,
	"code_hash" text,
	"user_id" uuid,
	"code_expires_at" timestamp with time zone,
	"code_consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "google_sub" text;--> statement-breakpoint
ALTER TABLE "google_sign_in_attempts" ADD CONSTRAINT "google_sign_in_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "google_sign_in_attempts_state_hash_idx" ON "google_sign_in_attempts" USING btree ("state_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "google_sign_in_attempts_code_hash_idx" ON "google_sign_in_attempts" USING btree ("code_hash");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_google_sub_unique" UNIQUE("google_sub");