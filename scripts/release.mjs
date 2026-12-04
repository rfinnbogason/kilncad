#!/usr/bin/env node
/**
 * Publishes a Kiln release, run from this (private) repository:
 *
 *   npm run release -- --notes-file notes.md      publish the version in package.json
 *   npm run release -- --dry-run                  do everything except push, publish and deploy
 *   npm run release -- --skip-tests               skip npm test (only when it just passed)
 *
 * Steps:
 *  1. Checks: clean working tree, the version isn't released yet, the update signing key is present.
 *  2. Tests (npm test).
 *  3. Copies this tree into the public repository's clone as one snapshot commit (no docs/product, under the
 *     GitHub no-reply address) and pushes it. The public repo never gets this repository's history.
 *  4. Builds the installer and zip there (a neutral folder, so no local paths end up in the build).
 *  5. Signs the installer for Kiln's updater and proves the built Kiln.exe accepts the signature.
 *  6. Publishes GitHub release v<version>: Kiln-Setup-<v>.exe + .sig, the zip, and the fixed-name copies the
 *     website links to. Installed copies of Kiln see it within a day and offer the update.
 *  7. Publishes the website (site/) to kilncad.com.
 *
 * Needs: gh signed in to the public repo's account, Wrangler signed in to Cloudflare, Inno Setup 7, the .NET SDK,
 * and the private signing key (scripts/release/update-signing.mjs).
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { signFile } from "./release/update-signing.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = flag("--dry-run");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const tag = `v${version}`;
const repo = "rfinnbogason/kilncad";
const buildRoot = process.env.KILN_BUILD_DIR || "C:\\kilncad-build";
const publicClone = join(buildRoot, "kilncad");
const siteDeploy = join(buildRoot, "site-deploy");
const author = { name: "rfinnbogason", email: "137226865+rfinnbogason@users.noreply.github.com" };

function step(text) {
  console.log(`\n==> ${text}`);
}
function fail(text) {
  console.error(`\nRelease stopped: ${text}`);
  process.exit(1);
}
function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { stdio: "inherit", shell: false, ...options });
  if (result.status !== 0) fail(`${command} ${commandArgs.join(" ")} failed (exit ${result.status}).`);
  return result;
}
function output(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { encoding: "utf8", shell: false, ...options });
  return { ok: result.status === 0, text: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim() };
}
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const shellOpt = process.platform === "win32" ? { shell: true } : {};

// 1. Checks
step(`Kiln ${version}${dryRun ? " (dry run: nothing is published)" : ""}`);
if (output("git", ["status", "--porcelain"], { cwd: root }).text) fail("commit or stash your changes first.");
if (output("gh", ["release", "view", tag, "--repo", repo]).ok) fail(`${tag} is already released. Raise the version in package.json first.`);
if (!existsSync(publicClone)) fail(`the public repository isn't cloned at ${publicClone} (git clone https://github.com/${repo}.git there).`);
const notesFile = option("--notes-file");
if (notesFile && !existsSync(notesFile)) fail(`${notesFile} doesn't exist.`);

// 2. Tests
if (!flag("--skip-tests")) {
  step("Tests");
  run(npm, ["test"], { cwd: root, ...shellOpt });
}

// 3. Public snapshot
step(`Public source snapshot in ${publicClone}`);
run("git", ["pull", "-q", "--ff-only"], { cwd: publicClone });
run("git", ["rm", "-r", "-q", "--ignore-unmatch", "."], { cwd: publicClone });
const archive = spawnSync("git", ["archive", "HEAD"], { cwd: root, maxBuffer: 1024 * 1024 * 1024 });
if (archive.status !== 0) fail("git archive failed.");
const untar = spawnSync("tar", ["-x", "-C", publicClone], { input: archive.stdout, maxBuffer: 1024 * 1024 * 1024 });
if (untar.status !== 0) fail("unpacking the snapshot failed.");
rmSync(join(publicClone, "docs", "product"), { recursive: true, force: true });
// Nothing personal may reach the public repository.
const privateEmail = output("git", ["config", "user.email"], { cwd: root }).text;
const leaks = [privateEmail, userInfo().username, root].filter(Boolean);
for (const leak of leaks) {
  const found = output("git", ["grep", "-I", "-l", "-F", leak, "--", ".", ":!docs/CHANGELOG.md", ":!scripts/desktop/node-*-LICENSE.txt"], { cwd: publicClone });
  // git grep only searches tracked files; add first.
  if (found.ok && found.text) fail(`the public snapshot mentions "${leak}" in: ${found.text}`);
}
run("git", ["add", "-A"], { cwd: publicClone });
for (const leak of leaks) {
  const found = output("git", ["grep", "--cached", "-I", "-l", "-F", leak, "--", ".", ":!docs/CHANGELOG.md", ":!scripts/desktop/node-*-LICENSE.txt"], { cwd: publicClone });
  if (found.ok && found.text) fail(`the public snapshot mentions "${leak}" in: ${found.text}`);
}
if (output("git", ["status", "--porcelain"], { cwd: publicClone }).text) {
  run("git", ["-c", `user.name=${author.name}`, "-c", `user.email=${author.email}`, "-c", "commit.gpgsign=false", "commit", "-q", "-m", `Kiln ${version}`], { cwd: publicClone });
}

// 4. Build
step("Installing packages and building the installer");
run(npm, ["ci", "--no-audit", "--no-fund"], { cwd: publicClone, ...shellOpt });
run(npm, ["run", "desktop", "--", "--installer", "--zip"], { cwd: publicClone, ...shellOpt });
const dist = join(publicClone, "dist", "desktop");
const installer = join(dist, `Kiln-Setup-${version}.exe`);
const zip = join(dist, `Kiln-${version}-windows-x64.zip`);
const folder = join(dist, `Kiln-${version}-windows-x64`);
if (!existsSync(installer) || !existsSync(zip)) fail("the build didn't produce the installer and zip.");
// Next.js records the build folder's path; make sure nothing from this computer's user folders got in.
const scan = output("grep", ["-rlI", "--exclude-dir=runtime", "-e", userInfo().username, "-e", root, folder]);
if (scan.text) fail(`the build contains local paths: ${scan.text.split("\n").slice(0, 3).join(", ")}`);

// 5. Sign and prove the built Kiln accepts it
step("Signing the installer for Kiln's updater");
const signature = signFile(installer, version);
const check = spawnSync(join(folder, "Kiln.exe"), ["--verify-update", installer, version, signature]);
if (check.status !== 0) fail("the built Kiln.exe refuses the signature; nothing was published.");
console.log("The built Kiln accepts the signature.");

const fixedInstaller = join(dist, "Kiln-Setup.exe");
const fixedZip = join(dist, "Kiln-windows-x64.zip");
copyFileSync(installer, fixedInstaller);
copyFileSync(zip, fixedZip);

if (dryRun) {
  step("Dry run finished. Not pushed, released or deployed:");
  for (const file of [installer, signature, zip]) console.log(`  ${file} (${Math.round(statSync(file).size / 1024 / 1024)} MB)`);
  process.exit(0);
}

// 6. Publish
step(`Pushing the source and publishing ${tag}`);
run("git", ["push", "-q", "origin", "main"], { cwd: publicClone });
const notes = notesFile
  ? ["--notes-file", notesFile]
  : ["--notes", `Kiln ${version}.\n\n**Windows 10 and 11:** download \`Kiln-Setup-${version}.exe\` and run it. Kiln installed from an earlier version offers this update by itself.`];
run("gh", ["release", "create", tag, "--repo", repo, "--target", "main", "--title", `Kiln ${version}`, ...notes, installer, signature, zip, fixedInstaller, fixedZip]);

// 7. Website
step("Publishing kilncad.com");
run(npx, ["-y", "wrangler@4", "deploy"], { cwd: siteDeploy, ...shellOpt });

step(`Kiln ${version} is out: https://github.com/${repo}/releases/tag/${tag}`);
