import type { IconName } from "@reactive-resume/ui/components/icon";
import type { Editor } from "@tiptap/react";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { aiModelForTask } from "@reactive-resume/ai/task-models";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { AiResultUsage } from "@/features/ai/usage";
import { SetUpAi } from "@/features/assistant/provider-setup";
import { useHasUsableAiProvider } from "@/features/settings/integrations/hooks/use-has-usable-ai-provider";
import { getOrpcErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

type Action = "verb" | "result" | "shorter" | "posting" | "warmer" | "custom";

type ImproveRequest = {
	aiProviderId: string;
	includeProvenance: true;
	action: Action;
	line: string;
	where: string;
	context: string;
	request?: string;
	applicationId?: string;
};

type ImprovePreview = {
	input: ImproveRequest;
	providerId: string;
	providerLabel: string;
	providerType: string;
	model: string;
	actionLabel: string;
};

/** In a cover letter the unit is a paragraph, with presets of its own; `applicationId` is the linked job. */
export type ImproveKind = { letter: true; applicationId?: string | null | undefined };

/** The line Improve works on: the paragraph or list item holding the caret, as it was when Improve opened. */
export type ImproveLine = { from: number; to: number; text: string };

export function lineAtCaret(editor: Editor): ImproveLine | null {
	const { $from } = editor.state.selection;
	if (!$from.parent.isTextblock) return null;
	const text = $from.parent.textContent;
	if (!text.trim()) return null;
	return { from: $from.start(), to: $from.end(), text };
}

type ImprovePanelProps = {
	editor: Editor;
	line: ImproveLine;
	/** Where the line sits, e.g. the field's label. */
	where: string;
	onClose: () => void;
	/** Applies the accepted text as its own editor/app history event. */
	onAccept: (text: string, aiOperationIds?: string[]) => void;
	kind?: ImproveKind | undefined;
};

/**
 * B · Improve: pick what to change, then Replace or Keep mine. Only the one line changes, and only when the user
 * replaces it; if the line was edited meanwhile, the suggestion is not applied.
 */
export function ImprovePanel({ editor, line, where, onClose, onAccept, kind }: ImprovePanelProps) {
	const { i18n } = useLingui();
	const providers = useHasUsableAiProvider();
	const provider = providers.usableProviders[0];
	const improveProvider = provider ? { label: provider.label, model: aiModelForTask(provider, "fast") } : undefined;
	// "custom" asks what to change; "result" asks what the result was, since only the user knows it.
	const [asking, setAsking] = useState<"custom" | "result" | null>(null);
	const [request, setRequest] = useState("");
	const [result, setResult] = useState("");
	// The last request sent, with its words, so Try again and Try another send exactly that again.
	const [last, setLast] = useState<{ action: Action; words: string } | null>(null);
	const [changed, setChanged] = useState(false);
	const [preview, setPreview] = useState<ImprovePreview | null>(null);
	const replaced = useRef(false);
	const improve = useMutation(orpc.ai.improve.mutationOptions());
	const resultId = useId();

	const letter = kind?.letter === true;
	const applicationId = kind?.applicationId ?? undefined;
	const chineseLocale = i18n.locale.toLowerCase().startsWith("zh");
	const previewCopy = chineseLocale
		? {
				title: "发送前请核对",
				intro: "以下内容将发送给所选 AI 服务以生成润色建议。生成结果仅供参考；请先检查，再决定是否替换原文。",
				selectedLine: "选中的文本",
				field: "所在字段",
				context: "发送的字段上下文",
				action: "润色方式",
				words: "附加说明或结果（发送原文）",
				none: "（无）",
				service: "AI 服务",
				changed: "AI 服务配置已变化。请返回并重新选择润色操作。",
				back: "返回修改",
				send: "确认发送",
			}
		: {
				title: "Review before sending",
				intro: "This sends a suggestion request. You can review the result before replacing anything.",
				selectedLine: "Selected line",
				field: "Field",
				context: "Field context sent",
				action: "Action",
				words: "Your words sent",
				none: "None",
				service: "AI service",
				changed: "The selected AI service changed. Close this preview and choose an action again.",
				back: "Back",
				send: "Confirm and send",
			};
	const actionLabels = chineseLocale
		? {
				verb: "强化动词",
				result: "补充结果",
				shorter: "缩短内容",
				posting: "关联职位",
				warmer: "语气更亲切",
				custom: "自定义要求",
			}
		: {
				verb: "Stronger verb",
				result: "Add a result",
				shorter: "Make it shorter",
				posting: "Tie to the posting",
				warmer: "Warmer",
				custom: "Ask for something else…",
			};
	const options: Array<{ action: Action; icon: IconName; label: string }> = letter
		? [
				...(applicationId
					? [{ action: "posting" as const, icon: "briefcase" as const, label: t`Tie to the posting` }]
					: []),
				{ action: "warmer", icon: "hand-heart", label: t`Warmer` },
				{ action: "shorter", icon: "arrows-in-line-vertical", label: t`Shorter` },
			]
		: [
				{ action: "verb", icon: "lightning", label: t`Stronger verb` },
				{ action: "result", icon: "trend-up", label: t`Add a result` },
				{ action: "shorter", icon: "arrows-in-line-vertical", label: t`Make it shorter` },
			];

	const run = (
		action: Action,
		words = action === "custom" ? request.trim() : action === "result" ? result.trim() : "",
	) => {
		if (!provider) return;
		setLast({ action, words });
		const input: ImproveRequest = {
			aiProviderId: provider.id,
			includeProvenance: true,
			action,
			line: line.text,
			where,
			context: editor.getText(),
			...(words ? { request: words } : {}),
			...(action === "posting" && applicationId ? { applicationId } : {}),
		};
		if (!letter) {
			improve.reset();
			setPreview({
				input,
				providerId: provider.id,
				providerLabel: provider.label,
				providerType: provider.provider,
				model: aiModelForTask(provider, "fast"),
				actionLabel: actionLabels[action],
			});
			return;
		}
		improve.mutate(input);
	};
	const currentPreviewProvider = preview
		? providers.usableProviders.find((item) => item.id === preview.providerId)
		: undefined;
	const previewProviderChanged = Boolean(
		preview &&
		(!currentPreviewProvider ||
			currentPreviewProvider.label !== preview.providerLabel ||
			currentPreviewProvider.provider !== preview.providerType ||
			aiModelForTask(currentPreviewProvider, "fast") !== preview.model),
	);
	const sendPreview = () => {
		if (!preview || previewProviderChanged) return;
		improve.mutate(preview.input);
		setPreview(null);
	};
	const pick = (action: Action) => (action === "result" ? setAsking("result") : run(action));

	const close = () => {
		onClose();
		editor.commands.focus();
	};

	const replace = (text: string) => {
		if (replaced.current) return;
		const current = editor.state.doc.textBetween(line.from, line.to);
		if (current !== line.text) return setChanged(true);
		replaced.current = true;
		onAccept(text, improve.data?.aiOperationIds);
		onClose();
	};

	return (
		// oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape closes the panel from any control inside it.
		<div
			className="grid gap-1 border-t border-line p-1.5"
			onKeyDown={(event) => {
				if (event.key !== "Escape") return;
				event.stopPropagation();
				close();
			}}
		>
			<span className="px-2 pt-1 pb-1.5 text-xs font-semibold text-ink-3">
				{letter ? <Trans>Improve this paragraph</Trans> : <Trans>Improve selected line</Trans>}
			</span>

			<p className="px-2 text-xs text-ink-3">
				<Trans>Original</Trans>
			</p>
			<blockquote className="rounded bg-sunken p-2 text-sm whitespace-pre-wrap">{line.text}</blockquote>
			{!provider ? (
				<SetUpAi />
			) : (
				<p className="px-2 text-xs text-ink-3">
					{letter ? (
						applicationId ? (
							<Trans>
								Sends this paragraph, the rest of the letter, the linked job posting and your instructions to{" "}
								{improveProvider?.label}.
							</Trans>
						) : (
							<Trans>
								Sends this paragraph, the rest of the letter and your instructions to {improveProvider?.label}.
							</Trans>
						)
					) : (
						<Trans>Sends this line, surrounding field text and your instructions to {improveProvider?.label}.</Trans>
					)}
				</p>
			)}
			{!provider ? null : improve.data ? (
				<div className="grid gap-2 rounded-lg bg-bg p-2.5">
					<p role="status" className="w-fit rounded-sm bg-accent-soft px-1 py-0.5 text-[13px] leading-[19px]">
						{improve.data.text}
					</p>
					<p className="text-xs text-ink-3">
						{improve.data.why}
						{improve.data.addsFacts && <> {t`Check it's accurate.`}</>}
					</p>
					<AiResultUsage usage={improve.data.aiUsage} />
					{changed && (
						<p role="alert" className="text-xs text-danger-text">
							<Trans>The line changed since you asked, so it wasn't replaced.</Trans>
						</p>
					)}
					<div className="flex gap-1.5">
						{!changed && (
							<Button size="sm" onClick={() => replace(improve.data.text)}>
								<Trans>Replace</Trans>
							</Button>
						)}
						<Button size="sm" variant="secondary" onClick={close}>
							<Trans>Keep mine</Trans>
						</Button>
						{last && !changed && (
							<Button size="sm" variant="ghost" onClick={() => run(last.action, last.words)}>
								<Trans>Try another</Trans>
							</Button>
						)}
					</div>
				</div>
			) : improve.isPending ? (
				<p role="status" className="flex items-center gap-2 p-2 text-sm text-ink-2">
					<Icon name="sparkle" size={16} className="animate-pulse motion-reduce:animate-none" />
					<Trans>Improving…</Trans>
				</p>
			) : asking === "result" ? (
				<form
					className="grid gap-1.5 p-1"
					onSubmit={(event) => {
						event.preventDefault();
						run("result");
					}}
				>
					<label htmlFor={resultId} className="text-xs text-ink-2">
						<Trans>What changed because of this? A number, a time saved, who used it.</Trans>
					</label>
					<div className="flex gap-1.5">
						<Input
							id={resultId}
							autoFocus
							value={result}
							maxLength={500}
							onChange={(event) => setResult(event.target.value)}
						/>
						<Button type="submit" size="sm" disabled={!result.trim()}>
							<Trans>Add</Trans>
						</Button>
					</div>
					<button
						type="button"
						className="w-fit text-xs text-ink-3 underline underline-offset-2"
						onClick={() => run("result", "")}
					>
						<Trans>I don't have one yet</Trans>
					</button>
				</form>
			) : asking === "custom" ? (
				<form
					className="flex gap-1.5 p-1"
					onSubmit={(event) => {
						event.preventDefault();
						if (request.trim()) run("custom");
					}}
				>
					<Input
						autoFocus
						aria-label={t`What should change?`}
						placeholder={t`What should change?`}
						value={request}
						maxLength={500}
						onChange={(event) => setRequest(event.target.value)}
					/>
					<Button type="submit" size="sm" disabled={!request.trim()}>
						<Trans>Ask</Trans>
					</Button>
				</form>
			) : (
				<div className="grid gap-0.5">
					{options.map((option, index) => (
						<button
							key={option.action}
							type="button"
							// oxlint-disable-next-line jsx-a11y/no-autofocus -- the menu opens from the Improve button.
							autoFocus={index === 0}
							onClick={() => pick(option.action)}
							className="flex h-9 items-center gap-2.5 rounded-md px-2 text-start text-sm transition-colors duration-quick hover:bg-hover"
						>
							<Icon name={option.icon} size={18} className="text-ink-2" />
							{option.label}
						</button>
					))}
					<button
						type="button"
						onClick={() => setAsking("custom")}
						className="flex h-9 items-center gap-2.5 rounded-md px-2 text-start text-sm transition-colors duration-quick hover:bg-hover"
					>
						<Icon name="chat-text" size={18} className="text-ink-2" />
						<Trans>Ask for something else…</Trans>
					</button>
				</div>
			)}

			{!letter && preview && (
				<section
					role="group"
					aria-labelledby="improve-preview-title"
					className="grid gap-2 rounded-lg border border-line bg-surface p-3"
				>
					<h2 id="improve-preview-title" className="text-sm font-semibold">
						{previewCopy.title}
					</h2>
					<p className="text-xs text-ink-3">{previewCopy.intro}</p>
					<div className="grid gap-1 text-sm">
						<h3 className="text-xs font-semibold text-ink-3">{previewCopy.selectedLine}</h3>
						<p className="rounded bg-sunken p-2 whitespace-pre-wrap">{preview.input.line}</p>
						<h3 className="text-xs font-semibold text-ink-3">{previewCopy.field}</h3>
						<p>{preview.input.where || (chineseLocale ? "（未填写）" : "Not given")}</p>
						<h3 className="text-xs font-semibold text-ink-3">{previewCopy.context}</h3>
						<p className="max-h-40 overflow-auto rounded bg-sunken p-2 whitespace-pre-wrap">
							{preview.input.context || previewCopy.none}
						</p>
						<h3 className="text-xs font-semibold text-ink-3">{previewCopy.action}</h3>
						<p className="whitespace-pre-wrap">{preview.actionLabel}</p>
						<h3 className="text-xs font-semibold text-ink-3">{previewCopy.words}</h3>
						<p className="whitespace-pre-wrap">{preview.input.request || previewCopy.none}</p>
						<h3 className="text-xs font-semibold text-ink-3">{previewCopy.service}</h3>
						<p>{preview.providerLabel}</p>
					</div>
					{previewProviderChanged && (
						<p role="alert" className="text-xs text-danger-text">
							{previewCopy.changed}
						</p>
					)}
					<div className="flex justify-end gap-2">
						<Button size="sm" variant="secondary" onClick={() => setPreview(null)}>
							{previewCopy.back}
						</Button>
						<Button size="sm" disabled={previewProviderChanged} onClick={sendPreview}>
							{previewCopy.send}
						</Button>
					</div>
				</section>
			)}

			{improve.error && (
				<div className="grid gap-2 px-2 pb-1">
					<p role="alert" className="text-xs text-danger-text">
						{getOrpcErrorMessage(improve.error, { fallback: t`Couldn't get a suggestion. Nothing changed.` })}
					</p>
					{/* Sends the same request again; the options stay one step back. */}
					<Button
						size="sm"
						variant="secondary"
						className="w-fit"
						onClick={() => (last ? run(last.action, last.words) : improve.reset())}
					>
						<Trans>Try again</Trans>
					</Button>
				</div>
			)}
		</div>
	);
}
