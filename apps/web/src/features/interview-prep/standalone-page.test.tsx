// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { InterviewPractice } from "./practice";
import { InterviewPrepPage } from "./standalone-page";
import { getLocaleMessages } from "@/libs/locale";

const fixture = vi.hoisted(() => ({ api: { list: vi.fn(), get: vi.fn() }, userId: "account-1" }));
vi.mock("@/features/job-readings/client", () => ({
	jobReadings: fixture.api,
	JobReadingError: class JobReadingError extends Error {},
}));
vi.mock("@/features/interview-prep/panel", () => ({
	InterviewPrepPanel: (props: { jobReadingId: string; initialPrepId?: string }) => (
		<div data-testid="interview-prep-panel" data-reading-id={props.jobReadingId} data-prep-id={props.initialPrepId} />
	),
}));
vi.mock("@/libs/auth/client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: fixture.userId } }, isPending: false }) },
}));

afterEach(() => {
	cleanup();
	fixture.userId = "account-1";
	vi.clearAllMocks();
});

function renderPage(props: Parameters<typeof InterviewPrepPage>[0] = {}) {
	return render(
		<I18nProvider i18n={i18n}>
			<InterviewPrepPage {...props} />
		</I18nProvider>,
	);
}

beforeAll(async () => {
	i18n.loadAndActivate(await getLocaleMessages("zh-CN"));
});

it("keeps the empty state hidden while saved readings are loading", async () => {
	let resolveList!: (value: { items: [] }) => void;
	fixture.api.list.mockReturnValue(
		new Promise((resolve) => {
			resolveList = resolve;
		}),
	);
	renderPage();
	expect(screen.getByRole("status")).toHaveTextContent("正在读取已保存的岗位解读");
	expect(screen.queryByText("还没有已保存的岗位解读")).toBeNull();
	expect(screen.queryByRole("link", { name: "前往招聘启事解读" })).toBeNull();
	resolveList({ items: [] });
	expect(await screen.findByText("还没有已保存的岗位解读")).toBeTruthy();
	expect(screen.getByRole("link", { name: "前往招聘启事解读" })).toHaveAttribute(
		"href",
		"/dashboard/job-readings?returnTo=%2Fdashboard%2Finterview-prep",
	);
});

it("offers sample practice independently of the saved record list", async () => {
	fixture.api.list.mockResolvedValue({
		items: [{ id: "reading-1", posting: "我的岗位", createdAt: new Date().toISOString() }],
	});
	renderPage();
	await screen.findByText("我的岗位");
	expect(screen.getByRole("link", { name: "试练 5 道示例题" })).toHaveAttribute(
		"href",
		"/dashboard/interview-prep?sample=review",
	);
	expect(fixture.api.get).not.toHaveBeenCalled();
});

it("keeps sample hints in the example and clears them when changing questions", () => {
	render(
		<I18nProvider i18n={i18n}>
			<InterviewPractice
				sample
				posting="每周到岗三天，能做复盘"
				questions={[
					{ question: "时间怎么安排？", evidenceQuote: "每周到岗三天", approach: "先核对课表" },
					{ question: "怎么复盘？", evidenceQuote: "能做复盘", approach: "看看出席率" },
				]}
			/>
		</I18nProvider>,
	);
	expect(screen.queryByRole("link", { name: "找一找我的经历" })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "查看回答思路" }));
	expect(screen.getByText("先核对课表")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "下一题" }));
	expect(screen.getByText("看看出席率")).not.toBeVisible();
	expect(screen.getByRole("button", { name: "下一题" })).toBeDisabled();
	expect(fixture.api.get).not.toHaveBeenCalled();
	expect(fixture.api.list).not.toHaveBeenCalled();
});

it("shows the empty state only after a successful empty response", async () => {
	fixture.api.list.mockResolvedValue({ items: [] });
	renderPage();
	expect(await screen.findByRole("link", { name: "前往招聘启事解读" })).toBeTruthy();
	expect(screen.queryByRole("status")).toBeNull();
});

it("shows saved readings as identifiable records with a short source preview", async () => {
	const posting = "虚构招聘启事片段。".repeat(18);
	fixture.api.list.mockResolvedValue({
		items: [{ id: "reading-1", status: "complete", createdAt: "2026-11-07T10:30:00.000Z", posting }],
	});
	renderPage();

	const record = await screen.findByRole("button", { name: /招聘启事记录/ });
	expect(record).toHaveTextContent("保存于");
	expect(record).toHaveTextContent("原文预览");
	expect(record.textContent?.length).toBeLessThan(250);
	expect(record.textContent).not.toContain(posting);
});

