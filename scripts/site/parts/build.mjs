#!/usr/bin/env node
/**
 * Builds the free parts on kilncad.com/parts with Kiln itself: for each part in parts.mjs, Kiln's MCP tools build it in
 * an editor (headless Edge on a running dev server), check it for printing, and save a render, STL, 3MF and the .kiln
 * project into site/parts/<slug>/, plus what the page needs (sizes, print check, filament) into results/<slug>.json.
 *
 *   npx next dev apps/web -p 3010 -H 127.0.0.1      (in another terminal)
 *   node scripts/site/parts/build.mjs [slug ...]   (all parts, or only these)
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { PARTS } from "./parts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const BASE = process.env.KILN_URL || "http://127.0.0.1:3010";
const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"][0];
const PORT = 9334;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Replaces this computer's repository path with relative paths, so no local folder (or user name) is saved.
const withRelativePaths = (value) => JSON.parse(JSON.stringify(value).split(JSON.stringify(root + sep).slice(1, -1)).join("").split(JSON.stringify(root).slice(1, -1)).join("."));
const only = new Set(process.argv.slice(2));
const parts = PARTS.filter((p) => !only.size || only.has(p.slug));

// ---- An editor in headless Edge ----
const profile = mkdtempSync(join(tmpdir(), "kiln-parts-"));
const edge = spawn(EDGE, ["--headless=new", "--no-first-run", "--disable-extensions", "--lang=en-US", "--window-size=1400,1000",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await wait(250); }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener("open", r, { once: true }));
let seq = 0;
const cdp = (method, params = {}) => new Promise((resolve) => {
  const id = ++seq;
  const on = (e) => { const m = JSON.parse(e.data); if (m.id !== id) return; socket.removeEventListener("message", on); resolve(m.result ?? m); };
  socket.addEventListener("message", on);
  socket.send(JSON.stringify({ id, method, params }));
});
await cdp("Page.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
await cdp("Page.navigate", { url: `${BASE}/` });
await wait(8000);
await cdp("Runtime.evaluate", { expression: `try{localStorage.setItem("kiln.welcomeSeen","1");localStorage.setItem("kiln.setupDone","1")}catch{} true` });
await cdp("Page.navigate", { url: `${BASE}/?editor=1&parts=${Date.now()}` });
await wait(15000);

// ---- Kiln's MCP server, as an AI app talks to it ----
const mcp = spawn(process.execPath, [join(root, "scripts", "kiln-mcp-server.mjs")], {
  env: { ...process.env, KILN_URL: BASE, KILN_MCP_OPEN_EDITOR: "0" },
  stdio: ["pipe", "pipe", "inherit"],
});
let buffer = "";
const waiting = new Map();
mcp.stdout.on("data", (chunk) => {
  buffer += chunk;
  let i;
  while ((i = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, i).trim();
    buffer = buffer.slice(i + 1);
    if (line) { const msg = JSON.parse(line); waiting.get(msg.id)?.(msg); }
  }
});
let rpcId = 0;
const rpc = (method, params) => new Promise((resolve) => {
  const n = ++rpcId;
  waiting.set(n, resolve);
  mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n");
});
await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "kiln-parts", version: "1" } });
mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

let editorNumber;
for (let i = 0; i < 20 && !editorNumber; i++) {
  const listed = await rpc("tools/call", { name: "kiln_list_editors", arguments: {} });
  const text = listed.result?.content?.[0]?.text ?? "";
  editorNumber = JSON.parse(text || "{}").editors?.[0]?.editorNumber;
  if (!editorNumber) await wait(2000);
}
if (!editorNumber) throw new Error("No Kiln editor connected.");

/** Calls a tool; returns { ok, text, json, images }. */
async function tool(name, args = {}) {
  const answer = await rpc("tools/call", { name, arguments: { editorNumber, ...args } });
  const content = answer.result?.content ?? [];
  const text = content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { ok: !answer.result?.isError && !answer.error, text: text || JSON.stringify(answer.error), json, images: content.filter((c) => c.type === "image") };
}

async function objectIds() {
  const listed = await tool("kiln_list_objects");
  return (listed.json?.objects ?? []).map((o) => o.id);
}

