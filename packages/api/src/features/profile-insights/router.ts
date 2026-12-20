import { ORPCError } from "@orpc/client";
import { z } from "zod";
import { protectedProcedure } from "../../context";
import { aiRequestRateLimit } from "../../middleware/rate-limit";
import {
	profileInsightDataSchema,
	profileInsightFactSchema,
	previewProfileInsightSchema,
	generateProfileInsightSchema,
	saveProfileInsightSchema,
} from "./contract";
import { profileInsightsService } from "./service";

const idInput = z.object({ id: z.string().min(1) });
const insightSchema = z.object({
	id: z.string(),
	title: z.string(),
	data: profileInsightDataSchema,
	sourceFactIds: z.array(z.string()),
	sourceFacts: z.array(profileInsightFactSchema),
	sourceVersion: z.string(),
	createdAt: z.date(),
	evidenceState: z.enum(["current", "changed"]),
});

export const profileInsightsRouter = {
	preview: protectedProcedure
		.route({
			method: "POST",
			path: "/profile-insights/preview",
			tags: ["Profile Insights"],
			operationId: "previewProfileInsightFacts",
			summary: "Preview selected facts for a strengths profile",
			description:
				"Returns only the authenticated user's selected active shared Knowledge facts and a signed version. Does not call an AI provider or save data.",
		})
		.input(previewProfileInsightSchema)
		.output(z.object({ facts: z.array(profileInsightFactSchema), version: z.string() }))
		.handler(({ context, input }) => profileInsightsService.preview(context.user.id, input.factIds)),
	generate: protectedProcedure
		.use(aiRequestRateLimit)
		.route({
			method: "POST",
			path: "/profile-insights/generate",
			tags: ["Profile Insights"],
			operationId: "generateProfileInsight",
			summary: "Generate a strengths profile draft",
			description:
				"Requires the selected fact IDs, preview version, explicit confirmation and approved AI destination. Rechecks ownership, shared scope, status and version before provider I/O and after generation. Only selected fact text is sent. Draft is not saved.",
		})
		.input(generateProfileInsightSchema)
		.output(
			z.object({
				facts: z.array(profileInsightFactSchema),
				version: z.string(),
				data: profileInsightDataSchema,
			}),
		)
		.handler(({ context, input, signal }) => {
			if (input.confirmed !== true) throw new ORPCError("BAD_REQUEST");
			return profileInsightsService.generate(context.user.id, input, signal);
		}),
	save: protectedProcedure
		.route({
			method: "POST",
			path: "/profile-insights",
			tags: ["Profile Insights"],
			operationId: "saveProfileInsight",
			summary: "Save a confirmed strengths profile",
			description:
				"Stores a user-approved profile plus immutable text/category snapshots of its selected shared facts. Changing a source fact leaves the snapshot available but marks it changed. Forgetting or deleting any cited fact removes dependent profile snapshots.",
		})
		.input(saveProfileInsightSchema)
		.output(insightSchema)
		.handler(({ context, input }) => {
			if (input.confirmed !== true) throw new ORPCError("BAD_REQUEST");
			return profileInsightsService.save(context.user.id, input);
		}),
	list: protectedProcedure
		.route({
			method: "GET",
			path: "/profile-insights",
			tags: ["Profile Insights"],
			operationId: "listProfileInsights",
			summary: "List saved strengths profiles",
			description:
				"Lists only profiles owned by the authenticated user and marks whether their source facts still match.",
		})
		.input(z.object({}).optional())
		.output(z.array(insightSchema))
		.handler(({ context }) => profileInsightsService.list(context.user.id)),
	get: protectedProcedure
		.route({
			method: "GET",
			path: "/profile-insights/{id}",
			tags: ["Profile Insights"],
			operationId: "getProfileInsight",
			summary: "Get one saved strengths profile",
			description: "Reads only a profile owned by the authenticated user, including saved evidence snapshots.",
		})
		.input(idInput)
		.output(insightSchema)
		.handler(({ context, input }) => profileInsightsService.get(context.user.id, input.id)),
	delete: protectedProcedure
		.route({
			method: "DELETE",
			path: "/profile-insights/{id}",
			tags: ["Profile Insights"],
			operationId: "deleteProfileInsight",
			summary: "Delete a saved strengths profile",
			description: "Permanently deletes the profile and its stored fact snapshots owned by the authenticated user.",
		})
		.input(idInput)
		.output(z.void())
		.handler(({ context, input }) => profileInsightsService.delete(context.user.id, input.id)),
};
