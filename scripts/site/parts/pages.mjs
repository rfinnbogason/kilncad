#!/usr/bin/env node
/**
 * Writes kilncad.com/parts: a page per part (site/parts/<slug>/index.html) and the index (site/parts/index.html), from
 * parts.mjs and what build.mjs measured (results/<slug>.json), with the header and footer of the home page. Then
 * rebuilds the sitemap.
 *
 *   node scripts/site/parts/pages.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PARTS } from "./parts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const site = join(root, "site");
const SITE = "https://kilncad.com";
const LICENCE = { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mm = (v) => `${Number(v).toFixed(Number(v) % 1 ? 1 : 0)} mm`;

// The home page's header and footer, with its relative links made absolute so they work from /parts/x/.
const home = readFileSync(join(site, "index.html"), "utf8");
const absolute = (html) =>
  html
    .replace(/href="\.\/"/g, 'href="/"')
    .replace(/href="#([a-z-]+)"/g, 'href="/#$1"')
    .replace(/href="([a-z-]+)\.html"/g, (m, page) => `href="/${page === "index" ? "" : page}"`)
    .replace(/src="img\//g, 'src="/img/');
const header = absolute(home.slice(home.indexOf('<a class="skip"'), home.indexOf('<main id="main">')));
const footer = absolute(home.slice(home.indexOf('<footer class="site-foot">')));

function page({ path, title, description, image, body, ld }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0b1015">
<link rel="icon" href="/img/kiln-icon.svg" type="image/svg+xml">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kiln CAD">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/style.css">
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`).join("\n")}
</head>
<body>
${header}<main id="main">
${body}
</main>

${footer}`;
}

const size = (file) => {
  const bytes = statSync(file).size;
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const built = [];
for (const part of PARTS) {
  const resultFile = join(here, "results", `${part.slug}.json`);
  const dir = join(site, "parts", part.slug);
  if (!existsSync(resultFile) || !existsSync(join(dir, `${part.slug}.stl`))) {
    console.warn(`skip ${part.slug}: not built`);
    continue;
  }
  const result = JSON.parse(readFileSync(resultFile, "utf8"));
  const shapes = (result.scene?.shapes ?? []).filter((s) => !s.hole);
  const dims = shapes.map((s) => ({ name: s.name, w: s.dimensions.width, d: s.dimensions.depth, h: s.dimensions.height }));
  const est = result.estimate?.estimate ?? {};
  const grams = est.grams ?? result.estimate?.grams;
  const meters = est.filamentMeters ?? result.estimate?.filamentMeters;
  built.push({ ...part, dims, grams });

  const path = `/parts/${part.slug}/`;
  const title = `${part.title}: free STL and 3MF · Kiln CAD`;
  const description = `${part.summary} Free STL, 3MF and editable Kiln file, with print settings.`.slice(0, 300);
  const files = [
    { label: "STL", note: "for any slicer", file: `${part.slug}.stl`, type: "model/stl" },
    { label: "3MF", note: "with colour, for PrusaSlicer, Bambu Studio, OrcaSlicer", file: `${part.slug}.3mf`, type: "model/3mf" },
    { label: "Kiln project", note: "open in Kiln to change any size", file: `${part.slug}.kiln`, type: "application/vnd.kiln.project+zip" },
  ].filter((f) => existsSync(join(dir, f.file)));
  const related = PARTS.filter((p) => p.slug !== part.slug && p.category === part.category).slice(0, 3);

  const sizeRows = dims
    .map((d) => `<dt>${dims.length > 1 ? esc(d.name) : "Size"}</dt><dd>${mm(d.w)} × ${mm(d.d)} × ${mm(d.h)} <span class="muted">(width × depth × height)</span></dd>`)
    .join("");
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "3DModel",
      name: part.title,
      description: part.summary,
      url: SITE + path,
      image: `${SITE}${path}${part.slug}.webp`,
      creator: { "@type": "Organization", name: "Kiln CAD", url: SITE },
      license: LICENCE.url,
      isAccessibleForFree: true,
      keywords: [part.category, "3D printing", "STL", "3MF"].join(", "),
      encoding: files.map((f) => ({ "@type": "MediaObject", contentUrl: `${SITE}${path}${f.file}`, encodingFormat: f.type, name: f.label })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Kiln CAD", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Free parts", item: `${SITE}/parts/` },
        { "@type": "ListItem", position: 3, name: part.title, item: SITE + path },
      ],
    },
  ];

  const body = `
  <div class="wrap page-head">
    <p class="sheet-label"><b><a href="/parts/">Free parts</a></b> ${esc(part.category)}</p>
    <h1>${esc(part.title)}</h1>
    <p>${esc(part.summary)}</p>
  </div>
  <div class="wrap part-layout">
    <figure class="figure part-figure"><div class="figure-frame"><img src="${part.slug}.webp" width="1200" height="791" alt="${esc(part.title)} in Kiln CAD, on the build plate"></div></figure>
    <aside class="part-files">
      <h2>Download</h2>
      <ul class="file-list">
        ${files.map((f) => `<li><a class="btn ${f.label === "STL" ? "btn-primary" : "btn-ghost"}" href="${f.file}" download>${f.label} <small>${size(join(dir, f.file))}</small></a><span>${esc(f.note)}</span></li>`).join("\n        ")}
      </ul>
      <p class="fine">Free to print, share and remix, also commercially, under <a href="${LICENCE.url}" rel="license">${LICENCE.name}</a>: credit kilncad.com.</p>
    </aside>
  </div>
  <div class="wrap prose">
    <h2>Measurements</h2>
    <dl class="specs">
      ${sizeRows}
      ${grams ? `<dt>Filament</dt><dd>About ${Number(grams).toFixed(0)} g of PLA (${Number(meters).toFixed(1)} m of 1.75 mm) with 2 walls and 15% infill</dd>` : ""}
    </dl>

    <h2>Print it</h2>
    <dl class="specs">
      <dt>Material</dt><dd>${esc(part.print.material)}</dd>
      <dt>Layer height</dt><dd>${esc(part.print.layer)}</dd>
      <dt>Walls</dt><dd>${esc(part.print.walls)}</dd>
      <dt>Infill</dt><dd>${esc(part.print.infill)}</dd>
      <dt>Supports</dt><dd>${esc(part.print.supports)}</dd>
    </dl>
    <p>${esc(part.printCheck)}</p>

    <h2>What it's for</h2>
    <ul>${part.uses.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>
    ${part.notes?.length ? `<h2>Good to know</h2><ul>${part.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}

    <div class="note cyan">
      <p><strong>Need a different size?</strong> This part was built by Kiln's AI tools, the same ones your AI app uses in Kiln. Open the Kiln project file in <a href="/download">Kiln</a> (free to use by hand) and type in your own sizes, or ask your AI app: “make it 10 mm taller and add a third screw hole”.</p>
    </div>

    ${related.length ? `<h2>More ${esc(part.category.toLowerCase())} parts</h2><ul class="related">${related.map((r) => `<li><a href="/parts/${r.slug}/">${esc(r.title)}</a></li>`).join("")}</ul>` : ""}
  </div>
`;
  writeFileSync(join(dir, "index.html"), page({ path, title, description, image: `${path}${part.slug}-social.png`, body, ld }));
}

// The index, grouped by category.
const categories = [...new Set(built.map((p) => p.category))];
const indexBody = `
  <div class="wrap page-head">
    <p class="sheet-label"><b>Free parts</b> STL · 3MF · Kiln</p>
    <h1>Free parts to 3D print</h1>
    <p>Useful parts, each built by Kiln's AI tools, checked for printing and measured to the millimetre. Download the STL or 3MF, or open the Kiln file and change any size. Free to print and remix under ${LICENCE.name}.</p>
  </div>
  <div class="wrap">
    ${categories
      .map(
        (category) => `<div class="part-cat"><h2>${esc(category)}</h2><div class="part-grid">${built
          .filter((p) => p.category === category)
          .map(
            (p) => `<a class="part-card" href="/parts/${p.slug}/"><img src="/parts/${p.slug}/${p.slug}.webp" width="1200" height="791" loading="lazy" alt="${esc(p.title)}"><strong>${esc(p.title)}</strong><span>${p.dims.map((d) => `${Math.round(d.w)} × ${Math.round(d.d)} × ${Math.round(d.h)} mm`).join(" + ")}</span></a>`,
          )
          .join("")}</div></div>`,
      )
      .join("\n    ")}
    <div class="note cyan"><p><strong>Want something that isn't here?</strong> Describe it to your AI app with <a href="/">Kiln</a> connected, for example “a bracket for a 25 mm pipe with two screw holes”, and it builds it in real millimetres for you to print.</p></div>
  </div>
`;
writeFileSync(
  join(site, "parts", "index.html"),
  page({
    path: "/parts/",
    title: "Free 3D printable parts: STL and 3MF downloads · Kiln CAD",
    description: "Free STL and 3MF files for useful 3D printed parts: Gridfinity bins and baseplates, GT2 pulleys, gears, hinges, bolts, knobs and more, with sizes and print settings.",
    image: "/img/kiln-social.png",
    body: indexBody,
    ld: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Free 3D printable parts",
        url: `${SITE}/parts/`,
        hasPart: built.map((p) => ({ "@type": "3DModel", name: p.title, url: `${SITE}/parts/${p.slug}/` })),
      },
    ],
  }),
);
console.log(`${built.length} part pages and the index written`);
execFileSync(process.execPath, [join(root, "scripts", "site", "build-sitemap.mjs")], { stdio: "inherit" });
