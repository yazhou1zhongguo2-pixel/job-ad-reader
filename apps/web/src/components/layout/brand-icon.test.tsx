// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { LoadingScreen } from "./loading-screen";
import { AuthLayout } from "@/features/auth/layout";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
	Outlet: () => null,
	useRouter: () => undefined,
}));
vi.mock("@/features/homepage/background", () => ({ LandingBackground: () => null }));

const readWebFile = (name: string) => readFileSync(fileURLToPath(new URL("../../../" + name, import.meta.url)), "utf8");
const paths = (node: ParentNode) => Array.from(node.querySelectorAll("path"), (p) => p.outerHTML);

it("uses the same mark before hydration, while routing and on account pages", () => {
	i18n.loadAndActivate({ locale: "en", messages: {} });
	const parser = new DOMParser();
	const shell = parser.parseFromString(readWebFile("index.html"), "text/html");
	const images = shell.querySelectorAll("#initial-loader img");
	expect(images).toHaveLength(1);
	const src = images[0]?.getAttribute("src");
	expect(src).toBe(shell.querySelector('link[type="image/svg+xml"]')?.getAttribute("href"));
	const artwork = parser.parseFromString(readWebFile("public" + src?.split("?")[0]), "text/html");
	const expected = paths(artwork);
	expect(expected.length).toBeGreaterThan(0);
	render(
		<I18nProvider i18n={i18n}>
			<LoadingScreen />
			<AuthLayout />
		</I18nProvider>,
	);
	const marks = screen.getAllByRole("img", { name: "求职工作台" });
	expect(marks).toHaveLength(2);
	for (const mark of marks) expect(paths(mark)).toEqual(expected);
	expect(screen.getByRole("link", { name: "求职工作台" }).getAttribute("href")).toBe("/");
});

it("can sit beside the visible workbench name without announcing it twice", () => {
	const { container } = render(<BrandIcon alt="" />);
	expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
	expect(container.querySelector("svg")?.hasAttribute("aria-label")).toBe(false);
});
