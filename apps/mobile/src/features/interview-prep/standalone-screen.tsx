import type { RouterOutput } from "@/api/client";
import { t } from "@lingui/core/macro";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { InterviewPrepScreen } from "./screen";
import { client } from "@/api/client";
import { getAccountScope } from "@/auth/session";
import { Button, Card, Screen, Text, useTheme } from "@/ui";

type Item = RouterOutput["jobReadings"]["list"]["items"][number];
type Reading = RouterOutput["jobReadings"]["analyze"];

export function StandaloneInterviewPrepScreen() {
	const scope = getAccountScope();
	const router = useRouter();
	const { jobReadingId: requestedReadingId, prepId: requestedPrepId } = useLocalSearchParams<{
		jobReadingId?: string;
		prepId?: string;
	}>();
	const { space } = useTheme();
	const [items, setItems] = useState<Item[]>([]);
	const [loadedScope, setLoadedScope] = useState<string | null>(null);
	const [reading, setReading] = useState<Reading | null>(null);
	const [readingScope, setReadingScope] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [errorScope, setErrorScope] = useState<string | null>(null);
	const [loadError, setLoadError] = useState(false);
	const [loadErrorScope, setLoadErrorScope] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [loadAttempt, setLoadAttempt] = useState(0);
	useEffect(() => {
		if (!scope) return;
		let active = true;
		void client.jobReadings
			.list({}, { context: { scope } })
			.then((result) => {
				if (active && getAccountScope() === scope) {
					setItems(result.items);
					setLoadedScope(scope);
					if (requestedReadingId && result.items.some((item) => item.id === requestedReadingId)) {
						void client.jobReadings
							.get({ id: requestedReadingId }, { context: { scope } })
							.then((value) => {
								if (active && getAccountScope() === scope) {
									setReading(value);
									setReadingScope(scope);
								}
							})
							.catch(() => {
								if (active && getAccountScope() === scope) {
									setLoadError(true);
									setLoadErrorScope(scope);
								}
							});
					}
				}
			})
			.catch(() => {
				if (active && getAccountScope() === scope) {
					setLoadError(true);
					setLoadErrorScope(scope);
					setLoadedScope(scope);
				}
			});
		return () => {
			active = false;
		};
	}, [scope, loadAttempt, requestedReadingId]);
	const loading = Boolean(scope && loadedScope !== scope);
	const visibleReading =
		readingScope === scope && (!requestedReadingId || reading?.id === requestedReadingId) ? reading : null;
	const visibleItems = loadedScope === scope ? items : [];
	const visibleError = errorScope === scope ? error : "";
	const visibleLoadError = loadErrorScope === scope && loadError;
	const hasRequestedReading = visibleItems.some((item) => item.id === requestedReadingId);
	const openingDeepLink = Boolean(requestedReadingId && hasRequestedReading && !visibleReading && !visibleLoadError);
	const unavailableDeepLink = Boolean(
		scope && requestedReadingId && loadedScope === scope && !loading && !visibleLoadError && !hasRequestedReading,
	);
	if (visibleReading && scope)
		return (
			<Screen>
				<Button
					variant="ghost"
					label={t`返回岗位列表`}
					onPress={() => {
						setReading(null);
						router.setParams({ jobReadingId: undefined, prepId: undefined });
					}}
				/>
				<InterviewPrepScreen reading={visibleReading} scope={scope} initialPrepId={requestedPrepId} />
			</Screen>
		);
	return (
		<Screen contentStyle={{ gap: space.s4 }}>
			<Text variant="title" accessibilityRole="header">
				{t`面试准备`}
			</Text>
			<Text color="ink3">{t`选择已保存的岗位解读。生成前可核对发送内容和 AI 服务，练习保存后可再次打开。`}</Text>
			{!scope ? (
				<Card>
					<Text>{t`请先登录，再选择已保存的岗位解读。`}</Text>
				</Card>
			) : null}
			{visibleError ? <Text color="danger">{visibleError}</Text> : null}
			{scope && loading ? <Text color="ink3">{t`正在读取已保存的岗位解读…`}</Text> : null}
			{openingDeepLink ? <Text color="ink3">{t`正在打开已保存的面试准备…`}</Text> : null}
			{scope && visibleLoadError && !loading ? (
				<Card>
					<Text color="danger">{t`暂时无法读取已保存的岗位解读。`}</Text>
					<Button
						variant="secondary"
						label={t`重新读取`}
						onPress={() => {
							setLoadError(false);
							setLoadErrorScope(null);
							setLoadedScope(null);
							setLoadAttempt((attempt) => attempt + 1);
						}}
					/>
				</Card>
			) : null}
			{unavailableDeepLink ? (
				<Card>
					<Text variant="label">{t`这条岗位解读当前不可用`}</Text>
					<Text color="ink3">
						{t`它可能已被删除，或当前账号无权访问。请选择其他已保存的岗位解读，或重新解读新的招聘启事。`}
					</Text>
					<Button
						variant="secondary"
						label={t`查看已保存的岗位列表`}
						onPress={() => router.setParams({ jobReadingId: undefined, prepId: undefined })}
					/>
					<Button
						label={t`前往招聘启事解读`}
						onPress={() => router.push({ pathname: "/(tabs)/reading", params: { returnTo: "/interview-prep" } })}
					/>
				</Card>
			) : null}
			{scope && !loading && visibleItems.length === 0 && !visibleLoadError && !unavailableDeepLink ? (
				<Card>
					<Text variant="label">{t`还没有已保存的岗位解读`}</Text>
					<Text color="ink3">{t`先完成招聘启事解读并保存，再回来继续准备。`}</Text>
					<Button
						label={t`前往招聘启事解读`}
						onPress={() => router.push({ pathname: "/(tabs)/reading", params: { returnTo: "/interview-prep" } })}
					/>
				</Card>
			) : null}
			{visibleItems.map((item) => (
				<Pressable
					key={item.id}
					disabled={busy}
					onPress={async () => {
						const accountScope = scope;
						if (!accountScope) return;
						setBusy(true);
						setError("");
						try {
							const value = await client.jobReadings.get({ id: item.id }, { context: { scope: accountScope } });
							if (getAccountScope() === accountScope) {
								setReading(value);
								setReadingScope(accountScope);
							}
						} catch {
							setError(t`无法打开这条岗位解读，请重试或选择其他记录。`);
							setErrorScope(accountScope);
						} finally {
							setBusy(false);
						}
					}}
				>
					<Card>
						<View style={{ gap: space.s2 }}>
							<Text variant="label" numberOfLines={3}>
								{item.posting || t`岗位解读`}
							</Text>
							<Text variant="caption" color="ink3">
								{t`保存于 ${new Date(item.createdAt).toLocaleString()}`}
							</Text>
						</View>
					</Card>
				</Pressable>
			))}
		</Screen>
	);
}
