import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ORPCError } from "@orpc/client";
import { z } from "zod";
import {
	classifyProfileInsightGenerationFailure,
	generateWithStructureRetry,
	logProfileInsightGenerationFailure,
} from "./diagnostics";

afterEach(() => vi.restoreAllMocks());

describe("profile insight generation diagnostics", () => {
	it("uses fixed categories for structure and evidence failures", () => {
		expect(
			classifyProfileInsightGenerationFailure(
				new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "The AI response couldn't be read. Try again, or choose another model.",
				}),
			),
		).toBe("invalid_structure");
		expect(classifyProfileInsightGenerationFailure(new SyntaxError("private model output"))).toBe("invalid_structure");
		expect(classifyProfileInsightGenerationFailure(new z.ZodError([]))).toBe("invalid_structure");
		expect(
			classifyProfileInsightGenerationFailure(
				new ORPCError("BAD_GATEWAY", {
					message: "The profile draft contains evidence that cannot be verified.",
				}),
			),
		).toBe("evidence_mismatch");
	});

	it("distinguishes timeout, cancellation, provider failures and other model failures", () => {
		const timeout = new AbortController();
		timeout.abort(new DOMException("private timeout detail", "TimeoutError"));
		const cancelled = new AbortController();
		cancelled.abort();
		expect(classifyProfileInsightGenerationFailure(new Error("private"), timeout.signal)).toBe("timeout");
		expect(classifyProfileInsightGenerationFailure(new Error("private"), cancelled.signal)).toBe("cancelled");
		expect(
			classifyProfileInsightGenerationFailure(new ORPCError("BAD_GATEWAY", { message: "private provider text" })),
		).toBe("provider_error");
		expect(classifyProfileInsightGenerationFailure(new Error("private provider text"))).toBe("model_error");
	});

	it("logs only the fixed category and never the supplied failure details", () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const category = classifyProfileInsightGenerationFailure(new Error("private facts, model output, and key"));
		logProfileInsightGenerationFailure(category);
		expect(log).toHaveBeenCalledExactlyOnceWith("[profile-insights] generation failed", { category: "model_error" });
		expect(JSON.stringify(log.mock.calls)).not.toContain("private facts");
		expect(JSON.stringify(log.mock.calls)).not.toContain("model output");
		expect(JSON.stringify(log.mock.calls)).not.toContain("key");
	});

	it("retries a malformed structure once, then maps repeated structure failure safely", async () => {
		const deadline = new AbortController().signal;
		const first = vi.fn().mockRejectedValue(new SyntaxError("private first response"));
		const success = vi.fn().mockResolvedValue({ status: "ready" });
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			await expect(generateWithStructureRetry(first, success, deadline)).resolves.toEqual({ status: "ready" });
			expect(first).toHaveBeenCalledOnce();
			expect(success).toHaveBeenCalledOnce();
			expect(log).toHaveBeenCalledExactlyOnceWith("[profile-insights] generation failed", {
				category: "invalid_structure_retry",
			});

			const retry = vi.fn().mockRejectedValue(new z.ZodError([]));
			await expect(generateWithStructureRetry(first, retry, deadline)).rejects.toMatchObject({
				code: "BAD_GATEWAY",
				message: "Profile response structure invalid.",
			});
			expect(first).toHaveBeenCalledTimes(2);
			expect(retry).toHaveBeenCalledOnce();
		} finally {
			log.mockRestore();
		}
	});

	it("does not retry deadline, authorization, provider, or evidence failures", async () => {
		const failures = [
			new DOMException("private timeout", "TimeoutError"),
			new ORPCError("UNAUTHORIZED", { message: "Sign in required." }),
			new ORPCError("BAD_GATEWAY", { message: "Provider unavailable." }),
			new ORPCError("BAD_GATEWAY", { message: "The profile draft contains evidence that cannot be verified." }),
		];
		for (const failure of failures) {
			const first = vi.fn().mockRejectedValue(failure);
			const retry = vi.fn().mockResolvedValue("must not run");
			await expect(generateWithStructureRetry(first, retry, new AbortController().signal)).rejects.toBe(failure);
			expect(first).toHaveBeenCalledOnce();
			expect(retry).not.toHaveBeenCalled();
		}
	});
});
