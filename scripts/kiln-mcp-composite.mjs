// Tools built on top of the editor's own commands, for AI clients that design parts.
//
// An agent builds better parts when it can (1) send a whole feature plan in one call instead
// of one round trip per shape, (2) copy a part the way Ctrl+D does in Tinkercad, and
// (3) check the result against the numbers it was asked for instead of judging a picture.
// Research on AI CAD (CADTests 2026, CADCodeVerify 2025) found numeric checks fed back to the
// model beat rendered views by a wide margin, so kiln_verify_spec answers in numbers.
//
// Everything here runs in the MCP server and talks to the editor through the same commands
// the other tools use, so the editor itself needs no change.

import { editorTargetSchema } from "./kiln-mcp-tools.mjs";

const MAX_PLAN_STEPS = 40;
const DEFAULT_TOLERANCE = 0.2;

// Tools a plan may not call: they wait, open files or windows, or run other plans.
const PLAN_BLOCKED = new Set([
  "kiln_apply_plan",
  "kiln_wait_for_notes",
  "kiln_open_editor",
  "kiln_open_project",
  "kiln_save_project",
  "kiln_export_mesh",
  "kiln_import_file",
]);

const tolerance = { type: "number", exclusiveMinimum: 0, description: `Allowed difference in mm, default ${DEFAULT_TOLERANCE}.` };

export const compositeTools = [
  {
    name: "kiln_apply_plan",
    description:
      "Run several Kiln tool calls in one step, in order: a whole feature plan (base, walls, holes, group, fillet) without a round trip per shape. Each step is { tool, args, as }. `as` names the step; a later step's args can use \"$name\" for the id of the object that step made or changed, and \"$name.ids\" for all its ids (in an ids array it is spread). The plan stops at the first failed step and returns what each step did: its new object ids and their position and dimensions. Up to 40 steps; it cannot save, export, open or import files, wait for notes, or run another plan. editorNumber given here goes to every step.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["steps"],
      properties: {
        ...editorTargetSchema.properties,
        steps: {
          type: "array",
          maxItems: MAX_PLAN_STEPS,
          items: {
            type: "object",
            required: ["tool"],
            properties: {
              tool: { type: "string", description: "A Kiln tool name, for example kiln_create_shape (the mcp__kiln__ prefix is fine too)." },
              args: { type: "object", description: "The tool's arguments, as for a direct call." },
              as: { type: "string", description: "A name for this step's result, used later as \"$name\"." },
            },
          },
        },
      },
    },
  },
  {
    name: "kiln_duplicate_objects",
    description:
      "Copy objects, like Ctrl+D in Tinkercad or Alt-drag here: each copy lands offset from its original by offsetX (right), offsetY (towards the back) and offsetZ (up) in mm, the same axes as kiln_array_objects; left out, offsetX is the widest object's width plus 5 mm. Holes stay holes. copies makes several, each offset once more. Returns the new ids with their position and dimensions.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["ids"],
      properties: {
        ...editorTargetSchema.properties,
        ids: { type: "array", items: { type: "string" }, description: "Objects to copy, from kiln_list_objects." },
        offsetX: { type: "number", description: "Millimetres to the right per copy (negative: to the left)." },
        offsetY: { type: "number", description: "Millimetres towards the back per copy (negative: to the front)." },
        offsetZ: { type: "number", description: "Millimetres up per copy." },
        copies: { type: "number", minimum: 1, maximum: 99, description: "How many copies, default 1." },
      },
    },
  },
  {
    name: "kiln_verify_spec",
    description:
      "Check the design against the numbers it must meet and get a pass or fail for each, with the actual values - use it after building, before telling the user a part is done, instead of judging only from a picture. checks: one per object, found by id or by name: the expected width, depth, height (mm), x, z, elevation, and hole true/false; each passes within tolerance. overall: the expected size of the whole printable design (all visible solids together). The answer also warns about holes left ungrouped (they cut nothing), solids floating above the plate, and bodies that do not touch any other. Positions are as kiln_list_objects reports them; the overall size ignores rotation, and objects that are turned are listed under approximate.",
    inputSchema: {
      ...editorTargetSchema,
      properties: {
        ...editorTargetSchema.properties,
        checks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string", description: "The object's name when no id is given (case does not matter)." },
              width: { type: "number" },
              depth: { type: "number" },
              height: { type: "number" },
              x: { type: "number" },
              z: { type: "number" },
              elevation: { type: "number" },
              hole: { type: "boolean" },
              tolerance,
            },
          },
        },
        overall: {
          type: "object",
          properties: { width: { type: "number" }, depth: { type: "number" }, height: { type: "number" }, tolerance },
          description: "Expected size of the whole design in mm (x by z by height).",
        },
        expectSingleBody: { type: "boolean", description: "true when the design must end as one printable body: warns when more than one solid is left." },
      },
    },
  },
];

