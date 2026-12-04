// kiln_read_guide: the Kiln MCP skill, a piece at a time.
//
// The skill (.claude/skills/kiln-mcp-skill/SKILL.md) is about 45K tokens - too much to
// send with every chat message, but the know-how in it is what made Claude build good parts
// when it read the whole file. This tool hands out only the paragraphs that match a query,
// so a client with a short system prompt can still look up how a feature works.

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", ".claude", "skills", "kiln-mcp-skill", "SKILL.md");
const DEFAULT_MAX_CHARS = 6000;
const LIMIT_MAX_CHARS = 20000;

const STOP_WORDS = new Set(["a", "an", "the", "to", "of", "in", "on", "and", "or", "for", "with", "how", "do", "i", "is", "it", "what", "make", "use"]);

export const guideTool = {
  name: "kiln_read_guide",
  description:
    "Look up how to do something with the Kiln tools in the full Kiln guide (the MCP skill): give query words, such as \"fillet top edges\", \"thread insert\", \"hollow wall\", \"lid snap fit\", \"section view\" or \"workplane on face\", and get the matching paragraphs with their section names. Use it before a feature you have not used in this chat, or when a tool answers with an error you do not understand. section: \"list\" gives the section names; a section name gives that section from its start.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string", description: "Words for what you want to do." },
      section: { type: "string", description: "\"list\" or a section name, instead of a query." },
      maxChars: { type: "number", description: `How much text to return, default ${DEFAULT_MAX_CHARS}, at most ${LIMIT_MAX_CHARS}.` },
    },
  },
};

/** Splits the skill into paragraphs that remember their section; code blocks stay with their paragraph. */
export function guideParagraphs(text) {
  const body = text.replace(/^---[\s\S]*?\n---\n/, "");
  const paragraphs = [];
  let section = "";
  let current = [];
  let inCode = false;
  const flush = () => {
    const joined = current.join("\n").trim();
    if (joined) paragraphs.push({ section, text: joined });
    current = [];
  };
  for (const line of body.split(/\r?\n/)) {
    if (/^```/.test(line)) inCode = !inCode;
    if (!inCode && /^#{1,3} /.test(line)) {
      flush();
      section = line.replace(/^#+ /, "").trim();
      continue;
    }
    if (!inCode && !line.trim()) {
      // A code block belongs to the sentence before it.
      if (current.length && !/:\s*$/.test(current[current.length - 1])) flush();
      continue;
    }
    current.push(line);
  }
  flush();
  return paragraphs;
}

function words(text) {
  return text.toLowerCase().split(/[^a-z0-9_]+/).filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/** Pure: the answer of kiln_read_guide for the skill's text. */
export function readGuide(text, args = {}) {
  const paragraphs = guideParagraphs(text);
  const limit = Math.max(500, Math.min(LIMIT_MAX_CHARS, Number(args.maxChars) || DEFAULT_MAX_CHARS));
  const sections = [...new Set(paragraphs.map((paragraph) => paragraph.section).filter(Boolean))];

  if (typeof args.section === "string" && args.section.trim()) {
    const wanted = args.section.trim().toLowerCase();
    if (wanted === "list") return { sections };
    const name = sections.find((candidate) => candidate.toLowerCase() === wanted) ?? sections.find((candidate) => candidate.toLowerCase().includes(wanted));
    if (!name) return { error: `No section named ${args.section}`, sections };
    let out = "";
    for (const paragraph of paragraphs.filter((candidate) => candidate.section === name)) {
      if (out.length + paragraph.text.length > limit) return { section: name, text: out.trim(), truncated: true };
      out += `${paragraph.text}\n\n`;
    }
    return { section: name, text: out.trim() };
  }

  const query = words(typeof args.query === "string" ? args.query : "");
  if (!query.length) return { error: "Give query words or a section", sections };
  const scored = paragraphs
    .map((paragraph, index) => {
      const haystack = paragraph.text.toLowerCase();
      let score = 0;
      for (const word of query) {
        const hits = haystack.split(word).length - 1;
        if (hits) score += 2 + Math.min(hits, 4);
        if (paragraph.section.toLowerCase().includes(word)) score += 1;
      }
      // Paragraphs that name a tool are the useful ones.
      if (score && /kiln_\w+/.test(paragraph.text)) score += 1;
      return { ...paragraph, index, score };
    })
    .filter((paragraph) => paragraph.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked = [];
  let used = 0;
  for (const paragraph of scored) {
    if (used + paragraph.text.length > limit) continue;
    picked.push(paragraph);
    used += paragraph.text.length;
    if (used > limit * 0.9) break;
  }
  picked.sort((a, b) => a.index - b.index);
  return {
    query: args.query,
    matches: picked.map((paragraph) => ({ section: paragraph.section, text: paragraph.text })),
    ...(scored.length > picked.length ? { moreMatches: scored.length - picked.length } : {}),
  };
}

export async function readGuideFile(args) {
  const text = await readFile(SKILL_PATH, "utf8");
  return readGuide(text, args);
}
