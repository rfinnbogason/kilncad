import { NextResponse } from "next/server";
import type { KilnMcpApiPayload } from "@/lib/kilnMcpProtocol";
import {
  completeKilnMcpCommand,
  dispatchKilnMcpCommand,
  listKilnMcpEditors,
  noteKilnMcpClient,
  registerKilnMcpEditor,
  waitForKilnMcpCommand,
} from "@/lib/kilnMcpStore";
import { KILN_MCP_LONG_POLL_TIMEOUT_MS } from "@/lib/kilnMcpProtocol";
import { aiUnlocked, LICENCE_NEEDED } from "@/lib/kilnLicence";
import { runsOnThisComputer } from "@/lib/kilnLocalApp";
import { isLocalRequest } from "@/lib/kilnMcpLocalRequest";
import { authorizeRemoteRequest, mcpRemoteEnabled, mcpRemoteSettings, type McpRole } from "@/lib/kilnMcpRemote";

export const revalidate = false;

/**
 * Who may use the bridge. Where the server switched remote use on
 * (KILN_MCP_REMOTE and KILN_MCP_TOKEN, read per request so the
 * ready-made image needs no rebuild) the MCP client brings the token and an
 * editor page has to be a page of this very site; see kilnMcpRemote.ts.
 * Otherwise the bridge is for localhost only: a development server or the desktop package (kilnLocalApp.ts).
 */
function localOnly(request: Request, role: McpRole = "client") {
  const remote = mcpRemoteSettings();
  if (remote.requested) {
    const access = authorizeRemoteRequest(request, role, remote);
    return access.ok ? null : NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!runsOnThisComputer()) {
    return NextResponse.json({ error: "Kiln MCP only runs in Kiln on your own computer." }, { status: 404 });
  }
  if (!isLocalRequest(request)) {
    return NextResponse.json({ error: "Kiln MCP only accepts localhost requests." }, { status: 403 });
  }
  // The desktop package's licence (kilnLicence.ts) gates the AI app, not the open editors.
  if (role === "client" && !aiUnlocked()) {
    return NextResponse.json({ error: LICENCE_NEEDED }, { status: 402 });
  }
  return null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export async function GET(request: Request) {
  // Whether editors should connect at all; says nothing else, so it needs no token.
  if (new URL(request.url).searchParams.has("status")) {
    return NextResponse.json({ remote: mcpRemoteEnabled() });
  }
  const blocked = localOnly(request);
  if (blocked) return blocked;
  // Only MCP clients list the editors (editor pages use POST).
  noteKilnMcpClient();
  return NextResponse.json({ editors: listKilnMcpEditors() });
}

export async function POST(request: Request) {
  let body: KilnMcpApiPayload | null = null;
  try {
    body = (await request.json()) as KilnMcpApiPayload;
  } catch {
    body = null;
  }

  // Open editor pages heartbeat, poll and answer; whoever commands them is the MCP client.
  const role: McpRole = isObject(body) && (body.type === "heartbeat" || body.type === "poll" || body.type === "result") ? "editor" : "client";
  const blocked = localOnly(request, role);
  if (blocked) return blocked;
  if (role === "client") noteKilnMcpClient();

  if (!isObject(body) || typeof body.type !== "string") {
    return NextResponse.json({ error: "Invalid Kiln MCP request." }, { status: 400 });
  }

  if (body.type === "heartbeat") {
    if (!isObject(body.editor)) {
      return NextResponse.json({ error: "Invalid editor heartbeat." }, { status: 400 });
    }
    registerKilnMcpEditor(body.editor);
    return NextResponse.json({ ok: true, editors: listKilnMcpEditors() });
  }

  if (body.type === "poll") {
    if (typeof body.editorId !== "string") {
      return NextResponse.json({ error: "Invalid editor poll." }, { status: 400 });
    }
    const command = await waitForKilnMcpCommand(body.editorId, {
      timeoutMs: KILN_MCP_LONG_POLL_TIMEOUT_MS,
      signal: request.signal,
    });
    return NextResponse.json({ command });
  }

  if (body.type === "result") {
    if (typeof body.editorId !== "string" || !isObject(body.result) || typeof body.result.commandId !== "string" || typeof body.result.ok !== "boolean") {
      return NextResponse.json({ error: "Invalid command result." }, { status: 400 });
    }
    return NextResponse.json({ ok: completeKilnMcpCommand(body.editorId, body.result) });
  }

  if (body.type === "command") {
    if (typeof body.action !== "string") {
      return NextResponse.json({ error: "Invalid command action." }, { status: 400 });
    }
    const result = await dispatchKilnMcpCommand({
      editorId: typeof body.editorId === "string" ? body.editorId : undefined,
      editorNumber: typeof body.editorNumber === "number" ? body.editorNumber : undefined,
      action: body.action,
      params: isObject(body.params) ? body.params : {},
      timeoutMs: typeof body.timeoutMs === "number" ? body.timeoutMs : undefined,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 504 });
  }

  return NextResponse.json({ error: "Unknown Kiln MCP request." }, { status: 400 });
}