export const compositeToolNames = new Set(compositeTools.map((tool) => tool.name));

/* ---------- reading object summaries ---------- */

function box(object) {
  const p = object?.position ?? {};
  const d = object?.dimensions ?? {};
  const width = Number(d.width) || 0;
  const depth = Number(d.depth) || 0;
  const height = Number(d.height) || 0;
  const x = Number(p.x) || 0;
  const z = Number(p.z) || 0;
  const bottom = Number(p.elevation) || 0;
  return { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, bottom, top: bottom + height };
}

function isTurned(object) {
  const r = object?.rotation ?? {};
  const turned = (value) => Math.abs(((Number(value) || 0) % 90)) > 0.01;
  return turned(r.x) || turned(r.y) || turned(r.z);
}

function round(value) {
  return Math.round(value * 100) / 100;
}

/** A short form of an object summary, so plan answers stay small. */
export function briefObject(object) {
  if (!object || typeof object !== "object") return object;
  return {
    id: object.id,
    ...(object.name ? { name: object.name } : {}),
    kind: object.kind,
    ...(object.hole ? { hole: true } : {}),
    position: object.position,
    dimensions: object.dimensions && {
      width: object.dimensions.width,
      depth: object.dimensions.depth,
      height: object.dimensions.height,
    },
  };
}

/** Every id an answer mentions, in order, without repeats. */
export function idsInResult(result) {
  const found = [];
  const add = (value) => {
    if (typeof value === "string" && value && !found.includes(value)) found.push(value);
  };
  const visit = (value, depth) => {
    if (!value || typeof value !== "object" || depth > 3) return;
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }
    add(value.id);
    for (const key of ["createdIds", "newIds", "ids", "addedIds", "resultIds"]) {
      if (Array.isArray(value[key])) value[key].forEach(add);
    }
    for (const key of ["object", "shape", "group", "created", "objects", "shapes", "result"]) {
      if (key in value) visit(value[key], depth + 1);
    }
  };
  visit(result, 0);
  return found;
}

/* ---------- kiln_verify_spec ---------- */

const CHECKED_FIELDS = [
  ["width", (o) => o.dimensions?.width],
  ["depth", (o) => o.dimensions?.depth],
  ["height", (o) => o.dimensions?.height],
  ["x", (o) => o.position?.x],
  ["z", (o) => o.position?.z],
  ["elevation", (o) => o.position?.elevation ?? 0],
];

