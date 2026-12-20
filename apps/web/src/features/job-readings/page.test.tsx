// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { JobReadingError } from "./client";
import { JobReadingsPage } from "./page";
import { getLocaleMessages } from "@/libs/locale";

const api = vi.hoisted(() => ({
	destination: vi.fn(),
	followUp: vi.fn(),
	analyze: vi.fn(),
	list: vi.fn(),
	get: vi.fn(),
	userId: "test-user",
}));

vi.mock("./client", async (importOriginal) => ({
	...(await importOriginal<typeof import("./client")>()),
	jobReadings: {
		destination: api.destination,
		followUp: api.followUp,
		analyze: api.analyze,
		list: api.list,
		get: api.get,
	},
}));
vi.mock("@/libs/auth/client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: api.userId } }, isPending: false }) },
}));

const reading = {
	id: "reading-1",
	status: "complete" as const,
	saveStatus: "saved" as const,
	posting: "招聘启事原文",
	profile: { major: "", certificates: [], skills: [], experience: "" },
	createdAt: new Date().toISOString(),
	blocks: { terms: [], conditions: [], gaps: [], preparation: [], risks: [] },
};

function renderPage(props: Parameters<typeof JobReadingsPage>[0] = {}) {
	return render(
		<I18nProvider i18n={i18n}>
			<JobReadingsPage {...props} />
		</I18nProvider>,
	);
}

beforeAll(async () => {
	i18n.loadAndActivate(await getLocaleMessages("zh-CN"));
});

async function openReading() {
	api.list.mockResolvedValue({
		items: [{ id: reading.id, status: "complete", createdAt: reading.createdAt, posting: reading.posting }],
	});
	api.get.mockResolvedValue(reading);
	const rendered = renderPage();
	const recordButton = screen.getAllByRole("button", { name: "我的记录" })[0];
	if (!recordButton) throw new Error("Missing records button");
	fireEvent.click(recordButton);
	fireEvent.click(await screen.findByRole("button", { name: "查看" }));
	await screen.findByText("围绕当前招聘启事提问");
	return rendered;
}

