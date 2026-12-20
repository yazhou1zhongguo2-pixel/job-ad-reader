import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { application } from "./applications";
import { user } from "./auth";

/** Immutable analysis of one confirmed posting and profile, owned through both references. */
export const jobReading = pg.pgTable(
	"job_reading",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		applicationId: pg
			.text("application_id")
			.notNull()
			.references(() => application.id, { onDelete: "cascade" }),
		posting: pg.text("posting").notNull(),
		profile: pg
			.jsonb("profile")
			.notNull()
			.$type<{ major: string; certificates: string[]; skills: string[]; experience: string }>(),
		status: pg.text("status").notNull().$type<"complete" | "limited">(),
		blocks: pg.jsonb("blocks").notNull().$type<Record<string, unknown>>(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [pg.index().on(table.userId, table.createdAt), pg.index().on(table.applicationId)],
);