/** Pure: compares object summaries from list_objects with the expected numbers. */
export function checkSpec(objects, args = {}) {
  const list = Array.isArray(objects) ? objects : [];
  const results = [];
  let failed = 0;

  for (const check of Array.isArray(args.checks) ? args.checks : []) {
    const label = check.id ?? check.name ?? "(no id or name)";
    const object = check.id
      ? list.find((candidate) => candidate.id === check.id)
      : typeof check.name === "string"
        ? list.find((candidate) => typeof candidate.name === "string" && candidate.name.toLowerCase() === check.name.toLowerCase())
        : undefined;
    if (!object) {
      failed += 1;
      results.push({ object: label, ok: false, problems: ["not found among the top-level objects"] });
      continue;
    }
    const allowed = typeof check.tolerance === "number" ? check.tolerance : DEFAULT_TOLERANCE;
    const problems = [];
    for (const [field, read] of CHECKED_FIELDS) {
      if (typeof check[field] !== "number") continue;
      const actual = Number(read(object));
      if (!Number.isFinite(actual) || Math.abs(actual - check[field]) > allowed) {
        problems.push(`${field} is ${Number.isFinite(actual) ? round(actual) : "unknown"}, expected ${check[field]}`);
      }
    }
    if (typeof check.hole === "boolean" && Boolean(object.hole) !== check.hole) {
      problems.push(check.hole ? "is a solid, expected a hole" : "is a hole, expected a solid");
    }
    if (problems.length) failed += 1;
    results.push({ object: label, id: object.id, ok: problems.length === 0, ...(problems.length ? { problems } : {}) });
  }

  const visible = list.filter((object) => !object.hidden);
  const solids = visible.filter((object) => !object.hole);
  const warnings = [];
  const approximate = solids.filter(isTurned).map((object) => object.id);

  for (const object of visible.filter((candidate) => candidate.hole)) {
    warnings.push(`${object.name || object.id} is a hole on its own and cuts nothing: group it with the body it should cut`);
  }
  const boxes = solids.map((object) => ({ object, box: box(object) }));
  for (const { object, box: b } of boxes) {
    if (b.bottom > 0.05) {
      const resting = boxes.some(({ object: other, box: o }) =>
        other !== object && Math.abs(o.top - b.bottom) <= 0.05 && o.minX < b.maxX && o.maxX > b.minX && o.minZ < b.maxZ && o.maxZ > b.minZ);
      if (!resting) warnings.push(`${object.name || object.id} floats ${round(b.bottom)} mm above the plate with nothing under it`);
    }
  }
  if (boxes.length > 1) {
    for (const { object, box: b } of boxes) {
      const touches = boxes.some(({ object: other, box: o }) =>
        other !== object && o.minX <= b.maxX + 0.05 && o.maxX >= b.minX - 0.05 && o.minZ <= b.maxZ + 0.05 && o.maxZ >= b.minZ - 0.05 && o.bottom <= b.top + 0.05 && o.top >= b.bottom - 0.05);
      if (!touches) warnings.push(`${object.name || object.id} touches no other body: it prints as a separate part`);
    }
  }
  if (args.expectSingleBody && solids.length > 1) {
    warnings.push(`${solids.length} separate solids are left; group them into one body`);
  }

  let overall;
  if (boxes.length) {
    const all = boxes.map(({ box: b }) => b).reduce((acc, b) => ({
      minX: Math.min(acc.minX, b.minX), maxX: Math.max(acc.maxX, b.maxX),
      minZ: Math.min(acc.minZ, b.minZ), maxZ: Math.max(acc.maxZ, b.maxZ),
      bottom: Math.min(acc.bottom, b.bottom), top: Math.max(acc.top, b.top),
    }));
    overall = { width: round(all.maxX - all.minX), depth: round(all.maxZ - all.minZ), height: round(all.top - all.bottom) };
  }
  let overallResult;
  if (args.overall && typeof args.overall === "object") {
    const allowed = typeof args.overall.tolerance === "number" ? args.overall.tolerance : DEFAULT_TOLERANCE;
    const problems = [];
    for (const field of ["width", "depth", "height"]) {
      if (typeof args.overall[field] !== "number") continue;
      const actual = overall?.[field];
      if (actual === undefined || Math.abs(actual - args.overall[field]) > allowed) {
        problems.push(`${field} is ${actual ?? "unknown"}, expected ${args.overall[field]}`);
      }
    }
    if (problems.length) failed += 1;
    overallResult = { ok: problems.length === 0, ...(problems.length ? { problems } : {}) };
  }

  return {
    ok: failed === 0,
    failed,
    checks: results,
    ...(overallResult ? { overallCheck: overallResult } : {}),
    overall: overall ?? null,
    solids: solids.length,
    warnings,
    ...(approximate.length ? { approximate } : {}),
  };
}

/* ---------- kiln_apply_plan ---------- */

function toolName(name) {
  return typeof name === "string" ? name.trim().replace(/^mcp__kiln__/, "") : "";
}

/** Replaces "$name" and "$name.ids" with ids from earlier steps. */
export function resolveReferences(value, named) {
  if (typeof value === "string") {
    const match = value.match(/^\$([A-Za-z_][\w-]*)(\.ids)?$/);
    if (!match) return value;
    const ids = named.get(match[1]);
    if (!ids) throw new Error(`"${value}" names no earlier step`);
    if (match[2]) return ids;
    if (!ids.length) throw new Error(`step "${match[1]}" made no object, so "${value}" has no id`);
    return ids[0];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      const resolved = resolveReferences(item, named);
      return typeof item === "string" && /\.ids$/.test(item) && Array.isArray(resolved) ? resolved : [resolved];
    });
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveReferences(item, named)]));
  }
  return value;
}

