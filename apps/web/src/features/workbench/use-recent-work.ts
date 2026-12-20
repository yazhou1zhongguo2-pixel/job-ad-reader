import { useQuery } from "@tanstack/react-query";
import { describeNextStep, getNextStep } from "@/features/applications/next-step";
import { getStageLabel } from "@/features/applications/stages";
import { useCareerTime } from "@/features/career/shared";
import { jobReadings, type Reading } from "@/features/job-readings/client";
import { client, type RouterOutput } from "@/libs/orpc/client";

type Resume = RouterOutput["documents"]["page"]["items"][number];
type Interview = Awaited<ReturnType<typeof client.interviewPrep.listMine>>[number];

export type RecentWork = {
	pending: boolean;
	failed: boolean;
	retry: () => void;
	reading: Reading | null;
	resume: Resume | null;
	interview: Interview | null;
	next: { title: string; sub: string } | null;
	stage: string | null;
};

export function useRecentWork(accountId: string): RecentWork {
	const account = { context: { accountId } };
	const { locale, timeZone } = useCareerTime();
	const readings = useQuery({
		staleTime: 0,
		queryKey: ["recent-work", accountId, "reading-list"],
		queryFn: () => jobReadings.list(false, { limit: 1, offset: 0 }),
	});
	const readingId = readings.data?.items[0]?.id ?? null;
	const reading = useQuery({
		staleTime: 0,
		queryKey: ["recent-work", accountId, "reading", readingId],
		enabled: !!readingId,
		queryFn: async () => {
			if (!readingId) return null;
			const result = await jobReadings.get(readingId);
			if (result.id !== readingId) throw new Error("Job reading does not match the requested record.");
			return result;
		},
	});
	const resumes = useQuery({
		staleTime: 0,
		queryKey: ["recent-work", accountId, "resumes"],
		queryFn: () => client.documents.page({ type: "resume", trashed: false, limit: 1, offset: 0 }, account),
	});
	const interviews = useQuery({
		staleTime: 0,
		queryKey: ["my-workspace", accountId, "interview-prep"],
		queryFn: () => client.interviewPrep.listMine({}, account),
	});
	const applicationId = reading.data?.application?.id;
	const application = useQuery({
		staleTime: 0,
		queryKey: ["recent-work", accountId, "application", applicationId],
		enabled: !!applicationId,
		queryFn: () => {
			if (!applicationId) throw new Error("Application id is required.");
			return client.applications.getById({ id: applicationId }, account);
		},
	});

	const detail = application.data?.id === applicationId ? application.data : undefined;
	const described = detail
		? describeNextStep(getNextStep(detail, undefined, timeZone), detail, locale, timeZone)
		: null;
	const retry = () => {
		for (const query of [readings, reading, resumes, interviews, application]) {
			if (query.isEnabled && query.isError) void query.refetch();
		}
	};

	return {
		pending: readings.isPending || (!!readingId && reading.isPending),
		failed: readings.isError || reading.isError || resumes.isError || interviews.isError || application.isError,
		retry,
		reading: reading.data?.id === readingId ? reading.data : null,
		resume: resumes.data?.items[0] ?? null,
		interview: interviews.data?.[0] ?? null,
		next: described ? { title: described.title, sub: described.sub } : null,
		stage: detail ? getStageLabel(detail.status) : null,
	};
}
