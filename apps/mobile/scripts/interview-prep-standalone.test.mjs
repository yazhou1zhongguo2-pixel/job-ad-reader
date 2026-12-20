import assert from "node:assert/strict";
import test from "node:test";
import { load } from "./harness.mjs";

function setup(list, { params = {}, get = async () => null } = {}) {
	let state = [];
	let cursor = 0;
	const effects = [];
	const routeParams = [];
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
	const client = { jobReadings: { list, get }, interviewPrep: { list: async () => [] } };
	const ui = Object.fromEntries(["Button", "Card", "Screen", "Text"].map((name) => [name, name]));
	ui.useTheme = () => ({ space: { s1: 4, s2: 8, s3: 12 } });
	const { StandaloneInterviewPrepScreen } = load(
		"../src/features/interview-prep/standalone-screen.tsx",
		{
			react: react,
			"@/api/client": { client },
			"@/auth/session": { getAccountScope: () => "account-1" },
			"@/features/interview-prep/screen": { InterviewPrepScreen: "InterviewPrepScreen" },
			"./screen": { InterviewPrepScreen: "InterviewPrepScreen" },
			"@/ui": ui,
			"@lingui/core/macro": {
				t: (strings, ...values) => strings.reduce((result, part, index) => result + part + (values[index] ?? ""), ""),
			},
			"expo-router": {
				useRouter: () => ({ push() {}, setParams: (value) => routeParams.push(value) }),
				useLocalSearchParams: () => params,
			},
			"react-native": { Pressable: "Pressable", View: "View" },
		},
		{ jsx: "transform", globals: { React: react } },
	);
	const render = () => {
		cursor = 0;
		return StandaloneInterviewPrepScreen();
	};
	return { effects, render, routeParams };
}

const nodes = (tree) =>
	!tree || typeof tree !== "object"
		? []
		: Array.isArray(tree)
			? tree.flatMap(nodes)
			: [tree, ...nodes(tree.props.children)];

test("keeps mobile empty state hidden while saved readings are loading", async () => {
	let resolveList;
	const app = setup(
		() =>
			new Promise((resolve) => {
				resolveList = resolve;
			}),
	);
	let tree = app.render();
	app.effects[0]();
	const loading = JSON.stringify(tree);
	assert.ok(loading.includes("正在读取已保存的岗位解读"));
	assert.ok(!loading.includes("还没有已保存的岗位解读"));
	assert.equal(
		nodes(tree).some((node) => node.props.label === "前往招聘启事解读"),
		false,
	);
	resolveList({ items: [] });
	for (let index = 0; index < 10; index++) await Promise.resolve();
	tree = app.render();
	assert.ok(JSON.stringify(tree).includes("还没有已保存的岗位解读"));
	assert.ok(nodes(tree).some((node) => node.props.label === "前往招聘启事解读"));
});

test("shows mobile empty state after a successful empty response", async () => {
	const app = setup(async () => ({ items: [] }));
	app.render();
	app.effects[0]();
	for (let index = 0; index < 10; index++) await Promise.resolve();
	const tree = app.render();
	assert.ok(JSON.stringify(tree).includes("还没有已保存的岗位解读"));
	assert.ok(nodes(tree).some((node) => node.props.label === "前往招聘启事解读"));
});

test("opens a requested saved job reading and forwards the saved prep id", async () => {
	const reading = {
		id: "reading-1",
		posting: "虚构启事",
		profile: { major: "", certificates: [], skills: [], experience: "" },
	};
	const app = setup(async () => ({ items: [{ id: "reading-1", posting: "虚构启事", createdAt: "2026-11-07" }] }), {
		params: { jobReadingId: "reading-1", prepId: "prep-1" },
		get: async () => reading,
	});
	app.render();
	app.effects[0]();
	for (let index = 0; index < 10; index++) await Promise.resolve();
	const tree = app.render();
	const prepScreen = nodes(tree).find((node) => node.type === "InterviewPrepScreen");
	assert.ok(prepScreen);
	assert.equal(prepScreen.props.reading.id, "reading-1");
	assert.equal(prepScreen.props.initialPrepId, "prep-1");
});

test("explains an unavailable requested job reading and can return to saved readings", async () => {
	const app = setup(
		async () => ({ items: [{ id: "other-reading", posting: "其他虚构岗位", createdAt: "2026-11-07" }] }),
		{ params: { jobReadingId: "deleted-reading", prepId: "prep-1" } },
	);
	app.render();
	app.effects[0]();
	for (let index = 0; index < 10; index++) await Promise.resolve();
	const tree = app.render();
	const rendered = JSON.stringify(tree);
	assert.ok(rendered.includes("这条岗位解读当前不可用"));
	assert.ok(rendered.includes("已被删除，或当前账号无权访问"));
	assert.ok(rendered.includes("其他虚构岗位"));
	const back = nodes(tree).find((node) => node.type === "Button" && node.props.label === "查看已保存的岗位列表");
	assert.ok(back);
	back.props.onPress();
	assert.deepEqual(app.routeParams, [{ jobReadingId: undefined, prepId: undefined }]);
});
