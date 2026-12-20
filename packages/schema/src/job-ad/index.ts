import dictionary from "./dictionary.json";
import sources from "./sources.json";

/** Imported from job-ad-reader data, 2026-11-04. Historical verification dates are not a new verification. */
export const jobAdAssetVersion = "job-ad-reader-2026-11-04";
export const jobAdSources = sources;
export const jobAdDictionary = dictionary;

export type JobAdProfile = { major: string; certificates: string[]; skills: string[]; experience: string };
export type Requirement = {
	quote: string;
	item: string;
	category: "major" | "certificate" | "skill" | "experience" | "education" | "other";
	mandatory: boolean;
	alternatives: string[];
	operator: "any" | "all";
	minimumYears?: number;
};
export type ConditionState = "相符" | "不符" | "学生信息不足" | "启事表述不清" | "优先条件";
export type Condition = { quote: string; item: string; state: ConditionState; evidence: string; note: string };
const norm = (value: string) =>
	value
		.trim()
		.toLocaleLowerCase("zh-CN")
		.replace(/[\s\p{P}\p{S}]+/gu, "");

/** Model candidates must quote the original verbatim. No inference of overall eligibility. */
export function evaluateRequirements(text: string, profile: JobAdProfile, requirements: Requirement[]): Condition[] {
	return requirements
		.filter(
			(r) =>
				r &&
				typeof r.quote === "string" &&
				r.quote.trim() &&
				text.includes(r.quote) &&
				typeof r.item === "string" &&
				r.item.trim() &&
				["major", "certificate", "skill", "experience", "education", "other"].includes(r.category) &&
				typeof r.mandatory === "boolean" &&
				["any", "all"].includes(r.operator) &&
				Array.isArray(r.alternatives) &&
				r.alternatives.every((x) => typeof x === "string"),
		)
		.map((r) => {
			const values =
				r.category === "major"
					? [profile.major]
					: r.category === "certificate"
						? profile.certificates
						: r.category === "skill"
							? profile.skills
							: r.category === "experience"
								? [profile.experience]
								: [];
			const present = values.filter((v) => typeof v === "string" && v.trim());
			const result = (state: ConditionState, note: string): Condition => ({
				quote: r.quote,
				item: r.item,
				state,
				evidence: present.join("、") || "未提供",
				note,
			});
			if (/优先|加分|更佳|prefer/iu.test(r.quote)) return result("优先条件", "原文为优先条件，不等同硬性要求。");
			// Restrict context to one occurrence in the same clause: repeated quotes can have different meanings.
			const position = text.indexOf(r.quote);
			const uniqueQuote = position === text.lastIndexOf(r.quote);
			const before =
				text
					.slice(Math.max(0, position - 30), position)
					.split(/[。！？!?；;\n]/u)
					.pop() ?? "";
			const afterFull =
				text.slice(position + r.quote.length, position + r.quote.length + 20).split(/[。！？!?；;\n]/u)[0] ?? "";
			const after = afterFull.split(/[，,]/u)[0] ?? "";
			const negationContext = `${before}${r.quote}${afterFull}`;
			const negated = /(?:不要求|无需|不需要|不必|不限|非必须|不作为要求|无须)/u.test(negationContext);
			if (negated) return result("启事表述不清", "原文含否定或豁免表达，需核实该项是否为实际条件。");
			const educationContext =
				r.category === "education" &&
				uniqueQuote &&
				/^(?:大专|专科|本科|硕士|研究生|博士)(?:及以上|以上)学历$/u.test(r.quote.trim()) &&
				/(?:任职条件|招聘条件|岗位条件|条件|任职要求|招聘要求|岗位要求|学历要求|要求)\s*[:：]\s*$/u.test(before);
			if (educationContext && /^(?:\s*)(?:者)?(?:优先|加分|更佳)/u.test(after))
				return result("优先条件", "原文为优先条件，不等同硬性要求。");
			const explicitEducation =
				educationContext &&
				!/(?:不要求|无需|不限|不必|非必须|可选|优先|加分|更佳|建议|最好|倾向|偏好)/u.test(before + r.quote + after) &&
				!/[，,]\s*(?:不要求|无需|不限|不必|非必须|可选)/u.test(afterFull);

			const optionsSupported =
				r.quote.includes(r.item) && r.alternatives.every((option) => option.trim() && r.quote.includes(option));
			const yearsSupported =
				r.minimumYears === undefined ||
				new RegExp(`(?:至少|不少于|不低于)?\\s*${r.minimumYears}\\s*年(?:以上|及以上)?`, "u").test(r.quote);
			if (!optionsSupported || !yearsSupported) return result("学生信息不足", "提取的条件或年限无法从原文核实。");
			if (
				(!explicitEducation &&
					(!r.mandatory || !/(?:必须|须|需要|要求|应当|至少|不低于|不少于|持有|具备)/u.test(r.quote))) ||
				(/或/u.test(r.quote) && /且|同时|并且/u.test(r.quote)) ||
				(/或/u.test(r.quote) && r.operator !== "any")
			)
				return result("启事表述不清", "条件的强制性或组合方式需要核实。");
			if (/相关专业|相关证书|相关技能|良好|较强|优秀/u.test(r.quote))
				return result("启事表述不清", "原文范围或标准不明确，需要核实。");
			if (!present.length || present.some((v) => /^(?:暂不提供|未提供|其他|其它)$/u.test(v)))
				return result("学生信息不足", "现有自述不足以核对这一项。");
			if (present.some((v) => /^(?:暂无|无相关经历|没有相关经历)$/u.test(v)))
				return result("不符", "学生明确表示暂无或无相关经历；不代表不能投递。");
			if (r.category === "experience") {
				if (/相关/u.test(r.quote) && !present.some((v) => /相关|对口/u.test(v)))
					return result("学生信息不足", "自述未说明经历的相关性。");
				const match = present[0]?.match(/(\d+(?:\.\d+)?)\s*年/u);
				if (r.minimumYears && match) {
					const years = Number(match[1]);
					if (years >= r.minimumYears) return result("相符", "自述年限达到该项要求，不代表整体符合。");
					if (!/以上|不少于|超过/u.test(present[0] ?? ""))
						return result("不符", "自述的明确年限低于要求，不代表不能投递。");
				}
				return result("学生信息不足", "经历类别或年限不足以确认要求。");
			}
			if (r.category === "skill" && /熟练|精通|熟悉/u.test(r.quote))
				return result("学生信息不足", "技能名称不能证明熟练程度。");
			const options = (r.alternatives.length ? r.alternatives : [r.item]).filter(Boolean);
			const matches = options.map((option) => present.some((v) => norm(v) === norm(option)));
			if (matches.length && (r.operator === "any" ? matches.some(Boolean) : matches.every(Boolean)))
				return result("相符", "仅与这一项文字要求相符，不代表整体符合。");
			if (r.category === "major") return result("不符", "所提供专业未匹配明确要求，不代表不能投递。");
			return result("学生信息不足", "所列信息不穷尽，未匹配不能证明缺少该项。");
		});
}

