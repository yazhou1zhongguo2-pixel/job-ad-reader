import type { Fact } from "@/features/career/hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { aiDestination } from "@reactive-resume/ai/types";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { cn } from "@reactive-resume/utils/style";
import { displayAsLabel } from "./display-as";
import { client } from "@/libs/orpc/client";

type Provider = Awaited<ReturnType<typeof client.aiProviders.list>>[number];
type Preview = Awaited<ReturnType<typeof client.profileInsights.preview>>;
type Draft = Awaited<ReturnType<typeof client.profileInsights.generate>>;
type Saved = Awaited<ReturnType<typeof client.profileInsights.list>>[number];

const box = "rounded-md border border-line bg-raised p-3";
const categoryNames: Record<string, string> = {
	accomplishment: "成果",
	experience: "经历",
	skill: "技能",
	preference: "偏好",
};

function providerDescription(provider: Provider) {
	return provider.label;
}

function safeError(error: unknown) {
	const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
	const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
	if (code === "CONFLICT") return "所选事实或 AI 服务配置已变化。没有保存，请重新检查并预览。";
	if (code === "NOT_FOUND") return "所选事实已不可用。请选择仍启用且共享的事实后重试。";
	if (code === "BAD_REQUEST") return "请求未被接受。请检查所选事实和服务配置后重试；当前选择仍保留。";
	if (code === "BAD_GATEWAY" && message === "The profile draft contains evidence that cannot be verified.")
		return "模型草稿中的引用无法与所选事实核对，草稿未保存。请重试或调整选择。";
	if (code === "BAD_GATEWAY" && message === "Profile response structure invalid.")
		return "无法读取模型返回的画像结构，草稿未保存。请重试或更换模型。";
	if (code === "BAD_GATEWAY") return "AI 服务未能完成画像生成，草稿未保存。请检查服务状态后重试；当前选择仍保留。";
	return "操作未完成。所选事实仍保留，可以检查后重试。";
}

/** Explicit, per-account flow. Only selected shared facts go to profileInsights.generate. */
export function ProfileInsightsPanel({
	accountId,
	facts,
	defaultOpen = false,
}: {
	accountId: string | null;
	facts: Fact[];
	defaultOpen?: boolean;
}) {
	return (
		<ProfileInsightsPanelForAccount
			key={accountId ?? "anonymous"}
			accountId={accountId}
			facts={facts}
			defaultOpen={defaultOpen}
		/>
	);
}

