CREATE TABLE "ingest_idempotency_keys" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"response" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "metric_samples" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_record_id" text NOT NULL,
	"type" text NOT NULL,
	"value" double precision NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sleep_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_record_id" text NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"stages_s" jsonb,
	"efficiency_pct" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_record_id" text NOT NULL,
	"origin_app" text,
	"origin_device" text,
	"sport" text NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"duration_s" double precision NOT NULL,
	"moving_s" double precision,
	"distance_m" double precision,
	"elevation_gain_m" double precision,
	"energy_kj" double precision,
	"avg_hr" double precision,
	"max_hr" double precision,
	"avg_power_w" double precision,
	"norm_power_w" double precision,
	"avg_cadence" double precision,
	"hr_zone_seconds" jsonb,
	"rpe" integer,
	"load" double precision,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ingest_idempotency_keys" ADD CONSTRAINT "ingest_idempotency_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metric_samples" ADD CONSTRAINT "metric_samples_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sleep_sessions" ADD CONSTRAINT "sleep_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ingest_idempotency_keys_user_key_idx" ON "ingest_idempotency_keys" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "ingest_idempotency_keys_user_created_idx" ON "ingest_idempotency_keys" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "metric_samples_user_source_record_idx" ON "metric_samples" USING btree ("user_id","source","source_record_id");--> statement-breakpoint
CREATE INDEX "metric_samples_user_start_time_idx" ON "metric_samples" USING btree ("user_id","start_time");--> statement-breakpoint
CREATE INDEX "metric_samples_user_type_start_time_idx" ON "metric_samples" USING btree ("user_id","type","start_time");--> statement-breakpoint
CREATE INDEX "metric_samples_user_source_start_time_idx" ON "metric_samples" USING btree ("user_id","source","start_time");--> statement-breakpoint
CREATE UNIQUE INDEX "sleep_sessions_user_source_record_idx" ON "sleep_sessions" USING btree ("user_id","source","source_record_id");--> statement-breakpoint
CREATE INDEX "sleep_sessions_user_start_time_idx" ON "sleep_sessions" USING btree ("user_id","start_time");--> statement-breakpoint
CREATE INDEX "sleep_sessions_user_end_time_idx" ON "sleep_sessions" USING btree ("user_id","end_time");--> statement-breakpoint
CREATE INDEX "sleep_sessions_user_source_end_time_idx" ON "sleep_sessions" USING btree ("user_id","source","end_time");--> statement-breakpoint
CREATE UNIQUE INDEX "workouts_user_source_record_idx" ON "workouts" USING btree ("user_id","source","source_record_id");--> statement-breakpoint
CREATE INDEX "workouts_user_start_time_idx" ON "workouts" USING btree ("user_id","start_time");--> statement-breakpoint
CREATE INDEX "workouts_user_source_start_time_idx" ON "workouts" USING btree ("user_id","source","start_time");