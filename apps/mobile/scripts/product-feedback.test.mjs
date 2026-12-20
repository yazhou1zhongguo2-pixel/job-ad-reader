import assert from "node:assert/strict";
import { test } from "node:test";
import { load as loadSource, tag } from "./harness.mjs";

const element = (type, props, ...children) => ({ type, props: { ...props, children } });
function harness(initiallyOpen = false) {
	let cursor = 0;
	const hooks = [];
	const calls = [];
	let fail = true;
	const react = {
		createElement: element,
		useLayoutEffect: (effect) => effect(),
		useRef(initial) {
			const index = cursor++;
			if (!(index in hooks)) hooks[index] = { current: initial };
			return hooks[index];
		},
		useState(initial) {
			const index = cursor++;
			if (!(index in hooks)) hooks[index] = typeof initial === "function" ? initial() : initial;
			return [hooks[index], (value) => (hooks[index] = typeof value === "function" ? value(hooks[index]) : value)];
		},
	};
	const client = {
		productFeedback: {
			submit: async (input, options) => {
				calls.push({ input, options });
				if (fail) {
					fail = false;
					throw { code: "INTERNAL_SERVER_ERROR", message: "private server detail" };
				}
				return { id: "receipt", createdAt: new Date() };
			},
		},
	};
	const { ProductFeedbackPanel } = loadSource(
		"../src/features/product-feedback/panel.tsx",
		{
			react,
			"react-native": { Pressable: "Pressable", View: "View" },
			"react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
			"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
			"@/api/client": { client },
			"@/auth/session": { getAccountScope: () => "scope-user" },
			"@/ui": {
				Banner: "Banner",
				Button: "Button",
				Card: "Card",
				Text: "Text",
				TextArea: "TextArea",
				useTheme: () => ({ colors: { line: "line" }, space: { s1: 4, s2: 8, s3: 12 } }),
			},
		},
		{ globals: { React: react } },
	);
	const render = () => {
		cursor = 0;
		return ProductFeedbackPanel({ initiallyOpen });
	};
	const nodes = (tree) =>
		!tree || typeof tree !== "object"
			? []
			: Array.isArray(tree)
				? tree.flatMap(nodes)
				: [tree, ...nodes(tree.props?.children)];
	const button = (tree, label) =>
		nodes(tree).find((node) => node.type === "Button" && node.props.label === label)?.props;
	const field = (tree, label) =>
		nodes(tree).find((node) => (node.type === "TextArea" || node.type === "TextField") && node.props.label === label)
			?.props;
	const labeledPressable = (tree, label) =>
		nodes(tree).find((node) => node.type === "Pressable" && JSON.stringify(node.props.children).includes(label))?.props;
	const settle = async () => {
		for (let i = 0; i < 8; i++) await Promise.resolve();
	};
	return { calls, render, nodes, button, field, labeledPressable, settle };
}

test("standalone feedback page can open the form immediately", () => {
	const h = harness(true);
	const tree = h.render();
	assert.equal(h.button(tree, "填写使用反馈（可跳过）"), undefined);
	assert.ok(h.field(tree, "补充说明（可选）"));
});

test("product feedback is optional, general words require separate consent, errors retain input and success follows persistence", async () => {
	const h = harness();
	let tree = h.render();
	assert.ok(h.button(tree, "填写使用反馈（可跳过）"));
	h.button(tree, "填写使用反馈（可跳过）").onPress();
	tree = h.render();
	h.nodes(tree)
		.find(
			(node) =>
				node.type === "Pressable" &&
				node.props.accessibilityRole === "radio" &&
				JSON.stringify(node.props.children).includes("部分清楚"),
		)
		.props.onPress();
	tree = h.render();
	h.labeledPressable(tree, "风险提示").onPress();
	tree = h.render();
	h.field(tree, "补充说明（可选）").onChangeText("部分说明不易理解。");
	tree = h.render();
	h.field(tree, "你主动输入的通用词语建议").onChangeText("通用术语建议");
	tree = h.render();
	h.button(tree, "提交反馈").onPress();
	await h.settle();
	assert.equal(h.calls.length, 0, "unconfirmed general words are never submitted");
	tree = h.render();
	assert.ok(
		h.nodes(tree).some((node) => node.type === "Banner" && String(node.props.message).includes("请确认或清空")),
	);
	h.labeledPressable(tree, "我确认只提交上方通用词语建议").onPress();
	tree = h.render();
	h.button(tree, "提交反馈").onPress();
	await h.settle();
	assert.equal(h.calls.length, 1);
	assert.deepEqual(h.calls[0].input, {
		categories: ["risks"],
		confirmGeneralWords: true,
		understandingLevel: "partly_clear",
		explanation: "部分说明不易理解。",
		generalWords: "通用术语建议",
	});
	assert.equal(h.calls[0].options.context.scope, "scope-user");
	assert.ok(!("posting" in h.calls[0].input) && !("resume" in h.calls[0].input) && !("experience" in h.calls[0].input));
	tree = h.render();
	assert.equal(
		h.field(tree, "补充说明（可选）").value,
		"部分说明不易理解。",
		"failed save retains all entered feedback",
	);
	assert.ok(
		h.nodes(tree).some((node) => node.type === "Banner" && String(node.props.message).includes("反馈未能保存")),
	);
	assert.ok(!JSON.stringify(tree).includes("private server detail"));
	h.button(tree, "提交反馈").onPress();
	await h.settle();
	tree = h.render();
	assert.equal(h.calls.length, 2);
	assert.equal(h.calls[1].input.generalWords, "通用术语建议");
	assert.ok(
		h.nodes(tree).some((node) => node.type === "Banner" && String(node.props.message).includes("感谢反馈，已成功保存")),
	);
});

test("optional product feedback can be skipped without an API request", () => {
	const h = harness();
	let tree = h.render();
	h.button(tree, "填写使用反馈（可跳过）").onPress();
	tree = h.render();
	h.button(tree, "跳过").onPress();
	tree = h.render();
	assert.equal(h.calls.length, 0);
	assert.ok(h.button(tree, "填写使用反馈（可跳过）"));
});
