CREATE TABLE "product_feedback" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"understanding_level" text,
	"categories" text[] DEFAULT '{}'::text[] NOT NULL,
	"explanation" text,
	"general_words" text,
	"general_words_confirmed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "product_feedback_user_id_created_at_index" ON "product_feedback" ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "product_feedback" ADD CONSTRAINT "product_feedback_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;