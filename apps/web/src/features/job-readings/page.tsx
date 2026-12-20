import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import { jobReadings, JobReadingError, type Destination, type Profile, type Reading, type RecordItem } from "./client";
import { ReadingPaper } from "./reading-paper";
import { JadeMasthead } from "@/features/workbench/jade-masthead";
import { authClient } from "@/libs/auth/client";

const emptyProfile = { major: "", certificates: "", skills: "", experience: "" };
const presetSkills = [
	"Excel",
	"Word 文档",
	"PPT 汇报",
	"表格整理",
	"数据录入与核对",
	"财务软件",
	"ERP 系统",
	"商品上架",
	"网店运营",
	"客户沟通",
	"售后处理",
	"收银",
	"库存盘点",
	"直播",
	"短视频剪辑",
	"图文排版",
	"资料整理",
	"团队协作",
];
const sections = [
	["terms", "词句解释", "把不熟悉的表达说清楚"],
	["conditions", "条件对照", "看清明确的门槛"],
	["gaps", "差距与待核实", "结合你的自述逐项核对"],
	["preparation", "投递准备", "整理可以采取的下一步"],
	["risks", "风险提示", "留意原文中的限制和不确定处"],
] as const;
const fieldClass =
	"w-full rounded-md border border-line bg-surface px-3 py-2 text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const buttonClass =
	"rounded-md bg-accent px-5 py-3 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50";
const secondaryClass =
	"rounded-md border border-line px-4 py-2 text-sm font-medium hover:bg-sunken disabled:opacity-50";
type JobReadingsPageProps = {
	embedded?: boolean;
	initialView?: "home" | "input" | "records";
	initialReadingId?: string | undefined;
	backLabel?: string | undefined;
	onBackToHome?: (() => void) | undefined;
	onReadingSaved?: ((readingId: string) => void) | undefined;
};
type DestinationNoticeProps = { destination: Destination | null };
type JobReadingsContentProps = {
	signedIn: boolean;
	embedded: boolean;
	initialView: "home" | "input" | "records";
	initialReadingId?: string | undefined;
	backLabel?: string | undefined;
	onBackToHome?: (() => void) | undefined;
	onReadingSaved?: ((readingId: string) => void) | undefined;
};
const split = (value: string) =>
	value
		.split(/[,，、\n]/)
		.map((item) => item.trim())
		.filter(Boolean);

export function JobReadingsPage({
	embedded = false,
	initialView = "home",
	initialReadingId,
	backLabel,
	onBackToHome,
	onReadingSaved,
}: JobReadingsPageProps = {}) {
	const { data: session, isPending } = authClient.useSession();
	if (isPending) return <div className="p-8 text-ink-3">正在确认登录状态…</div>;
	return (
		<JobReadingsContent
			key={`${session?.user.id ?? "guest"}:${initialView}:${initialReadingId ?? "new"}`}
			signedIn={Boolean(session?.user.id)}
			embedded={embedded}
			initialView={initialView}
			initialReadingId={initialReadingId}
			backLabel={backLabel}
			onBackToHome={onBackToHome}
			onReadingSaved={onReadingSaved}
		/>
	);
}

function DestinationNotice({ destination }: DestinationNoticeProps) {
	if (!destination) return null;
	return (
		<p className="mt-2 text-sm text-ink-2">
			{destination.available ? (
				<Trans>将发送给：{destination.label}</Trans>
			) : (
				<Trans>当前 AI 服务不可用，本次只能提供有限结果。</Trans>
			)}
		</p>
	);
}

type JobReadingProgressProps = { current: 0 | 1 | 2 };

function JobReadingProgress({ current }: JobReadingProgressProps) {
	const steps = [t`提供招聘启事`, t`确认发送范围`, t`查看解读与追问`];
	return (
		<ol className="lb-reading-progress" aria-label={t`招聘启事解读步骤`} data-lb-section="reading-progress">
			{steps.map((step, index) => (
				<li key={step} aria-current={index === current ? "step" : undefined}>
					<span className="lb-reading-progress__number">0{index + 1}</span>
					<span>{step}</span>
					{index < steps.length - 1 && <span className="lb-reading-progress__line" aria-hidden="true" />}
				</li>
			))}
		</ol>
	);
}

