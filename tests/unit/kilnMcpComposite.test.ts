import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { checkSpec, compositeTools, duplicateObjects, idsInResult, resolveReferences, runPlan } from "../../scripts/kiln-mcp-composite.mjs";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { guideParagraphs, guideTool, readGuide } from "../../scripts/kiln-mcp-guide.mjs";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { compactTools, FULL_DESCRIPTION_TOOLS } from "../../scripts/kiln-mcp-compact.mjs";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { tools } from "../../scripts/kiln-mcp-tools.mjs";

type Obj = { id: string; name?: string; kind: string; hole?: boolean; hidden?: boolean; position: { x: number; z: number; elevation: number }; dimensions: { width: number; depth: number; height: number }; rotation?: { x: number; y: number; z: number } };

const shape = (id: string, x: number, z: number, elevation: number, width: number, depth: number, height: number, extra: Partial<Obj> = {}): Obj => ({
  id, kind: "box", position: { x, z, elevation }, dimensions: { width, depth, height }, rotation: { x: 0, y: 0, z: 0 }, ...extra,
});

describe("kiln_verify_spec", () => {
  const base = shape("a", 0, 0, 0, 40, 20, 5, { name: "Base" });
  const post = shape("b", 0, 0, 5, 10, 10, 15, { name: "Post" });

  it("passes numbers within tolerance and gives the overall size", () => {
    const answer = checkSpec([base, post], { checks: [{ name: "base", width: 40.1, height: 5 }, { id: "b", elevation: 5 }], overall: { width: 40, depth: 20, height: 20 } });
    expect(answer.ok).toBe(true);
    expect(answer.overall).toEqual({ width: 40, depth: 20, height: 20 });
    expect(answer.warnings).toEqual([]);
  });

  it("fails with the actual value and finds missing objects", () => {
    const answer = checkSpec([base], { checks: [{ id: "a", width: 50 }, { id: "nope" }] });
    expect(answer.ok).toBe(false);
    expect(answer.failed).toBe(2);
    expect(answer.checks[0].problems[0]).toBe("width is 40, expected 50");
    expect(answer.checks[1].problems[0]).toMatch(/not found/);
  });

  it("warns about lone holes, floating and separate bodies", () => {
    const hole = shape("h", 0, 0, -1, 3, 3, 10, { hole: true });
    const floating = shape("f", 100, 0, 8, 5, 5, 5);
    const answer = checkSpec([base, hole, floating], { expectSingleBody: true });
    expect(answer.warnings.some((w: string) => /cuts nothing/.test(w))).toBe(true);
    expect(answer.warnings.some((w: string) => /floats 8 mm/.test(w))).toBe(true);
    expect(answer.warnings.some((w: string) => /touches no other body/.test(w))).toBe(true);
    expect(answer.warnings.some((w: string) => /2 separate solids/.test(w))).toBe(true);
  });

  it("does not call a body resting on another one floating", () => {
    expect(checkSpec([base, post]).warnings).toEqual([]);
  });
});

