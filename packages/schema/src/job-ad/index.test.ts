import { describe, expect, it } from "vitest";
import { evaluateRequirements, explainJobAdTerms, scanJobAdRisks } from "./index";

const profile = { major: "电子商务", certificates: [], skills: ["Excel"], experience: "" };
const requirement = {
	quote: "要求电子商务专业",
	item: "电子商务",
	category: "major" as const,
	mandatory: true,
	alternatives: ["电子商务"],
	operator: "all" as const,
};
describe("job ad evidence", () => {
	it("accepts only exact quotes and avoids claiming an overall fit", () => {
		expect(evaluateRequirements("要求电子商务专业。", profile, [requirement])[0]?.state).toBe("相符");
		expect(evaluateRequirements("要求市场营销专业。", profile, [requirement])).toEqual([]);
	});
	it("distinguishes missing information, ambiguity, priority and explicit absence", () => {
		expect(
			evaluateRequirements("Excel优先", profile, [{ ...requirement, quote: "Excel优先", category: "skill" }])[0]?.state,
		).toBe("优先条件");
		expect(
			evaluateRequirements("要求相关专业", profile, [
				{ ...requirement, quote: "要求相关专业", item: "相关专业", alternatives: [] },
			])[0]?.state,
		).toBe("启事表述不清");
		expect(
			evaluateRequirements("要求证书", profile, [
				{ ...requirement, quote: "要求证书", item: "证书", alternatives: [], category: "certificate" },
			])[0]?.state,
		).toBe("学生信息不足");
		expect(
			evaluateRequirements("要求证书", { ...profile, certificates: ["暂无"] }, [
				{ ...requirement, quote: "要求证书", item: "证书", alternatives: [], category: "certificate" },
			])[0]?.state,
		).toBe("不符");
	});
	it("does not trust invented model fields or mandatory labels", () => {
		expect(
			evaluateRequirements("要求市场营销专业", profile, [{ ...requirement, quote: "要求市场营销专业" }])[0]?.state,
		).toBe("学生信息不足");
		expect(
			evaluateRequirements("要求两年经验", { ...profile, experience: "3年" }, [
				{
					...requirement,
					quote: "要求两年经验",
					item: "经验",
					category: "experience",
					alternatives: [],
					minimumYears: 1,
				},
			])[0]?.state,
		).toBe("学生信息不足");
		expect(evaluateRequirements("电子商务专业", profile, [{ ...requirement, quote: "电子商务专业" }])[0]?.state).toBe(
			"启事表述不清",
		);
	});
	it("does not turn negated requirements into hard requirements or let model operators override the quote", () => {
		const majorRequirement = {
			...requirement,
			quote: "不要求电子商务专业",
		};
		expect(evaluateRequirements(majorRequirement.quote, profile, [majorRequirement])[0]?.state).toBe("启事表述不清");

		const alternatives = {
			...requirement,
			quote: "必须掌握Excel或SQL",
			item: "Excel或SQL",
			category: "skill" as const,
			alternatives: ["Excel", "SQL"],
			operator: "any" as const,
		};
		expect(evaluateRequirements(alternatives.quote, profile, [alternatives])[0]?.state).toBe("相符");
		// A model can omit a branch and claim "all"; quote semantics win and result stays reviewable.
		expect(
			evaluateRequirements(alternatives.quote, profile, [
				{ ...alternatives, alternatives: ["SQL"], operator: "all" },
			])[0]?.state,
		).toBe("启事表述不清");
		expect(
			evaluateRequirements("必须掌握Excel或SQL且熟悉表格", profile, [
				{ ...alternatives, quote: "必须掌握Excel或SQL且熟悉表格", item: "Excel或SQL且熟悉表格" },
			])[0]?.state,
		).toBe("启事表述不清");
	});
	it("uses explicit nearby education requirements without treating preferences or negations as mandatory", () => {
		const education = {
			...requirement,
			quote: "本科及以上学历",
			item: "本科及以上学历",
			category: "education" as const,
			alternatives: [],
			mandatory: false,
		};
		for (const text of ["条件：本科及以上学历。", "岗位要求：本科及以上学历。", "学历要求：本科及以上学历。"])
			expect(evaluateRequirements(text, profile, [education])[0]?.state).toBe("学生信息不足");
		expect(
			evaluateRequirements("条件：本科及以上学历，会使用Excel，有直播经验者优先。", profile, [education])[0]?.state,
		).toBe("学生信息不足");
		expect(evaluateRequirements("条件：本科及以上学历优先。", profile, [education])[0]?.state).toBe("优先条件");
		for (const text of [
			"不要求本科及以上学历。",
			"条件：不要求本科及以上学历。",
			"公司偏好本科及以上学历。",
			"本科及以上学历。",
			"条件：本科及以上学历。另一岗位本科及以上学历优先。",
		])
			expect(evaluateRequirements(text, profile, [education])[0]?.state).toBe("启事表述不清");
	});
	it("keeps negation and quotation as review candidates, never confirmed findings", () => {
		for (const text of [
			"有人说‘入职要交押金’，公司尚未说明。",
			"招聘入职需交押金。",
			"入职扣留身份证原件。",
			"先缴培训费，完成培训后安排岗位。",
			"央企付费内推保证录用。",
		]) {
			const result = scanJobAdRisks(text);
			expect(result.state).toBe("needs-review");
			expect(result.items.every((item) => text.includes(item.quote) && item.state === "needs-review")).toBe(true);
		}
	});
	it("avoids fee and document-retention false positives while keeping scan explicitly incomplete", () => {
		for (const text of [
			"提供免费培训。",
			"培训不收费，不收培训费。",
			"入职不收押金。",
			"公司仅核验身份证原件后退还。",
			"公司收取身份证复印件用于备案。",
			"提交毕业证原件供核验，核验后退还。",
		]) {
			const result = scanJobAdRisks(text);
			expect(result.state).toBe("not-completed");
			expect(result.items).toEqual([]);
			expect(result.note).toContain("不代表安全");
		}
		for (const text of [
			"入职需缴押金。",
			"公司扣留身份证原件。",
			"上交身份证原件由公司留存保管。",
			"入职培训，需缴费后安排岗位。",
			"上交身份证原件，之后由公司保管。",
			"公司扣留身份证原件并留存复印件。",
			"招聘要求缴纳培训费。",
			"免费培训，但须缴纳培训费。",
			"培训免费但须缴培训费。",
			"不收押金，但需交保证金。",
			"不收押金但须交保证金。",
		])
			expect(scanJobAdRisks(text).state).toBe("needs-review");
		expect(scanJobAdRisks("入职培训，需缴费后安排岗位。").items[0]?.quote).toBe("入职培训，需缴费后安排岗位。");
		expect(scanJobAdRisks("培训免费但须缴培训费。").items[0]?.quote).toBe("培训免费但须缴培训费。");
		expect(scanJobAdRisks("不收押金但须交保证金。").items[0]?.quote).toBe("不收押金但须交保证金。");
		expect(scanJobAdRisks("上交身份证原件，之后由公司保管。").items[0]?.quote).toBe("上交身份证原件，之后由公司保管。");
	});
	it("returns dictionary explanations only for terms in original text", () => {
		const text = "负责CRM客户管理。";
		const terms = explainJobAdTerms(text);
		expect(terms.some((term) => term.term === "CRM")).toBe(true);
		expect(terms.every((term) => text.includes(term.quote) && term.status === "needs-review")).toBe(true);
	});
});
