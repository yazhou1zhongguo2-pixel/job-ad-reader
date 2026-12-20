// @vitest-environment happy-dom
import type { MouseEvent } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const style = document.documentElement.style;
const matches = vi.fn(() => false);

function click(options: Partial<MouseEvent<HTMLAnchorElement>> = {}) {
	const card = document.createElement("a");
	card.getBoundingClientRect = () => new DOMRect(12, 514, 166, 80);
	return {
		button: 0,
		detail: 1,
		clientX: 60,
		clientY: 540,
		currentTarget: card,
		...options,
	} as MouseEvent<HTMLAnchorElement>;
}

beforeEach(() => {
	vi.resetModules();
	matches.mockReturnValue(false);
	vi.stubGlobal("CSS", { supports: () => true, registerProperty: vi.fn() });
	vi.stubGlobal("matchMedia", () => ({ matches: matches() }));
});

afterEach(() => {
	vi.unstubAllGlobals();
	for (const name of ["x", "y", "radius"]) style.removeProperty("--jade-reveal-" + name);
});

it.each([
	[390, 844],
	[1494, 805],
	[1920, 1080],
])("reveals every corner from the pointer at %i × %i", async (width, height) => {
	vi.stubGlobal("innerWidth", width);
	vi.stubGlobal("innerHeight", height);
	const { prepareToolReveal, toolTransition } = await import("./tool-reveal");
	expect(toolTransition && toolTransition.types()).toEqual(["jade-tool"]);
	prepareToolReveal(click());
	expect(style.getPropertyValue("--jade-reveal-x")).toBe("60px");
	expect(style.getPropertyValue("--jade-reveal-y")).toBe("540px");
	const radius = Number.parseFloat(style.getPropertyValue("--jade-reveal-radius"));
	for (const x of [0, width]) {
		for (const y of [0, height]) expect(radius).toBeGreaterThan(Math.hypot(x - 60, y - 540) + 30);
	}
});

it("starts keyboard activation at the visible card center", async () => {
	const { prepareToolReveal } = await import("./tool-reveal");
	prepareToolReveal(click({ detail: 0, clientX: 0, clientY: 0 }));
	expect(style.getPropertyValue("--jade-reveal-x")).toBe("95px");
	expect(style.getPropertyValue("--jade-reveal-y")).toBe("554px");
});

it("leaves modified, non-primary and canceled clicks alone", async () => {
	const { prepareToolReveal } = await import("./tool-reveal");
	for (const options of [
		{ metaKey: true },
		{ ctrlKey: true },
		{ altKey: true },
		{ shiftKey: true },
		{ button: 1 },
		{ defaultPrevented: true },
	]) {
		prepareToolReveal(click(options));
		expect(style.getPropertyValue("--jade-reveal-radius")).toBe("");
	}
});

it("respects a motion or contrast preference change even after a click", async () => {
	const { prepareToolReveal, toolTransition } = await import("./tool-reveal");
	expect(toolTransition && toolTransition.types()).toEqual(["jade-tool"]);
	matches.mockReturnValue(true);
	prepareToolReveal(click());
	expect(toolTransition && toolTransition.types()).toBe(false);
	expect(style.getPropertyValue("--jade-reveal-radius")).toBe("");
});

it("uses plain navigation when typed view transitions are unavailable", async () => {
	vi.stubGlobal("CSS", { supports: () => false, registerProperty: vi.fn() });
	const { prepareToolReveal, toolTransition } = await import("./tool-reveal");
	expect(toolTransition).toBe(false);
	prepareToolReveal(click());
	expect(style.getPropertyValue("--jade-reveal-radius")).toBe("");
});

it("opens tools and records from home and gathers the previous page on return", async () => {
	const { navigationMotion, prepareToolReveal } = await import("./tool-reveal");
	for (const to of [1, 2, 3, 6, -1]) {
		expect(navigationMotion(0, to)).toMatchObject({ onClick: prepareToolReveal });
		const opening = navigationMotion(0, to).viewTransition;
		const closing = navigationMotion(to, 0).viewTransition;
		expect(opening && opening.types()).toEqual(["jade-tool", "jade-nav"]);
		expect(closing && closing.types()).toEqual(["jade-tool", "jade-return"]);
	}
});

it("uses only the visible bar's order, without inventing a direction for unlisted tools", async () => {
	const { navigationMotion } = await import("./tool-reveal");
	const types = (from: number, to: number) => {
		const transition = navigationMotion(from, to).viewTransition;
		return transition && transition.types();
	};
	expect(types(1, 3)).toEqual(["jade-slide"]);
	expect(types(6, 2)).toEqual(["jade-slide", "jade-back"]);
	expect(types(-1, 2)).toEqual(["page"]);
	expect(types(2, -1)).toEqual(["page"]);
	expect(types(2, 2)).toBe(false);
	expect(types(0, 0)).toBe(false);
	matches.mockReturnValue(true);
	for (const [from, to] of [
		[1, 2],
		[2, 1],
		[0, 2],
		[1, 0],
		[-1, 2],
	] as const) {
		expect(types(from, to)).toBe(false);
	}
});