describe("kiln_apply_plan", () => {
  function fakeEditor() {
    const objects: Obj[] = [];
    let next = 1;
    const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
    return {
      calls,
      listObjects: async () => objects.map((o) => ({ ...o })),
      callTool: async (name: string, args: Record<string, unknown>) => {
        calls.push({ name, args });
        if (name === "kiln_fail") throw new Error("boom");
        if (name === "kiln_create_shape") {
          const made = shape(`s${next++}`, Number(args.x) || 0, 0, 0, Number(args.width) || 10, 10, 10);
          objects.push(made);
          return { object: made };
        }
        if (name === "kiln_group_objects") {
          const ids = args.ids as string[];
          for (const id of ids) objects.splice(objects.findIndex((o) => o.id === id), 1);
          const group = shape(`g${next++}`, 0, 0, 0, 20, 10, 10);
          objects.push(group);
          return { group };
        }
        return {};
      },
    };
  }

  it("runs steps in order and passes ids by name", async () => {
    const editor = fakeEditor();
    const answer = await runPlan({
      editorNumber: 12345,
      steps: [
        { tool: "kiln_create_shape", args: { kind: "box", width: 20 }, as: "base" },
        { tool: "mcp__kiln__kiln_create_shape", args: { kind: "cylinder", hole: true }, as: "hole" },
        { tool: "kiln_group_objects", args: { ids: ["$base", "$hole.ids"] }, as: "part" },
      ],
    }, editor);
    expect(answer.ok).toBe(true);
    expect(editor.calls[2].args).toEqual({ ids: ["s1", "s2"], editorNumber: 12345 });
    expect(answer.steps[2].ids).toEqual(["g3"]);
    expect(answer.steps[0].objects[0].dimensions.width).toBe(20);
  });

  it("stops at the first failure and refuses blocked tools", async () => {
    const editor = fakeEditor();
    const answer = await runPlan({ steps: [{ tool: "kiln_create_shape", args: {} }, { tool: "kiln_fail" }, { tool: "kiln_create_shape" }] }, editor);
    expect(answer.ok).toBe(false);
    expect(answer.completed).toBe(1);
    expect(answer.steps[1].error).toBe("boom");
    expect(editor.calls).toHaveLength(2);
    const blocked = await runPlan({ steps: [{ tool: "kiln_save_project", args: {} }] }, fakeEditor());
    expect(blocked.steps[0].error).toMatch(/cannot run inside a plan/);
  });

  it("names unknown references", () => {
    expect(() => resolveReferences({ id: "$missing" }, new Map())).toThrow(/names no earlier step/);
    expect(resolveReferences({ ids: ["x", "$a.ids"] }, new Map([["a", ["p", "q"]]]))).toEqual({ ids: ["x", "p", "q"] });
    expect([...idsInResult({ object: { id: "o1" }, createdIds: ["o2"] })].sort()).toEqual(["o1", "o2"]);
  });
});

describe("kiln_duplicate_objects", () => {
  it("copies with the array tool and returns the new ids", async () => {
    const objects: Obj[] = [shape("a", 0, 0, 0, 30, 10, 10)];
    const commands: Array<{ action: string; args: Record<string, unknown> }> = [];
    const bridgeCommand = async (action: string, args: Record<string, unknown>) => {
      commands.push({ action, args });
      if (action === "list_objects") return { objects: objects.map((o) => ({ ...o })) };
      if (action === "array_objects") objects.push(shape("a2", 35, 0, 0, 30, 10, 10));
      return {};
    };
    const answer = await duplicateObjects({ ids: ["a"] }, { bridgeCommand });
    expect(answer.ids).toEqual(["a2"]);
    expect(commands[1].args).toMatchObject({ mode: "row", count: 2, spacingX: 35, spacingY: 0, spacingZ: 0 });
    await expect(duplicateObjects({ ids: ["zz"] }, { bridgeCommand })).rejects.toThrow(/No object/);
  });
});

describe("kiln_read_guide", () => {
  const skill = readFileSync(join(__dirname, "..", "..", ".claude", "skills", "kiln-mcp-skill", "SKILL.md"), "utf8");

  it("finds paragraphs of the real skill and stays under the limit", () => {
    const answer = readGuide(skill, { query: "fillet edges", maxChars: 3000 });
    expect(answer.matches.length).toBeGreaterThan(0);
    expect(answer.matches.map((m: { text: string }) => m.text).join("").length).toBeLessThanOrEqual(3000);
    expect(answer.matches.some((m: { text: string }) => /fillet/i.test(m.text))).toBe(true);
  });

  it("lists and reads sections", () => {
    expect(readGuide(skill, { section: "list" }).sections).toContain("Hollowing");
    expect(readGuide(skill, { section: "hollowing" }).text.length).toBeGreaterThan(100);
    expect(guideParagraphs("# A\n\nOne.\n\n```\ncode\n\nmore\n```\n").map((p: { section: string }) => p.section)).toEqual(["A", "A"]);
  });
});

describe("the new tools in the tool list", () => {
  it("have unique names and full descriptions in compact mode", () => {
    const all = [...tools, ...compositeTools, guideTool] as Array<{ name: string; inputSchema: unknown }>;
    expect(new Set(all.map((t) => t.name)).size).toBe(all.length);
    const compact = compactTools(all) as Array<{ name: string; inputSchema: unknown }>;
    for (const name of ["kiln_verify_spec", "kiln_apply_plan", "kiln_read_guide"]) {
      expect(FULL_DESCRIPTION_TOOLS.has(name)).toBe(true);
      expect(compact.find((t) => t.name === name)!.inputSchema).toEqual(all.find((t) => t.name === name)!.inputSchema);
    }
  });
});
