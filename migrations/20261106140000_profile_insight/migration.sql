CREATE TABLE "profile_insight" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"data" jsonb NOT NULL,
	"source_fact_ids" text[] NOT NULL,
	"source_facts" jsonb NOT NULL,
	"source_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "profile_insight_user_id_created_at_index" ON "profile_insight" ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "profile_insight" ADD CONSTRAINT "profile_insight_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE FUNCTION "remove_forgotten_fact_profile_insights"() RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		DELETE FROM "profile_insight" WHERE "user_id" = OLD."user_id" AND OLD."id" = ANY("source_fact_ids");
		RETURN OLD;
	END IF;
	IF NEW."status" = 'forgotten' AND OLD."status" IS DISTINCT FROM NEW."status" THEN
		DELETE FROM "profile_insight" WHERE "user_id" = OLD."user_id" AND OLD."id" = ANY("source_fact_ids");
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "career_fact_remove_forgotten_profile_insights"
AFTER DELETE OR UPDATE OF "status" ON "career_fact"
FOR EACH ROW EXECUTE FUNCTION "remove_forgotten_fact_profile_insights"();
