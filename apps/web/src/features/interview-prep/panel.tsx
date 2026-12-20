import type { Profile } from "@/features/job-readings/client";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState } from "react";
import { InterviewPractice } from "./practice";
import { client } from "@/libs/orpc/client";

type InterviewPrepPanelProps = {
	accountId: string | null;
	jobReadingId: string | null;
	posting: string;
	profile: Profile | null;
	initialPrepId?: string | undefined;
};
type Fact = { id: string; text: string; source: "自述" | "补充" };
type Snapshot = {
	identity: string;
	jobReadingId: string;
	posting: string;
	selectedFacts: { id: string; text: string }[];
	destination: Awaited<ReturnType<typeof client.interviewPrep.destination>>;
};

const primary =
	"rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50";
const secondary =
	"rounded-md border border-line px-3.5 py-2 text-sm font-medium hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50";

function getSafeError(cause: unknown) {
	const code = cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "";
	if (code === "CONFLICT") return "AI 服务配置或岗位记录已变化。当前资料未完成发送，请重新检查服务并再次预览。";
	if (code === "NOT_FOUND") return "这条岗位记录已不可用，未生成面试题。";
	if (code === "BAD_GATEWAY") return "模型返回内容无法依据岗位原文核实，未保存面试题。请修改所选事实后重试。";
	if (code === "PRECONDITION_FAILED") return "当前 AI 服务暂不可用，请检查账号设置后重试。";
	return "面试题没有生成。你选的事实仍保留，可以检查后重试。";
}

function profileFacts(profile: Profile | null): Fact[] {
	if (!profile) return [];
	const facts: Fact[] = [];
	if (profile.major.trim()) facts.push({ id: "profile:major", text: `专业：${profile.major.trim()}`, source: "自述" });
	profile.certificates.forEach((text, index) => {
		if (text.trim()) facts.push({ id: `profile:certificate:${index}`, text: `证书：${text.trim()}`, source: "自述" });
	});
	profile.skills.forEach((text, index) => {
		if (text.trim()) facts.push({ id: `profile:skill:${index}`, text: `技能：${text.trim()}`, source: "自述" });
	});
	if (profile.experience.trim())
		facts.push({ id: "profile:experience", text: `经历：${profile.experience.trim()}`, source: "自述" });
	return facts;
}

