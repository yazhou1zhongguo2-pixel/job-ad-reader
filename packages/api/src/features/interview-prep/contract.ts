import { z } from "zod";

export const interviewPrepFactSchema = z
	.object({ id: z.string().min(1).max(200), text: z.string().trim().min(1).max(4000) })
	.strict();
export const interviewPrepQuestionSchema = z
	.object({
		question: z.string().trim().min(1).max(1000),
		evidenceQuote: z.string().trim().min(1).max(1000),
		approach: z.string().trim().min(1).max(1500),
	})
	.strict();
export const interviewPrepQuestionsSchema = z
	.object({ questions: z.array(interviewPrepQuestionSchema).min(5).max(10) })
	.strict();
export const interviewPrepInputSchema = z
	.object({
		jobReadingId: z.string().min(1),
		selectedFacts: z.array(interviewPrepFactSchema).max(10),
		consent: z.literal(true),
		destination: z.string().min(1).max(4000),
	})
	.strict();

/** Quotes must match actual posting text; invalid model claims must never be saved. */
export function assertQuestionQuotes(posting: string, questions: z.infer<typeof interviewPrepQuestionSchema>[]) {
	return questions.every((question) => posting.includes(question.evidenceQuote));
}
