CREATE TABLE "interview_prep" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"job_reading_id" text NOT NULL,
	"destination" text NOT NULL,
	"selected_facts" jsonb NOT NULL,
	"questions" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "interview_prep_user_id_job_reading_id_created_at_index" ON "interview_prep" ("user_id","job_reading_id","created_at");--> statement-breakpoint
ALTER TABLE "interview_prep" ADD CONSTRAINT "interview_prep_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "interview_prep" ADD CONSTRAINT "interview_prep_job_reading_id_job_reading_id_fkey" FOREIGN KEY ("job_reading_id") REFERENCES "job_reading"("id") ON DELETE CASCADE;