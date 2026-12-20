import assert from "node:assert/strict";
import test from "node:test";
import { load, tag } from "./harness.mjs";

let state;
let cursor;
let effects;
const react = {
	createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
	useState(initial) {
		const index = cursor++;
		if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
		return [state[index], (value) => (state[index] = typeof value === "function" ? value(state[index]) : value)];
	},
	useEffect(effect) {
		effects.push(effect);
	},
};
const nodes = (tree) =>
	!tree || typeof tree !== "object"
		? []
		: Array.isArray(tree)
			? tree.flatMap(nodes)
			: [tree, ...nodes(tree.props.children)];
const settle = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
};

function setup({
	saved = [],
	generate = async (input) => ({
		id: "prep-1",
		jobReadingId: input.jobReadingId,
		destination: input.destination,
		selectedFacts: input.selectedFacts,
		questions: Array.from({ length: 5 }, (_, i) => ({
			question: `Question ${i + 1}`,
			evidenceQuote: "要求客户沟通",
			approach: "说明真实经历中的情境、行动和结果。",
		})),
		createdAt: new Date(),
	}),
} = {}) {
	state = [];
	cursor = 0;
	effects = [];
	const calls = { generated: [], saved: [] };
	const client = {
		interviewPrep: {
			destination: async () => ({
				available: true,
				destination: "dest-1",
				label: "My AI",
				provider: "Provider",
				model: "Model",
				host: "ai.example.test",
			}),
			generate: async (input) => {
				calls.generated.push(input);
				return generate(input);
			},
			list: async ({ jobReadingId }) => {
				calls.saved.push(jobReadingId);
				return saved;
			},
		},
	};
	const ui = Object.fromEntries(["Banner", "Button", "Card", "Text", "TextArea"].map((x) => [x, x]));
	ui.useTheme = () => ({ space: { s1: 4, s2: 8, s3: 12 } });
	const { InterviewPrepScreen } = load(
		"../src/features/interview-prep/screen.tsx",
		{
			react,
			"@/api/client": { client },
			"@/auth/session": { getAccountScope: () => "account-1" },
			"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
			"@/ui": ui,
			"react-native": { Pressable: "Pressable", View: "View" },
		},
		{ jsx: "transform", globals: { React: react } },
	);
	const render = (
		initialPrepId,
		reading = {
			id: "reading-1",
			posting: "岗位要求客户沟通。",
			profile: { major: "", certificates: [], skills: ["沟通"], experience: "课程项目访谈" },
		},
	) => {
		cursor = 0;
		return InterviewPrepScreen({ reading, scope: "account-1", initialPrepId });
	};
	const action = (tree, label) => {
		const found = nodes(tree).find((x) => x.props.label === label);
		assert.ok(found, `Missing button ${label}`);
		return found.props;
	};
	return { render, action, calls, effects };
}

test("previews exact job and selected facts, confirms destination, then saves five mock questions", async () => {
	const app = setup();
	let tree = app.render();
	const toggle = nodes(tree).find((x) => x.type === "Pressable");
	toggle.props.onPress();
	tree = app.render();
	nodes(tree)
		.find((x) => x.type === "TextArea")
		.props.onChangeText("真实补充：组织过小组访谈");
	tree = app.render();
	app.action(tree, "预览并继续").onPress();
	await settle();
	tree = app.render();
	assert.ok(JSON.stringify(tree).includes("岗位要求客户沟通。"));
	assert.ok(JSON.stringify(tree).includes("技能：沟通"));
	assert.ok(JSON.stringify(tree).includes("真实补充：组织过小组访谈"));
	assert.ok(JSON.stringify(tree).includes("ai.example.test"));
	app.action(tree, "同意并生成模拟题").onPress();
	await settle();
	tree = app.render();
	assert.equal(app.calls.generated[0].consent, true);
	assert.equal(app.calls.generated[0].jobReadingId, "reading-1");
	assert.equal(app.calls.generated[0].selectedFacts.length, 2);
	assert.ok(JSON.stringify(tree).includes("不是真题"));
	assert.ok(JSON.stringify(tree).includes("Question 5"));
	assert.deepEqual(app.calls.saved, ["reading-1"]);
});

test("generation failure keeps the user supplement available for retry", async () => {
	const app = setup({
		generate: async () => {
			throw new Error("offline");
		},
	});
	let tree = app.render();
	nodes(tree)
		.find((x) => x.type === "TextArea")
		.props.onChangeText("我的真实经历补充");
	tree = app.render();
	app.action(tree, "预览并继续").onPress();
	await settle();
	tree = app.render();
	app.action(tree, "同意并生成模拟题").onPress();
	await settle();
	tree = app.render();
	assert.ok(JSON.stringify(tree).includes("我的真实经历补充"));
	assert.ok(JSON.stringify(tree).includes("生成未完成。输入内容仍保留，可以重试。"));
	assert.equal(JSON.stringify(tree).includes("offline"), false);
});

test("confirmation uses immutable preview and requires a fresh preview after selected facts change", async () => {
	const app = setup();
	let tree = app.render();
	app.action(tree, "预览并继续").onPress();
	await settle();
	tree = app.render();
	assert.ok(JSON.stringify(tree).includes("技能：沟通"));
	nodes(tree)
		.find((x) => x.type === "Pressable")
		.props.onPress();
	tree = app.render();
	assert.ok(JSON.stringify(tree).includes("技能：沟通"), "review must keep rendering captured preview facts");
	app.action(tree, "同意并生成模拟题").onPress();
	await settle();
	tree = app.render();
	assert.equal(app.calls.generated.length, 0);
	assert.ok(JSON.stringify(tree).includes("已变化。请重新预览后再确认。"));
});

test("deep link opens its saved interview set without requesting AI", async () => {
	const saved = {
		id: "saved-prep",
		jobReadingId: "reading-1",
		destination: "dest-1",
		selectedFacts: [],
		questions: [{ question: "Saved interview question", evidenceQuote: "客户沟通", approach: "说明一段真实经历。" }],
		createdAt: new Date(),
	};
	const app = setup({ saved: [saved] });
	app.render("saved-prep");
	app.effects[0]();
	await settle();
	const tree = app.render("saved-prep");
	assert.ok(JSON.stringify(tree).includes("Saved interview question"));
	assert.ok(JSON.stringify(tree).includes("正在查看已保存的面试准备"));
	assert.equal(app.calls.generated.length, 0);
	assert.deepEqual(app.calls.saved, ["reading-1"]);
});
