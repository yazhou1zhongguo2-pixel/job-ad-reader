import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { aiDestination } from "@reactive-resume/ai/types";

const fixture = vi.hoisted(() => ({
	provider: {
		id: "provider-1",
		label: "Mock provider",
		provider: "openai-compatible",
		model: "mock-model",
		apiKey: "mock-key",
		baseURL: "https://mock.invalid/v1",
		recipientVersion: "mock-revision",
	},
	extractionError: false,
	failSaves: 0,
	saved: [] as Record<string, unknown>[],
	followUpCalls: 0,
	followUpResponse: {
		quote: "会使用Excel",
		explanation: "这表示工作中会用到 Excel。",
		limitation: "启事没有说明需要使用哪些函数。",
		basis: "posting",
	},
}));

const tx = {
	select: () => {
		const query = {
			from: () => query,
			where: () => query,
			limit: async () => [],
		};
		return query;
	},
	insert: () => ({
		values: (value: Record<string, unknown>) => ({
			returning: async () => {
				if (fixture.failSaves > 0) {
					fixture.failSaves -= 1;
					throw new Error("mock save failure");
				}
				fixture.saved.push({ ...value, createdAt: new Date("2026-11-07T00:00:00Z") });
				return [{ id: value.id }];
			},
		}),
	}),
};

vi.mock("@reactive-resume/db/client", () => ({
	db: {
		transaction: (callback: (transaction: typeof tx) => unknown) => callback(tx),
		select: (projection?: Record<string, unknown>) => {
			const fields = Object.keys(projection ?? {});
			const isCount = fields.includes("total");
			const isList = fields.includes("createdAt") && fields.includes("posting");
			let offset = 0;
			let limit = 100;
			const query = {
				from: () => query,
				innerJoin: () => query,
				where: () => query,
				orderBy: () => query,
				limit: (value: number) => {
					limit = value;
					return query;
				},
				offset: (value: number) => {
					offset = value;
					return query;
				},
				// eslint-disable-next-line unicorn/no-thenable -- Drizzle query builders are awaitable in this test fixture.
				then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
					Promise.resolve()
						.then(() => {
							if (isCount) return [{ total: fixture.saved.length }];
							if (isList) {
								return fixture.saved.slice(offset, offset + limit).map((reading) => ({
									id: reading.id,
									createdAt: reading.createdAt,
									status: reading.status,
									posting: reading.posting,
								}));
							}
							const reading = fixture.saved.at(-1);
							if (!reading) return [];
							return [
								{
									reading,
									application: {
										id: reading.applicationId,
										company: "未核实公司",
										role: "招聘启事解读",
										status: "inProgress",
									},
									trashedAt: null,
								},
							];
						})
						.then(resolve, reject),
			};
			return query;
		},
	},
}));
vi.mock("../../context", async () => {
	const { os } = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
	return { protectedProcedure: os.$context<{ user: { id: string } | null }>() };
});
vi.mock("../../middleware/rate-limit", async () => {
	const { os } = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
	const passThrough = os.middleware(({ next }) => next());
	return { aiRequestRateLimit: passThrough, resumeMutationRateLimit: passThrough };
});
vi.mock("../ai-providers/service", () => ({
	aiProvidersService: {
		getDefaultRunnable: vi.fn(async () => fixture.provider),
		getRunnableById: vi.fn(async () => fixture.provider),
	},
}));
vi.mock("../ai/generate-json", () => ({
	aiDeadline: () => AbortSignal.timeout(1_000),
	generateJson: vi.fn(async (_model: unknown, options: unknown, schema: { parse: (value: unknown) => unknown }) => {
		if (fixture.extractionError) throw new Error("mock model failure");
		if (
			typeof options === "object" &&
			options !== null &&
			"prompt" in options &&
			typeof options.prompt === "string" &&
			options.prompt.includes("FOLLOW-UP QUESTION")
		) {
			fixture.followUpCalls += 1;
			return schema.parse(fixture.followUpResponse);
		}
		return schema.parse({
			isJobPosting: true,
			requirements: [
				{
					quote: "会使用Excel",
					item: "Excel",
					category: "skill",
					mandatory: true,
					alternatives: [],
					operator: "all",
				},
			],
		});
	}),
}));
vi.mock("../ai/service", () => ({ getModel: vi.fn(() => ({})) }));
vi.mock("../ai/usage", () => ({ createAiUsage: vi.fn(() => ({})) }));
vi.mock("../applications/service", () => ({
	applicationService: { delete: vi.fn(), restore: vi.fn(), purge: vi.fn() },
	insertApplication: vi.fn(async (_transaction: unknown, input: { id: string }) => input.id),
}));

