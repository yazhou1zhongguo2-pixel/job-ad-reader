import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { client, orpc } from "@/api/client";
import { getAccountScope, getServer, useSession } from "@/auth/session";
import { useApplications } from "@/features/applications/queries";
import { routes } from "@/routes";
import { Button, Card, Icon, Screen, Text, useTheme } from "@/ui";

type Entry = { key: string; title: string; subtitle?: string; date?: Date | string; onPress?: () => void };
const PAGE_SIZE = 20;
type SectionProps = {
	title: string;
	icon: "clipboard-text" | "file-text" | "chat-centered-text" | "user-sound" | "kanban" | "chat-text";
	entries: Entry[];
	total: number;
	loading: boolean;
	error: boolean;
	empty: string;
	moreLabel: string;
	emptyActionLabel: string;
	onEmptyAction: () => void;
	onMore: () => Promise<unknown> | void;
	hasMore?: boolean;
	loadingMore?: boolean;
	onRetry: () => void;
};

function displayDate(value: Date | string | undefined) {
	if (!value) return "";
	const date = value instanceof Date ? value : new Date(value);
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

function feedbackLabel(value: string | null | undefined) {
	if (value === "clear") return t`看懂了`;
	if (value === "partly_clear") return t`部分看懂`;
	if (value === "unclear") return t`仍不懂`;
	return t`使用反馈`;
}

function feedbackCategoryLabel(value: string) {
	const labels: Record<string, string> = {
		requirements: t`条件对照`,
		evidence: t`引用依据`,
		risks: t`风险提示`,
		next_steps: t`下一步建议`,
		other: t`其他`,
	};
	return labels[value] ?? value;
}

function factCategoryLabel(value: string) {
	const labels: Record<string, string> = {
		experience: t`经历`,
		education: t`教育`,
		project: t`项目`,
		skill: t`技能`,
		achievement: t`成果`,
		other: t`其他`,
	};
	return labels[value] ?? value;
}

function WorkspaceSection({
	title,
	icon,
	entries,
	total,
	loading,
	error,
	empty,
	moreLabel,
	emptyActionLabel,
	onEmptyAction,
	onMore,
	hasMore = false,
	loadingMore = false,
	onRetry,
}: SectionProps) {
	const { t: translate } = useLingui();
	const { colors, space } = useTheme();
	const [visibleLimit, setVisibleLimit] = useState(3);
	const visibleEntries = entries.slice(0, visibleLimit);
	const canShowMoreLoaded = visibleLimit < entries.length;
	const handleMore = async () => {
		if (canShowMoreLoaded) {
			setVisibleLimit((current) => Math.min(current + 20, entries.length));
			return;
		}
		if (hasMore) {
			await onMore();
			setVisibleLimit((current) => current + 20);
			return;
		}
		setVisibleLimit(3);
	};
	return (
		<Card style={{ gap: space.s3 }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: space.s2 }}>
				<Icon name={icon} size={20} color={colors.accentText} />
				<Text weight={600} style={{ flex: 1 }}>
					{title}
				</Text>
				<Text variant="callout" color="ink3" accessibilityLabel={translate`共 ${total} 条`}>
					{translate`共 ${total} 条`}
				</Text>
			</View>
			{loading ? <Text color="ink3">{translate`正在读取…`}</Text> : null}
			{error ? (
				<View style={{ gap: space.s2 }}>
					<Text color="danger">{translate`暂时无法读取这类记录。`}</Text>
					<Button label={translate`重试`} variant="secondary" onPress={onRetry} />
				</View>
			) : null}
			{!loading && !error && total === 0 ? (
				<View style={{ gap: space.s2 }}>
					<Text color="ink3">{empty}</Text>
					<Button label={emptyActionLabel} variant="secondary" onPress={onEmptyAction} />
				</View>
			) : null}
			{!loading && (!error || entries.length > 0)
				? visibleEntries.map((entry) => {
						const content = (
							<View style={{ gap: space.s1, paddingVertical: space.s1 }}>
								<Text weight={500} numberOfLines={2}>
									{entry.title}
								</Text>
								{entry.subtitle ? (
									<Text variant="callout" color="ink3" numberOfLines={2}>
										{entry.subtitle}
									</Text>
								) : null}
								{entry.date ? (
									<Text variant="caption" color="ink3">
										{displayDate(entry.date)}
									</Text>
								) : null}
							</View>
						);
						return entry.onPress ? (
							<Pressable key={entry.key} onPress={entry.onPress} accessibilityRole="button">
								{content}
							</Pressable>
						) : (
							<View key={entry.key}>{content}</View>
						);
					})
				: null}
			{!loading && !error && visibleEntries.length > 0 ? (
				<>
					{total > 3 ? (
						<Text variant="caption" color="ink3" accessibilityLiveRegion="polite">
							{visibleLimit <= 3
								? translate`最近显示 ${visibleEntries.length} 条，共 ${total} 条`
								: translate`已显示 ${visibleEntries.length} 条，共 ${total} 条`}
						</Text>
					) : null}
					{visibleEntries.length < total ? (
						<Button
							label={
								visibleEntries.length === 3
									? moreLabel
									: loadingMore
										? translate`正在读取更多…`
										: canShowMoreLoaded
											? translate`再显示一些`
											: translate`加载更多`
							}
							variant="secondary"
							disabled={loadingMore}
							onPress={() => void handleMore()}
						/>
					) : visibleEntries.length > 3 ? (
						<Button label={translate`收起记录`} variant="secondary" onPress={() => setVisibleLimit(3)} />
					) : null}
				</>
			) : null}
		</Card>
	);
}

