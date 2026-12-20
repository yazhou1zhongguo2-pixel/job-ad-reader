import type { RouterClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
	pool: undefined as Pool | undefined,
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
	accountRateLimit: ({ next }: { next: () => unknown }) => next(),
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("product feedback persistence", () => {
	const schemaName = `product_feedback_${randomUUID().replaceAll("-", "")}`;
	let admin: Pool;
	let router: typeof import("./router").productFeedbackRouter;
	const db = () => {
		if (!fixture.db) throw new Error("Test database is not initialized.");
		return fixture.db;
	};
	const caller = (id: string | null): RouterClient<typeof import("./router").productFeedbackRouter> =>
		createRouterClient(router, { context: { user: id ? { id } : null } as never });

	beforeAll(async () => {
		if (!databaseUrl) return;
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${schemaName}`);
		fixture.pool = new Pool({ connectionString: databaseUrl, options: `-c search_path=${schemaName}`, max: 4 });
		fixture.db = drizzle({ client: fixture.pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		for (const name of (await readdir(migrations)).filter((name) => /^\d+_/.test(name)).sort()) {
			const file = new URL(`${name}/migration.sql`, migrations);
			if (existsSync(file)) await fixture.pool.query((await readFile(file, "utf8")).replaceAll('"public".', ""));
		}
		({ productFeedbackRouter: router } = await import("./router"));
	}, 30_000);

	afterAll(async () => {
		await fixture.pool?.end();
		if (admin) {
			await admin.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
			await admin.end();
		}
	});

	beforeEach(async () => {
		if (!fixture.pool) throw new Error("Test pool is not initialized.");
		await fixture.pool.query('DELETE FROM "user"');
		const username = `feedback${randomUUID().replaceAll("-", "").slice(0, 12)}`;
		await db()
			.insert(tables.user)
			.values({
				id: "feedback-owner",
				name: "Test",
				email: `${username}@example.test`,
				username,
				displayUsername: username,
			});
		await db()
			.insert(tables.user)
			.values({
				id: "feedback-other",
				name: "Other",
				email: `other-${username}@example.test`,
				username: `other-${username}`,
				displayUsername: `other-${username}`,
			});
	});

	it("requires authentication and rejects context-bearing input", async () => {
		await expect(caller(null).submit({ categories: ["risks"] })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
		await expect(
			caller("feedback-owner").submit({ categories: ["risks"], posting: "must not be sent" } as never),
		).rejects.toBeDefined();
	});

	it("persists optional usage feedback and separate explicitly confirmed general wording", async () => {
		const api = caller("feedback-owner");
		const usageReceipt = await api.submit({
			understandingLevel: "partly_clear",
			categories: ["evidence", "risks"],
			explanation: "示例说明",
		});
		const generalReceipt = await api.submit({ generalWords: "示例通用词语", confirmGeneralWords: true });
		const records = await db().select().from(tables.productFeedback).orderBy(tables.productFeedback.createdAt);

		expect(usageReceipt.id).toBeTruthy();
		expect(generalReceipt.id).toBeTruthy();
		expect(records).toHaveLength(2);
		expect(records[0]).toMatchObject({
			userId: "feedback-owner",
			understandingLevel: "partly_clear",
			categories: ["evidence", "risks"],
			explanation: "示例说明",
			generalWords: null,
			generalWordsConfirmed: false,
		});
		expect(records[1]).toMatchObject({
			userId: "feedback-owner",
			understandingLevel: null,
			categories: [],
			explanation: null,
			generalWords: "示例通用词语",
			generalWordsConfirmed: true,
		});
	});

	it("limits submissions per account and leaves no extra rows on rejection", async () => {
		const api = caller("feedback-owner");
		for (let index = 0; index < 5; index += 1) await api.submit({ explanation: `反馈 ${index}` });
		await expect(api.submit({ explanation: "超出限制" })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
		const records = await db().select().from(tables.productFeedback);
		expect(records).toHaveLength(5);
	});

	it("lists only the account's feedback receipts without free text", async () => {
		const own = await caller("feedback-owner").submit({
			understandingLevel: "partly_clear",
			categories: ["requirements", "evidence"],
			explanation: "自己的具体说明",
		});
		await caller("feedback-other").submit({ understandingLevel: "unclear", categories: ["other"] });

		const ownItems = await caller("feedback-owner").listMine({});
		const otherItems = await caller("feedback-other").listMine({});

		expect(ownItems).toHaveLength(1);
		expect(ownItems[0]).toMatchObject({
			id: own.id,
			understandingLevel: "partly_clear",
			categories: ["requirements", "evidence"],
		});
		expect(ownItems[0]).not.toHaveProperty("explanation");
		expect(otherItems).toHaveLength(1);
		expect(otherItems[0]).toMatchObject({ understandingLevel: "unclear", categories: ["other"] });
		expect(otherItems[0]?.id).not.toBe(own.id);
	});

	it("pages feedback history with totals and keeps each page scoped to the authenticated account", async () => {
		const ownerRows = Array.from({ length: 25 }, (_, index) => ({
			id: `owner-feedback-${index.toString().padStart(2, "0")}`,
			userId: "feedback-owner",
			understandingLevel: "clear" as const,
			categories: ["evidence"],
			explanation: `private owner detail ${index}`,
			generalWords: null,
			generalWordsConfirmed: false,
			createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
		}));
		const otherRows = Array.from({ length: 3 }, (_, index) => ({
			id: `other-feedback-${index}`,
			userId: "feedback-other",
			understandingLevel: "unclear" as const,
			categories: ["other"],
			explanation: "must remain private",
			generalWords: null,
			generalWordsConfirmed: false,
			createdAt: new Date(Date.UTC(2026, 0, 2, 0, 0, index)),
		}));
		await db()
			.insert(tables.productFeedback)
			.values([...ownerRows, ...otherRows]);

		const firstPage = await caller("feedback-owner").listMinePage({ limit: 10, offset: 0 });
		const secondPage = await caller("feedback-owner").listMinePage({ limit: 10, offset: 10 });
		const lastPage = await caller("feedback-owner").listMinePage({ limit: 10, offset: 20 });
		const otherPage = await caller("feedback-other").listMinePage({ limit: 10, offset: 0 });

		expect(firstPage).toMatchObject({ total: 25, limit: 10, offset: 0 });
		expect(firstPage.items).toHaveLength(10);
		expect(secondPage).toMatchObject({ total: 25, limit: 10, offset: 10 });
		expect(secondPage.items).toHaveLength(10);
		expect(lastPage.items).toHaveLength(5);
		expect(new Set([...firstPage.items, ...secondPage.items, ...lastPage.items].map((item) => item.id)).size).toBe(25);
		expect(otherPage).toMatchObject({ total: 3, limit: 10, offset: 0 });
		expect(otherPage.items.map((item) => item.id)).toEqual([
			"other-feedback-2",
			"other-feedback-1",
			"other-feedback-0",
		]);
		expect(firstPage.items[0]).not.toHaveProperty("explanation");
	});
});
