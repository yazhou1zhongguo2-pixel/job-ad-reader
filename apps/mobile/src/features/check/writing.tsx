import type { CheckIssue } from "./issues";
import type { WritingNote } from "./review";
import type { Proposal } from "@reactive-resume/resume/proposals";
import type { AiUsageSummary } from "@reactive-resume/schema/ai-usage";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { Dispatch, SetStateAction } from "react";
import { i18n } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { buildMarkdown } from "@reactive-resume/resume/markdown";
import {
	applyProposal,
	blockText,
	canApply,
	collectPassages,
	getProposalState,
} from "@reactive-resume/resume/proposals";
import { editWithUndo } from "./actions";
import { getSectionName } from "./issues";
import { mapWritingReview } from "./review";
import { client, orpc } from "@/api/client";
import { useResumeStore } from "@/draft";
import { AIProviderSetupSheet, useHasAIProvider } from "@/features/ai/providers";
import { ReportAiContent } from "@/features/ai/report-content";
import { AiResultUsage } from "@/features/ai/usage";
import { Banner, Button, Card, ConfirmDialog, SelectSheet, Skeleton, Text, TextArea, useTheme } from "@/ui";

type WritingProps = {
	id: string;
	data: ResumeData;
	issues: CheckIssue[];
	offline: boolean;
	locked: boolean;
	review: WritingReview | null;
	setReview: Dispatch<SetStateAction<WritingReview | null>>;
};
export type WritingReview = { summary: string; strengths: string[]; proposals: Proposal[]; notes: WritingNote[] };
type JobPayload = {
	providerId: string;
	providerLabel: string;
	model: string;
	extractedText: string;
	findings: { code: string; severity: string; message: string }[];
	passages: { id: string; where: string; text: string }[];
	jobDescription: string;
};

