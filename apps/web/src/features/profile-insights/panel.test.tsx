// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const api = vi.hoisted(() => ({
	accountId: "account-a",
	list: vi.fn(),
	preview: vi.fn(),
	generate: vi.fn(),
	save: vi.fn(),
	remove: vi.fn(),
	getProfile: vi.fn(),
	providers: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	useRouteContext: () => ({ session: { user: { id: api.accountId } } }),
}));
vi.mock("@/libs/orpc/client", () => ({
	client: {
		profileInsights: {
			list: api.list,
			preview: api.preview,
			generate: api.generate,
			save: api.save,
			delete: api.remove,
		},
		auth: { getProfile: api.getProfile },
		aiProviders: { list: api.providers },
	},
}));
vi.mock("@reactive-resume/ai/types", () => ({
	aiDestination: (provider: { id: string; recipientVersion: string }) => `${provider.id}:${provider.recipientVersion}`,
}));

import type { Fact } from "@/features/career/hooks";
import { ProfileInsightsPanel } from "./panel";

const facts = [
	{ id: "fact-a", text: "我把服务故障减少了 20%。", category: "accomplishment", status: "active", applicationId: null },
	{ id: "fact-b", text: "未选择的私密事实。", category: "experience", status: "active", applicationId: null },
	{ id: "fact-private", text: "申请专用事实。", category: "experience", status: "active", applicationId: "job-a" },
] as unknown as Fact[];
const provider = {
	id: "provider-a",
	recipientVersion: "rev-a",
	label: "测试服务",
	provider: "openai-compatible",
	model: "mock-model",
	baseURL: "https://ai.example.test/v1",
	enabled: true,
	testStatus: "success",
	managed: false,
};
const profileDraft = {
	facts: [{ id: "fact-a", text: facts[0]?.text ?? "", category: "accomplishment" }],
	version: "v".repeat(64),
	data: {
		summary: "可靠交付能力。",
		strengths: [
			{
				capability: "可靠性改进",
				evidence: [{ factId: "fact-a", quote: "我把服务故障减少了 20%。" }],
				displayAs: "resume" as const,
			},
		],
		pendingQuestions: ["补充统计周期。"],
	},
};
const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
};

beforeEach(() => {
	vi.clearAllMocks();
	api.accountId = "account-a";
	api.list.mockResolvedValue([]);
	api.preview.mockResolvedValue({ facts: profileDraft.facts, version: profileDraft.version });
	api.generate.mockResolvedValue(profileDraft);
	api.save.mockResolvedValue({
		id: "saved-a",
		title: "我的优势画像",
		data: profileDraft.data,
		sourceFacts: profileDraft.facts,
		sourceFactIds: ["fact-a"],
		sourceVersion: profileDraft.version,
		evidenceState: "current",
	});
	api.getProfile.mockImplementation((_input: unknown, options: { context: { accountId: string } }) => ({
		id: options.context.accountId,
	}));
	api.providers.mockResolvedValue([provider]);
});
afterEach(() => {
	vi.restoreAllMocks();
});

it("shows one actionable empty message until shared facts become available", async () => {
	const { rerender } = render(<ProfileInsightsPanel accountId="account-a" facts={[]} defaultOpen />);
	await screen.findByText("当前没有可用事实。先添加或启用共享事实。");
	expect(screen.queryByText(/本次选择：/)).toBeNull();
	expect(screen.getByRole("button", { name: "预览所选内容" })).toBeDisabled();
	rerender(<ProfileInsightsPanel accountId="account-a" facts={facts} defaultOpen />);
	expect(screen.getByText("本次选择：0 / 2 条 · 尚未选择事实")).toBeTruthy();
	expect(screen.queryByText(/当前没有可用事实/)).toBeNull();
});

