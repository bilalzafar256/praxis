CREATE TYPE "public"."difficulty" AS ENUM('junior', 'mid', 'senior');--> statement-breakpoint
CREATE TYPE "public"."question_type" AS ENUM('conceptual', 'scenario', 'debugging', 'design', 'behavioral');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('in_progress', 'completed', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."turn_kind" AS ENUM('core_question', 'follow_up_question', 'user_answer');--> statement-breakpoint
CREATE TABLE "question_bank" (
	"id" uuid PRIMARY KEY NOT NULL,
	"topic" text NOT NULL,
	"sub_topic" text,
	"difficulty" "difficulty" NOT NULL,
	"question_type" "question_type" NOT NULL,
	"stack_tags" text[] DEFAULT '{}' NOT NULL,
	"prompt" text NOT NULL,
	"model_answer_points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rubrics" (
	"id" uuid PRIMARY KEY NOT NULL,
	"question_type" "question_type" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"criteria" jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_turns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"kind" "turn_kind" NOT NULL,
	"content" text NOT NULL,
	"question_bank_id" uuid,
	"parent_turn_id" uuid,
	"evaluation_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"cv_id" uuid,
	"jd_id" uuid,
	"topic_string" text,
	"target_question_count" integer NOT NULL,
	"follow_up_budget" integer DEFAULT 0 NOT NULL,
	"status" "session_status" DEFAULT 'in_progress' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"overall_score" numeric(5, 2),
	"report_json" jsonb,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_turns" ADD CONSTRAINT "session_turns_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_turns" ADD CONSTRAINT "session_turns_question_bank_id_question_bank_id_fk" FOREIGN KEY ("question_bank_id") REFERENCES "public"."question_bank"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_bank_topic_idx" ON "question_bank" USING btree ("topic");--> statement-breakpoint
CREATE INDEX "question_bank_difficulty_idx" ON "question_bank" USING btree ("difficulty");--> statement-breakpoint
CREATE INDEX "question_bank_type_idx" ON "question_bank" USING btree ("question_type");--> statement-breakpoint
CREATE INDEX "rubrics_type_active_idx" ON "rubrics" USING btree ("question_type","is_active");--> statement-breakpoint
CREATE INDEX "session_turns_session_id_sequence_idx" ON "session_turns" USING btree ("session_id","sequence");--> statement-breakpoint
CREATE INDEX "session_turns_question_bank_id_idx" ON "session_turns" USING btree ("question_bank_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_created_at_idx" ON "sessions" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "sessions_status_idx" ON "sessions" USING btree ("status");