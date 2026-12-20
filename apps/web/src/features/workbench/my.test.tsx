// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MyWorkspacePage } from "./my";
import { getLocaleMessages } from "@/libs/locale";

const api = vi.hoisted(() => ({
	jobReadings: vi.fn(),
	documents: vi.fn(),
	interviewPreps: vi.fn(),
	facts: vi.fn(),
	insights: vi.fn(),
	applications: vi.fn(),
	feedback: vi.fn(),
	feedbackPage: vi.fn(),
}));

vi.mock("@/features/job-readings/client", () => ({ jobReadings: { list: api.jobReadings } }));
vi.mock("@/libs/orpc/client", () => ({
	client: {
		documents: { page: api.documents },
		interviewPrep: { listMine: api.interviewPreps },
		career: { facts: api.facts },
		profileInsights: { list: api.insights },
		applications: { listSummary: api.applications },
		productFeedback: { listMine: api.feedback, listMinePage: api.feedbackPage },
	},
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({
		to,
		search,
		params,
		children,
		...props
	}: {
		to: string;
		search?: object;
		params?: { resumeId?: string };
		children: ReactNode;
	}) => (
		<a
			href={to === "/builder/$resumeId" ? `/builder/${params?.resumeId}` : to}
			data-search={search ? JSON.stringify(search) : undefined}
			{...props}
		>
			{children}
		</a>
	),
	useRouteContext: () => ({
		session: { user: { id: "owner", name: "体验账号", email: "owner@example.test", image: null } },
	}),
}));

const savedAt = new Date("2026-11-07T12:00:00.000Z");

function renderPage() {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<MyWorkspacePage />
			</QueryClientProvider>
		</I18nProvider>,
	);
}

beforeEach(async () => {
	i18n.loadAndActivate(await getLocaleMessages("zh-CN"));
	api.jobReadings.mockResolvedValue({
		items: [{ id: "reading-1", posting: "虚构岗位：电商运营助理", createdAt: savedAt, status: "complete" }],
		total: 1,
		limit: 20,
		offset: 0,
	});
	api.documents.mockResolvedValue({
		items: [{ id: "resume-1", name: "虚构简历", type: "resume", updatedAt: savedAt }],
		total: 1,
	});
	api.interviewPreps.mockResolvedValue([
		{
			id: "prep-1",
			jobReadingId: "reading-1",
			createdAt: savedAt,
			questionCount: 5,
			company: "示例企业",
			role: "运营助理",
		},
	]);
	api.facts.mockResolvedValue([{ id: "fact-1", text: "虚构经历：整理过商品资料", category: "experience" }]);
	api.insights.mockResolvedValue([{ id: "insight-1", title: "优势画像草稿", createdAt: savedAt, strengths: [] }]);
	api.applications.mockResolvedValue([
		{ id: "application-1", company: "示例企业", role: "运营助理", status: "applied" },
	]);
	api.feedback.mockResolvedValue([
		{
			id: "feedback-1",
			createdAt: savedAt,
			understandingLevel: "partly_clear",
			categories: ["evidence"],
			explanation: "不应展示的自由文本",
		},
	]);
	api.feedbackPage.mockResolvedValue({
		items: [
			{
				id: "feedback-1",
				createdAt: savedAt,
				understandingLevel: "partly_clear",
				categories: ["evidence"],
			},
		],
		total: 1,
		limit: 20,
		offset: 0,
	});
});

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("shows account-owned saved work across the six functions without exposing feedback free text", async () => {
	renderPage();

	expect(await screen.findByRole("heading", { name: "我的" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "招聘启事解读" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "简历" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "面试准备" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "个人事实" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "优势画像" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "求职进度" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "用户反馈" })).toBeTruthy();
	expect(screen.getByRole("heading", { name: "账号与设置" })).toBeTruthy();
	expect(screen.queryAllByText(/^[A-Za-z0-9_-]{6}$/)).toHaveLength(0);
	expect(await screen.findByText("虚构岗位：电商运营助理")).toBeTruthy();
	expect(screen.getByText("虚构简历")).toBeTruthy();
	expect(screen.getAllByText("示例企业 · 运营助理")).toHaveLength(2);
	expect(screen.getByText("虚构经历：整理过商品资料")).toBeTruthy();
	expect(screen.getByText("优势画像草稿")).toBeTruthy();
	expect(screen.getByText("虚构经历：整理过商品资料").closest("a")).toHaveAttribute(
		"href",
		"/dashboard/career/knowledge/facts",
	);
	expect(screen.getByText("依据与解释")).toBeTruthy();
	expect(screen.queryByText("不应展示的自由文本")).toBeNull();
	expect(screen.getByRole("link", { name: /虚构岗位：电商运营助理/ })).toHaveAttribute(
		"data-search",
		JSON.stringify({ readingId: "reading-1" }),
	);
	expect(screen.getByRole("link", { name: /虚构简历/ })).toHaveAttribute("href", "/builder/resume-1");
	expect(api.feedbackPage).toHaveBeenCalledWith({ limit: 20, offset: 0 }, { context: { accountId: "owner" } });
});

