CREATE TABLE "job_reading" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"application_id" text NOT NULL,
	"posting" text NOT NULL,
	"profile" jsonb NOT NULL,
	"status" text NOT NULL,
	"blocks" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "job_reading_user_id_created_at_index" ON "job_reading" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "job_reading_application_id_index" ON "job_reading" ("application_id");--> statement-breakpoint
ALTER TABLE "job_reading" ADD CONSTRAINT "job_reading_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_reading" ADD CONSTRAINT "job_reading_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE;