import { describe, expect, it } from "vite-plus/test";
import { assertQuestionQuotes, interviewPrepInputSchema, interviewPrepQuestionsSchema } from "./contract";

const posting = "负责客户数据分析，熟练使用 Excel。";
const question = {
	question: "如何分析客户数据？",
	evidenceQuote: "负责客户数据分析",
	approach: "先说明目标，再讲方法和结果；经历只写本人真实做过的事。",
};

describe("interview preparation contract", () => {
	it("requires explicit consent, a destination, and selected fact snapshot", () => {
		const input = {
			jobReadingId: "reading-1",
			selectedFacts: [{ id: "fact-1", text: "真实经历：整理课程问卷" }],
			consent: true,
			destination: '["provider","model"]',
		};
		expect(interviewPrepInputSchema.parse(input).selectedFacts).toEqual(input.selectedFacts);
		expect(interviewPrepInputSchema.safeParse({ ...input, consent: false }).success).toBe(false);
		expect(interviewPrepInputSchema.safeParse({ ...input, selectedFacts: undefined }).success).toBe(false);
	});

	it("rejects fewer than five questions and accepts five evidence backed simulations", () => {
		expect(interviewPrepQuestionsSchema.safeParse({ questions: Array(4).fill(question) }).success).toBe(false);
		const five = {
			questions: Array.from({ length: 5 }, (_, index) => ({
				...question,
				question: `${question.question} ${index + 1}`,
			})),
		};
		expect(interviewPrepQuestionsSchema.parse(five).questions).toHaveLength(5);
		expect(assertQuestionQuotes(posting, five.questions)).toBe(true);
	});

	it("rejects invented evidence quotes that do not occur in the actual posting", () => {
		expect(assertQuestionQuotes(posting, [{ ...question, evidenceQuote: "带领十人团队" }])).toBe(false);
	});
});
