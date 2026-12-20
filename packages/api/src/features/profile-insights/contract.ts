import { z } from "zod";

const factIds = z
	.array(z.string().min(1).max(255))
	.min(1)
	.max(20)
	.refine((ids) => new Set(ids).size === ids.length, {
		message: "Select each fact once.",
	});

export const profileInsightFactSchema = z.object({
	id: z.string().min(1).max(255),
	text: z.string().min(1).max(2000),
	category: z.enum(["accomplishment", "experience", "skill", "preference"]),
});

export const profileInsightEvidenceSchema = z.object({
	factId: z.string().min(1).max(255),
	quote: z.string().min(1).max(500),
});

export const profileInsightStrengthSchema = z.object({
	capability: z.string().trim().min(2).max(160),
	evidence: z.array(profileInsightEvidenceSchema).min(1).max(5),
	displayAs: z.enum(["resume", "interview", "portfolio", "conversation"]),
});

export const profileInsightDataSchema = z.object({
	summary: z.string().trim().min(1).max(600),
	strengths: z.array(profileInsightStrengthSchema).min(1).max(8),
	pendingQuestions: z.array(z.string().trim().min(1).max(300)).max(8),
});

export const profileInsightModelOutputSchema = z.discriminatedUnion("status", [
	z.object({ status: z.literal("ready"), ...profileInsightDataSchema.shape }),
	z.object({ status: z.literal("insufficient"), reason: z.string().trim().min(1).max(300) }),
]);

export const previewProfileInsightSchema = z.object({ factIds });

export const generateProfileInsightSchema = z.object({
	factIds,
	expectedVersion: z.string().regex(/^[a-f0-9]{64}$/),
	confirmed: z.literal(true),
	destination: z.string().min(1).max(4000),
});

export const saveProfileInsightSchema = z.object({
	factIds,
	expectedVersion: z.string().regex(/^[a-f0-9]{64}$/),
	confirmed: z.literal(true),
	title: z.string().trim().min(1).max(120),
	data: profileInsightDataSchema,
});

export type ProfileInsightFact = z.infer<typeof profileInsightFactSchema>;
export type ProfileInsightData = z.infer<typeof profileInsightDataSchema>;
