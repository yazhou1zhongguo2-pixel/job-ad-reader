import { ORPCError } from "@orpc/client";
import { z } from "zod";

/** Race provider work against request deadlines even when an adapter ignores AbortSignal. */
export function withAbortSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
	if (signal.aborted) return Promise.reject(signal.reason);
	return new Promise((resolve, reject) => {
		const abort = () => reject(signal.reason);
		const cleanup = () => signal.removeEventListener("abort", abort);
		signal.addEventListener("abort", abort, { once: true });
		promise.then(
			(value) => {
				cleanup();
				resolve(value);
			},
			(error: unknown) => {
				cleanup();
				reject(error);
			},
		);
	});
}

export type GenerationFailureCategory =
	| "cancelled"
	| "timeout"
	| "invalid_structure"
	| "provider_failure"
	| "orpc_bad_gateway"
	| "orpc_passthrough";
export type GenerationDiagnosticCategory = GenerationFailureCategory | "invalid_structure_retry" | "quote_mismatch";

const unreadableAiResponseMessage = "The AI response couldn't be read. Try again, or choose another model.";

function isUnreadableAiResponse(error: unknown) {
	return (
		error instanceof ORPCError &&
		error.code === "INTERNAL_SERVER_ERROR" &&
		error.message === unreadableAiResponseMessage
	);
}

export function generationFailureCategory(
	error: unknown,
	inputSignal?: AbortSignal,
	deadlineSignal?: AbortSignal,
): GenerationFailureCategory {
	if (inputSignal?.aborted) return "cancelled";
	if (
		deadlineSignal?.aborted ||
		(error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))
	)
		return "timeout";
	if (isUnreadableAiResponse(error)) return "invalid_structure";
	if (error instanceof z.ZodError || error instanceof SyntaxError) return "invalid_structure";
	if (error instanceof ORPCError) return error.code === "BAD_GATEWAY" ? "orpc_bad_gateway" : "orpc_passthrough";
	return "provider_failure";
}

/** Fixed classifications only: never put an error message, provider response, or submitted content in logs. */
export function logGenerationFailure(category: GenerationDiagnosticCategory) {
	console.error(`[interview-prep] generation failed (${category}).`);
}

/** Run one format-only retry after a structural output error, within the same request signals and total deadline. */
export async function withOneInvalidStructureRetry<T>(
	firstAttempt: () => Promise<T>,
	retryAttempt: () => Promise<T>,
	inputSignal?: AbortSignal,
	deadlineSignal?: AbortSignal,
): Promise<T> {
	try {
		return await firstAttempt();
	} catch (error) {
		if (
			generationFailureCategory(error, inputSignal, deadlineSignal) !== "invalid_structure" ||
			inputSignal?.aborted ||
			deadlineSignal?.aborted
		)
			throw error;
		logGenerationFailure("invalid_structure_retry");
		return retryAttempt();
	}
}

/** A model question without a verifiable posting quote is rejected and logged without the quote or posting text. */
export function throwQuestionQuoteValidationError(): never {
	logGenerationFailure("quote_mismatch");
	throw new ORPCError("BAD_GATEWAY", { message: "模型返回的问题缺少可核实岗位原句，未保存。" });
}

/** Keep provider response bodies, credentials and SDK error details out of the API response. */
export function throwSafeGenerationError(
	error: unknown,
	inputSignal?: AbortSignal,
	deadlineSignal?: AbortSignal,
): never {
	const category = generationFailureCategory(error, inputSignal, deadlineSignal);
	if (error instanceof ORPCError && category !== "invalid_structure") throw error;
	switch (category) {
		case "cancelled":
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "请求已取消，未保存面试准备。" });
		case "timeout":
			throw new ORPCError("BAD_GATEWAY", { message: "AI 服务响应超时，未保存面试准备。请稍后重试。" });
		case "invalid_structure":
			throw new ORPCError("BAD_GATEWAY", { message: "AI 未返回符合要求的模拟问题，未保存面试准备。请重试。" });
		case "provider_failure":
			throw new ORPCError("BAD_GATEWAY", { message: "AI 服务暂不可用，未保存面试准备。请检查设置后重试。" });
		case "orpc_bad_gateway":
		case "orpc_passthrough":
			throw new ORPCError("BAD_GATEWAY", { message: "AI 服务暂不可用，未保存面试准备。请检查设置后重试。" });
	}
}
