import { t } from "@lingui/core/macro";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import z from "zod";
import { JobReadingsPage } from "@/features/job-readings/page";
import { SampleLesson, topicIds } from "@/features/workbench/sample";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/job-readings")({
	head: () => ({ meta: [{ title: getPageTitle(t`招聘启事解读`) }] }),
	validateSearch: z.object({
		returnTo: z.literal("/dashboard/interview-prep").optional(),
		view: z.literal("records").optional(),
		readingId: z.string().min(1).optional(),
		from: z.enum(["home", "interview"]).optional().catch(undefined),
		prepId: z.string().min(1).optional(),
		sample: z.enum(topicIds).optional().catch(undefined),
	}),
	component: RouteComponent,
});

function RouteComponent() {
	const { returnTo, view, readingId, from, prepId, sample } = Route.useSearch();
	const navigate = useNavigate();
	if (sample && !readingId && !view && !returnTo) return <SampleLesson topic={sample} practice={false} />;
	const toInterview = from === "interview" && !!readingId;
	const toMy = from !== "home" && (view === "records" || !!readingId);
	return (
		<JobReadingsPage
			embedded
			initialReadingId={readingId}
			initialView={view === "records" ? "records" : "input"}
			backLabel={toInterview ? t`返回面试准备` : toMy ? t`返回我的` : t`返回工作台`}
			onBackToHome={() => {
				if (toInterview)
					void navigate({ to: "/dashboard/interview-prep", search: { jobReadingId: readingId, prepId } });
				else void navigate({ to: toMy ? "/dashboard/my" : "/dashboard" });
			}}
			onReadingSaved={(id) => {
				if (returnTo) void navigate({ to: "/dashboard/interview-prep", search: { jobReadingId: id }, replace: true });
			}}
		/>
	);
}