/**
 * Runs the steps through `callTool(name, args)` and `listObjects(target)`.
 * New object ids come from comparing the object list before and after a step, so every
 * tool works, whatever its answer looks like.
 */
export async function runPlan(args, { callTool, listObjects }) {
  const steps = Array.isArray(args?.steps) ? args.steps : [];
  if (!steps.length) throw new Error("steps must list at least one { tool, args }");
  if (steps.length > MAX_PLAN_STEPS) throw new Error(`A plan has at most ${MAX_PLAN_STEPS} steps; split it`);
  const target = {};
  if (typeof args.editorNumber === "number") target.editorNumber = args.editorNumber;
  if (typeof args.editorId === "string") target.editorId = args.editorId;

  const named = new Map();
  const done = [];
  let before = await listObjects(target);
  for (const [index, step] of steps.entries()) {
    const name = toolName(step?.tool);
    const label = { step: index + 1, tool: name, ...(step?.as ? { as: step.as } : {}) };
    try {
      if (!name.startsWith("kiln_")) throw new Error(`"${step?.tool}" is not a Kiln tool`);
      if (PLAN_BLOCKED.has(name)) throw new Error(`${name} cannot run inside a plan; call it on its own`);
      const stepArgs = { ...resolveReferences(step.args ?? {}, named), ...target };
      const result = await callTool(name, stepArgs);
      const after = await listObjects(target);
      const known = new Set(before.map((object) => object.id));
      const created = after.filter((object) => !known.has(object.id));
      const mentioned = idsInResult(result).filter((id) => after.some((object) => object.id === id));
      const ids = created.length ? created.map((object) => object.id) : mentioned;
      if (step.as) named.set(step.as, ids);
      const objects = after.filter((object) => ids.includes(object.id)).map(briefObject);
      const warning = result && typeof result === "object" && typeof result.warning === "string" ? result.warning : undefined;
      done.push({ ...label, ok: true, ...(ids.length ? { ids } : {}), ...(objects.length ? { objects } : {}), ...(warning ? { warning } : {}) });
      before = after;
    } catch (error) {
      done.push({ ...label, ok: false, error: error instanceof Error ? error.message : String(error) });
      return { ok: false, completed: index, of: steps.length, steps: done, hint: "Fix the failed step and run the rest as a new plan; the steps before it are kept." };
    }
  }
  return { ok: true, completed: steps.length, steps: done, objects: before.length };
}

/* ---------- kiln_duplicate_objects ---------- */

export async function duplicateObjects(args, { bridgeCommand }) {
  const { editorNumber, editorId, ids, offsetX, offsetY, offsetZ, copies } = args || {};
  const target = { ...(typeof editorNumber === "number" ? { editorNumber } : {}), ...(typeof editorId === "string" ? { editorId } : {}) };
  if (!Array.isArray(ids) || !ids.length) throw new Error("ids must name at least one object");
  const count = Math.max(1, Math.min(99, Math.round(Number(copies) || 1)));
  const listed = (await bridgeCommand("list_objects", target))?.objects ?? [];
  const missing = ids.filter((id) => !listed.some((object) => object.id === id));
  if (missing.length) throw new Error(`No object with the id ${missing.join(", ")}`);
  const given = [offsetX, offsetY, offsetZ].some((value) => typeof value === "number" && value !== 0);
  const widest = Math.max(...listed.filter((object) => ids.includes(object.id)).map((object) => Number(object.dimensions?.width) || 0));
  const spacing = given
    ? { spacingX: Number(offsetX) || 0, spacingY: Number(offsetY) || 0, spacingZ: Number(offsetZ) || 0 }
    : { spacingX: round(widest + 5), spacingY: 0, spacingZ: 0 };
  await bridgeCommand("array_objects", { ...target, ids, mode: "row", count: count + 1, ...spacing }, 30000);
  const after = (await bridgeCommand("list_objects", target))?.objects ?? [];
  const known = new Set(listed.map((object) => object.id));
  const created = after.filter((object) => !known.has(object.id));
  return { ids: created.map((object) => object.id), objects: created.map(briefObject), offset: spacing };
}
