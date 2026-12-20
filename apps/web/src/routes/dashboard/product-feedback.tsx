import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { createFileRoute } from "@tanstack/react-router";
import { ProductFeedbackPanel } from "@/features/product-feedback/panel";
import { JadeMasthead } from "@/features/workbench/jade-masthead";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/product-feedback")({
	head: () => ({ meta: [{ title: getPageTitle(t`Product feedback`) }] }),
	component: RouteComponent,
});

function RouteComponent() {
	const { session } = Route.useRouteContext();
	return (
		<main
			className="lb-page lb-page--feedback mx-auto grid min-h-full w-full max-w-[900px] content-start gap-5 px-8 py-8 max-sm:px-4 max-sm:py-5"
			data-lb-page="feedback"
		>
			<JadeMasthead
				tool="feedback"
				title={<Trans>Product feedback</Trans>}
				description={<Trans>告诉我们这次使用哪里顺手、哪里还可以改进。反馈可以跳过。</Trans>}
			/>
			<ProductFeedbackPanel accountId={session.user.id} />
		</main>
	);
}
