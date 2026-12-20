import { expect, it, vi } from "vite-plus/test";

const route = vi.hoisted(() => ({ options: undefined as undefined | { beforeLoad?: () => never } }));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: typeof route.options) => {
		route.options = options;
		return { options };
	},
	redirect: (options: unknown) => ({ type: "redirect", options }),
}));

import { Route } from "./index";

it("redirects the public root path to the signed-in workbench", () => {
	let result: unknown;
	try {
		route.options?.beforeLoad?.();
	} catch (error) {
		result = error;
	}

	expect(result).toEqual({ type: "redirect", options: { to: "/dashboard", replace: true } });
	expect(Route).toBeDefined();
});
