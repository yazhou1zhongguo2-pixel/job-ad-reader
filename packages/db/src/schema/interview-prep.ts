import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";
import { jobReading } from "./job-reading";

export const interviewPrep = pg.pgTable(
	"interview_prep",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		jobReadingId: pg
			.text("job_reading_id")
			.notNull()
			.references(() => jobReading.id, { onDelete: "cascade" }),
		destination: pg.text("destination").notNull(),
		selectedFacts: pg.jsonb("selected_facts").notNull().$type<Array<{ id: string; text: string }>>(),
		questions: pg
			.jsonb("questions")
			.notNull()
			.$type<Array<{ question: string; evidenceQuote: string; approach: string }>>(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [pg.index().on(table.userId, table.jobReadingId, table.createdAt)],
);
