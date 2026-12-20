import assert from "node:assert/strict";
import { test } from "node:test";
import { load as loadSource, tag } from "./harness.mjs";

const element = (type, props, ...children) => ({ type, props: { ...props, children } });
function harness({ generateError = null } = {}) {
	let cursor = 0;
	const hooks = [];
	const react = {
		createElement: element,
		useMemo: (make) => make(),
		useEffect: (_effect) => {},
		useLayoutEffect: (effect) => effect(),
		useRef(initial) {
			const i = cursor++;
			if (!(i in hooks)) hooks[i] = { current: initial };
			return hooks[i];
		},
		useState(initial) {
			const i = cursor++;
			if (!(i in hooks)) hooks[i] = typeof initial === "function" ? initial() : initial;
			return [hooks[i], (value) => (hooks[i] = typeof value === "function" ? value(hooks[i]) : value)];
		},
	};
	const calls = { preview: [], generate: [], save: [], deleted: [], list: [] };
	let currentPreview;
	const facts = [
		{
			id: "shared-a",
			text: "I led an accessibility audit.",
			category: "experience",
			status: "active",
			applicationId: null,
		},
		{
			id: "shared-b",
			text: "I reduced support tickets by 18%.",
			category: "accomplishment",
			status: "active",
			applicationId: null,
		},
		{ id: "private", text: "Private application fact.", category: "skill", status: "active", applicationId: "app-1" },
		{ id: "excluded", text: "Excluded shared fact.", category: "skill", status: "excluded", applicationId: null },
	];
	const provider = {
		id: "provider-1",
		label: "My provider",
		provider: "openai",
		model: "test-model",
		baseURL: "https://ai.example.test/v1",
		recipientVersion: "version-1",
		enabled: true,
		testStatus: "success",
		managed: false,
	};
	const preview = {
		facts: facts.slice(0, 2).map(({ id, text, category }) => ({ id, text, category })),
		version: "a".repeat(64),
	};
	const data = {
		summary: "Evidence-backed summary.",
		strengths: [
			{
				capability: "Accessibility",
				evidence: [{ factId: "shared-a", quote: "led an accessibility audit" }],
				displayAs: "portfolio",
			},
		],
		pendingQuestions: [],
	};
	const saved = {
		id: "saved-1",
		title: "My profile",
		data,
		sourceFactIds: ["shared-a", "shared-b"],
		sourceFacts: preview.facts,
		sourceVersion: preview.version,
		createdAt: new Date(),
		evidenceState: "current",
	};
	const client = {
		auth: { getProfile: async (_input, _options) => ({ id: "alice" }) },
		aiProviders: { list: async () => [provider] },
		profileInsights: {
			list: async (_input, options) => {
				calls.list.push(options);
				return [];
			},
			preview: async (input, options) => {
				calls.preview.push({ input, options });
				currentPreview = {
					facts: facts
						.filter((fact) => input.factIds.includes(fact.id))
						.map(({ id, text, category }) => ({ id, text, category })),
					version: preview.version,
				};
				return currentPreview;
			},
			generate: async (input, options) => {
				calls.generate.push({ input, options });
				if (generateError) throw generateError;
				return { ...currentPreview, data };
			},
			save: async (input, options) => {
				calls.save.push({ input, options });
				return saved;
			},
			delete: async (input, options) => {
				calls.deleted.push({ input, options });
			},
		},
	};
	const defaults = { AI_PROVIDER_DEFAULT_BASE_URLS: { openai: "https://api.openai.com/v1" } };
	const { ProfileInsightsPanel } = loadSource(
		"../src/features/profile-insights/panel.tsx",
		{
			react,
			"react-native": { View: "View", Pressable: "Pressable" },
			"react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
			"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
			"@reactive-resume/ai/types": { aiDestination: (item) => JSON.stringify([item.id, item.recipientVersion]) },
			"@reactive-resume/ai/defaults": defaults,
			"@/api/client": { client },
			"@/auth/session": {
				getAccountScope: () => "scope-alice",
				useSession: () => ({ status: "signed-in", server: "https://server.test" }),
			},
			"@/features/settings/queries": { useProfile: () => ({ data: { id: "alice" } }) },
			"./display-as": {
				displayAsLabel: (value) =>
					({ resume: "简历", interview: "面试", portfolio: "作品集", conversation: "交流" })[value] ?? "其他场景",
			},
			"@/ui": {
				Banner: "Banner",
				Button: "Button",
				Card: "Card",
				ConfirmDialog: "ConfirmDialog",
				Text: "Text",
				TextField: "TextField",
				useTheme: () => ({ colors: { line: "line", accent: "accent" }, space: { s1: 4, s2: 8, s3: 12 } }),
			},
		},
		{ globals: { React: react, __DEV__: false } },
	);
	const render = () => {
		cursor = 0;
		let tree = ProfileInsightsPanel({ facts });
		while (tree && typeof tree.type === "function") tree = tree.type(tree.props);
		return tree;
	};
	const nodes = (tree) =>
		!tree || typeof tree !== "object"
			? []
			: Array.isArray(tree)
				? tree.flatMap(nodes)
				: [tree, ...nodes(tree.props?.children)];
	const button = (tree, label) =>
		nodes(tree).find((node) => node.type === "Button" && node.props.label === label)?.props;
	const checkbox = (tree, includesText) =>
		nodes(tree).find(
			(node) =>
				node.type === "Pressable" &&
				node.props.accessibilityRole === "checkbox" &&
				JSON.stringify(node.props.children).includes(includesText),
		)?.props;
	const settle = async () => {
		for (let i = 0; i < 8; i++) await Promise.resolve();
	};
	return { calls, facts, render, button, checkbox, nodes, settle };
}

