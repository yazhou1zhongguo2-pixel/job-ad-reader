import type { RouterOutput } from "@/api/client";
import type { Fact } from "@/features/career/hooks";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { AI_PROVIDER_DEFAULT_BASE_URLS } from "@reactive-resume/ai/defaults";
import { aiDestination } from "@reactive-resume/ai/types";
import { displayAsLabel } from "./display-as";
import { client } from "@/api/client";
import { getAccountScope, useSession } from "@/auth/session";
import { useProfile } from "@/features/settings/queries";
import { Banner, Button, Card, ConfirmDialog, Text, TextField, useTheme } from "@/ui";

type Preview = RouterOutput["profileInsights"]["preview"];
type Draft = RouterOutput["profileInsights"]["generate"];
type Saved = RouterOutput["profileInsights"]["list"][number];
type Provider = RouterOutput["aiProviders"]["list"][number];

function providerHost(provider: Provider) {
	const baseURL = provider.baseURL || AI_PROVIDER_DEFAULT_BASE_URLS[provider.provider] || "";
	try {
		return new URL(baseURL).host || null;
	} catch {
		return null;
	}
}

function destinationText(provider: Provider) {
	return provider.label;
}

function safeError(error: unknown) {
	const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
	if (code === "CONFLICT") return "所选事实或 AI 服务配置已变化。没有生成，请重新预览并确认。";
	if (code === "NOT_FOUND") return "所选事实已不可用。请重新选择仍启用且共享的事实。";
	if (code === "BAD_REQUEST") return "资料不足以支持可靠画像。当前选择仍保留，请检查或补充事实。";
	if (code === "BAD_GATEWAY") return "AI 服务未能返回可核对的画像草稿。没有保存，当前选择仍保留。";
	return "操作未完成。当前选择仍保留，请检查连接后重试。";
}

const snapshot = (facts: Array<{ id: string; text: string; category: string }>) =>
	JSON.stringify(facts.map(({ id, text, category }) => ({ id, text, category })));

/** Reset the working draft at the component boundary whenever the account/server changes. */
export function ProfileInsightsPanel({ facts }: { facts: Fact[] }) {
	const session = useSession();
	const account = useProfile();
	const scope = getAccountScope();
	return (
		<ProfileInsightsPanelBound
			key={`${session.server}:${account.data?.id ?? "none"}`}
			facts={facts}
			accountId={account.data?.id ?? null}
			signedIn={session.status === "signed-in"}
			server={session.server}
			scope={scope}
		/>
	);
}

