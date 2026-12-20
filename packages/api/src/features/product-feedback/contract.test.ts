import { describe, expect, it } from "vite-plus/test";
import { productFeedbackInputSchema } from "./contract";
import { productFeedbackSavedResult } from "./service";

describe("product feedback contract", () => {
	it("accepts optional understanding and multi-select categories", () => {
		expect(
			productFeedbackInputSchema.parse({ understandingLevel: "partly_clear", categories: ["risks", "next_steps"] }),
		).toMatchObject({ understandingLevel: "partly_clear", categories: ["risks", "next_steps"] });
	});

	it("allows standalone explanation and explicitly confirmed general word feedback", () => {
		expect(productFeedbackInputSchema.parse({ explanation: "  部分内容不易理解  " }).explanation).toBe(
			"部分内容不易理解",
		);
		expect(productFeedbackInputSchema.parse({ generalWords: "术语建议", confirmGeneralWords: true }).generalWords).toBe(
			"术语建议",
		);
	});

	it("requires explicit confirmation for separate general word feedback", () => {
		expect(productFeedbackInputSchema.safeParse({ generalWords: "术语建议" }).success).toBe(false);
		expect(productFeedbackInputSchema.safeParse({ generalWords: "", confirmGeneralWords: true }).success).toBe(false);
	});

	it("rejects empty, duplicate, oversized, or context-bearing submissions", () => {
		expect(productFeedbackInputSchema.safeParse({}).success).toBe(false);
		expect(productFeedbackInputSchema.safeParse({ categories: ["risks", "risks"] }).success).toBe(false);
		expect(productFeedbackInputSchema.safeParse({ explanation: "x".repeat(2001) }).success).toBe(false);
		expect(productFeedbackInputSchema.safeParse({ categories: ["risks"], posting: "private text" }).success).toBe(
			false,
		);
	});
});

describe("product feedback persistence receipt", () => {
	it("returns a receipt only for a persisted row", () => {
		expect(() => productFeedbackSavedResult(undefined)).toThrow("PRODUCT_FEEDBACK_SAVE_FAILED");
		expect(productFeedbackSavedResult({ id: "saved-id", created_at: "2026-11-06T00:00:00.000Z" })).toEqual({
			id: "saved-id",
			createdAt: new Date("2026-11-06T00:00:00.000Z"),
		});
	});
});
