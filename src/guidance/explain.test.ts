import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, it } from "vitest";
import { parseExplain } from "../explain/parse.ts";
import { EXPLAIN_ACTIONS, OPTIONS } from "../explain/statements.ts";
import { MAX_ID_LENGTH } from "../schema/common.ts";
import { MAX_GRAPH_NODES, MAX_NODE_LABEL, MAX_TITLE, NODE_KINDS } from "../schema/graph.ts";
import { CODE_LIMITS, NOTE_LIMITS } from "../schema/notes.ts";
import {
  BADGE_TONES,
  MAX_BADGE_TEXT,
  MAX_BEATS,
  MAX_CALLOUT_TEXT,
  MAX_CALLOUT_TITLE,
  MAX_CAPTION,
  MAX_SAY,
  MAX_SCENE_NODES,
  MAX_SCENES,
  MIN_BEATS,
  MIN_SCENES,
} from "../schema/storyboard.ts";
import { MAX_BLOCK_BYTES } from "../share/link.ts";
import { EXPLAIN_PROMPT } from "./explain.ts";

const DOCS = new URL("../../docs/", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, DOCS), "utf8");
const files = (folder: string) =>
  readdirSync(new URL(folder, DOCS))
    .filter((file) => file.endsWith(".explain"))
    .map((file) => basename(file, ".explain"));
const page = read("format.md");

describe("the format's page (20.2)", () => {
  it("has a reader copy the prompt the code holds", () => {
    expect(/<!-- explain-prompt -->\n````text\n([\s\S]+?)\n````/.exec(page)?.[1]).toBe(
      EXPLAIN_PROMPT,
    );
  });

  it("shows only blocks that read, in the page and in the prompt", () => {
    const blocks = [...page.matchAll(/```explain-it\n([\s\S]*?)```/g)].map((m) => m[1] ?? "");
    expect(blocks.length).toBe(2);
    for (const block of blocks) expect(parseExplain(block)).toMatchObject({ ok: true });
  });

  it.each([
    ["Scenes, in a file with a story", `${MIN_SCENES} to ${MAX_SCENES}`],
    ["Steps in a scene", `${MIN_BEATS} to ${MAX_BEATS}`],
    ["Parts in a scene", `${MAX_SCENE_NODES}`],
    ["Parts in all", `${MAX_GRAPH_NODES}`],
    ["A part's name or an arrow's label", `${MAX_NODE_LABEL} characters`],
    ["The title", `${MAX_TITLE} characters`],
    ["A caption or a scene's title", `${MAX_CAPTION} characters`],
    ["A step's narration", `${MAX_SAY} characters`],
    ["A callout's title", `${MAX_CALLOUT_TITLE} characters`],
    ["A callout's text", `${MAX_CALLOUT_TEXT} characters`],
    ["A badge", `${MAX_BADGE_TEXT} characters`],
    ["What a part is (`about:`)", `${NOTE_LIMITS.read} characters`],
    [
      "A function's signature, and its class",
      `${CODE_LIMITS.signature} and ${CODE_LIMITS.class} characters`,
    ],
    ["An id", `${MAX_ID_LENGTH} characters`],
  ])("gives the schemas' limit: %s, %s", (what, limit) => {
    expect(page).toContain(`| ${what} | ${limit} |`);
  });

  it("names every kind, action and tone, and the size a link may open to", () => {
    for (const word of [...NODE_KINDS, ...EXPLAIN_ACTIONS, ...BADGE_TONES])
      expect(page).toContain(`\`${word}`);
    expect(page).toContain(`${MAX_BLOCK_BYTES / 1024} KB`);
  });

  it("names every option a line takes", () => {
    const table = page.slice(page.indexOf("**Options**"), page.indexOf("## Names"));
    for (const key of new Set(Object.values(OPTIONS).flat())) expect(table).toContain(`\`${key}`);
  });
});

describe("the format's test files (20.2)", () => {
  it.each(files("format/valid/"))("%s reads as its .json says", async (name) => {
    const result = parseExplain(read(`format/valid/${name}.explain`));
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    // Written once with `vitest -u`, then read by eye: another reader is held to it.
    await expect(`${JSON.stringify(result.value, null, 2)}\n`).toMatchFileSnapshot(
      `../../docs/format/valid/${name}.json`,
    );
  });

  it("refuses each invalid file at its line, and lists them all", () => {
    const lines: Record<string, number> = JSON.parse(read("format/invalid/lines.json"));
    expect(files("format/invalid/").sort()).toEqual(Object.keys(lines).sort());
    for (const [name, line] of Object.entries(lines)) {
      const result = parseExplain(read(`format/invalid/${name}.explain`));
      expect(result.ok ? "reads" : result.errors[0]?.path, name).toMatch(
        new RegExp(`^line ${line}, column \\d+$`),
      );
    }
  });
});

describe("the prompt for a chatbot (11.3)", () => {
  it("steers names away from the words that start an action, so an arrow stays an arrow", () => {
    const advice = EXPLAIN_PROMPT.split("\n").find((line) => line.startsWith("Avoid starting"));
    for (const action of EXPLAIN_ACTIONS) expect(advice).toContain(action);
  });
});
