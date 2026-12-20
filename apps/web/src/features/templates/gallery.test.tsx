// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { TemplateGallery } from "./gallery";

vi.mock("@lingui/react", () => ({
	useLingui: () => ({ i18n: { number: (value: number) => String(value), _: (value: string) => value } }),
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({
		to,
		search,
		children,
		...props
	}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
		to?: string;
		search?: { callbackURL?: string };
	}) => (
		<a href={search?.callbackURL ?? to} {...props}>
			{children}
		</a>
	),
}));
vi.mock("@reactive-resume/schema/templates", () => ({
	templateSchema: { options: ["onyx"] },
	templateLayouts: { onyx: { columns: 1 } },
}));
vi.mock("@/dialogs/resume/template/data", () => ({
	templates: { onyx: { name: "Onyx", description: "A clean layout." } },
}));
vi.mock("@/features/homepage/background", () => ({ LandingBackground: () => null }));
vi.mock("@/features/homepage/ui", () => ({
	CtaLink: () => null,
	Doodle: () => null,
	labelClass: "label",
}));

beforeEach(() => i18n.loadAndActivate({ locale: "en-US", messages: {} }));

it("queues the selected template at the resume library after sign-up", () => {
	render(<TemplateGallery />);
	expect(screen.getByRole("link", { name: "Use the Onyx template" })).toHaveAttribute(
		"href",
		"/dashboard/resumes?new=resume&template=onyx",
	);
});