export type RiskItem = {
	title: string;
	detail: string;
	quote: string;
	source: { id: string; title: string; url: string; verifiedAt: string } | null;
	state: "needs-review";
};
export type RiskScan = { state: "not-completed" | "needs-review"; items: RiskItem[]; note: string; version: string };
const riskRules = [
	{
		id: "R01",
		source: "RISK_TRAINING",
		title: "收费培训与岗位安排",
		pattern: /培训/u,
		signal: /(?:培训费|培训贷款|培训贷|培训.{0,20}(?:收费|缴费|贷款|分期)|(?:缴|交|支付).{0,10}培训)/u,
		exclude: /(?:培训(?:不收费|免费)|(?:不收(?:取)?|无需(?:缴纳|交|支付))培训费)/u,
	},
	{
		id: "R02",
		source: "LABOR_ART9",
		title: "招聘费用或担保",
		pattern: /押金|保证金|担保费|报名费|资料费|工本费/u,
		signal: /押金|保证金|担保费|报名费|资料费|工本费/u,
		exclude:
			/(?:不收(?:取)?|免收|无需(?:缴|交|支付)|不必(?:缴|交|支付)).{0,8}(?:押金|保证金|担保费|报名费|资料费|工本费)|(?:押金|保证金|担保费|报名费|资料费|工本费).{0,8}(?:不收|免收|无需缴|无需交)/u,
	},
	{
		id: "R03",
		source: "LABOR_ART9",
		title: "证件留存",
		pattern: /证件|身份证|毕业证|学位证/u,
		signal: /扣押|扣留|收走|留存|上交|保管/u,
	},
	{
		id: "R04",
		source: "PAID_REFERRAL",
		title: "付费推荐或录用承诺",
		pattern: /内推|内部推荐|保录|保证录用|直通面试/u,
		signal: /付费|收费|缴费|交钱|服务费|推荐费|保录费/u,
	},
] as const;

/** Candidate signals only. Historical source dates do not certify current availability or applicability. */
export function scanJobAdRisks(text: string): RiskScan {
	const items: RiskItem[] = [];
	const clauses = text
		.split(/(?<=[。！？!?；;\n])/u)
		.map((s) => s.trim())
		.filter(Boolean);
	for (const clause of clauses) {
		const subclauses = clause
			.split(/[，,]|(?<!不)(?:但是|但)|不过|然而|却/u)
			.map((s) => s.trim())
			.filter(Boolean);
		for (const rule of riskRules) {
			const excluded = (part: string) => "exclude" in rule && rule.exclude.test(part);
			const localSignal = subclauses.some(
				(part) => rule.pattern.test(part) && rule.signal.test(part) && !excluded(part),
			);
			const sentenceSignal = rule.pattern.test(clause) && rule.signal.test(clause) && !excluded(clause);
			if ((!localSignal && !sentenceSignal) || (rule.id === "R03" && /复印件/u.test(clause) && !/原件/u.test(clause)))
				continue;
			const source = sources.find((s) => s.id === rule.source);
			items.push({
				title: rule.title,
				detail: `规则 ${rule.id} 检出相关词句；须核实是否为否定、引述，以及主体和具体安排。此提示不作法律定性。`,
				quote: clause,
				source: source ? { id: source.id, title: source.title, url: source.url, verifiedAt: source.verifiedAt } : null,
				state: "needs-review",
			});
		}
	}
	return {
		state: items.length ? "needs-review" : "not-completed",
		items,
		note: "规则和来源尚未重新核验；无候选线索不代表安全。",
		version: jobAdAssetVersion,
	};
}

export function explainJobAdTerms(text: string) {
	return dictionary
		.filter((entry) => entry.status === "reviewed")
		.flatMap((entry) => {
			const quote = [entry.term, ...entry.aliases].find((term) => term && text.includes(term));
			if (!quote) return [];
			const matchedSources = sources.filter(
				(source) => entry.sourceIds.includes(source.id) && /^https?:\/\//u.test(source.url),
			);
			return [
				{
					quote,
					term: entry.term,
					explanation: entry.explanation,
					limitations: entry.limitations,
					sources: matchedSources,
					status: "needs-review" as const,
					assetVersion: jobAdAssetVersion,
				},
			];
		});
}
