// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { StartInstead } from "./checker";

const fixture = vi.hoisted(() => ({ navigate: vi.fn(), startBlank: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => fixture.navigate }));
vi.mock("@/features/documents/use-start-document", () => ({
	useStartDocument: () => ({ creating: false, startBlank: fixture.startBlank }),
}));

afterEach(cleanup);
beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	fixture.navigate.mockReset();
	fixture.startBlank.mockReset();
});

const renderStart = (signedIn: boolean) =>
	render(
		<I18nProvider i18n={i18n}>
			<StartInstead signedIn={signedIn} />
		</I18nProvider>,
	);

it("returns signed-out ATS users to the resume library with blank creation queued", () => {
	renderStart(false);
	fireEvent.click(screen.getByRole("button", { name: "Start a blank resume" }));
	expect(fixture.navigate).toHaveBeenCalledWith({
		to: "/auth/register",
		search: { callbackURL: "/dashboard/resumes?new=resume" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Import a Word file instead" }));
	expect(fixture.navigate).toHaveBeenLastCalledWith({
		to: "/auth/register",
		search: { callbackURL: "/dashboard/resumes" },
	});
});

it("keeps signed-in ATS users on the resume library for the Word import path", () => {
	renderStart(true);
	fireEvent.click(screen.getByRole("button", { name: "Start a blank resume" }));
	expect(fixture.startBlank).toHaveBeenCalledOnce();
	fireEvent.click(screen.getByRole("button", { name: "Import a Word file instead" }));
	expect(fixture.navigate).toHaveBeenCalledWith({ to: "/dashboard/resumes" });
});
