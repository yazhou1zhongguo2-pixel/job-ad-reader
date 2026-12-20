// Optional offline export. Shape the short Chinese titles as paths so rendering
// doesn't depend on a particular machine's fallback fonts or the browser.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const fromPdf = createRequire(new URL("../../packages/pdf/package.json", import.meta.url));
const fromWeb = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { JadeToolArt } = fromWeb("./src/features/workbench/jade-art.tsx");

const cards = [
	["banner.jpg", 1280, 720, "reading", "这份招聘启事", "我读得懂", "读懂岗位要求，准备简历和面试。"],
	["ats-checker.png", 1200, 630, "resume", "简历里的信息", "系统读对了吗？", "看看招聘系统从简历里提取了什么。"],
	["features.jpg", 1920, 1080, "board", "从收藏到面试", "记下每一步", "整理岗位、申请进度和下一步安排。"],
];

export async function renderCards({ fontPath, mark, sharp, emit }) {
	const hb = await import(pathToFileURL(fromPdf.resolve("harfbuzzjs")).href);
	const face = new hb.Face(new hb.Blob(await readFile(fontPath)));
	const font = new hb.Font(face);
	function line(text, x, y, size, weight, color) {
		font.setVariations([new hb.Variation("wght", weight)]);
		let cursor = 0;
		const paths = Array.from(text, (char) => {
			const id = font.nominalGlyph(char.codePointAt(0));
			if (!id) throw new Error("Missing glyph for " + char);
			const path = `<path transform="translate(${cursor} 0)" d="${font.glyphToPath(id)}"/>`;
			cursor += font.glyphHAdvance(id);
			return path;
		});
		const scale = size / face.upem;
		return `<g transform="translate(${x} ${y}) scale(${scale} ${-scale})" fill="${color}">${paths.join("")}</g>`;
	}

	for (const [file, width, height, tool, first, second, subtitle] of cards) {
		const icon = renderToStaticMarkup(createElement(JadeToolArt, { name: tool }));
		const art = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1200 630" preserveAspectRatio="xMidYMid slice">
			<defs><linearGradient id="paper" x2="95%" y2="35%">
				<stop stop-color="#f5faf6"/><stop offset="1" stop-color="#d1eee2"/>
			</linearGradient></defs>
			<path fill="url(#paper)" d="M0 0h1200v630H0Z"/>
			<path fill="#fff" opacity=".4" d="M220 630C810 570 818 187 1200 130V630Z"/>
			<path fill="none" stroke="#fff" d="M420 630Q740 570 885 401T1200 166"/>
			<circle cx="925" cy="315" r="241" fill="none" stroke="#86c8ae" stroke-dasharray="3 10" stroke-width="2"/>
			<g transform="translate(91 97)">${mark(58)}</g>
			${line("求职工作台", 163, 139, 35, 740, "#124f42")}
			${line(first, 92, 284, 81, 800, "#102e28")}
			<path d="M98 402Q260 389 ${86 + second.replace(/？$/, "").length * 80} 394l10 9Q251 405 103 415Z" fill="#f6bd48"/>
			${line(second, 92, 393, 81, 800, "#096b55")}
			${line(subtitle, 96, 503, 31, 460, "#345b52")}
			<g transform="rotate(-7 925 315)">
				<rect x="746" y="151" width="358" height="358" rx="78" fill="#235542" opacity=".08"/>
				<rect x="746" y="136" width="358" height="358" rx="78" fill="#fbfefc"/>
				${icon.replace("<svg ", '<svg x="764" y="154" width="322" height="322" ')}
			</g>
			<path d="M733 123q8 37 37 39-29 5-37 39-6-33-37-39 31-4 37-39M1104 429q6 27 27 29-21 4-27 29-5-25-27-29 22-3 27-29" fill="#edab2b"/>
		</svg>`;
		const image = sharp(Buffer.from(art), { density: 144 }).resize(width, height);
		await emit(
			["opengraph/" + file],
			await (file.endsWith(".png") ? image.png() : image.jpeg({ quality: 94 })).toBuffer(),
		);
	}
}
