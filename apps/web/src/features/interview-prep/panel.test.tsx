// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { InterviewPrepPanel } from "./panel";
import { getLocaleMessages } from "@/libs/locale";

const api = vi.hoisted(() => ({ destination: vi.fn(), generate: vi.fn(), list: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({ client: { interviewPrep: api } }));

const posting = "需要熟悉 Excel，能与客户沟通。";
const destination = {
	available: true,
	destination: "private-provider:model",
	label: "个人测试服务",
	provider: "openai-compatible",
	model: "test-model",
	host: "ai.example.test",
};
const profile = { major: "", certificates: [], skills: ["Excel"], experience: "" };
const generated = {
	id: "prep-1",
	jobReadingId: "job-1",
	destination: destination.destination,
	selectedFacts: [{ id: "profile:skill:0", text: "技能：Excel" }],
	createdAt: "2026-11-06T00:00:00.000Z",
	questions: Array.from({ length: 5 }, (_, index) => ({
		question: `练习问题 ${index + 1}`,
		evidenceQuote: "需要熟悉 Excel",
		approach: "先讲具体做法，再说明结果。",
	})),
};

function renderPanel(props: Partial<React.ComponentProps<typeof InterviewPrepPanel>> = {}) {
	return render(
		<I18nProvider i18n={i18n}>
			<InterviewPrepPanel accountId="account-1" jobReadingId="job-1" posting={posting} profile={profile} {...props} />
		</I18nProvider>,
	);
}

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

beforeEach(() => {
	api.list.mockResolvedValue([]);
});

beforeAll(async () => {
	i18n.loadAndActivate(await getLocaleMessages("zh-CN"));
});

it("shows unavailable AI clearly without sending personal content", async () => {
	api.destination.mockResolvedValue({ ...destination, available: false });
	renderPanel();
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	expect(await screen.findByRole("alert")).toHaveTextContent("没有可用的 AI 服务");
	expect(api.destination).toHaveBeenCalledWith({}, { context: { accountId: "account-1" } });
	expect(api.generate).not.toHaveBeenCalled();
});

it("opens a saved interview set by deep link without checking or calling an AI service", async () => {
	api.list.mockResolvedValue([generated]);
	renderPanel({ initialPrepId: "prep-1" });
	expect(await screen.findByText("正在查看已保存的面试准备。不会发送资料或调用 AI。")).toBeTruthy();
	expect(await screen.findByRole("heading", { name: /模拟题 1：\s*练习问题 1/ })).toBeTruthy();
	expect(api.list).toHaveBeenCalledWith({ jobReadingId: "job-1" }, { context: { accountId: "account-1" } });
	expect(api.destination).not.toHaveBeenCalled();
	expect(api.generate).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "开始新的模拟面试" }));
	expect(await screen.findByText("本次 AI 服务")).toBeTruthy();
	expect(api.destination).toHaveBeenCalledTimes(1);
});

it("opens this posting's newest saved practice without requiring a model, but never substitutes a different set for a stale link", async () => {
	api.list.mockResolvedValue([{ ...generated, jobReadingId: "another-job", id: "foreign-set" }, generated]);
	const panel = renderPanel();
	expect(await screen.findByRole("heading", { name: /模拟题 1：\s*练习问题 1/ })).toBeVisible();
	expect(api.destination).not.toHaveBeenCalled();
	expect(api.generate).not.toHaveBeenCalled();
	panel.unmount();
	renderPanel({ initialPrepId: "foreign-set" });
	expect(await screen.findByRole("alert")).toHaveTextContent("这套面试准备记录当前不可用");
	expect(screen.queryByRole("region", { name: "模拟面试题" })).toBeNull();
	expect(api.destination).not.toHaveBeenCalled();
});
it("allows zero personal facts with an explicit no-facts preview and still requires confirmation", async () => {
	api.destination.mockResolvedValue(destination);
	api.generate.mockResolvedValue({ ...generated, selectedFacts: [] });
	renderPanel({ profile: null });
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	await screen.findByText(/你可以不提供个人事实/);
	fireEvent.click(screen.getByRole("button", { name: "预览本次发送内容" }));
	const dialog = screen.getByRole("dialog");
	expect(dialog).toHaveTextContent("未提供个人事实。本次只发送岗位原文");
	expect(api.generate).not.toHaveBeenCalled();
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送并生成模拟题" }));
	await screen.findByText("以下内容只供练习，不代表招聘方实际题目。");
	expect(api.generate).toHaveBeenCalledWith(
		{ jobReadingId: "job-1", selectedFacts: [], consent: true, destination: destination.destination },
		{ context: { accountId: "account-1" } },
	);
});

it("keeps the confirmation and shows failure if the service returns fewer than five questions", async () => {
	api.destination.mockResolvedValue(destination);
	api.generate.mockResolvedValue({ ...generated, questions: generated.questions.slice(0, 4) });
	renderPanel();
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	fireEvent.click(await screen.findByRole("checkbox", { name: "本次发送：技能：Excel" }));
	fireEvent.click(screen.getByRole("button", { name: "预览本次发送内容" }));
	const dialog = screen.getByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送并生成模拟题" }));
	expect(await within(dialog).findByRole("alert")).toHaveTextContent("面试题没有生成");
	expect(screen.queryByText("以下内容只供练习，不代表招聘方实际题目。")).toBeNull();
	expect(within(dialog).getByRole("button", { name: "重新确认并生成" })).toBeTruthy();
});

