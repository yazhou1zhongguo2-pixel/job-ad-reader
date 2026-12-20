import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { jobReadings, JobReadingError } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("job reading client errors", () => {
	it("shows known AI-unavailable message in safe user wording", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ message: "AI暂不可用，请稍后重试。" }, { status: 400 })),
		);

		await expect(jobReadings.destination()).rejects.toMatchObject({
			name: "Error",
			message: "当前 AI 服务暂不可用，请检查服务配置后重试。",
		});
	});

	it("does not expose unknown server error details", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ message: "provider failed with secret-token" }, { status: 500 })),
		);

		const error = await jobReadings.destination().catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(JobReadingError);
		expect(error).toMatchObject({ message: "请求未完成（500），请稍后重试。" });
		expect((error as Error).message).not.toContain("secret-token");
	});
});