it("translates saved reading statuses in the English locale", async () => {
	i18n.loadAndActivate(await getLocaleMessages("en-US"));
	api.jobReadings.mockResolvedValue({
		items: [
			{ id: "reading-complete", posting: "Example job", createdAt: savedAt, status: "complete" },
			{ id: "reading-limited", posting: "Another example job", createdAt: savedAt, status: "limited" },
		],
		total: 2,
		limit: 20,
		offset: 0,
	});
	renderPage();

	const section = screen.getByRole("heading", { name: "Job posting review" }).closest("section");
	if (!section) throw new Error("Missing job reading section");
	expect(await within(section).findByText(/Completed/)).toBeTruthy();
	expect(within(section).getByText(/Limited information/)).toBeTruthy();
	expect(within(section).queryByText(/完整解读|有限解读/)).toBeNull();
});

it("does not style static saved summaries as links", async () => {
	renderPage();

	const fact = await screen.findByText("虚构经历：整理过商品资料");
	const insight = screen.getByText("优势画像草稿");
	const feedback = screen.getByText("依据与解释");
	const readingLink = screen.getByRole("link", { name: /虚构岗位：电商运营助理/ });

	expect(fact.closest("a")).toHaveClass("hover:bg-hover");
	expect(insight.closest("a")).toHaveClass("hover:bg-hover");
	expect(feedback.closest("div")).not.toHaveClass("hover:bg-hover");
	expect(readingLink).toHaveClass("hover:bg-hover");
	expect(readingLink).toHaveClass("focus-visible:outline-accent");
});

it("shows a retry control when one saved-data category fails", async () => {
	api.jobReadings.mockRejectedValueOnce(new Error("temporary failure"));
	renderPage();

	expect(await screen.findByRole("alert")).toBeTruthy();
	api.jobReadings.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
	const retryButton = screen.getAllByRole("button", { name: "重试" }).at(0);
	if (!retryButton) throw new Error("Missing retry button");
	fireEvent.click(retryButton);

	await waitFor(() => expect(screen.getByText("还没有保存的解读。")).toBeTruthy());
});

it("labels recent readings and loads older records inside My", async () => {
	const makeReading = (id: number) => ({
		id: `reading-${id}`,
		posting: `虚构招聘启事 ${id}`,
		createdAt: savedAt,
		status: "complete",
	});
	api.jobReadings.mockImplementation((_trash: boolean, page: { limit: number; offset: number }) =>
		Promise.resolve({
			items: page.offset === 0 ? Array.from({ length: 20 }, (_, index) => makeReading(index + 1)) : [makeReading(21)],
			total: 21,
			...page,
		}),
	);
	renderPage();

	const section = screen.getByRole("heading", { name: "招聘启事解读" }).closest("section");
	if (!section) throw new Error("Missing job reading section");
	const sectionQueries = within(section);

	expect(await sectionQueries.findByText("最近显示 3 条，共 21 条")).toBeTruthy();
	fireEvent.click(sectionQueries.getByRole("button", { name: "查看全部" }));
	expect(await sectionQueries.findByText("虚构招聘启事 20")).toBeTruthy();
	expect(sectionQueries.queryByText("虚构招聘启事 21")).toBeNull();
	fireEvent.click(sectionQueries.getByRole("button", { name: "加载更多" }));
	expect(await sectionQueries.findByText("虚构招聘启事 21")).toBeTruthy();
	expect(sectionQueries.getByText("已显示 21 条，共 21 条")).toBeTruthy();
	expect(screen.getByRole("heading", { name: "我的" })).toBeTruthy();
});