it("keeps one submit action after the optional fields and never overwrites typed text with the sample", () => {
	renderPage({ initialView: "input" });
	const field = screen.getByRole("textbox", { name: /招聘启事原文/ });
	const sample = screen.getByRole("button", { name: "填入虚构演示样例" });
	const confirm = screen.getByRole("button", { name: /确认内容并解读/ });
	const profile = screen.getByRole("region", { name: /关于你/ });
	expect(confirm).toBeDisabled();
	expect(profile.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	fireEvent.change(field, { target: { value: "自己的招聘原文" } });
	expect(sample).toBeDisabled();
	expect(confirm).toBeEnabled();
	fireEvent.click(sample);
	expect(field).toHaveValue("自己的招聘原文");
	fireEvent.change(field, { target: { value: "" } });
	fireEvent.click(sample);
	expect((field as HTMLTextAreaElement).value).toContain("虚构演示样例");
	expect(api.analyze).not.toHaveBeenCalled();
	expect(api.destination).not.toHaveBeenCalled();
});

it("puts posting-specific questions before the fixed reading blocks", async () => {
	api.get.mockResolvedValue(reading);
	renderPage({ initialView: "input", initialReadingId: reading.id });

	const questionHeading = await screen.findByRole("heading", { name: "围绕当前招聘启事提问" });
	const firstBlock = screen.getByRole("heading", { name: "词句解释" });
	expect(Boolean(questionHeading.compareDocumentPosition(firstBlock) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
});

const destination = {
	available: true,
	destination: "provider:model",
	label: "Provider",
	provider: "provider",
	model: "model",
	host: "example.test",
};

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
	api.userId = "test-user";
});

it("shows answer after confirmation on narrow viewport", async () => {
	Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
	const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
	const scrollIntoView = vi.fn();
	Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
	api.destination.mockResolvedValue({
		available: true,
		destination: "provider:model",
		label: "Provider",
		provider: "provider",
		model: "model",
		host: "example.test",
	});
	let resolveFollowUp: ((value: { answer: string }) => void) | undefined;
	api.followUp.mockReturnValue(
		new Promise((resolve: (value: { answer: string }) => void) => {
			resolveFollowUp = resolve;
		}),
	);
	await openReading();

	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "需要哪些技能？" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	fireEvent.click(await screen.findByRole("button", { name: "确认发送" }));
	expect(screen.getByRole("button", { name: "正在发送…" })).toBeDisabled();
	expect(screen.getByText("正在根据招聘原文查找依据，请稍候…")).toBeTruthy();
	resolveFollowUp?.({ answer: "招聘原文：岗位要求。\n请向招聘方核实。" });

	try {
		const answer = await screen.findByText(
			(_, element) => element?.tagName === "P" && Boolean(element.textContent?.startsWith("招聘原文：岗位要求。")),
		);
		const answerStatus = answer.closest('[role="status"]');
		expect(answerStatus).toBeTruthy();
		expect(screen.getByText("追问：需要哪些技能？")).toBeTruthy();
		await waitFor(() => expect(scrollIntoView.mock.contexts[0]).toBe(answerStatus));
		expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
		expect(api.followUp).toHaveBeenCalledWith("reading-1", "需要哪些技能？", "provider:model");
	} finally {
		if (originalScrollIntoView) Object.defineProperty(Element.prototype, "scrollIntoView", originalScrollIntoView);
		else delete (Element.prototype as Partial<Element>).scrollIntoView;
	}
});

it("keeps question and shows send failure in confirmation dialog", async () => {
	api.destination.mockResolvedValue({
		available: true,
		destination: "provider:model",
		label: "Provider",
		provider: "provider",
		model: "model",
		host: "example.test",
	});
	api.followUp.mockRejectedValue(new Error("当前 AI 服务暂不可用，请检查服务配置后重试。"));
	await openReading();

	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "需要哪些技能？" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	const dialog = await screen.findByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));

	expect(await within(dialog).findByRole("alert")).toHaveTextContent("当前 AI 服务暂不可用");
	expect(within(dialog).getByText("需要哪些技能？")).toBeTruthy();
	fireEvent.click(within(dialog).getByRole("button", { name: "返回修改" }));
	expect(screen.getByRole("textbox", { name: "追问内容" })).toHaveValue("需要哪些技能？");
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("closes follow-up confirmation with Escape and restores focus to its trigger", async () => {
	api.destination.mockResolvedValue(destination);
	await openReading();

	const question = screen.getByRole("textbox", { name: "追问内容" });
	const trigger = screen.getByRole("button", { name: "发送追问" });
	fireEvent.change(question, { target: { value: "需要哪些技能？" } });
	trigger.focus();
	fireEvent.click(trigger);

	const dialog = await screen.findByRole("dialog", { name: "确认追问内容" });
	expect(dialog.className).toContain("max-h-[calc(100svh-2rem)]");
	expect(dialog.className).toContain("overflow-y-auto");
	await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

	fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	expect(question).toHaveValue("需要哪些技能？");
	expect(document.activeElement).toBe(trigger);
});

it("closes analysis confirmation with Escape and restores focus without clearing the posting", async () => {
	api.destination.mockResolvedValue(destination);
	renderPage({ initialView: "input" });

	const posting = screen.getByRole("textbox", { name: /招聘启事原文/ });
	const trigger = screen.getByRole("button", { name: /确认内容并解读/ });
	fireEvent.change(posting, { target: { value: "【虚构】运营岗位招聘启事" } });
	trigger.focus();
	fireEvent.click(trigger);

	const dialog = await screen.findByRole("dialog", { name: "确认本次发送的内容" });
	expect(dialog.className).toContain("max-h-[calc(100svh-2rem)]");
	expect(dialog.className).toContain("overflow-y-auto");
	await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

	fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	expect(posting).toHaveValue("【虚构】运营岗位招聘启事");
	expect(document.activeElement).toBe(trigger);
});

it("requires a fresh destination after configuration changes", async () => {
	api.destination
		.mockResolvedValueOnce({
			available: true,
			destination: "provider:old-model",
			label: "Provider",
			provider: "provider",
			model: "old-model",
			host: "example.test",
		})
		.mockResolvedValueOnce({
			available: true,
			destination: "provider:new-model",
			label: "Provider",
			provider: "provider",
			model: "new-model",
			host: "example.test",
		});
	api.followUp.mockRejectedValue(new JobReadingError("服务配置已变化", 409));
	await openReading();
	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "需要哪些技能？" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	const dialog = await screen.findByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));

	expect(await screen.findByRole("alert")).toHaveTextContent("配置已变化");
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(screen.getByRole("textbox", { name: "追问内容" })).toHaveValue("需要哪些技能？");
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	const refreshedDialog = await screen.findByRole("dialog");
	fireEvent.click(within(refreshedDialog).getByRole("button", { name: "确认发送" }));
	await waitFor(() =>
		expect(api.followUp).toHaveBeenLastCalledWith("reading-1", "需要哪些技能？", "provider:new-model"),
	);
});

