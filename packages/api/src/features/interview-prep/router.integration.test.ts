import type { RouterClient } from "@orpc/server";
import type { DbOrTx } from "@reactive-resume/db/client";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ORPCError } from "@orpc/client";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../../test-database";

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
	pool: undefined as Pool | undefined,
	output: undefined as { questions: Array<{ question: string; evidenceQuote: string; approach: string }> } | undefined,
	outputs: [] as unknown[],
	errors: [] as unknown[],
	prompts: [] as string[],
	usageCheck: undefined as ((reader: DbOrTx) => Promise<void>) | undefined,
	beforeSend: undefined as (() => Promise<void>) | undefined,
	afterSend: undefined as (() => Promise<void>) | undefined,
	modelSends: 0,
	providerRevision: "mock-revision",
}));

vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
	getPool: () => fixture.pool,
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
vi.mock("../../middleware/rate-limit", () => ({
	aiRequestRateLimit: ({ next }: { next: () => unknown }) => next(),
	resumeMutationRateLimit: ({ next }: { next: () => unknown }) => next(),
}));
vi.mock("../ai-providers/service", () => ({
	aiProvidersService: {
		getDefaultRunnable: vi.fn(async () => ({
			id: "mock-provider",
			label: "Mock provider",
			provider: "openai-compatible",
			model: "mock-model",
			apiKey: "mock-only",
			baseURL: "https://mock.invalid/v1",
			recipientVersion: fixture.providerRevision,
		})),
		getRunnableById: vi.fn(async () => ({
			id: "mock-provider",
			label: "Mock provider",
			provider: "openai-compatible",
			model: "mock-model",
			apiKey: "mock-only",
			baseURL: "https://mock.invalid/v1",
			recipientVersion: fixture.providerRevision,
		})),
	},
}));
vi.mock("../ai/generate-json", () => ({
	aiDeadline: () => AbortSignal.timeout(1_000),
	generateJson: vi.fn(
		async (_model: unknown, options: { prompt: string }, schema: { parse: (value: unknown) => unknown }) => {
			fixture.prompts.push(options.prompt);
			await fixture.beforeSend?.();
			const usageCheck = fixture.usageCheck;
			const testDb = fixture.db;
			if (usageCheck && testDb) await testDb.transaction((tx) => usageCheck(tx as unknown as DbOrTx));
			fixture.modelSends += 1;
			const error = fixture.errors.shift();
			if (error !== undefined) throw error;
			await fixture.afterSend?.();
			const output = fixture.outputs.length > 0 ? fixture.outputs.shift() : fixture.output;
			if (!output) throw new Error("Mock output was not configured.");
			return schema.parse(output);
		},
	),
}));
vi.mock("../ai/service", () => ({ getModel: vi.fn(() => ({})) }));
vi.mock("../ai/usage", () => ({
	createAiUsage: vi.fn(
		(_userId: string, _action: string, _provider: unknown, check?: (reader: DbOrTx) => Promise<void>) => {
			fixture.usageCheck = check;
			return {};
		},
	),
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("interview preparation router persistence", () => {
	const schemaName = `interview_prep_${randomUUID().replaceAll("-", "")}`;
	let admin: Pool;
	let api: RouterClient<typeof import("./router").interviewPrepRouter>;
	let jobReadingApi: RouterClient<typeof import("../job-readings/router").jobReadingsRouter>;
	const db = () => {
		if (!fixture.db) throw new Error("Test database is not initialized.");
		return fixture.db;
	};
	const caller = (id: string | null): RouterClient<typeof import("./router").interviewPrepRouter> =>
		createRouterClient(router, { context: { user: id ? { id } : null } as never });
	const jobReadingCaller = (
		id: string | null,
	): RouterClient<typeof import("../job-readings/router").jobReadingsRouter> =>
		createRouterClient(jobReadingApiRouter, { context: { user: id ? { id } : null } as never });
	let router: typeof import("./router").interviewPrepRouter;
	let jobReadingApiRouter: typeof import("../job-readings/router").jobReadingsRouter;

	beforeAll(async () => {
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${schemaName}`);
		fixture.pool = new Pool({ connectionString: databaseUrl, options: `-c search_path=${schemaName}`, max: 4 });
		fixture.db = drizzle({ client: fixture.pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		for (const name of (await readdir(migrations)).filter((name) => /^\d+_/.test(name)).sort()) {
			const file = new URL(`${name}/migration.sql`, migrations);
			if (existsSync(file)) await fixture.pool.query((await readFile(file, "utf8")).replaceAll('"public".', ""));
		}
		({ interviewPrepRouter: router } = await import("./router"));
		({ jobReadingsRouter: jobReadingApiRouter } = await import("../job-readings/router"));
		api = caller("alice");
		jobReadingApi = jobReadingCaller("alice");
	}, 30_000);
	afterAll(async () => {
		await fixture.pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
		await admin?.end();
	});

	beforeEach(async () => {
		fixture.output = undefined;
		fixture.outputs = [];
		fixture.errors = [];
		fixture.prompts = [];
		fixture.usageCheck = undefined;
		fixture.beforeSend = undefined;
		fixture.afterSend = undefined;
		fixture.modelSends = 0;
		fixture.providerRevision = "mock-revision";
		if (!fixture.pool) throw new Error("Test pool is not initialized.");
		await truncateCascade(fixture.pool, ["user"]);
		await db()
			.insert(tables.user)
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					username: id,
					displayUsername: id,
				})),
			);
		await db()
			.insert(tables.application)
			.values([
				{ id: "alice-app", userId: "alice", company: "Northwind", role: "Engineer", status: "interview" },
				{ id: "bob-app", userId: "bob", company: "Contoso", role: "Designer", status: "interview" },
			]);
		await db()
			.insert(tables.jobReading)
			.values([
				{
					id: "alice-reading",
					userId: "alice",
					applicationId: "alice-app",
					posting: "Build reliable data services. Collaborate across teams. Own production quality.",
					profile: { major: "CS", certificates: [], skills: ["SQL"], experience: "" },
					status: "complete",
					blocks: { terms: [], conditions: [], gaps: [], preparation: [], risks: [] },
				},
				{
					id: "bob-reading",
					userId: "bob",
					applicationId: "bob-app",
					posting: "Design accessible products.",
					profile: { major: "Design", certificates: [], skills: [], experience: "" },
					status: "complete",
					blocks: { terms: [], conditions: [], gaps: [], preparation: [], risks: [] },
				},
			]);
		await db()
			.insert(tables.careerFact)
			.values({
				id: "alice-private-fact",
				userId: "alice",
				text: "A private fact not selected",
				category: "experience",
				source: { kind: "manual", id: "manual-entry", quote: "A private fact not selected" },
				sourceKey: "alice-private-fact-source",
			});
	});

	const questions = (count = 5, quote = "Build reliable data services.") =>
		Array.from({ length: count }, (_, i) => ({
			question: `Question ${i + 1}?`,
			evidenceQuote: quote,
			approach: "Use only the chosen example.",
		}));
	const input = {
		jobReadingId: "alice-reading",
		selectedFacts: [{ id: "fact-1", text: "I improved SQL query time by 30%." }],
		consent: true as const,
		destination: '["mock-provider","mock-revision"]',
	};

	it("rejects anonymous access and a false consent value", async () => {
		await expect(caller(null).list({ jobReadingId: "alice-reading" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
		await expect(caller(null).listMine({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
		await expect(api.generate({ ...input, consent: false } as never)).rejects.toBeDefined();
		expect(fixture.prompts).toEqual([]);
	});

	it("lists only lightweight saved preparation summaries owned by the current account", async () => {
		const fullPosting = "Alice's private full posting. ".repeat(20);
		await db()
			.update(tables.jobReading)
			.set({ posting: fullPosting })
			.where((await import("drizzle-orm")).eq(tables.jobReading.id, "alice-reading"));
		await db()
			.insert(tables.interviewPrep)
			.values([
				{
					id: "alice-prep",
					userId: "alice",
					jobReadingId: "alice-reading",
					destination: "mock-destination",
					selectedFacts: [{ id: "alice-fact", text: "Alice private selected fact." }],
					questions: questions(),
				},
				{
					id: "bob-prep",
					userId: "bob",
					jobReadingId: "bob-reading",
					destination: "mock-destination",
					selectedFacts: [],
					questions: questions(6),
				},
			]);

		const aliceItems = await caller("alice").listMine({});
		const bobItems = await caller("bob").listMine({});
		expect(aliceItems).toHaveLength(1);
		expect(aliceItems[0]).toMatchObject({
			id: "alice-prep",
			jobReadingId: "alice-reading",
			questionCount: 5,
			company: "Northwind",
			role: "Engineer",
		});
		expect(Object.keys(aliceItems[0] ?? {}).sort()).toEqual(
			["company", "createdAt", "id", "jobReadingId", "questionCount", "role"].sort(),
		);
		expect(JSON.stringify(aliceItems)).not.toContain(fullPosting);
		expect(JSON.stringify(aliceItems)).not.toContain("Alice private selected fact.");
		expect(JSON.stringify(aliceItems)).not.toContain("Question 1?");
		expect(bobItems).toHaveLength(1);
		expect(bobItems[0]).toMatchObject({ id: "bob-prep", jobReadingId: "bob-reading", company: "Contoso" });

		await db()
			.update(tables.application)
			.set({ trashedAt: new Date() })
			.where((await import("drizzle-orm")).eq(tables.application.id, "alice-app"));
		expect(await caller("alice").listMine({})).toEqual([]);
	});

	it("isolates owners and persists only a validated result with the selected facts", async () => {
		await expect(jobReadingApi.get({ id: "alice-reading" })).resolves.toMatchObject({
			application: { id: "alice-app", company: "Northwind", role: "Engineer", status: "interview" },
		});
		await expect(jobReadingCaller("bob").get({ id: "alice-reading" })).rejects.toMatchObject({ code: "NOT_FOUND" });
		fixture.output = { questions: questions() };
		const saved = await api.generate(input);
		expect(saved.questions).toHaveLength(5);
		expect(fixture.prompts).toHaveLength(1);
		expect(fixture.prompts[0]).toContain("I improved SQL query time by 30%.");
		expect(fixture.prompts[0]).not.toContain("A private fact not selected");
		expect(await caller("alice").list({ jobReadingId: "alice-reading" })).toEqual([saved]);
		await expect(caller("bob").list({ jobReadingId: "alice-reading" })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(caller("bob").get({ id: saved.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(caller("alice").get({ id: saved.id })).resolves.toMatchObject({ selectedFacts: input.selectedFacts });
		await db()
			.update(tables.application)
			.set({ trashedAt: new Date() })
			.where((await import("drizzle-orm")).eq(tables.application.id, "alice-app"));
		await expect(caller("alice").list({ jobReadingId: "alice-reading" })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(caller("alice").get({ id: saved.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("does not save fewer than five questions or fabricated posting quotations", async () => {
		fixture.output = { questions: questions(4) };
		await expect(api.generate(input)).rejects.toBeDefined();
		expect(fixture.modelSends).toBe(2);
		fixture.modelSends = 0;
		fixture.output = { questions: questions(5, "I worked at a secret company.") };
		await expect(api.generate(input)).rejects.toMatchObject({ code: "BAD_GATEWAY" });
		expect(fixture.modelSends).toBe(1);
		expect(await db().select().from(tables.interviewPrep)).toEqual([]);
	});

	it("retries one structural failure once with format guidance and no failed response text", async () => {
		fixture.outputs = [{ unexpected: "PRIVATE_MODEL_RESPONSE" }, { questions: questions() }];
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			const saved = await api.generate(input);
			expect(saved.questions).toHaveLength(5);
			expect(fixture.modelSends).toBe(2);
			expect(fixture.prompts).toHaveLength(2);
			expect(fixture.prompts[0]).toContain('"questions"');
			expect(fixture.prompts[1]).toContain("从头生成");
			expect(fixture.prompts[1]).toContain("I improved SQL query time by 30%.");
			expect(fixture.prompts.join(" ")).not.toContain("PRIVATE_MODEL_RESPONSE");
			expect(log).toHaveBeenCalledExactlyOnceWith("[interview-prep] generation failed (invalid_structure_retry).");
			expect(log.mock.calls.flat().join(" ")).not.toContain("PRIVATE_MODEL_RESPONSE");
			expect(await caller("alice").list({ jobReadingId: "alice-reading" })).toEqual([saved]);
		} finally {
			log.mockRestore();
		}
	});

	it("stops after the single structural retry fails and saves nothing", async () => {
		fixture.outputs = [{ unexpected: "FIRST_PRIVATE_RESPONSE" }, { unexpected: "SECOND_PRIVATE_RESPONSE" }];
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			await expect(api.generate(input)).rejects.toMatchObject({ code: "BAD_GATEWAY" });
			expect(fixture.modelSends).toBe(2);
			expect(fixture.prompts).toHaveLength(2);
			expect(await db().select().from(tables.interviewPrep)).toEqual([]);
			expect(log).toHaveBeenCalledTimes(2);
			expect(log.mock.calls.flat().join(" ")).not.toContain("PRIVATE_RESPONSE");
		} finally {
			log.mockRestore();
		}
	});

	it("does not retry timeouts, authentication failures, or other provider errors", async () => {
		const cases = [
			{ error: new DOMException("Deadline", "TimeoutError"), code: "BAD_GATEWAY" },
			{ error: new ORPCError("UNAUTHORIZED", { message: "Authentication required." }), code: "UNAUTHORIZED" },
			{ error: new Error("provider failed"), code: "BAD_GATEWAY" },
		] as const;
		for (const { error, code } of cases) {
			fixture.modelSends = 0;
			fixture.prompts = [];
			fixture.errors = [error];
			fixture.output = { questions: questions() };
			await expect(api.generate(input)).rejects.toMatchObject({ code });
			expect(fixture.modelSends).toBe(1);
			expect(fixture.prompts).toHaveLength(1);
		}
		expect(await db().select().from(tables.interviewPrep)).toEqual([]);
	});

	it("rejects when the application is trashed at the mocked pre-send usage check", async () => {
		fixture.output = { questions: questions() };
		fixture.beforeSend = async () => {
			await db()
				.update(tables.application)
				.set({ trashedAt: new Date() })
				.where((await import("drizzle-orm")).eq(tables.application.id, "alice-app"));
		};
		await expect(api.generate(input)).rejects.toMatchObject({ code: "NOT_FOUND" });
		expect(fixture.modelSends).toBe(0);
		expect(await db().select().from(tables.interviewPrep)).toEqual([]);
	});

	it("rejects when the provider recipient version changes at the mocked pre-send usage check", async () => {
		fixture.output = { questions: questions() };
		fixture.beforeSend = async () => {
			fixture.providerRevision = "rotated-mock-revision";
		};
		await expect(api.generate(input)).rejects.toMatchObject({ code: "CONFLICT" });
		expect(fixture.modelSends).toBe(0);
		expect(await db().select().from(tables.interviewPrep)).toEqual([]);
	});

	it("refuses a late save after the owner deletes the application while generation is pending", async () => {
		let release!: () => void;
		let started!: () => void;
		const entered = new Promise<void>((resolve) => (started = resolve));
		const gate = new Promise<void>((resolve) => (release = resolve));
		fixture.output = { questions: questions() };
		fixture.afterSend = async () => {
			started();
			await gate;
		};
		const pending = api.generate(input);
		await entered;
		expect(fixture.modelSends).toBe(1);
		await db()
			.delete(tables.application)
			.where((await import("drizzle-orm")).eq(tables.application.id, "alice-app"));
		release();
		await expect(pending).rejects.toMatchObject({ code: "NOT_FOUND" });
		expect(await db().select().from(tables.interviewPrep)).toEqual([]);
	}, 15_000);
});
