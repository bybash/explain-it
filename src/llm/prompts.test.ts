import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PROMPT_TEXTS } from "./prompt-texts.ts";
import { prompt } from "./prompts.ts";

const STALE = "src/llm/prompt-texts.ts is out of date: run `npm run prompts` and commit the result";

describe("prompt", () => {
  it("fills a prompt's places from what it is given", () => {
    expect(prompt("draft-graph", { guide: "THE GUIDE" })).toContain("THE GUIDE");
  });

  it("refuses a place left without a value, so no prompt goes out half written", () => {
    expect(() => prompt("draft-graph", {})).toThrow(/\{\{guide\}\}/);
  });
});

describe("bundled prompts", () => {
  it("match the Markdown in prompts/", () => {
    const dir = new URL("./prompts/", import.meta.url);
    const files = readdirSync(dir).filter((file) => file.endsWith(".md"));
    expect(Object.keys(PROMPT_TEXTS).toSorted(), STALE).toEqual(
      files.map((file) => file.slice(0, -".md".length)).toSorted(),
    );
    for (const file of files) {
      const name = file.slice(0, -".md".length) as keyof typeof PROMPT_TEXTS;
      expect(PROMPT_TEXTS[name], `${file}: ${STALE}`).toBe(
        readFileSync(new URL(file, dir), "utf8"),
      );
    }
  });
});
