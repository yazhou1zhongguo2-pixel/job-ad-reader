import { z } from "zod";
import { PRODUCT_FEEDBACK_CATEGORIES, PRODUCT_FEEDBACK_UNDERSTANDING_LEVELS } from "@reactive-resume/db/schema";

const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.transform((value) => value || undefined)
		.optional();

/** Strict by design: no posting, resume, experience, or record identifiers are accepted. */
export const productFeedbackInputSchema = z
	.object({
		understandingLevel: z.enum(PRODUCT_FEEDBACK_UNDERSTANDING_LEVELS).optional(),
		categories: z.array(z.enum(PRODUCT_FEEDBACK_CATEGORIES)).max(5).default([]),
		explanation: text(2000),
		generalWords: text(1000),
		confirmGeneralWords: z.boolean().default(false),
	})
	.strict()
	.superRefine((value, ctx) => {
		if (new Set(value.categories).size !== value.categories.length)
			ctx.addIssue({ code: "custom", path: ["categories"], message: "Categories must be unique." });
		if (value.generalWords && !value.confirmGeneralWords)
			ctx.addIssue({
				code: "custom",
				path: ["confirmGeneralWords"],
				message: "Confirm general word feedback before submitting.",
			});
		if (!value.generalWords && value.confirmGeneralWords)
			ctx.addIssue({
				code: "custom",
				path: ["generalWords"],
				message: "Enter general word feedback before confirming.",
			});
		if (!value.understandingLevel && value.categories.length === 0 && !value.explanation && !value.generalWords)
			ctx.addIssue({ code: "custom", message: "Provide at least one feedback item." });
	});

export const productFeedbackOutputSchema = z.object({ id: z.string(), createdAt: z.date() }).strict();

/** Minimal owner-only receipt for the personal workspace; free-text explanations stay out of this summary. */
export const productFeedbackListItemSchema = z
	.object({
		id: z.string(),
		createdAt: z.date(),
		understandingLevel: z.enum(PRODUCT_FEEDBACK_UNDERSTANDING_LEVELS).nullable(),
		categories: z.array(z.enum(PRODUCT_FEEDBACK_CATEGORIES)),
	})
	.strict();