const { jobReadingsRouter } = await import("./router");

function api() {
	return createRouterClient(jobReadingsRouter, { context: { user: { id: "test-user" } } as never });
}

const profile = { major: "", certificates: [], skills: ["Excel"], experience: "" };
const posting = "虚构岗位：会使用Excel，负责整理商品数据。";

beforeEach(() => {
	fixture.extractionError = false;
	fixture.failSaves = 0;
	fixture.saved = [];
	fixture.followUpCalls = 0;
	fixture.followUpResponse = {
		quote: "会使用Excel",
		explanation: "这表示工作中会用到 Excel。",
		limitation: "启事没有说明需要使用哪些函数。",
		basis: "posting",
	};
});

async function createSavedReading(postingText = posting) {
	const client = api();
	const analysis = await client.analyze({
		posting: postingText,
		profile,
		consent: true,
		destination: aiDestination(fixture.provider),
	});
	if (!analysis.id) throw new Error("Expected a saved reading ID.");
	return { client, id: analysis.id };
}

describe("job reading status persistence", () => {
	it("returns capped history pages with a total while preserving the legacy first page", async () => {
		await createSavedReading("虚构启事一");
		await createSavedReading("虚构启事二");
		await createSavedReading("虚构启事三");
		const client = api();

		const legacy = await client.list({});
		const page = await client.list({ limit: 1, offset: 1 });

		expect(legacy).toMatchObject({ total: 3, limit: 100, offset: 0 });
		expect(legacy.items).toHaveLength(3);
		expect(page).toMatchObject({ total: 3, limit: 1, offset: 1 });
		expect(page.items).toHaveLength(1);
	});

	it("keeps a complete result complete when saving is retried and the record is reopened", async () => {
		fixture.failSaves = 1;
		const client = api();
		const analysis = await client.analyze({
			posting,
			profile,
			consent: true,
			destination: aiDestination(fixture.provider),
		});

		expect(analysis.status).toBe("complete");
		expect(analysis.saveStatus).toBe("failed");
		expect(analysis.retryToken).toBeTruthy();
		if (!analysis.retryToken) throw new Error("Expected a retry token.");

		const saved = await client.retrySave({ retryToken: analysis.retryToken });
		expect(fixture.saved[0]?.status).toBe("complete");
		expect((await client.get({ id: saved.id })).status).toBe("complete");
	});

	it("keeps a model-unavailable fallback marked limited after saving and reopening", async () => {
		fixture.extractionError = true;
		const client = api();
		const analysis = await client.analyze({
			posting,
			profile,
			consent: true,
			destination: aiDestination(fixture.provider),
		});

		expect(analysis.status).toBe("limited");
		expect(analysis.saveStatus).toBe("saved");
		expect(fixture.saved[0]?.status).toBe("limited");
		if (!analysis.id) throw new Error("Expected a saved reading ID.");
		expect((await client.get({ id: analysis.id })).status).toBe("limited");
	});
});

