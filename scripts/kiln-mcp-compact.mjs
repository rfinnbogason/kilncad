// Compact tool definitions for clients that pay for every token they read, like the
// in-editor Claude chat. The full definitions are about 160K tokens; kiln_create_shape
// and kiln_update_object alone are about 28K each, almost all of it field
// descriptions. Compact mode keeps every tool, field, type and enum but cuts each field
// description to its first sentence, and adds kiln_describe_fields so the full text
// of the fields a call actually needs can be read when it matters.
//
// Switched on with KILN_MCP_COMPACT=1 in the MCP server's environment.

const MAX_FIELD_DESCRIPTION = 160;

export const describeFieldsTool = {
  name: "kiln_describe_fields",
  description:
    "Full descriptions of fields of another Kiln tool. Field descriptions are shortened in this tool list; call this before using a field whose short text is not enough (a thread size, a Gridfinity option, a vase, a hinge). Returns { tool, fields: { name: full description } } and unknownFields.",
  inputSchema: {
    type: "object",
    properties: {
      tool: { type: "string", description: "The tool's name, for example kiln_create_shape." },
      fields: {
        type: "array",
        items: { type: "string" },
        description: "Field names as the tool lists them. Nested fields as parent.child, for example section.kind.",
      },
    },
    required: ["tool", "fields"],
  },
};

/** The first sentence, at most MAX_FIELD_DESCRIPTION characters. */
export function shortDescription(text) {
  if (typeof text !== "string" || text.length <= MAX_FIELD_DESCRIPTION) return text;
  const first = text.split(/(?<=[.;:])\s+(?=[A-Z`(])/)[0];
  if (first.length <= MAX_FIELD_DESCRIPTION) return first;
  const cut = first.slice(0, MAX_FIELD_DESCRIPTION);
  const space = cut.lastIndexOf(" ");
  return `${space > 80 ? cut.slice(0, space) : cut}...`;
}

// Most fields of kiln_create_shape and kiln_update_object belong to one kind
// of shape and say so first: "Thread only: ...", "Gridfinity bin only: ...".
const KIND_ONLY = /^([A-Z][\w ,()-]{0,48}? only)[:,.;]/;

/** `mode` "short" keeps first sentences, "none" drops descriptions (inside a kind-only field). */
function compactSchema(schema, mode = "short") {
  if (!schema || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) return schema.map((item) => compactSchema(item, mode));
  const copy = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "description") {
      if (mode === "short") copy.description = shortDescription(value);
    } else if (key === "enum" || key === "const" || key === "default" || key === "required") copy[key] = value;
    else if (key === "properties") {
      copy.properties = Object.fromEntries(Object.entries(value).map(([name, field]) => [name, compactField(field, mode)]));
    } else copy[key] = typeof value === "object" ? compactSchema(value, mode) : value;
  }
  return copy;
}

/** A field for one kind of shape is reduced to "Thread only." and its structure. */
function compactField(field, mode) {
  const kindOnly = mode === "short" && typeof field?.description === "string" ? field.description.match(KIND_ONLY) : null;
  if (!kindOnly) return compactSchema(field, mode);
  return { ...compactSchema(field, "none"), description: `${kindOnly[1]}.` };
}

// The tools nearly every design uses keep their full field descriptions: Anthropic's tool
// guidance calls descriptions the biggest factor in how well a model uses a tool, and these
// are small. create_shape and update_object stay short (about 28K tokens each in full).
export const FULL_DESCRIPTION_TOOLS = new Set([
  "kiln_list_objects",
  "kiln_group_objects",
  "kiln_boolean_cut",
  "kiln_align_objects",
  "kiln_array_objects",
  "kiln_apply_edge_treatment",
  "kiln_hollow_object",
  "kiln_capture_image",
  "kiln_inspect_errors",
  "kiln_apply_plan",
  "kiln_duplicate_objects",
  "kiln_verify_spec",
  "kiln_read_guide",
]);

/** Every tool with short field descriptions (except the core ones), plus kiln_describe_fields. */
export function compactTools(tools, keepFull = FULL_DESCRIPTION_TOOLS) {
  return [
    ...tools.map((tool) => (keepFull.has(tool.name) ? tool : { ...tool, inputSchema: compactSchema(tool.inputSchema) })),
    describeFieldsTool,
  ];
}

function fieldSchema(schema, path) {
  let current = schema;
  for (const part of path.split(".")) {
    const holder = current?.properties ? current : current?.items?.properties ? current.items : null;
    current = holder?.properties?.[part];
    if (!current) return null;
  }
  return current;
}

/** The answer of kiln_describe_fields, from the full definitions. */
export function describeFields(tools, args) {
  const name = typeof args?.tool === "string" ? args.tool.replace(/^mcp__kiln__/, "") : "";
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`Unknown tool: ${name || "(none)"}`);
  const requested = Array.isArray(args?.fields) ? args.fields.filter((field) => typeof field === "string") : [];
  const fields = {};
  const unknownFields = [];
  for (const field of requested.slice(0, 40)) {
    const schema = fieldSchema(tool.inputSchema, field);
    if (schema) fields[field] = schema.description ?? "(no description)";
    else unknownFields.push(field);
  }
  return { tool: name, fields, unknownFields };
}
