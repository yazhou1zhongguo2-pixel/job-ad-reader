// @vitest-environment happy-dom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { RichTextEditor } from "./rich-text-editor-field";
import { authorizeAiRequest } from "@/libs/orpc/ai-consent";

const fixture = vi.hoisted(() => ({
	requests: [] as unknown[],
	consents: [] as Array<{ title: string; description: string }>,
	result: {} as { text: string; why: string; addsFacts: boolean; aiOperationIds?: string[]; aiUsage?: unknown },
	provider: {
		id: "current-provider",
		label: "Current AI",
		provider: "openai-compatible",
		model: "main",
		fastModel: "fast",
		baseURL: "https://provider.example/v1",
		recipientVersion: "recipient-a",
	},
}));
vi.mock("@reactive-resume/ui/hooks/use-breakpoint", () => ({ useBreakpoint: () => "desktop" }));
vi.mock("@reactive-resume/ui/hooks/use-keyboard-inset", () => ({ useKeyboardInset: () => 0 }));
vi.mock("@/hooks/use-confirm", async (importOriginal) => {
	const original = await importOriginal<typeof import("@/hooks/use-confirm")>();
	return {
		...original,
		usePrompt: () => vi.fn(),
		confirmOperation: vi.fn(async (title: string, options: { description: string }) => {
			fixture.consents.push({ title, description: options.description });
			return true;
		}),
	};
});
vi.mock("@/features/assistant/provider-setup", () => ({ SetUpAi: () => null }));
vi.mock("@/features/settings/integrations/hooks/use-has-usable-ai-provider", () => ({
	useHasUsableAiProvider: () => ({
		hasUsableProvider: true,
		usableProviders: [fixture.provider],
	}),
}));
vi.mock("@/libs/orpc/client", () => ({ orpc: { ai: { improve: { mutationOptions: () => ({}) } } } }));
vi.mock("@tanstack/react-query", async (importOriginal) => {
	const original = await importOriginal<typeof import("@tanstack/react-query")>();
	const { useState } = await import("react");
	return {
		...original,
		useMutation: () => {
			const [data, setData] = useState<typeof fixture.result | null>(null);
			return {
				data,
				error: null,
				isPending: false,
				mutate: (input: unknown) => {
					fixture.requests.push(input);
					setData(fixture.result);
				},
				reset: () => setData(null),
			};
		},
	};
});

beforeEach(() => {
	i18n.load("en", {});
	i18n.activate("en");
	fixture.requests = [];
	fixture.consents = [];
	fixture.provider = {
		id: "current-provider",
		label: "Current AI",
		provider: "openai-compatible",
		model: "main",
		fastModel: "fast",
		baseURL: "https://provider.example/v1",
		recipientVersion: "recipient-a",
	};
	fixture.result = {
		text: "Reviewed replacement",
		why: "Clearer",
		addsFacts: false,
		aiOperationIds: ["reviewed-improve"],
		aiUsage: { requests: 2, models: [{ label: "Original AI", provider: "openai-compatible", model: "actual-fast" }] },
	};
});

async function review({
	send = true,
	action = "Stronger verb",
	locale = "en",
}: { send?: boolean; action?: string; locale?: string } = {}) {
	i18n.load(locale, {});
	i18n.activate(locale);
	const onChange = vi.fn();
	const app = () => (
		<I18nProvider i18n={i18n}>
			<RichTextEditor
				label="Summary"
				value={'<p data-resume-whitespace="preserve">Original line</p>'}
				onChange={onChange}
			/>
		</I18nProvider>
	);
	const view = render(app());
	const editor = await screen.findByRole("textbox", { name: "Summary" });
	await act(async () => editor.focus());
	fireEvent.click(screen.getByRole("button", { name: "Improve" }));
	if (action === "Ask for something else…") {
		fireEvent.click(screen.getByRole("button", { name: action }));
		fireEvent.change(screen.getByRole("textbox", { name: "What should change?" }), {
			target: { value: "Keep it concise" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Ask" }));
	} else {
		fireEvent.click(screen.getByRole("button", { name: action }));
	}
	expect(onChange).not.toHaveBeenCalled();
	expect(fixture.requests).toHaveLength(0);
	const chinese = locale.toLowerCase().startsWith("zh");
	const previewName = chinese ? "发送前请核对" : "Review before sending";
	expect(screen.getByRole("group", { name: previewName })).toBeVisible();
	const preview = screen.getByRole("group", { name: previewName });
	expect(within(preview).getByText(chinese ? "选中的文本" : "Selected line")).toBeVisible();
	expect(within(preview).getByText(chinese ? "发送的字段上下文" : "Field context sent")).toBeVisible();
	expect(within(preview).getAllByText("Original line")).toHaveLength(2);
	expect(within(preview).getByText(chinese ? "强化动词" : action)).toBeVisible();
	expect(within(preview).getByText(chinese ? "AI 服务" : "AI service")).toBeVisible();
	expect(within(preview).getByText("Current AI")).toBeVisible();
	expect(within(preview).queryByText("Current AI · fast")).not.toBeInTheDocument();
	if (send) fireEvent.click(screen.getByRole("button", { name: chinese ? "确认发送" : "Confirm and send" }));
	return {
		onChange,
		rerender: () => view.rerender(app()),
	};
}

it.each([false, true])("Replace carries only reviewed sources, including identical wording=%s", async (sameWords) => {
	if (sameWords) fixture.result.text = "Original line";
	const { onChange } = await review();
	expect(fixture.requests).toEqual([expect.objectContaining({ includeProvenance: true, line: "Original line" })]);
	expect(screen.getByText("AI request attempts: 2")).toBeVisible();
	expect(screen.getByText("Original AI · openai-compatible · actual-fast")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "Replace" }));
	expect(onChange).toHaveBeenCalledExactlyOnceWith(
		'<p data-resume-whitespace="preserve">' + fixture.result.text + "</p>",
		{
			newStep: true,
			aiOperationIds: ["reviewed-improve"],
		},
	);
	expect(fixture.requests).toHaveLength(1);
});

it("Keep mine adds no document sources", async () => {
	const { onChange } = await review();
	expect(fixture.requests).toHaveLength(1);
	fireEvent.click(screen.getByRole("button", { name: "Keep mine" }));
	expect(onChange).not.toHaveBeenCalled();
	expect(fixture.requests).toHaveLength(1);
});

it("custom instruction and exact request fields are reviewed before sending", async () => {
	const { onChange } = await review({ action: "Ask for something else…", send: false });
	const preview = screen.getByRole("group", { name: "Review before sending" });
	expect(within(preview).getByText("Ask for something else…")).toBeVisible();
	expect(within(preview).getByText("Keep it concise")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "Confirm and send" }));
	expect(fixture.requests).toEqual([
		expect.objectContaining({
			aiProviderId: "current-provider",
			action: "custom",
			line: "Original line",
			where: "Summary",
			context: "Original line",
			request: "Keep it concise",
		}),
	]);
	expect(onChange).not.toHaveBeenCalled();
});

