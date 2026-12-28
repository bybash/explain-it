import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseExplain } from "../explain/parse.ts";
import { EXPLAIN_ACTIONS } from "../explain/statements.ts";
import { EXPLAIN_PROMPT } from "./explain.ts";
import { authoringGuide } from "./guide.ts";

describe("writing an explain block", () => {
  it("gives the app and IDE the same playable example as the prompt a reader can copy", () => {
    const docs = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
    const prompt = /<!-- explain-prompt -->\n````text\n([\s\S]+?)\n````/.exec(docs)?.[1] ?? "";
    expect(prompt).toBe(EXPLAIN_PROMPT);
    expect(prompt).toContain("Return only one");
    const block = /```explain\n[\s\S]*?\n```/.exec(prompt)?.[0] ?? "";
    const project = parseExplain(block);
    expect(project.ok && project.value.storyboard.scenes[0]?.beats.length).toBeGreaterThan(2);
    for (const where of ["ide", "app"] as const) {
      expect(authoringGuide({ where })).toContain(block);
    }
  });
});

it("steers authors away from action prefixes so an arrow stays a flow", () => {
  const guidance = EXPLAIN_PROMPT.split("\n").find((line) =>
    line.startsWith("Avoid starting a name"),
  );
  for (const prefix of EXPLAIN_ACTIONS) {
    expect(guidance).toContain(prefix);
  }
  for (const text of [EXPLAIN_PROMPT, authoringGuide(), authoringGuide({ where: "app" })]) {
    expect(text).toContain("Card Reader");
  }
  const parsed = parseExplain(`Card Reader: service
Door: service
# Entry
- Scan.
  show Card Reader, Door
- Unlock.
  Card Reader -> Door: Open
- Enter.
  highlight Door`);
  expect(parsed.ok && parsed.value.storyboard.scenes[0]?.beats[1]?.actions).toMatchObject([
    { type: "flow" },
  ]);
});