it("previews selected active shared facts, requires explicit consent, and saves only the reviewed draft", async () => {
	render(<ProfileInsightsPanel accountId="account-a" facts={facts} />);
	fireEvent.click(screen.getByRole("button", { name: "打开画像工具" }));
	await userEvent.click(screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ }));
	await waitFor(() => expect(api.list).toHaveBeenCalledWith({}, { context: { accountId: "account-a" } }));
	fireEvent.click(screen.getByRole("button", { name: "预览所选内容" }));
	await waitFor(() =>
		expect(api.preview).toHaveBeenCalledWith({ factIds: ["fact-a"] }, { context: { accountId: "account-a" } }),
	);
	expect(screen.getAllByText("我把服务故障减少了 20%。")).toHaveLength(2);
	expect(within(screen.getByLabelText("已选事实预览")).queryByText("未选择的私密事实。")).toBeNull();
	expect(screen.getAllByText("测试服务")).toHaveLength(1);
	expect(screen.queryByText(/mock-model|ai\.example\.test/)).toBeNull();
	expect(api.generate).not.toHaveBeenCalled();
	const generate = screen.getByRole("button", { name: "生成待确认草稿" });
	expect(generate).toBeDisabled();
	await userEvent.click(screen.getByRole("checkbox", { name: /我确认向所示 AI 服务发送这些事实/ }));
	fireEvent.click(generate);
	await screen.findByText("可靠交付能力。");
	expect(api.generate).toHaveBeenCalledWith(
		{ factIds: ["fact-a"], expectedVersion: profileDraft.version, confirmed: true, destination: "provider-a:rev-a" },
		{ context: { accountId: "account-a", aiDestination: "provider-a:rev-a" } },
	);
	fireEvent.click(screen.getByRole("button", { name: "我已核对并保存画像" }));
	await waitFor(() =>
		expect(api.save).toHaveBeenCalledWith(
			{
				factIds: ["fact-a"],
				expectedVersion: profileDraft.version,
				confirmed: true,
				title: "我的优势画像",
				data: profileDraft.data,
			},
			{ context: { accountId: "account-a" } },
		),
	);
});

it("explains the disabled preview, distinguishes sharing from this selection, and previews only checked facts", async () => {
	render(<ProfileInsightsPanel accountId="account-a" facts={facts} />);
	fireEvent.click(screen.getByRole("button", { name: "打开画像工具" }));
	expect(screen.getByText(/以下事实已设置为共享/)).toBeTruthy();
	expect(screen.getByText("本次选择：0 / 2 条 · 尚未选择事实")).toBeTruthy();
	expect(screen.getByText("先勾选至少一条事实，才能生成本次选择的预览。")).toBeTruthy();
	expect(screen.getByRole("button", { name: "预览所选内容" })).toBeDisabled();
	const checkbox = screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ });
	await userEvent.click(checkbox);
	expect(checkbox).toBeChecked();
	expect(screen.getByText("本次选择：1 / 2 条 · 已选择")).toBeTruthy();
	expect(screen.getByRole("button", { name: "预览所选内容" })).toBeEnabled();
	fireEvent.click(screen.getByRole("button", { name: "预览所选内容" }));
	await waitFor(() =>
		expect(api.preview).toHaveBeenCalledWith({ factIds: ["fact-a"] }, { context: { accountId: "account-a" } }),
	);
});

it("selects a reloaded shared fact from its full touch row and makes the preview path clear", async () => {
	// This is the shape returned after a page reload: persisted, active, globally shared fact.
	const persistedFact = facts[0];
	if (!persistedFact) throw new Error("Expected a persisted fact fixture.");
	const reloadedFact = { ...persistedFact, status: "active", applicationId: null };
	render(<ProfileInsightsPanel accountId="account-a" facts={[reloadedFact]} defaultOpen />);

	const checkbox = screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ });
	const row = checkbox.closest("label");
	expect(row).not.toBeNull();
	if (!row) throw new Error("Expected the checkbox to have a touchable label row.");
	const user = userEvent.setup();
	await user.pointer([
		{ keys: "[TouchA>]", target: row },
		{ keys: "[/TouchA]", target: row },
	]);

	expect(checkbox).toBeChecked();
	expect(screen.getByText("本次选择：1 / 1 条 · 已选择")).toBeTruthy();
	expect(screen.getByRole("button", { name: "预览所选内容" })).toBeEnabled();
	expect(row).toHaveAttribute("data-selected", "true");

	fireEvent.click(screen.getByRole("button", { name: "预览所选内容" }));
	await waitFor(() =>
		expect(api.preview).toHaveBeenCalledWith({ factIds: ["fact-a"] }, { context: { accountId: "account-a" } }),
	);
});