it("previews the frozen posting and selected fact, then creates at least five cited practice questions only after confirmation", async () => {
	api.destination.mockResolvedValue(destination);
	api.generate.mockResolvedValue(generated);
	api.list.mockResolvedValue([]);
	renderPanel();
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	const checkbox = await screen.findByRole("checkbox", { name: "本次发送：技能：Excel" });
	fireEvent.click(checkbox);
	fireEvent.click(screen.getByRole("button", { name: "预览本次发送内容" }));
	const dialog = screen.getByRole("dialog");
	expect(dialog).toHaveTextContent(posting);
	expect(dialog).toHaveTextContent("技能：Excel");
	expect(dialog).toHaveTextContent("个人测试服务");
	expect(dialog).not.toHaveTextContent("test-model");
	expect(dialog).not.toHaveTextContent("ai.example.test");
	expect(api.generate).not.toHaveBeenCalled();
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送并生成模拟题" }));
	await screen.findByText("以下内容只供练习，不代表招聘方实际题目。");
	expect(api.generate).toHaveBeenCalledWith(
		{
			jobReadingId: "job-1",
			selectedFacts: [{ id: "profile:skill:0", text: "技能：Excel" }],
			consent: true,
			destination: destination.destination,
		},
		{ context: { accountId: "account-1" } },
	);
	expect(screen.getByRole("heading", { name: /模拟题 1：\s*练习问题 1/ })).toBeVisible();
	expect(screen.getByRole("button", { name: "上一题" })).toBeDisabled();
	fireEvent.click(screen.getByRole("button", { name: "对照招聘原文" }));
	expect(screen.getByText("需要熟悉 Excel", { selector: "mark" })).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "查看回答思路" }));
	expect(screen.getByText("先讲具体做法，再说明结果。")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "下一题" }));
	expect(screen.getByRole("heading", { name: /模拟题 2：\s*练习问题 2/ })).toBeVisible();
	expect(screen.getByText("先讲具体做法，再说明结果。")).not.toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: /05.*练习问题 5/ }));
	expect(screen.getByRole("heading", { name: /模拟题 5：\s*练习问题 5/ })).toBeVisible();
	expect(screen.getByRole("button", { name: "下一题" })).toBeDisabled();
	expect(api.generate).toHaveBeenCalledTimes(1);
});

it("caps selected facts at ten and preserves the chosen fact and draft after a failed generation", async () => {
	api.destination.mockResolvedValue(destination);
	api.generate.mockRejectedValue(new Error("provider failure"));
	api.list.mockResolvedValue([]);
	const manyFacts = { ...profile, skills: Array.from({ length: 12 }, (_, index) => `技能${index + 1}`) };
	renderPanel({ profile: manyFacts });
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	const checks = await screen.findAllByRole("checkbox");
	for (let index = 0; index < 10; index++) {
		const checkbox = checks[index];
		if (!checkbox) throw new Error(`Missing fact checkbox ${index + 1}`);
		fireEvent.click(checkbox);
	}
	expect(checks[10]).toBeDisabled();
	fireEvent.change(screen.getByRole("textbox", { name: "补充真实事实" }), { target: { value: "补充事实保留" } });
	fireEvent.click(screen.getByRole("button", { name: "添加事实" }));
	fireEvent.click(screen.getByRole("checkbox", { name: "本次发送：技能：技能10" }));
	fireEvent.click(screen.getByRole("checkbox", { name: "本次发送：补充事实保留" }));
	fireEvent.click(screen.getByRole("button", { name: "预览本次发送内容" }));
	const dialog = screen.getByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送并生成模拟题" }));
	expect(await within(dialog).findByRole("alert")).toHaveTextContent("面试题没有生成");
	expect(within(dialog).getByText("补充事实保留")).toBeTruthy();
	expect(screen.getByRole("checkbox", { name: "本次发送：技能：技能1" })).toBeChecked();
	expect(api.generate).toHaveBeenCalledTimes(1);
});

it("does not show an in-flight result after switching account and reading", async () => {
	api.destination.mockResolvedValue(destination);
	api.list.mockResolvedValue([]);
	let resolveGenerate: ((value: typeof generated) => void) | undefined;
	api.generate.mockReturnValue(
		new Promise((resolve) => {
			resolveGenerate = resolve;
		}),
	);
	const view = render(
		<I18nProvider i18n={i18n}>
			<InterviewPrepPanel
				key="account-1:job-1"
				accountId="account-1"
				jobReadingId="job-1"
				posting={posting}
				profile={profile}
			/>
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	fireEvent.click(await screen.findByRole("checkbox", { name: "本次发送：技能：Excel" }));
	fireEvent.click(screen.getByRole("button", { name: "预览本次发送内容" }));
	fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "确认发送并生成模拟题" }));
	await waitFor(() => expect(api.generate).toHaveBeenCalledTimes(1));
	view.rerender(
		<I18nProvider i18n={i18n}>
			<InterviewPrepPanel
				key="account-2:job-2"
				accountId="account-2"
				jobReadingId="job-2"
				posting="另一份岗位"
				profile={profile}
			/>
		</I18nProvider>,
	);
	resolveGenerate?.(generated);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(screen.queryByText("以下内容只供练习，不代表招聘方实际题目。")).toBeNull();
	api.destination.mockResolvedValue(destination);
	fireEvent.click(screen.getByRole("button", { name: "检查 AI 服务并开始" }));
	await waitFor(() =>
		expect(api.list).toHaveBeenCalledWith({ jobReadingId: "job-2" }, { context: { accountId: "account-2" } }),
	);
});