function JobReadingsContent({
	signedIn,
	embedded,
	initialView,
	initialReadingId,
	backLabel,
	onBackToHome,
	onReadingSaved,
}: JobReadingsContentProps) {
	const [view, setView] = useState<"home" | "input" | "records">(initialView);
	const [posting, setPosting] = useState("");
	const [certificateChoice, setCertificateChoice] = useState<"" | "has" | "none" | "withhold">("");
	const [profile, setProfile] = useState(emptyProfile);
	const [otherSkills, setOtherSkills] = useState("");
	const [consent, setConsent] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const [destination, setDestination] = useState<Destination | null>(null);
	const [reading, setReading] = useState<Reading | null>(null);
	const [records, setRecords] = useState<RecordItem[] | null>(null);
	const [showTrash, setShowTrash] = useState(false);
	const [busy, setBusy] = useState(initialView === "records" || Boolean(initialReadingId));
	const [openingSavedReading, setOpeningSavedReading] = useState(Boolean(initialReadingId));
	const [savedReadingAttempt, setSavedReadingAttempt] = useState(0);
	const [recordsReturnView, setRecordsReturnView] = useState<"home" | "input" | "result" | "external">(
		initialView === "records" ? "external" : initialView,
	);
	const [error, setError] = useState("");
	const [question, setQuestion] = useState("");
	const [followUpError, setFollowUpError] = useState("");
	const [confirmFollowUp, setConfirmFollowUp] = useState(false);
	const [answer, setAnswer] = useState("");
	const [answerQuestion, setAnswerQuestion] = useState("");
	const answerRef = useRef<HTMLDivElement>(null);
	const followUpTriggerRef = useRef<HTMLButtonElement>(null);
	const analyzeTriggerRef = useRef<HTMLButtonElement>(null);
	const [copyText, setCopyText] = useState("");
	const [copyStatus, setCopyStatus] = useState("");
	const clearFollowUp = () => {
		setQuestion("");
		setFollowUpError("");
		setConfirmFollowUp(false);
		setAnswer("");
		setAnswerQuestion("");
		setDestination(null);
	};
	const backToHome = () => {
		if (onBackToHome) {
			onBackToHome();
			return;
		}
		setView("home");
	};
	const requestProfile: Profile = {
		major: profile.major,
		certificates:
			certificateChoice === "none"
				? ["暂无"]
				: certificateChoice === "withhold"
					? ["暂不提供"]
					: certificateChoice === "has"
						? split(profile.certificates)
						: [],
		skills: [...split(profile.skills), ...split(otherSkills)],
		experience: profile.experience,
	};
	const run = async (action: () => Promise<void>) => {
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "请求未完成，请稍后重试。");
			if (cause instanceof JobReadingError && cause.status === 409) {
				setConfirming(false);
				setConfirmFollowUp(false);
				setDestination(null);
				setConsent(false);
			}
		} finally {
			setBusy(false);
		}
	};
	const loadRecords = (trash: boolean, returnView: "home" | "input" | "result" | "external" = recordsReturnView) => {
		setRecords(null);
		setRecordsReturnView(returnView);
		setView("records");
		return run(async () => {
			const result = await jobReadings.list(trash);
			setRecords(result.items);
			setShowTrash(trash);
		});
	};
	useEffect(() => {
		if (initialReadingId) {
			let active = true;
			void jobReadings
				.get(initialReadingId)
				.then((result) => {
					if (active) {
						if (result.id !== initialReadingId) throw new Error(t`没有找到对应的解读记录，请返回列表重试。`);
						setReading({ ...result, saveStatus: "saved" });
						setError("");
					}
				})
				.catch((cause) => {
					if (active) setError(cause instanceof Error ? cause.message : "暂时无法打开这条已保存解读，请稍后重试。");
				})
				.finally(() => {
					if (active) {
						setOpeningSavedReading(false);
						setBusy(false);
					}
				});
			return () => {
				active = false;
			};
		}
		if (initialView !== "records") return;
		let active = true;
		void jobReadings
			.list(false)
			.then((result) => {
				if (active) {
					setRecords(result.items);
					setShowTrash(false);
				}
			})
			.catch((cause) => {
				if (active) setError(cause instanceof Error ? cause.message : "暂时无法读取已保存的解读，请重试。");
			})
			.finally(() => {
				if (active) setBusy(false);
			});
		return () => {
			active = false;
		};
	}, [initialView, initialReadingId, savedReadingAttempt]);
	const preview = (followUp: boolean) => {
		if (followUp) {
			setBusy(true);
			setFollowUpError("");
			setAnswer("");
			void (async () => {
				try {
					const next = await jobReadings.destination();
					setDestination(next);
					if (!next.available) {
						setFollowUpError("当前没有可用的 AI 服务。请先在账号设置中配置并启用 AI 服务后再试。");
						return;
					}
					setConfirmFollowUp(true);
				} catch (cause) {
					setFollowUpError(cause instanceof Error ? cause.message : "无法检查 AI 服务，请稍后重试。");
				} finally {
					setBusy(false);
				}
			})();
			return;
		}
		return run(async () => {
			const next = await jobReadings.destination();
			setDestination(next);
			setConsent(false);
			setConfirming(true);
		});
	};
	useEffect(() => {
		if (answer)
			answerRef.current?.scrollIntoView?.({
				behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
				block: "center",
			});
	}, [answer]);
	const sendFollowUp = () => {
		if (!reading?.id || !destination?.available) return;
		const readingId = reading.id;
		const destinationId = destination.destination;
		const sentQuestion = question;
		setBusy(true);
		setAnswer("");
		setFollowUpError("");
		void (async () => {
			try {
				const result = await jobReadings.followUp(readingId, sentQuestion, destinationId);
				setAnswerQuestion(sentQuestion);
				setAnswer(result.answer);
				setConfirmFollowUp(false);
			} catch (cause) {
				if (cause instanceof JobReadingError && cause.status === 409) {
					setDestination(null);
					setConfirmFollowUp(false);
					setFollowUpError("AI 服务配置已变化。请重新发送追问以检查新配置，再确认发送。");
				} else {
					setFollowUpError(cause instanceof Error ? cause.message : "追问未完成，请稍后重试。");
				}
			} finally {
				setBusy(false);
			}
		})();
	};
	const editReading = () => {
		if (!reading) return;
		setPosting(reading.posting ?? "");
		setProfile(
			reading.profile
				? {
						...reading.profile,
						certificates: reading.profile.certificates.join("、"),
						skills: reading.profile.skills.join("、"),
					}
				: emptyProfile,
		);
		setOtherSkills((reading.profile?.skills ?? []).filter((item) => !presetSkills.includes(item)).join("、"));
		setProfile((current) => ({
			...current,
			skills: (reading.profile?.skills ?? []).filter((item) => presetSkills.includes(item)).join("、"),
		}));
		setCertificateChoice(
			reading.profile?.certificates[0] === "暂无"
				? "none"
				: reading.profile?.certificates[0] === "暂不提供"
					? "withhold"
					: reading.profile?.certificates.length
						? "has"
						: "",
		);
		setView("input");
		setReading(null);
		clearFollowUp();
		setConsent(false);
		window.scrollTo({ top: 0, behavior: "auto" });
	};
	const paperRef = useRef<HTMLElement>(null);
	const interviewHref =
		reading?.saveStatus === "saved" && reading.id
			? `/dashboard/interview-prep?jobReadingId=${encodeURIComponent(reading.id)}`
			: null;
	return (
		<div
			className={`${embedded ? "min-h-full" : "min-h-screen"} bg-bg text-ink`}
			data-lb-page="job-reading"
			data-lb-view={records !== null || view === "records" ? "records" : reading ? "result" : view}
		>
			{!embedded && (
				<header className="border-b border-line bg-surface">
					<div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
						<a href="/" className="text-base font-semibold tracking-tight">
							求职工作台
						</a>
						<a
							href={signedIn ? "/dashboard" : "/auth/login?callbackURL=%2Fdashboard"}
							className="text-sm text-ink-2 hover:text-ink"
						>
							{signedIn ? "返回工作台" : "登录"}
						</a>
					</div>
				</header>
			)}
			<main
				className={`lb-page lb-page--job-reading mx-auto max-w-6xl px-5 ${embedded ? "py-8 max-sm:px-4" : "py-10 sm:py-16"}`}
				data-lb-slot="content"
			>
				{error && (view !== "input" || reading || records) && !(initialReadingId && !reading) && (
					<div
						role="alert"
						className="mb-6 rounded-md border border-danger bg-danger-soft p-4 text-sm text-danger-text"
					>
						{error}
					</div>
				)}
				{openingSavedReading ? (
					<section className="rounded-lg border border-line bg-surface p-8 text-ink-3">
						<p role="status">正在打开已保存的解读…</p>
					</section>
				) : initialReadingId && error && !reading ? (
					<section className="grid justify-items-start gap-4 rounded-lg border border-line bg-surface p-8">
						<p role="alert" className="text-danger-text">
							{error}
						</p>
						<button
							type="button"
							className={secondaryClass}
							onClick={() => {
								setError("");
								setOpeningSavedReading(true);
								setSavedReadingAttempt((attempt) => attempt + 1);
							}}
						>
							重试
						</button>
						<button type="button" className={secondaryClass} onClick={backToHome}>
							返回我的
						</button>
					</section>
				) : records !== null || view === "records" ? (
					<section data-lb-section="saved-records">
						<div className="mb-8 flex flex-wrap items-end justify-between gap-4" data-lb-section="records-intro">
							<div>
								<p className="mb-2 text-sm font-semibold text-accent">个人空间</p>
								<h1 className="text-3xl font-semibold">{showTrash ? "回收站" : "我的记录"}</h1>
								<p className="mt-2 text-ink-3">回看保存的解读，或管理不再需要的记录。</p>
							</div>
							<div className="flex gap-2">
								<button
									type="button"
									disabled={busy}
									className={secondaryClass}
									onClick={() => void loadRecords(!showTrash)}
								>
									{showTrash ? "返回记录" : "回收站"}
								</button>
								<button
									type="button"
									className={secondaryClass}
									disabled={busy}
									onClick={() => {
										setRecords(null);
										setShowTrash(false);
										if (recordsReturnView === "external") {
											if (onBackToHome) onBackToHome();
											else setView("home");
										} else if (recordsReturnView === "result") {
											setView("input");
										} else {
											setView(recordsReturnView);
										}
									}}
								>
									{recordsReturnView === "external"
										? "返回我的"
										: recordsReturnView === "input"
											? "返回解读"
											: recordsReturnView === "result"
												? "返回解读结果"
												: "返回工作台"}
								</button>
							</div>
						</div>
						{records === null ? (
							<div className="rounded-lg border border-line bg-surface p-8 text-ink-3">
								{busy ? (
									<p role="status">正在读取已保存的解读…</p>
								) : (
									<div className="grid gap-4">
										<p role="status">暂时无法读取记录。请检查网络后重试。</p>
										<button
											type="button"
											className={secondaryClass}
											onClick={() => void loadRecords(false, recordsReturnView)}
										>
											重试读取
										</button>
									</div>
								)}
							</div>
						) : records.length === 0 ? (
							<div className="rounded-lg border border-line bg-surface p-8 text-ink-3">
								<p>{showTrash ? "回收站是空的。" : "还没有保存的解读记录。"}</p>
								{!showTrash && (
									<button
										type="button"
										className={`${buttonClass} mt-5`}
										onClick={() => {
											setRecords(null);
											setView("input");
										}}
									>
										开始解读
									</button>
								)}
							</div>
						) : (
							<div className="space-y-3">
								{records.map((item) => (
									<article
										key={item.id}
										className="lb-reading-record flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface p-5"
										data-lb-section="record-card"
									>
										<div className="min-w-0">
											<p className="line-clamp-2 font-medium">{item.posting || "招聘启事"}</p>
											<p className="mt-2 text-xs text-ink-3">
												{item.createdAt ? new Date(item.createdAt).toLocaleString() : ""} ·{" "}
												{item.status === "limited" ? "信息有限" : "已完成"}
											</p>
										</div>
										<div className="flex gap-2">
											{showTrash ? (
												<>
													<button
														type="button"
														disabled={busy}
														className={secondaryClass}
														onClick={() =>
															void run(async () => {
																await jobReadings.restore(item.id);
																setRecords((current) => current?.filter((record) => record.id !== item.id) ?? null);
															})
														}
													>
														恢复
													</button>
													<button
														type="button"
														disabled={busy}
														className={secondaryClass}
														onClick={() => {
															if (window.confirm("永久删除这条记录？此操作无法撤销。"))
																void run(async () => {
																	await jobReadings.remove(item.id);
																	setRecords((current) => current?.filter((record) => record.id !== item.id) ?? null);
																});
														}}
													>
														永久删除
													</button>
												</>
											) : (
												<>
													<button
														type="button"
														disabled={busy}
														className={secondaryClass}
														onClick={() =>
															void run(async () => {
																const next = await jobReadings.get(item.id);
																if (next.id !== item.id) throw new Error(t`没有找到对应的解读记录，请返回列表重试。`);
																clearFollowUp();
																setReading({ ...next, saveStatus: "saved" });
																setRecords(null);
																setView("input");
															})
														}
													>
														查看
													</button>
													<button
														type="button"
														disabled={busy}
														className={secondaryClass}
														onClick={() =>
															void run(async () => {
																await jobReadings.trash(item.id);
																setRecords((current) => current?.filter((record) => record.id !== item.id) ?? null);
															})
														}
													>
														移入回收站
													</button>
												</>
											)}
										</div>
									</article>
								))}
							</div>
						)}
					</section>
				) : reading ? (
					<section>
						{onBackToHome && (
							<button type="button" disabled={busy} className="jade-text-action" onClick={backToHome}>
								<span aria-hidden="true">←</span>
								{backLabel ?? t`返回工作台`}
							</button>
						)}
						<div className="jade-lesson-heading" data-lb-section="reading-heading">
							<div>
								<h1>{reading.application?.role || t`解读结果`}</h1>
								{reading.application?.company && <p>{reading.application.company}</p>}
								{reading.status === "limited" && (
									<p>
										<Trans>部分内容暂时无法解读，请结合原文继续核对。</Trans>
									</p>
								)}
								<p className="mt-2 text-sm text-ink-3">
									{reading.saveStatus === "saved"
										? "已保存到我的记录"
										: "记录未保存。仅可在当前服务实例和短时间内重试，否则请复制输入后重新解读。"}
								</p>
								{reading.retryToken && reading.saveStatus === "failed" && (
									<button
										type="button"
										className={`${secondaryClass} mt-2`}
										disabled={busy}
										onClick={() =>
											void run(async () => {
												if (!reading.retryToken) return;
												const { id } = await jobReadings.retrySave(reading.retryToken);
												setReading({ ...reading, id, saveStatus: "saved", retryToken: undefined });
												onReadingSaved?.(id);
											})
										}
									>
										重试保存
									</button>
								)}
							</div>
							<div className="flex flex-wrap gap-2">
								<button type="button" disabled={busy} className="jade-action jade-secondary" onClick={editReading}>
									<Trans>恢复输入并编辑</Trans>
								</button>
								{interviewHref && (
									<a href={interviewHref} className="jade-action">
										<Trans>用这个岗位准备面试</Trans>
										<span aria-hidden="true">→</span>
									</a>
								)}
							</div>
						</div>
						{!initialReadingId && <JobReadingProgress current={2} />}
						<div className="jade-copy-tools">
							<button
								type="button"
								className={secondaryClass}
								onClick={() =>
									void (async () => {
										const text = sections
											.map(
												([key, title]) =>
													`${title}\n${reading.blocks[key].map((item) => [item.title, item.state, item.detail, item.quote ? `原文：${item.quote}` : "", item.source ? `来源：${item.source}` : ""].filter(Boolean).join("\n")).join("\n\n") || "暂无可展示内容"}`,
											)
											.join("\n\n");
										try {
											await navigator.clipboard.writeText(text);
											setCopyText("");
											setCopyStatus("已复制结果。");
										} catch {
											setCopyText(text);
											setCopyStatus("无法自动复制，请手动选择下方文字复制。");
										}
									})()
								}
							>
								复制结果
							</button>
							{reading.saveStatus === "failed" && (
								<>
									<button
										type="button"
										className={`${secondaryClass} ms-2`}
										onClick={() =>
											void (async () => {
												const result = sections
													.map(
														([key, title]) =>
															`${title}\n${reading.blocks[key].map((item) => [item.title, item.state, item.detail, item.quote ? `原文：${item.quote}` : "", item.source ? `来源：${item.source}` : ""].filter(Boolean).join("\n")).join("\n\n") || "暂无可展示内容"}`,
													)
													.join("\n\n");
												const text = `招聘启事\n${reading.posting ?? ""}\n\n自述\n专业：${reading.profile?.major ?? ""}\n证书：${reading.profile?.certificates.join("、") ?? ""}\n技能：${reading.profile?.skills.join("、") ?? ""}\n经历：${reading.profile?.experience ?? ""}\n\n解读结果\n${result}`;
												try {
													await navigator.clipboard.writeText(text);
													setCopyText("");
													setCopyStatus("已复制全部输入和结果。");
												} catch {
													setCopyText(text);
													setCopyStatus("无法自动复制，请手动选择下方文字复制。");
												}
											})()
										}
									>
										复制全部输入和结果
									</button>
									<p className="mt-2 text-sm text-ink-3">复制内容包含个人自述，请留意粘贴位置。</p>
								</>
							)}
							{copyStatus && (
								<p role="status" className="mt-2 text-sm">
									{copyStatus}
								</p>
							)}
							{copyText && (
								<textarea
									aria-label="手动复制解读结果"
									readOnly
									value={copyText}
									className={`${fieldClass} mt-2 min-h-40`}
									onFocus={(event) => event.currentTarget.select()}
								/>
							)}
						</div>
						<div className={reading.posting ? "jade-reader jade-live" : "jade-live"}>
							<div className="lb-reading-followup jade-card jade-answers" data-lb-section="followup">
								<div className="jade-title-row">
									<h2 className="text-lg font-semibold">
										<Trans>围绕当前招聘启事提问</Trans>
									</h2>
									{reading.posting && (
										<button
											type="button"
											className="jade-text-action jade-jump-source"
											onClick={() => paperRef.current?.focus()}
										>
											<Trans>对照招聘原文</Trans>
										</button>
									)}
								</div>
								<p className="mt-1 text-sm text-ink-3">
									<Trans>可以询问其中的条件、词句或安排。</Trans>
								</p>
								<textarea
									aria-label={t`追问内容`}
									name="job-question"
									autoComplete="off"
									className={`${fieldClass} mt-4 min-h-24`}
									value={question}
									onChange={(event) => {
										setQuestion(event.target.value);
										setFollowUpError("");
										setAnswer("");
										setAnswerQuestion("");
									}}
									placeholder={t`例如：这项条件应该如何确认？`}
								/>
								<button
									type="button"
									className={`${buttonClass} mt-3`}
									ref={followUpTriggerRef}
									disabled={busy || !question.trim() || !reading.id}
									onClick={() => void preview(true)}
								>
									{busy ? <Trans>正在检查 AI 服务…</Trans> : <Trans>发送追问</Trans>}
								</button>
								{!reading.id && (
									<p className="mt-2 text-sm text-ink-3">
										<Trans>记录保存后可继续追问。</Trans>
									</p>
								)}
								{busy && (
									<p role="status" aria-live="polite" className="mt-2 text-sm text-ink-3">
										<Trans>正在检查可用 AI 服务，请稍候…</Trans>
									</p>
								)}
								{followUpError && (
									<p role="alert" className="mt-3 text-sm text-danger-text">
										{followUpError}
									</p>
								)}
								{answer && (
									<div
										ref={answerRef}
										role="status"
										aria-live="polite"
										className="mt-4 scroll-mt-24 rounded-md border border-accent/40 bg-sunken p-4"
									>
										<p className="text-xs font-semibold text-ink-3">
											<Trans>追问：{answerQuestion}</Trans>
										</p>
										<p className="mt-2 leading-7 whitespace-pre-wrap">{answer}</p>
									</div>
								)}
							</div>
							{reading.posting && (
								<ReadingPaper
									paperRef={paperRef}
									key={reading.id ?? reading.posting}
									posting={reading.posting}
									blocks={reading.blocks}
									application={reading.application}
								/>
							)}
						</div>
						<div className="lb-reading-result-grid jade-blocks" data-lb-section="result-blocks">
							{sections.map(([key, title, description], index) => (
								<details key={`${reading.id}:${key}`} className="jade-block" open={index === 0}>
									<summary>
										<h2 aria-label={title} className="jade-summary">
											<span className="font-mono text-sm text-accent">0{index + 1}</span>
											<span className="font-semibold">{title}</span>
											<span className="jade-summary-hint">{description}</span>
										</h2>
									</summary>
									<div className="jade-block-notes">
										{reading.blocks[key]?.length ? (
											<div className="space-y-4">
												{reading.blocks[key].map((item, i) => (
													<div key={`${item.title}-${i}`}>
														<h3 className="font-medium">
															{item.title}
															{item.state && <span className="ms-2 text-xs text-accent">{item.state}</span>}
														</h3>
														<p className="mt-1 text-sm leading-6 whitespace-pre-wrap text-ink-2">{item.detail}</p>
														{item.quote && (
															<p className="mt-2 border-s-2 border-line ps-3 text-xs leading-5 text-ink-3">
																原文：{item.quote}
															</p>
														)}
														{item.source && <p className="mt-1 text-xs text-ink-3">来源：{item.source}</p>}
													</div>
												))}
											</div>
										) : (
											<p className="text-sm text-ink-3">暂无可展示内容；这不代表没有相关要求或风险。</p>
										)}
									</div>
								</details>
							))}
						</div>
						<section
							className="lb-reading-next mt-6 rounded-lg border border-line bg-surface p-6"
							data-lb-section="next-steps"
						>
							<h2 className="text-lg font-semibold">接下来可以做</h2>
							<p className="mt-1 text-sm text-ink-2">这份解读已保存后，可以继续准备面试、制作简历或记录求职进度。</p>
							<div className="mt-4 flex flex-wrap gap-3">
								<button
									type="button"
									className={secondaryClass}
									disabled={busy}
									onClick={() => void loadRecords(false, "result")}
								>
									我的记录
								</button>
								<a className={secondaryClass} href={interviewHref ?? "/dashboard/interview-prep"}>
									准备面试
								</a>
								<a className={secondaryClass} href="/dashboard/resumes/">
									制作简历
								</a>
								<a className={secondaryClass} href="/dashboard/applications?view=board">
									查看求职看板
								</a>
								<a className={secondaryClass} href="/dashboard/product-feedback">
									提交反馈
								</a>
							</div>
						</section>
						<Dialog
							open={confirmFollowUp}
							onOpenChange={(open) => {
								if (!open && !busy) setConfirmFollowUp(false);
							}}
						>
							{confirmFollowUp && (
								<DialogContent
									className="sm:max-w-2xl"
									closeLabel={t`关闭`}
									finalFocus={() => followUpTriggerRef.current}
								>
									<DialogHeader>
										<DialogTitle>
											<Trans>确认追问内容</Trans>
										</DialogTitle>
										<DialogDescription>
											<Trans>本次追问将使用以下启事、自述和问题；启事原文和自述已保存为记录。</Trans>
										</DialogDescription>
									</DialogHeader>
									<DestinationNotice destination={destination} />
									<div className="mt-1 grid gap-4 rounded-md bg-sunken p-4 text-sm">
										{[
											{ label: <Trans>招聘启事</Trans>, value: reading.posting ?? "" },
											{ label: <Trans>专业</Trans>, value: reading.profile?.major ?? "" },
											{ label: <Trans>证书</Trans>, value: reading.profile?.certificates.join("、") ?? "" },
											{ label: <Trans>技能</Trans>, value: reading.profile?.skills.join("、") ?? "" },
											{ label: <Trans>经历</Trans>, value: reading.profile?.experience ?? "" },
											{ label: <Trans>问题</Trans>, value: question },
										].map(({ label, value }, index) => (
											<div key={index}>
												<h3 className="font-semibold">{label}</h3>
												<p className="mt-1 break-words whitespace-pre-wrap">{value || <Trans>未填写</Trans>}</p>
											</div>
										))}
									</div>
									<DialogFooter>
										<Button variant="secondary" disabled={busy} onClick={() => setConfirmFollowUp(false)}>
											<Trans>返回修改</Trans>
										</Button>
										<Button disabled={busy || !destination} onClick={sendFollowUp}>
											{busy ? <Trans>正在发送…</Trans> : <Trans>确认发送</Trans>}
										</Button>
									</DialogFooter>
									{busy && (
										<p role="status" aria-live="polite" className="text-sm text-ink-3">
											<Trans>正在根据招聘原文查找依据，请稍候…</Trans>
										</p>
									)}
									{followUpError && (
										<p role="alert" className="text-sm text-danger-text">
											{followUpError}
										</p>
									)}
								</DialogContent>
							)}
						</Dialog>
					</section>
				) : view === "home" ? (
					<section>
						<div className="mb-10 max-w-3xl" data-lb-section="start-intro">
							<p className="mb-4 text-sm font-semibold tracking-widest text-accent">让求职信息更容易理解</p>
							<h1 className="text-4xl leading-tight font-semibold sm:text-5xl">
								读懂招聘启事，
								<br />
								再决定下一步。
							</h1>
							<p className="mt-5 max-w-2xl text-base leading-7 text-ink-2">
								从招聘原文出发，梳理条件、待核实的问题和准备方向。
							</p>
						</div>
						<div className="lb-job-reading-start-grid grid gap-5 md:grid-cols-2" data-lb-section="start-options">
							<button
								type="button"
								className="lb-job-reading-start-card rounded-lg border border-line bg-surface p-8 text-left hover:border-accent"
								disabled={busy}
								onClick={() => setView("input")}
							>
								<span className="text-sm font-semibold text-accent">01 / 招聘启事</span>
								<h2 className="mt-4 text-2xl font-semibold">读懂启事 →</h2>
								<p className="mt-3 leading-7 text-ink-2">粘贴招聘信息，结合你的自述查看解读。</p>
							</button>
							<a
								href="/dashboard/resumes/"
								onClick={(event) => {
									if (busy) event.preventDefault();
								}}
								aria-disabled={busy}
								className="lb-job-reading-start-card rounded-lg border border-line bg-surface p-8 hover:border-accent"
							>
								<span className="text-sm font-semibold text-accent">02 / 简历</span>
								<h2 className="mt-4 text-2xl font-semibold">制作简历 →</h2>
								<p className="mt-3 leading-7 text-ink-2">进入简历工作区，整理和编辑你的简历。</p>
							</a>
							<a
								href="/dashboard/profile-insights"
								onClick={(event) => {
									if (busy) event.preventDefault();
								}}
								aria-disabled={busy}
								className="lb-job-reading-start-card rounded-lg border border-line bg-surface p-8 hover:border-accent"
							>
								<span className="text-sm font-semibold text-accent">03 / 经历与优势</span>
								<h2 className="mt-4 text-2xl font-semibold">整理个人经历 →</h2>
								<p className="mt-3 leading-7 text-ink-2">记录真实经历，选择事实整理个人优势。</p>
							</a>
							<a
								href="/dashboard/applications"
								onClick={(event) => {
									if (busy) event.preventDefault();
								}}
								aria-disabled={busy}
								className="lb-job-reading-start-card rounded-lg border border-line bg-surface p-8 hover:border-accent"
							>
								<span className="text-sm font-semibold text-accent">04 / 求职记录</span>
								<h2 className="mt-4 text-2xl font-semibold">查看求职看板 →</h2>
								<p className="mt-3 leading-7 text-ink-2">整理岗位进度和下一步事项。</p>
							</a>
						</div>
						<button
							type="button"
							className={`${secondaryClass} mt-6`}
							disabled={busy}
							onClick={() => void loadRecords(false, "home")}
						>
							我的记录
						</button>
					</section>
				) : (
					<section>
						<div className="jade-form-links mb-4 flex flex-wrap items-center justify-between gap-3">
							<button
								type="button"
								className={`${secondaryClass} jade-input-back`}
								disabled={busy}
								onClick={backToHome}
							>
								← {onBackToHome ? "返回工作台" : "返回首页"}
							</button>
							<button
								type="button"
								className={secondaryClass}
								disabled={busy}
								onClick={() => void loadRecords(false, "input")}
							>
								查看已保存解读
							</button>
						</div>
						<JadeMasthead
							tool="reading"
							title={<Trans>招聘启事解读</Trans>}
							description={<Trans>粘贴招聘原文，分清必备条件和加分项。补充你的经历，看看哪些要求已经满足。</Trans>}
						/>
						<JobReadingProgress current={confirming ? 1 : 0} />
						<div className="lb-job-reading-form-grid" data-lb-section="input-layout">
							<section
								className="lb-job-posting rounded-lg border border-line bg-surface p-6 sm:p-8"
								aria-labelledby="posting-label"
								data-lb-section="posting"
							>
								<label id="posting-label" htmlFor="posting" className="text-lg font-semibold">
									招聘启事原文 <span className="text-danger">*</span>
								</label>
								<p className="mt-1 text-sm text-ink-3">
									请粘贴完整文本，包括岗位职责、条件和报名说明。输入框可上下、左右调整大小。
								</p>
								<textarea
									id="posting"
									className={`${fieldClass} lb-job-reading-posting-textarea mt-4 min-h-80 max-w-full resize leading-7`}
									value={posting}
									maxLength={8000}
									onChange={(event) => setPosting(event.target.value)}
									placeholder="在这里粘贴招聘启事……"
								/>
								<div className="mt-2 text-right text-xs text-ink-3">{posting.length} / 8000 字</div>
								<button
									type="button"
									className="mt-3 text-sm text-accent underline disabled:no-underline disabled:opacity-50"
									disabled={!!posting.trim() || busy}
									onClick={() =>
										setPosting(
											"【虚构演示样例】星河商贸招聘电商运营助理。工作内容：协助整理商品数据，回复客户咨询。条件：大专及以上学历，会使用Excel，有直播经验者优先。薪资面议。工作地点：示例市。请向招聘方核实具体安排。",
										)
									}
								>
									<Trans>填入虚构演示样例</Trans>
								</button>
							</section>
							<section
								className="lb-job-profile rounded-lg border border-line bg-surface p-6 sm:p-8"
								aria-labelledby="profile-label"
								data-lb-section="optional-profile"
							>
								<h2 id="profile-label" className="text-lg font-semibold">
									关于你 <span className="text-sm font-normal text-ink-3">（均为选填）</span>
								</h2>
								<p className="mt-1 text-sm leading-6 text-ink-3">只填写愿意用于本次解读的信息；不填写也可以继续。</p>
								<div className="mt-5 space-y-5">
									<label className="block text-sm font-medium">
										专业
										<input
											className={`${fieldClass} mt-2 font-normal`}
											value={profile.major}
											onChange={(event) => setProfile({ ...profile, major: event.target.value })}
											placeholder="例如：计算机科学"
										/>
									</label>
									<fieldset>
										<legend className="text-sm font-medium">证书</legend>
										<div className="mt-2 flex flex-wrap gap-4 text-sm">
											{(
												[
													["has", "有"],
													["none", "没有"],
													["withhold", "暂不提供"],
												] as const
											).map(([value, label]) => (
												<label key={value} className="flex items-center gap-1">
													<input
														type="radio"
														name="certificate"
														checked={certificateChoice === value}
														onChange={() => setCertificateChoice(value)}
													/>
													{label}
												</label>
											))}
										</div>
										{certificateChoice === "has" && (
											<input
												aria-label="证书名称"
												className={`${fieldClass} mt-2`}
												value={profile.certificates}
												onChange={(event) => setProfile({ ...profile, certificates: event.target.value })}
												placeholder="证书名称，多个用顿号分隔"
											/>
										)}
									</fieldset>
									<fieldset>
										<legend className="text-sm font-medium">技能（可多选）</legend>
										<p className="mt-1 text-sm text-ink-3">点选符合你的技能；没有合适选项，可以在下方补充。</p>
										<div className="mt-3 flex flex-wrap gap-2 text-sm">
											{presetSkills.map((skill) => (
												<label
													key={skill}
													className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line px-3 py-2 hover:bg-sunken"
												>
													<input
														type="checkbox"
														className="size-4 accent-accent"
														checked={split(profile.skills).includes(skill)}
														onChange={(event) => {
															const current = split(profile.skills).filter((item) => item !== skill);
															setProfile({
																...profile,
																skills: (event.target.checked ? [...current, skill] : current).join("、"),
															});
														}}
													/>
													{skill}
												</label>
											))}
										</div>
										<label className="mt-2 block text-sm">
											其他技能
											<input
												className={`${fieldClass} mt-1`}
												value={otherSkills}
												onChange={(event) => setOtherSkills(event.target.value)}
												placeholder="例如：熟悉某个系统、会用收银设备；多个用顿号分隔"
											/>
										</label>
									</fieldset>
									<div>
										<label htmlFor="experience" className="text-sm font-medium">
											经历补充（选填）
										</label>
										<p id="experience-help" className="mt-1 text-sm leading-6 text-ink-3">
											不用按固定格式写。可以想想：当时要做什么？用了哪些工具或资料？你做了哪些事？最后有什么结果或收获？
										</p>
										<p className="mt-2 rounded-md bg-sunken p-3 text-sm leading-6 text-ink-2">
											示例：在门店实习时，我协助整理商品信息，用表格核对价格和库存，发现重复记录后提醒同事复核。
										</p>
										<textarea
											id="experience"
											aria-describedby="experience-help"
											rows={6}
											maxLength={1000}
											className={`${fieldClass} mt-3 min-h-40 resize-y font-normal`}
											value={profile.experience}
											onChange={(event) => setProfile({ ...profile, experience: event.target.value })}
											placeholder="例如：我负责了什么，使用了什么工具，做了哪些具体工作，结果如何？"
										/>
										<div className="mt-1 text-right text-xs text-ink-3">{profile.experience.length} / 1000 字</div>
									</div>
								</div>
							</section>
							<div className="lb-job-reading-form-actions flex flex-wrap items-center gap-4">
								<button
									type="button"
									className={buttonClass}
									ref={analyzeTriggerRef}
									disabled={!posting.trim() || busy}
									onClick={() => void preview(false)}
								>
									确认内容并解读 →
								</button>
								<p className="text-sm text-ink-3">
									<Trans>提交前可查看实际发送的内容。</Trans>
								</p>
								{error && view === "input" && (
									<p role="alert" className="w-full text-sm text-danger-text">
										{error}
									</p>
								)}
							</div>
						</div>
						<Dialog
							open={confirming}
							onOpenChange={(open) => {
								if (!open && !busy) setConfirming(false);
							}}
						>
							{confirming && (
								<DialogContent
									className="sm:max-w-2xl"
									closeLabel={t`关闭`}
									finalFocus={() => analyzeTriggerRef.current}
								>
									<DialogHeader>
										<DialogTitle>
											<Trans>确认本次发送的内容</Trans>
										</DialogTitle>
										<DialogDescription>
											<Trans>
												以下启事和自述用于生成解读，原文及自述会尝试保存为记录。请确认其中没有不愿分享的信息。
											</Trans>
										</DialogDescription>
									</DialogHeader>
									<DestinationNotice destination={destination} />
									<div className="mt-1 grid gap-4 rounded-md bg-sunken p-4 text-sm">
										{[
											{ label: <Trans>招聘启事</Trans>, value: posting },
											{ label: <Trans>专业</Trans>, value: requestProfile.major },
											{ label: <Trans>证书</Trans>, value: requestProfile.certificates.join("、") },
											{ label: <Trans>技能</Trans>, value: requestProfile.skills.join("、") },
											{ label: <Trans>经历</Trans>, value: requestProfile.experience },
										].map(({ label, value }, index) => (
											<div key={index}>
												<h3 className="font-semibold">{label}</h3>
												<p className="mt-1 break-words whitespace-pre-wrap">{value || <Trans>未填写</Trans>}</p>
											</div>
										))}
									</div>
									<label className="mt-1 flex items-start gap-2 text-sm">
										<input
											type="checkbox"
											checked={consent}
											onChange={(event) => setConsent(event.target.checked)}
											className="mt-1"
										/>
										<Trans>我已确认上述内容，同意发送并生成解读。</Trans>
									</label>
									<DialogFooter>
										<Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
											<Trans>返回修改</Trans>
										</Button>
										<Button
											disabled={!consent || busy || !destination}
											onClick={() =>
												void run(async () => {
													if (!destination) return;
													const result = await jobReadings.analyze(posting, requestProfile, destination.destination);
													clearFollowUp();
													const full = result.id ? await jobReadings.get(result.id) : result;
													setReading({ ...full, posting, profile: requestProfile });
													setConfirming(false);
													if (full.id && full.saveStatus === "saved") onReadingSaved?.(full.id);
												})
											}
										>
											{busy ? <Trans>正在解读…</Trans> : <Trans>确认发送</Trans>}
										</Button>
									</DialogFooter>
									{error && (
										<p role="alert" className="text-sm text-danger-text">
											{error}
										</p>
									)}
								</DialogContent>
							)}
						</Dialog>
					</section>
				)}
			</main>
			{!embedded && (
				<footer className="mx-auto max-w-6xl px-5 pb-10 text-xs text-ink-3">
					解读仅供参考，具体要求请以招聘方发布的信息为准。
				</footer>
			)}
		</div>
	);
}
