import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";
import { bundle, mobileRequire as req, tag } from "./harness.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const { Window } = await import(pathToFileURL(req.resolve("happy-dom")).href);
const window = new Window();
Object.assign(globalThis, {
	window,
	document: window.document,
	HTMLElement: window.HTMLElement,
	IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", { configurable: true, value: window.navigator });
const React = req("react");
const { act, cleanup, fireEvent, render, screen } = req("@testing-library/react");
const h = React.createElement;
let fixture;
const View = ({ children }) => h("div", null, children);
const Text = ({ children }) => h("span", null, children);
const Button = ({ label, onPress, disabled }) => h("button", { onClick: onPress, disabled }, label);
const TextField = ({ label, value, onChangeText }) =>
	h(
		"label",
		null,
		label,
		h("input", { "aria-label": label, value, onChange: (event) => onChangeText(event.target.value) }),
	);
const provider = {
	id: "fixture-provider",
	label: "Fictional AI",
	provider: "openai-compatible",
	baseURL: "https://ai.fictional.test/v1",
	recipientVersion: "fixture-recipient-version",
	model: "main",
	fastModel: "fast-target",
	capableModel: null,
};
const deps = {
	react: React,
	"react/jsx-runtime": req("react/jsx-runtime"),
	"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
	"@orpc/client": { ORPCError: class ORPCError extends Error {} },
	"@tanstack/react-query": {
		useMutation: () => {
			const [error, setError] = React.useState(null);
			return {
				data: null,
				error,
				isPending: false,
				isError: Boolean(error),
				mutate(input) {
					fixture.requests.push(input);
					if (fixture.failNext) {
						fixture.failNext = false;
						setError(new Error("private provider detail"));
					}
				},
				reset() {
					setError(null);
				},
			};
		},
	},
	"react-native": { View },
	"@reactive-resume/ai/task-models": { aiModelForTask: (value) => value.fastModel },
	"@reactive-resume/ai/types": { aiDestination: (value) => `${value.id}:${value.recipientVersion}` },
	"@reactive-resume/utils/http": { isNetworkError: () => false },
	"@/api/client": { orpc: { ai: { improve: { mutationOptions: () => ({}) } } } },
	"@/features/ai/providers": {
		AIProviderSetupSheet: () => null,
		useHasAIProvider: () => ({ hasAIProvider: true, defaultProvider: fixture.provider, isLoading: false }),
	},
	"@/features/ai/usage": { AiResultUsage: () => null },
	"@/ui": {
		View,
		Text,
		Button,
		ListRow: ({ title, onPress }) => h("button", { onClick: onPress }, title),
		TextField,
		useTheme: () => ({ colors: {}, radius: {}, space: { s2: 8, s3: 12 } }),
	},
};
const { ImprovePanel } = bundle("../src/features/write/improve.tsx", deps, { absWorkingDir: root });

async function mount() {
	fixture = { requests: [], provider, failNext: false };
	const onReplace = async () => true;
	const props = {
		line: { index: 0, text: "Selected resume line" },
		where: "Experience · Product designer",
		context: `Selected resume line\n${"surrounding context ".repeat(600)}`,
		onClose() {},
		onReplace,
	};
	const view = render(h(ImprovePanel, props));
	return { view, rerender: () => view.rerender(h(ImprovePanel, props)) };
}

test.afterEach(() => cleanup());
test.after(() => window.close());

test("resume Improve previews exact frozen request and destination before sending", async () => {
	await mount();
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Make it shorter" })));
	assert.equal(fixture.requests.length, 0, "preview must not call mutation");
	assert.ok(screen.getAllByText("Selected resume line").length >= 2);
	assert.ok(screen.getByText("Experience · Product designer"));
	const sentContext = `Selected resume line\n${"surrounding context ".repeat(600)}`.slice(0, 10_000);
	assert.ok([...document.querySelectorAll("span")].some((node) => node.textContent === sentContext));
	assert.ok(screen.getByText("Make it shorter"));
	assert.ok(screen.getByText("Fictional AI"));
	assert.equal(screen.queryByText(/fast-target|ai\.fictional\.test/), null);
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm and send" })));
	assert.deepEqual(fixture.requests, [
		{
			aiProviderId: "fixture-provider",
			includeProvenance: true,
			action: "shorter",
			line: "Selected resume line",
			where: "Experience · Product designer",
			context: `Selected resume line\n${"surrounding context ".repeat(600)}`.slice(0, 10_000),
		},
	]);
});

test("resume custom instructions stay visible and are retained for retry; provider change blocks confirmation", async () => {
	const { rerender } = await mount();
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask for something else…" })));
	const input = screen.getByRole("textbox", { name: "What should change?" });
	await act(async () => fireEvent.change(input, { target: { value: "Keep the claim factual" } }));
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask", exact: true })));
	assert.ok(screen.getByText("Keep the claim factual"));
	fixture.provider = { ...provider, fastModel: "changed-model" };
	await act(async () => rerender());
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm and send" })));
	assert.equal(fixture.requests.length, 0);
	assert.ok(screen.getByText("The selected AI service changed. Close this preview and choose an action again."));
});

test("returning from a frozen resume preview keeps the custom instruction and sends nothing", async () => {
	await mount();
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask for something else…" })));
	const input = screen.getByRole("textbox", { name: "What should change?" });
	await act(async () => fireEvent.change(input, { target: { value: "Keep the claim factual" } }));
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask", exact: true })));
	assert.equal(fixture.requests.length, 0);
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Back", exact: true })));
	assert.equal(fixture.requests.length, 0);
	assert.equal(screen.getByRole("textbox", { name: "What should change?" }).value, "Keep the claim factual");
});

test("backend detail is hidden and retry keeps exact custom instruction", async () => {
	await mount();
	fixture.failNext = true;
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask for something else…" })));
	await act(async () =>
		fireEvent.change(screen.getByRole("textbox", { name: "What should change?" }), {
			target: { value: "Use active voice" },
		}),
	);
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask", exact: true })));
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm and send" })));
	assert.equal(fixture.requests.length, 1);
	assert.equal(fixture.requests[0].request, "Use active voice");
	assert.ok(screen.getByText("Couldn't get a suggestion. Nothing changed."));
	assert.equal(screen.queryByText("private provider detail"), null);
	await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm and send" })));
	assert.equal(fixture.requests.length, 2);
	assert.deepEqual(fixture.requests[1], fixture.requests[0]);
});