const results = join(here, "results");
mkdirSync(results, { recursive: true });
let failures = 0;
for (const part of parts) {
  console.log(`\n=== ${part.slug}`);
  const ids = await objectIds();
  if (ids.length) await tool("kiln_delete_objects", { ids });
  const named = {};
  let ok = true;
  for (const step of part.steps) {
    let [name, args] = step;
    args = JSON.parse(JSON.stringify(args ?? {}), (key, value) => (typeof value === "string" && value.startsWith("@") ? named[value.slice(1)] ?? value : value));
    if (name === "$groupAll") { name = "kiln_group_objects"; args = { ids: await objectIds(), ...args }; }
    const answer = await tool(name, args);
    const id = answer.json?.object?.id ?? answer.json?.id ?? answer.json?.group?.id;
    if (step[2] && id) named[step[2]] = id;
    console.log(`${answer.ok ? "ok " : "ERR"} ${name}${step[2] ? ` (${step[2]})` : ""}: ${answer.text.slice(0, answer.ok ? 160 : 600)}`);
    if (!answer.ok) { ok = false; break; }
  }
  if (!ok) { failures++; continue; }

  const out = join(root, "site", "parts", part.slug);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // Kiln orange, and nothing selected, so the checks, the estimate and the picture take the whole design.
  for (const id of await objectIds()) await tool("kiln_update_object", { id, color: part.color ?? "#ff6a00" });
  await tool("kiln_select_objects", { ids: [] });
  const scene = await tool("kiln_read_scene");
  const check = await tool("kiln_check_print");
  const estimate = await tool("kiln_estimate_print");
  const stl = await tool("kiln_export_mesh", { format: "stl", path: join(out, `${part.slug}.stl`).replace(/\\/g, "/") });
  const threeMf = await tool("kiln_export_mesh", { format: "3mf", path: join(out, `${part.slug}.3mf`).replace(/\\/g, "/") });
  const project = await tool("kiln_save_project", { path: join(out, `${part.slug}.kiln`).replace(/\\/g, "/"), overwrite: true, history: 0 });
  // Turn to the view, then F (nothing selected: zoom to the whole design), then take the picture from there.
  // Home fits the whole design into the picture at the start view's angle; then a turn to the part's view, if it has one.
  await tool("kiln_capture_image", { face: "home" });
  if (part.view) await tool("kiln_capture_image", { face: part.view });
  // Zoom in with the mouse wheel over the 3D view, more for a small part: the view shows the whole plate otherwise.
  // Measured on this view: unzoomed, a part spans about 0.45 % of the picture per mm; one wheel step zooms about 8 %.
  // Aim for the part to fill about 40 %.
  const shapes = scene.json?.shapes ?? [];
  const size = Math.max(5, ...shapes.map((s) => Math.max(s.dimensions?.width ?? 0, s.dimensions?.depth ?? 0, s.dimensions?.height ?? 0)));
  const steps = part.zoom ?? Math.max(0, Math.min(30, Math.round(Math.log(0.4 / (0.0045 * size)) / Math.log(1.08))));
  const canvas = await cdp("Runtime.evaluate", { expression: `(() => { const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0]; const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.47]; })()`, returnByValue: true });
  const [cx, cy] = canvas.result?.value ?? [700, 500];
  for (let i = 0; i < steps; i++) {
    await cdp("Input.dispatchMouseEvent", { type: "mouseWheel", x: cx, y: cy, deltaX: 0, deltaY: -100 });
    await wait(40);
  }
  await wait(800);
  console.log(`view: largest size ${size} mm, ${steps} zoom steps`);
  const image = await tool("kiln_capture_image", { face: "current", clean: true, plate: true });
  const png = image.images[0]?.data ?? image.json?.base64 ?? image.json?.image;
  if (png) {
    const buffer = Buffer.from(png, "base64");
    await sharp(buffer).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 82 }).toFile(join(out, `${part.slug}.webp`));
    await sharp(buffer).resize({ width: 1200, height: 630, fit: "cover", background: "#0b1015" }).png().toFile(join(out, `${part.slug}-social.png`));
  }
  // Paths are kept relative to the repository: the results go into the public source snapshot.
  writeFileSync(join(results, `${part.slug}.json`), JSON.stringify(withRelativePaths({
    slug: part.slug,
    scene: scene.json, check: check.json ?? check.text, estimate: estimate.json ?? estimate.text,
    stl: stl.json ?? stl.text, threeMf: threeMf.json ?? threeMf.text, project: project.json ?? project.text,
    image: Boolean(png),
  }), null, 2));
  console.log(`check: ${check.text.slice(0, 300)}`);
  console.log(`estimate: ${estimate.text.slice(0, 200)}`);
  console.log(`files: stl ${stl.ok}, 3mf ${threeMf.ok}, kiln ${project.ok}, image ${Boolean(png)}`);
}

mcp.kill();
edge.kill();
setTimeout(() => rmSync(profile, { recursive: true, force: true }), 2000);
console.log(`\n${parts.length - failures} of ${parts.length} parts built.`);
process.exit(failures ? 1 : 0);
