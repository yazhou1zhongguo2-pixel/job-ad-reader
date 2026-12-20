import type { Condition } from "@reactive-resume/schema/job-ad";
import { describe, expect, it } from "vite-plus/test";
import { buildFollowUpAnswer, buildGaps, buildPreparation, buildRiskItems, jobReadingStatus } from "./output";

const condition = (state: Condition["state"]): Condition => ({
	quote: "熟悉 Excel 优先",
	item: "Excel",
	state,
	evidence: "未提供",
	note: "核对原文",
});

describe("job reading output blocks", () => {
	it("marks model-backed analysis complete and rules-only fallback limited", () => {
		expect(jobReadingStatus(false)).toBe("complete");
		expect(jobReadingStatus(true)).toBe("limited");
	});

	it("makes missing or failed condition extraction explicit in gaps", () => {
		for (const modelError of [true, false]) {
			expect(buildGaps([], modelError)).toHaveLength(1);
			expect(buildGaps([], modelError)[0]?.detail).toContain("不能说明没有差距");
		}
		expect(buildGaps([], true)[0]?.detail).toContain("模型暂不可用");
	});

	it("frames priority and unclear conditions as review tasks, not personal defects", () => {
		const gaps = buildGaps([condition("优先条件"), condition("启事表述不清")], false);
		expect(gaps.map((item) => item.title)).toEqual(["待确认：Excel", "待确认：Excel"]);
		expect(
			gaps.every((item) => item.detail.includes("不能据此认定个人不符合") || item.detail.includes("不等同于必须")),
		).toBe(true);
	});

	it("keeps useful condition-specific explanation in fixed blocks", () => {
		const item = {
			...condition("优先条件"),
			item: "直播经验",
			quote: "有直播经验者优先",
			note: "原文将直播经验列为优先条件，适用范围仍需确认。",
		};

		expect(buildGaps([item], false)[0]?.detail).toContain(item.note);
		expect(buildPreparation([item], false)[0]?.detail).toContain("直播经验");
	});

	it("builds preparation steps only from quoted condition and state, with cautious wording", () => {
		const steps = buildPreparation([condition("优先条件"), condition("学生信息不足"), condition("相符")], false);
		expect(steps).toHaveLength(3);
		expect(steps[0]?.quote).toBe("熟悉 Excel 优先");
		expect(steps[0]?.detail).toContain("优先条件不等同于必须满足");
		expect(steps[1]?.detail).toContain("如有与该项相关的真实经历或资格");
		expect(steps[1]?.detail).toContain("不能据此判断是否满足");
		expect(steps[2]?.detail).toContain("真实材料");
	});

	it("retains an incomplete scan notice alongside candidate risk signals", () => {
		const result = buildRiskItems(
			[{ title: "培训收费", detail: "发现线索", quote: "培训费", state: "需要核实" }],
			"规则和来源尚未重新核验；无候选线索不代表安全。",
		);
		expect(result).toHaveLength(2);
		expect(result[0]?.detail).toContain("不构成违法结论");
		expect(result[1]?.title).toBe("扫描状态");
		expect(result[1]?.detail).toContain("尚未重新核验");
	});

	it("does not invent personalized steps when extraction yielded no conditions", () => {
		expect(buildPreparation([], true)[0]?.detail).toContain("无法生成有依据的个性化准备清单");
		expect(buildPreparation([], false)[0]?.detail).toContain("暂未提取到明确条件");
	});
});

describe("job reading follow-up answers", () => {
	it("answers directly when the posting marks experience as a priority, not a stated hard requirement", () => {
		const answer = buildFollowUpAnswer(
			"条件：大专及以上学历，有直播经验者优先。",
			"没有直播经验就不符合吗？",
			"有直播经验者优先",
		);

		expect(answer).toContain("招聘原文：条件：大专及以上学历，有直播经验者优先。");
		expect(answer).toContain("仅凭这句话不能认定没有该经验就不符合");
		expect(answer).toContain("具体适用方式和评选标准仍可向招聘方确认");
	});

	it("does not invent a match when the quoted source is missing or ambiguous", () => {
		expect(buildFollowUpAnswer("要求必须有证书。", "需要什么？", "不存在的原文")).toContain(
			"没能把问题和启事中的具体内容对应起来",
		);
		expect(buildFollowUpAnswer("要求必须有证书。", "需要什么？", "要求")).toContain("招聘原文：");
	});

	it("supports a general explanation without inventing an original quote", () => {
		const answer = buildFollowUpAnswer(
			"招聘启事：招聘品牌操盘手。",
			"操盘手是什么意思？",
			"",
			"通常指统筹推进某项业务或运营工作的人。",
			"具体职责仍要看启事和招聘方说明。",
			"common",
		);

		expect(answer).toContain("通俗解释：通常指统筹推进某项业务或运营工作的人");
		expect(answer).toContain("具体职责仍要看启事和招聘方说明");
		expect(answer).not.toContain("招聘原文：");
	});

	it("requires an exact quote when the model says its answer is posting-based", () => {
		const answer = buildFollowUpAnswer(
			"招聘启事：招聘运营助理。",
			"岗位有哪些要求？",
			"",
			"要求熟悉 Excel。",
			"",
			"posting",
		);

		expect(answer).toContain("暂未找到可核对的原文依据");
		expect(answer).not.toContain("要求熟悉 Excel");
	});

	it("does not answer personal application decisions for the user", () => {
		const answer = buildFollowUpAnswer("招聘启事：招聘运营助理。", "我该不该投？", "");

		expect(answer).toContain("是否投递由你决定");
		expect(answer).toContain("明确条件");
	});
});
