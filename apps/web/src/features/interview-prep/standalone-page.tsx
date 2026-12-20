import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { InterviewPrepPanel } from "./panel";
import { jobReadings, type Reading, type RecordItem } from "@/features/job-readings/client";
import { JadeMasthead } from "@/features/workbench/jade-masthead";
import { authClient } from "@/libs/auth/client";

type InterviewPrepPageProps = {
	initialJobReadingId?: string | undefined;
	initialPrepId?: string | undefined;
	onBackToList?: (() => void) | undefined;
};

function InterviewMethodGuide() {
	const steps = [t`具体情境`, t`你的行动`, t`结果与复盘`];
	return (
		<section className="lb-interview-method" aria-labelledby="interview-method-title" data-lb-section="practice-method">
			<div className="lb-interview-method__copy">
				<p className="lb-eyebrow">
					<Trans>练习方法</Trans>
				</p>
				<h2 id="interview-method-title">
					<Trans>先讲清一段经历，再整理回答重点</Trans>
				</h2>
				<p>
					<Trans>按情境、行动和结果组织表达；不需要背一份完整稿子。</Trans>
				</p>
				<ol className="lb-interview-method__steps">
					{steps.map((step, index) => (
						<li key={step}>
							<span>0{index + 1}</span>
							{step}
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}

export function InterviewPrepPage({ initialJobReadingId, initialPrepId, onBackToList }: InterviewPrepPageProps = {}) {
	const { data: session, isPending } = authClient.useSession();
	const [records, setRecords] = useState<RecordItem[]>([]);
	const [loadedAccountId, setLoadedAccountId] = useState<string | null>(null);
	const [reading, setReading] = useState<Reading | null>(null);
	const [readingAccountId, setReadingAccountId] = useState<string | null>(null);
	const [readingSourceId, setReadingSourceId] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [errorAccountId, setErrorAccountId] = useState<string | null>(null);
	const [errorSourceId, setErrorSourceId] = useState<string | null>(null);
	const [loadError, setLoadError] = useState("");
	const [loadErrorAccountId, setLoadErrorAccountId] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [loadAttempt, setLoadAttempt] = useState(0);
	useEffect(() => {
		if (isPending || !session?.user.id) return;
		let active = true;
		const accountId = session.user.id;
		void (async () => {
			if (initialJobReadingId) {
				try {
					const nextReading = await jobReadings.get(initialJobReadingId);
					if (!active) return;
					if (nextReading.id !== initialJobReadingId) throw new Error("READING_ID_MISMATCH");
					setReading(nextReading);
					setReadingSourceId(initialJobReadingId);
					setReadingAccountId(accountId);
				} catch (cause) {
					if (!active) return;
					setError(
						cause instanceof Error && "status" in cause && cause.status === 404
							? t`这条岗位记录已失效或无权访问。`
							: t`无法读取这条岗位解读，请重试或返回岗位列表。`,
					);
					setErrorAccountId(accountId);
					setErrorSourceId(initialJobReadingId);
				}
				return;
			}
			try {
				const { items } = await jobReadings.list();
				if (!active) return;
				setRecords(items);
				setLoadedAccountId(accountId);
			} catch {
				if (active) {
					setLoadError(t`暂时无法读取已保存的岗位解读。`);
					setLoadErrorAccountId(accountId);
					setLoadedAccountId(accountId);
				}
			}
		})();
		return () => {
			active = false;
		};
	}, [isPending, session?.user.id, loadAttempt, initialJobReadingId]);
	const recordsLoading = Boolean(session?.user.id && loadedAccountId !== session.user.id);
	const currentRecords = loadedAccountId === session?.user.id ? records : [];
	const currentReading =
		readingAccountId === session?.user.id && readingSourceId === (initialJobReadingId ?? null) ? reading : null;
	const currentError =
		errorAccountId === session?.user.id && errorSourceId === (initialJobReadingId ?? null) ? error : "";
	const currentLoadError = loadErrorAccountId === session?.user.id ? loadError : "";
	const formatCreatedAt = (value: string) => {
		const date = new Date(value);
		return Number.isNaN(date.getTime())
			? t`保存时间未知`
			: new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(date);
	};
	if (isPending) return <p className="p-8 text-ink-3">{t`正在确认登录状态…`}</p>;
	if (!session?.user.id)
		return (
			<main
				className="lb-page lb-page--interview mx-auto max-w-3xl p-6"
				data-lb-page="interview-prep"
				data-lb-view="login-required"
			>
				<h1 className="text-2xl font-semibold">{t`面试准备`}</h1>
				<p className="mt-3 text-ink-2">{t`请先登录，再使用已保存的岗位解读准备面试。`}</p>
				<a className="mt-4 inline-block underline" href="/auth/login">
					{t`登录`}
				</a>
			</main>
		);
	if (initialJobReadingId && !currentReading && !currentError)
		return (
			<main
				className="lb-page lb-page--interview mx-auto max-w-4xl p-6"
				data-lb-page="interview-prep"
				data-lb-view="loading"
			>
				<p role="status" className="text-ink-3">
					{t`正在打开已保存的面试准备…`}
				</p>
			</main>
		);
	if (initialJobReadingId && currentError)
		return (
			<main
				className="lb-page lb-page--interview mx-auto max-w-3xl p-6"
				data-lb-page="interview-prep"
				data-lb-view="load-error"
			>
				<p role="alert" className="text-danger">
					{currentError}
				</p>
				<button className="lb-back-link mt-4 underline" onClick={() => onBackToList?.()}>
					{t`返回岗位列表`}
				</button>{" "}
				<button
					className="mt-4 underline"
					onClick={() => {
						setError("");
						setErrorAccountId(null);
						setErrorSourceId(null);
						setLoadAttempt((attempt) => attempt + 1);
					}}
				>
					{t`重新读取`}
				</button>
			</main>
		);
	if (currentReading?.id)
		return (
			<main
				className="lb-page lb-page--interview lb-page--interview-practice mx-auto w-full p-6"
				style={{ maxWidth: 1216 }}
				data-lb-page="interview-prep"
				data-lb-view="practice"
			>
				<button
					type="button"
					className="jade-text-action"
					onClick={() => {
						setReading(null);
						onBackToList?.();
					}}
				>
					{t`返回岗位列表`}
				</button>
				<header className="jade-lesson-heading" data-lb-section="practice-heading">
					<div>
						<h1>{t`面试准备`}</h1>
						<p>
							{currentReading.application?.role
								? t`当前岗位：${currentReading.application.role}`
								: t`围绕你选择的岗位练习。下面的问题是练习示例，不代表企业真题。`}
						</p>
					</div>
					<a
						className="jade-action jade-secondary"
						href={`/dashboard/job-readings?readingId=${encodeURIComponent(currentReading.id)}&from=interview${initialPrepId ? `&prepId=${encodeURIComponent(initialPrepId)}` : ""}`}
					>
						<Trans>打开岗位解读</Trans>
					</a>
				</header>
				<InterviewPrepPanel
					key={`${session.user.id}:${currentReading.id}:${initialPrepId ?? ""}`}
					accountId={session.user.id}
					jobReadingId={currentReading.id}
					posting={currentReading.posting ?? ""}
					profile={currentReading.profile ?? null}
					initialPrepId={initialPrepId}
				/>
				<InterviewMethodGuide />
			</main>
		);
	return (
		<main
			className="lb-page lb-page--interview mx-auto max-w-3xl p-6"
			data-lb-page="interview-prep"
			data-lb-view="select-job"
		>
			<JadeMasthead
				tool="interview"
				title={t`面试准备`}
				description={t`选择一条已保存的岗位解读。练习会依据该岗位原文生成，并可保存后再次打开。`}
				leadAction={
					<a className="jade-action jade-practice-example" href="/dashboard/interview-prep?sample=review">
						<Trans>试练 5 道示例题</Trans> <span aria-hidden="true">→</span>
					</a>
				}
			/>
			{currentLoadError && !recordsLoading && (
				<p role="alert" className="mt-4 text-danger">
					{currentLoadError}{" "}
					<button
						className="underline underline-offset-2"
						onClick={() => {
							setLoadedAccountId(null);
							setLoadError("");
							setLoadErrorAccountId(null);
							setLoadAttempt((attempt) => attempt + 1);
						}}
					>
						{t`重新读取`}
					</button>
				</p>
			)}
			{currentError && (
				<p role="alert" className="mt-4 text-danger">
					{currentError}
				</p>
			)}
			{recordsLoading ? (
				<p role="status" className="mt-6 text-ink-3">
					{t`正在读取已保存的岗位解读…`}
				</p>
			) : null}
			{!recordsLoading && currentRecords.length === 0 && !currentLoadError ? (
				<section className="jade-practice-empty">
					{" "}
					<div>
						<h2 className="font-semibold">{t`还没有已保存的岗位解读`}</h2>
						<p className="mt-2 text-sm text-ink-2">{t`先完成一次招聘启事解读并保存，再回来继续准备。`}</p>
					</div>
					<a
						className="jade-action jade-secondary"
						href="/dashboard/job-readings?returnTo=%2Fdashboard%2Finterview-prep"
					>
						{t`前往招聘启事解读`}
					</a>
				</section>
			) : null}
			{!recordsLoading && currentRecords.length > 0 ? (
				<ul className="mt-6 space-y-3">
					{currentRecords.map((item) => (
						<li key={item.id}>
							<button
								disabled={busy}
								className="w-full rounded-lg border border-line p-4 text-left transition-colors hover:bg-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
								onClick={async () => {
									setBusy(true);
									setError("");
									setErrorSourceId(null);
									try {
										const nextReading = await jobReadings.get(item.id);
										if (nextReading.id !== item.id) throw new Error("READING_ID_MISMATCH");
										setReading(nextReading);
										setReadingSourceId(null);
										setReadingAccountId(session.user.id);
									} catch {
										setError(t`无法打开这条岗位解读，请重试或选择其他记录。`);
										setErrorSourceId(null);
									} finally {
										setBusy(false);
									}
								}}
							>
								<span className="block font-medium">{t`招聘启事记录`}</span>
								<span className="mt-1 block text-xs text-ink-3">{t`保存于 ${formatCreatedAt(item.createdAt)}`}</span>
								<span className="mt-3 block text-xs font-medium text-ink-2">{t`原文预览`}</span>
								<span className="mt-1 block text-sm leading-6 text-ink-2">
									{item.posting.trim()
										? `${item.posting.trim().slice(0, 88)}${item.posting.trim().length > 88 ? "…" : ""}`
										: t`这条记录没有可显示的启事原文。`}
								</span>
							</button>
						</li>
					))}
				</ul>
			) : null}
			<InterviewMethodGuide />
		</main>
	);
}
