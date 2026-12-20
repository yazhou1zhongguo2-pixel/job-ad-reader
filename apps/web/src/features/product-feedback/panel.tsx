import { useState } from "react";
import { client } from "@/libs/orpc/client";

const levels = [
	["clear", "看得懂"],
	["partly_clear", "部分看得懂"],
	["unclear", "不太看得懂"],
] as const;
const categories = [
	["requirements", "岗位要求不清楚"],
	["evidence", "原文依据不够清楚"],
	["risks", "风险或限制没说明白"],
	["next_steps", "不知道下一步怎么做"],
	["other", "其他问题"],
] as const;

const fieldClass =
	"mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const buttonClass =
	"rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50";
const secondaryClass =
	"rounded-md border border-line px-4 py-2.5 text-sm font-semibold hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50";

/** Optional feedback is sent alone; no job text or personal facts are part of this form or RPC input. */
export function ProductFeedbackPanel({ accountId }: { accountId: string | null }) {
	const [level, setLevel] = useState("");
	const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
	const [explanation, setExplanation] = useState("");
	const [usageBusy, setUsageBusy] = useState(false);
	const [usageError, setUsageError] = useState("");
	const [usageSuccess, setUsageSuccess] = useState(false);
	const [generalWords, setGeneralWords] = useState("");
	const [confirmed, setConfirmed] = useState(false);
	const [generalBusy, setGeneralBusy] = useState(false);
	const [generalError, setGeneralError] = useState("");
	const [generalSuccess, setGeneralSuccess] = useState(false);
	const signedOut = !accountId;

	const toggleCategory = (category: string) => {
		setUsageSuccess(false);
		setSelectedCategories((current) =>
			current.includes(category) ? current.filter((item) => item !== category) : [...current, category],
		);
	};
	const submitUsage = async () => {
		if (!accountId) return;
		setUsageBusy(true);
		setUsageError("");
		setUsageSuccess(false);
		try {
			await client.productFeedback.submit(
				{
					...(level ? { understandingLevel: level as (typeof levels)[number][0] } : {}),
					categories: selectedCategories as (typeof categories)[number][0][],
					explanation,
					confirmGeneralWords: false,
				},
				{ context: { accountId } },
			);
			setUsageSuccess(true);
			setLevel("");
			setSelectedCategories([]);
			setExplanation("");
		} catch {
			setUsageError("反馈没有提交成功，内容已保留，请稍后重试。");
		} finally {
			setUsageBusy(false);
		}
	};
	const submitGeneral = async () => {
		if (!accountId || !confirmed || !generalWords.trim()) return;
		setGeneralBusy(true);
		setGeneralError("");
		setGeneralSuccess(false);
		try {
			await client.productFeedback.submit({ generalWords, confirmGeneralWords: true }, { context: { accountId } });
			setGeneralSuccess(true);
			setGeneralWords("");
			setConfirmed(false);
		} catch {
			setGeneralError("通用词语反馈没有提交成功，内容已保留，请稍后重试。");
		} finally {
			setGeneralBusy(false);
		}
	};

	return (
		<section
			className="mt-6 rounded-lg border border-line bg-surface p-5 sm:p-6"
			aria-labelledby="product-feedback-title"
			data-lb-section="feedback-form"
		>
			<p className="text-sm font-semibold text-accent">自愿填写 · 可跳过</p>
			<h2 id="product-feedback-title" className="mt-1 text-lg font-semibold">
				帮助改进招聘启事解读
			</h2>
			<p className="mt-1 text-sm leading-6 text-ink-3">
				这份反馈只发送你在下方填写的内容，不会附带招聘原文、简历或经历。两部分可以分别提交。
			</p>
			{signedOut && <p className="mt-3 text-sm text-ink-2">登录后可以提交反馈。你也可以直接跳过。</p>}
			<div className="lb-feedback-panels mt-5 grid gap-5 lg:grid-cols-2">
				<div className="lb-feedback-panel rounded-md border border-line p-4" data-lb-section="usage-feedback">
					<h3 className="font-semibold">本次使用反馈</h3>
					<fieldset className="mt-3">
						<legend className="text-sm font-medium">这次解读你看得懂吗？（可选）</legend>
						<div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
							{levels.map(([value, label]) => (
								<label key={value} className="flex items-center gap-2 text-sm">
									<input
										type="radio"
										name="product-feedback-level"
										value={value}
										checked={level === value}
										disabled={signedOut || usageBusy}
										onChange={() => {
											setLevel(value);
											setUsageSuccess(false);
										}}
									/>
									{label}
								</label>
							))}
						</div>
					</fieldset>
					<fieldset className="mt-4">
						<legend className="text-sm font-medium">遇到哪些问题？（可多选）</legend>
						<div className="mt-2 grid gap-2 sm:grid-cols-2">
							{categories.map(([value, label]) => (
								<label key={value} className="flex items-start gap-2 text-sm">
									<input
										type="checkbox"
										checked={selectedCategories.includes(value)}
										disabled={signedOut || usageBusy}
										onChange={() => toggleCategory(value)}
									/>
									{label}
								</label>
							))}
						</div>
					</fieldset>
					<label className="mt-4 block text-sm font-medium" htmlFor="product-feedback-explanation">
						补充说明（可选）
					</label>
					<textarea
						id="product-feedback-explanation"
						maxLength={2000}
						value={explanation}
						disabled={signedOut || usageBusy}
						onChange={(event) => {
							setExplanation(event.target.value);
							setUsageSuccess(false);
						}}
						className={`${fieldClass} min-h-20`}
						placeholder="请只描述你希望改进的地方。"
					/>
					<p className="mt-1 text-end text-xs text-ink-3">{explanation.length}/2000</p>
					<button
						type="button"
						className={`${buttonClass} mt-3`}
						disabled={signedOut || usageBusy || (!level && !selectedCategories.length && !explanation.trim())}
						onClick={() => void submitUsage()}
					>
						{usageBusy ? "正在提交…" : "提交本次使用反馈"}
					</button>
					{usageError && (
						<p role="alert" className="mt-2 text-sm text-danger-text">
							{usageError}
						</p>
					)}
					{usageSuccess && (
						<p role="status" className="text-success-text mt-2 text-sm">
							本次使用反馈已保存，谢谢。
						</p>
					)}
				</div>
				<div className="lb-feedback-panel rounded-md border border-line p-4" data-lb-section="word-feedback">
					<h3 className="font-semibold">通用词语反馈</h3>
					<p className="mt-1 text-sm leading-6 text-ink-3">
						只反馈产品里的通用词语或界面文案。不要填写岗位、简历或个人经历内容。
					</p>
					<label className="mt-4 block text-sm font-medium" htmlFor="product-feedback-general-words">
						你想反馈的通用词语（可选）
					</label>
					<textarea
						id="product-feedback-general-words"
						maxLength={1000}
						value={generalWords}
						disabled={signedOut || generalBusy}
						onChange={(event) => {
							setGeneralWords(event.target.value);
							setConfirmed(false);
							setGeneralSuccess(false);
						}}
						className={`${fieldClass} min-h-20`}
						placeholder="例如：某个通用按钮名称不容易理解。"
					/>
					<p className="mt-1 text-end text-xs text-ink-3">{generalWords.length}/1000</p>
					<label className="mt-3 flex items-start gap-2 text-sm leading-6">
						<input
							type="checkbox"
							checked={confirmed}
							disabled={signedOut || generalBusy || !generalWords.trim()}
							onChange={(event) => setConfirmed(event.target.checked)}
						/>
						<span>我确认这段内容只涉及通用词语，不包含招聘原文、简历或经历；它将作为单独反馈发送。</span>
					</label>
					<button
						type="button"
						className={`${secondaryClass} mt-3`}
						disabled={signedOut || generalBusy || !confirmed || !generalWords.trim()}
						onClick={() => void submitGeneral()}
					>
						{generalBusy ? "正在提交…" : "单独提交通用词语反馈"}
					</button>
					{generalError && (
						<p role="alert" className="mt-2 text-sm text-danger-text">
							{generalError}
						</p>
					)}
					{generalSuccess && (
						<p role="status" className="text-success-text mt-2 text-sm">
							通用词语反馈已单独保存，谢谢。
						</p>
					)}
				</div>
			</div>
		</section>
	);
}
