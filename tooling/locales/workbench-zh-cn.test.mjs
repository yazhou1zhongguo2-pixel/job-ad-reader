import { readFile } from "node:fs/promises";
import { expect, test } from "vite-plus/test";
import { formatter } from "@lingui/format-po";

const catalogs = [
	{
		sourcePath: "../../apps/web/locales/en-US.po",
		path: "../../apps/web/locales/zh-CN.po",
		surfaces: [
			"src/features/workbench/home.tsx",
			"src/routes/dashboard/-components/app-shell.tsx",
			"src/routes/dashboard/applications/index.tsx",
			"src/routes/dashboard/resumes/index.tsx",
			"src/features/interview-prep/standalone-page.tsx",
			"src/features/job-readings/page.tsx",
		],
		requiredMessages: [
			"围绕当前招聘启事提问",
			"可以询问其中的条件、词句或安排。",
			"追问内容",
			"例如：这项条件应该如何确认？",
			"发送追问",
			"正在检查 AI 服务…",
			"正在检查可用 AI 服务，请稍候…",
			"记录保存后可继续追问。",
			"追问：{answerQuestion}",
		],
	},
	{
		path: "../../apps/mobile/locales/zh-CN.po",
		surfaces: ["src/features/workbench/home.tsx"],
	},
];

for (const { sourcePath, path, surfaces, requiredMessages = [] } of catalogs) {
	test(`${path} translates every active workbench and core-screen message`, async () => {
		const parseCatalog = async (catalogPath, locale) => {
			const contents = await readFile(new URL(catalogPath, import.meta.url), "utf8");
			return formatter().parse(contents, { locale, sourceLocale: "en-US", filename: catalogPath });
		};
		const target = await parseCatalog(path, "zh-CN");
		const source = sourcePath ? await parseCatalog(sourcePath, "en-US") : target;
		const sourceMessages = Object.values(source).filter(
			(entry) => !entry.obsolete && entry.origin?.some(([filename]) => surfaces.includes(filename)),
		);
		const sourceByMessage = new Map(sourceMessages.map((entry) => [entry.message, entry]));
		const targetByMessage = new Map(Object.values(target).map((entry) => [entry.message, entry]));
		const missingRequired = requiredMessages.filter((message) => !sourceByMessage.has(message));
		const untranslated = sourceMessages
			.filter((entry) => !targetByMessage.get(entry.message)?.translation)
			.map((entry) => entry.message);

		expect(sourceMessages.length).toBeGreaterThan(0);
		expect(missingRequired).toEqual([]);
		expect(untranslated).toEqual([]);
	});
}
