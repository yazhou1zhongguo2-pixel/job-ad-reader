import assert from "node:assert/strict";
import test from "node:test";
import { load, tag } from "./harness.mjs";

let hooks = [];
let cursor = 0;
let effectCursor = 0;
let effectDependencies = [];
let effects = [];
let callbackCursor = 0;
let callbackMemo = [];
const react = {
	createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
	useCallback(callback, dependencies) {
		const index = callbackCursor++;
		const previous = callbackMemo[index];
		if (!previous || dependencies.some((dependency, i) => !Object.is(dependency, previous.dependencies[i])))
			callbackMemo[index] = { callback, dependencies };
		return callbackMemo[index].callback;
	},
	useState(initial) {
		const index = cursor++;
		if (!(index in hooks)) {
			const state = typeof initial === "function" ? initial() : initial;
			hooks[index] = {
				value: state,
				set(value) {
					hooks[index].value = typeof value === "function" ? value(hooks[index].value) : value;
				},
			};
		}
		return [hooks[index].value, hooks[index].set];
	},
	useRef(initial) {
		const [ref] = react.useState(() => ({ current: initial }));
		return ref;
	},
	useEffect(effect, dependencies) {
		const index = effectCursor++;
		const previous = effectDependencies[index];
		if (!previous || dependencies.some((dependency, i) => !Object.is(dependency, previous[i]))) {
			effectDependencies[index] = dependencies;
			effects.push(effect);
		}
	},
};

const nodes = (tree) =>
	!tree || typeof tree !== "object"
		? []
		: Array.isArray(tree)
			? tree.flatMap(nodes)
			: [tree, ...nodes(tree.props.children)];
const settle = async () => {
	for (let index = 0; index < 12; index++) await Promise.resolve();
};

const reading = {
	id: "reading-a",
	posting: "Example posting",
	profile: { major: "", certificates: [], skills: [], experience: "" },
	status: "completed",
	saveStatus: "saved",
	blocks: { terms: [], conditions: [], gaps: [], preparation: [], risks: [] },
};

const secondReading = { ...reading, id: "reading-b", posting: "Another posting" };

function setup(
	followUp,
	returnTo,
	readingId,
	getError = null,
	analyze = async () => ({ ...reading, id: "reading-new", posting: "New posting" }),
) {
	hooks = [];
	cursor = 0;
	effectCursor = 0;
	effectDependencies = [];
	effects = [];
	callbackCursor = 0;
	callbackMemo = [];
	const calls = { gets: [], analyses: [] };
	const navigation = [];
	const accessibilityFocus = [];
	const scrollCalls = [];
	const client = {
		jobReadings: {
			list: async () => ({
				items: [reading, secondReading].map((item) => ({
					id: item.id,
					posting: item.posting,
					createdAt: new Date().toISOString(),
					status: "completed",
				})),
			}),
			get: async ({ id }) => {
				calls.gets.push(id);
				if (getError) throw getError;
				return id === secondReading.id ? secondReading : reading;
			},
			destination: async () => ({
				available: true,
				destination: "provider-a",
				label: "Provider",
				provider: "Example",
				model: "model-a",
				host: "https://ai.invalid",
			}),
			followUp,
			analyze: async (...args) => {
				calls.analyses.push(args[0]);
				return analyze(...args);
			},
		},
	};
	const ui = Object.fromEntries(
		["Banner", "Button", "Card", "Screen", "Text", "TextArea", "TextField"].map((name) => [name, name]),
	);
	ui.useTheme = () => ({
		space: { s1: 4, s2: 8, s3: 12, s4: 16 },
		colors: { bg: "background", line: "line", accent: "accent" },
	});
	const { JobReadingsScreen } = load(
		"../src/features/job-readings/screen.tsx",
		{
			react,
			"expo-router": {
				useLocalSearchParams: () => ({ ...(returnTo ? { returnTo } : {}), ...(readingId ? { readingId } : {}) }),
				useRouter: () => ({
					replace: (to) => navigation.push(["replace", to]),
					push: (to) => navigation.push(["push", to]),
				}),
			},
			"@/api/client": { client },
			"@/features/interview-prep/screen": { InterviewPrepScreen: "InterviewPrepScreen" },
			"@/features/job-board-link/panel": { JobBoardLinkPanel: "JobBoardLinkPanel" },
			"@/features/product-feedback/panel": { ProductFeedbackPanel: "ProductFeedbackPanel" },
			"@/auth/session": { getAccountScope: () => "user-a", useSession: () => ({ status: "signed-in" }) },
			"@lingui/react/macro": { useLingui: () => ({ t: tag }) },
			"@/ui/keyboard": { useKeyboardScrollSpace: () => 0 },
			"@/ui": ui,
			"react-native": {
				AccessibilityInfo: { setAccessibilityFocus: (node) => accessibilityFocus.push(node) },
				Alert: { alert() {} },
				findNodeHandle: (node) => (node ? 42 : null),
				Pressable: "Pressable",
				View: "View",
			},
			"react-native-keyboard-controller": { KeyboardAwareScrollView: "KeyboardAwareScrollView" },
			"react-native-safe-area-context": { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
		},
		{ jsx: "transform", globals: { React: react } },
	);
	const render = () => {
		cursor = 0;
		effectCursor = 0;
		callbackCursor = 0;
		effects = [];
		const tree = JobReadingsScreen();
		const rendered = tree.type(tree.props);
		for (const node of nodes(rendered)) {
			if (!node.props.ref || node.props.ref.current !== null) continue;
			if (node.type === "KeyboardAwareScrollView") {
				node.props.ref.current = { scrollTo: (options) => scrollCalls.push(options) };
			} else if (node.props.accessible) {
				node.props.ref.current = { measureLayout: (_relativeTo, onSuccess) => onSuccess(0, 1200, 100, 100) };
			}
		}
		for (const effect of effects.splice(0)) effect();
		return rendered;
	};
	const action = (tree, label) => {
		const found = nodes(tree).find((node) => node.props.label === label);
		assert.ok(found, `Missing action: ${label}`);
		return found.props;
	};
	const allActions = (tree, label) =>
		nodes(tree)
			.filter((node) => node.props.label === label)
			.map((node) => node.props);
	return { render, action, allActions, calls, navigation, accessibilityFocus, scrollCalls };
}

async function openFollowUp(setupResult) {
	const { render, action } = setupResult;
	action(render(), "我的记录").onPress();
	await settle();
	action(render(), "查看").onPress();
	await settle();
	let tree = render();
	const question = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "追问内容");
	question.props.onChangeText("How should I verify this requirement?");
	action(render(), "发送追问").onPress();
	await settle();
	return render();
}

