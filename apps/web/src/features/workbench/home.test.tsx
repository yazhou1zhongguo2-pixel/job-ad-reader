import type { ComponentProps } from "react";
// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { WorkbenchHome } from "./home";
import { getLocaleMessages } from "@/libs/locale";

const state = vi.hoisted(() => ({ accountId: "fictional-account", work: {} as Record<string, unknown> }));

vi.mock("@/features/interview-prep/practice", () => ({ InterviewPractice: () => null }));

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		to,
		search,
		params,
		viewTransition: _transition,
		...props
	}: ComponentProps<"a"> & {
		to: string;
		search?: Record<string, unknown>;
		params?: Record<string, string>;
		viewTransition?: unknown;
	}) => (
		<a href={to} data-search={JSON.stringify(search ?? {})} data-params={JSON.stringify(params ?? {})} {...props}>
			{children}
		</a>
	),
	useRouteContext: () => ({ session: { user: { id: state.accountId } } }),
}));

vi.mock("./use-recent-work", () => ({ useRecentWork: () => state.work }));

const reading = {
	id: "reading-fictional-42",
	status: "complete",
	saveStatus: "saved",
	posting: "虚构岗位：每周到岗三天，连续实习至少三个月。",
	application: {
		id: "application-fictional-7",
		role: "用户运营实习生",
		company: "青屿文化",
	},
};
const interview = {
	id: "prep-fictional-9",
	jobReadingId: reading.id,
	role: "用户运营实习生",
	questionCount: 4,
};

function Home() {
	return (
		<I18nProvider i18n={i18n}>
			<WorkbenchHome />
		</I18nProvider>
	);
}

beforeEach(async () => {
	i18n.loadAndActivate(await getLocaleMessages("zh-CN"));
	state.accountId = "fictional-account";
	state.work = {
		pending: false,
		failed: false,
		reading: null,
		resume: null,
		interview: null,
		retry: vi.fn(),
	};
});

afterEach(cleanup);

it("shows the sample cover while records are loading or unavailable", () => {
	state.work = { ...state.work, pending: true, failed: true };
	const { rerender } = render(<Home />);
	expect(screen.getByRole("link", { name: /解读一份启事/ })).toBeTruthy();
	expect(screen.getByRole("link", { name: /看完整示例/ })).toBeTruthy();
	expect(screen.getByRole("button", { name: "经验优先" })).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "重试" }));
	expect(state.work.retry).toHaveBeenCalledOnce();

	state.work = { ...state.work, pending: false, failed: false };
	rerender(<Home />);
	expect(screen.getByRole("heading", { name: /没实习过/ })).toBeTruthy();
});

it("lets visitors switch the sample topic and carries it into the full example", () => {
	render(<Home />);
	fireEvent.click(screen.getByRole("button", { name: "到岗时间" }));
	expect(screen.getByRole("button", { name: "到岗时间" }).getAttribute("aria-pressed")).toBe("true");
	expect(screen.getByRole("heading", { name: /每周到岗三天/ })).toBeTruthy();
	const fullExample = screen.getByRole("link", { name: /看完整示例/ });
	expect(fullExample.getAttribute("data-search")).toContain('"sample":"schedule"');
});

it("offers the saved reading, preserves its prep deep link, and returns to the selected sample", () => {
	state.work = { ...state.work, reading, interview };
	render(<Home />);
	fireEvent.click(screen.getByRole("button", { name: "活动复盘" }));
	fireEvent.click(screen.getByRole("button", { name: "继续上次准备" }));
	expect(screen.getByRole("heading", { name: "用户运营实习生" })).toBeTruthy();
	expect(screen.getByRole("link", { name: /继续看解读/ }).getAttribute("data-search")).toContain(
		`"readingId":"${reading.id}"`,
	);
	expect(screen.getByRole("link", { name: "准备面试" }).getAttribute("data-search")).toContain(
		`"prepId":"${interview.id}"`,
	);

	fireEvent.click(screen.getByRole("button", { name: "返回首页示例" }));
	expect(screen.getByRole("heading", { name: /岗位要求写复盘/ })).toBeTruthy();
	expect(screen.getByRole("button", { name: "活动复盘" }).getAttribute("aria-pressed")).toBe("true");

	// A fresh mount starts at the sample cover even when saved records exist.
	fireEvent.click(screen.getByRole("button", { name: "继续上次准备" }));
	cleanup();
	render(<Home />);
	expect(screen.getByRole("heading", { name: /没实习过/ })).toBeTruthy();
});

it("keeps recent materials after the tool list and exposes actual saved ids", () => {
	state.work = {
		...state.work,
		reading,
		resume: { id: "resume-fictional-3", name: "运营简历" },
		interview,
	};
	render(<Home />);
	const tools = screen.getByRole("navigation", { name: "求职工具" });
	const recent = screen.getByRole("region", { name: "最近保存" });
	expect(tools.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(
		within(recent)
			.getByRole("link", { name: /用户运营实习生.*招聘解读/ })
			.getAttribute("data-search"),
	).toContain(`"readingId":"${reading.id}"`);
	expect(
		within(recent)
			.getByRole("link", { name: /运营简历/ })
			.getAttribute("data-params"),
	).toContain('"resumeId":"resume-fictional-3"');
	expect(
		within(recent)
			.getByRole("link", { name: /用户运营实习生.*面试准备/ })
			.getAttribute("data-search"),
	).toContain(`"prepId":"${interview.id}"`);
});

it("keeps returning visitors on the sample even after loading records and resets the choice on account change", () => {
	state.work = { ...state.work, pending: true };
	const { rerender } = render(<Home />);
	fireEvent.click(screen.getByRole("button", { name: "到岗时间" }));
	state.work = { ...state.work, pending: false, reading };
	rerender(<Home />);
	expect(screen.getByRole("heading", { name: /每周到岗三天/ })).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "继续上次准备" }));
	state.accountId = "another-fictional-account";
	state.work = { ...state.work, reading: null };
	rerender(<Home />);
	expect(screen.queryByText("用户运营实习生", { selector: "#continue-role" })).toBeNull();
	expect(screen.queryByRole("button", { name: "继续上次准备" })).toBeNull();
	expect(screen.getByRole("heading", { name: /没实习过/ })).toBeTruthy();
});
