#!/usr/bin/env node
/**
 * One-time palette move from the warm cream-and-brown look Kiln inherited to Kiln Studio's own:
 * cool steel neutrals and safety orange (#FF6A00). Rewrites the colours in the app's stylesheets
 * in place and prints how many it changed.
 *
 *   warm neutrals (browns, creams, beiges)  -> steel greys of the same lightness
 *   saturated oranges                       -> Kiln orange's hue, same saturation and lightness
 *   everything else (greys, reds, greens, blues, yellow warnings) stays as it is
 *
 *   node scripts/kiln-recolor.mjs [--dry] file.css ...
 */
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const files = args.filter((arg) => arg !== "--dry");

function toHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function toRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

/** The new colour, or null to keep it. */
export function recolor(r, g, b) {
  const [h, s, l] = toHsl(r, g, b);
  if (s < 0.04 || l < 0.03 || l > 0.997) return null;
  // Warm neutrals: steel of the same lightness (Kiln Studio's greys sit at hue ~212, saturation 0.1-0.18).
  if (h >= 12 && h <= 68 && (s < 0.42 || l > 0.94 || (l > 0.9 && s < 0.75) || (l < 0.22 && s < 0.6))) {
    return toRgb(212, Math.min(0.18, Math.max(0.08, s * 0.55)), l);
  }
  // Oranges and ambers used as accents: Kiln orange's hue.
  if (h >= 16 && h <= 40 && s >= 0.42) return toRgb(25, s, l);
  return null;
}

const hex2 = (n) => n.toString(16).padStart(2, "0");

function rewrite(text) {
  let count = 0;
  let out = text.replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (match, digits) => {
    const full = digits.length === 3 ? digits.split("").map((c) => c + c).join("") : digits;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
    const next = recolor(r, g, b);
    if (!next) return match;
    count++;
    return `#${next.map(hex2).join("")}${full.length === 8 ? full.slice(6) : ""}`;
  });
  out = out.replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(,\s*[\d.]+\s*)?\)/g, (match, r, g, b, alpha) => {
    const next = recolor(Number(r), Number(g), Number(b));
    if (!next) return match;
    count++;
    return alpha ? `rgba(${next.join(", ")}${alpha.replace(/^,\s*/, ", ")})` : `rgb(${next.join(", ")})`;
  });
  return { out, count };
}

let total = 0;
for (const file of files) {
  const { out, count } = rewrite(readFileSync(file, "utf8"));
  total += count;
  if (count) console.log(`${String(count).padStart(5)}  ${file}`);
  if (!dry && count) writeFileSync(file, out);
}
console.log(`${total} colours ${dry ? "would change" : "changed"}.`);
