import type { Condition } from "@reactive-resume/schema/job-ad";

type OutputItem = { title: string; detail: string; quote?: string; source?: string; state?: string };

function withConditionNote(detail: string, note: string): string {
	const cleanNote = note.trim();
	return cleanNote && !detail.includes(cleanNote) ? `${cleanNote} ${detail}` : detail;
}

/** Distinguish a successful model extraction from rules-only fallback results. */
export function jobReadingStatus(modelError: boolean): "complete" | "limited" {
	return modelError ? "limited" : "complete";
}

export function isPersonalDecisionQuestion(question: string): boolean {
	return /(?:我|你|自己)?\s*(?:该不该|要不要|值不值得|应不应该)\s*(?:投|申请|报名|应聘)|(?:你|帮我)\s*(?:决定|推荐|建议)\s*(?:我)?\s*(?:投|申请|报名|应聘)/u.test(
		question,
	);
}

/** Turn a model-assisted explanation into a user-facing answer without presenting an invented quote as evidence. */
export function buildFollowUpAnswer(
	posting: string,
	question: string,
	matchedQuote: string,
	explanation = "",
	limitation = "",
	basis: "posting" | "common" | "uncertain" = "posting",
): string {
	if (isPersonalDecisionQuestion(question)) {
		return "是否投递由你决定。我可以帮你把启事中的明确条件、你愿意提供的经历以及仍不清楚的要求逐项摆出来，再由你结合自己的考虑判断；需要时也可以把具体问题带去咨询就业指导老师。";
	}

	const quoteIsVerifiable = Boolean(matchedQuote.trim() && posting.includes(matchedQuote));
	const quote = quoteIsVerifiable ? extractSentence(posting, matchedQuote) : "";
	const cleanExplanation = explanation.trim();
	const cleanLimitation = limitation.trim();

	if (basis === "uncertain" || (!quote && !cleanExplanation))
		return "我暂时没能把问题和启事中的具体内容对应起来。你可以补充相关原句，或向招聘方确认具体要求。";

	if (basis === "posting" && !quoteIsVerifiable)
		return "AI 暂未找到可核对的原文依据，不能据此判断岗位要求。你可以补充相关原句，或向招聘方确认。";

	const parts = [
		quote ? `招聘原文：${quote}` : basis === "common" ? `通俗解释：${cleanExplanation}` : "",
		quote && cleanExplanation ? `通俗解释：${cleanExplanation}` : "",
		cleanLimitation ? `还不能确定：${cleanLimitation}` : "",
	];

	if (/优先/u.test(quote) && /必须|硬性|不符合|没有|缺少|门槛|资格/u.test(question)) {
		parts.push(
			"原文把它写为优先条件，没有写成必须条件；仅凭这句话不能认定没有该经验就不符合。具体适用方式和评选标准仍可向招聘方确认。",
		);
	}

	return parts.filter(Boolean).join("\n");
}

function extractSentence(posting: string, matchedQuote: string): string {
	const position = posting.indexOf(matchedQuote);
	const left = posting.slice(0, position).search(/[^。！？!?；;\n]*$/u);
	const tail = posting.slice(position + matchedQuote.length);
	const boundary = tail.search(/[。！？!?；;\n]/u);
	const right = boundary < 0 ? posting.length : position + matchedQuote.length + boundary + 1;
	return posting.slice(Math.max(0, left), right).trim();
}

