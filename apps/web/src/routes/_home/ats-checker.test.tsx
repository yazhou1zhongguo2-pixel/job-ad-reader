import { expect, it, vi } from "vite-plus/test";

const route = vi.hoisted(() => ({ options: undefined as undefined | { beforeLoad?: () => never } }));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: typeof route.options) => {
		route.options = options;
		return { options };
	},
	redirect: (options: unknown) => ({ type: "redirect", options }),
}));
vi.mock("@/features/ats-checker/page", () => ({ AtsCheckerPage: () => null }));
vi.mock("@/libs/seo", () => ({ getAtsCheckerMeta: () => ({ title: "ATS checker", description: "" }) }));

import { Route } from "./ats-checker";

it("returns the retired ATS checker URL to the workbench", () => {
	let result: unknown;
	try {
		route.options?.beforeLoad?.();
	} catch (error) {
		result = error;
	}

	expect(result).toEqual({ type: "redirect", options: { to: "/dashboard", replace: true } });
	expect(Route).toBeDefined();
});
