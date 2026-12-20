import { ORPCError } from "@orpc/client";
import { z } from "zod";

export type ProfileInsightGenerationFailure =
	| "invalid_structure"
	| "invalid_structure_retry"
	| "evidence_mismatch"
	| "timeout"
	| "cancelled"
	| "provider_error"
	| "model_error";

const INVALID_STRUCTURE_MESSAGE = "The AI response couldn't be read. Try again, or choose another model.";
const SAFE_INVALID_STRUCTURE_MESSAGE = "Profile response structure invalid.";
const EVIDENCE_MISMATCH_MESSAGE = "The profile draft contains evidence that cannot be verified.";

export function classifyProfileInsightGenerationFailure(
	error: unknown,
	deadline?: AbortSignal,
): ProfileInsightGenerationFailure {
	if (deadline?.aborted) {
		return deadline.reason instanceof Error && deadline.reason.name === "TimeoutError" ? "timeout" : "cancelled";
	}
	if (error instanceof ORPCError) {
		if (error.code === "INTERNAL_SERVER_ERROR" && error.message === INVALID_STRUCTURE_MESSAGE)
			return "invalid_structure";
		if (error.code === "BAD_GATEWAY" && error.message === SAFE_INVALID_STRUCTURE_MESSAGE) return "invalid_structure";
		if (error.code === "BAD_GATEWAY" && error.message === EVIDENCE_MISMATCH_MESSAGE) return "evidence_mismatch";
		if (error.code === "BAD_GATEWAY") return "provider_error";
	}
	if (error instanceof z.ZodError || error instanceof SyntaxError) return "invalid_structure";
	if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
		return error.name === "TimeoutError" ? "timeout" : "cancelled";
	}
	return "model_error";
}

/** Retry only malformed model structure, once, while using the same request deadline. */
export async function generateWithStructureRetry<T>(
	firstAttempt: () => Promise<T>,
	retryAttempt: () => Promise<T>,
	deadline: AbortSignal,
): Promise<T> {
	try {
		return await firstAttempt();
	} catch (error) {
		if (deadline.aborted || classifyProfileInsightGenerationFailure(error, deadline) !== "invalid_structure")
			throw error;
		logProfileInsightGenerationFailure("invalid_structure_retry");
	}

	try {
		return await retryAttempt();
	} catch (error) {
		if (!deadline.aborted && classifyProfileInsightGenerationFailure(error, deadline) === "invalid_structure") {
			throw new ORPCError("BAD_GATEWAY", { message: SAFE_INVALID_STRUCTURE_MESSAGE });
		}
		throw error;
	}
}

export function logProfileInsightGenerationFailure(category: ProfileInsightGenerationFailure) {
	console.error("[profile-insights] generation failed", { category });
}
