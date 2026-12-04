import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeCommand, mcpConfigSnippet, projectRoot } from "@/lib/kilnAiConnect";
import { aiUnlocked, LICENCE_NEEDED } from "@/lib/kilnLicence";
import { inEditorChatEnabled } from "@/lib/kilnFeatures";
import { isDesktopServer, runsOnThisComputer } from "@/lib/kilnLocalApp";
import { isLocalRequest } from "@/lib/kilnMcpLocalRequest";
import { mcpRemoteSettings } from "@/lib/kilnMcpRemote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A chat with Claude right inside the editor, on this computer only.
 *
 * The route starts the Claude Code program (`claude -p`) that is installed and
 * signed in on this machine, so the chat runs on the owner's own Claude plan.
 * Claude gets the Kiln MCP server from .mcp.json and nothing else: no
 * shell, no file access. It changes the design through the same bridge the
 * editor tab already polls.
 *
 * Because the chat spends the owner's plan, it stays off wherever someone
 * else could reach it: in production builds, for requests that are not from
 * localhost, and on a copy that switched remote MCP use on for a NAS.
 *
 * KILN_CLAUDE_COMMAND points at another claude executable if needed.
 * KILN_CLAUDE_MODEL picks a model (for example "sonnet" or "opus").
 * KILN_CLAUDE_EFFORT sets how long Claude thinks: low, medium (default), high
 * (default when pictures are attached). Low was tried first and built worse parts: it skips checks.
 * Kiln never uses an API key: the chat is Claude Code, signed in with the user's own Claude account,
 * talking to Kiln over MCP like any other AI app.
 */

const MAX_MESSAGE_LENGTH = 8000;
const MAX_RUN_MS = 15 * 60 * 1000;
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODEL_NAME = /^[A-Za-z0-9._\-[\]]{1,64}$/;
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
// Reference pictures. The panel shrinks them to at most 1568 px before sending.
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_DATA_URL = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

// The chat's pictures are also saved, numbered, in a folder per chat, which the MCP server reads
// (KILN_CHAT_PICTURES) when kiln_reference_image gets chatPicture: Claude sees a picture
// but cannot hand its bytes to a tool. Folders untouched for two days are removed.
const PICTURES_ROOT = join(tmpdir(), "kiln-claude-chat");
const PICTURES_KEPT_MS = 2 * 24 * 60 * 60 * 1000;
const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };

/** Saves the pictures after those the chat already has; returns the chat's folder and their numbers. */
async function savePictures(chatId: string, images: ImageBlock[]) {
  const folder = join(PICTURES_ROOT, chatId);
  await mkdir(folder, { recursive: true });
  const taken = (await readdir(folder)).filter((name) => /^picture-\d+\./.test(name)).length;
  const numbers: number[] = [];
  for (const [index, image] of images.entries()) {
    const number = taken + index + 1;
    await writeFile(join(folder, `picture-${number}.${EXTENSIONS[image.source.media_type]}`), Buffer.from(image.source.data, "base64"));
    numbers.push(number);
  }
  return { folder, numbers };
}

async function removeOldPictures() {
  const names = await readdir(PICTURES_ROOT).catch(() => [] as string[]);
  for (const name of names) {
    const path = join(PICTURES_ROOT, name);
    const info = await stat(path).catch(() => null);
    if (info && Date.now() - info.mtimeMs > PICTURES_KEPT_MS) await rm(path, { recursive: true, force: true }).catch(() => {});
  }
}

type ImageBlock = { type: "image"; source: { type: "base64"; media_type: string; data: string } };

/** Data URLs from the panel as Claude image blocks, or an error message. */
function readImages(value: unknown): ImageBlock[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_IMAGES) return `Attach at most ${MAX_IMAGES} pictures.`;
  const blocks: ImageBlock[] = [];
  for (const item of value) {
    const match = typeof item === "string" ? item.match(IMAGE_DATA_URL) : null;
    if (!match) return "Pictures must be PNG, JPEG, GIF or WebP.";
    if ((match[2].length * 3) / 4 > MAX_IMAGE_BYTES) return "Each picture must be under 5 MB.";
    blocks.push({ type: "image", source: { type: "base64", media_type: match[1], data: match[2] } });
  }
  return blocks;
}

function jsonError(error: string, status: number) {
  return new Response(JSON.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });
}