it("opens the requested owned job reading and forwards its saved prep id", async () => {
	fixture.api.get.mockResolvedValue({ id: "reading-1", posting: "虚构启事", profile: null });
	renderPage({ initialJobReadingId: "reading-1", initialPrepId: "prep-1" });

	const panel = await screen.findByTestId("interview-prep-panel");
	expect(panel).toHaveAttribute("data-reading-id", "reading-1");
	expect(panel).toHaveAttribute("data-prep-id", "prep-1");
	expect(fixture.api.get).toHaveBeenCalledWith("reading-1");
	expect(fixture.api.list).not.toHaveBeenCalled();
	expect(screen.getByRole("link", { name: "打开岗位解读" })).toHaveAttribute(
		"href",
		"/dashboard/job-readings?readingId=reading-1&from=interview&prepId=prep-1",
	);
	const guide = document.querySelector('[data-lb-section="practice-method"]');
	if (!guide) throw new Error("Missing practice guide");
	expect(panel.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("does not show a deep linked reading when the returned ID differs and offers retry or return", async () => {
	fixture.api.get.mockResolvedValue({ id: "other-reading", posting: "不得显示" });
	const onBackToList = vi.fn();
	renderPage({ initialJobReadingId: "requested-reading", onBackToList });
	expect(await screen.findByRole("alert")).toHaveTextContent("无法读取这条岗位解读");
	expect(screen.queryByTestId("interview-prep-panel")).toBeNull();
	expect(screen.getByRole("button", { name: "返回岗位列表" })).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "返回岗位列表" }));
	expect(onBackToList).toHaveBeenCalledOnce();
});

it("reads the new URL ID and never flashes or applies the prior reading", async () => {
	let resolveFirst!: (value: { id: string; posting: string }) => void;
	fixture.api.get
		.mockReturnValueOnce(
			new Promise((resolve) => {
				resolveFirst = resolve;
			}),
		)
		.mockResolvedValueOnce({ id: "reading-2", posting: "第二条" });
	const { rerender } = renderPage({ initialJobReadingId: "reading-1" });
	rerender(
		<I18nProvider i18n={i18n}>
			<InterviewPrepPage initialJobReadingId="reading-2" />
		</I18nProvider>,
	);
	const panel = await screen.findByTestId("interview-prep-panel");
	expect(panel).toHaveAttribute("data-reading-id", "reading-2");
	resolveFirst({ id: "reading-1", posting: "第一条" });
	await Promise.resolve();
	expect(screen.getByTestId("interview-prep-panel")).toHaveAttribute("data-reading-id", "reading-2");
});

it("offers an explicit retry after the saved reading list fails to load", async () => {
	fixture.api.list.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ items: [] });
	renderPage();

	const retry = await screen.findByRole("button", { name: "重新读取" });
	expect(screen.queryByText("还没有已保存的岗位解读")).toBeNull();
	fireEvent.click(retry);

	expect(await screen.findByText("还没有已保存的岗位解读")).toBeTruthy();
	expect(fixture.api.list).toHaveBeenCalledTimes(2);
});

it("hides the previous account's saved readings while the next account is loading", async () => {
	let resolveFirst!: (value: {
		items: Array<{ id: string; status: string; createdAt: string; posting: string }>;
	}) => void;
	let resolveSecond!: (value: {
		items: Array<{ id: string; status: string; createdAt: string; posting: string }>;
	}) => void;
	fixture.api.list
		.mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
		.mockReturnValueOnce(new Promise((resolve) => (resolveSecond = resolve)));
	const { rerender } = renderPage();
	resolveFirst({
		items: [
			{
				id: "alice-reading",
				status: "complete",
				createdAt: "2026-11-07T10:00:00.000Z",
				posting: "ALICE PRIVATE POSTING",
			},
		],
	});
	const aliceRecord = await screen.findByRole("button", { name: /招聘启事记录/ });
	expect(aliceRecord).toHaveTextContent("ALICE PRIVATE POSTING");

	fixture.userId = "account-2";
	rerender(
		<I18nProvider i18n={i18n}>
			<InterviewPrepPage />
		</I18nProvider>,
	);
	expect(screen.queryByText("ALICE PRIVATE POSTING")).toBeNull();
	expect(screen.getByRole("status")).toHaveTextContent("正在读取已保存的岗位解读");
	resolveSecond({
		items: [
			{ id: "bob-reading", status: "complete", createdAt: "2026-11-07T10:01:00.000Z", posting: "BOB PRIVATE POSTING" },
		],
	});
	expect(await screen.findByText("BOB PRIVATE POSTING")).toBeTruthy();
	expect(screen.queryByText("ALICE PRIVATE POSTING")).toBeNull();
});
