import { t } from "@lingui/core/macro";
import { createFileRoute } from "@tanstack/react-router";
import { MyWorkspacePage } from "@/features/workbench/my";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/my")({
	head: () => ({ meta: [{ title: getPageTitle(t`我的`) }] }),
	component: MyWorkspacePage,
});