describe("job reading follow-up", () => {
	it("explains ordinary wording in plain language with a verified posting quote", async () => {
		fixture.followUpResponse = {
			quote: "品牌操盘手",
			explanation: "通常指统筹推进品牌运营工作的人。",
			limitation: "这则启事没有说明具体权限和工作范围。",
			basis: "posting",
		};
		const { client, id } = await createSavedReading("虚构招聘启事：招聘品牌操盘手，负责运营工作。");

		const result = await client.followUp({
			id,
			question: "操盘手是什么意思？",
			destination: aiDestination(fixture.provider),
		});

		expect(fixture.followUpCalls).toBe(1);
		expect(result.answer).toContain("招聘原文：");
		expect(result.answer).toContain("通常指统筹推进品牌运营工作的人");
		expect(result.answer).toContain("没有说明具体权限和工作范围");
	});

	it("does not hard-refuse a reasonable question because it contains the word scam", async () => {
		fixture.followUpResponse = {
			quote: "入岗前缴培训费3000元，完成培训后安排岗位",
			explanation: "这句话表示先收费参加培训，再安排岗位。",
			limitation: "启事本身不能证明收费主体、合同安排或最终是否安排岗位。",
			basis: "posting",
		};
		const { client, id } = await createSavedReading("虚构招聘启事：入岗前缴培训费3000元，完成培训后安排岗位。");

		const result = await client.followUp({
			id,
			question: "这里提到培训费就一定是诈骗吗？",
			destination: aiDestination(fixture.provider),
		});

		expect(fixture.followUpCalls).toBe(1);
		expect(result.answer).toContain("先收费参加培训，再安排岗位");
		expect(result.answer).toContain("不能证明收费主体");
		expect(result.answer).not.toContain("请向就业指导老师核实");
	});

	it("uses the reviewed dictionary first for a known wording question", async () => {
		const { client, id } = await createSavedReading("虚构招聘启事：有直播经验者优先。");

		const result = await client.followUp({
			id,
			question: "优先是什么意思？",
			destination: aiDestination(fixture.provider),
		});

		expect(fixture.followUpCalls).toBe(0);
		expect(result.answer).toContain("通常表示在其他条件或综合评估中优先考虑某类情况");
		expect(result.answer).toContain("具体法律或招聘效果须由招聘公告、政策规则确认");
		expect(result.answer).toContain("词典参考：");
	});

	it("can explain a rough requirement level while naming the missing evidence", async () => {
		fixture.followUpResponse = {
			quote: "熟悉Spring框架，参与线上系统开发",
			explanation: "原文要求使用一个常见Java框架，并参与线上系统开发；能看出有一定开发任务，但不足以单独确定职级。",
			limitation: "启事没有写工作年限、负责范围或系统复杂度。",
			basis: "posting",
		};
		const { client, id } = await createSavedReading(
			"虚构招聘启事：招聘 Java 工程师，要求熟悉Spring框架，参与线上系统开发。",
		);

		const result = await client.followUp({
			id,
			question: "这个岗位要求大概是低、中、高哪个档位？",
			destination: aiDestination(fixture.provider),
		});

		expect(fixture.followUpCalls).toBe(1);
		expect(result.answer).toContain("参与线上系统开发");
		expect(result.answer).toContain("不足以单独确定职级");
		expect(result.answer).toContain("没有写工作年限");
	});

	it("keeps personal application decisions with the student without spending an AI request", async () => {
		const { client, id } = await createSavedReading();

		const result = await client.followUp({
			id,
			question: "我该不该投这个岗位？",
			destination: aiDestination(fixture.provider),
		});

		expect(fixture.followUpCalls).toBe(0);
		expect(result.answer).toContain("是否投递由你决定");
		expect(result.answer).toContain("明确条件");
	});

	it("does not present a model-generated quote that is absent from the posting", async () => {
		fixture.followUpResponse = {
			quote: "月薪两万元",
			explanation: "岗位月薪为两万元。",
			limitation: "",
			basis: "posting",
		};
		const { client, id } = await createSavedReading("虚构招聘启事：负责整理商品数据。");

		const result = await client.followUp({
			id,
			question: "这个岗位工资多少？",
			destination: aiDestination(fixture.provider),
		});

		expect(result.answer).toContain("暂未找到可核对的原文依据");
		expect(result.answer).not.toContain("月薪两万元");
	});
});