it("clears follow-up state when switching between saved readings", async () => {
	api.destination.mockResolvedValue(destination);
	api.followUp
		.mockResolvedValueOnce({ answer: "答案属于旧岗位。" })
		.mockRejectedValueOnce(new Error("追问暂时失败，请重试。"));
	await openReading();

	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "旧岗位的问题" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	let dialog = await screen.findByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));
	expect(await screen.findByText("答案属于旧岗位。", { exact: false })).toBeTruthy();

	api.list.mockResolvedValue({
		items: [
			{ id: "reading-1", status: "complete", createdAt: reading.createdAt, posting: reading.posting },
			{ id: "reading-2", status: "complete", createdAt: reading.createdAt, posting: "另一份虚构招聘启事" },
		],
	});
	api.get.mockImplementation(async (id: string) =>
		id === "reading-2" ? { ...reading, id, posting: "另一份虚构招聘启事" } : reading,
	);
	fireEvent.click(screen.getByRole("button", { name: "我的记录" }));
	const recordButtons = await screen.findAllByRole("button", { name: "查看" });
	const secondRecordButton = recordButtons[1];
	if (!secondRecordButton) throw new Error("Missing second record view button");
	fireEvent.click(secondRecordButton);
	await waitFor(() => expect(screen.getByRole("textbox", { name: "追问内容" })).toHaveValue(""));
	expect(screen.queryByText("答案属于旧岗位。", { exact: false })).toBeNull();
	expect(screen.queryByRole("alert")).toBeNull();
	expect(screen.queryByRole("dialog")).toBeNull();

	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "新岗位的问题" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	dialog = await screen.findByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));
	expect(await within(dialog).findByRole("alert")).toHaveTextContent("追问暂时失败");
	expect(within(dialog).getByText("新岗位的问题")).toBeTruthy();
	fireEvent.click(within(dialog).getByRole("button", { name: "返回修改" }));
	expect(screen.getByRole("textbox", { name: "追问内容" })).toHaveValue("新岗位的问题");

	fireEvent.click(screen.getByRole("button", { name: "我的记录" }));
	const firstRecordButton = (await screen.findAllByRole("button", { name: "查看" }))[0];
	if (!firstRecordButton) throw new Error("Missing first record view button");
	fireEvent.click(firstRecordButton);
	await waitFor(() => expect(screen.getByRole("textbox", { name: "追问内容" })).toHaveValue(""));
	expect(screen.queryByRole("alert")).toBeNull();
	expect(screen.queryByRole("dialog")).toBeNull();
});

