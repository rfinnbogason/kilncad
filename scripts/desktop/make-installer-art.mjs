#!/usr/bin/env node
/**
 * Draws the Windows app's and installer's artwork from Kiln's logo (apps/web/public/assets/kiln/kiln-icon.svg)
 * into scripts/desktop/art/. The results are checked in; run this again only when the logo changes.
 *
 *   kiln.ico                      the app and installer icon, 16 to 256 px
 *   splash.png                    the logo the Kiln window shows while it starts
 *   wizard-<w>x<h>.png            the installer's side panel, one per Windows display scaling
 *   wizard-small-<n>.png          the installer's header logo, likewise
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = join(root, "scripts", "desktop", "art");
mkdirSync(out, { recursive: true });

const iconSvg = readFileSync(join(root, "apps", "web", "public", "assets", "kiln", "kiln-icon.svg"), "utf8");
// The mark alone (the K, without its dark rounded tile), for drawing on Kiln's own dark ground.
const mark = /<g[\s\S]*<\/g>/.exec(iconSvg)[0];

const png = (svg, size) => sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png().toBuffer();

// ICO with PNG-compressed entries (Windows Vista and later read these).
async function writeIco(file, sizes) {
  const images = await Promise.all(sizes.map((size) => png(iconSvg, size)));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const size = sizes[i];
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  writeFileSync(file, Buffer.concat([header, ...images]));
}

// The side panel: Kiln's dark ground with the drawing grid of its website, the mark, and a cyan
// dimension line under it, as on kilncad.com.
function wizardSvg(w, h) {
  const u = w / 202;
  const grid = [];
  for (let x = 0; x <= w; x += 16 * u) grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}"/>`);
  for (let y = 0; y <= h; y += 16 * u) grid.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}"/>`);
  const markSize = 120 * u;
  const mx = (w - markSize) / 2;
  const my = h * 0.3 - markSize / 2;
  // The K covers x 0.158-0.826 and y 0.258-0.697 of the logo's 512 box; the line spans exactly its width.
  const left = mx + 0.158 * markSize;
  const right = mx + 0.826 * markSize;
  const dimY = my + 0.697 * markSize + 18 * u;
  const tick = 6 * u;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111b24"/><stop offset="1" stop-color="#0b1015"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <g stroke="#61d5e0" stroke-opacity="0.07" stroke-width="${Math.max(1, u)}">${grid.join("")}</g>
  <svg x="${mx}" y="${my}" width="${markSize}" height="${markSize}" viewBox="0 0 512 512">${mark}</svg>
  <g stroke="#61d5e0" stroke-width="${1.5 * u}" stroke-opacity="0.9">
    <line x1="${left}" y1="${dimY}" x2="${right}" y2="${dimY}"/>
    <line x1="${left}" y1="${dimY - tick}" x2="${left}" y2="${dimY + tick}"/>
    <line x1="${right}" y1="${dimY - tick}" x2="${right}" y2="${dimY + tick}"/>
  </g>
  <rect x="0" y="${h - 4 * u}" width="${w}" height="${4 * u}" fill="#ff6a00"/>
</svg>`;
}

await writeIco(join(out, "kiln.ico"), [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]);
writeFileSync(join(out, "splash.png"), await png(iconSvg, 160));
for (const [w, h] of [[202, 386], [269, 515], [336, 643], [403, 772], [430, 824], [498, 953], [534, 1022]]) {
  writeFileSync(join(out, `wizard-${w}x${h}.png`), await sharp(Buffer.from(wizardSvg(w, h))).png().toBuffer());
}
for (const size of [58, 77, 97, 116, 124, 143, 159]) {
  writeFileSync(join(out, `wizard-small-${size}.png`), await png(iconSvg, size));
}
console.log(`Artwork written to ${out}`);
