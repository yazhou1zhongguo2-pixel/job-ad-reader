import assert from "node:assert/strict";
import test from "node:test";
import { load, mobileRequire, tag } from "./harness.mjs";

const fixture = { choice: "allow", dialog: null };
const provider = {
	id: "fictional-provider",
	label: "Fictional AI",
	provider: "openai-compatible",
	model: "main-model",
	fastModel: "fast-model",
	baseURL: "https://ai.fictional.test/v1",
	recipientVersion: "fictional-recipient-version",
	enabled: true,
	testStatus: "success",
	managed: false,
};
const { authorizeAiRequest } = load("../src/api/ai-consent.ts", {
	"@lingui/core/macro": { t: tag },
	"@orpc/client": mobileRequire("@orpc/client"),
	"react-native": {
		Alert: {
			alert(title, message, buttons) {
				fixture.dialog = { title, message, buttons };
				buttons[fixture.choice === "allow" ? 1 : 0]?.onPress?.();
			},
		},
	},
	"@reactive-resume/ai/task-models": {
		aiConfiguredModels: () => ["main-model"],
		aiModelForTask: (value, task) => (task === "fast" ? (value.fastModel ?? value.model) : value.model),
		aiTaskForOperation: () => "fast",
	},
	"@reactive-resume/ai/types": {
		aiDestination: (value) => JSON.stringify([value.id, value.recipientVersion]),
		NO_AI_DESTINATION: "none",
		supportsNativeWebSearch: () => false,
	},
	"@/auth/session": { getAccountScope: () => "fictional-account", getServer: () => "https://app.fictional.test" },
});

const api = {
	aiProviders: { list: async () => [provider] },
	agent: { threads: { get: async () => ({ thread: { aiProviderId: provider.id } }) } },
	webAccess: { status: async () => ({ revision: "web-revision", provider: null, searxng: true, search: true }) },
	applications: {},
	ai: { capabilities: async () => ({}) },
};

test("mobile final approval names the linked posting only for the posting action", async () => {
	fixture.choice = "allow";
	fixture.dialog = null;
	await authorizeAiRequest(
		["ai", "improve"],
		{ action: "posting", applicationId: "fictional-application", line: "Fictional line", context: "Fictional context" },
		api,
		"fictional-account",
	);
	assert.match(fixture.dialog.message, /selected line, surrounding letter text and your rewrite instructions/);
	assert.match(fixture.dialog.message, /linked job posting text is also sent/);
	assert.match(fixture.dialog.message, /fast-model/);
});

test("mobile approval does not claim a posting for other improve actions", async () => {
	fixture.choice = "allow";
	fixture.dialog = null;
	await authorizeAiRequest(
		["ai", "improve"],
		{ action: "shorter", applicationId: "fictional-application", line: "Fictional line", context: "Fictional context" },
		api,
		"fictional-account",
	);
	assert.match(fixture.dialog.message, /job posting is not sent for this action/);
	assert.doesNotMatch(fixture.dialog.message, /linked job posting text is also sent/);
});

test("declining mobile improve approval rejects before returning permission", async () => {
	fixture.choice = "decline";
	fixture.dialog = null;
	await assert.rejects(
		authorizeAiRequest(
			["ai", "improve"],
			{ action: "posting", applicationId: "fictional-application", line: "Fictional line" },
			api,
			"fictional-account",
		),
		{ name: "AbortError" },
	);
	assert.ok(fixture.dialog);
});
