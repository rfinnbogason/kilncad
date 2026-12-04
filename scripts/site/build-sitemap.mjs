#!/usr/bin/env node
/**
 * Writes site/sitemap.xml from the site's pages: the top-level pages and every part page (site/parts/<slug>/index.html).
 * Each URL is the pretty one the site serves (/download, /parts/wall-hook/), with the file's last change as lastmod.
 * Run after adding or changing pages (the parts generator runs it).
 */
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const site = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "site");
const BASE = "https://kilncad.com";
const day = (file) => statSync(file).mtime.toISOString().slice(0, 10);

const entries = [];
const top = { "index.html": ["/", "1.0"], "download.html": ["/download", "0.9"], "connect.html": ["/connect", "0.7"], "support.html": ["/support", "0.5"], "refunds.html": ["/refunds", "0.3"], "privacy.html": ["/privacy", "0.3"] };
for (const [file, [path, priority]] of Object.entries(top)) {
  if (existsSync(join(site, file))) entries.push({ loc: BASE + path, lastmod: day(join(site, file)), priority });
}
const parts = join(site, "parts");
if (existsSync(join(parts, "index.html"))) entries.push({ loc: `${BASE}/parts/`, lastmod: day(join(parts, "index.html")), priority: "0.8" });
if (existsSync(parts)) {
  for (const slug of readdirSync(parts).sort()) {
    const page = join(parts, slug, "index.html");
    if (existsSync(page)) entries.push({ loc: `${BASE}/parts/${slug}/`, lastmod: day(page), priority: "0.7" });
  }
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `  <url><loc>${e.loc}</loc><lastmod>${e.lastmod}</lastmod><priority>${e.priority}</priority></url>`).join("\n")}
</urlset>
`;
writeFileSync(join(site, "sitemap.xml"), xml);
console.log(`sitemap.xml: ${entries.length} pages`);
