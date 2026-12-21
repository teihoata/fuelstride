CREATE TABLE "planned_workouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"plan_id" uuid NOT NULL,
	"week_position" integer NOT NULL,
	"day_position" integer NOT NULL,
	"date" date NOT NULL,
	"sport" text NOT NULL,
	"title" text NOT NULL,
	"purpose" text NOT NULL,
	"duration_min" double precision NOT NULL,
	"intensity" text NOT NULL,
	"steps" jsonb NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"completed_workout_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_plans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"status" text DEFAULT 'proposed' NOT NULL,
	"start_date" date NOT NULL,
	"rationale" text NOT NULL,
	"generated_by_model" text NOT NULL,
	"generated_by_at" timestamp with time zone NOT NULL,
	"weeks" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD CONSTRAINT "planned_workouts_plan_id_training_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."training_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_plans" ADD CONSTRAINT "training_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_plans" ADD CONSTRAINT "training_plans_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planned_workouts_plan_date_idx" ON "planned_workouts" USING btree ("plan_id","date");--> statement-breakpoint
CREATE INDEX "planned_workouts_plan_position_idx" ON "planned_workouts" USING btree ("plan_id","week_position","day_position");--> statement-breakpoint
CREATE INDEX "planned_workouts_completed_workout_idx" ON "planned_workouts" USING btree ("completed_workout_id");--> statement-breakpoint
CREATE INDEX "training_plans_user_status_idx" ON "training_plans" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "training_plans_one_active_per_user_idx" ON "training_plans" USING btree ("user_id") WHERE status = 'active';