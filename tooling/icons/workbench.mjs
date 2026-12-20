// Retain both sets of public URLs. Shared links, the PDF viewer and email
// still use root paths while the dashboard uses /brand/.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const fromWeb = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const fromServer = createRequire(new URL("../../apps/server/package.json", import.meta.url));
const { BrandIcon } = fromWeb("@reactive-resume/ui/components/brand-icon");
const sharp = fromServer("sharp");
const root = new URL("../../apps/web/public/", import.meta.url);
const check = process.argv.includes("--check");
const mark = (size, inset = 0) =>
	renderToStaticMarkup(
		createElement(BrandIcon, {
			width: size,
			height: size,
			x: inset,
			y: inset,
		}),
	);
const svg = mark(256);
const tile = (size, inset) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="#e7f5ef"/>${mark(size - 2 * inset, inset)}</svg>`;
const maskable = tile(512, 90);
const png = (size, art = svg) => sharp(Buffer.from(art), { density: 216 }).resize(size, size).png().toBuffer();

// PNG-backed ICO, with a dedicated bitmap for small browser tabs.
async function favicon() {
	const sizes = [16, 32, 48, 256];
	const images = await Promise.all(sizes.map((size) => png(size)));
	const header = Buffer.alloc(6 + sizes.length * 16);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(sizes.length, 4);
	let offset = header.length;
	for (const [i, image] of images.entries()) {
		const pos = 6 + i * 16;
		header[pos] = header[pos + 1] = sizes[i] % 256;
		header.writeUInt16LE(1, pos + 4);
		header.writeUInt16LE(32, pos + 6);
		header.writeUInt32LE(image.length, pos + 8);
		header.writeUInt32LE(offset, pos + 12);
		offset += image.length;
	}
	return Buffer.concat([header, ...images]);
}
let count = 0;
async function emit(paths, data) {
	for (const name of paths) {
		const url = new URL(name, root);
		if (check) {
			const actual = name.endsWith(".svg")
				? Buffer.from((await readFile(url, "utf8")).replaceAll("\r\n", "\n"))
				: await readFile(url);
			if (!actual.equals(Buffer.from(data))) throw new Error("Outdated brand asset: " + name);
		} else {
			await writeFile(url, data);
		}
		count++;
	}
}
const both = (name) => [name, "brand/" + name];
await emit(both("favicon.svg"), svg + "\n");
await emit(["opengraph/logo.svg"], mark(512) + "\n");
await emit(both("favicon.ico"), await favicon());
for (const style of ["icon", "logo"]) {
	for (const theme of ["light", "dark"]) {
		await emit([`${style}/${theme}.svg`, `brand/${style}-${theme}.svg`], svg + "\n");
	}
}
for (const size of [64, 192, 512]) await emit(both(`pwa-${size}x${size}.png`), await png(size));
await emit(["brand/maskable-icon.svg"], maskable + "\n");
await emit(both("maskable-icon-512x512.png"), await png(512, maskable));
await emit(both("apple-touch-icon-180x180.png"), await png(180, tile(180, 18)));
if (process.env.WORKBENCH_CARD_FONT) {
	const { renderCards } = await import("./workbench-cards.mjs");
	await renderCards({ fontPath: process.env.WORKBENCH_CARD_FONT, mark, sharp, emit });
}
console.log(`${check ? "Checked" : "Generated"} ${count} workbench brand assets.`);
