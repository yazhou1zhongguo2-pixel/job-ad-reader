import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { WorkbenchHome } from "@/features/workbench/home";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/")({
	head: () => ({ meta: [{ title: getPageTitle(t`求职工作台`) }] }),
	component: WorkbenchHome,
});