it("does not choose a disabled managed AI service over a tested service", async () => {
	api.providers.mockResolvedValue([
		{ ...provider, id: "disabled-managed", label: "已停用服务", managed: true, enabled: false, testStatus: "failed" },
		provider,
	]);
	render(<ProfileInsightsPanel accountId="account-a" facts={facts} />);
	fireEvent.click(screen.getByRole("button", { name: "打开画像工具" }));
	await userEvent.click(screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ }));
	fireEvent.click(screen.getByRole("button", { name: "预览所选内容" }));
	await waitFor(() => expect(api.preview).toHaveBeenCalled());
	expect(screen.getByText("测试服务")).toBeTruthy();
	expect(screen.queryByText("已停用服务")).toBeNull();
});

it("does not show a late result after account changes", async () => {
	const pending = deferred<typeof profileDraft>();
	api.generate.mockReturnValue(pending.promise);
	const view = render(<ProfileInsightsPanel accountId="account-a" facts={facts} />);
	fireEvent.click(screen.getByRole("button", { name: "打开画像工具" }));
	await userEvent.click(screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ }));
	fireEvent.click(screen.getByRole("button", { name: "预览所选内容" }));
	await screen.findByText("我把服务故障减少了 20%。");
	await userEvent.click(screen.getByRole("checkbox", { name: /我确认向所示 AI 服务发送这些事实/ }));
	fireEvent.click(screen.getByRole("button", { name: "生成待确认草稿" }));
	await waitFor(() => expect(api.generate).toHaveBeenCalled());
	api.accountId = "account-b";
	view.rerender(<ProfileInsightsPanel accountId="account-b" facts={facts} />);
	await act(async () => pending.resolve(profileDraft));
	expect(screen.queryByText("可靠交付能力。")).toBeNull();
});

it("clears a saved-profile load error after a successful retry", async () => {
	api.list.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
	render(<ProfileInsightsPanel accountId="account-a" facts={facts} />);
	fireEvent.click(screen.getByRole("button", { name: "打开画像工具" }));
	expect(await screen.findByRole("alert")).toHaveTextContent("暂时无法读取已保存的画像");
	fireEvent.click(screen.getByRole("button", { name: "刷新" }));
	await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
	await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

it.each([
	[
		{ code: "BAD_GATEWAY", message: "The profile draft contains evidence that cannot be verified." },
		/引用无法与所选事实核对/,
	],
	[{ code: "BAD_GATEWAY", message: "upstream timeout" }, /AI 服务未能完成画像生成/],
	[{ code: "BAD_GATEWAY", message: "Profile response structure invalid." }, /无法读取模型返回的画像结构/],
	[{ code: "TIMEOUT", message: "timeout" }, /操作未完成/],
])("shows a safe categorized generation message and retains selection", async (failure, expected) => {
	api.generate.mockRejectedValue(failure);
	render(<ProfileInsightsPanel accountId="account-a" facts={facts} />);
	fireEvent.click(screen.getByRole("button", { name: "打开画像工具" }));
	await userEvent.click(screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ }));
	fireEvent.click(screen.getByRole("button", { name: "预览所选内容" }));
	await screen.findByText("我把服务故障减少了 20%。");
	await userEvent.click(screen.getByRole("checkbox", { name: /我确认向所示 AI 服务发送这些事实/ }));
	fireEvent.click(screen.getByRole("button", { name: "生成待确认草稿" }));
	expect((await screen.findByRole("alert")).textContent).toMatch(expected);
	expect(screen.getByRole("checkbox", { name: /选择事实：我把服务故障减少了/ })).toBeChecked();
});
