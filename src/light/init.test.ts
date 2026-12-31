import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { AGENTS_LINE, init } from "./init.ts";

let file = "";
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), "explain-it-init-")), "AGENTS.md");
});
const run = (answer: boolean | undefined, yes = false) =>
  init(file, { yes }, { log: () => {}, error: () => {}, ask: async () => answer });

describe("explain-it init", () => {
  it("adds one line after a yes, and leaves what is there", async () => {
    writeFileSync(file, "# Rules\n\n- Be kind.");
    expect(await run(true)).toBe(0);
    expect(readFileSync(file, "utf8")).toBe(`# Rules\n\n- Be kind.\n${AGENTS_LINE}\n`);
  });

  it("adds it once", async () => {
    await run(true);
    await run(true);
    expect(readFileSync(file, "utf8")).toBe(`${AGENTS_LINE}\n`);
  });

  it("is not put off by the name of another of our packages", async () => {
    writeFileSync(file, "- The docs use @bybash/explain-it-player.\n");
    await run(true);
    expect(readFileSync(file, "utf8")).toContain(AGENTS_LINE);
  });

  it.each([
    ["a no", false],
    ["nobody to ask", undefined],
  ])("changes nothing after %s", async (_, answer) => {
    expect(await run(answer)).toBe(0);
    expect(existsSync(file)).toBe(false);
  });

  it("takes --yes as the yes, for a script or an agent whose user agreed", async () => {
    expect(await run(undefined, true)).toBe(0);
    expect(readFileSync(file, "utf8")).toContain(AGENTS_LINE);
  });
});