test("follow-up send failure stays visible inside confirmation and hides raw backend message", async () => {
	let rejectFollowUp;
	const state = setup(() => new Promise((_, reject) => (rejectFollowUp = reject)));
	let tree = await openFollowUp(state);
	const send = state.action(tree, "同意并确认发送");
	send.onPress();
	tree = state.render();
	const pending = nodes(tree).find((node) => node.props.accessibilityRole === "status");
	assert.equal(pending?.props.children[0], "正在发送追问，请稍候…");
	rejectFollowUp(new Error("provider internal stack and sensitive response"));
	await settle();
	tree = state.render();
	const confirmation = nodes(tree).find(
		(node) => node.type === "Card" && nodes(node).some((child) => child.props.label === "同意并确认发送"),
	);
	assert.ok(confirmation, "failed send should leave confirmation open");
	const inCardError = nodes(confirmation).find((node) => node.type === "Banner");
	assert.equal(inCardError?.props.message, "追问未完成，请稍后重试。");
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("provider internal stack")),
		false,
	);
});

test("409 returns to follow-up field with safe re-preview guidance", async () => {
	const state = setup(async () => {
		throw Object.assign(new Error("backend details"), { code: "CONFLICT" });
	});
	let tree = await openFollowUp(state);
	state.action(tree, "同意并确认发送").onPress();
	await settle();
	tree = state.render();
	assert.equal(
		nodes(tree).some((node) => node.props.label === "同意并确认发送"),
		false,
	);
	assert.ok(
		nodes(tree).some((node) => node.type === "Banner" && node.props.message.includes("请重新发送追问以检查新配置")),
	);
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("backend details")),
		false,
	);
	const question = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "追问内容");
	assert.equal(question.props.value, "How should I verify this requirement?");
});

test("successful follow-up focuses and announces the returned answer", async () => {
	const state = setup(async () => ({ answer: "The posting asks for Excel experience." }));
	let tree = await openFollowUp(state);
	state.action(tree, "同意并确认发送").onPress();
	await settle();
	tree = state.render();
	const answerRegion = nodes(tree).find(
		(node) => node.type === "View" && node.props.accessibilityLiveRegion === "polite",
	);
	assert.ok(answerRegion, "answer should be announced as a polite live region");
	assert.equal(answerRegion.props.accessible, true);
	assert.equal(answerRegion.props.accessibilityRole, "text");
	assert.ok(JSON.stringify(answerRegion.props.children).includes("The posting asks for Excel experience."));
	assert.deepEqual(state.accessibilityFocus, [42], "screen reader focus should move to the new answer");
	assert.deepEqual(state.scrollCalls, [{ y: 1184, animated: true }], "screen should scroll to the new answer");
});

