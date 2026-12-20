// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { RouteComponent } from "./index";

const fixture = vi.hoisted(() => ({
	search: {} as Record<string, unknown>,
	navigate: vi.fn(),
	startBlank: vi.fn(),
	pageProps: undefined as undefined | Record<string, unknown>,
}));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: Record<string, unknown>) => ({
		...options,
		useSearch: () => fixture.search,
		useNavigate: () => fixture.navigate,
	}),
	stripSearchParams: () => (search: unknown) => search,
}));
vi.mock("@/features/documents/documents-page", () => ({
	DocumentsPage: (props: Record<string, unknown>) => {
		fixture.pageProps = props;
		return null;
	},
}));
vi.mock("@/features/documents/use-start-document", () => ({
	useStartDocument: () => ({ startBlank: fixture.startBlank }),
}));
vi.mock("@/libs/seo", () => ({ getPageTitle: (title: string) => title }));

afterEach(cleanup);
beforeEach(() => {
	fixture.search = { q: "", tags: [], public: false, sort: "edited" };
	fixture.navigate.mockReset();
	fixture.startBlank.mockReset();
	fixture.pageProps = undefined;
});

it("consumes a blank-resume request from the resume library route", async () => {
	fixture.search = { ...fixture.search, new: "resume" };
	fixture.startBlank.mockResolvedValue(true);
	render(<RouteComponent />);
	await waitFor(() => expect(fixture.startBlank).toHaveBeenCalledOnce());
	expect(fixture.startBlank).toHaveBeenCalledWith(undefined);
	expect(fixture.pageProps).toMatchObject({ resumeOnly: true, search: { type: "resume" } });
	const clear = fixture.navigate.mock.calls[0]?.[0].search as (
		previous: typeof fixture.search,
	) => typeof fixture.search;
	expect(clear(fixture.search)).toMatchObject({ new: undefined, template: undefined });
});

it("starts the requested template and restores its callback intent if creation fails", async () => {
	fixture.search = { ...fixture.search, new: "resume", template: "onyx" };
	fixture.startBlank.mockResolvedValue(false);
	render(<RouteComponent />);
	await waitFor(() => expect(fixture.startBlank).toHaveBeenCalledOnce());
	await waitFor(() => expect(fixture.navigate).toHaveBeenCalledTimes(2));
	expect(fixture.startBlank).toHaveBeenCalledWith("onyx");
	const restore = fixture.navigate.mock.calls[1]?.[0].search as (
		previous: typeof fixture.search,
	) => typeof fixture.search;
	expect(restore(fixture.search)).toMatchObject({ new: "resume", template: "onyx" });
	const clear = fixture.navigate.mock.calls[0]?.[0].search as (
		previous: typeof fixture.search,
	) => typeof fixture.search;
	expect(clear(fixture.search)).toMatchObject({ new: undefined, template: undefined });
});
