import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/**
 * Connecting an AI app to Kiln over MCP. Kiln never calls an AI itself: the user's own AI app
 * (Claude Desktop, Claude Code, Codex, Cursor, ...) starts Kiln's MCP server and builds in the
 * open editor through it. These helpers find that server and add it to the user's AI apps.
 */

/** The repo root, where .mcp.json and scripts/ live. next dev runs from there or from apps/web. */
export function projectRoot() {
  const cwd = process.cwd();
  if (existsSync(join(cwd, ".mcp.json"))) return cwd;
  const up = join(cwd, "..", "..");
  return existsSync(join(up, ".mcp.json")) ? up : cwd;
}

/** How an AI app starts Kiln's MCP server: this Node.js, by its full path, so no PATH is needed. */
export function mcpServerCommand() {
  return { command: process.execPath, args: [join(projectRoot(), "scripts", "kiln-mcp-server.mjs")] };
}

/** The block other MCP apps take in their settings (Codex, Cursor, Windsurf, Gemini CLI use the same shape). */
export function mcpConfigSnippet() {
  return { mcpServers: { kiln: mcpServerCommand() } };
}

/* ---------- Claude Desktop ---------- */

/** Claude Desktop's own settings file; KILN_CLAUDE_DESKTOP_CONFIG points elsewhere (tests). */
export function claudeDesktopConfigPath() {
  const configured = process.env.KILN_CLAUDE_DESKTOP_CONFIG?.trim();
  if (configured) return configured;
  if (process.platform === "win32") return join(process.env.APPDATA || join(homedir(), "AppData", "Roaming"), "Claude", "claude_desktop_config.json");
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
  return join(homedir(), ".config", "Claude", "claude_desktop_config.json");
}

export type DesktopState = { installed: boolean; connected: boolean };

/** Whether Claude Desktop is set up on this computer (its settings folder exists) and already lists Kiln. */
export async function claudeDesktopState(): Promise<DesktopState> {
  const file = claudeDesktopConfigPath();
  const installed = existsSync(dirname(file));
  try {
    const config = JSON.parse(await readFile(file, "utf8")) as { mcpServers?: Record<string, unknown> };
    return { installed, connected: Boolean(config.mcpServers?.kiln) };
  } catch {
    return { installed, connected: false };
  }
}

/**
 * Adds Kiln to Claude Desktop's MCP servers, keeping everything else in the file. The file as it
 * was is kept beside it (.before-kiln), and a file that is not valid JSON is left alone.
 */
export async function addToClaudeDesktop() {
  const file = claudeDesktopConfigPath();
  let config: Record<string, unknown> = {};
  let existed = false;
  try {
    const text = await readFile(file, "utf8");
    existed = true;
    if (text.trim()) config = JSON.parse(text) as Record<string, unknown>;
  } catch (error) {
    if (existed) throw new Error("Claude Desktop's settings file isn't valid JSON, so Kiln left it alone. Add Kiln by hand with the settings shown under Other apps.");
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("Claude Desktop's settings file has an unexpected shape, so Kiln left it alone.");
  const servers = config.mcpServers && typeof config.mcpServers === "object" && !Array.isArray(config.mcpServers) ? (config.mcpServers as Record<string, unknown>) : {};
  const next = { ...config, mcpServers: { ...servers, kiln: mcpServerCommand() } };
  await mkdir(dirname(file), { recursive: true });
  if (existed) await copyFile(file, `${file}.before-kiln`);
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`);
  await rename(temp, file);
}

/* ---------- Claude Code ---------- */

/** The npm package ships a real claude.exe on Windows; spawning it directly needs no shell. */
export function claudeCommand() {
  const configured = process.env.KILN_CLAUDE_COMMAND?.trim();
  if (configured) return configured;
  if (process.platform === "win32" && process.env.APPDATA) {
    const exe = join(process.env.APPDATA, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
    if (existsSync(exe)) return exe;
  }
  return "claude";
}

function runClaude(args: string[], timeoutMs = 20000): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    let out = "";
    let child;
    try {
      child = spawn(claudeCommand(), args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], cwd: homedir() });
    } catch {
      resolve({ code: null, out: "" });
      return;
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => { out += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { out += chunk.toString("utf8"); });
    child.on("error", () => { clearTimeout(timer); resolve({ code: null, out }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}

/** The installed Claude Code version, or null when it is not installed. */
export async function claudeCodeVersion(): Promise<string | null> {
  const { code, out } = await runClaude(["--version"], 8000);
  return code === 0 ? out.trim().split(/\s+/)[0] || "installed" : null;
}

/** Adds Kiln to Claude Code for every folder (user scope). Already there counts as done. */
export async function addToClaudeCode() {
  const { command, args } = mcpServerCommand();
  const result = await runClaude(["mcp", "add", "--scope", "user", "kiln", "--", command, ...args]);
  if (result.code === 0 || /already exists/i.test(result.out)) return;
  throw new Error(result.code === null ? "Claude Code isn't installed on this computer." : `Claude Code answered: ${result.out.trim().slice(0, 300) || `exit ${result.code}`}`);
}

/** The shell command that does the same, for people who prefer to run it themselves. */
export function claudeCodeAddCommand() {
  const { command, args } = mcpServerCommand();
  const quote = (value: string) => (/[\s"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value);
  return ["claude", "mcp", "add", "--scope", "user", "kiln", "--", ...[command, ...args].map(quote)].join(" ");
}