it("clears follow-up state after analyzing a new posting", async () => {
	api.destination.mockResolvedValue(destination);
	api.followUp.mockResolvedValue({ answer: "旧岗位的答案。" });
	api.analyze.mockResolvedValue({ ...reading, id: "reading-2" });
	await openReading();
	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "旧岗位的问题" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	let dialog = await screen.findByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));
	expect(await screen.findByText("旧岗位的答案。", { exact: false })).toBeTruthy();

	fireEvent.click(screen.getByRole("button", { name: "恢复输入并编辑" }));
	fireEvent.change(screen.getByRole("textbox", { name: /招聘启事原文/ }), {
		target: { value: "【虚构新岗位】岗位要求与条件。" },
	});
	fireEvent.click(screen.getByRole("button", { name: /确认内容并解读/ }));
	dialog = await screen.findByRole("dialog");
	expect(within(dialog).getByText("【虚构新岗位】岗位要求与条件。")).toBeTruthy();
	fireEvent.click(within(dialog).getByRole("checkbox"));
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));
	expect(await screen.findByText("围绕当前招聘启事提问")).toBeTruthy();

	expect(screen.getByRole("textbox", { name: "追问内容" })).toHaveValue("");
	expect(screen.queryByText("旧岗位的问题")).toBeNull();
	expect(screen.queryByText("旧岗位的答案。", { exact: false })).toBeNull();
	expect(screen.queryByRole("alert")).toBeNull();
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(api.analyze).toHaveBeenCalledWith("【虚构新岗位】岗位要求与条件。", expect.any(Object), "provider:model");
});

it("resets follow-up state when the signed-in account changes", async () => {
	api.destination.mockResolvedValue(destination);
	api.followUp.mockResolvedValue({ answer: "账户一的答案。" });
	const rendered = await openReading();
	fireEvent.change(screen.getByRole("textbox", { name: "追问内容" }), { target: { value: "账户一的问题" } });
	fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
	const dialog = await screen.findByRole("dialog");
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));
	expect(await screen.findByText("账户一的答案。", { exact: false })).toBeTruthy();

	api.userId = "test-user-2";
	rendered.rerender(
		<I18nProvider i18n={i18n}>
			<JobReadingsPage />
		</I18nProvider>,
	);
	await screen.findByText("让求职信息更容易理解");
	expect(screen.queryByText("账户一的问题")).toBeNull();
	expect(screen.queryByText("账户一的答案。", { exact: false })).toBeNull();
	expect(screen.queryByRole("dialog")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: /01 \/ 招聘启事/ }));
	expect(screen.queryByRole("textbox", { name: "追问内容" })).toBeNull();
});

it("presents a wide posting field and guided, optional profile inputs", () => {
	renderPage();
	fireEvent.click(screen.getByRole("button", { name: /01 \/ 招聘启事/ }));

	const posting = screen.getByRole("textbox", { name: /招聘启事原文/ });
	expect(posting.className).toContain("w-full");
	expect(posting.className).toContain("resize");
	expect(posting.className).toContain("max-w-full");

	expect(screen.queryByRole("textbox", { name: "证书名称" })).toBeNull();
	fireEvent.click(screen.getByRole("radio", { name: "有" }));
	expect(screen.getByRole("textbox", { name: "证书名称" })).toBeTruthy();
	fireEvent.click(screen.getByRole("radio", { name: "没有" }));
	expect(screen.queryByRole("textbox", { name: "证书名称" })).toBeNull();
	fireEvent.click(screen.getByRole("radio", { name: "暂不提供" }));
	expect(screen.queryByRole("textbox", { name: "证书名称" })).toBeNull();

	expect(screen.getAllByRole("checkbox")).toHaveLength(18);
	expect(screen.getByRole("checkbox", { name: "ERP 系统" })).toBeTruthy();
	expect(screen.getByRole("textbox", { name: "其他技能" })).toBeTruthy();
	expect(screen.getByRole("textbox", { name: "经历补充（选填）" })).toHaveAttribute("maxLength", "1000");
	expect(screen.getByText(/不用按固定格式写/)).toBeTruthy();
	expect(screen.getByText(/在门店实习时/)).toBeTruthy();
});

it("opens directly at the posting form when entered from the workbench", () => {
	renderPage({ initialView: "input", onBackToHome: vi.fn() });

	expect(screen.getByRole("textbox", { name: /招聘启事原文/ })).toBeTruthy();
	expect(screen.queryByText("让求职信息更容易理解")).toBeNull();
	expect(screen.queryByRole("button", { name: /01 \/ 招聘启事/ })).toBeNull();
	expect(screen.getByRole("button", { name: /返回工作台/ })).toBeTruthy();
	expect(screen.getByRole("button", { name: "查看已保存解读" })).toBeTruthy();
});

