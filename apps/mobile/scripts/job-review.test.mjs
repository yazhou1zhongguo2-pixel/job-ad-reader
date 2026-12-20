import assert from "node:assert/strict";
import test from "node:test";
import { load, tag } from "./harness.mjs";

let hooks = [];
let cursor = 0;
let effects = [];
const react = {
	createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
	useState(initial) {
		const index = cursor++;
		if (!(index in hooks)) hooks[index] = typeof initial === "function" ? initial() : initial;
		return [hooks[index], (value) => (hooks[index] = typeof value === "function" ? value(hooks[index]) : value)];
	},
	useRef(initial) {
		const [ref] = react.useState(() => ({ current: initial }));
		return ref;
	},
	useEffect(effect) {
		effects.push(effect);
	},
};
const flatten = (tree) =>
	!tree || typeof tree !== "object"
		? []
		: Array.isArray(tree)
			? tree.flatMap(flatten)
			: [tree, ...flatten(tree.props.children)];
const settle = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
};

function setup(
	atsReview = async () => ({
		summary: "AI summary",
		jdAlignment: { verdict: "Evidence partial", strengths: [], missingConcepts: [] },
		strengths: [],
		suggestions: [],
	}),
) {
	hooks = [];
	cursor = 0;
	effects = [];
	const calls = [];
	const client = {
		ai: {
			atsReview: async (input) => {
				calls.push(input);
				return atsReview(input);
			},
		},
	};
	const modules = {
		react,
		"react-native": { View: "View" },
		"@lingui/core": { i18n: { number: String } },
		"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
		"@tanstack/react-query": {
			useQuery: () => ({ data: null }),
			useQueryClient: () => ({ invalidateQueries: async () => {} }),
		},
		"@reactive-resume/resume/markdown": { buildMarkdown: () => "Resume exact text" },
		"@reactive-resume/resume/proposals": {
			collectPassages: () => [{ id: "p1", location: "Experience · A", text: "Passage exact text", target: {} }],
			applyProposal() {},
			blockText: String,
			canApply: () => false,
			getProposalState: () => "stale",
		},
		"./actions": { editWithUndo() {} },
		"./issues": { getSectionName: () => "Summary" },
		"./review": { mapWritingReview: () => ({ proposals: [], notes: [] }) },
		"@/api/client": {
			client,
			orpc: { ai: { writingReview: { queryOptions: () => ({}) }, usage: { queryOptions: () => ({}) } } },
		},
		"@/draft": {
			useResumeStore: (select) => select({ proposalApplications: [] }),
			getState: () => ({ document: { id: "resume-1" } }),
		},
		"@/features/ai/providers": {
			AIProviderSetupSheet: "Setup",
			useHasAIProvider: () => ({
				usableProviders: [{ id: "provider-1", label: "Provider", model: "model-1" }],
				defaultProvider: { id: "provider-1", label: "Provider", model: "model-1" },
				hasAIProvider: true,
			}),
		},
		"@/features/ai/report-content": { ReportAiContent: "Report" },
		"@/features/ai/usage": { AiResultUsage: "Usage" },
		"@/ui": {
			Banner: "Banner",
			Button: "Button",
			Card: "Card",
			ConfirmDialog: "ConfirmDialog",
			SelectSheet: "SelectSheet",
			Skeleton: "Skeleton",
			Text: "Text",
			TextArea: "TextArea",
			useTheme: () => ({ space: { s1: 1, s2: 2, s3: 3, s4: 4 } }),
		},
	};
	const { Writing } = load("../src/features/check/writing.tsx", modules, {
		jsx: "transform",
		globals: { React: react },
	});
	const props = {
		id: "resume-1",
		data: {},
		issues: [{ finding: { code: "writing", severity: "low" }, title: "Check wording" }],
		offline: false,
		locked: false,
		review: null,
		setReview() {},
	};
	const render = () => {
		cursor = 0;
		effects = [];
		const tree = Writing(props);
		for (const effect of effects) effect();
		return tree;
	};
	const byType = (tree, type) => flatten(tree).find((node) => node.type === type)?.props;
	const button = (tree, label) =>
		flatten(tree).find((node) => node.type === "Button" && node.props.label === label)?.props;
	return { calls, render, byType, button };
}

test("job review waits for confirmation and sends the displayed frozen payload", async () => {
	const app = setup();
	let tree = app.render();
	app.byType(tree, "TextArea").onChangeText("Posting one");
	tree = app.render();
	app.button(tree, "Review resume for this job").onPress();
	tree = app.render();
	assert.equal(app.calls.length, 0);
	const dialog = app.byType(tree, "ConfirmDialog");
	assert.match(dialog.message, /Resume exact text/);
	assert.match(dialog.message, /Passage exact text/);
	assert.match(dialog.message, /Posting one/);
	dialog.onConfirm();
	await settle();
	assert.equal(app.calls.length, 1);
	assert.equal(app.calls[0].jobDescription, "Posting one");
	assert.equal(app.calls[0].extractedText, "Resume exact text");
	assert.equal(app.calls[0].passages[0].text, "Passage exact text");
	assert.equal(app.calls[0].resumeId, undefined);
});

test("changing posting after confirmation discards late response", async () => {
	let finish;
	const app = setup(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			}),
	);
	let tree = app.render();
	app.byType(tree, "TextArea").onChangeText("Posting one");
	tree = app.render();
	app.button(tree, "Review resume for this job").onPress();
	tree = app.render();
	app.byType(tree, "ConfirmDialog").onConfirm();
	app.byType(tree, "TextArea").onChangeText("Posting two");
	finish({ summary: "Stale AI summary", jdAlignment: null, strengths: [], suggestions: [] });
	await settle();
	tree = app.render();
	assert.equal(
		flatten(tree).some((node) => node.type === "Text" && node.props.children?.includes("Stale AI summary")),
		false,
	);
});
