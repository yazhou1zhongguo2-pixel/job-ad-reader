import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./harness.mjs";

const { workspaceTabFor } = load("../src/features/application-detail/workspace-tab.ts");
const app = (status, activity = []) => ({ status, activity });

test("application stage keeps the mobile workspace defaults", () => {
	assert.equal(workspaceTabFor(app("saved")), "apply");
	assert.equal(workspaceTabFor(app("applied")), "apply");
	assert.equal(workspaceTabFor(app("offer")), "messages");
	assert.equal(workspaceTabFor(app("screening")), "prepare");
	assert.equal(workspaceTabFor(app("interview")), "prepare");
	assert.equal(workspaceTabFor(app("closed")), "saved");
});

test("a recently ended interview opens Debrief, while upcoming interviews open Prepare", () => {
	const now = new Date("2026-11-09T12:00:00Z");
	const justEnded = [
		{
			type: "interview",
			at: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
			durationMinutes: 30,
		},
	];
	assert.equal(workspaceTabFor(app("screening", justEnded), now), "debrief");
	assert.equal(workspaceTabFor(app("interview", justEnded), now), "debrief");
	const upcoming = [{ ...justEnded[0], at: new Date(now.getTime() + 60 * 60 * 1000).toISOString() }];
	assert.equal(workspaceTabFor(app("interview", upcoming), now), "prepare");
});
