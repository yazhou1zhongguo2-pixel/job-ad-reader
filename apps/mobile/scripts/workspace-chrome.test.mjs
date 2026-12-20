import assert from "node:assert/strict";
import { test } from "node:test";
import { load, tag } from "./harness.mjs";

const jsx = (type, props) => ({ type, props });
const tabs = ["fit", "apply", "prepare", "practise", "debrief", "messages", "saved"];
const slots = {};
const routerCalls = [];
let currentTab = "apply";
let hookIndex = 0;
const hookCells = [];
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const router = {
	push: (href) => routerCalls.push({ type: "push", href }),
	replace: (href) => routerCalls.push({ type: "replace", href }),
};
const react = {
	useState(initial) {
		const index = hookIndex++;
		if (!(index in hookCells)) hookCells[index] = typeof initial === "function" ? initial() : initial;
		return [
			hookCells[index],
			(next) => {
				hookCells[index] = typeof next === "function" ? next(hookCells[index]) : next;
			},
		];
	},
	useRef(initial) {
		const index = hookIndex++;
		return (hookCells[index] ??= { current: initial });
	},
	useEffect(effect) {
		hookIndex++;
		effect();
	},
};
const { Frame, isWorkspaceTab } = load(
	"../src/shell/workspace-chrome.tsx",
	{
		"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
		"expo-router": {
			useRouter: () => router,
			useGlobalSearchParams: () => ({ tab: currentTab }),
			useLocalSearchParams: () => ({ id: "job-1" }),
			useNavigation: () => ({ canGoBack: () => false, goBack() {} }),
		},
		react,
		"react/jsx-runtime": { jsx, jsxs: jsx },
		"react-native": { Pressable: "Pressable", ScrollView: "ScrollView", View: "View" },
		"react-native-safe-area-context": {
			SafeAreaInsetsContext: "SafeAreaInsetsContext",
			useSafeAreaInsets: () => insets,
		},
		"@reactive-resume/schema/career": { WORKSPACE_TABS: tabs },
		"./slot": {
			createSlot: () => ({ Provider: "Provider", useFill() {}, useSlot: () => slots }),
		},
		"./top-bar": { TopBar: "TopBar" },
		"./use-is-tablet": { useIsTablet: () => false },
		"./workspace-tab-label": { workspaceTabLabel: (tab) => tab },
		"@/routes": {
			routes: {
				application: (id, tab) => `/applications/${id}/${tab}`,
				applications: () => "/applications",
			},
		},
		"@/ui": {
			Button: "Button",
			Icon: "Icon",
			IconButton: "IconButton",
			Sheet: "Sheet",
			Text: "Text",
			useTheme: () => ({
				colors: {
					bg: "bg",
					surface: "surface",
					line: "line",
					accent: "accent",
					accentSoft: "accentSoft",
					accentText: "accentText",
					ink2: "ink2",
					press: "press",
				},
				size: { hit: 44 },
				space: { s0: 0, s1: 4, s2: 8, s3: 12, s4: 16, s6: 24 },
			}),
		},
		"@/ui/keyboard": { KeyboardFrame: "KeyboardFrame" },
	},
	{ append: "\nmodule.exports.Frame = Frame;" },
);

const nodes = (node) =>
	!node || typeof node !== "object"
		? []
		: Array.isArray(node)
			? node.flatMap(nodes)
			: typeof node.type === "function"
				? nodes(node.type(node.props))
				: [node, ...nodes(node.props?.children)];

const render = () => {
	hookIndex = 0;
	return Frame({ children: "workspace" });
};

function openMoreTools() {
	const before = nodes(render());
	const tabsInStrip = before.filter((node) => node.props?.testID?.startsWith("workspace-tab-"));
	assert.deepEqual(
		tabsInStrip.map((node) => node.props.testID),
		[
			"workspace-tab-fit",
			"workspace-tab-apply",
			"workspace-tab-prepare",
			"workspace-tab-practise",
			"workspace-tab-saved",
		],
	);
	const trigger = before.find((node) => node.type === "Button" && node.props.label === "More tools");
	assert.ok(trigger, "More tools is available beside the five primary tabs");
	trigger.props.onPress();
	const after = nodes(render());
	const sheet = after.find((node) => node.type === "Sheet" && node.props.title === "More tools");
	assert.equal(sheet.props.open, true);
	return after.filter((node) => node.props?.testID?.startsWith("workspace-more-tool-"));
}

test("More tools keeps five primary tabs and exposes four actionable secondary tools at offer stage", () => {
	Object.assign(slots, {
		onAskCoach: () => routerCalls.push({ type: "coach" }),
		onCompareOffers: () => routerCalls.push({ type: "compare-offers" }),
		compareOffersDisabled: false,
	});
	currentTab = "apply";
	let rows = openMoreTools();
	assert.deepEqual(
		rows.map((row) => row.props.testID),
		[
			"workspace-more-tool-debrief",
			"workspace-more-tool-messages",
			"workspace-more-tool-coach",
			"workspace-more-tool-compare-offers",
		],
	);
	for (const row of rows) {
		assert.equal(row.props.disabled, false);
		assert.equal(typeof row.props.onPress, "function");
	}
	rows.find((row) => row.props.testID === "workspace-more-tool-debrief").props.onPress();
	assert.deepEqual(routerCalls.at(-1), { type: "replace", href: "/applications/job-1/debrief" });
	rows = openMoreTools();
	rows.find((row) => row.props.testID === "workspace-more-tool-messages").props.onPress();
	assert.deepEqual(routerCalls.at(-1), { type: "replace", href: "/applications/job-1/messages" });
	rows = openMoreTools();
	rows.find((row) => row.props.testID === "workspace-more-tool-coach").props.onPress();
	assert.deepEqual(routerCalls.at(-1), { type: "coach" });
	rows = openMoreTools();
	rows.find((row) => row.props.testID === "workspace-more-tool-compare-offers").props.onPress();
	assert.deepEqual(routerCalls.at(-1), { type: "compare-offers" });
});

test("secondary deep links remain workspace tabs and More tools marks the current tab", () => {
	assert.equal(isWorkspaceTab("debrief"), true);
	assert.equal(isWorkspaceTab("messages"), true);
	currentTab = "messages";
	const rows = openMoreTools();
	assert.equal(
		rows.find((row) => row.props.testID === "workspace-more-tool-messages").props.accessibilityState.selected,
		true,
	);
	assert.equal(
		rows.find((row) => row.props.testID === "workspace-more-tool-debrief").props.accessibilityState.selected,
		false,
	);
});

test("Compare offers is absent outside offer stage", () => {
	delete slots.onCompareOffers;
	delete slots.compareOffersDisabled;
	currentTab = "fit";
	const rows = openMoreTools();
	assert.equal(rows.length, 3);
	assert.equal(
		rows.some((row) => row.props.testID === "workspace-more-tool-compare-offers"),
		false,
	);
});
