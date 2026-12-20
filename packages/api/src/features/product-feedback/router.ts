import { z } from "zod";
import { protectedProcedure } from "../../context";
import { accountRateLimit } from "../../middleware/rate-limit";
import { productFeedbackInputSchema, productFeedbackListItemSchema, productFeedbackOutputSchema } from "./contract";
import { listMyProductFeedback, listMyProductFeedbackPage, submitProductFeedback } from "./service";

export const productFeedbackRouter = {
	listMine: protectedProcedure
		.route({
			method: "GET",
			path: "/product-feedback/mine",
			tags: ["Product Feedback"],
			operationId: "listMyProductFeedback",
			summary: "List my product feedback receipts",
			description:
				"Lists only the authenticated user's feedback timestamps, understanding levels, and categories. Free-text explanations and job or personal materials are omitted.",
		})
		.input(z.object({}).optional())
		.output(z.array(productFeedbackListItemSchema))
		.handler(({ context }) => listMyProductFeedback(context.user.id)),
	listMinePage: protectedProcedure
		.route({
			method: "GET",
			path: "/product-feedback/mine/page",
			tags: ["Product Feedback"],
			operationId: "listMyProductFeedbackPage",
			summary: "List a page of my product feedback receipts",
			description:
				"Returns a page and total count of only the authenticated user's feedback receipts. Free-text explanations and job or personal materials are omitted.",
		})
		.input(
			z
				.object({ limit: z.number().int().min(1).max(100).optional(), offset: z.number().int().min(0).optional() })
				.default({}),
		)
		.output(
			z.object({
				items: z.array(productFeedbackListItemSchema),
				total: z.number().int(),
				limit: z.number().int(),
				offset: z.number().int(),
			}),
		)
		.handler(({ context, input }) =>
			listMyProductFeedbackPage(context.user.id, { limit: input.limit ?? 20, offset: input.offset ?? 0 }),
		),
	submit: protectedProcedure
		.route({
			method: "POST",
			path: "/product-feedback",
			tags: ["Product Feedback"],
			operationId: "submitProductFeedback",
			summary: "Submit product feedback",
			description:
				"Saves optional understanding, issue categories and explanation. Separate general word feedback is included only when explicitly confirmed. No job posting, resume, or experience is accepted.",
			successDescription: "Returns a receipt only after the feedback has been saved.",
		})
		.input(productFeedbackInputSchema)
		.use(accountRateLimit)
		.output(productFeedbackOutputSchema)
		.handler(({ context, input }) => submitProductFeedback(context.user.id, input)),
};