export function Writing({ id, data, issues, offline, locked, review, setReview }: WritingProps) {
	const { t } = useLingui();
	const applications = useResumeStore((state) => state.proposalApplications);
	const { space } = useTheme();
	const queryClient = useQueryClient();
	const saved = useQuery(orpc.ai.writingReview.queryOptions({ input: { resumeId: id } }));
	const hydrated = useRef<string | null>(null);
	const [reviewInput, setReviewInput] = useState<string | null>(null);
	const [reviewedAt, setReviewedAt] = useState<Date | null>(null);
	const [reviewUsage, setReviewUsage] = useState<AiUsageSummary | null>(null);
	const providers = useHasAIProvider();
	const [setup, setSetup] = useState(false);
	const [providerId, setProviderId] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState(false);
	const [posting, setPosting] = useState("");
	const [confirmJob, setConfirmJob] = useState(false);
	const [jobPayload, setJobPayload] = useState<JobPayload | null>(null);
	const [jobResult, setJobResult] = useState<{
		snapshot: JobPayload;
		summary: string;
		jdAlignment: { verdict: string; strengths: string[]; missingConcepts: string[] } | null;
		strengths: string[];
	} | null>(null);
	const controller = useRef<AbortController | null>(null);
	const requestVersion = useRef(0);
	const liveJobText = useRef("");
	const liveJobPayload = useRef<JobPayload | null>(null);
	useEffect(() => () => controller.current?.abort(), []);
	const provider = providers.usableProviders.find((entry) => entry.id === providerId) ?? providers.defaultProvider;
	const passages = collectPassages(data, {
		summary: getSectionName(data, "summary"),
		sectionTitle: (id) => getSectionName(data, id),
		// coordinator: M3-T5 fields.ts labels replace this id seam after merge.
		entryTitle: (_type, entry) => String(entry.company ?? entry.school ?? entry.name ?? entry.id ?? ""),
		bullet: (n) => t`bullet ${n}`,
		paragraph: (n) => t`paragraph ${n}`,
	}).slice(0, 120);

	const inputText = buildMarkdown(data).slice(0, 50_000).trim();
	const jobText = posting.trim().slice(0, 20_000);
	useEffect(() => {
		liveJobText.current = jobText;
		requestVersion.current += 1;
		controller.current?.abort();
		controller.current = null;
	}, [jobText, id]);
	useEffect(() => {
		const entry = saved.data;
		const identity = `${id}:${entry?.reviewedAt.toISOString()}`;
		if (!entry || hydrated.current === identity) return;
		hydrated.current = identity;
		const mapped = mapWritingReview(
			entry.review.suggestions,
			entry.inputText === inputText ? passages : [],
			entry.passages,
		);
		setReview({
			summary: entry.review.summary,
			strengths: entry.review.strengths,
			notes: mapped.notes,
			proposals: mapped.proposals.map((proposal) => ({
				...proposal,
				...(entry.aiOperationIds?.length ? { aiOperationIds: entry.aiOperationIds } : {}),
			})),
		});
		setReviewInput(entry.inputText);
		setReviewedAt(entry.reviewedAt);
		setReviewUsage(entry.aiUsage ?? null);
	}, [saved.data, inputText, passages, setReview, id]);

	const makeJobPayload = (): JobPayload | null =>
		provider && jobText
			? {
					providerId: provider.id,
					providerLabel: provider.label,
					model: provider.model,
					extractedText: inputText,
					findings: issues.slice(0, 120).map((issue) => ({
						code: issue.finding.code,
						severity: issue.finding.severity,
						message: issue.title.slice(0, 300),
					})),
					passages: passages.map((passage) => ({
						id: passage.id,
						where: passage.location.slice(0, 200),
						text: passage.text.slice(0, 1000),
					})),
					jobDescription: jobText,
				}
			: null;
	useEffect(() => {
		liveJobPayload.current = makeJobPayload();
		requestVersion.current += 1;
		controller.current?.abort();
		controller.current = null;
		// eslint-disable-next-line react-hooks/exhaustive-deps -- Snapshot depends on these explicit fields; including the recreated pure builder would restart on every render.
	}, [id, jobText, inputText, issues, passages, provider?.id, provider?.label, provider?.model]);
	const run = async (payload?: JobPayload) => {
		if (controller.current || offline || !provider || !passages.length) return;
		const request = new AbortController();
		const version = ++requestVersion.current;
		controller.current = request;
		setPending(true);
		setError(false);
		try {
			const result = await client.ai.atsReview(
				payload
					? {
							aiProviderId: payload.providerId,
							extractedText: payload.extractedText,
							findings: payload.findings,
							passages: payload.passages,
							jobDescription: payload.jobDescription,
						}
					: {
							aiProviderId: provider.id,
							resumeId: id,
							extractedText: inputText,
							findings: issues.slice(0, 120).map((issue) => ({
								code: issue.finding.code,
								severity: issue.finding.severity,
								message: issue.title.slice(0, 300),
							})),
							passages: passages.map((passage) => ({
								id: passage.id,
								where: passage.location.slice(0, 200),
								text: passage.text.slice(0, 1000),
							})),
						},
				{ signal: request.signal },
			);
			if (!request.signal.aborted && payload) {
				if (
					version !== requestVersion.current ||
					JSON.stringify(payload) !== JSON.stringify(liveJobPayload.current) ||
					useResumeStore.getState().document?.id !== id
				)
					return;
				setJobResult({
					snapshot: payload,
					summary: result.summary,
					jdAlignment: result.jdAlignment,
					strengths: result.strengths,
				});
			} else if (!request.signal.aborted) {
				await queryClient.invalidateQueries({ queryKey: orpc.ai.writingReview.queryKey({ input: { resumeId: id } }) });
			}
		} catch {
			if (!request.signal.aborted) setError(true);
		} finally {
			if (version === requestVersion.current) setPending(false);
			if (controller.current === request) controller.current = null;
		}
	};

	const accept = (proposal: Proposal) => {
		const current = useResumeStore.getState();
		if (!current.data || !canApply(current.data, proposal)) return;
		if (
			editWithUndo(
				id,
				(draft) => {
					applyProposal(draft, proposal);
				},
				t`Rewrite accepted`,
				[proposal],
			)
		)
			setReview(
				(review) =>
					review && {
						...review,
						proposals: review.proposals.map((entry) =>
							entry.id === proposal.id ? { ...entry, status: "accepted" } : entry,
						),
					},
			);
	};

	return (
		<View style={{ gap: space.s3 }}>
			<Text variant="title">{t`AI review for this job`}</Text>
			<TextArea
				label={t`Paste a job posting for this review`}
				value={posting}
				onChangeText={(value) => {
					setPosting(value.slice(0, 20_000));
					setJobResult(null);
					setConfirmJob(false);
					setJobPayload(null);
					requestVersion.current += 1;
					controller.current?.abort();
					controller.current = null;
					setPending(false);
				}}
				maxLines={8}
				helper={t`Used for this review only. Not saved with the resume.`}
			/>
			{providers.hasAIProvider && jobText.length > 0 && (
				<Button
					label={t`Review resume for this job`}
					disabled={offline || pending || !passages.length}
					onPress={() => {
						setJobPayload(makeJobPayload());
						setConfirmJob(true);
					}}
				/>
			)}
			{jobResult && JSON.stringify(jobResult.snapshot) === JSON.stringify(makeJobPayload()) && (
				<Card style={{ gap: space.s2 }}>
					<Text variant="title">{t`AI job assessment`}</Text>
					<Text>{jobResult.summary}</Text>
					{jobResult.jdAlignment && (
						<>
							<Text>{jobResult.jdAlignment.verdict}</Text>
							{jobResult.jdAlignment.strengths.map((x, i) => (
								<Text key={`s${i}`}>
									{t`Evidence in resume`}: {x}
								</Text>
							))}
							{jobResult.jdAlignment.missingConcepts.map((x, i) => (
								<Text key={`m${i}`}>
									{t`Not evidenced; this does not mean you lack it`}: {x}
								</Text>
							))}
						</>
					)}
					{jobResult.strengths.map((x, i) => (
						<Text key={`r${i}`}>{x}</Text>
					))}
				</Card>
			)}
			<ConfirmDialog
				open={confirmJob}
				title={t`Confirm job review sharing`}
				message={`${jobPayload?.providerLabel} · ${jobPayload?.model}\n\n${t`Resume text, sent exactly as shown`}:\n${jobPayload?.extractedText}\n\n${t`Findings`}:\n${jobPayload?.findings.map((x) => x.message).join("\n")}\n\n${t`Resume passages`}:\n${jobPayload?.passages.map((x) => `${x.where}: ${x.text}`).join("\n")}\n\n${t`Job posting, sent exactly as shown`}:\n${jobPayload?.jobDescription}\n\n${t`Temporary report. Not saved. Resume will not change automatically.`}`}
				confirmLabel={t`Send for review`}
				onConfirm={() => {
					const payload = jobPayload;
					const current = makeJobPayload();
					if (!payload || !current || JSON.stringify(payload) !== JSON.stringify(current)) {
						setConfirmJob(false);
						setJobPayload(current);
						return;
					}
					setConfirmJob(false);
					void run(payload);
				}}
				onCancel={() => setConfirmJob(false)}
			/>
			<Text variant="title">{t`A second opinion on your wording`}</Text>
			{saved.isError && (
				<Banner
					tone="danger"
					message={t`Couldn't load the saved review.`}
					action={{ label: t`Retry`, onPress: () => void saved.refetch() }}
				/>
			)}
			{reviewedAt && (
				<Text variant="caption" color="ink3">{t`Reviewed ${reviewedAt.toLocaleString(i18n.locale)}`}</Text>
			)}
			{review && <AiResultUsage usage={reviewUsage} />}
			{reviewInput !== null && reviewInput !== inputText && (
				<Banner
					tone="warn"
					message={t`Resume changed since this review. Review these suggestions as out of date or run again.`}
				/>
			)}
			<Text color="ink2">{t`The checks are mechanical. This asks a language model how a reader might react to your bullets and suggests rewrites. It isn't part of the score.`}</Text>
			{providers.isLoading ? (
				<Skeleton height={space.s12} />
			) : providers.error ? (
				<Banner
					tone="danger"
					message={t`Couldn't load AI providers.`}
					action={{ label: t`Retry`, onPress: providers.retry }}
				/>
			) : !providers.hasAIProvider ? (
				<Button label={t`Connect an AI provider`} onPress={() => setSetup(true)} />
			) : (
				<>
					<SelectSheet
						label={t`AI provider`}
						value={provider?.id ?? null}
						options={providers.usableProviders.map((entry) => ({
							value: entry.id,
							label: `${entry.label} · ${entry.model}`,
						}))}
						onChange={setProviderId}
					/>
					<Text
						variant="callout"
						color="ink3"
					>{t`Sends your resume's text only to ${provider?.label} · ${provider?.model}, with your key.`}</Text>
					{error && (
						<Banner
							tone="danger"
							message={t`Couldn't reach your AI provider. Try again or check its key in AI settings.`}
						/>
					)}
					<Button
						label={error ? t`Retry` : review ? t`Run again` : t`Review writing`}
						loading={pending}
						disabled={offline || pending || !passages.length}
						onPress={() => void run()}
					/>
					{pending && (
						<Button
							variant="ghost"
							label={t`Cancel`}
							onPress={() => {
								controller.current?.abort();
								controller.current = null;
								setPending(false);
							}}
						/>
					)}
					{!passages.length && (
						<Text color="ink3">{t`Add a summary or describe a role first; there's nothing to review yet.`}</Text>
					)}
				</>
			)}
			{review && (
				<>
					<Text>{review.summary}</Text>
					<ReportAiContent source="writing" text={JSON.stringify(review, null, 2)} />
					{review.proposals.map((proposal) => {
						const state = getProposalState(data, proposal, applications);
						const stale = state === "stale";
						return (
							<Card key={proposal.id} style={{ gap: space.s2 }}>
								<Text variant="caption" color="ink3">
									{proposal.location}
								</Text>
								<Text color="ink2">{blockText(proposal.before)}</Text>
								<Text color="accentText">{blockText(proposal.after)}</Text>
								<Text variant="callout">{proposal.why}</Text>
								{stale ? (
									<Text color="warnText">{t`This passage changed. Run the review again.`}</Text>
								) : state === "pending" ? (
									<View style={{ flexDirection: "row", gap: space.s2, flexWrap: "wrap" }}>
										<Button label={t`Accept`} disabled={locked} onPress={() => accept(proposal)} />
										<Button
											variant="ghost"
											label={t`Reject`}
											onPress={() =>
												setReview({
													...review,
													proposals: review.proposals.map((entry) =>
														entry.id === proposal.id ? { ...entry, status: "rejected" } : entry,
													),
												})
											}
										/>
									</View>
								) : (
									<Text color="ink3">{state === "accepted" ? t`Applied` : t`Rejected`}</Text>
								)}
							</Card>
						);
					})}
					{review.notes.map((note, index) => (
						<Card key={index}>
							<Text variant="caption">{note.location}</Text>
							{note.quote && <Text color="ink2">{note.quote}</Text>}
							<Text>{note.note}</Text>
							{note.rewrite && <Text color="accentText">{note.rewrite}</Text>}
						</Card>
					))}
					<Text variant="title">{t`What's working`}</Text>
					{review.strengths.map((strength, index) => (
						<Text key={index}>{strength}</Text>
					))}
					<Text variant="callout" color="ink3">{t`A model's opinion, not a verdict. It can be wrong.`}</Text>
				</>
			)}
			<AIProviderSetupSheet open={setup} onClose={() => setSetup(false)} />
		</View>
	);
}