function ProfileInsightsPanelBound({
	facts,
	accountId,
	signedIn,
	server,
	scope,
}: {
	facts: Fact[];
	accountId: string | null;
	signedIn: boolean;
	server: string;
	scope: string | null;
}) {
	const { t } = useLingui();
	const categoryNames: Record<Fact["category"], string> = {
		accomplishment: t`成果`,
		experience: t`经历`,
		skill: t`技能`,
		preference: t`偏好`,
	};
	const { colors, space } = useTheme();
	const identity = signedIn && accountId && scope ? `${server}:${accountId}:${scope}` : `${server}:signed-out`;
	const identityRef = useRef(identity);
	const candidates = useMemo(
		() => facts.filter((fact) => fact.status === "active" && fact.applicationId === null),
		[facts],
	);
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [provider, setProvider] = useState<Provider | null>(null);
	const [preview, setPreview] = useState<Preview | null>(null);
	const [previewIds, setPreviewIds] = useState<string[]>([]);
	const [confirmed, setConfirmed] = useState(false);
	const [draft, setDraft] = useState<Draft | null>(null);
	const [title, setTitle] = useState("我的优势画像");
	const [saved, setSaved] = useState<Saved[]>([]);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [savedError, setSavedError] = useState("");
	const [deleteTarget, setDeleteTarget] = useState<Saved | null>(null);
	const selected = candidates.filter((fact) => selectedIds.includes(fact.id));
	const previewCurrent = Boolean(
		preview &&
		JSON.stringify([...selectedIds].sort()) === JSON.stringify([...previewIds].sort()) &&
		snapshot(selected) === snapshot(preview.facts),
	);
	const destination = provider ? aiDestination(provider) : "";
	const currentScope = scope ?? undefined;

	useLayoutEffect(() => {
		identityRef.current = identity;
	}, [identity]);
	useEffect(() => {
		if (!signedIn || !accountId || !scope) return;
		let live = true;
		const requestIdentity = identity;
		void client.profileInsights
			.list({}, { context: { scope } })
			.then((items) => {
				if (live && identityRef.current === requestIdentity) setSaved(items);
			})
			.catch(() => {
				if (live && identityRef.current === requestIdentity) setSavedError("暂时无法读取已保存的画像。");
			});
		return () => {
			live = false;
		};
	}, [identity, signedIn, accountId, scope]);

	const readProvider = async () => {
		if (!currentScope || !accountId) throw new Error("登录后才能读取 AI 设置。");
		const profile = await client.auth.getProfile({}, { context: { scope: currentScope } });
		if (profile.id !== accountId || identityRef.current !== identity) throw new Error("账号已切换。");
		const providers = await client.aiProviders.list({}, { context: { scope: currentScope } });
		const usable = providers.filter((item) => item.enabled && item.testStatus === "success");
		const chosen = usable.find((item) => item.managed) ?? usable[0];
		if (!chosen || !chosen.recipientVersion) throw new Error("当前账号没有已测试可用的 AI 服务。资料尚未发送。");
		if (!providerHost(chosen)) throw new Error("AI 服务没有可核对的主机地址。请检查服务设置；资料尚未发送。");
		return chosen;
	};
	const refreshSaved = async () => {
		if (!currentScope) return;
		const requestIdentity = identity;
		try {
			const items = await client.profileInsights.list({}, { context: { scope: currentScope } });
			if (identityRef.current === requestIdentity) {
				setSaved(items);
				setSavedError("");
			}
		} catch {
			if (identityRef.current === requestIdentity) setSavedError("暂时无法读取已保存的画像。");
		}
	};
	const toggle = (id: string) => {
		setSelectedIds((old) => (old.includes(id) ? old.filter((item) => item !== id) : [...old, id]));
		setPreview(null);
		setPreviewIds([]);
		setDraft(null);
		setConfirmed(false);
		setError("");
	};
	const makePreview = async () => {
		if (!currentScope || !selected.length || selected.length > 20) return;
		const requestIdentity = identity;
		setBusy(true);
		setError("");
		setDraft(null);
		setConfirmed(false);
		try {
			const nextProvider = await readProvider();
			const result = await client.profileInsights.preview(
				{ factIds: selected.map((fact) => fact.id) },
				{ context: { scope: currentScope } },
			);
			if (identityRef.current !== requestIdentity) return;
			setProvider(nextProvider);
			setPreview(result);
			setPreviewIds(selected.map((fact) => fact.id));
		} catch (cause) {
			if (identityRef.current === requestIdentity) setError(safeError(cause));
		} finally {
			if (identityRef.current === requestIdentity) setBusy(false);
		}
	};
	const generate = async () => {
		if (!currentScope || !preview || !previewCurrent || !provider || !confirmed) return;
		const requestIdentity = identity;
		setBusy(true);
		setError("");
		try {
			const latest = await readProvider();
			if (aiDestination(latest) !== destination) {
				setPreview(null);
				setConfirmed(false);
				throw Object.assign(new Error("Destination changed"), { code: "CONFLICT" });
			}
			const result = await client.profileInsights.generate(
				{
					factIds: preview.facts.map((fact) => fact.id),
					expectedVersion: preview.version,
					confirmed: true,
					destination,
				},
				{ context: { scope: currentScope, aiDestination: destination } },
			);
			if (identityRef.current === requestIdentity) setDraft(result);
		} catch (cause) {
			if (identityRef.current === requestIdentity) {
				setError(safeError(cause));
				if (cause && typeof cause === "object" && "code" in cause && cause.code === "CONFLICT") {
					setPreview(null);
					setPreviewIds([]);
					setConfirmed(false);
					setProvider(null);
				}
			}
		} finally {
			if (identityRef.current === requestIdentity) setBusy(false);
		}
	};
	const save = async () => {
		if (!currentScope || !draft || !preview || !previewCurrent || !title.trim()) return;
		const requestIdentity = identity;
		setBusy(true);
		setError("");
		try {
			const result = await client.profileInsights.save(
				{
					factIds: draft.facts.map((fact) => fact.id),
					expectedVersion: draft.version,
					confirmed: true,
					title: title.trim(),
					data: draft.data,
				},
				{ context: { scope: currentScope } },
			);
			if (identityRef.current !== requestIdentity) return;
			setSaved((items) => [result, ...items.filter((item) => item.id !== result.id)]);
			setSavedError("");
			setSelectedIds([]);
			setPreview(null);
			setPreviewIds([]);
			setDraft(null);
			setConfirmed(false);
		} catch (cause) {
			if (identityRef.current === requestIdentity) setError(safeError(cause));
		} finally {
			if (identityRef.current === requestIdentity) setBusy(false);
		}
	};
	const removeSaved = async () => {
		if (!deleteTarget || !currentScope) return;
		const requestIdentity = identity;
		try {
			await client.profileInsights.delete({ id: deleteTarget.id }, { context: { scope: currentScope } });
			if (identityRef.current === requestIdentity)
				setSaved((items) => items.filter((item) => item.id !== deleteTarget.id));
		} catch {
			if (identityRef.current === requestIdentity) setError("删除画像失败，当前列表未更改。");
		} finally {
			setDeleteTarget(null);
		}
	};

	return (
		<View style={{ gap: space.s3, padding: space.s3, borderWidth: 1, borderColor: colors.line, borderRadius: 16 }}>
			<Text variant="title">{t`我的事实与优势画像`}</Text>
			<Text color="ink3">{t`仅使用你逐条选择的、已启用且共享的事实。不会附加其他事实、简历或申请资料。`}</Text>
			{!signedIn ? <Banner tone="warn" message={t`请先登录。尚未发送或保存任何内容。`} /> : null}
			{signedIn ? (
				<>
					<Text weight={600}>{t`1. 选择事实（最多 20 条）`}</Text>
					{candidates.map((fact) => {
						const checked = selectedIds.includes(fact.id);
						return (
							<Pressable
								key={fact.id}
								accessibilityRole="checkbox"
								accessibilityState={{ checked, disabled: busy }}
								disabled={busy}
								onPress={() => toggle(fact.id)}
								style={{
									padding: space.s3,
									gap: space.s1,
									borderWidth: 1,
									borderColor: checked ? colors.accent : colors.line,
									borderRadius: 12,
								}}
							>
								<Text weight={600}>
									{checked ? "☑" : "□"} {categoryNames[fact.category] ?? t`事实`}
								</Text>
								<Text>{fact.text}</Text>
							</Pressable>
						);
					})}
					{candidates.length === 0 ? (
						<Text color="ink3">{t`没有可用的共享事实。请先在 Knowledge 中添加或启用共享事实。`}</Text>
					) : null}
					<Button
						label={t`预览所选事实与 AI 服务`}
						variant="secondary"
						loading={busy}
						disabled={busy || selected.length === 0 || selected.length > 20}
						onPress={() => void makePreview()}
					/>
					{preview && provider ? (
						<Card style={{ gap: space.s2 }}>
							<Text weight={600}>{t`2. 预览与确认发送`}</Text>
							<Text>
								{t`目的地：`}
								{destinationText(provider)}
							</Text>
							<Text color="ink3">
								{t`版本：`}
								{preview.version.slice(0, 12)}
							</Text>
							{preview.facts.map((fact) => (
								<Text key={fact.id}>
									{categoryNames[fact.category] ?? t`事实`} · {fact.text}
								</Text>
							))}
							<Text color="ink3">{t`以上内容仅为本机预览。服务商可能依其政策保留数据或收费。所选内容或服务发生变化后，需重新预览。`}</Text>
							{!previewCurrent ? <Banner tone="warn" message={t`选择或事实内容已变化，请重新预览。`} /> : null}
							<Pressable
								accessibilityRole="checkbox"
								accessibilityState={{ checked: confirmed, disabled: !previewCurrent }}
								disabled={!previewCurrent}
								onPress={() => setConfirmed(!confirmed)}
								style={{ paddingVertical: space.s2 }}
							>
								<Text>
									{confirmed ? "☑" : "□"} {t`我确认只向此目的地发送上方事实以生成优势画像草稿。`}
								</Text>
							</Pressable>
							<Button
								label={t`生成待核对草稿`}
								loading={busy}
								disabled={busy || !confirmed || !previewCurrent}
								onPress={() => void generate()}
							/>
						</Card>
					) : null}
					{draft && previewCurrent ? (
						<Card style={{ gap: space.s2 }}>
							<Text variant="title">{t`3. 核对草稿后保存`}</Text>
							<Text>{draft.data.summary}</Text>
							{draft.data.strengths.map((item, index) => (
								<View
									key={`${item.capability}-${index}`}
									style={{
										padding: space.s2,
										borderWidth: 1,
										borderColor: colors.line,
										borderRadius: 12,
										gap: space.s1,
									}}
								>
									<Text weight={600}>{item.capability}</Text>
									{item.evidence.map((evidence, evidenceIndex) => (
										<Text key={`${evidence.factId}-${evidenceIndex}`}>
											{t`证据：`}
											{evidence.quote}
										</Text>
									))}
									<Text color="ink3">
										{t`适合展示的场景：`}
										{displayAsLabel(item.displayAs)}
									</Text>
								</View>
							))}
							{draft.data.pendingQuestions.map((question) => (
								<Text key={question} color="ink3">
									{t`待你补充：`}
									{question}
								</Text>
							))}
							<TextField label={t`画像名称`} value={title} onChangeText={setTitle} maxLength={120} editable={!busy} />
							<Text color="ink3">{t`保存后保留本次事实快照。修改事实会标记依据已变化；忘记被引用的事实会删除依赖它的画像。`}</Text>
							<Button
								label={t`我已核对并保存画像`}
								loading={busy}
								disabled={busy || !title.trim() || !previewCurrent}
								onPress={() => void save()}
							/>
						</Card>
					) : null}
					{error ? <Banner tone="danger" message={error} /> : null}
					<View style={{ borderTopWidth: 1, borderColor: colors.line, paddingTop: space.s3, gap: space.s2 }}>
						<Text variant="title">{t`已保存的优势画像`}</Text>
						<Button label={t`刷新画像列表`} variant="ghost" onPress={() => void refreshSaved()} />
						{savedError ? <Banner tone="danger" message={savedError} /> : null}
						{saved.map((item) => (
							<Card key={item.id} style={{ gap: space.s2 }}>
								<Text weight={600}>
									{item.title} · {item.evidenceState === "current" ? t`依据匹配` : t`依据已变化`}
								</Text>
								<Text>{item.data.summary}</Text>
								{item.data.strengths.map((strength, index) => (
									<Text key={`${strength.capability}-${index}`}>
										{strength.capability}（{displayAsLabel(strength.displayAs)}）：
										{strength.evidence.map((e) => `“${e.quote}”`).join("；")}
									</Text>
								))}
								<Text color="ink3">
									{t`保存的事实快照：`}
									{item.sourceFacts.map((fact) => fact.text).join("；")}
								</Text>
								<Button label={t`删除此画像`} variant="dangerOutline" onPress={() => setDeleteTarget(item)} />
							</Card>
						))}
						{saved.length === 0 ? <Text color="ink3">{t`还没有保存的画像。`} </Text> : null}
					</View>
				</>
			) : null}
			<ConfirmDialog
				open={!!deleteTarget}
				title={t`删除已保存画像？`}
				message={t`这会删除画像及其保存的事实快照，不会删除 Knowledge 事实。`}
				confirmLabel={t`删除画像`}
				destructive
				onConfirm={() => void removeSaved()}
				onCancel={() => setDeleteTarget(null)}
			/>
		</View>
	);
}