it("confirms the frozen improve request with the global provider destination", async () => {
	await review();
	const input = fixture.requests[0];
	const provider = {
		...fixture.provider,
		managed: false,
		enabled: true,
		testStatus: "success",
	};
	const api = {
		aiProviders: { list: vi.fn(async () => [provider]) },
		auth: { getProfile: vi.fn(async () => ({ id: "user-a" })) },
	} as never;
	const authorization = await authorizeAiRequest(["ai", "improve"], input, api);
	expect(fixture.consents).toHaveLength(1);
	const consent = fixture.consents[0];
	if (!consent) throw new Error("Expected global AI consent prompt");
	expect(consent.title).toContain("Current AI");
	expect(consent.description).toContain("Current AI · fast · https://provider.example/v1");
	expect(consent.description).toContain("The selected line, surrounding field text, and your rewrite instructions.");
	expect(authorization?.aiDestination).toBe(JSON.stringify([provider.id, provider.recipientVersion]));
});

it("shows the new resume preview copy in Chinese locale", async () => {
	await review({ send: false, locale: "zh-CN" });
	const preview = screen.getByRole("group", { name: "发送前请核对" });
	expect(within(preview).getByText(/生成结果仅供参考/)).toBeVisible();
	expect(within(preview).getByText("强化动词")).toBeVisible();
	expect(within(preview).getByText("确认发送")).toBeVisible();
});

it("refuses to send a preview when selected provider model changed", async () => {
	const { rerender } = await review({ send: false });
	fixture.provider = { ...fixture.provider, fastModel: "new-fast" };
	rerender();
	expect(screen.getByRole("alert")).toHaveTextContent("AI service changed");
	const send = screen.getByRole("button", { name: "Confirm and send" });
	expect(send).toBeDisabled();
	fireEvent.click(send);
	expect(fixture.requests).toHaveLength(0);
});

it("keeps the existing immediate request path for cover letters", async () => {
	const onChange = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<RichTextEditor
				label="Letter"
				value="<p>Dear team</p>"
				onChange={onChange}
				improve={{ letter: true, applicationId: "job-a" }}
			/>
		</I18nProvider>,
	);
	const editor = await screen.findByRole("textbox", { name: "Letter" });
	await act(async () => editor.focus());
	fireEvent.click(screen.getByRole("button", { name: "Improve" }));
	fireEvent.click(screen.getByRole("button", { name: "Tie to the posting" }));
	expect(fixture.requests).toEqual([
		expect.objectContaining({ action: "posting", applicationId: "job-a", line: "Dear team" }),
	]);
	expect(screen.queryByRole("group", { name: "Review before sending" })).not.toBeInTheDocument();
});

it("older source-less response can be accepted without repeating generation", async () => {
	fixture.result = { text: "Older suggestion", why: "Clearer", addsFacts: false };
	const { onChange } = await review();
	expect(fixture.requests).toHaveLength(1);
	expect(screen.getByText("AI request history unavailable for this result.")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "Replace" }));
	expect(onChange).toHaveBeenCalledExactlyOnceWith('<p data-resume-whitespace="preserve">Older suggestion</p>', {
		newStep: true,
		aiOperationIds: undefined,
	});
	expect(fixture.requests).toHaveLength(1);
});

it.each([false, true])("editor Undo and Redo carry the accepted source change (same wording=%s)", async (sameWords) => {
	if (sameWords) fixture.result.text = "Original line";
	const { onChange } = await review();
	expect(fixture.requests).toHaveLength(1);
	fireEvent.click(screen.getByRole("button", { name: "Replace" }));
	const editor = screen.getByRole("textbox", { name: "Summary" });
	fireEvent.keyDown(editor, { key: "z", code: "KeyZ", ctrlKey: true });
	expect(onChange).toHaveBeenLastCalledWith('<p data-resume-whitespace="preserve">Original line</p>', {
		newStep: true,
		removedAiOperationIds: ["reviewed-improve"],
	});
	fireEvent.keyDown(editor, { key: "z", code: "KeyZ", ctrlKey: true, shiftKey: true });
	expect(onChange).toHaveBeenLastCalledWith('<p data-resume-whitespace="preserve">' + fixture.result.text + "</p>", {
		newStep: true,
		aiOperationIds: ["reviewed-improve"],
	});
	expect(fixture.requests).toHaveLength(1);
});
