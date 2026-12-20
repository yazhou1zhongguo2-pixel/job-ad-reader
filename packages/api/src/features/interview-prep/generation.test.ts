import { describe, expect, it, vi } from "vite-plus/test";
import { ORPCError } from "@orpc/client";
import {
	generationFailureCategory,
	logGenerationFailure,
	throwQuestionQuoteValidationError,
	throwSafeGenerationError,
	withAbortSignal,
	withOneInvalidStructureRetry,
} from "./generation";

describe("interview preparation generation failures", () => {
	it("classifies timeout, invalid structure, provider failure, and caller cancellation without error text", () => {
		const timeout = AbortSignal.abort(new DOMException("private detail", "TimeoutError"));
		expect(generationFailureCategory(new Error("slow"), undefined, timeout)).toBe("timeout");
		expect(generationFailureCategory(new SyntaxError("secret response"))).toBe("invalid_structure");
		expect(generationFailureCategory(new Error("provider key=secret body=private"))).toBe("provider_failure");
		expect(generationFailureCategory(new Error("cancelled"), AbortSignal.abort())).toBe("cancelled");
	});

	it("returns safe actionable messages and preserves existing ORPC errors", () => {
		try {
			throwSafeGenerationError(new Error("provider body and API key"));
		} catch (error) {
			expect(error).toMatchObject({
				code: "BAD_GATEWAY",
				message: "AI 服务暂不可用，未保存面试准备。请检查设置后重试。",
			});
			expect((error as Error).message).not.toContain("API key");
		}
		const conflict = new ORPCError("CONFLICT", { message: "Destination changed." });
		expect(() => throwSafeGenerationError(conflict)).toThrow(conflict);
	});

	it("maps only the fixed unreadable AI response error to a safe invalid-structure gateway error", () => {
		const unreadable = new ORPCError("INTERNAL_SERVER_ERROR", {
			message: "The AI response couldn't be read. Try again, or choose another model.",
		});
		expect(generationFailureCategory(unreadable)).toBe("invalid_structure");
		expect(() => throwSafeGenerationError(unreadable)).toThrow(
			new ORPCError("BAD_GATEWAY", { message: "AI 未返回符合要求的模拟问题，未保存面试准备。请重试。" }),
		);

		const unrelatedInternal = new ORPCError("INTERNAL_SERVER_ERROR", { message: "A different internal failure." });
		expect(generationFailureCategory(unrelatedInternal)).toBe("orpc_passthrough");
		expect(() => throwSafeGenerationError(unrelatedInternal)).toThrow(unrelatedInternal);

		const unauthorized = new ORPCError("UNAUTHORIZED", { message: "Authentication required." });
		expect(() => throwSafeGenerationError(unauthorized)).toThrow(unauthorized);
	});

	it("classifies and logs ORPC passthrough errors using fixed safe categories", () => {
		const gateway = new ORPCError("BAD_GATEWAY", { message: "private provider response" });
		const internal = new ORPCError("INTERNAL_SERVER_ERROR", { message: "private internal detail" });
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			expect(generationFailureCategory(gateway)).toBe("orpc_bad_gateway");
			expect(() => throwSafeGenerationError(gateway)).toThrow(gateway);
			logGenerationFailure(generationFailureCategory(gateway));
			expect(log).toHaveBeenLastCalledWith("[interview-prep] generation failed (orpc_bad_gateway).");

			expect(generationFailureCategory(internal)).toBe("orpc_passthrough");
			expect(() => throwSafeGenerationError(internal)).toThrow(internal);
			logGenerationFailure(generationFailureCategory(internal));
			expect(log).toHaveBeenLastCalledWith("[interview-prep] generation failed (orpc_passthrough).");
			expect(log.mock.calls.flat().join(" ")).not.toContain("private");
		} finally {
			log.mockRestore();
		}
	});

	it("logs quote-validation failures without exposing the rejected quote", () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			expect(() => throwQuestionQuoteValidationError()).toThrow(
				new ORPCError("BAD_GATEWAY", { message: "模型返回的问题缺少可核实岗位原句，未保存。" }),
			);
			expect(log).toHaveBeenCalledExactlyOnceWith("[interview-prep] generation failed (quote_mismatch).");
			expect(log.mock.calls.flat().join(" ")).not.toContain("岗位");
		} finally {
			log.mockRestore();
		}
	});

	it("rejects a hung provider promise at the total deadline", async () => {
		const controller = new AbortController();
		const pending = withAbortSignal(new Promise<never>(() => {}), controller.signal);
		controller.abort(new DOMException("Deadline", "TimeoutError"));
		await expect(pending).rejects.toMatchObject({ name: "TimeoutError" });
	});

	it("retries one structural failure and resolves with the second validated result", async () => {
		const first = vi.fn().mockRejectedValue(new SyntaxError("private response detail"));
		const retry = vi.fn().mockResolvedValue({ questions: ["valid"] });
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			await expect(withOneInvalidStructureRetry(first, retry)).resolves.toEqual({ questions: ["valid"] });
			expect(first).toHaveBeenCalledExactlyOnceWith();
			expect(retry).toHaveBeenCalledExactlyOnceWith();
			expect(log).toHaveBeenCalledExactlyOnceWith("[interview-prep] generation failed (invalid_structure_retry).");
			expect(log.mock.calls.flat().join(" ")).not.toContain("private response detail");
		} finally {
			log.mockRestore();
		}
	});

	it("does not retry when the structural retry also fails", async () => {
		const first = vi.fn().mockRejectedValue(new SyntaxError("first response"));
		const retryError = new SyntaxError("second response");
		const retry = vi.fn().mockRejectedValue(retryError);
		await expect(withOneInvalidStructureRetry(first, retry)).rejects.toBe(retryError);
		expect(first).toHaveBeenCalledExactlyOnceWith();
		expect(retry).toHaveBeenCalledExactlyOnceWith();
	});

	it("does not retry timeouts, authentication errors, or other failures", async () => {
		const failures = [
			new DOMException("deadline", "TimeoutError"),
			new ORPCError("UNAUTHORIZED", { message: "Authentication required." }),
			new Error("provider failure"),
		];
		for (const failure of failures) {
			const first = vi.fn().mockRejectedValue(failure);
			const retry = vi.fn().mockResolvedValue("must not retry");
			await expect(withOneInvalidStructureRetry(first, retry)).rejects.toBe(failure);
			expect(first).toHaveBeenCalledExactlyOnceWith();
			expect(retry).not.toHaveBeenCalled();
		}
	});
});