test("opening another saved reading clears previous question, answer, error and confirmation", async () => {
	const state = setup(async () => {
		throw new Error("temporary provider error");
	});
	let tree = await openFollowUp(state);
	state.action(tree, "同意并确认发送").onPress();
	await settle();
	tree = state.render();
	assert.ok(nodes(tree).some((node) => node.type === "Banner"));
	assert.ok(nodes(tree).some((node) => node.props.label === "同意并确认发送"));

	state.action(tree, "我的记录").onPress();
	await settle();
	tree = state.render();
	state.allActions(tree, "查看")[1].onPress();
	await settle();
	tree = state.render();
	assert.equal(
		nodes(tree).some((node) => node.props.label === "同意并确认发送"),
		false,
	);
	assert.equal(
		nodes(tree).some((node) => node.type === "Banner"),
		false,
	);
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("temporary provider error")),
		false,
	);
	assert.equal(state.calls.gets.at(-1), "reading-b");
	assert.ok(nodes(tree).some((node) => node.type === "Text" && node.props.children[0] === "解读结果"));
	const question = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "追问内容");
	assert.equal(question.props.value, "");
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("How should I verify")),
		false,
	);
});

test("successful analysis of a new posting clears prior follow-up state", async () => {
	const state = setup(async () => ({ answer: "Old answer" }));
	let tree = await openFollowUp(state);
	state.action(tree, "同意并确认发送").onPress();
	await settle();
	tree = state.render();
	assert.ok(nodes(tree).some((node) => JSON.stringify(node.props).includes("Old answer")));

	state.action(tree, "新解读").onPress();
	tree = state.render();
	const posting = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "招聘启事原文");
	posting.props.onChangeText("New posting submitted by the user");
	state.action(state.render(), "确认内容并解读").onPress();
	await settle();
	state.action(state.render(), "同意并确认发送").onPress();
	await settle();
	tree = state.render();
	assert.equal(state.calls.analyses[0].posting, "New posting submitted by the user");
	assert.ok(nodes(tree).some((node) => node.type === "Text" && node.props.children[0] === "解读结果"));
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("Old answer")),
		false,
	);
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("How should I verify")),
		false,
	);
	assert.equal(
		nodes(tree).some((node) => node.type === "Banner"),
		false,
	);
});

test("late answer from prior reading is ignored after opening another record", async () => {
	let resolveFollowUp;
	const state = setup(() => new Promise((resolve) => (resolveFollowUp = resolve)));
	let tree = await openFollowUp(state);
	state.action(tree, "同意并确认发送").onPress();
	await settle();
	tree = state.render();
	state.action(tree, "同意并确认发送").onPress();
	state.action(state.render(), "我的记录").onPress();
	await settle();
	tree = state.render();
	state.allActions(tree, "查看")[1].onPress();
	await settle();
	resolveFollowUp({ answer: "Stale answer from prior reading" });
	await settle();
	tree = state.render();
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("Stale answer from prior reading")),
		false,
	);
	assert.equal(
		nodes(tree).some((node) => node.type === "Banner"),
		false,
	);
	assert.equal(
		nodes(tree).some((node) => node.props.label === "同意并确认发送"),
		false,
	);
});

