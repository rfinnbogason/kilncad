#!/usr/bin/env node
/**
 * Builds Kiln for Windows: dist/desktop/Kiln-<version>-windows-x64/, and from it the installer and/or a zip
 *
 *   Start Kiln.cmd     starts the server on 127.0.0.1:3000 and opens the browser
 *   runtime/node.exe   the Node.js this script runs on, so buyers need nothing installed
 *   app/               the standalone production build, Kiln's MCP server and its guide
 *   README.txt, LICENSE, NOTICES
 *
 * The build is a production build with KILN_DESKTOP_BUILD=true (next.config.ts): the chat, the setup and the
 * MCP bridge run in it, but only when the launcher binds the server to this computer (lib/kilnLocalApp.ts).
 *
 *   npm run desktop            build, then assemble the folder
 *   npm run desktop -- --zip   also pack it as a .zip beside the folder
 *   npm run desktop -- --installer    also build Kiln.exe (the app window) and Kiln-Setup-<version>.exe (Inno Setup 7)
 *   npm run desktop -- --skip-build   assemble from the last desktop build
 *
 * Build releases from a clone in a neutral folder (C:\kilncad-build): Next.js records the build folder's path.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;

if (process.platform !== "win32" || process.arch !== "x64") {
  console.error("The desktop package is built for Windows x64, on Windows x64 (it ships the Node.js this script runs on).");
  process.exit(1);
}

const name = `Kiln-${version}-windows-x64`;
const signCommand = process.env.KILN_SIGNTOOL?.trim() || "";
const outRoot = join(root, "dist", "desktop");
const out = join(outRoot, name);
const app = join(out, "app");
const web = join(root, "apps", "web");
const built = join(web, ".next-desktop");

// Kiln's web addresses, as the app has them (apps/web/src/lib/kilnSite.ts), for README.txt and NOTICES.
function kilnSite() {
  const source = readFileSync(join(web, "src", "lib", "kilnSite.ts"), "utf8");
  const fallback = /const DEFAULT_SITE = "([^"]+)"/.exec(source)?.[1] ?? "https://kilncad.com";
  const clean = (value, fallback) => (value?.trim() || fallback).replace(/\/+$/, "");
  const site = clean(process.env.NEXT_PUBLIC_KILN_SITE_URL, fallback);
  return {
    site,
    source: clean(process.env.NEXT_PUBLIC_SOURCE_CODE_URL, /const DEFAULT_SOURCE = "([^"]+)"/.exec(source)?.[1] ?? `${site}/source`),
    support: clean(process.env.NEXT_PUBLIC_KILN_SUPPORT_URL, `${site}/support`),
    download: `${site}/download`,
    placeholder: /\.example$/.test(new URL(site).hostname),
  };
}

function step(text) {
  console.log(`\n==> ${text}`);
}

function run(command, env = {}) {
  const result = spawnSync(command, { cwd: root, stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (result.status !== 0) {
    console.error(`\n"${command}" failed (exit ${result.status}).`);
    process.exit(result.status || 1);
  }
}

function sizeOf(path) {
  const info = statSync(path);
  if (!info.isDirectory()) return info.size;
  return readdirSync(path).reduce((sum, entry) => sum + sizeOf(join(path, entry)), 0);
}

function removeMatching(folder, test) {
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) removeMatching(path, test);
    else if (test(entry.name)) rmSync(path);
  }
}

/** A text file for Windows: CRLF line ends, whatever the checkout has. */
function writeWindowsText(path, text) {
  writeFileSync(path, text.replace(/\r?\n/g, "\r\n"));
}

if (!args.has("--skip-build")) {
  step("Building Kiln (production, desktop)");
  run("npm run build", { NODE_ENV: "production", KILN_DESKTOP_BUILD: "true" });
}

const standalone = join(built, "standalone");
if (!existsSync(join(standalone, "apps", "web", "server.js"))) {
  console.error(`No desktop build in ${relative(root, built)}. Run "npm run desktop" without --skip-build.`);
  process.exit(1);
}

step(`Assembling ${relative(root, out)}`);
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "runtime"), { recursive: true });

