import type { productFeedbackInputSchema } from "./contract";
import type { z } from "zod";
import { ORPCError } from "@orpc/server";
import { count, desc, eq, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import { productFeedback } from "@reactive-resume/db/schema";
import { generateId } from "@reactive-resume/utils/string";
import { lockUser } from "../documents/ownership";
import { productFeedbackListItemSchema, productFeedbackOutputSchema } from "./contract";

type Input = z.infer<typeof productFeedbackInputSchema>;
type SavedRow = { id: string; created_at: Date | string };

/** Do not acknowledge submission unless the INSERT returned the persisted row. */
export function productFeedbackSavedResult(row: SavedRow | undefined) {
	if (!row) throw new Error("PRODUCT_FEEDBACK_SAVE_FAILED");
	return productFeedbackOutputSchema.parse({ id: row.id, createdAt: new Date(row.created_at) });
}

export function submitProductFeedback(userId: string, input: Input) {
	return db.transaction(async (tx) => {
		await lockUser(tx, userId);
		const recent = await tx.execute<{ count: number | string }>(sql`
			SELECT COUNT(*)::int AS count FROM "product_feedback"
			WHERE "user_id" = ${userId} AND "created_at" >= NOW() - INTERVAL '1 hour'
		`);
		if (Number(recent.rows[0]?.count ?? 0) >= 5) throw new ORPCError("TOO_MANY_REQUESTS");

		const [saved] = await tx
			.insert(productFeedback)
			.values({
				id: generateId(),
				userId,
				understandingLevel: input.understandingLevel ?? null,
				categories: input.categories,
				explanation: input.explanation ?? null,
				generalWords: input.generalWords ?? null,
				generalWordsConfirmed: input.confirmGeneralWords,
			})
			.returning({ id: productFeedback.id, createdAt: productFeedback.createdAt });
		return productFeedbackSavedResult(saved ? { id: saved.id, created_at: saved.createdAt } : undefined);
	});
}

/** Lists only the caller's own feedback receipts, without returning free-text explanations. */
export async function listMyProductFeedback(userId: string) {
	const rows = await db
		.select({
			id: productFeedback.id,
			createdAt: productFeedback.createdAt,
			understandingLevel: productFeedback.understandingLevel,
			categories: productFeedback.categories,
		})
		.from(productFeedback)
		.where(eq(productFeedback.userId, userId))
		.orderBy(desc(productFeedback.createdAt))
		.limit(20);
	return rows.map((row) => productFeedbackListItemSchema.parse(row));
}

/** Paged owner-only receipts for the personal workspace; free-text explanations stay out of summaries. */
export async function listMyProductFeedbackPage(userId: string, input: { limit: number; offset: number }) {
	const where = eq(productFeedback.userId, userId);
	const [rows, [countResult]] = await Promise.all([
		db
			.select({
				id: productFeedback.id,
				createdAt: productFeedback.createdAt,
				understandingLevel: productFeedback.understandingLevel,
				categories: productFeedback.categories,
			})
			.from(productFeedback)
			.where(where)
			.orderBy(desc(productFeedback.createdAt), desc(productFeedback.id))
			.limit(input.limit)
			.offset(input.offset),
		db.select({ total: count() }).from(productFeedback).where(where),
	]);
	return {
		items: rows.map((row) => productFeedbackListItemSchema.parse(row)),
		total: countResult?.total ?? 0,
		limit: input.limit,
		offset: input.offset,
	};
}
