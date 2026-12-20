import type { ProfileInsightData, ProfileInsightFact } from "./contract";

const labels: Record<ProfileInsightFact["category"], string> = {
	accomplishment: "待核实的成果线索",
	experience: "待核实的经历线索",
	skill: "待核实的技能线索",
	preference: "待确认的工作偏好",
};

const questions: Record<ProfileInsightFact["category"], string[]> = {
	accomplishment: [
		"这项工作发生在什么任务或场景？",
		"你具体采取了哪些步骤？",
		"结果如何核实？是否有可以补充的指标或记录？",
	],
	experience: [
		"你在这段经历中具体负责哪些部分？",
		"你独立完成了哪些任务，和谁协作？",
		"能否补充一项可核实的结果或产出？",
	],
	skill: [
		"你在哪项具体任务中使用了这项技能？",
		"你独立完成了哪些操作？",
		"有什么作品、结果或他人反馈可以说明熟练程度？",
	],
	preference: [
		"这种偏好对你来说在哪类工作情境中最重要？",
		"它如何影响你的工作选择或协作方式？",
		"有没有一段具体经历能说明这种偏好？",
	],
};

/** Keeps sparse or ambiguous selected facts reviewable without claiming a verified ability. */
export function cautiousFallback(facts: ProfileInsightFact[]): ProfileInsightData {
	const categories = [...new Set(facts.map((fact) => fact.category))];
	const grouped = new Map(categories.map((category) => [category, facts.filter((fact) => fact.category === category)]));

	return {
		summary: "模型暂未整理出可核实线索；以下由系统依据你选择的事实整理成待确认模板。",
		strengths: categories.map((category) => ({
			capability: labels[category],
			evidence: (grouped.get(category) ?? []).slice(0, 5).map((fact) => ({
				factId: fact.id,
				quote: [...fact.text].slice(0, 500).join(""),
			})),
			displayAs: category === "preference" ? "conversation" : "interview",
		})),
		pendingQuestions: [...new Set(categories.flatMap((category) => questions[category]))].slice(0, 8),
	};
}