test("native strengths profile previews only selected shared facts, confirms destination, then saves separately", async () => {
	const h = harness();
	let tree = h.render();
	const checkA = h.checkbox(tree, "I led an accessibility audit.");
	const checkB = h.checkbox(tree, "I reduced support tickets by 18%.");
	assert.ok(checkA && checkB);
	assert.equal(h.checkbox(tree, "Private application fact."), undefined);
	assert.equal(h.checkbox(tree, "Excluded shared fact."), undefined);
	checkA.onPress();
	checkB.onPress();
	tree = h.render();
	h.button(tree, "预览所选事实与 AI 服务").onPress();
	await h.settle();
	assert.deepEqual(h.calls.preview[0].input, { factIds: ["shared-a", "shared-b"] });
	assert.equal(h.calls.preview[0].options.context.scope, "scope-alice");
	tree = h.render();
	assert.ok(JSON.stringify(tree).includes("My provider"));
	assert.equal(JSON.stringify(tree).includes("ai.example.test"), false);
	assert.equal(JSON.stringify(tree).includes("test-model"), false);
	assert.equal(JSON.stringify(tree).includes("experience"), false);
	assert.ok(JSON.stringify(tree).includes("经历"));
	const confirmation = h.checkbox(tree, "我确认只向此目的地发送上方事实");
	assert.ok(confirmation);
	confirmation.onPress();
	tree = h.render();
	h.button(tree, "生成待核对草稿").onPress();
	await h.settle();
	assert.deepEqual(h.calls.generate[0].input, {
		factIds: ["shared-a", "shared-b"],
		expectedVersion: "a".repeat(64),
		confirmed: true,
		destination: '["provider-1","version-1"]',
	});
	assert.equal(h.calls.generate[0].options.context.aiDestination, '["provider-1","version-1"]');
	assert.equal(h.calls.save.length, 0, "generation only creates a draft");
	tree = h.render();
	h.button(tree, "我已核对并保存画像").onPress();
	await h.settle();
	assert.equal(h.calls.save.length, 1);
	assert.deepEqual(h.calls.save[0].input.factIds, ["shared-a", "shared-b"]);
	assert.equal(h.calls.save[0].input.confirmed, true);
});

test("failed generation keeps the selected facts and never renders raw provider error details", async () => {
	const h = harness({ generateError: { code: "BAD_GATEWAY", message: "secret provider response and key" } });
	let tree = h.render();
	h.checkbox(tree, "I led an accessibility audit.").onPress();
	tree = h.render();
	h.button(tree, "预览所选事实与 AI 服务").onPress();
	await h.settle();
	tree = h.render();
	h.checkbox(tree, "我确认只向此目的地发送上方事实").onPress();
	tree = h.render();
	h.button(tree, "生成待核对草稿").onPress();
	await h.settle();
	tree = h.render();
	assert.equal(h.calls.save.length, 0);
	assert.ok(h.checkbox(tree, "I led an accessibility audit.").accessibilityState.checked);
	assert.ok(
		h
			.nodes(tree)
			.some((node) => node.type === "Banner" && String(node.props.message).includes("AI 服务未能返回可核对")),
	);
	assert.ok(!JSON.stringify(tree).includes("secret provider response"));
});

test("forgetting a fact requires a destructive confirmation that warns dependent profiles are removed", () => {
	let confirmed = 0;
	let canceled = 0;
	const react = { createElement: element };
	const { ForgetFactConfirmation } = loadSource(
		"../src/features/career/knowledge/forget-confirmation.tsx",
		{
			react,
			"react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
			"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
			"@/ui": { ConfirmDialog: "ConfirmDialog" },
		},
		{ globals: { React: react } },
	);
	const dialog = ForgetFactConfirmation({ open: true, onConfirm: () => confirmed++, onCancel: () => canceled++ });
	assert.equal(dialog.type, "ConfirmDialog");
	assert.equal(dialog.props.destructive, true);
	assert.match(dialog.props.message, /Any saved strengths profile that cites it will also be deleted/);
	assert.match(dialog.props.message, /Editing a fact or excluding it from future use does not delete saved profiles/);
	assert.equal(confirmed, 0, "showing the warning does not forget anything");
	dialog.props.onCancel();
	assert.equal(canceled, 1);
	dialog.props.onConfirm();
	assert.equal(confirmed, 1, "forget action only runs after explicit confirmation");
});
