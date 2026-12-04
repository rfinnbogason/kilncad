import {
  addToClaudeCode,
  addToClaudeDesktop,
  claudeCodeAddCommand,
  claudeCodeVersion,
  claudeDesktopState,
  mcpConfigSnippet,
  openClaudeDesktop,
} from "@/lib/kilnAiConnect";
import { activateLicence, aiUnlocked, deactivateLicence, LICENCE_NEEDED, licenceStatus } from "@/lib/kilnLicence";
import { runsOnThisComputer } from "@/lib/kilnLocalApp";
import { isLocalRequest } from "@/lib/kilnMcpLocalRequest";
import { mcpRemoteSettings } from "@/lib/kilnMcpRemote";
import { lastKilnMcpClientAt } from "@/lib/kilnMcpStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Kiln's setup: connecting the user's own AI app to Kiln over MCP.
 *   GET -> { claudeDesktop, claudeCode, claudeCodeCommand, config, lastClientAt }
 *          (?quick=1 skips asking Claude Code for its version: for polling the connection)
 *   POST { add: "claude-desktop" | "claude-code" } -> adds Kiln's MCP server to that app
 *   POST { licence: "activate", key } | { licence: "deactivate" } -> the desktop package's licence (kilnLicence.ts)
 * Every answer carries licence: what the setup shows about it. Adding Kiln to an AI app needs an active licence.
 * Like the MCP bridge itself, this answers only on this computer.
 */

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

function blocked(request: Request) {
  if (!runsOnThisComputer()) return json({ error: "Connecting an AI app only works in Kiln on your own computer." }, 404);
  if (mcpRemoteSettings().requested) return json({ error: "Setup is off while remote MCP use is switched on." }, 403);
  if (!isLocalRequest(request)) return json({ error: "Setup only accepts requests from this computer." }, 403);
  return null;
}

async function status(quick: boolean) {
  const [claudeDesktop, claudeCode] = await Promise.all([claudeDesktopState(), quick ? Promise.resolve(undefined) : claudeCodeVersion()]);
  return {
    claudeDesktop,
    ...(quick ? {} : { claudeCode }),
    claudeCodeCommand: claudeCodeAddCommand(),
    config: mcpConfigSnippet(),
    lastClientAt: lastKilnMcpClientAt(),
    licence: licenceStatus(),
  };
}

export async function GET(request: Request) {
  return blocked(request) ?? json(await status(new URL(request.url).searchParams.has("quick")));
}

export async function POST(request: Request) {
  const refused = blocked(request);
  if (refused) return refused;
  let body: { add?: unknown; licence?: unknown; key?: unknown; claudeDesktop?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Send JSON." }, 400);
  }
  try {
    if (body.licence === "activate") {
      await activateLicence(typeof body.key === "string" ? body.key : "");
      return json(await status(false));
    }
    if (body.licence === "deactivate") {
      await deactivateLicence();
      return json(await status(false));
    }
    if (!aiUnlocked()) return json({ error: LICENCE_NEEDED }, 402);
    // Open Claude Desktop, or restart it so it loads Kiln (only on the buyer's click: it stops a reply in progress).
    if (body.claudeDesktop === "open" || body.claudeDesktop === "restart") {
      await openClaudeDesktop(body.claudeDesktop === "restart");
      return json(await status(true));
    }
    if (body.add === "claude-desktop") await addToClaudeDesktop();
    else if (body.add === "claude-code") await addToClaudeCode();
    else return json({ error: "add must be \"claude-desktop\" or \"claude-code\"." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 400);
  }
  return json(await status(false));
}