// The traced server, plus the browser files the standalone output leaves to whoever deploys it.
cpSync(standalone, app, { recursive: true });
cpSync(join(built, "static"), join(app, "apps", "web", ".next-desktop", "static"), { recursive: true });
cpSync(join(web, "public"), join(app, "apps", "web", "public"), { recursive: true });

// What the running server never needs, as in docker/Dockerfile: Next's image optimizer (off), the
// compiler and the source, and the bundler's copy of the CAD kernel (every loader asks for /occt/<version>/).
for (const path of ["node_modules/sharp", "node_modules/@img", "node_modules/typescript", "apps/web/src"]) {
  rmSync(join(app, path), { recursive: true, force: true });
}
removeMatching(join(app, "apps", "web", ".next-desktop", "static", "media"), (file) => /^occt-wasm\..*\.wasm$/.test(file));
removeMatching(join(app, "node_modules"), (file) => file.endsWith(".map") || file.endsWith(".d.ts"));
// The server's own build and cache folders from the machine that built it.
rmSync(join(app, "apps", "web", ".next-desktop", "cache"), { recursive: true, force: true });
// Never ship the builder's environment files (keys, local settings).
for (const folder of [app, join(app, "apps", "web")]) {
  for (const file of readdirSync(folder)) if (/^\.env/.test(file)) rmSync(join(folder, file), { force: true });
}
rmSync(join(app, "apps", "web", ".codex"), { recursive: true, force: true });

// Kiln's MCP server (only Node built-ins, no packages) and the guide its kiln_read_guide tool reads.
mkdirSync(join(app, "scripts"), { recursive: true });
for (const file of readdirSync(join(root, "scripts"))) {
  if (/^kiln-mcp-.*\.mjs$/.test(file)) cpSync(join(root, "scripts", file), join(app, "scripts", file));
}
cpSync(join(root, ".claude", "skills", "kiln-mcp-skill", "SKILL.md"), join(app, ".claude", "skills", "kiln-mcp-skill", "SKILL.md"));
// Marks the app folder as Kiln's root (lib/kilnAiConnect.ts projectRoot), where scripts/ is found.
cpSync(join(root, ".mcp.json"), join(app, ".mcp.json"));

// The Node.js this script runs on.
cpSync(process.execPath, join(out, "runtime", "node.exe"));

writeWindowsText(join(out, "Start Kiln.cmd"), readFileSync(join(root, "scripts", "desktop", "Start Kiln.cmd"), "utf8"));
const links = kilnSite();
const fill = (text) =>
  text
    .replaceAll("{{SITE}}", links.site)
    .replaceAll("{{SOURCE}}", links.source)
    .replaceAll("{{SUPPORT}}", links.support)
    .replaceAll("{{DOWNLOAD}}", links.download)
    .replaceAll("{{VERSION}}", version);
writeWindowsText(join(out, "README.txt"), fill(readFileSync(join(root, "scripts", "desktop", "README.txt"), "utf8")));
writeWindowsText(join(out, "LICENSE"), readFileSync(join(root, "LICENSE"), "utf8"));

