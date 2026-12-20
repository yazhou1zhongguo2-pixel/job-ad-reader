import assert from "node:assert/strict";
import { test } from "node:test";
import { load, tag } from "./harness.mjs";

const jsx = (type, props) => ({ type, props });
const { WorkspaceSection } = load(
	"../src/features/workbench/my.tsx",
	{
		"@lingui/core/macro": { t: tag },
		"@lingui/react/macro": { Trans: "Trans", useLingui: () => ({ t: tag }) },
		"@tanstack/react-query": {},
		"expo-router": {},
		react: { useState: (initial) => [initial, () => {}] },
		"react/jsx-runtime": { jsx, jsxs: jsx },
		"react-native": { Pressable: "Pressable", View: "View" },
		"@/api/client": {},
		"@/auth/session": {},
		"@/features/applications/queries": {},
		"@/features/workspace/hooks": {},
		"@/routes": {},
		"@/ui": {
			Button: "Button",
			Card: "Card",
			Icon: "Icon",
			Screen: "Screen",
			Text: "Text",
			useTheme: () => ({ colors: { accentText: "accent" }, space: { s1: 1, s2: 2, s3: 3 } }),
		},
	},
	{ append: "\nmodule.exports.WorkspaceSection = WorkspaceSection;", globals: { t: tag } },
);

const nodes = (node) =>
	!node || typeof node !== "object"
		? []
		: Array.isArray(node)
			? node.flatMap(nodes)
			: [node, ...nodes(node.props?.children)];

function section({ entries, total }) {
	const retries = [];
	const tree = WorkspaceSection({
		title: "招聘启事解读",
		icon: "clipboard-text",
		entries,
		total,
		loading: false,
		error: true,
		empty: "empty",
		moreLabel: "more",
		emptyActionLabel: "start",
		onEmptyAction() {},
		onMore() {},
		hasMore: true,
		loadingMore: false,
		onRetry: () => retries.push("retry"),
	});
	return { nodes: nodes(tree), retries };
}

test("failed next page keeps loaded records visible with an error and retry action", () => {
	const { nodes: rendered, retries } = section({
		entries: [
			{ key: "one", title: "Previously loaded entry" },
			{ key: "two", title: "Another loaded entry" },
		],
		total: 22,
	});
	assert.ok(rendered.some((node) => node.type === "Text" && node.props.children === "Previously loaded entry"));
	assert.ok(rendered.some((node) => node.type === "Text" && node.props.children === "Another loaded entry"));
	assert.ok(rendered.some((node) => node.type === "Text" && node.props.children === "暂时无法读取这类记录。"));
	const retry = rendered.find((node) => node.type === "Button" && node.props.label === "重试");
	assert.ok(retry, "failed page displays retry");
	retry.props.onPress();
	assert.deepEqual(retries, ["retry"]);
	assert.ok(!rendered.some((node) => node.type === "Button" && node.props.label === "加载更多"));
});

test("initial load failure still shows its retry state", () => {
	const { nodes: rendered } = section({ entries: [], total: 0 });
	assert.ok(rendered.some((node) => node.type === "Text" && node.props.children === "暂时无法读取这类记录。"));
	assert.ok(rendered.some((node) => node.type === "Button" && node.props.label === "重试"));
	assert.ok(!rendered.some((node) => node.type === "Text" && node.props.children === "empty"));
});
