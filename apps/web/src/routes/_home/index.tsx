import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_home/")({
	beforeLoad: () => {
		throw redirect({ to: "/dashboard", replace: true });
	},
	head: () => ({
		meta: [
			{ title: "这份招聘启事我读得懂 | 求职工作台" },
			{ name: "description", content: "读懂招聘启事中的岗位要求、任职条件与关键信息，梳理差距并明确求职准备方向。" },
		],
	}),
});