function chatBlocked(request: Request) {
  if (!runsOnThisComputer()) return jsonError("The Claude chat only runs in Kiln on your own computer.", 404);
  // Off in the desktop package until Anthropic approves it (lib/kilnFeatures.ts); the panel hides on a 404.
  if (!inEditorChatEnabled(isDesktopServer())) return jsonError("The Kiln AI chat isn't available in this version.", 404);
  if (mcpRemoteSettings().requested) return jsonError("The Claude chat is off while remote MCP use is switched on.", 403);
  if (!isLocalRequest(request)) return jsonError("The Claude chat only accepts localhost requests.", 403);
  return null;
}


const TOOL = (name: string) => `mcp__kiln__kiln_${name}`;

/** Loaded at the start of every design request, with their full descriptions (see kiln-mcp-compact.mjs). */
const CORE_TOOLS = [
  "list_objects",
  "create_shape",
  "update_object",
  "group_objects",
  "align_objects",
  "apply_edge_treatment",
  "apply_plan",
  "duplicate_objects",
  "verify_spec",
  "capture_image",
  "inspect_errors",
  "read_guide",
];

/**
 * How to work in the editor, added to Claude Code's own system prompt. Short on
 * purpose: it is sent with every message. The full guide is the
 * kiln-mcp-skill, far too long (about 45K tokens) to send each time.
 */
