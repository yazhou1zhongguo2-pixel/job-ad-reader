import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@reactive-resume/ui/components/avatar";
import { Icon, type IconName } from "@reactive-resume/ui/components/icon";
import { getInitials } from "@reactive-resume/utils/string";
import { JadeMasthead } from "./jade-masthead";
import { jobReadings } from "@/features/job-readings/client";
import { client } from "@/libs/orpc/client";

const PAGE_SIZE = 20;
const RECENT_COUNT = 3;
const cardClass = "lb-archive-card grid min-w-0 gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5";
const linkClass =
	"inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-accent-text hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const rowClass = "lb-archive-item grid min-w-0 gap-1 rounded-md bg-sunken px-3 py-2.5 text-sm";
const linkRowClass = `${rowClass} hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`;

type CollectionSectionProps = {
	title: ReactNode;
	icon: IconName;
	description: ReactNode;
	loading: boolean;
	error: boolean;
	count: number;
	items: ReactNode[];
	empty: ReactNode;
	emptyAction: ReactNode;
	onRetry: () => void;
	hasMore?: boolean;
	loadingMore?: boolean;
	onLoadMore?: () => Promise<unknown> | void;
};

function formatDate(value: string | Date | undefined) {
	if (!value) return t`时间未知`;
	const date = new Date(value);
	return Number.isNaN(date.getTime())
		? t`时间未知`
		: new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" }).format(date);
}

function CollectionSection({
	title,
	icon,
	description,
	loading,
	error,
	count,
	items,
	empty,
	emptyAction,
	onRetry,
	hasMore = false,
	loadingMore = false,
	onLoadMore,
}: CollectionSectionProps) {
	const [expanded, setExpanded] = useState(false);
	const [visibleLimit, setVisibleLimit] = useState(RECENT_COUNT);
	const visibleItems = items.slice(0, visibleLimit);
	const canShowMoreLoaded = visibleLimit < items.length;
	const canContinue = canShowMoreLoaded || hasMore;
	const shownCount = visibleItems.length;

	const handleMore = async () => {
		if (!expanded) {
			setExpanded(true);
			setVisibleLimit(Math.min(PAGE_SIZE, Math.max(RECENT_COUNT, items.length)));
			return;
		}
		if (canShowMoreLoaded) {
			setVisibleLimit((current) => Math.min(current + PAGE_SIZE, items.length));
			return;
		}
		if (hasMore) {
			await onLoadMore?.();
			setVisibleLimit((current) => current + PAGE_SIZE);
		} else {
			setExpanded(false);
			setVisibleLimit(RECENT_COUNT);
		}
	};

	return (
		<section
			className={cardClass}
			aria-label={typeof title === "string" ? title : undefined}
			data-lb-section="collection"
		>
			<div className="flex min-w-0 items-start gap-3">
				<span
					className="grid size-10 shrink-0 place-items-center rounded-md bg-sunken text-accent-text"
					aria-hidden="true"
				>
					<Icon name={icon} size={21} />
				</span>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<h2 className="font-semibold">{title}</h2>
						<span className="rounded-full bg-sunken px-2 py-0.5 text-xs text-ink-2 tabular-nums">
							<Trans>共 {count} 条</Trans>
						</span>
					</div>
					<p className="mt-1 text-sm leading-5 text-ink-2">{description}</p>
				</div>
			</div>
			{loading ? (
				<p role="status" className="text-sm text-ink-3">
					<Trans>正在读取你的内容…</Trans>
				</p>
			) : error && items.length === 0 ? (
				<div className="grid justify-items-start gap-2">
					<p role="alert" className="text-sm text-danger-text">
						<Trans>暂时无法读取。你的资料没有被修改。</Trans>
					</p>
					<button type="button" className={linkClass} onClick={onRetry}>
						<Trans>重试</Trans>
					</button>
				</div>
			) : count === 0 ? (
				<div className="grid justify-items-start gap-2">
					<p className="text-sm text-ink-3">{empty}</p>
					{emptyAction}
				</div>
			) : (
				<>
					<p className="text-xs text-ink-3" aria-live="polite">
						{expanded ? (
							<Trans>
								已显示 {shownCount} 条，共 {count} 条
							</Trans>
						) : (
							<Trans>
								最近显示 {shownCount} 条，共 {count} 条
							</Trans>
						)}
					</p>
					<div className="grid gap-2">{visibleItems}</div>
					{error ? (
						<div className="flex flex-wrap items-center gap-2">
							<p role="alert" className="text-xs text-danger-text">
								<Trans>还有记录暂时未能读取。</Trans>
							</p>
							<button type="button" className={linkClass} onClick={onRetry}>
								<Trans>重试</Trans>
							</button>
						</div>
					) : null}
					{(canContinue || expanded) && (
						<button
							type="button"
							className={`${linkClass} justify-self-start`}
							onClick={() => void handleMore()}
							disabled={loadingMore}
						>
							{loadingMore ? (
								<Trans>正在读取更多…</Trans>
							) : !expanded ? (
								<Trans>查看全部</Trans>
							) : canShowMoreLoaded || hasMore ? (
								<Trans>加载更多</Trans>
							) : (
								<Trans>收起记录</Trans>
							)}
							<Icon name={expanded ? "caret-down" : "arrow-right"} size={16} />
						</button>
					)}
				</>
			)}
		</section>
	);
}