/** Account-scoped overview of the user's saved work. It links back to each owning feature instead of copying data. */
export function MyWorkspaceScreen() {
	const { t: translate } = useLingui();
	const router = useRouter();
	const session = useSession();
	const scope = getAccountScope();
	const server = getServer();
	const { space } = useTheme();
	const signedIn = session.status === "signed-in" && Boolean(scope);
	const applications = useApplications(signedIn);
	const factOptions = orpc.career.facts.queryOptions({ input: { applicationId: null, all: true } });
	const facts = useQuery({
		...factOptions,
		queryKey: [...factOptions.queryKey, server, scope, "my-workspace-all"],
		enabled: signedIn,
	});
	const readings = useInfiniteQuery({
		queryKey: ["my-workspace", "readings", server, scope],
		initialPageParam: 0,
		queryFn: ({ pageParam }) =>
			client.jobReadings.list({ limit: PAGE_SIZE, offset: pageParam }, { context: { scope: scope ?? undefined } }),
		getNextPageParam: (lastPage) =>
			lastPage.offset + lastPage.items.length < lastPage.total ? lastPage.offset + lastPage.items.length : undefined,
		enabled: signedIn,
	});
	const documents = useInfiniteQuery({
		queryKey: ["my-workspace", "resumes", server, scope],
		initialPageParam: 0,
		queryFn: ({ pageParam }) =>
			client.documents.page(
				{ type: "resume", trashed: false, limit: PAGE_SIZE, offset: pageParam },
				{ context: { scope: scope ?? undefined } },
			),
		getNextPageParam: (lastPage, allPages) =>
			lastPage.items.length > 0 && allPages.reduce((total, page) => total + page.items.length, 0) < lastPage.total
				? allPages.reduce((total, page) => total + page.items.length, 0)
				: undefined,
		enabled: signedIn,
	});
	const insightOptions = orpc.profileInsights.list.queryOptions({ input: {} });
	const insights = useQuery({
		...insightOptions,
		queryKey: [...insightOptions.queryKey, server, scope, "my-workspace"],
		enabled: signedIn,
	});
	const interviewPreparations = useQuery({
		queryKey: ["my-workspace", "interview-preparations", server, scope],
		queryFn: () => client.interviewPrep.listMine({}, { context: { scope: scope ?? undefined } }),
		enabled: signedIn,
	});
	const feedback = useInfiniteQuery({
		queryKey: ["my-workspace", "feedback", server, scope],
		initialPageParam: 0,
		queryFn: ({ pageParam }) =>
			client.productFeedback.listMinePage(
				{ limit: PAGE_SIZE, offset: pageParam },
				{ context: { scope: scope ?? undefined } },
			),
		getNextPageParam: (lastPage) =>
			lastPage.offset + lastPage.items.length < lastPage.total ? lastPage.offset + lastPage.items.length : undefined,
		enabled: signedIn,
	});
	const resumeItems = documents.data?.pages.flatMap((page) => page.items) ?? [];
	const readingItems = readings.data?.pages.flatMap((page) => page.items) ?? [];
	const applicationItems = applications.data ?? [];
	const factItems = facts.data ?? [];
	const insightItems = insights.data ?? [];
	const interviewItems = interviewPreparations.data ?? [];
	const feedbackItems = feedback.data?.pages.flatMap((page) => page.items) ?? [];
	const readingTotal = readings.data?.pages[0]?.total ?? 0;
	const resumeTotal = documents.data?.pages[0]?.total ?? 0;
	const feedbackTotal = feedback.data?.pages[0]?.total ?? 0;

	if (session.status === "loading") {
		return (
			<Screen contentStyle={{ gap: space.s4 }}>
				<Text variant="heading">
					<Trans>我的</Trans>
				</Text>
				<Text color="ink3">{translate`正在确认登录状态…`}</Text>
			</Screen>
		);
	}

	if (!signedIn) {
		return (
			<Screen contentStyle={{ gap: space.s4 }}>
				<Text variant="heading" weight={700}>
					<Trans>我的</Trans>
				</Text>
				<Text color="ink3">{translate`登录后可以查看自己的已保存内容和求职进度。`}</Text>
				<Button label={translate`登录`} onPress={() => router.push(routes.signIn())} />
			</Screen>
		);
	}

	return (
		<Screen contentStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: space.s4 }}>
			<View style={{ gap: space.s1 }}>
				<Text variant="heading" weight={700}>
					<Trans>我的</Trans>
				</Text>
				<Text color="ink3">{t`这里汇总你保存的求职资料。点开记录可回到对应功能继续查看或编辑。`}</Text>
			</View>
			<WorkspaceSection
				title={t`招聘启事解读`}
				icon="clipboard-text"
				entries={readingItems.map((item) => ({
					key: item.id,
					title: item.posting.slice(0, 140) || t`招聘启事解读`,
					subtitle: item.status === "limited" ? t`信息有限` : t`已完成`,
					date: item.createdAt,
					onPress: () => router.push({ pathname: "/(tabs)/reading", params: { readingId: item.id } }),
				}))}
				loading={readings.isPending}
				total={readingTotal}
				error={readings.isError}
				empty={t`还没有保存的解读。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`开始解读`}
				onEmptyAction={() => router.push("/(tabs)/reading")}
				hasMore={readings.hasNextPage}
				loadingMore={readings.isFetchingNextPage}
				onMore={() => readings.fetchNextPage()}
				onRetry={() => void readings.refetch()}
			/>
			<WorkspaceSection
				title={t`简历`}
				icon="file-text"
				entries={resumeItems.map((item) => ({
					key: item.id,
					title: item.name,
					date: item.updatedAt,
					onPress: () => router.push(routes.builder(item.id)),
				}))}
				loading={documents.isPending}
				total={resumeTotal}
				error={documents.isError}
				empty={t`还没有保存的简历。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`制作简历`}
				onEmptyAction={() => router.push(routes.documents())}
				hasMore={documents.hasNextPage}
				loadingMore={documents.isFetchingNextPage}
				onMore={() => documents.fetchNextPage()}
				onRetry={() => void documents.refetch()}
			/>
			<WorkspaceSection
				title={t`面试准备`}
				icon="chat-centered-text"
				entries={interviewItems.map((item) => ({
					key: item.id,
					title: item.role || item.company || t`面试准备练习`,
					subtitle: t`${item.questionCount} 道模拟题`,
					date: item.createdAt,
					onPress: () =>
						router.push({
							pathname: "/(tabs)/interview-prep",
							params: { prepId: item.id, jobReadingId: item.jobReadingId },
						}),
				}))}
				loading={interviewPreparations.isPending}
				total={interviewPreparations.data?.length ?? 0}
				error={interviewPreparations.isError}
				empty={t`还没有保存的面试准备。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`开始准备`}
				onEmptyAction={() => router.push("/(tabs)/interview-prep")}
				onMore={() => {}}
				onRetry={() => void interviewPreparations.refetch()}
			/>
			<WorkspaceSection
				title={t`个人事实`}
				icon="user-sound"
				entries={factItems.map((item) => ({
					key: `fact:${item.id}`,
					title: item.text,
					subtitle: factCategoryLabel(item.category),
					date: item.updatedAt,
					onPress: () => router.push(routes.career("knowledge")),
				}))}
				loading={facts.isPending}
				total={factItems.length}
				error={facts.isError}
				empty={t`还没有保存的个人事实。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`管理个人事实`}
				onEmptyAction={() => router.push(routes.career("knowledge"))}
				onMore={() => {}}
				onRetry={() => void facts.refetch()}
			/>
			<WorkspaceSection
				title={t`优势画像`}
				icon="user-sound"
				entries={insightItems.map((item) => ({
					key: `insight:${item.id}`,
					title: item.title,
					subtitle: item.evidenceState === "changed" ? t`依据已变化` : t`已保存的画像`,
					date: item.createdAt,
					onPress: () => router.push("/(tabs)/profile-insights"),
				}))}
				loading={insights.isPending}
				total={insightItems.length}
				error={insights.isError}
				empty={t`还没有保存的优势画像。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`整理个人经历`}
				onEmptyAction={() => router.push("/(tabs)/profile-insights")}
				onMore={() => {}}
				onRetry={() => void insights.refetch()}
			/>
			<WorkspaceSection
				title={t`求职进度`}
				icon="kanban"
				entries={applicationItems.map((item) => ({
					key: item.id,
					title: item.company || t`求职岗位`,
					subtitle: item.role,
					date: item.updatedAt,
					onPress: () => router.push(routes.application(item.id)),
				}))}
				loading={applications.isPending}
				total={applications.data?.length ?? 0}
				error={applications.isError}
				empty={t`还没有岗位进度记录。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`打开求职看板`}
				onEmptyAction={() => router.push(routes.applications("board"))}
				onMore={() => {}}
				onRetry={() => void applications.refetch()}
			/>
			<WorkspaceSection
				title={t`我提交的反馈`}
				icon="chat-text"
				entries={feedbackItems.map((item) => ({
					key: item.id,
					title: feedbackLabel(item.understandingLevel),
					subtitle: item.categories.length ? item.categories.map(feedbackCategoryLabel).join("、") : t`未选择问题类别`,
					date: item.createdAt,
				}))}
				loading={feedback.isPending}
				total={feedbackTotal}
				error={feedback.isError}
				empty={t`还没有提交过反馈。`}
				moreLabel={t`查看全部`}
				emptyActionLabel={t`提交反馈`}
				onEmptyAction={() => router.push("/(tabs)/product-feedback")}
				hasMore={feedback.hasNextPage}
				loadingMore={feedback.isFetchingNextPage}
				onMore={() => feedback.fetchNextPage()}
				onRetry={() => void feedback.refetch()}
			/>
			<Card style={{ gap: space.s2 }}>
				<Text weight={600}>
					<Trans>账户与设置</Trans>
				</Text>
				<Pressable onPress={() => router.push(routes.settings("account"))}>
					<Text color="accentText">
						<Trans>账号设置</Trans>
					</Text>
				</Pressable>
				<Pressable onPress={() => router.push(routes.settings("profile"))}>
					<Text color="accentText">
						<Trans>个人资料设置</Trans>
					</Text>
				</Pressable>
				<Pressable onPress={() => router.push(routes.settings("ai"))}>
					<Text color="accentText">
						<Trans>AI 服务设置</Trans>
					</Text>
				</Pressable>
			</Card>
		</Screen>
	);
}
