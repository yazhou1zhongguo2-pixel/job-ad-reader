import { t } from "@lingui/core/macro";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import z from "zod";
import { InterviewPrepPage } from "@/features/interview-prep/standalone-page";
import { SampleLesson, topicIds } from "@/features/workbench/sample";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/interview-prep")({
	head: () => ({ meta: [{ title: getPageTitle(t`Interview preparation`) }] }),
	validateSearch: z.object({
		sample: z.enum(topicIds).optional().catch(undefined),
		jobReadingId: z.string().min(1).optional(),
		prepId: z.string().min(1).optional(),
	}),
	component: RouteComponent,
});

function RouteComponent() {
	const { jobReadingId, prepId, sample } = Route.useSearch();
	const navigate = useNavigate();
	if (sample && !jobReadingId && !prepId) return <SampleLesson topic={sample} practice />;
	return (
		<InterviewPrepPage
			initialJobReadingId={jobReadingId}
			initialPrepId={prepId}
			onBackToList={() => void navigate({ to: "/dashboard/interview-prep", search: {}, replace: true })}
		/>
	);
}