it("returns to the workbench after signing in from the public job-reading page", () => {
	api.userId = "";
	renderPage();

	expect(screen.getByRole("link", { name: "登录" })).toHaveAttribute("href", "/auth/login?callbackURL=%2Fdashboard");
});

it("opens saved readings directly and returns to My without starting a new analysis", async () => {
	api.list.mockResolvedValue({
		items: [{ id: reading.id, status: "complete", createdAt: reading.createdAt, posting: reading.posting }],
	});
	const backToMy = vi.fn();
	renderPage({ initialView: "records", onBackToHome: backToMy });

	expect(await screen.findByRole("heading", { name: "我的记录" })).toBeTruthy();
	expect(api.list).toHaveBeenCalledWith(false);
	expect(screen.queryByRole("textbox", { name: /招聘启事原文/ })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "返回我的" }));
	expect(backToMy).toHaveBeenCalledTimes(1);
});

it("opens a specific saved reading directly without first visiting the history list", async () => {
	api.get.mockResolvedValue(reading);
	const backToMy = vi.fn();
	renderPage({ initialView: "input", initialReadingId: reading.id, onBackToHome: backToMy });

	expect(await screen.findByRole("heading", { name: "解读结果" })).toBeTruthy();
	expect(api.get).toHaveBeenCalledExactlyOnceWith(reading.id);
	expect(api.list).not.toHaveBeenCalled();
	expect(screen.getByText("已保存到我的记录")).toBeTruthy();
});

it("returns to the input form after opening saved readings from the input page", async () => {
	api.list.mockResolvedValue({
		items: [{ id: reading.id, status: "complete", createdAt: reading.createdAt, posting: reading.posting }],
	});
	renderPage({ initialView: "input" });
	fireEvent.click(screen.getByRole("button", { name: "查看已保存解读" }));

	expect(await screen.findByRole("heading", { name: "我的记录" })).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "返回解读" }));
	expect(screen.getByRole("textbox", { name: /招聘启事原文/ })).toBeTruthy();
});

it("links the job-reading home to the standalone resume and profile pages", () => {
	renderPage();
	const resume = screen.getByRole("link", { name: /制作简历/ });
	const profile = screen.getByRole("link", { name: /整理个人经历/ });
	expect(resume).toHaveAttribute("href", "/dashboard/resumes/");
	expect(profile).toHaveAttribute("href", "/dashboard/profile-insights");
});

it("shows sent content and service name without internal provider settings", async () => {
	api.destination.mockResolvedValue({
		available: true,
		destination: "provider:model",
		label: "读懂助手",
		provider: "private-provider-value",
		model: "private-model-value",
		host: "https://private.internal",
	});
	api.analyze.mockResolvedValue({ ...reading, id: "reading-1" });
	api.get.mockResolvedValue(reading);
	renderPage();
	fireEvent.click(screen.getByRole("button", { name: /01 \/ 招聘启事/ }));
	fireEvent.change(screen.getByRole("textbox", { name: /招聘启事原文/ }), {
		target: { value: "【虚构】电商运营助理岗位要求" },
	});
	fireEvent.click(screen.getByRole("button", { name: /确认内容并解读/ }));

	const dialog = await screen.findByRole("dialog");
	expect(within(dialog).getByText("将发送给：读懂助手")).toBeTruthy();
	expect(within(dialog).getByText("【虚构】电商运营助理岗位要求")).toBeTruthy();
	expect(within(dialog).queryByText(/private-provider-value|private-model-value|private\.internal/)).toBeNull();
	expect(within(dialog).getByRole("button", { name: "返回修改" })).toBeTruthy();
	fireEvent.click(within(dialog).getByRole("checkbox"));
	fireEvent.click(within(dialog).getByRole("button", { name: "确认发送" }));

	await screen.findByText("围绕当前招聘启事提问");
	expect(api.analyze).toHaveBeenCalledWith(
		"【虚构】电商运营助理岗位要求",
		expect.objectContaining({ certificates: [], skills: [] }),
		"provider:model",
	);
});