test("job-reading form offers guided profile inputs and sends only selected certificate details", async () => {
	const state = setup(async () => ({ answer: "unused" }));
	let tree = state.render();
	const posting = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "招聘启事原文");
	assert.ok(posting);
	assert.equal(posting.props.minLines, 12);
	assert.ok(posting.props.helper.includes("岗位职责"));
	posting.props.onChangeText("【虚构】电商运营助理岗位要求");

	const findChoice = (label) =>
		nodes(state.render()).find(
			(node) =>
				node.type === "Pressable" &&
				node.props.accessibilityRole === "radio" &&
				node.props.accessibilityLabel === label,
		);
	findChoice("有").props.onPress();
	tree = state.render();
	let certificate = nodes(tree).find((node) => node.type === "TextField" && node.props.label === "证书名称");
	assert.ok(certificate, "certificate text appears after choosing has");
	certificate.props.onChangeText("初级会计资格证");

	findChoice("没有").props.onPress();
	tree = state.render();
	assert.equal(
		nodes(tree).some((node) => node.type === "TextField" && node.props.label === "证书名称"),
		false,
	);
	findChoice("有").props.onPress();
	tree = state.render();
	certificate = nodes(tree).find((node) => node.type === "TextField" && node.props.label === "证书名称");
	assert.equal(
		certificate.props.value,
		"初级会计资格证",
		"switching options keeps the draft but only selected status is sent",
	);

	const excel = nodes(tree).find(
		(node) =>
			node.type === "Pressable" &&
			node.props.accessibilityRole === "checkbox" &&
			node.props.accessibilityLabel === "Excel",
	);
	const erp = nodes(tree).find(
		(node) =>
			node.type === "Pressable" &&
			node.props.accessibilityRole === "checkbox" &&
			node.props.accessibilityLabel === "ERP 系统",
	);
	assert.ok(excel && erp, "preset skill options expose accessible checkbox labels");
	excel.props.onPress();
	erp.props.onPress();
	tree = state.render();
	const otherSkills = nodes(tree).find((node) => node.type === "TextField" && node.props.label === "其他技能");
	otherSkills.props.onChangeText("自定义系统操作");
	const experience = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "实践经历");
	assert.ok(experience.props.minLines >= 6);
	assert.ok(experience.props.helper.includes("最后有什么结果或收获"));
	experience.props.onChangeText("门店实习时用表格核对库存并提醒同事复核。");

	state.action(state.render(), "确认内容并解读").onPress();
	await settle();
	tree = state.render();
	const confirmCopy = JSON.stringify(nodes(tree).map((node) => node.props.children));
	assert.ok(confirmCopy.includes("Provider"));
	assert.equal(confirmCopy.includes("model-a"), false);
	assert.equal(confirmCopy.includes("https://ai.invalid"), false);
	state.action(tree, "同意并确认发送").onPress();
	await settle();

	assert.deepEqual(state.calls.analyses[0], {
		posting: "【虚构】电商运营助理岗位要求",
		profile: {
			major: "",
			certificates: ["初级会计资格证"],
			skills: ["Excel", "ERP 系统", "自定义系统操作"],
			experience: "门店实习时用表格核对库存并提醒同事复核。",
		},
		consent: true,
		destination: "provider-a",
	});
});

test("a newly saved job reading returns to interview preparation when requested", async () => {
	const state = setup(async () => ({ answer: "unused" }), "/interview-prep");
	let tree = state.render();
	const posting = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "招聘启事原文");
	posting.props.onChangeText("【虚构】客服助理招聘启事");
	state.action(state.render(), "确认内容并解读").onPress();
	await settle();
	state.action(state.render(), "同意并确认发送").onPress();
	await settle();
	assert.deepEqual(state.navigation, [["replace", "/interview-prep"]]);
});

test("a saved result can open the user's reading history", async () => {
	const state = setup(async () => ({ answer: "unused" }));
	let tree = state.render();
	const posting = nodes(tree).find((node) => node.type === "TextArea" && node.props.label === "招聘启事原文");
	posting.props.onChangeText("【虚构】客服助理招聘启事");
	state.action(state.render(), "确认内容并解读").onPress();
	await settle();
	state.action(state.render(), "同意并确认发送").onPress();
	await settle();

	tree = state.render();
	assert.ok(state.allActions(tree, "我的记录").length >= 1);
	state.action(tree, "我的记录").onPress();
	await settle();
	tree = state.render();
	assert.ok(
		nodes(tree).some((node) => node.props.label === "查看"),
		"history should show saved readings",
	);
});

test("a deep link loads its saved reading and shows loading then failure status", async () => {
	const state = setup(async () => ({ answer: "unused" }), undefined, "reading-b");
	let tree = state.render();
	assert.ok(nodes(tree).some((node) => JSON.stringify(node.props).includes("正在打开已保存的解读")));
	await settle();
	tree = state.render();
	assert.deepEqual(state.calls.gets, ["reading-b"]);
	assert.ok(nodes(tree).some((node) => JSON.stringify(node.props).includes("解读结果")));
	assert.ok(nodes(tree).some((node) => node.props.label === "恢复输入并编辑"));
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("正在打开已保存的解读")),
		false,
	);

	const failed = setup(async () => ({ answer: "unused" }), undefined, "reading-b", new Error("private backend detail"));
	tree = failed.render();
	await settle();
	tree = failed.render();
	assert.ok(nodes(tree).some((node) => node.type === "Banner" && node.props.message.includes("无法打开这条岗位解读")));
	assert.equal(
		nodes(tree).some((node) => JSON.stringify(node.props).includes("正在打开已保存的解读")),
		false,
	);
	assert.equal(JSON.stringify(tree).includes("private backend detail"), false);
});