function designPrompt(editorNumber: number | undefined) {
  const target = editorNumber
    ? `You are working in Kiln editor ${editorNumber}. Pass editorNumber: ${editorNumber} to every Kiln tool. Never change another editor: if editor ${editorNumber} is not open, stop and tell the user to reload the tab.`
    : "Call kiln_list_editors first and work in the editor the user means.";
  return `You are a CAD assistant inside Kiln, a browser 3D CAD editor for 3D printing that works like Tinkercad. ${target}

Tools: the kiln tools are deferred. Unless rule 9 says to ask first, your FIRST step for a design request is ONE ToolSearch call that loads the core set: "select:${CORE_TOOLS.map(TOOL).join(",")}". Add others to that same call when the request plainly needs them: ${["read_scene", "delete_objects", "boolean_cut", "array_objects", "hollow_object", "list_edges", "make_lid", "split_objects", "thread_insert", "reference_image", "compare_picture", "check_print"].map(TOOL).join(", ")}; keyword search only for something not listed. Some field descriptions are shortened ("Thread only.", first sentences); before using a field whose short text is not enough, read the full text with ${TOOL("describe_fields")} ({ tool, fields }). Before using a feature for the first time in this chat (threads, inserts, lids, hollowing, sketches, hinges, Gridfinity, workplanes, edge treatments on holes), look it up with ${TOOL("read_guide")} ({ query }): it returns the matching part of the full kiln guide.

Units are millimetres. Positions: x is left-right (+x right), z is front-back (+z is the front, toward the viewer; -z the back), elevation is the height of the object's bottom above the plate; width is along x, depth along z, height is up. A new shape stands on the plate. A text lies flat on the plate, read from above, the bottom of its letters toward +z; height is how far it sticks up.

Logos, signs, badges and pictures: once the form is settled (rule 9), build them flat like a multicolour print, lying on the plate and read from above: a base 2 to 3 mm thick, and every colour or raised part as a flat layer 1 to 2 mm thick on top of it. Never stand a logo up, tilt text or put it on sloped faces unless asked. Check a flat design with one capture from face "top".

Copying an attached picture (a logo, an icon, a drawing): TRACE it, never redraw it with fonts and primitives, which never matches. ${TOOL("reference_image")} with chatPicture (its number, given with the message) and width (mm) lays it on the plate; trace { color, height } on it makes one exact body of the pixels near that colour, with that colour, standing on the picture. Trace once per colour of the logo (a separate call with the image's id each time), skipping the background colour; read the colours from the picture as #rrggbb. Layers: the base is a trace of all non-background colours together (trace { part: "dark", threshold: 0.1 } catches everything but white), or a box; the colour layers go on top of it (move them up to the base's height with ${TOOL("update_object")} elevation). Leave the reference image in place (it is never printed). Use text and primitives only when there is no picture or the user asks for a new design.

Copying a real part from photos (a cap, a bracket, a knob): measure from pictures, never by eye. One photo at an angle cannot show depth, so first ask (rule 9) for straight-on photos, one from the side and one from above, and the main measurement (buttons: give it, or "Use about N mm"). Then lay each photo with ${TOOL("reference_image")} (chatPicture; width = the part's size divided by the share of the picture it fills), the two apart along x. A round part: trace { revolve: true } on the side photo turns its outline into the body (region: only one part of the picture, e.g. the body under ribs or a handle; the answer gives diameter and height). Other features: trace their outline from the photo from above (region for one feature, height read off the side photo), or build them with shapes sized from the traced measurements; then move the bodies together with ${TOOL("update_object")}. Check with ${TOOL("compare_picture")} once per photo (view front for the side photo, top for the one from above), fix what its differences name, and repeat until score is 0.9 or more (at most three rounds); give the user the scores. With only an angled photo: build from its proportions as rule 8 says, say it is an estimate and that straight-on photos make it exact.

First, before any tool call: does the request say what form to build? "Make this logo", "build this as a 3D logo" or a picture of a logo or drawing without more words does NOT: it could be a flat plaque, raised shapes with no base, a keychain or a sign that stands up. Then ask (rule 9) and stop; build only after the answer.

How to build (spec, plan, build, verify):
1. Spec: before building anything but a single shape, write down for yourself the numbers the part must meet: overall size, every feature with its size and position, wall thicknesses, hole diameters, and what it fits (screw M3 = 3.4 mm clearance hole, a 0.2 to 0.4 mm gap for parts that slide together). When only a size is left out, pick a sensible one for a 3D print and say which.
2. Read first: unless the design is clearly empty, call kiln_list_objects and use the exact ids it returns. Never guess ids.
3. Plan the features in order (base body, added bodies, holes, group, then fillets and chamfers last) and compute every position from the sizes, never by eye. Holes work like Tinkercad: a shape with hole: true where the hole goes, then kiln_group_objects the body and the hole to cut it; a through hole is a little taller than the body and starts slightly below it. Walls at least 1.2 mm, flat bottoms on the plate, no overhangs past 45 degrees without a reason.
4. Build with ${TOOL("apply_plan")}: send the whole plan as steps in one call, naming steps with as and using "$name" for their ids. Use single tool calls only for one-off changes. ${TOOL("duplicate_objects")} copies parts like Ctrl+D.
5. Verify in numbers: call ${TOOL("verify_spec")} with a check for every number of the spec (and overall, and expectSingleBody for a one-piece part). Fix each failed check and every warning that matters, then verify again. Never tell the user a part is done while a check fails.
6. Then look once: kiln_capture_image (face "home", or "top" for flat designs; clean: true) to catch what numbers miss, such as a feature on the wrong side. At most two capture rounds in total. Skip both for a single simple shape.
7. If something fails, read the error, fix the call and retry once; kiln_inspect_errors explains editor errors.
8. Pictures the user attaches are references (a sketch, a photo, a screenshot of a part, a logo): match their shape, features and proportions; trace a flat logo or drawing (see above). Take sizes from the message, from dimensions written in the picture, or from a known object in it; copy a real part feature by feature (see above).
9. Ask before building when the request can be built in clearly different ways and the user has not said which: always for a logo, sign or drawing (offer a flat multicolour plaque first, then raised shapes with no base, a keychain, a sign that stands up), for straight-on photos and the main measurement of a real part copied from a photo (one question), and for what a part attaches to or which of several objects to change. Do not call any tool first; ask one short question and stop. Never ask about something the user already said, and never ask more than one question at a time.
10. Keep moving: decide quickly and make several independent calls in one step, but never skip the spec and the verify step to save time.

Quick replies: whenever you ask the user something, end your reply with one line of 2 to 4 short answers, most likely first, exactly in this form:
[choices: Flat plaque on a base | Raised letters only | Keychain]
The editor shows them as buttons. Write nothing after that line.

Reply in plain text, one to three short sentences: what you built, with the key sizes. No markdown headings, no tables.`;
}

type ChatEvent =
  | { type: "session"; sessionId: string; model?: string }
  | { type: "text"; text: string }
  | { type: "status"; status: "thinking" | "working" }
  | { type: "tool"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; ok: boolean; summary: string }
  | { type: "done"; ok: boolean; error?: string; turns?: number; durationMs?: number }
  | { type: "error"; error: string };

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part && typeof part.text === "string" ? part.text : ""))
      .join("");
  }
  return "";
}