// Node.js's MIT licence requires its full text with every copy. The Windows installer does not put the
// text beside node.exe, so it is kept in the repo, matched to the Node.js version that builds the package.
const nodeLicenceFile = join(root, "scripts", "desktop", `node-${process.version}-LICENSE.txt`);
const nodeLicence = existsSync(nodeLicenceFile) ? readFileSync(nodeLicenceFile, "utf8") : null;
writeWindowsText(
  join(out, "NOTICES"),
  `Kiln ${version} includes other software, each under its own licence.

Kiln's own source code (GNU AGPL 3.0, see LICENSE): ${links.source}

- Node.js ${process.version} (runtime\\node.exe), MIT licence; it bundles more open-source
  components, all listed in its licence text${nodeLicence ? " at the end of this file" : `:
  https://github.com/nodejs/node/blob/${process.version}/LICENSE`}.
- The npm packages in app\\node_modules and in the built app (Next.js, React, three.js,
  OpenCascade (occt-wasm), Manifold and others): see each package's licence; the full
  list is in package-lock.json in Kiln's source code.
${nodeLicence ? `

==== Node.js ${process.version} licence ====

${nodeLicence}` : ""}`,
);

const megabytes = (bytes) => `${Math.round(bytes / 1024 / 1024)} MB`;
console.log(`\nKiln ${version} for Windows: ${relative(root, out)} (${megabytes(sizeOf(out))})`);
if (links.placeholder) console.warn(`Warning: Kiln's web addresses still point at ${links.site}. Set them in apps/web/src/lib/kilnSite.ts.`);
if (!nodeLicence) console.warn(`Warning: ${relative(root, nodeLicenceFile)} is missing, so NOTICES only links to Node.js's licence.`);

// Kiln.exe, the app window (scripts/desktop/windows-app): starts the server without a console window and shows
// Kiln in WebView2. Needs the .NET SDK to build; buyers need nothing (.NET Framework 4.8 is part of Windows).
if (args.has("--installer") || args.has("--app")) {
  step("Building Kiln.exe");
  const appOut = join(outRoot, ".kiln-app");
  rmSync(appOut, { recursive: true, force: true });
  run(`dotnet build "${join(root, "scripts", "desktop", "windows-app", "KilnApp.csproj")}" -c Release -p:Version=${version} -o "${appOut}" --nologo -v q`);
  // The window uses the WinForms control and the x64 loader; the WPF control and other platforms' loaders are unused.
  for (const file of ["Kiln.exe", "Kiln.exe.config", "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll"]) {
    cpSync(join(appOut, file), join(out, file));
  }
  rmSync(appOut, { recursive: true, force: true });
  if (signCommand) signFile(join(out, "Kiln.exe"));
}

// Code signing (Windows' "Windows protected your PC" warning goes away for signed files). Off until KILN_SIGNTOOL
// holds the signing command with $f where the file goes, for example Microsoft's Artifact Signing:
//   signtool sign /v /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 /dlib <path>\Azure.CodeSigning.Dlib.dll /dmdf <path>\metadata.json $f
// It signs Kiln.exe here and, through Inno Setup's SignTool, the installer and its uninstaller.
function signFile(file) {
  step(`Signing ${relative(root, file)}`);
  run(signCommand.replaceAll("$f", `"${file}"`));
}

// The installer: one Kiln-Setup-<version>.exe with Kiln's own wizard (scripts/desktop/installer/kiln.iss).
if (args.has("--installer")) {
  step("Building the installer");
  const iscc = [
    process.env.ISCC,
    join(process.env.LOCALAPPDATA || "", "Programs", "Inno Setup 7", "ISCC.exe"),
    join(process.env["ProgramFiles(x86)"] || "", "Inno Setup 7", "ISCC.exe"),
    join(process.env.ProgramFiles || "", "Inno Setup 7", "ISCC.exe"),
  ].find((path) => path && existsSync(path));
  if (!iscc) {
    console.error("Inno Setup 7 isn't installed (https://jrsoftware.org/isdl.php), or set ISCC to its ISCC.exe.");
    process.exit(1);
  }
  const setup = join(outRoot, `Kiln-Setup-${version}.exe`);
  rmSync(setup, { force: true });
  const result = spawnSync(
    iscc,
    [
      "/Q",
      `/DAppVersion=${version}`,
      `/DSourceDir=${out}`,
      `/DOutputDir=${outRoot}`,
      ...(signCommand ? ["/DSIGN", `/Skiln=${signCommand}`] : []),
      join(root, "scripts", "desktop", "installer", "kiln.iss"),
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0 || !existsSync(setup)) {
    console.error("Building the installer failed.");
    process.exit(1);
  }
  console.log(`${relative(root, setup)} (${megabytes(statSync(setup).size)})${signCommand ? ", signed" : ", not code-signed (set KILN_SIGNTOOL)"}`);
}

if (args.has("--zip")) {
  step("Packing the zip");
  const zip = join(outRoot, `${name}.zip`);
  rmSync(zip, { force: true });
  // Windows 10 and later ship bsdtar, which writes zip files with -a.
  // Windows' own one, not the GNU tar of Git Bash, which has no zip.
  const tar = join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
  const result = spawnSync(tar, ["-a", "-c", "-f", zip, name], { cwd: outRoot, stdio: "inherit" });
  if (result.status !== 0) {
    console.error("Packing the zip failed.");
    process.exit(1);
  }
  console.log(`${relative(root, zip)} (${megabytes(statSync(zip).size)})`);
}
