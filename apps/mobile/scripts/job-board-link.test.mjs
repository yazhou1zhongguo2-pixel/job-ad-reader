import assert from "node:assert/strict";
import test from "node:test";
import { load, tag } from "./harness.mjs";

let hooks = [];
let cursor = 0;
let account = "server:user-1";
const react = {
	createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
	useState(initial) {
		const index = cursor++;
		if (!(index in hooks)) hooks[index] = typeof initial === "function" ? initial() : initial;
		return [hooks[index], (value) => (hooks[index] = typeof value === "function" ? value(hooks[index]) : value)];
	},
};
const nodes = (tree) =>
	!tree || typeof tree !== "object"
		? []
		: Array.isArray(tree)
			? tree.flatMap(nodes)
			: [tree, ...nodes(tree.props.children)];
const settle = async () => {
	for (let i = 0; i < 12; i++) await Promise.resolve();
};

function setup({ update = async () => ({}), addNote = async () => ({}) } = {}) {
	hooks = [];
	cursor = 0;
	const calls = { updates: [], notes: [], navigation: [] };
	const client = {
		applications: {
			update: async (...args) => {
				calls.updates.push(args);
				return update(...args);
			},
			addNote: async (...args) => {
				calls.notes.push(args);
				return addNote(...args);
			},
		},
	};
	const ui = Object.fromEntries(
		["Banner", "Button", "Card", "SelectSheet", "Text", "TextArea", "TextField"].map((name) => [name, name]),
	);
	ui.useTheme = () => ({ space: { s3: 12 } });
	const { JobBoardLinkPanel } = load(
		"../src/features/job-board-link/panel.tsx",
		{
			react,
			"@/api/client": { client, prepareRpc: async (procedure, input) => procedure(input) },
			"@/auth/session": { getAccountScope: () => account },
			"@/routes": { routes: { applicationDetails: (id) => `/applications/${id}/details` } },
			"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
			"expo-router": { useRouter: () => ({ push: (path) => calls.navigation.push(path) }) },
			"@/ui": ui,
			"react-native": { View: "View" },
		},
		{ jsx: "transform", globals: { React: react } },
	);
	const render = (scope = "server:user-1") => {
		cursor = 0;
		return JobBoardLinkPanel({
			application: { id: "owned-app", company: "未核实公司", role: "招聘启事解读", status: "saved" },
			scope,
		});
	};
	const action = (tree, label) => {
		const found = nodes(tree).find((item) => item.props.label === label);
		assert.ok(found, `Missing action ${label}`);
		return found.props;
	};
	return { render, action, calls };
}

test("updates existing application stage/details, logs dated activity note, and navigates to its board", async () => {
	const app = setup();
	let tree = app.render();
	nodes(tree)
		.find((item) => item.type === "TextField" && item.props.label === "公司")
		.props.onChangeText("Northwind");
	tree = app.render();
	nodes(tree)
		.find((item) => item.type === "TextField" && item.props.label === "职位")
		.props.onChangeText("Analyst");
	tree = app.render();
	const stage = nodes(tree).find((item) => item.type === "SelectSheet");
	stage.props.onChange("interview");
	tree = app.render();
	app.action(tree, "保存岗位信息和阶段").onPress();
	await settle();
	assert.deepEqual(app.calls.updates[0][0], {
		id: "owned-app",
		company: "Northwind",
		role: "Analyst",
		status: "interview",
	});
	tree = app.render();
	nodes(tree)
		.find((item) => item.type === "TextArea")
		.props.onChangeText("确认工作时间");
	tree = app.render();
	nodes(tree)
		.find((item) => item.type === "TextField" && item.props.label.includes("YYYY-MM-DD"))
		.props.onChangeText("2026-11-20");
	tree = app.render();
	app.action(tree, "保存下一步活动").onPress();
	await settle();
	assert.deepEqual(app.calls.notes[0][0], { id: "owned-app", text: "确认工作时间", date: "2026-11-20" });
	tree = app.render();
	app.action(tree, "打开求职看板").onPress();
	assert.deepEqual(app.calls.navigation, ["/applications/owned-app/details"]);
});

test("failed activity save keeps text/date and does not leak server details", async () => {
	const app = setup({
		addNote: async () => {
			throw new Error("internal stack secret");
		},
	});
	let tree = app.render();
	nodes(tree)
		.find((item) => item.type === "TextArea")
		.props.onChangeText("要保留的待办");
	tree = app.render();
	nodes(tree)
		.find((item) => item.type === "TextField" && item.props.label.includes("YYYY-MM-DD"))
		.props.onChangeText("2026-12-01");
	tree = app.render();
	app.action(tree, "保存下一步活动").onPress();
	await settle();
	tree = app.render();
	assert.ok(JSON.stringify(tree).includes("待办保存失败，输入仍保留。请重试。"));
	assert.ok(JSON.stringify(tree).includes("要保留的待办"));
	assert.ok(JSON.stringify(tree).includes("2026-12-01"));
	assert.equal(JSON.stringify(tree).includes("internal stack secret"), false);
});

test("account scope change fences mutation", async () => {
	const app = setup();
	account = "server:other-user";
	app.action(app.render(), "保存岗位信息和阶段").onPress();
	await settle();
	assert.equal(app.calls.updates.length, 0);
	account = "server:user-1";
});
