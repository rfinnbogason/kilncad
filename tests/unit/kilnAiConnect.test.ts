import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addToClaudeDesktop, claudeCodeAddCommand, claudeDesktopState, mcpConfigSnippet, mcpServerCommand } from "@/lib/kilnAiConnect";
import { lastKilnMcpClientAt, noteKilnMcpClient } from "@/lib/kilnMcpStore";

describe("connecting an AI app to Kiln over MCP", () => {
  let dir = "";
  let file = "";
  const saved = process.env.KILN_CLAUDE_DESKTOP_CONFIG;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "kiln-connect-"));
    file = join(dir, "Claude", "claude_desktop_config.json");
    process.env.KILN_CLAUDE_DESKTOP_CONFIG = file;
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    if (saved === undefined) delete process.env.KILN_CLAUDE_DESKTOP_CONFIG;
    else process.env.KILN_CLAUDE_DESKTOP_CONFIG = saved;
  });

  it("starts Kiln's MCP server with this Node.js by its full path", () => {
    const { command, args } = mcpServerCommand();
    expect(command).toBe(process.execPath);
    expect(args[0]).toMatch(/scripts[\\/]kiln-mcp-server\.mjs$/);
    expect(existsSync(args[0])).toBe(true);
    expect(mcpConfigSnippet()).toEqual({ mcpServers: { kiln: { command, args } } });
  });

  it("adds Kiln to a Claude Desktop without settings", async () => {
    expect(await claudeDesktopState()).toEqual({ installed: false, connected: false });
    await addToClaudeDesktop();
    const config = JSON.parse(readFileSync(file, "utf8"));
    expect(config.mcpServers.kiln).toEqual(mcpServerCommand());
    expect(await claudeDesktopState()).toEqual({ installed: true, connected: true });
    expect(existsSync(`${file}.before-kiln`)).toBe(false);
  });

  it("keeps the user's other servers and settings, and a copy of the file as it was", async () => {
    await addToClaudeDesktop();
    const before = { mcpServers: { other: { command: "x" } }, preferences: { theme: "dark" } };
    writeFileSync(file, JSON.stringify(before));
    await addToClaudeDesktop();
    const config = JSON.parse(readFileSync(file, "utf8"));
    expect(config.preferences).toEqual({ theme: "dark" });
    expect(config.mcpServers.other).toEqual({ command: "x" });
    expect(config.mcpServers.kiln).toEqual(mcpServerCommand());
    expect(JSON.parse(readFileSync(`${file}.before-kiln`, "utf8"))).toEqual(before);
  });

  it("leaves a settings file it cannot read alone", async () => {
    await addToClaudeDesktop();
    writeFileSync(file, "{ not json");
    await expect(addToClaudeDesktop()).rejects.toThrow(/isn't valid JSON/);
    expect(readFileSync(file, "utf8")).toBe("{ not json");
  });

  it("gives the Claude Code command with quoted paths", () => {
    const command = claudeCodeAddCommand();
    expect(command.startsWith("claude mcp add --scope user kiln -- ")).toBe(true);
    expect(command).toContain("kiln-mcp-server.mjs");
  });

  it("remembers when an AI app last used the bridge", () => {
    noteKilnMcpClient(1234);
    expect(lastKilnMcpClientAt()).toBe(1234);
  });
});
