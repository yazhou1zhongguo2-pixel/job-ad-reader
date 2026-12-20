// @vitest-environment happy-dom
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { useEditorStore } from "../store";
import { getOutlineRows } from "./model";
import { SummaryEditor } from "./summary-editor";

const fixture = vi.hoisted(() => ({ data: null as unknown as ResumeData, rowsAfterUpdate: [] as string[] }));
vi.mock("./rich-text-editor", () => ({
	RichTextEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
		<textarea aria-label="Summary" defaultValue={value} onChange={(event) => onChange(event.target.value)} />
	),
}));
vi.mock("@/features/resume/builder/draft", async () => {
	const { useEditorStore } = await import("../store");
	const { getOutlineRows } = await import("./model");
	return {
		useCurrentBuilderResumeSelector: (selector: (resume: unknown) => unknown) => selector({ data: fixture.data }),
		useUpdateResumeData: () => (update: (data: typeof fixture.data) => void) => {
			update(fixture.data);
			fixture.rowsAfterUpdate = getOutlineRows(fixture.data, new Set(useEditorStore.getState().addedSections)).map(
				(row) => row.id,
			);
		},
	};
});

beforeEach(() => {
	i18n.load("en", {});
	i18n.activate("en");
	useEditorStore.getState().reset();
	fixture.data = structuredClone(defaultResumeData);
	fixture.data.metadata.layout.pages = [{ fullWidth: true, main: ["summary"], sidebar: [] }];
	fixture.data.summary.content = "Original";
});

it("keeps an edited summary in the outline after clearing it, so the user can type again", () => {
	render(
		<I18nProvider i18n={i18n}>
			<SummaryEditor locked={false} />
		</I18nProvider>,
	);
	const editor = screen.getByRole("textbox", { name: "Summary" });
	fireEvent.change(editor, { target: { value: "" } });
	expect(fixture.rowsAfterUpdate).toContain("summary");
	fixture.data.summary.hidden = true;
	expect(
		getOutlineRows(fixture.data, new Set(useEditorStore.getState().addedSections)).find((row) => row.id === "summary")
			?.hidden,
	).toBe(true);
	fixture.data.summary.hidden = false;
	fireEvent.change(editor, { target: { value: "New text" } });
	expect(fixture.data.summary.content).toBe("New text");
	fixture.data.summary.content = "";
	useEditorStore.getState().reset();
	expect(getOutlineRows(fixture.data).map((row) => row.id)).not.toContain("summary");
});