/** Keep unmatched and uncertain conditions framed as review tasks, not overall eligibility judgments. */
export function buildGaps(conditions: Condition[], modelError: boolean): OutputItem[] {
	if (!conditions.length) {
		return [
			{
				title: "条件对照尚未完成",
				detail: modelError
					? "模型暂不可用，未能完成条件提取。请按原文逐项核对，或保留原文稍后重试；当前结果不能说明没有差距。"
					: "没有提取到可核对的明确要求。请检查原文并逐项核对；当前结果不能说明没有差距。",
				state: "对照未完成",
			},
		];
	}

	return conditions
		.filter((condition) => condition.state !== "相符")
		.map((condition) => {
			const common = { quote: condition.quote, state: condition.state };
			switch (condition.state) {
				case "优先条件":
					return {
						...common,
						title: `待确认：${condition.item}`,
						detail: withConditionNote(
							"原文列为优先条件，不等同于必须满足；可向招聘方确认适用方式和评估标准。",
							condition.note,
						),
					};
				case "启事表述不清":
					return {
						...common,
						title: `待确认：${condition.item}`,
						detail: withConditionNote(
							"原文范围或条件关系不明确；建议向招聘方确认具体要求，不能据此认定个人不符合。",
							condition.note,
						),
					};
				case "学生信息不足":
					return {
						...common,
						title: `信息待补充：${condition.item}`,
						detail: withConditionNote(
							"现有自述不足以核实这一项。如有相关真实经历或材料，可补充后再对照；补充信息不代表已满足要求。",
							condition.note,
						),
					};
				default:
					return {
						...common,
						title: `当前自述未匹配：${condition.item}`,
						detail: withConditionNote(
							"现有自述未匹配原文中的明确要求。可向招聘方确认是否接受其他背景；这不代表不能申请或整体不符合。",
							condition.note,
						),
					};
			}
		});
}

/** Create cautious next steps from extracted condition states without inventing qualifications. */
export function buildPreparation(conditions: Condition[], modelError: boolean): OutputItem[] {
	if (!conditions.length) {
		return [
			{
				title: "先核对原文",
				detail: modelError
					? "模型暂不可用，无法生成有依据的个性化准备清单。请对照招聘原文确认条件；稍后可重试。"
					: "暂未提取到明确条件，无法生成有依据的个性化准备清单。请对照招聘原文核实岗位要求。",
			},
		];
	}

	const steps = conditions.map((condition): OutputItem => {
		const quote = `“${condition.quote}”`;
		switch (condition.state) {
			case "相符":
				return {
					title: `整理依据：${condition.item}`,
					detail: withConditionNote(
						"如需说明这一项，可准备能够核实相关经历或资格的真实材料；本项文字相符不代表整体符合。",
						condition.note,
					),
					quote: condition.quote,
				};
			case "优先条件":
				return {
					title: `核实优先条件：${condition.item}`,
					detail: withConditionNote(
						`向招聘方确认${quote}如何适用及采用何种评估标准；优先条件不等同于必须满足。`,
						condition.note,
					),
					quote: condition.quote,
				};
			case "启事表述不清":
				return {
					title: `询问具体要求：${condition.item}`,
					detail: withConditionNote(
						`请招聘方解释${quote}的具体范围或组合关系，再决定需要准备哪些真实材料。`,
						condition.note,
					),
					quote: condition.quote,
				};
			case "学生信息不足":
				return {
					title: `补充可核实信息：${condition.item}`,
					detail: withConditionNote(
						`如有与该项相关的真实经历或资格，可补充说明并准备相应材料；当前信息不足，不能据此判断是否满足。`,
						condition.note,
					),
					quote: condition.quote,
				};
			default:
				return {
					title: `确认可接受背景：${condition.item}`,
					detail: withConditionNote(
						`现有自述未匹配${quote}。可向招聘方询问是否接受其他背景；不要仅凭此项推断整体资格或申请结果。`,
						condition.note,
					),
					quote: condition.quote,
				};
		}
	});

	return steps.slice(0, 30);
}

/** Preserve an explicit incomplete-scan notice even when candidate risk signals exist. */
export function buildRiskItems(items: OutputItem[], scanNote: string): OutputItem[] {
	const candidates = items.map((item) => ({
		...item,
		detail: `${item.detail} 风险线索不构成违法结论。`,
	}));
	return [
		...candidates,
		{ title: "扫描状态", detail: `${scanNote} 候选线索需要结合原文和具体安排核实。`, state: "未完成" },
	];
}