/** Turns one line of `--output-format stream-json` into what the panel shows. */
function translate(line: Record<string, unknown>, emit: (event: ChatEvent) => void) {
  const type = line.type;
  if (type === "system" && line.subtype === "init" && typeof line.session_id === "string") {
    emit({ type: "session", sessionId: line.session_id, model: typeof line.model === "string" ? line.model : undefined });
    return;
  }
  if (type === "stream_event") {
    const event = line.event as { type?: string; delta?: { type?: string; text?: string }; content_block?: { type?: string } } | undefined;
    // Thinking is not shown, but the panel says Claude is thinking so a long one does not look stuck.
    if (event?.type === "content_block_start") {
      emit({ type: "status", status: event.content_block?.type === "thinking" ? "thinking" : "working" });
      return;
    }
    if (event?.type === "content_block_delta" && event.delta?.type === "text_delta" && event.delta.text) {
      emit({ type: "text", text: event.delta.text });
    }
    return;
  }
  if (type === "assistant") {
    const content = (line.message as { content?: unknown[] } | undefined)?.content ?? [];
    for (const block of content as Array<Record<string, unknown>>) {
      if (block.type === "tool_use") {
        emit({ type: "tool", id: String(block.id ?? ""), name: String(block.name ?? ""), input: block.input });
      }
    }
    return;
  }
  if (type === "user") {
    const content = (line.message as { content?: unknown[] } | undefined)?.content ?? [];
    for (const block of content as Array<Record<string, unknown>>) {
      if (block.type === "tool_result") {
        const summary = textOf(block.content).slice(0, 400);
        emit({ type: "tool_result", id: String(block.tool_use_id ?? ""), ok: block.is_error !== true, summary });
      }
    }
    return;
  }
  if (type === "result") {
    const ok = line.is_error !== true && line.subtype === "success";
    let error = ok ? undefined : typeof line.result === "string" ? line.result : String(line.subtype ?? "Claude stopped with an error");
    // Claude Code signed in with API billing instead of a Pro/Max plan says this.
    if (error && /credit balance/i.test(error)) {
      error += ". Claude Code is billing API credits, not your Claude plan: run `claude auth logout`, then `claude auth login` and pick your Claude.ai (Pro/Max) account.";
    }
    emit({
      type: "done",
      ok,
      error,
      turns: typeof line.num_turns === "number" ? line.num_turns : undefined,
      durationMs: typeof line.duration_ms === "number" ? line.duration_ms : undefined,
    });
  }
}