function feedbackLabel(value: string | null) {
	if (value === "clear") return t`已看懂`;
	if (value === "partly_clear") return t`部分看懂`;
	if (value === "unclear") return t`仍有疑问`;
	return t`词语反馈`;
}

function feedbackCategoryName(value: string) {
	const names: Record<string, string> = {
		requirements: t`条件对照`,
		evidence: t`依据与解释`,
		risks: t`风险提示`,
		next_steps: t`下一步建议`,
		other: t`其他`,
	};
	return names[value] ?? value;
}

export function MyWorkspacePage() {
	const { session } = useRouteContext({ from: "/dashboard" });
	const accountId = session.user.id;
	const account = { context: { accountId } };
	const readings = useInfiniteQuery({
		queryKey: ["my-workspace", accountId, "job-readings"],
		initialPageParam: 0,
		queryFn: ({ pageParam }) => jobReadings.list(false, { limit: PAGE_SIZE, offset: pageParam }),
		getNextPageParam: (lastPage) =>
			lastPage.offset + lastPage.items.length < lastPage.total ? lastPage.offset + lastPage.items.length : undefined,
	});
	const resumes = useInfiniteQuery({
		queryKey: ["my-workspace", accountId, "resumes"],
		initialPageParam: 0,
		queryFn: async ({ pageParam }) => ({
			...(await client.documents.page(
				{ type: "resume", trashed: false, limit: PAGE_SIZE, offset: pageParam },
				account,
			)),
			offset: pageParam,
		}),
		getNextPageParam: (lastPage) =>
			lastPage.offset + lastPage.items.length < lastPage.total ? lastPage.offset + lastPage.items.length : undefined,
	});
	const interview = useQuery({
		queryKey: ["my-workspace", accountId, "interview-prep"],
		queryFn: () => client.interviewPrep.listMine({}, account),
	});
	const facts = useQuery({
		queryKey: ["my-workspace", accountId, "facts"],
		queryFn: () => client.career.facts({ applicationId: null, all: true }, account),
	});
	const insights = useQuery({
		queryKey: ["my-workspace", accountId, "profile-insights"],
		queryFn: () => client.profileInsights.list({}, account),
	});
	const applications = useQuery({
		queryKey: ["my-workspace", accountId, "applications"],
		queryFn: () => client.applications.listSummary({ includeInitialDetails: 3 }, account),
	});
	const feedback = useInfiniteQuery({
		queryKey: ["my-workspace", accountId, "feedback"],
		initialPageParam: 0,
		queryFn: ({ pageParam }) => client.productFeedback.listMinePage({ limit: PAGE_SIZE, offset: pageParam }, account),
		getNextPageParam: (lastPage) =>
			lastPage.offset + lastPage.items.length < lastPage.total ? lastPage.offset + lastPage.items.length : undefined,
	});

	const readingItems = readings.data?.pages.flatMap((page) => page.items) ?? [];
	const readingTotal = readings.data?.pages[0]?.total ?? 0;
	const resumeItems = resumes.data?.pages.flatMap((page) => page.items) ?? [];
	const resumeTotal = resumes.data?.pages[0]?.total ?? 0;
	const interviewItems = interview.data ?? [];
	const factItems = facts.data ?? [];
	const insightItems = insights.data ?? [];
	const applicationItems = applications.data ?? [];
	const feedbackItems = feedback.data?.pages.flatMap((page) => page.items) ?? [];
	const feedbackTotal = feedback.data?.pages[0]?.total ?? 0;
	const archiveMetrics = [
		{
			id: "readings",
			label: <Trans>招聘解读</Trans>,
			value: readings.isPending ? "…" : readings.isError ? "—" : readingTotal,
		},
		{ id: "resumes", label: <Trans>简历</Trans>, value: resumes.isPending ? "…" : resumes.isError ? "—" : resumeTotal },
		{
			id: "interview",
			label: <Trans>面试准备</Trans>,
			value: interview.isPending ? "…" : interview.isError ? "—" : interviewItems.length,
		},
		{
			id: "facts",
			label: <Trans>个人事实</Trans>,
			value: facts.isPending ? "…" : facts.isError ? "—" : factItems.length,
		},
		{
			id: "insights",
			label: <Trans>优势画像</Trans>,
			value: insights.isPending ? "…" : insights.isError ? "—" : insightItems.length,
		},
		{
			id: "applications",
			label: <Trans>求职岗位</Trans>,
			value: applications.isPending ? "…" : applications.isError ? "—" : applicationItems.length,
		},
		{
			id: "feedback",
			label: <Trans>用户反馈</Trans>,
			value: feedback.isPending ? "…" : feedback.isError ? "—" : feedbackTotal,
		},
	];

	return (
		<main
			className="lb-page lb-page--my mx-auto grid min-h-full w-full max-w-[1180px] content-start gap-6 px-4 py-5 sm:gap-7 sm:px-8 sm:py-8"
			data-lb-page="my"
		>
			<JadeMasthead
				tool="archive"
				title={<Trans>我的</Trans>}
				description={<Trans>在这里查看自己保存的求职资料和进度，继续上次的准备。</Trans>}
			/>
			<section
				className="lb-archive-card flex min-w-0 items-center gap-3 rounded-lg border border-line bg-surface p-4"
				data-lb-section="account-summary"
			>
				<Avatar className="size-12 shrink-0">
					<AvatarImage src={session.user.image ?? undefined} alt="" />
					<AvatarFallback className="bg-accent-soft font-semibold text-accent-text">
						{getInitials(session.user.name)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1">
					<p className="truncate font-semibold">{session.user.name}</p>
					<p className="truncate text-sm text-ink-3">{session.user.email}</p>
				</div>
				<Link to="/dashboard/settings/account" className={linkClass}>
					<Trans>账号设置</Trans>
				</Link>
			</section>

			<section
				className="lb-archive-overview"
				aria-labelledby="my-archive-overview-title"
				data-lb-section="archive-overview"
			>
				<div className="lb-archive-overview__heading">
					<p className="lb-eyebrow">
						<Trans>个人资料目录</Trans>
					</p>
					<h2 id="my-archive-overview-title">
						<Trans>保存内容一览</Trans>
					</h2>
					<p>
						<Trans>记录按类别归档，只显示当前登录账号的数据。</Trans>
					</p>
				</div>
				<dl className="lb-archive-metrics">
					{archiveMetrics.map(({ id, label, value }) => (
						<div key={id}>
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					))}
				</dl>
			</section>

			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				<CollectionSection
					title={<Trans>招聘启事解读</Trans>}
					icon="clipboard-text"
					description={<Trans>已保存的启事和解读结果</Trans>}
					loading={readings.isPending}
					error={readings.isError}
					count={readingTotal}
					empty={<Trans>还没有保存的解读。</Trans>}
					emptyAction={
						<Link to="/dashboard/job-readings" className={linkClass}>
							<Trans>开始解读</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void readings.refetch()}
					hasMore={readings.hasNextPage}
					loadingMore={readings.isFetchingNextPage}
					onLoadMore={() => void readings.fetchNextPage()}
					items={readingItems.map((item) => (
						<Link key={item.id} to="/dashboard/job-readings" search={{ readingId: item.id }} className={linkRowClass}>
							<span className="line-clamp-2 leading-5 break-words text-ink">
								{item.posting.trim().slice(0, 100) || t`招聘启事记录`}
							</span>
							<span className="text-xs text-ink-3">
								{item.status === "limited" ? t`信息有限` : t`已完成`} · {formatDate(item.createdAt)}
							</span>
						</Link>
					))}
				/>

				<CollectionSection
					title={<Trans>简历</Trans>}
					icon="file-text"
					description={<Trans>已保存的简历</Trans>}
					loading={resumes.isPending}
					error={resumes.isError}
					count={resumeTotal}
					empty={<Trans>还没有保存的简历。</Trans>}
					emptyAction={
						<Link to="/dashboard/resumes/" className={linkClass}>
							<Trans>制作简历</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void resumes.refetch()}
					hasMore={resumes.hasNextPage}
					loadingMore={resumes.isFetchingNextPage}
					onLoadMore={() => void resumes.fetchNextPage()}
					items={resumeItems.map((item) => (
						<Link key={item.id} to="/builder/$resumeId" params={{ resumeId: item.id }} className={linkRowClass}>
							<span className="truncate font-medium">{item.name}</span>
							<span className="text-xs text-ink-3">
								<Trans>更新于 {formatDate(item.updatedAt)}</Trans>
							</span>
						</Link>
					))}
				/>

				<CollectionSection
					title={<Trans>面试准备</Trans>}
					icon="chat-centered-text"
					description={<Trans>已保存的模拟题和回答思路</Trans>}
					loading={interview.isPending}
					error={interview.isError}
					count={interviewItems.length}
					empty={<Trans>还没有保存的面试准备。</Trans>}
					emptyAction={
						<Link to="/dashboard/interview-prep" className={linkClass}>
							<Trans>开始准备</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void interview.refetch()}
					items={interviewItems.map((item) => (
						<Link
							key={item.id}
							to="/dashboard/interview-prep"
							search={{ jobReadingId: item.jobReadingId, prepId: item.id }}
							className={linkRowClass}
						>
							<span className="truncate font-medium">
								{item.company || item.role
									? `${item.company ?? ""}${item.company && item.role ? " · " : ""}${item.role ?? ""}`
									: t`岗位面试准备`}
							</span>
							<span className="text-xs text-ink-3">
								<Trans>
									{item.questionCount} 道练习题 · {formatDate(item.createdAt)}
								</Trans>
							</span>
						</Link>
					))}
				/>

				<CollectionSection
					title={<Trans>个人事实</Trans>}
					icon="user-sound"
					description={<Trans>已保存的经历、技能和其他事实</Trans>}
					loading={facts.isPending}
					error={facts.isError}
					count={factItems.length}
					empty={<Trans>还没有保存的个人事实。</Trans>}
					emptyAction={
						<Link to="/dashboard/career/knowledge/facts" className={linkClass}>
							<Trans>管理个人事实</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void facts.refetch()}
					items={factItems.map((item) => (
						<Link
							key={`fact:${item.id}`}
							to="/dashboard/career/knowledge/facts"
							search={{ highlight: item.id }}
							className={linkRowClass}
						>
							<span className="line-clamp-2 break-words text-ink">{item.text}</span>
							<span className="text-xs text-ink-3">
								<Trans>更新于 {formatDate(item.updatedAt)}</Trans>
							</span>
						</Link>
					))}
				/>

				<CollectionSection
					title={<Trans>优势画像</Trans>}
					icon="user-sound"
					description={<Trans>已保存的个人优势画像</Trans>}
					loading={insights.isPending}
					error={insights.isError}
					count={insightItems.length}
					empty={<Trans>还没有保存的优势画像。</Trans>}
					emptyAction={
						<Link to="/dashboard/profile-insights" className={linkClass}>
							<Trans>整理个人经历</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void insights.refetch()}
					items={insightItems.map((item) => (
						<Link key={`insight:${item.id}`} to="/dashboard/profile-insights" className={linkRowClass}>
							<span className="truncate font-medium">{item.title}</span>
							<span className="text-xs text-ink-3">
								<Trans>保存于 {formatDate(item.createdAt)}</Trans>
							</span>
						</Link>
					))}
				/>

				<CollectionSection
					title={<Trans>求职进度</Trans>}
					icon="kanban"
					description={<Trans>已记录的岗位和跟进阶段</Trans>}
					loading={applications.isPending}
					error={applications.isError}
					count={applicationItems.length}
					empty={<Trans>还没有记录求职岗位。</Trans>}
					emptyAction={
						<Link to="/dashboard/applications" className={linkClass}>
							<Trans>打开求职看板</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void applications.refetch()}
					items={applicationItems.map((item) => (
						<Link
							key={item.id}
							to="/dashboard/applications"
							search={{ applicationId: item.id }}
							className={linkRowClass}
						>
							<span className="truncate font-medium">
								{[item.company, item.role].filter(Boolean).join(" · ") || t`求职岗位`}
							</span>
							<span className="text-xs text-ink-3">
								<Trans>更新于 {formatDate(item.updatedAt)}</Trans>
							</span>
						</Link>
					))}
				/>

				<CollectionSection
					title={<Trans>用户反馈</Trans>}
					icon="chat-text"
					description={<Trans>本人反馈的提交回执；不会在这里显示自由文本</Trans>}
					loading={feedback.isPending}
					error={feedback.isError}
					count={feedbackTotal}
					empty={<Trans>还没有提交反馈。</Trans>}
					emptyAction={
						<Link to="/dashboard/product-feedback" className={linkClass}>
							<Trans>提交反馈</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					}
					onRetry={() => void feedback.refetch()}
					hasMore={feedback.hasNextPage}
					loadingMore={feedback.isFetchingNextPage}
					onLoadMore={() => void feedback.fetchNextPage()}
					items={feedbackItems.map((item) => (
						<div key={item.id} className={rowClass} data-lb-section="feedback-receipt">
							<span className="font-medium">{feedbackLabel(item.understandingLevel)}</span>
							<span className="line-clamp-2 text-xs break-words text-ink-3">
								{item.categories.map(feedbackCategoryName).join("、") || t`通用词语反馈`}
							</span>
							<span className="text-xs text-ink-3">{formatDate(item.createdAt)}</span>
						</div>
					))}
				/>
			</div>

			<section className={cardClass} aria-labelledby="my-settings-heading">
				<div>
					<h2 id="my-settings-heading" className="font-semibold">
						<Trans>账号与设置</Trans>
					</h2>
					<p className="mt-1 text-sm text-ink-2">
						<Trans>管理账号资料、显示偏好和 AI 服务。</Trans>
					</p>
				</div>
				<div className="flex flex-wrap gap-2">
					<Link to="/dashboard/settings/account" className={linkClass}>
						<Trans>账号</Trans>
					</Link>
					<Link to="/dashboard/settings/profile" className={linkClass}>
						<Trans>个人资料</Trans>
					</Link>
					<Link to="/dashboard/settings/preferences" className={linkClass}>
						<Trans>偏好设置</Trans>
					</Link>
					<Link to="/dashboard/settings/ai" className={linkClass}>
						<Trans>AI 服务</Trans>
					</Link>
				</div>
			</section>
			<p className="text-xs leading-5 text-ink-3">
				<Trans>这里只读取当前登录账号的记录。反馈区仅展示提交回执，不展示反馈原文；不同账号的资料彼此隔离。</Trans>
			</p>
		</main>
	);
}
