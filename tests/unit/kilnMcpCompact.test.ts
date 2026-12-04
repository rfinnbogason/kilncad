import { describe, expect, it } from "vitest";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { tools } from "../../scripts/kiln-mcp-tools.mjs";
// @ts-expect-error - the bridge is plain JavaScript without types.
import { compactTools, describeFields, shortDescription } from "../../scripts/kiln-mcp-compact.mjs";

type Schema = { type?: string; enum?: unknown[]; description?: string; properties?: Record<string, Schema>; items?: Schema };
type Tool = { name: string; description: string; inputSchema: Schema };

const full = tools as Tool[];
const compact = compactTools(full) as Tool[];
const byName = (list: Tool[], name: string) => list.find((tool) => tool.name === name)!;

/* Compact mode (KILN_MCP_COMPACT=1, used by the in-editor Claude chat) shortens
 * what a client reads, never what it can do. */
describe("compact MCP tool list", () => {
  it("keeps every tool, field, type and enum", () => {
    for (const tool of full) {
      const small = byName(compact, tool.name);
      expect(small.description).toBe(tool.description);
      const fields = tool.inputSchema.properties ?? {};
      expect(Object.keys(small.inputSchema.properties ?? {})).toEqual(Object.keys(fields));
      for (const [name, field] of Object.entries(fields)) {
        const kept = small.inputSchema.properties![name];
        expect(kept.type).toEqual(field.type);
        expect(kept.enum).toEqual(field.enum);
      }
    }
    expect(compact.map((tool) => tool.name)).toContain("kiln_describe_fields");
  });

  it("makes the two largest tools far smaller", () => {
    for (const name of ["kiln_create_shape", "kiln_update_object"]) {
      expect(JSON.stringify(byName(compact, name)).length).toBeLessThan(JSON.stringify(byName(full, name)).length * 0.4);
    }
  });

  it("cuts a field to its kind or first sentence and gives the full text on request", () => {
    const fields = byName(compact, "kiln_create_shape").inputSchema.properties!;
    expect(fields.threadSize.description).toBe("Thread only.");
    expect(shortDescription("Short. And more.")).toBe("Short. And more.");
    const answer = describeFields(full, { tool: "mcp__kiln__kiln_create_shape", fields: ["threadSize", "nothing"] });
    expect(answer.fields.threadSize).toBe(byName(full, "kiln_create_shape").inputSchema.properties!.threadSize.description);
    expect(answer.unknownFields).toEqual(["nothing"]);
    expect(() => describeFields(full, { tool: "kiln_nope", fields: [] })).toThrow(/Unknown tool/);
  });
});
