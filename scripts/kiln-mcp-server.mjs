#!/usr/bin/env node

import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, resolve as resolvePath } from "node:path";
import { tools as editorTools } from "./kiln-mcp-tools.mjs";
import { compactTools, describeFields } from "./kiln-mcp-compact.mjs";
import { checkSpec, compositeTools, duplicateObjects, runPlan } from "./kiln-mcp-composite.mjs";
import { guideTool, readGuideFile } from "./kiln-mcp-guide.mjs";
import { spawn } from "node:child_process";
import { isLocalBridgeUrl, kilnAppExe, openEditorAndWait } from "./kiln-mcp-open.mjs";
import { withChatPicture } from "./kiln-mcp-chat-picture.mjs";
import { createNotesSeen, notesWaitMs, waitForNotes } from "./kiln-mcp-notes-wait.mjs";

const DEFAULT_BASE_URL = "http://127.0.0.1:3000";
const MCP_ROUTE = "/api/kiln-mcp";
const baseUrl = process.env.KILN_URL || DEFAULT_BASE_URL;
// A copy on a NAS or home server that switched remote use on (KILN_MCP_REMOTE and
// KILN_MCP_TOKEN there) wants the same token from this client.
const accessToken = (process.env.KILN_MCP_TOKEN || "").trim();
// With no editor open, a tool that needs one starts the browser itself - on this computer only.
// KILN_MCP_OPEN_EDITOR=0 leaves that to the user.
// KILN_MCP_COMPACT=1 lists the tools with short field descriptions (see kiln-mcp-compact.mjs).
// The editor's commands plus the plan, copy and spec-check tools built on them.
const tools = [...editorTools, ...compositeTools, guideTool];
const listedTools = process.env.KILN_MCP_COMPACT === "1" ? compactTools(tools) : tools;
const openEditorAutomatically = process.env.KILN_MCP_OPEN_EDITOR !== "0" && isLocalBridgeUrl(baseUrl);

function bridgeUrl() {
  return new URL(MCP_ROUTE, baseUrl);
}

/**
 * fetch() against a dev server that is not running only says "fetch failed".
 * Name what is missing instead, and never wait forever on a server that hangs.
 */
// The installed Windows app, when this script runs from one: started when Kiln isn't open yet.
const appExe = openEditorAutomatically ? kilnAppExe() : null;

// Tell Kiln this AI app has loaded it, at once and every minute while the app keeps this server running, so Kiln's
// setup and its AI button show "connected" before the first request. A plain fetch: it never starts Kiln and never
// fails the server (Kiln may not be running, or not licensed yet).
function checkIn() {
  fetch(bridgeUrl(), { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, signal: AbortSignal.timeout(5000) })
    .then((response) => response.body?.cancel())
    .catch(() => {});
}
checkIn();
setInterval(checkIn, 60000).unref();

/** Starts the installed Kiln and waits up to a minute for its server to answer. */
async function startKilnApp(options, timeoutMs) {
  const child = spawn(appExe, [], { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
  for (let waited = 0; waited < 60000; waited += 1000) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      return await fetch(bridgeUrl(), { ...options, signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      // Still starting.
    }
  }
  throw new Error("Kiln was started but didn't answer within a minute. Open Kiln from the Start menu, then try again.");
}

async function bridgeFetch(options, timeoutMs) {
  const headers = { ...(options.headers || {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) };
  try {
    return await fetch(bridgeUrl(), { ...options, headers, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error?.name === "TimeoutError") {
      throw new Error(`Kiln at ${baseUrl} did not answer within ${Math.round(timeoutMs / 1000)} s.`);
    }
    if (appExe) return startKilnApp({ ...options, headers }, timeoutMs);
    throw new Error(
      `Cannot reach Kiln at ${baseUrl}. Start it with "npm run dev" and open an editor tab` +
        ` (set KILN_URL if it runs elsewhere; a copy on a NAS also needs KILN_MCP_REMOTE and KILN_MCP_TOKEN on the server).`,
    );
  }
}

async function bridgeGet() {
  const response = await bridgeFetch({}, 10000);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || `Kiln bridge returned HTTP ${response.status}`);
  }
  return payload;
}

async function bridgeCommand(action, args = {}, defaultTimeoutMs = 15000) {
  const { editorNumber, editorId, timeoutMs, ...params } = args || {};
  let targetNumber = typeof editorNumber === "number" ? editorNumber : undefined;
  let targetId = typeof editorId === "string" ? editorId : undefined;

  if (!targetNumber && !targetId) {
    let { editors = [] } = await bridgeGet();
    if (editors.length === 0 && openEditorAutomatically) {
      editors = (await openEditorAndWait({ baseUrl, listEditors: bridgeGet })).editors;
    }
    if (editors.length === 1) {
      targetNumber = editors[0].editorNumber;
    } else {
      throw new Error(editors.length === 0 ? "No open Kiln editors found" : "Provide editorNumber because multiple Kiln editors are open");
    }
  }

  const commandTimeoutMs = typeof timeoutMs === "number" ? timeoutMs : defaultTimeoutMs;
  const response = await bridgeFetch({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "command",
      editorNumber: targetNumber,
      editorId: targetId,
      action,
      params,
      timeoutMs: commandTimeoutMs,
    }),
  }, commandTimeoutMs + 10000);
  const payload = await response.json().catch(() => null);
  if (!payload?.ok) {
    throw new Error(payload?.error || `Kiln command failed with HTTP ${response.status}`);
  }
  return payload.data;
}