/** Simulated interview practice bound to one saved job reading and one account. */
export function InterviewPrepPanel({
	accountId,
	jobReadingId,
	posting,
	profile,
	initialPrepId,
}: InterviewPrepPanelProps) {
	const identity = `${accountId ?? "guest"}:${jobReadingId ?? "unsaved"}`;
	const [configuring, setConfiguring] = useState(false);
	const [destination, setDestination] = useState<Snapshot["destination"] | null>(null);
	const [destinationBusy, setDestinationBusy] = useState(false);
	const [destinationError, setDestinationError] = useState("");
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [supplementDraft, setSupplementDraft] = useState("");
	const [supplementalFacts, setSupplementalFacts] = useState<Fact[]>([]);
	const [confirming, setConfirming] = useState(false);
	const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [activeId, setActiveId] = useState<string | null>(null);
	const [latest, setLatest] = useState<Awaited<ReturnType<typeof client.interviewPrep.generate>> | null>(null);
	const [savedHistory, setSavedHistory] = useState<Awaited<ReturnType<typeof client.interviewPrep.list>>>([]);
	const [historyBusy, setHistoryBusy] = useState(Boolean(accountId && jobReadingId));
	const [historyError, setHistoryError] = useState(false);
	const [historyAttempt, setHistoryAttempt] = useState(0);
	const nextFactId = useRef(0);
	const mounted = useRef(true);
	const currentIdentity = useRef(identity);
	const existingFacts = useMemo(() => profileFacts(profile), [profile]);
	const candidates = useMemo(() => [...existingFacts, ...supplementalFacts], [existingFacts, supplementalFacts]);
	const selectedFacts = useMemo(
		() => candidates.filter((fact) => selectedIds.includes(fact.id)).map(({ id, text }) => ({ id, text })),
		[candidates, selectedIds],
	);
	const selectedId = activeId ?? initialPrepId ?? savedHistory[0]?.id;
	const currentPrep =
		savedHistory.find((item) => item.id === selectedId) ?? (latest?.id === selectedId ? latest : null);
	const historyOnly = !configuring && (Boolean(initialPrepId) || !!currentPrep || historyError);
	const opened = historyOnly || configuring;

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	useEffect(() => {
		currentIdentity.current = identity;
	}, [identity]);

	useEffect(() => {
		// Loading this account's own saved questions never checks a model or sends a posting.
		if (!accountId || !jobReadingId) return;
		let current = true;
		void client.interviewPrep
			.list({ jobReadingId }, { context: { accountId } })
			.then((items) => {
				if (!current) return;
				const owned = items.filter((item) => item.jobReadingId === jobReadingId);
				setSavedHistory((previous) => [
					...previous.filter((item) => !owned.some((other) => other.id === item.id)),
					...owned,
				]);
				if (initialPrepId && !owned.some((item) => item.id === initialPrepId))
					setError(t`这套面试准备记录当前不可用，请从“我的”重新选择。`);
			})
			.catch(() => {
				if (current) setHistoryError(true);
			})
			.finally(() => {
				if (current) setHistoryBusy(false);
			});
		return () => {
			current = false;
		};
	}, [accountId, jobReadingId, initialPrepId, historyAttempt]);

	const refreshDestination = async () => {
		if (!accountId) {
			setDestinationError("请先登录，再使用面试准备功能。");
			return;
		}
		setDestinationBusy(true);
		setDestinationError("");
		try {
			const next = await client.interviewPrep.destination({}, { context: { accountId } });
			if (!mounted.current) return;
			setDestination(next);
			if (!next.available)
				setDestinationError("当前账号没有可用的 AI 服务。请先在账号设置中配置并启用服务；尚未发送岗位或自述。");
		} catch {
			if (mounted.current) setDestinationError("暂时无法读取 AI 服务信息。尚未发送岗位或自述，请稍后重试。");
		} finally {
			if (mounted.current) setDestinationBusy(false);
		}
	};

	const openPanel = () => {
		setConfiguring(true);
		if (!destination && !destinationBusy) void refreshDestination();
	};

	const addSupplement = () => {
		const text = supplementDraft.trim();
		if (!text || text.length > 4_000 || supplementalFacts.length >= 10) return;
		const id = `supplement:${nextFactId.current++}`;
		setSupplementalFacts((current) => [...current, { id, text, source: "补充" }]);
		setSupplementDraft("");
		setError("");
	};

	const preview = () => {
		if (!accountId || !jobReadingId || !destination?.available) return;
		setError("");
		setSnapshot({
			identity,
			jobReadingId,
			posting,
			selectedFacts: selectedFacts.map((fact) => ({ ...fact })),
			destination,
		});
		setConfirming(true);
	};

	const generate = async () => {
		const frozen = snapshot;
		if (!frozen || !accountId || !jobReadingId) return;
		if (
			frozen.identity !== identity ||
			frozen.jobReadingId !== jobReadingId ||
			frozen.posting !== posting ||
			frozen.destination.destination !== destination?.destination ||
			JSON.stringify(frozen.selectedFacts) !== JSON.stringify(selectedFacts)
		) {
			setConfirming(false);
			setSnapshot(null);
			setError("岗位、服务或所选事实已变化。没有发送资料，请重新检查并预览。");
			return;
		}
		setBusy(true);
		setError("");
		try {
			const requestIdentity = frozen.identity;
			const result = await client.interviewPrep.generate(
				{
					jobReadingId: frozen.jobReadingId,
					selectedFacts: frozen.selectedFacts,
					consent: true,
					destination: frozen.destination.destination,
				},
				{ context: { accountId } },
			);
			if (!mounted.current || currentIdentity.current !== requestIdentity) return;
			if (result.questions.length < 5) throw new Error("INSUFFICIENT_QUESTIONS");
			setLatest(result);
			setSavedHistory((current) => [result, ...current.filter((item) => item.id !== result.id)]);
			setActiveId(result.id);
			setConfirming(false);
			setSnapshot(null);
		} catch (cause) {
			if (!mounted.current) return;
			setError(getSafeError(cause));
			const code = cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "";
			if (code === "CONFLICT") {
				setConfirming(false);
				setSnapshot(null);
				setDestination(null);
			}
		} finally {
			if (mounted.current) setBusy(false);
		}
	};

	return (
		<section
			className="mt-6 rounded-lg border border-accent/40 bg-surface p-5 sm:p-6"
			aria-labelledby="interview-prep-title"
			data-history={historyOnly && !!currentPrep ? "ready" : undefined}
		>
			<div className={historyOnly && currentPrep ? "sr-only" : "flex flex-wrap items-start justify-between gap-4"}>
				<div className="max-w-3xl">
					<p className="text-sm font-semibold text-accent">下一步 · 本岗位</p>
					<h2 id="interview-prep-title" className="mt-1 text-xl font-semibold">
						准备模拟面试
					</h2>
					<p className="mt-2 text-sm leading-6 text-ink-2">
						只根据这份已保存的岗位原文生成练习题。你可以逐项勾选愿意本次发送的真实自述，也可以不提供个人事实；AI
						生成的是模拟题，不是真题，也不会替你编造经历。
					</p>
				</div>
				{!opened && (
					<button type="button" className={primary} onClick={openPanel} disabled={!jobReadingId || !accountId}>
						检查 AI 服务并开始
					</button>
				)}
			</div>

			{!accountId && <p className="mt-4 text-sm text-ink-3">登录后可以为本岗位准备模拟面试题。</p>}
			{!jobReadingId && <p className="mt-4 text-sm text-ink-3">请先保存这份岗位解读，再准备面试题。</p>}

			{opened && (
				<div className="mt-5 grid gap-5">
					{historyOnly ? (
						<div className="jade-history-bar">
							{currentPrep && (
								<p className="text-sm text-ink-2">{t`正在查看已保存的面试准备。不会发送资料或调用 AI。`}</p>
							)}
							<button type="button" className={secondary} onClick={openPanel}>
								{t`开始新的模拟面试`}
							</button>
						</div>
					) : (
						<div className="rounded-md bg-sunken p-4">
							<h3 className="font-semibold">本次 AI 服务</h3>
							{destination?.available ? (
								<p className="mt-1 text-sm break-words text-ink-2">{destination.label}</p>
							) : (
								<p role={destinationError ? "alert" : "status"} className="mt-1 text-sm text-ink-2">
									{destinationBusy ? "正在检查可用 AI 服务…" : destinationError || "尚未检查 AI 服务。"}
								</p>
							)}
							<a href="/dashboard/settings/ai" className="mt-2 inline-block text-sm text-accent underline">
								打开 AI 服务设置
							</a>
							{destinationError && !destinationBusy && (
								<button type="button" className={`${secondary} ms-2`} onClick={() => void refreshDestination()}>
									重新检查
								</button>
							)}
						</div>
					)}

					{!historyOnly && destination?.available && (
						<div className="grid gap-4 rounded-md border border-line p-4">
							<div>
								<h3 className="font-semibold">选择本次愿意发送的真实事实</h3>
								<p className="mt-1 text-sm text-ink-3">
									只发送你勾选的内容。未勾选的信息不会发送。也可以补充自己能核实的事实。
								</p>
							</div>
							{candidates.length ? (
								<div className="grid gap-2">
									{candidates.map((fact) => (
										<label
											key={fact.id}
											className="flex min-w-0 items-start gap-2 rounded-md border border-line p-3 text-sm"
										>
											<input
												type="checkbox"
												aria-label={`本次发送：${fact.text}`}
												checked={selectedIds.includes(fact.id)}
												disabled={!selectedIds.includes(fact.id) && selectedIds.length >= 10}
												onChange={(event) => {
													setSelectedIds((current) =>
														event.target.checked ? [...current, fact.id] : current.filter((id) => id !== fact.id),
													);
													setError("");
												}}
												className="mt-0.5 size-4 shrink-0 accent-accent"
											/>
											<span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{fact.text}</span>
											<span className="shrink-0 rounded bg-sunken px-2 py-0.5 text-xs text-ink-3">{fact.source}</span>
										</label>
									))}
								</div>
							) : (
								<p className="rounded-md bg-sunken p-3 text-sm text-ink-3">
									这份记录没有自述事实。你可以补充一条真实、可核实的事实。
								</p>
							)}
							<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
								<label className="grid gap-1 text-sm font-medium">
									补充真实事实（最多 4000 字）
									<textarea
										aria-label="补充真实事实"
										maxLength={4000}
										value={supplementDraft}
										onChange={(event) => setSupplementDraft(event.target.value)}
										rows={3}
										className="w-full rounded-md border border-line bg-surface px-3 py-2 font-normal outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
										placeholder="只写你亲自做过、能够核实的内容。"
									/>
								</label>
								<button
									type="button"
									className={`${secondary} self-end`}
									disabled={!supplementDraft.trim() || supplementalFacts.length >= 10}
									onClick={addSupplement}
								>
									添加事实
								</button>
							</div>
							<p className="text-xs text-ink-3">本次最多发送 10 条事实。新增事实也要勾选后才会发送。</p>
							<button
								type="button"
								className={primary}
								disabled={destinationBusy || !posting.trim() || busy}
								onClick={preview}
							>
								预览本次发送内容
							</button>
							{selectedFacts.length === 0 && (
								<p role="status" className="text-sm text-ink-3">
									你可以不提供个人事实，直接依据岗位原文练习；回答个人经历时，请自行补充真实内容。
								</p>
							)}
						</div>
					)}

					{error && !confirming && (
						<p role="alert" className="text-sm text-danger-text">
							{error}
						</p>
					)}

					{historyBusy && (
						<p role="status" className="text-sm text-ink-3">
							正在读取本岗位的面试准备记录…
						</p>
					)}
					{historyError && (
						<p role="alert" className="text-sm text-danger-text">
							暂时无法读取本岗位的历史记录；可稍后重试。{" "}
							<button
								type="button"
								className="underline"
								onClick={() => {
									setHistoryBusy(true);
									setHistoryError(false);
									setHistoryAttempt((attempt) => attempt + 1);
								}}
							>
								{t`重新读取`}
							</button>
						</p>
					)}
					{(savedHistory.length > 1 || (savedHistory.length === 1 && !currentPrep)) && (
						<section className="grid gap-2" aria-labelledby="interview-prep-history">
							<h3 id="interview-prep-history" className="font-semibold">
								本岗位的历史准备
							</h3>
							<div className="flex flex-wrap gap-2">
								{savedHistory.map((item) => (
									<button
										key={item.id}
										type="button"
										aria-pressed={selectedId === item.id}
										className={secondary}
										onClick={() => {
											setActiveId(item.id);
											setError("");
										}}
									>
										查看 {new Date(item.createdAt).toLocaleString()}
									</button>
								))}
							</div>
						</section>
					)}

					{currentPrep && (
						<div className="grid gap-3" data-lb-section="question-practice">
							<div>
								<h3 className="sr-only">
									<Trans>本岗位练习题</Trans>
								</h3>
								<p className="text-sm text-ink-3">
									<Trans>以下内容只供练习，不代表招聘方实际题目。</Trans>
								</p>
							</div>
							<InterviewPractice key={currentPrep.id} posting={posting} questions={currentPrep.questions} />
						</div>
					)}
				</div>
			)}

			{!historyOnly && confirming && snapshot && (
				<div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation">
					<div
						role="dialog"
						aria-modal="true"
						aria-labelledby="interview-prep-confirm-title"
						className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-surface p-5 shadow-xl sm:p-6"
					>
						<h3 id="interview-prep-confirm-title" className="text-xl font-semibold">
							确认本次发送内容
						</h3>
						<p className="mt-2 text-sm leading-6 text-ink-2">
							确认后，岗位原文和下列已选事实会发送给这项 AI 服务。未勾选信息不会发送；AI
							只生成模拟题，不会改动你的经历。
						</p>
						<div className="mt-4 rounded-md bg-sunken p-3 text-sm">
							<p className="font-semibold">本次 AI 服务：{snapshot.destination.label}</p>
						</div>
						<div className="mt-4 grid gap-4">
							<div>
								<p className="font-semibold">本岗位招聘原文（完整发送）</p>
								<pre className="mt-2 max-h-56 overflow-auto rounded-md border border-line p-3 text-sm break-words whitespace-pre-wrap">
									{snapshot.posting}
								</pre>
							</div>
							<div>
								<p className="font-semibold">本次选中的真实事实</p>
								{snapshot.selectedFacts.length ? (
									<ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
										{snapshot.selectedFacts.map((fact) => (
											<li key={fact.id} className="whitespace-pre-wrap">
												{fact.text}
											</li>
										))}
									</ul>
								) : (
									<p className="mt-2 rounded-md border border-line p-3 text-sm">
										未提供个人事实。本次只发送岗位原文，不包含简历中的个人事实。
									</p>
								)}
							</div>
						</div>
						{error && (
							<p role="alert" className="mt-4 text-sm text-danger-text">
								{error}
							</p>
						)}
						<div className="mt-6 flex flex-wrap justify-end gap-3">
							<button type="button" className={secondary} disabled={busy} onClick={() => setConfirming(false)}>
								返回修改
							</button>
							<button type="button" className={primary} disabled={busy} onClick={() => void generate()}>
								{busy ? "正在生成…" : error ? "重新确认并生成" : "确认发送并生成模拟题"}
							</button>
						</div>
					</div>
				</div>
			)}
		</section>
	);
}
