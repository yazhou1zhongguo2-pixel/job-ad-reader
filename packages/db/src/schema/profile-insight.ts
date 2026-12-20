import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";

export type ProfileInsightFactSnapshot = {
	id: string;
	text: string;
	category: "accomplishment" | "experience" | "preference" | "skill";
};
export type ProfileInsightEvidence = { factId: string; quote: string };
export type ProfileInsightStrength = {
	capability: string;
	evidence: ProfileInsightEvidence[];
	displayAs: "resume" | "interview" | "portfolio" | "conversation";
};
export type ProfileInsightData = {
	summary: string;
	strengths: ProfileInsightStrength[];
	pendingQuestions: string[];
};

/** User-approved strengths profile, with immutable snapshots of the exact shared facts it cites. */
export const profileInsight = pg.pgTable(
	"profile_insight",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: pg.text("title").notNull(),
		data: pg.jsonb("data").notNull().$type<ProfileInsightData>(),
		sourceFactIds: pg.text("source_fact_ids").array().notNull(),
		sourceFacts: pg.jsonb("source_facts").notNull().$type<ProfileInsightFactSnapshot[]>(),
		sourceVersion: pg.text("source_version").notNull(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [pg.index().on(table.userId, table.createdAt)],
);