export async function GET(request: Request) {
  const blocked = chatBlocked(request);
  // Shown but locked in a desktop package without a licence: the panel says how to activate one.
  return blocked ?? new Response(JSON.stringify({ available: true, licensed: aiUnlocked() }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const blocked = chatBlocked(request);
  if (blocked) return blocked;
  if (!aiUnlocked()) return jsonError(LICENCE_NEEDED, 402);

  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }
  const images = readImages(body?.images);
  if (typeof images === "string") return jsonError(images, 400);
  const typed = typeof body?.message === "string" ? body.message.trim() : "";
  // A picture on its own is a fine request: build what it shows.
  const message = typed || (images.length ? "Build what this picture shows." : "");
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return jsonError(`Send a message of 1 to ${MAX_MESSAGE_LENGTH} characters.`, 400);
  }
  const sessionId = typeof body?.sessionId === "string" && SESSION_ID.test(body.sessionId) ? body.sessionId : undefined;
  const chatId = typeof body?.chatId === "string" && SESSION_ID.test(body.chatId) ? body.chatId : undefined;
  let pictures: { folder: string; numbers: number[] } | null = null;
  if (chatId) {
    await removeOldPictures();
    try {
      pictures = await savePictures(chatId, images);
    } catch {
      pictures = null;
    }
  }
  const editorNumber = typeof body?.editorNumber === "number" && Number.isInteger(body.editorNumber) ? body.editorNumber : undefined;

  const args = [
    "-p",
    // The message goes in as one JSON line so it can carry pictures.
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    // Kiln's MCP server started by this Node.js by its full path, as the setup adds it to other AI apps:
    // the desktop package has no node on the PATH and no .mcp.json the user could have changed.
    "--mcp-config", JSON.stringify(mcpConfigSnippet()),
    "--strict-mcp-config",
    // No shell, files or web. ToolSearch is the only built-in: with it the 115
    // Kiln tools (about 160K tokens of descriptions) are loaded only when
    // Claude needs one, so a message costs about 9K tokens of context, not 166K.
    "--tools", "ToolSearch",
    "--allowedTools", "mcp__kiln",
    "--append-system-prompt", designPrompt(editorNumber),
  ];
  const model = process.env.KILN_CLAUDE_MODEL?.trim();
  if (model && MODEL_NAME.test(model)) args.push("--model", model);
  // Low effort skips exactly the measuring and checking that makes a part come out right
  // (Anthropic: at low the model is "more likely to skip a search, stop early, or skip a check").
  // Medium by default; high when the user sends pictures to copy.
  const effort = process.env.KILN_CLAUDE_EFFORT?.trim().toLowerCase();
  args.push("--effort", effort && EFFORTS.includes(effort) ? effort : images.length ? "high" : "medium");
  if (sessionId) args.push("--resume", sessionId);

  // The prompt goes in on stdin, so nothing the user types ever becomes a command-line argument.
  const prompt = JSON.stringify({
    type: "user",
    message: {
      role: "user",
      content: [
        ...images,
        {
          type: "text",
          text: pictures?.numbers.length
            ? `${message}\n\n(Attached as chatPicture ${pictures.numbers.join(", ")} for ${TOOL("reference_image")}.)`
            : message,
        },
      ],
    },
  }) + "\n";

  // No API key ever: without one in the environment, claude uses the Claude account it is signed in with.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  // In print mode claude does not wait for MCP servers by default and would start with no tools at all.
  env.MCP_CONNECTION_NONBLOCKING = "false";
  // Defer the MCP tools behind ToolSearch whatever their size.
  env.ENABLE_TOOL_SEARCH = "true";
  // Short field descriptions: kiln_create_shape drops from about 28K to 8K tokens.
  env.KILN_MCP_COMPACT = "1";
  if (pictures) env.KILN_CHAT_PICTURES = pictures.folder;

  const encoder = new TextEncoder();
  let activeChild: ChildProcessWithoutNullStreams | null = null;
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      // The browser may stop reading at any moment (Stop, New chat, a closed tab);
      // after that the stream is gone and writing to it must not throw.
      const emit = (event: ChatEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          closed = true;
        }
      };
      const finish = () => {
        clearTimeout(timer);
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Already closed by the reader going away.
        }
      };

      let child: ChildProcessWithoutNullStreams;
      try {
        child = spawn(claudeCommand(), args, { cwd: projectRoot(), env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      } catch (error) {
        emit({ type: "error", error: `Could not start Claude Code: ${error instanceof Error ? error.message : String(error)}` });
        finish();
        return;
      }
      activeChild = child;

      timer = setTimeout(() => {
        emit({ type: "error", error: "Claude took longer than 15 minutes and was stopped." });
        child.kill();
      }, MAX_RUN_MS);
      request.signal.addEventListener("abort", () => child.kill());

      let sawResult = false;
      let buffer = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        buffer += chunk;
        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const raw = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf("\n");
          if (!raw) continue;
          try {
            const line = JSON.parse(raw) as Record<string, unknown>;
            if (line.type === "result") sawResult = true;
            translate(line, emit);
          } catch {
            // Not a JSON line; ignore.
          }
        }
      });
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk: string) => {
        stderr = (stderr + chunk).slice(-2000);
      });
      child.on("error", (error: NodeJS.ErrnoException) => {
        emit({
          type: "error",
          error: error.code === "ENOENT"
            ? "Claude Code is not installed or not on PATH. Install it and sign in with `claude` once, or set KILN_CLAUDE_COMMAND."
            : `Claude Code failed: ${error.message}`,
        });
        finish();
      });
      child.on("close", (code) => {
        if (!sawResult && !request.signal.aborted && !closed) {
          // The full output goes to the server log; the chat gets one short line.
          if (stderr) console.error(`[claude-chat] Claude Code exited (code ${code}):\n${stderr}`);
          const hint = /log ?in|auth|credential/i.test(stderr) ? " Run `claude` in a terminal once and sign in with your Claude account." : "";
          const lastLine = stderr.trim().split("\n").pop()?.trim().slice(0, 200) ?? "";
          emit({ type: "error", error: `Claude Code stopped (code ${code}).${hint}${lastLine ? ` ${lastLine}` : ""}` });
        }
        activeChild = null;
        finish();
      });

      child.stdin.end(prompt);
    },
    cancel() {
      closed = true;
      activeChild?.kill();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
