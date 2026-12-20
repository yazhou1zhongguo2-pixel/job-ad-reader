import type { DbOrTx } from "@reactive-resume/db/client";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { aiDestination } from "@reactive-resume/ai/types";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../../test-database";

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
	pool: undefined as Pool | undefined,
	output: undefined as unknown,
	outputs: [] as unknown[],
	modelErrors: [] as unknown[],
	prompt: "",
	promptHistory: [] as string[],
	usageCheck: undefined as ((reader: DbOrTx) => Promise<void>) | undefined,
	modelSends: 0,
	providerRevision: "revision-1",
	beforeCheck: undefined as (() => Promise<void>) | undefined,
}));

process.env.AUTH_SECRET ??= "profile-insight-test-auth-secret-32-characters";
process.env.ENCRYPTION_SECRET ??= "profile-insight-test-encryption-secret-32-characters";

vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("../../context", async () => {
	const { os, ORPCError } = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
	return {
		protectedProcedure: os.$context<{ user: { id: string } | null }>().use(({ context, next }) => {
			if (!context.user) throw new ORPCError("UNAUTHORIZED");
			return next({ context: { ...context, user: context.user } });
		}),
	};
});
vi.mock("../../middleware/rate-limit", () => ({ aiRequestRateLimit: ({ next }: { next: () => unknown }) => next() }));
vi.mock("../ai-providers/service", () => ({
	aiProvidersService: {
		getDefaultRunnable: vi.fn(async () => ({
			id: "provider-1",
			recipientVersion: fixture.providerRevision,
			label: "Synthetic provider",
			provider: "openai-compatible",
			model: "mock-model",
			apiKey: "mock-only",
			baseURL: "https://mock.invalid/v1",
		})),
		getRunnableById: vi.fn(async ({ id }: { id: string }) => ({
			id,
			recipientVersion: fixture.providerRevision,
			label: "Synthetic provider",
			provider: "openai-compatible",
			model: "mock-model",
			apiKey: "mock-only",
			baseURL: "https://mock.invalid/v1",
		})),
	},
}));
vi.mock("../ai/service", () => ({ getModel: vi.fn((input: { usage: unknown }) => input) }));
vi.mock("../ai/usage", () => ({
	createAiUsage: vi.fn(
		(_userId: string, _action: string, _provider: unknown, check?: (reader: DbOrTx) => Promise<void>) => {
			fixture.usageCheck = check;
			return { userId: _userId, check };
		},
	),
}));
vi.mock("../ai/application-generation", () => ({
	generateJson: vi.fn(
		async (
			model: { usage: { userId: string; check?: (reader: DbOrTx) => Promise<void> } },
			prompt: { prompt: string },
			schema: { parse: (value: unknown) => unknown },
		) => {
			fixture.prompt = prompt.prompt;
			fixture.promptHistory.push(prompt.prompt);
			await fixture.beforeCheck?.();
			const testDb = fixture.db;
			if (!testDb) throw new Error("Integration test database is not initialized.");
			const usageCheck = model.usage.check;
			if (usageCheck) {
				await testDb.transaction(async (tx) => {
					const { lockUser } = await import("../documents/ownership");
					await lockUser(tx as unknown as DbOrTx, model.usage.userId);
					await usageCheck(tx as unknown as DbOrTx);
				});
			}
			fixture.modelSends += 1;
			const failure = fixture.modelErrors.shift();
			if (failure) throw failure;
			return schema.parse(fixture.outputs.length > 0 ? fixture.outputs.shift() : fixture.output);
		},
	),
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;
const generatedData = {
	summary: "Evidence-backed capabilities for review.",
	strengths: [
		{
			capability: "Service reliability",
			evidence: [{ factId: "fact-shared", quote: "I reduced service incidents by 20%." }],
			displayAs: "resume" as const,
		},
	],
	pendingQuestions: ["What measurement period supports the incident reduction?"],
};

describe.skipIf(!databaseUrl)("profile insights persistence and selected evidence", () => {
	const schemaName = `profile_insight_${randomUUID().replaceAll("-", "")}`;
	let admin: Pool;
	let router: typeof import("./router").profileInsightsRouter;
	const db = () => {
		if (!fixture.db) throw new Error("Test database is not initialized.");
		return fixture.db;
	};
	const caller = (id: string | null) => createRouterClient(router, { context: { user: id ? { id } : null } as never });
	const api = () => caller("alice");
	const preview = () => api().preview({ factIds: ["fact-shared"] });
	const generation = async () => {
		const source = await preview();
		return api().generate({
			factIds: ["fact-shared"],
			expectedVersion: source.version,
			confirmed: true,
			destination: aiDestination({ id: "provider-1", recipientVersion: "revision-1" }),
		});
	};

	beforeAll(async () => {
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${schemaName}`);
		fixture.pool = new Pool({ connectionString: databaseUrl, options: `-c search_path=${schemaName}`, max: 4 });
		fixture.db = drizzle({ client: fixture.pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		for (const directory of (await readdir(migrations, { withFileTypes: true }))
			.filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
			.map((entry) => entry.name)
			.sort()) {
			const file = new URL(`${directory}/migration.sql`, migrations);
			if (existsSync(file)) await fixture.pool.query((await readFile(file, "utf8")).replaceAll('"public".', ""));
		}
		({ profileInsightsRouter: router } = await import("./router"));
	}, 30_000);
	afterAll(async () => {
		await fixture.pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
		await admin?.end();
	});

	beforeEach(async () => {
		fixture.output = { status: "ready", ...generatedData };
		fixture.outputs = [];
		fixture.modelErrors = [];
		fixture.prompt = "";
		fixture.promptHistory = [];
		fixture.usageCheck = undefined;
		fixture.modelSends = 0;
		fixture.providerRevision = "revision-1";
		fixture.beforeCheck = undefined;
		const testPool = fixture.pool;
		if (!testPool) throw new Error("Test pool is not initialized.");
		await truncateCascade(testPool, ["user"]);
		await db()
			.insert(tables.user)
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					username: `${schemaName}-${id}`,
					displayUsername: `${schemaName}-${id}`,
				})),
			);
		await db()
			.insert(tables.application)
			.values({ id: "alice-app", userId: "alice", company: "Example", role: "Engineer" });
		await db()
			.insert(tables.careerFact)
			.values([
				{
					id: "fact-shared",
					userId: "alice",
					text: "I reduced service incidents by 20%.",
					category: "accomplishment",
					source: { kind: "manual", id: "source-a", quote: "I reduced service incidents by 20%." },
					sourceKey: "source-a",
				},
				{
					id: "fact-private",
					userId: "alice",
					applicationId: "alice-app",
					text: "PRIVATE ROLE FACT",
					category: "experience",
					source: { kind: "manual", id: "source-p", quote: "PRIVATE ROLE FACT" },
					sourceKey: "source-p",
				},
				{
					id: "fact-excluded",
					userId: "alice",
					status: "excluded",
					text: "EXCLUDED FACT",
					category: "skill",
					source: { kind: "manual", id: "source-e", quote: "EXCLUDED FACT" },
					sourceKey: "source-e",
				},
				{
					id: "fact-other-user",
					userId: "bob",
					text: "BOB PRIVATE FACT",
					category: "experience",
					source: { kind: "manual", id: "source-b", quote: "BOB PRIVATE FACT" },
					sourceKey: "source-b",
				},
			]);
	});

	it("previews exact owned active shared facts without sending to the model", async () => {
		await expect(preview()).resolves.toMatchObject({
			facts: [{ id: "fact-shared", text: "I reduced service incidents by 20%.", category: "accomplishment" }],
			version: expect.stringMatching(/^[a-f0-9]{64}$/),
		});
		await expect(api().preview({ factIds: ["fact-private"] })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(api().preview({ factIds: ["fact-other-user"] })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(api().preview({ factIds: ["fact-excluded"] })).rejects.toMatchObject({ code: "NOT_FOUND" });
		expect(fixture.prompt).toBe("");
	});

	it("sends only selected facts, rejects unsupported quotes, and keeps sparse evidence reviewable", async () => {
		const result = await generation();
		expect(result.data).toEqual(generatedData);
		expect(fixture.prompt).toContain("I reduced service incidents by 20%.");
		expect(fixture.prompt).toContain("不要因为资料简短、背景不全或未达到含糊的“可靠能力”门槛而拒绝");
		expect(fixture.prompt).toContain('status="ready"');
		expect(fixture.prompt).toContain('status="insufficient"');
		expect(fixture.prompt).toContain("evidence 的每项必须包含 factId");
		expect(fixture.prompt).toContain("和 quote");
		expect(fixture.prompt).toContain("对应已选事实中的逐字连续原文");
		expect(fixture.prompt).not.toContain("PRIVATE ROLE FACT");
		expect(fixture.prompt).not.toContain("EXCLUDED FACT");
		expect(fixture.prompt).not.toContain("BOB PRIVATE FACT");
		expect(fixture.modelSends).toBe(1);
		fixture.output = {
			status: "ready",
			summary: generatedData.summary,
			strengths: [
				{
					capability: "Unverified",
					evidence: [{ factId: "fact-shared", quote: "I doubled revenue." }],
					displayAs: "resume",
				},
			],
			pendingQuestions: [],
		};
		const diagnosticLog = vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(generation()).rejects.toMatchObject({
			code: "BAD_GATEWAY",
			message: "The profile draft contains evidence that cannot be verified.",
		});
		expect(await db().select().from(tables.profileInsight)).toEqual([]);
		expect(diagnosticLog).toHaveBeenCalledWith("[profile-insights] generation failed", {
			category: "evidence_mismatch",
		});
		diagnosticLog.mockRestore();
		fixture.output = { status: "insufficient", reason: "No supported evidence." };
		const sparse = await generation();
		expect(sparse.data).toEqual({
			summary: "模型暂未整理出可核实线索；以下由系统依据你选择的事实整理成待确认模板。",
			strengths: [
				{
					capability: "待核实的成果线索",
					evidence: [{ factId: "fact-shared", quote: "I reduced service incidents by 20%." }],
					displayAs: "interview",
				},
			],
			pendingQuestions: [
				"这项工作发生在什么任务或场景？",
				"你具体采取了哪些步骤？",
				"结果如何核实？是否有可以补充的指标或记录？",
			],
		});
		expect(fixture.modelSends).toBe(3);
	});

	it("classifies malformed model structure without logging or saving model content", async () => {
		fixture.output = {
			status: "ready",
			summary: "private malformed output sentinel",
			strengths: [{ capability: "Missing evidence field", displayAs: "resume" }],
			pendingQuestions: [],
		};
		const diagnosticLog = vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(generation()).rejects.toMatchObject({
			code: "BAD_GATEWAY",
			message: "Profile response structure invalid.",
		});
		expect(diagnosticLog).toHaveBeenCalledWith("[profile-insights] generation failed", {
			category: "invalid_structure",
		});
		expect(JSON.stringify(diagnosticLog.mock.calls)).not.toContain("private malformed output sentinel");
		expect(fixture.modelSends).toBe(2);
		expect(await db().select().from(tables.profileInsight)).toEqual([]);
	});

	it("retries one invalid structure using only the selected facts and returns validated model output", async () => {
		fixture.outputs = [
			{ status: "ready", summary: "private first malformed response", strengths: [], pendingQuestions: [] },
			{ status: "ready", ...generatedData },
		];
		const diagnosticLog = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			const result = await generation();
			expect(result.data).toEqual(generatedData);
			expect(fixture.modelSends).toBe(2);
			expect(fixture.promptHistory).toHaveLength(2);
			expect(fixture.promptHistory[1]).toContain("前一次输出未通过结构校验");
			expect(fixture.promptHistory[1]).toContain("I reduced service incidents by 20%.");
			expect(fixture.promptHistory[1]).not.toContain("private first malformed response");
			expect(diagnosticLog).toHaveBeenCalledWith("[profile-insights] generation failed", {
				category: "invalid_structure_retry",
			});
			expect(await db().select().from(tables.profileInsight)).toEqual([]);
		} finally {
			diagnosticLog.mockRestore();
		}
	});

	it("rechecks the preview version and provider destination before model I/O", async () => {
		const stale = await preview();
		await db()
			.update(tables.careerFact)
			.set({ text: "Updated fact text" })
			.where(eq(tables.careerFact.id, "fact-shared"));
		await expect(
			api().generate({
				factIds: ["fact-shared"],
				expectedVersion: stale.version,
				confirmed: true,
				destination: aiDestination({ id: "provider-1", recipientVersion: "revision-1" }),
			}),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(fixture.modelSends).toBe(0);
		const current = await preview();
		fixture.providerRevision = "rotated-revision";
		await expect(
			api().generate({
				factIds: ["fact-shared"],
				expectedVersion: current.version,
				confirmed: true,
				destination: aiDestination({ id: "provider-1", recipientVersion: "revision-1" }),
			}),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(fixture.modelSends).toBe(0);
	});

	it("checks current facts and destination in the captured usage callback just before mock send", async () => {
		const source = await preview();
		fixture.beforeCheck = async () => {
			const { careerService } = await import("../career/service");
			await careerService.forgetFact("alice", "fact-shared");
		};
		await expect(
			api().generate({
				factIds: ["fact-shared"],
				expectedVersion: source.version,
				confirmed: true,
				destination: aiDestination({ id: "provider-1", recipientVersion: "revision-1" }),
			}),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(fixture.modelSends).toBe(0);
	});

	it("saves snapshots, preserves unrelated and other-owner rows, marks normal changes, and purges only forgotten dependencies", async () => {
		const draft = await generation();
		const saved = await api().save({
			factIds: ["fact-shared"],
			expectedVersion: draft.version,
			confirmed: true,
			title: "Reliability strengths",
			data: draft.data,
		});
		expect(saved).toMatchObject({
			sourceFacts: [{ id: "fact-shared", text: "I reduced service incidents by 20%." }],
			evidenceState: "current",
		});
		await expect(api().list()).resolves.toMatchObject([{ id: saved.id, evidenceState: "current" }]);
		await expect(caller("bob").get({ id: saved.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await db()
			.insert(tables.careerFact)
			.values({
				id: "fact-unrelated",
				userId: "alice",
				text: "I mentor new teammates.",
				category: "skill",
				source: { kind: "manual", id: "source-u", quote: "I mentor new teammates." },
				sourceKey: "source-u",
			});
		const extraData = {
			summary: "Mentoring evidence.",
			strengths: [
				{
					capability: "Mentoring",
					evidence: [{ factId: "fact-unrelated", quote: "I mentor new teammates." }],
					displayAs: "interview" as const,
				},
			],
			pendingQuestions: [],
		};
		await db()
			.insert(tables.profileInsight)
			.values([
				{
					id: "alice-unrelated-profile",
					userId: "alice",
					title: "Mentoring",
					data: extraData,
					sourceFactIds: ["fact-unrelated"],
					sourceFacts: [{ id: "fact-unrelated", text: "I mentor new teammates.", category: "skill" }],
					sourceVersion: "unrelated",
				},
				{
					id: "bob-adversarial-profile",
					userId: "bob",
					title: "Bob profile",
					data: generatedData,
					sourceFactIds: ["fact-shared"],
					sourceFacts: [{ id: "fact-shared", text: "Bob snapshot", category: "experience" }],
					sourceVersion: "bob",
				},
			]);
		await db().update(tables.careerFact).set({ status: "excluded" }).where(eq(tables.careerFact.id, "fact-shared"));
		await expect(api().get({ id: saved.id })).resolves.toMatchObject({
			evidenceState: "changed",
			sourceFacts: [{ text: "I reduced service incidents by 20%." }],
		});
		await expect(api().get({ id: "alice-unrelated-profile" })).resolves.toMatchObject({ evidenceState: "current" });
		await db().update(tables.careerFact).set({ status: "active" }).where(eq(tables.careerFact.id, "fact-shared"));
		const { careerService } = await import("../career/service");
		await careerService.forgetFact("alice", "fact-shared");
		await expect(api().get({ id: saved.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(api().get({ id: "alice-unrelated-profile" })).resolves.toMatchObject({
			id: "alice-unrelated-profile",
		});
		await expect(caller("bob").get({ id: "bob-adversarial-profile" })).resolves.toMatchObject({
			id: "bob-adversarial-profile",
		});
		await expect(api().delete({ id: saved.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("allows only a confirmed destination and reports cancellation before model I/O", async () => {
		const source = await preview();
		await expect(
			api().generate({
				factIds: ["fact-shared"],
				expectedVersion: source.version,
				confirmed: false as never,
				destination: aiDestination({ id: "provider-1", recipientVersion: "revision-1" }),
			}),
		).rejects.toBeDefined();
		const { profileInsightsService } = await import("./service");
		await expect(
			profileInsightsService.generate(
				"alice",
				{
					factIds: ["fact-shared"],
					expectedVersion: source.version,
					destination: aiDestination({ id: "provider-1", recipientVersion: "revision-1" }),
				},
				AbortSignal.abort(),
			),
		).rejects.toMatchObject({ name: "AbortError" });
		expect(fixture.modelSends).toBe(0);
	});
});
