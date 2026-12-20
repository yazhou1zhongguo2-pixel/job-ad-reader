import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { FactsPage } from "@/features/career/knowledge/facts";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/profile-insights")({
	head: () => ({ meta: [{ title: getPageTitle(t`Profile insights`) }] }),
	component: () => <FactsPage highlight={undefined} workbench />,
});
