import type { WritingNote } from "../store";
import type { CheckIssue } from "./issues";
import type { AiUsageSummary } from "@reactive-resume/schema/ai-usage";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { buildMarkdown } from "@reactive-resume/resume/markdown";
import { collectPassages } from "@reactive-resume/resume/proposals";
import { Button } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { cn } from "@reactive-resume/utils/style";
import { ProposalList } from "../proposals/proposal-list";
import { useEditorStore } from "../store";
import { describeEntry } from "../write/model";
import { getSectionName } from "./issues";
import { mapWritingReview } from "./review";
import { AiResultUsage } from "@/features/ai/usage";
import { SetUpAi } from "@/features/assistant/provider-setup";
import { useResumeStore } from "@/features/resume/builder/draft";
import { AiProviderLoadState } from "@/features/settings/integrations/ai-provider-load-state";
import { AiProviderPicker } from "@/features/settings/integrations/components/ai-provider-picker";
import { useHasUsableAiProvider } from "@/features/settings/integrations/hooks/use-has-usable-ai-provider";
import { getOrpcErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/** The endpoint's caps; the text and lists are trimmed here so a long resume is never refused. */
const MAX_TEXT_CHARS = 50_000;
const MAX_FINDINGS = 120;
const MAX_PASSAGES = 120;
const MAX_PASSAGE_CHARS = 1_000;

type WritingTabProps = { data: ResumeData; issues: readonly CheckIssue[]; jobDescription?: string | undefined };
type JobReviewSnapshot = {
	resumeText: string;
	findings: { code: string; severity: string; message: string }[];
	passages: { id: string; where: string; text: string }[];
	jobDescription: string;
	providerId: string;
	providerLabel: string;
	model: string;
};
const findingText = (code: string, message: string) => {
	const labels: Record<string, string> = {
		contact: "联系方式",
		dates: "日期",
		layout: "版面结构",
		headings: "栏目标题",
		writing: "文字表达",
	};
	const category = code.split(/[._-]/u)[0] ?? "";
	return `${labels[category] ?? "简历检查"}：${message}`;
};
type JobReviewResult = {
	summary: string;
	jdAlignment: { verdict: string; missingConcepts: string[]; strengths: string[] } | null;
	strengths: string[];
	proposalViews: { id: string; why: string; text: string }[];
	proposals: ReturnType<typeof mapWritingReview>["proposals"];
	notes: ReturnType<typeof mapWritingReview>["notes"];
};

/**
 * Writing: an opt-in AI review of the wording. It says what it sends before it runs, returns rewrites of bullets
 * and paragraphs as proposals to accept or reject, and is never part of the score. Its errors stay in this tab.
 */
export function WritingTab({ data, issues, jobDescription }: WritingTabProps) {
	const resumeId = useResumeStore((state) => state.resume?.id);
	const queryClient = useQueryClient();
	const saved = useQuery({
		...orpc.ai.writingReview.queryOptions({ input: { resumeId: resumeId ?? "" } }),
		enabled: !!resumeId,
	});
	const hydrated = useRef<string | null>(null);
	const [reviewInput, setReviewInput] = useState<string | null>(null);
	const [reviewedAt, setReviewedAt] = useState<Date | null>(null);
	const [reviewUsage, setReviewUsage] = useState<AiUsageSummary | null>(null);
	const providerState = useHasUsableAiProvider();
	const { usableProviders, hasUsableProvider } = providerState;
	const [providerOverride, setProviderOverride] = useState<string | null>(null);
	const [choosing, setChoosing] = useState(false);
	const [confirmJobReview, setConfirmJobReview] = useState(false);
	const [jobSnapshot, setJobSnapshot] = useState<JobReviewSnapshot | null>(null);
	const [jobReview, setJobReview] = useState<JobReviewResult | null>(null);
	const jobRequestId = useRef(0);
	const review = useEditorStore((state) => state.writingReview);
	const proposals = useEditorStore((state) => state.proposals);

	const provider = usableProviders.find((entry) => entry.id === providerOverride) ?? usableProviders[0];
	const passages = collectPassages(data, {
		summary: getSectionName(data, "summary"),
		sectionTitle: (sectionId) => getSectionName(data, sectionId),
		entryTitle: (type, entry) => describeEntry(type as never, entry as never).title,
		bullet: (n) => t`bullet ${n}`,
		paragraph: (n) => t`paragraph ${n}`,
	}).slice(0, MAX_PASSAGES);

	const inputText = buildMarkdown(data).slice(0, MAX_TEXT_CHARS).trim();
	const jobText = jobDescription?.trim().slice(0, 20_000) ?? "";
	useEffect(() => {
		const entry = saved.data;
		if (!entry || jobText || useResumeStore.getState().resume?.id !== resumeId) return;
		const identity = `${resumeId}:${entry.reviewedAt.toISOString()}`;
		if (hydrated.current === identity) return;
		hydrated.current = identity;
		const current = entry.inputText === inputText;
		const { proposals: next, notes } = mapWritingReview(
			entry.review.suggestions,
			current ? passages : [],
			entry.passages,
		);
		useEditorStore.setState({
			proposals: next.map((proposal) => ({
				...proposal,
				...(entry.aiOperationIds?.length ? { aiOperationIds: entry.aiOperationIds } : {}),
			})),
			writingReview: { summary: entry.review.summary, strengths: entry.review.strengths, notes },
		});
		setReviewInput(entry.inputText);
		setReviewedAt(entry.reviewedAt);
		setReviewUsage(entry.aiUsage ?? null);
	}, [saved.data, inputText, passages, resumeId, jobText]);

	const { mutate, isPending, error, reset } = useMutation({
		...orpc.ai.atsReview.mutationOptions(),
		onSuccess: async (_result, input) => {
			// Job-specific reports are temporary. Sending no resumeId prevents API persistence.
			if (input.jobDescription) return;
			await queryClient.invalidateQueries({
				queryKey: orpc.ai.writingReview.queryKey({ input: { resumeId: input.resumeId ?? "" } }),
			});
		},
	});
	const run = () => {
		if (!provider || isPending || !resumeId) return;
		reset();
		mutate({
			resumeId,
			...(provider ? { aiProviderId: provider.id } : {}),
			extractedText: buildMarkdown(data).slice(0, MAX_TEXT_CHARS),
			findings: issues.slice(0, MAX_FINDINGS).map((issue) => ({
				code: issue.finding.code,
				severity: issue.finding.severity,
				message: issue.title.slice(0, 300),
			})),
			passages: passages.map((passage) => ({
				id: passage.id,
				where: passage.location.slice(0, 200),
				text: passage.text.slice(0, MAX_PASSAGE_CHARS),
			})),
		});
	};
	const makeJobSnapshot = (): JobReviewSnapshot | null => {
		if (!provider || !jobText) return null;
		return {
			resumeText: inputText,
			findings: issues.slice(0, MAX_FINDINGS).map((issue) => ({
				code: issue.finding.code,
				severity: issue.finding.severity,
				message: issue.title.slice(0, 300),
			})),
			passages: passages.map((passage) => ({
				id: passage.id,
				where: passage.location.slice(0, 200),
				text: passage.text.slice(0, MAX_PASSAGE_CHARS),
			})),
			jobDescription: jobText,
			providerId: provider.id,
			providerLabel: provider.label,
			model: provider.model,
		};
	};
	const sendJobSnapshot = () => {
		const frozen = jobSnapshot;
		const current = makeJobSnapshot();
		if (!frozen || !current || !resumeId || JSON.stringify(current) !== JSON.stringify(frozen)) {
			setJobSnapshot(current);
			setConfirmJobReview(false);
			return;
		}
		setConfirmJobReview(false);
		reset();
		const requestId = ++jobRequestId.current;
		mutate(
			{
				aiProviderId: frozen.providerId,
				extractedText: frozen.resumeText,
				findings: frozen.findings,
				passages: frozen.passages,
				jobDescription: frozen.jobDescription,
			},
			{
				onSuccess: (result) => {
					if (requestId !== jobRequestId.current) return;
					const mapped = mapWritingReview(result.suggestions, passages);
					setJobReview({
						summary: result.summary,
						jdAlignment: result.jdAlignment,
						strengths: result.strengths,
						proposalViews: mapped.proposals.map((proposal) => ({
							id: proposal.id,
							why: proposal.why,
							text: proposal.after.replace(/<[^>]*>/gu, ""),
						})),
						...mapped,
					});
				},
			},
		);
	};

	if (saved.isError && !review && !jobText)
		return (
			<div role="alert" className="grid gap-2 p-4">
				<p>
					<Trans>Couldn't load the saved review.</Trans>
				</p>
				<Button onClick={() => void saved.refetch()}>
					<Trans>Retry</Trans>
				</Button>
			</div>
		);
	if (providerState.isUnavailable && !review && !jobText) return <AiProviderLoadState state={providerState} />;

	if (!jobText && !hasUsableProvider && !review) {
		return (
			<div className="grid gap-3 rounded-xl border border-line p-4">
				<strong className="text-sm font-semibold">
					<Trans>A second opinion on your wording</Trans>
				</strong>
				<p className="text-[13px] leading-[19px] text-ink-2">
					<Trans>
						Connect your own AI provider to have a language model read your bullets and suggest rewrites. Issues and Job
						match need no provider.
					</Trans>
				</p>
				<SetUpAi />
			</div>
		);
	}
	if (jobText && providerState.isUnavailable && !jobReview) return <AiProviderLoadState state={providerState} />;
	if (jobText && !hasUsableProvider && !jobReview) {
		return (
			<div className="grid gap-3 rounded-xl border border-line p-4">
				<strong className="text-sm font-semibold">
					<Trans>Job-specific AI review unavailable</Trans>
				</strong>
				<p className="text-[13px] text-ink-2">
					<Trans>Resume editing, export, and local job matching remain available.</Trans>
				</p>
			</div>
		);
	}

	if (jobText) {
		return (
			<div className="grid gap-3">
				<strong className="text-sm font-semibold">
					<Trans>AI review for this job</Trans>
				</strong>
				<p className="text-xs text-ink-3">
					{provider?.label} · {provider?.model}
				</p>
				<p className="text-[13px] text-ink-2">
					<Trans>
						This job-specific report stays in this page and is not saved as a resume review. You cannot reopen it after
						leaving.
					</Trans>
				</p>
				{error && (
					<div role="alert" className="grid gap-2 rounded-lg bg-danger-soft p-3 text-[13px] text-danger-text">
						<p>
							{getOrpcErrorMessage(error, {
								byCode: {
									BAD_GATEWAY: t`Couldn't reach your AI provider. Its key may have expired.`,
									BAD_REQUEST: t`The provider returned a review that couldn't be read. Try again.`,
									PRECONDITION_FAILED: t`AI providers are unavailable until ENCRYPTION_SECRET is configured.`,
								},
								fallback: t`The job review couldn't finish. Your resume was not changed. Try again.`,
							})}
						</p>
						<Button
							size="sm"
							variant="secondary"
							onClick={() => {
								setJobSnapshot(makeJobSnapshot());
								setConfirmJobReview(true);
							}}
						>
							<Trans>Review and retry</Trans>
						</Button>
					</div>
				)}
				{jobReview ? (
					<>
						<h3 className="font-semibold">
							<Trans>AI suggestions</Trans>
						</h3>
						<p>{jobReview.summary}</p>
						{jobReview.jdAlignment && (
							<section className="grid gap-2 rounded-lg border border-line p-3">
								<h3 className="font-semibold">
									<Trans>Job requirements and resume evidence · AI assessment</Trans>
								</h3>
								<p>{jobReview.jdAlignment.verdict}</p>
								{jobReview.jdAlignment.strengths.length > 0 && (
									<div>
										<strong>
											<Trans>Evidence found in resume</Trans>
										</strong>
										<ul>
											{jobReview.jdAlignment.strengths.map((x, i) => (
												<li key={i}>{x}</li>
											))}
										</ul>
									</div>
								)}
								{jobReview.jdAlignment.missingConcepts.length > 0 && (
									<div>
										<strong>
											<Trans>Not evidenced in the provided resume</Trans>
										</strong>
										<ul>
											{jobReview.jdAlignment.missingConcepts.map((x, i) => (
												<li key={i}>{x}</li>
											))}
										</ul>
										<p>
											<Trans>
												These are not claims that you lack these skills. Add accurate evidence if you have it, or ask
												the employer about the requirement.
											</Trans>
										</p>
									</div>
								)}
							</section>
						)}
						{jobReview.strengths.length > 0 && (
							<section>
								<strong>
									<Trans>Resume strengths noted by AI</Trans>
								</strong>
								<ul>
									{jobReview.strengths.map((x, i) => (
										<li key={i}>{x}</li>
									))}
								</ul>
							</section>
						)}
						{jobReview.proposalViews.map((proposal) => (
							<article key={proposal.id} className="rounded-lg border border-line p-3">
								<p>{proposal.why}</p>
								<p className="text-ink-3">{proposal.text}</p>
							</article>
						))}
						{jobReview.notes.map((note, index) => (
							<WritingNoteCard key={`${note.location}:${index}`} note={note} />
						))}
						<Button size="sm" variant="secondary" onClick={() => setJobReview(null)}>
							<Trans>Review again</Trans>
						</Button>
					</>
				) : (
					<Button
						size="sm"
						onClick={() => {
							setJobSnapshot(makeJobSnapshot());
							setConfirmJobReview(true);
						}}
						disabled={!passages.length || isPending}
					>
						<Trans>Review resume for this job</Trans>
					</Button>
				)}
				<Dialog open={confirmJobReview} onOpenChange={setConfirmJobReview}>
					<DialogContent showCloseButton={false} className="max-h-[85svh] overflow-y-auto">
						<DialogHeader>
							<DialogTitle>
								<Trans>Confirm what will be sent</Trans>
							</DialogTitle>
							<DialogDescription>
								<Trans>Nothing is sent until you confirm below. Your resume will not be changed automatically.</Trans>
							</DialogDescription>
						</DialogHeader>
						<div className="grid gap-3 text-sm">
							<p>
								<Trans>Service and model:</Trans> {jobSnapshot?.providerLabel} · {jobSnapshot?.model}
							</p>
							<p>
								<Trans>Resume text (sent exactly as shown):</Trans>
							</p>
							<pre className="max-h-48 overflow-auto rounded bg-sunken p-2 whitespace-pre-wrap">
								{jobSnapshot?.resumeText}
							</pre>
							<p>
								<Trans>Check findings ({jobSnapshot?.findings.length}):</Trans>
							</p>
							<div className="max-h-40 overflow-auto">
								{jobSnapshot?.findings.map((finding, index) => (
									<article key={`${finding.code}-${index}`} className="border-b border-line py-1">
										<strong>{findingText(finding.code, finding.message)}</strong>
									</article>
								))}
							</div>
							<p>
								<Trans>Passages sent for review ({jobSnapshot?.passages.length}):</Trans>
							</p>
							<div className="max-h-48 overflow-auto">
								{jobSnapshot?.passages.map((passage) => (
									<article key={passage.id} className="border-b border-line py-1">
										<strong>{passage.where}</strong>
										<p className="whitespace-pre-wrap">{passage.text}</p>
									</article>
								))}
							</div>
							<p>
								<Trans>Job description (sent exactly as shown):</Trans>
							</p>
							<pre className="max-h-48 overflow-auto rounded bg-sunken p-2 whitespace-pre-wrap">
								{jobSnapshot?.jobDescription}
							</pre>
							<Button onClick={sendJobSnapshot} disabled={!jobSnapshot || isPending}>
								<Trans>Confirm and send</Trans>
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			</div>
		);
	}

	if (isPending) {
		return (
			<div aria-busy="true" className="flex items-center gap-2.5 rounded-xl border border-line p-4 text-sm text-ink-2">
				<Spinner />
				<Plural
					value={passages.length}
					one="Reading # passage of your resume…"
					other="Reading # bullets and paragraphs of your resume…"
				/>
			</div>
		);
	}

	if (error) {
		return (
			<div className="grid gap-3">
				<div
					role="alert"
					className="flex gap-2.5 rounded-xl bg-danger-soft p-3 text-[13px] leading-[19px] text-danger-text"
				>
					<Icon name="warning-circle" />
					<span>
						{getOrpcErrorMessage(error, {
							byCode: {
								BAD_GATEWAY: t`Couldn't reach your AI provider. Its key may have expired.`,
								BAD_REQUEST: t`The provider returned a review that couldn't be read. Try again.`,
								PRECONDITION_FAILED: t`AI providers are unavailable until ENCRYPTION_SECRET is configured.`,
							},
							fallback: t`The review couldn't finish. Try again.`,
						})}
					</span>
				</div>
				<div className="flex gap-1.5">
					<Button size="sm" onClick={() => run()}>
						<Trans>Retry</Trans>
					</Button>
					<SetUpAi />
				</div>
				<p className="text-xs text-ink-3">
					<Trans>Issues and Job match still work without AI.</Trans>
				</p>
			</div>
		);
	}

	if (!review) {
		return (
			<div className="grid gap-3 rounded-xl border border-line p-4">
				<strong className="text-sm font-semibold">
					<Trans>A second opinion on your wording</Trans>
				</strong>
				<p className="text-[13px] leading-[19px] text-ink-2">
					<Trans>
						The checks are mechanical. This asks a language model how a reader might react to your bullets and suggests
						rewrites. It isn't part of the score.
					</Trans>
				</p>
				<div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink-3">
					<Icon name="lock" size={16} />
					<span>
						<Trans>
							Sends your resume's text only to {provider?.label} · {provider?.model}, with your key.
						</Trans>
					</span>
					<button
						type="button"
						aria-expanded={choosing}
						className="font-medium text-ink-2 underline underline-offset-2"
						onClick={() => setChoosing(!choosing)}
					>
						<Trans>Change</Trans>
					</button>
				</div>
				{choosing && (
					<AiProviderPicker
						value={provider?.id ?? null}
						providers={usableProviders}
						onValueChange={(value) => {
							setProviderOverride(value);
							setChoosing(false);
						}}
					/>
				)}
				<Button size="sm" variant="secondary" className="w-fit" disabled={passages.length === 0} onClick={() => run()}>
					<Icon name="sparkle" size={16} />
					<Trans>Review writing</Trans>
				</Button>
				{passages.length === 0 && (
					<p className="text-xs text-ink-3">
						<Trans>Add a summary or describe a role first; there's nothing to review yet.</Trans>
					</p>
				)}
			</div>
		);
	}

	return (
		<div className="grid gap-3">
			{reviewedAt && (
				<p className="text-xs text-ink-3">
					<Trans>Reviewed {reviewedAt.toLocaleString(i18n.locale)}</Trans>
				</p>
			)}
			{review && <AiResultUsage usage={reviewUsage} />}
			{reviewInput !== null && reviewInput !== inputText && (
				<p role="status" className="text-xs text-warn-text">
					<Trans>Resume changed since this review. Review these suggestions as out of date or run again.</Trans>
				</p>
			)}
			{!hasUsableProvider && <SetUpAi />}
			{review.summary && <p className="text-[13px] leading-[19px] text-ink-2">{review.summary}</p>}

			{proposals.length > 0 && <ProposalList proposals={proposals} data={data} onSuggestAgain={run} />}

			{review.notes.map((note) => (
				<WritingNoteCard key={`${note.location}:${note.note}`} note={note} />
			))}

			{review.strengths.length > 0 && (
				<section aria-labelledby="writing-strengths" className="grid gap-1.5">
					<h3 id="writing-strengths" className="pt-1.5 text-xs font-semibold text-ink-3">
						<Trans>What's working</Trans>
					</h3>
					<ul className="grid list-disc gap-1 ps-[18px] text-[13px] leading-[19px] text-ink-2">
						{review.strengths.map((strength) => (
							<li key={strength}>{strength}</li>
						))}
					</ul>
				</section>
			)}

			<p className="text-xs leading-[17px] text-ink-3">
				<Trans>A model's opinion, not a verdict. It can be wrong.</Trans>{" "}
				<button type="button" className="font-medium text-ink-2 underline underline-offset-2" onClick={() => run()}>
					<Trans>Run again</Trans>
				</button>
			</p>
		</div>
	);
}

const impactLabel = (impact: WritingNote["impact"]) => ({ high: t`High`, medium: t`Medium`, low: t`Low` })[impact];

function WritingNoteCard({ note }: { note: WritingNote }) {
	const breakpoint = useBreakpoint();

	const showOnPage = () => {
		if (!note.target) return;
		useEditorStore.setState({ selection: note.target, pageView: "page" });
		if (breakpoint === "tablet") useEditorStore.setState({ drawerOpen: false });
		if (breakpoint === "mobile") useEditorStore.setState({ mobileView: "page" });
	};

	return (
		<article className="grid gap-1.5 rounded-lg border border-line p-3">
			<div className="flex justify-between gap-2">
				<span className="font-mono text-xs text-ink-3">{note.location}</span>
				<span
					className={cn(
						"h-[18px] rounded px-1.5 text-xs leading-[18px] font-semibold",
						note.impact === "high" ? "bg-warn-soft text-warn-text" : "bg-sunken text-ink-2",
					)}
				>
					{impactLabel(note.impact)}
				</span>
			</div>
			<p className="text-[13px] leading-[19px]">
				{note.quote && <i className="text-ink-2">“{note.quote}”</i>} {note.note}
			</p>
			{note.rewrite && <p className="text-[13px] leading-[19px] text-accent-text">{note.rewrite}</p>}
			{note.target && (
				<Button size="sm" variant="secondary" className="w-fit" onClick={showOnPage}>
					<Trans>Show on page</Trans>
				</Button>
			)}
		</article>
	);
}
