import type { MouseEvent } from "react";

const supportsReveal =
	typeof globalThis.CSS?.registerProperty === "function" &&
	CSS.supports("selector(:active-view-transition-type(jade-tool))") &&
	CSS.supports("selector(:has(*))");

function motionAllowed() {
	return !window.matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches;
}

// Let the router own both the navigation and the capture. Start only when
// the target route commits, even if the browser had to fetch its chunk.
function transition(...types: string[]) {
	return supportsReveal && { types: (): string[] | false => (motionAllowed() ? types : false) };
}

export const toolTransition = transition("jade-tool");
export const homeReveal = { viewTransition: toolTransition, onClick: prepareToolReveal };
const fromHome = { viewTransition: transition("jade-tool", "jade-nav"), onClick: prepareToolReveal };
const toHome = { viewTransition: transition("jade-tool", "jade-return"), onClick: prepareToolReveal };
const forward = { viewTransition: transition("jade-slide") };
const back = { viewTransition: transition("jade-slide", "jade-back") };
const fade = { viewTransition: transition("page") };

// Index zero is home. -1 means the current bar doesn't contain this page.
// In particular, a phone has no meaningful tab direction from interview prep.
export function navigationMotion(from: number, to: number) {
	if (from === to) return { viewTransition: false as const };
	if (from === 0) return fromHome;
	if (to === 0) return toHome;
	if (from < 0 || to < 0) return fade;
	return from < to ? forward : back;
}

function revealRadius(x: number, y: number, width: number, height: number) {
	const dx = Math.max(x, width - x);
	const dy = Math.max(y, height - y);
	// Move the full 30px highlight beyond the most distant corner.
	return Math.ceil(Math.hypot(dx, dy)) + 31;
}

export function prepareToolReveal(event: MouseEvent<HTMLAnchorElement>) {
	if (
		!supportsReveal ||
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.altKey ||
		event.shiftKey ||
		!motionAllowed()
	)
		return;
	const rect = event.currentTarget.getBoundingClientRect();
	// Keyboard activation has no pointer coordinates. Use the focused card.
	const x = event.detail === 0 ? rect.left + rect.width / 2 : event.clientX;
	const y = event.detail === 0 ? rect.top + rect.height / 2 : event.clientY;
	const radius = revealRadius(x, y, window.innerWidth, window.innerHeight);
	const style = document.documentElement.style;
	style.setProperty("--jade-reveal-x", x + "px");
	style.setProperty("--jade-reveal-y", y + "px");
	style.setProperty("--jade-reveal-radius", radius + "px");
}