// The requests kiln_wait_for_notes has handed over, and the notes the agent wrote itself (#1191).
const notesSeen = createNotesSeen();

async function callTool(name, args) {
  switch (name) {
    case "kiln_describe_fields":
      return describeFields(tools, args);
    case "kiln_read_guide":
      return readGuideFile(args);
    case "kiln_apply_plan":
      return runPlan(args, {
        callTool,
        listObjects: async (target) => (await bridgeCommand("list_objects", target))?.objects ?? [],
      });
    case "kiln_duplicate_objects":
      return duplicateObjects(args, { bridgeCommand });
    case "kiln_verify_spec": {
      const { checks, overall, expectSingleBody, ...target } = args || {};
      const objects = (await bridgeCommand("list_objects", target))?.objects ?? [];
      return checkSpec(objects, { checks, overall, expectSingleBody });
    }
    case "kiln_list_editors":
      return bridgeGet();
    case "kiln_open_editor":
      return openEditorAndWait({ baseUrl, listEditors: bridgeGet });
    case "kiln_read_scene":
      return bridgeCommand("get_scene", args);
    case "kiln_list_objects":
      return bridgeCommand("list_objects", args);
    case "kiln_select_objects":
      return bridgeCommand("select_objects", args);
    case "kiln_hide_others":
      return bridgeCommand("hide_others", args);
    case "kiln_rename_project":
      return bridgeCommand("rename_project", args);
    case "kiln_delete_objects":
      return bridgeCommand("delete_objects", args);
    case "kiln_move_object":
      return bridgeCommand("move_object", args);
    case "kiln_create_shape":
      return bridgeCommand("create_shape", args);
    case "kiln_import_mesh":
      return bridgeCommand("import_mesh", args, 60000);
    case "kiln_update_object":
      return bridgeCommand("update_object", args);
    case "kiln_align_objects":
      return bridgeCommand("align_objects", args);
    case "kiln_scale_objects":
      return bridgeCommand("scale_objects", args, 30000);
    case "kiln_lay_flat":
      return bridgeCommand("lay_flat", args, 30000);
    case "kiln_place_on_face":
      return bridgeCommand("place_on_face", args, 30000);
    case "kiln_perforate_face":
      return bridgeCommand("perforate_face", args, 60000);
    case "kiln_thread_insert":
      return bridgeCommand("thread_insert", args, 60000);
    case "kiln_magnet_pocket":
      return bridgeCommand("magnet_pocket", args, 120000);
    case "kiln_sweep_sketch":
      return bridgeCommand("sweep_sketch", args, 60000);
    case "kiln_push_face":
      return bridgeCommand("push_face", args, 60000);
    case "kiln_paint":
      return bridgeCommand("paint_object", args, 120000);
    case "kiln_support_rib":
      return bridgeCommand("support_rib", args, 60000);
    case "kiln_stencil_bridges":
      return bridgeCommand("stencil_bridges", args, 120000);
    case "kiln_mate_faces":
      return bridgeCommand("mate_faces", args, 30000);
    case "kiln_open_group":
      return bridgeCommand("open_group", args);
    case "kiln_close_group":
      return bridgeCommand("close_group", args, 45000);
    case "kiln_add_to_group":
      return bridgeCommand("add_to_group", args, 45000);
    case "kiln_take_out_of_group":
      return bridgeCommand("take_out_of_group", args, 45000);
    case "kiln_group_objects":
      return bridgeCommand("group_objects", args, 30000);
    case "kiln_intersect_objects":
      return bridgeCommand("intersect_objects", args, 30000);
    case "kiln_hull_objects":
      return bridgeCommand("hull_objects", args, 30000);
    case "kiln_cookie_cutter":
      return bridgeCommand("cookie_cutter", args, 60000);
    case "kiln_flexi_joints":
      return bridgeCommand("flexi_joints", args, 120000);
    case "kiln_make_lid":
      return bridgeCommand("make_lid", args, 120000);
    case "kiln_make_mold":
      return bridgeCommand("make_mold", args, 120000);
    case "kiln_make_cable_channel":
      return bridgeCommand("make_cable_channel", args, 120000);
    case "kiln_loft_sketches":
      return bridgeCommand("loft_sketches", args, 60000);
    case "kiln_ungroup_objects":
      return bridgeCommand("ungroup_objects", args);
    case "kiln_boolean_cut":
      return bridgeCommand("boolean_cut", args, 45000);
    case "kiln_separate_parts":
      return bridgeCommand("separate_parts", args);
    case "kiln_split_objects":
      return bridgeCommand("split_objects", args, 90000);
    case "kiln_wrap_around_cylinder":
      return bridgeCommand("wrap_around_cylinder", args);
    case "kiln_take_rotation_as_zero":
      return bridgeCommand("take_rotation_as_zero", args);
    case "kiln_texture_surface":
      return bridgeCommand("texture_surface", args, 120000);
    case "kiln_simplify_mesh":
      return bridgeCommand("simplify_mesh", args, 60000);
    case "kiln_make_exact":
      return bridgeCommand("make_exact", args, 260000);
    case "kiln_save_custom_shape":
      return bridgeCommand("save_custom_shape", args, 30000);
    case "kiln_list_custom_shapes":
      return bridgeCommand("list_custom_shapes", args);
    case "kiln_insert_custom_shape":
      return bridgeCommand("insert_custom_shape", args, 30000);
    case "kiln_delete_custom_shape":
      return bridgeCommand("delete_custom_shape", args);
    case "kiln_list_edges":
      return bridgeCommand("list_edges", args, 30000);
    case "kiln_list_faces":
      return bridgeCommand("list_faces", args, 30000);
    case "kiln_delete_faces":
      return bridgeCommand("delete_faces", args, 90000);
    case "kiln_hollow_object":
      return bridgeCommand("hollow_object", args, 90000);
    case "kiln_offset_object":
      return bridgeCommand("offset_object", args, 90000);
    case "kiln_cut_out":
      return bridgeCommand("cut_out", args, 90000);
    case "kiln_punch":
      return bridgeCommand("punch", args, 90000);
    case "kiln_array_objects":
      return bridgeCommand("array_objects", args, 30000);
    case "kiln_apply_edge_treatment":
      return bridgeCommand("apply_edge_treatment", args, 120000);
    case "kiln_inspect_errors":
      return bridgeCommand("inspect_errors", args);
    case "kiln_bundle_objects":
      return bridgeCommand("bundle_objects", args);
    case "kiln_layer_text":
      return bridgeCommand("layer_text", args, 30000);
    case "kiln_text_block":
      return bridgeCommand("text_block", args, 30000);
    case "kiln_clear_history":
      return bridgeCommand("clear_history", args);
    case "kiln_delete_history_steps":
      return bridgeCommand("delete_history_steps", args);
    case "kiln_list_backups":
      return bridgeCommand("list_backups", args);
    case "kiln_open_backup":
      return bridgeCommand("open_backup", args, 60000);
    case "kiln_layer_icon":
      return bridgeCommand("layer_icon", args, 60000);
    case "kiln_reference_image":
      return bridgeCommand("reference_image", await withChatPicture(args), 60000);
    case "kiln_compare_picture":
      return bridgeCommand("compare_picture", args, 60000);
    case "kiln_create_qr_code":
      return bridgeCommand("create_qr_code", args, 60000);
    case "kiln_create_sbc_board":
      return bridgeCommand("create_sbc_board", args, 60000);
    case "kiln_create_fan":
      return bridgeCommand("create_fan", args, 60000);
    case "kiln_measure_section":
      return bridgeCommand("measure_section", args, 30000);
    case "kiln_show_overhangs":
      return bridgeCommand("show_overhangs", args, 30000);
    case "kiln_estimate_print":
      return bridgeCommand("estimate_print", args, 30000);
    case "kiln_check_clearance":
      return bridgeCommand("check_clearance", args, 180000);
    case "kiln_printer_play":
      return bridgeCommand("printer_play", args, 60000);
    case "kiln_check_print":
      return bridgeCommand("check_print", args, 180000);
    case "kiln_check_layers":
      return bridgeCommand("check_layers", args, 180000);
    case "kiln_split_bolt":
      return bridgeCommand("split_bolt", args, 120000);
    case "kiln_add_reference_points":
      return bridgeCommand("add_reference_points", args);
    case "kiln_list_reference_points":
      return bridgeCommand("list_reference_points", args);
    case "kiln_remove_reference_points":
      return bridgeCommand("remove_reference_points", args);
    case "kiln_list_notes":
      return bridgeCommand("list_notes", args);
    case "kiln_wait_for_notes": {
      const { seconds, ...target } = args || {};
      return waitForNotes({ listNotes: () => bridgeCommand("list_notes", { ...target, onlyForAi: true }), seen: notesSeen, timeoutMs: notesWaitMs(seconds) });
    }
    case "kiln_add_note": {
      const data = await bridgeCommand("add_note", args);
      notesSeen.mark(data?.added);
      return data;
    }
    case "kiln_update_note": {
      const data = await bridgeCommand("update_note", args);
      notesSeen.mark(data?.updated);
      return data;
    }
    case "kiln_remove_notes":
      return bridgeCommand("remove_notes", args);
    case "kiln_set_section_view":
      return bridgeCommand("set_section_view", args);
    case "kiln_set_history_view":
      return bridgeCommand("set_history_view", args);
    case "kiln_restore_from_history":
      return bridgeCommand("restore_from_history", args);
    case "kiln_show_workplane":
      return bridgeCommand("show_workplane", args);
    case "kiln_focus_mode":
      return bridgeCommand("focus_mode", args);
    case "kiln_detail_level":
      return bridgeCommand("detail_level", args);
    case "kiln_measurements":
      return bridgeCommand("measurements", args);
    case "kiln_measure_angle":
      return bridgeCommand("measure_angle", args, 30000);
    case "kiln_saved_view":
      return bridgeCommand("saved_view", args);
    case "kiln_build_plates":
      return bridgeCommand("build_plates", args);
    case "kiln_export_section_svg":
      return bridgeCommand("export_section_svg", args);
    case "kiln_sketch_from_section":
      return bridgeCommand("sketch_from_section", args);
    case "kiln_export_drawing":
      return bridgeCommand("export_drawing", args);
    case "kiln_export_mesh": {
      // With a path the file is written here, by this server, and the answer carries no file content.
      const { path: outputPath, ...rest } = args || {};
      const data = await bridgeCommand("export_mesh", rest, 180000);
      if (typeof outputPath !== "string" || !outputPath.trim()) return data;
      const { base64, ...summary } = data;
      const target = resolvePath(outputPath.trim());
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, Buffer.from(base64, "base64"));
      return { ...summary, path: target };
    }
    case "kiln_save_project": {
      // The editor packs the project; this server writes it, so the path is one on this computer (#494).
      const { path: outputPath, overwrite, ...rest } = args || {};
      if (typeof outputPath !== "string" || !outputPath.trim()) throw new Error("path is required");
      let target = resolvePath(outputPath.trim());
      if (!/\.kiln$/i.test(target)) target += ".kiln";
      const exists = await stat(target).then((info) => info.isFile(), () => false);
      if (exists && overwrite !== true) throw new Error(`${target} already exists; pass overwrite: true to replace it`);
      const data = await bridgeCommand("save_project", rest, 180000);
      const { base64, ...summary } = data;
      await mkdir(dirname(target), { recursive: true });
      const temporary = `${target}.${process.pid}.tmp`;
      try {
        await writeFile(temporary, Buffer.from(base64, "base64"));
        await rename(temporary, target);
      } catch (error) {
        await rm(temporary, { force: true }).catch(() => undefined);
        throw new Error(`Could not write ${target}: ${error instanceof Error ? error.message : String(error)}`);
      }
      return { ...summary, path: target, overwritten: exists };
    }
    case "kiln_open_project": {
      // The counterpart of save_project: this server reads the file, so the path is one on this computer, and the
      // AI never carries the file's content. Only project files are read.
      const { path: inputPath, ...rest } = args || {};
      if (typeof inputPath !== "string" || !inputPath.trim()) throw new Error("path is required");
      const source = resolvePath(inputPath.trim());
      if (!/\.(kiln|skf)$/i.test(source)) throw new Error("path must name a Kiln project (.kiln); other files go through kiln_import_file");
      const bytes = await readFile(source).catch((error) => {
        throw new Error(`Could not read ${source}: ${error instanceof Error ? error.message : String(error)}`);
      });
      const data = await bridgeCommand("open_project", { ...rest, fileName: basename(source), base64: bytes.toString("base64") }, 180000);
      return { ...data, path: source };
    }
    case "kiln_list_attachments":
      return bridgeCommand("list_attachments", args);
    case "kiln_get_attachment":
      return bridgeCommand("get_attachment", args, 30000);
    case "kiln_add_attachment":
      return bridgeCommand("add_attachment", args, 30000);
    case "kiln_rename_attachment":
      return bridgeCommand("rename_attachment", args);
    case "kiln_remove_attachment":
      return bridgeCommand("remove_attachment", args);
    case "kiln_import_file":
      return bridgeCommand("import_file", args);
    case "kiln_add_font":
      return bridgeCommand("add_font", args, 60000);
    case "kiln_list_fonts":
      return bridgeCommand("list_fonts", args);
    case "kiln_set_workplane":
      return bridgeCommand("set_workplane", args);
    case "kiln_capture_image":
      return bridgeCommand("capture_image", args, 30000);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function textContent(value) {
  return {
    type: "text",
    text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
  };
}

function toolResult(value) {
  if (value?.dataUrl?.startsWith?.("data:image/png;base64,")) {
    return {
      content: [
        textContent(value.face !== undefined ? { face: value.face, bytesApprox: value.bytesApprox } : Object.fromEntries(Object.entries(value).filter(([key]) => key !== "dataUrl"))),
        {
          type: "image",
          data: value.dataUrl.slice("data:image/png;base64,".length),
          mimeType: "image/png",
        },
      ],
    };
  }
  return { content: [textContent(value)] };
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleMessage(message) {
  if (!message || typeof message !== "object") return;
  const { id, method, params } = message;
  // A message without an id is a notification; JSON-RPC forbids answering it.
  if (id === undefined || id === null) return;
  try {
    if (method === "initialize") {
      sendResult(id, {
        protocolVersion: params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "kiln-mcp", version: "0.1.0" },
      });
      return;
    }
    if (method === "ping") {
      sendResult(id, {});
      return;
    }
    if (method === "tools/list") {
      sendResult(id, { tools: listedTools });
      return;
    }
    if (method === "tools/call") {
      const name = params?.name;
      if (typeof name !== "string") {
        sendError(id, -32602, "Expected tool name");
        return;
      }
      const result = await callTool(name, params?.arguments || {});
      sendResult(id, toolResult(result));
      return;
    }
    if (method === "resources/list") {
      sendResult(id, { resources: [] });
      return;
    }
    sendError(id, -32601, `Unknown method: ${method}`);
  } catch (error) {
    if (method === "tools/call") {
      sendResult(id, { isError: true, content: [textContent(error instanceof Error ? error.message : String(error))] });
      return;
    }
    sendError(id, -32000, error instanceof Error ? error.message : String(error));
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split(/\r?\n/);
  buffer = lines.pop() || "";
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      void handleMessage(JSON.parse(trimmed));
    } catch (error) {
      sendError(null, -32700, error instanceof Error ? error.message : String(error));
    }
  });
});
