import { t } from "@lingui/core/macro";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/all-features")({
	head: () => ({ meta: [{ title: getPageTitle(t`全部功能`) }] }),
	component: () => <Navigate to="/dashboard" replace />,
});
