import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";

export const PRODUCT_FEEDBACK_UNDERSTANDING_LEVELS = ["clear", "partly_clear", "unclear"] as const;
export const PRODUCT_FEEDBACK_CATEGORIES = ["requirements", "evidence", "risks", "next_steps", "other"] as const;

/** Account feedback only. It intentionally has no relation to a reading, resume, or experience record. */
export const productFeedback = pg.pgTable(
	"product_feedback",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		understandingLevel: pg.text("understanding_level", { enum: PRODUCT_FEEDBACK_UNDERSTANDING_LEVELS }),
		categories: pg.text("categories").array().notNull().default([]),
		explanation: pg.text("explanation"),
		generalWords: pg.text("general_words"),
		generalWordsConfirmed: pg.boolean("general_words_confirmed").notNull().default(false),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [pg.index().on(table.userId, table.createdAt.desc())],
);
