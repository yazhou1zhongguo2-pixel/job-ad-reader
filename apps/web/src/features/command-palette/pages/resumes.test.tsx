// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { useCommandPaletteStore } from "../store";
import { RootMatches, ThreadsPage } from "./resumes";

const fixture = vi.hoisted(() => ({
	documentQueries: [] as Array<{ type: string; q: string; limit: number }>,
	navigate: vi.fn(),
	threads: [] as Array<Record<string, unknown>>,
}));

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => fixture.navigate,
	useRouteContext: () => ({ session: { user: { id: "user-1" } } }),
}));
vi.mock("@tanstack/react-query", () => ({
	useQuery: (options: { queryKey: unknown[] }) => {
		const [kind, input] = options.queryKey;
		if (kind === "documents") {
			fixture.documentQueries.push(input as { type: string; q: string; limit: number });
			return {
				data: [{ id: "resume-1", type: "resume", name: "Needle resume", tags: [], application: null }],
				isPlaceholderData: false,
				isLoading: false,
				isError: false,
				refetch: vi.fn(),
			};
		}
		if (kind === "threads") return { data: fixture.threads, isLoading: false };
		return { data: [], isLoading: false };
	},
}));
vi.mock("usehooks-ts", () => ({ useDebounceValue: (value: string) => [value] }));
vi.mock("@/features/applications/queries", () => ({
	applicationsListQueryOptions: () => ({ queryKey: ["applications"] }),
}));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		documents: { list: { queryOptions: ({ input }: { input: unknown }) => ({ queryKey: ["documents", input] }) } },
		agent: { threads: { list: { queryOptions: () => ({ queryKey: ["threads"] }) } } },
	},
}));
vi.mock("@reactive-resume/ui/components/command", () => ({
	CommandGroup: ({ heading, children }: { heading: React.ReactNode; children: React.ReactNode }) => (
		<section>
			<h2>{heading}</h2>
			{children}
		</section>
	),
	CommandItem: ({ value, onSelect, children }: { value: string; onSelect?: () => void; children: React.ReactNode }) => (
		<button type="button" data-value={value} onClick={onSelect}>
			{children}
		</button>
	),
	CommandShortcut: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@reactive-resume/ui/components/icon", () => ({ Icon: ({ name }: { name: string }) => <span>{name}</span> }));
vi.mock("@reactive-resume/ui/components/kbd", () => ({
	Kbd: ({ children }: { children: React.ReactNode }) => <kbd>{children}</kbd>,
}));

const resumeThread = {
	id: "resume-thread",
	scope: "document",
	title: "Needle resume conversation",
	workingResumeId: "resume-1",
	coverLetterId: null,
	resumeName: "Needle resume",
	coverLetterName: null,
};
const letterThread = {
	id: "letter-thread",
	scope: "document",
	title: "Needle letter conversation",
	workingResumeId: "resume-1",
	coverLetterId: "letter-1",
	resumeName: "Needle resume",
	coverLetterName: "Needle cover letter",
};
const letterOnlyThread = {
	id: "letter-only-thread",
	scope: "document",
	title: "Needle letter only conversation",
	workingResumeId: null,
	coverLetterId: "letter-2",
	resumeName: null,
	coverLetterName: "Needle cover letter",
};

afterEach(() => {
	cleanup();
	useCommandPaletteStore.getState().reset();
});
beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	fixture.documentQueries = [];
	fixture.navigate.mockReset();
	fixture.threads = [resumeThread, letterThread, letterOnlyThread];
});

const withLocale = (children: React.ReactNode) => <I18nProvider i18n={i18n}>{children}</I18nProvider>;

it("root matches search resumes and applications but never letters", () => {
	useCommandPaletteStore.setState({ search: "needle", pages: [], selectionMoved: false });
	render(withLocale(<RootMatches />));
	expect(fixture.documentQueries.map(({ type }) => type)).toEqual(["resume"]);
	expect(screen.getAllByText("Needle resume")[0]).toBeVisible();
	expect(screen.queryByText("Show all letters")).not.toBeInTheDocument();
	expect(screen.queryByText("Needle cover letter")).not.toBeInTheDocument();
});

it.each(["root matches", "thread search page"])(
	"%s only offer resume-linked conversations and open resume editor",
	async (surface) => {
		fixture.threads = [resumeThread, letterThread, letterOnlyThread];
		if (surface === "root matches") {
			useCommandPaletteStore.setState({ search: "needle", pages: [], selectionMoved: false });
			render(withLocale(<RootMatches />));
		} else {
			useCommandPaletteStore.setState({ search: "needle", pages: ["threads"], selectionMoved: false });
			render(withLocale(<ThreadsPage page="threads" />));
		}
		expect(screen.getByText("Needle resume conversation")).toBeVisible();
		expect(screen.queryByText("Needle letter conversation")).not.toBeInTheDocument();
		expect(screen.queryByText("Needle letter only conversation")).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: /Needle resume conversation/ }));
		await waitFor(() =>
			expect(fixture.navigate).toHaveBeenCalledWith({
				to: "/builder/$resumeId",
				params: { resumeId: "resume-1" },
				search: { assistant: "resume-thread" },
			}),
		);
		expect(fixture.navigate).not.toHaveBeenCalledWith(
			expect.objectContaining({ to: "/builder/letter/$coverLetterId" }),
		);
	},
);