function ProfileInsightsPanelForAccount({
	accountId,
	facts,
	defaultOpen,
}: {
	accountId: string | null;
	facts: Fact[];
	defaultOpen: boolean;
}) {
	const identity = accountId ?? "anonymous";
	const identityRef = useRef(identity);
	const [open, setOpen] = useState(defaultOpen);
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [provider, setProvider] = useState<Provider | null>(null);
	const [providerBusy, setProviderBusy] = useState(false);
	const [providerError, setProviderError] = useState("");
	const [preview, setPreview] = useState<Preview | null>(null);
	const [previewIds, setPreviewIds] = useState<string[]>([]);
	const [consent, setConsent] = useState(false);
	const [draft, setDraft] = useState<Draft | null>(null);
	const [title, setTitle] = useState("我的优势画像");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState<Saved[]>([]);
	const [savedBusy, setSavedBusy] = useState(Boolean(accountId));
	const [savedError, setSavedError] = useState("");
	const candidates = useMemo(
		() => facts.filter((fact) => fact.status === "active" && fact.applicationId === null),
		[facts],
	);
	const selected = candidates.filter((fact) => selectedIds.includes(fact.id));
	const selectedById = new Map(selected.map((fact) => [fact.id, fact]));
	const currentPreviewFacts = previewIds.flatMap((id) => {
		const fact = selectedById.get(id);
		return fact ? [{ id: fact.id, text: fact.text, category: fact.category }] : [];
	});
	const selectedStillMatches =
		currentPreviewFacts.length === previewIds.length &&
		JSON.stringify(currentPreviewFacts) === JSON.stringify(preview?.facts ?? []);
	const previewCurrent = Boolean(
		preview &&
		JSON.stringify([...selectedIds].sort()) === JSON.stringify([...previewIds].sort()) &&
		selectedStillMatches,
	);
	const destination = provider ? aiDestination(provider) : "";

	useEffect(() => {
		if (!accountId) return;
		let current = true;
		void client.profileInsights
			.list({}, { context: { accountId } })
			.then((items) => {
				if (current && identityRef.current === identity) setSaved(items);
			})
			.catch(() => {
				if (current && identityRef.current === identity) setSavedError("暂时无法读取已保存的画像。");
			})
			.finally(() => {
				if (current && identityRef.current === identity) setSavedBusy(false);
			});
		return () => {
			current = false;
		};
	}, [identity, accountId]);

	const readProvider = async () => {
		if (!accountId) throw new Error("登录后才能读取 AI 服务配置。");
		const profile = await client.auth.getProfile({}, { context: { accountId } });
		if (profile.id !== accountId) throw new Error("账号已切换，请重新打开画像工具。");
		const providers = await client.aiProviders.list({}, { context: { accountId } });
		const usable = providers.filter((item) => item.enabled && item.testStatus === "success");
		const selectedProvider = usable.find((item) => item.managed) ?? usable[0];
		if (!selectedProvider) throw new Error("当前账号没有已测试可用的 AI 服务。请先到账号设置中配置；资料尚未发送。");
		if (!selectedProvider.recipientVersion) throw new Error("AI 服务信息不完整。请更新服务后重试；资料尚未发送。");
		return selectedProvider;
	};
	const refreshProvider = async () => {
		setProviderBusy(true);
		setProviderError("");
		try {
			const next = await readProvider();
			if (identityRef.current !== identity) return;
			setProvider(next);
			return next;
		} catch (cause) {
			if (identityRef.current === identity)
				setProviderError(cause instanceof Error ? cause.message : "读取 AI 服务失败。资料尚未发送。");
		} finally {
			if (identityRef.current === identity) setProviderBusy(false);
		}
	};

	const setFactSelected = (id: string, checked: boolean) => {
		setSelectedIds((current) => {
			if (checked) return current.includes(id) ? current : [...current, id];
			return current.filter((item) => item !== id);
		});
		setPreview(null);
		setDraft(null);
		setConsent(false);
		setError("");
	};
	const doPreview = async () => {
		if (!accountId || selected.length === 0) return;
		setBusy(true);
		setError("");
		setPreview(null);
		setDraft(null);
		setConsent(false);
		try {
			const actualProvider = await refreshProvider();
			if (!actualProvider || identityRef.current !== identity) return;
			const result = await client.profileInsights.preview(
				{ factIds: selected.map((fact) => fact.id) },
				{ context: { accountId } },
			);
			if (identityRef.current !== identity) return;
			setPreview(result);
			setPreviewIds(selected.map((fact) => fact.id));
		} catch (cause) {
			if (identityRef.current === identity) setError(safeError(cause));
		} finally {
			if (identityRef.current === identity) setBusy(false);
		}
	};
	const generate = async () => {
		if (!accountId || !preview || !previewCurrent || !provider || !consent) return;
		setBusy(true);
		setError("");
		const requestIdentity = identity;
		try {
			const currentProvider = await readProvider();
			if (aiDestination(currentProvider) !== destination)
				throw Object.assign(new Error("DESTINATION_CHANGED"), { code: "CONFLICT" });
			const result = await client.profileInsights.generate(
				{
					factIds: preview.facts.map((fact) => fact.id),
					expectedVersion: preview.version,
					confirmed: true,
					destination,
				},
				{ context: { accountId, aiDestination: destination } },
			);
			if (identityRef.current !== requestIdentity) return;
			setDraft(result);
		} catch (cause) {
			if (identityRef.current === requestIdentity) {
				setError(safeError(cause));
				if (cause && typeof cause === "object" && "code" in cause && cause.code === "CONFLICT") {
					setPreview(null);
					setConsent(false);
					setProvider(null);
				}
			}
		} finally {
			if (identityRef.current === requestIdentity) setBusy(false);
		}
	};
	const saveDraft = async () => {
		if (!accountId || !draft || !previewCurrent || !title.trim()) return;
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
				{ context: { accountId } },
			);
			if (identityRef.current !== identity) return;
			setSaved((items) => [result, ...items.filter((item) => item.id !== result.id)]);
			setSavedError("");
			setDraft(null);
			setPreview(null);
			setSelectedIds([]);
			setConsent(false);
		} catch (cause) {
			if (identityRef.current === identity) setError(safeError(cause));
		} finally {
			if (identityRef.current === identity) setBusy(false);
		}
	};
	const removeSaved = async (item: Saved) => {
		if (!accountId || !window.confirm(`永久删除“${item.title}”及其保存的事实快照？`)) return;
		try {
			await client.profileInsights.delete({ id: item.id }, { context: { accountId } });
			if (identityRef.current === identity) setSaved((items) => items.filter((row) => row.id !== item.id));
		} catch {
			if (identityRef.current === identity) setError("删除失败。画像没有被更改。");
		}
	};

	return (
		<section
			className="lb-profile-panel rounded-xl border border-accent/40 bg-surface p-4 sm:p-5"
			aria-labelledby="profile-insights-title"
			data-lb-section="profile-insights-tool"
		>
			<div className="lb-profile-heading flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 id="profile-insights-title" className="text-lg font-semibold">
						我的事实与优势画像
					</h2>
					<p className="mt-1 max-w-3xl text-sm leading-5 text-ink-2">
						只使用你勾选并启用共享的事实生成草稿。不会自动附加简历、岗位资料或其他未选择的内容。
					</p>
				</div>
				<Button variant="secondary" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
					{open ? "收起" : "打开画像工具"}
				</Button>
			</div>
			{open && (
				<div
					className="lb-profile-flow mt-4 grid gap-4"
					data-lb-section="profile-insights-flow"
					data-has-preview={preview ? "true" : "false"}
				>
					{!accountId ? (
						<p role="alert" className="text-sm text-danger-text">
							请先登录。你的选择不会发送或保存。
						</p>
					) : (
						<>
							<div className="lb-profile-step lb-profile-step--selection grid gap-2" data-lb-step="select-facts">
								<h3 className="text-sm font-semibold">1. 选择愿意用于画像的共享事实</h3>
								{candidates.length > 0 && (
									<>
										<p className="text-sm text-ink-2">
											以下事实已设置为共享，可供画像工具选择；共享权限不会因勾选而改变。
										</p>
										<p aria-live="polite" className="rounded-md bg-sunken px-3 py-2 text-sm font-medium">
											本次选择：{selected.length} / {candidates.length} 条 ·{" "}
											{selected.length ? "已选择" : "尚未选择事实"}
										</p>
									</>
								)}
								{candidates.length === 0 ? (
									<p className="lb-profile-empty text-sm text-ink-2">当前没有可用事实。先添加或启用共享事实。</p>
								) : (
									candidates.map((fact) => (
										// oxlint-disable-next-line jsx-a11y/label-has-associated-control -- Base UI Checkbox is the control; this label provides the full-row touch target.
										<label
											key={fact.id}
											aria-label={`选择事实：${fact.text}`}
											data-selected={selectedIds.includes(fact.id)}
											className={cn(
												box,
												"flex cursor-pointer items-start gap-2.5 text-sm transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25",
												selectedIds.includes(fact.id) && "border-accent bg-accent-soft",
											)}
										>
											<Checkbox
												checked={selectedIds.includes(fact.id)}
												disabled={!selectedIds.includes(fact.id) && selectedIds.length >= 20}
												aria-label={`选择事实：${fact.text}`}
												onCheckedChange={(checked) => setFactSelected(fact.id, checked === true)}
												className="mt-0.5 size-5 shrink-0"
											/>
											<span>
												<span className="block text-ink">{fact.text}</span>
												<span className="mt-1 block text-xs text-ink-3">{categoryNames[fact.category] ?? "事实"}</span>
											</span>
										</label>
									))
								)}
							</div>
							<div
								className="lb-profile-step lb-profile-step--preview grid gap-2 rounded-md border border-line bg-sunken p-3"
								data-lb-step="preview"
							>
								<h3 className="text-sm font-semibold">2. 预览事实和 AI 服务</h3>
								{provider && <p className="text-sm text-ink-2">本次使用的 AI 服务：{providerDescription(provider)}</p>}
								{providerError && (
									<p role="alert" className="text-sm text-danger-text">
										{providerError}
									</p>
								)}
								{preview && (
									<div className="grid gap-2" aria-label="已选事实预览">
										{preview.facts.map((fact) => (
											<p key={fact.id} className={box + " text-sm whitespace-pre-wrap"}>
												{fact.text}
											</p>
										))}
										<p className="text-xs text-ink-3">
											预览只从数据库读取，没有发送给 AI。选中内容或服务变化后必须重新预览。
										</p>
									</div>
								)}
								<Button
									variant={selected.length ? "primary" : "secondary"}
									size="sm"
									disabled={!selected.length || busy || providerBusy}
									loading={busy || providerBusy}
									onClick={() => void doPreview()}
								>
									预览所选内容
								</Button>
								{!selected.length && <p className="text-sm text-ink-2">先勾选至少一条事实，才能生成本次选择的预览。</p>}
							</div>
							{preview && (
								<div
									className="lb-profile-step lb-profile-step--consent border-warning/50 bg-warning-soft grid gap-2 rounded-md border p-3"
									data-lb-step="confirm-send"
								>
									<h3 className="text-sm font-semibold">3. 确认发送并生成草稿</h3>
									<p className="text-sm leading-5">
										将仅把上方逐条列出的事实发送至{" "}
										<strong>{provider ? providerDescription(provider) : "所示 AI 服务"}</strong>
										，用于整理优势线索。服务商可能按其政策保留数据或收费。草稿不会自动保存。
									</p>
									<label className="flex items-start gap-2 text-sm">
										<input
											type="checkbox"
											checked={consent}
											disabled={!previewCurrent}
											onChange={(event) => setConsent(event.target.checked)}
										/>
										<span>我确认向所示 AI 服务发送这些事实。</span>
									</label>
									{!previewCurrent && (
										<p role="alert" className="text-sm text-danger-text">
											选择或事实内容已变化，请重新预览。
										</p>
									)}
									<Button disabled={!consent || !previewCurrent || busy} loading={busy} onClick={() => void generate()}>
										生成待确认草稿
									</Button>
								</div>
							)}
							{error && (
								<p role="alert" className="text-sm text-danger-text">
									{error}
								</p>
							)}
							{draft && previewCurrent && (
								<div
									className="lb-profile-step lb-profile-step--review grid gap-3 rounded-md border border-line bg-raised p-4"
									data-lb-step="review-save"
								>
									<h3 className="text-base font-semibold">4. 核对后保存</h3>
									<p className="text-sm text-ink-2">{draft.data.summary}</p>
									{draft.data.strengths.map((strength, index) => (
										<article
											key={`${strength.capability}-${index}`}
											className="grid gap-1 rounded-md border border-line p-3"
										>
											<p className="font-semibold">{strength.capability}</p>
											<ul className="grid gap-1 text-sm text-ink-2">
												{strength.evidence.map((item, evidenceIndex) => (
													<li key={`${item.factId}-${evidenceIndex}`}>
														证据：<q>{item.quote}</q> · 适合展示的场景：{displayAsLabel(strength.displayAs)}
													</li>
												))}
											</ul>
										</article>
									))}
									{draft.data.pendingQuestions.length > 0 && (
										<div className="text-sm">
											<p className="font-semibold">待确认</p>
											<ul className="list-disc ps-5">
												{draft.data.pendingQuestions.map((question) => (
													<li key={question}>{question}</li>
												))}
											</ul>
										</div>
									)}
									<label className="grid gap-1 text-sm">
										画像名称
										<input
											className="h-9 rounded-md border border-control-border bg-surface px-2"
											maxLength={120}
											value={title}
											onChange={(event) => setTitle(event.target.value)}
										/>
									</label>
									<p className="text-xs text-ink-3">
										保存后会保留这次引用的事实快照。修改事实会标记为“依据已变化”；明确忘记所引用事实会删除依赖它的已保存画像。
									</p>
									<Button
										disabled={!title.trim() || !previewCurrent || busy}
										loading={busy}
										onClick={() => void saveDraft()}
									>
										我已核对并保存画像
									</Button>
								</div>
							)}
							<div className="lb-profile-saved grid gap-2 border-t border-line pt-4" data-lb-section="saved-profiles">
								<div className="flex items-center justify-between gap-2">
									<h3 className="text-sm font-semibold">已保存的优势画像</h3>
									<Button
										variant="ghost"
										size="sm"
										onClick={() => {
											if (!accountId) return;
											setSavedBusy(true);
											void client.profileInsights
												.list({}, { context: { accountId } })
												.then((items) => {
													setSaved(items);
													setSavedError("");
												})
												.catch(() => setSavedError("暂时无法刷新。"))
												.finally(() => setSavedBusy(false));
										}}
									>
										刷新
									</Button>
								</div>
								{savedBusy && <p className="text-sm text-ink-3">正在读取…</p>}
								{savedError && (
									<p role="alert" className="text-sm text-danger-text">
										{savedError}
									</p>
								)}
								{saved.map((item) => (
									<details key={item.id} className={box}>
										<summary className="cursor-pointer text-sm font-semibold">
											{item.title} · {item.evidenceState === "current" ? "依据匹配" : "依据已变化"}
										</summary>
										<div className="mt-2 grid gap-2 text-sm">
											<p>{item.data.summary}</p>
											{item.data.strengths.map((strength, index) => (
												<p key={`${strength.capability}-${index}`}>
													{strength.capability}（{displayAsLabel(strength.displayAs)}）：
													{strength.evidence.map((evidence) => `“${evidence.quote}”`).join("；")}
												</p>
											))}
											{item.data.pendingQuestions.length > 0 && <p>待确认：{item.data.pendingQuestions.join("；")}</p>}
											<p className="text-xs text-ink-3">
												保存快照：{item.sourceFacts.map((fact) => fact.text).join("；")}
											</p>
											<Button
												variant="ghost"
												size="sm"
												className="justify-self-start text-danger-text"
												onClick={() => void removeSaved(item)}
											>
												删除画像及其保存快照
											</Button>
										</div>
									</details>
								))}
								{!savedBusy && saved.length === 0 && <p className="text-sm text-ink-3">还没有保存的画像。</p>}
							</div>
						</>
					)}
				</div>
			)}
		</section>
	);
}
