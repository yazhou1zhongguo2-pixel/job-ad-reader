// @vitest-environment happy-dom
import type { Reading } from "./client";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { EvidenceText, uniqueQuoteOffset } from "./evidence";
import { ReadingPaper, getAnnotations } from "./reading-paper";
import { getLocaleMessages } from "@/libs/locale";

const posting = "到岗三天。\n有志愿经验优先。报名、报名。";
const blocks: Reading["blocks"] = {
	terms: [{ title: "加分项", detail: "可以举出做过的活动。", quote: "有志愿经验优先" }],
	conditions: [{ title: "排班", detail: "先核对一周的空闲时间。", quote: "到岗三天" }],
	gaps: [{ title: "重复", detail: "同词出现两次", quote: "报名" }],
	preparation: [{ title: "重叠", detail: "保留原句而非局部", quote: "优先" }],
	risks: [{ title: "缺失", detail: "这一句与原文不符", quote: "需要证书" }],
};
beforeAll(async () => {
	i18n.loadAndActivate(await getLocaleMessages("zh-CN"));
});
afterEach(cleanup);

it("links unique literal evidence and preserves every source character", () => {
	expect(getAnnotations(posting, blocks).map((x) => x.quote)).toEqual(["到岗三天", "有志愿经验优先"]);
	const { container } = render(
		<I18nProvider i18n={i18n}>
			<ReadingPaper posting={posting} blocks={blocks} application={undefined} />
		</I18nProvider>,
	);
	expect(container.querySelector(".jade-original")?.textContent).toBe(posting);
	expect(screen.getAllByRole("button")).toHaveLength(2);
	expect(screen.getByRole("status")).toHaveTextContent("核对一周");
	fireEvent.click(screen.getByRole("button", { name: "有志愿经验优先" }));
	expect(screen.getByRole("status")).toHaveTextContent("举出做过的活动");
	expect(screen.getByRole("button", { name: "有志愿经验优先" })).toHaveAttribute("aria-pressed", "true");
	expect(screen.getByRole("button", { name: "到岗三天" })).toHaveAttribute("aria-pressed", "false");
});
it("does not guess an occurrence or insert markup for a nonliteral quote", () => {
	expect(uniqueQuoteOffset("aaaa", "aa")).toBe(-1);
	expect(uniqueQuoteOffset(posting, " ")).toBe(-1);
	const { container, rerender } = render(<EvidenceText posting={posting} quote="报名" />);
	expect(container.querySelector("mark")).toBeNull();
	rerender(<EvidenceText posting={posting} quote="需要证书" />);
	expect(container.textContent).toBe(posting);
	expect(container.querySelector("mark")).toBeNull();
	rerender(<EvidenceText posting={posting} quote="到岗三天" />);
	expect(container.querySelector("mark")).toHaveTextContent("到岗三天");
});
