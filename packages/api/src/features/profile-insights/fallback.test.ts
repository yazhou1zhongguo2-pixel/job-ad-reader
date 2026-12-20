import { describe, expect, it } from "vite-plus/test";
import { cautiousFallback } from "./fallback";

describe("cautious profile insight fallback", () => {
	it("returns a cautious, source-backed clue and concrete questions for a sparse fact", () => {
		const fact = {
			id: "synthetic-accomplishment",
			text: "I cleaned a small set of sample records.",
			category: "accomplishment" as const,
		};

		expect(cautiousFallback([fact])).toEqual({
			summary: "模型暂未整理出可核实线索；以下由系统依据你选择的事实整理成待确认模板。",
			strengths: [
				{
					capability: "待核实的成果线索",
					evidence: [{ factId: fact.id, quote: fact.text }],
					displayAs: "interview",
				},
			],
			pendingQuestions: [
				"这项工作发生在什么任务或场景？",
				"你具体采取了哪些步骤？",
				"结果如何核实？是否有可以补充的指标或记录？",
			],
		});
	});

	it("preserves each selected category without turning a preference into a skill", () => {
		const facts = [
			{ id: "fact-skill", text: "Excel", category: "skill" as const },
			{ id: "fact-preference", text: "I prefer a collaborative team.", category: "preference" as const },
		];
		const result = cautiousFallback(facts);

		expect(result.strengths).toEqual([
			{
				capability: "待核实的技能线索",
				evidence: [{ factId: "fact-skill", quote: "Excel" }],
				displayAs: "interview",
			},
			{
				capability: "待确认的工作偏好",
				evidence: [{ factId: "fact-preference", quote: "I prefer a collaborative team." }],
				displayAs: "conversation",
			},
		]);
		expect(result.pendingQuestions).toContain("有没有一段具体经历能说明这种偏好？");
	});
});
