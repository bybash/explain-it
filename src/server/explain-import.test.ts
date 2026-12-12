import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { importExplain } from "./explain-import.ts";

let projectsDir: string;
beforeEach(() => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-import-"));
});
afterEach(() => rmSync(projectsDir, { recursive: true, force: true }));

const now = new Date("2026-12-12T12:00:00Z");
const block = readFileSync(
  new URL("../explain/fixtures/checkout.explain", import.meta.url),
  "utf8",
);
const read = (slug: string, file: string) =>
  JSON.parse(readFileSync(join(projectsDir, slug, file), "utf8"));

describe("importExplain", () => {
  it("makes a project at its graph gate, with the graph laid out and the storyboard", async () => {
    const result = await importExplain(projectsDir, { text: block, origin: "web" }, now);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { slug } = result.value;
    expect(read(slug, "project.json")).toMatchObject({
      name: "Checkout in our shop",
      gate: "graph",
    });
    expect(read(slug, "storyboard.json").scenes).toHaveLength(1);
    expect(
      Object.keys(read(slug, "layout.json").nodes ?? read(slug, "layout.json")),
    ).not.toHaveLength(0);
  });

  it("refuses a name the project cannot have, making nothing", async () => {
    const result = await importExplain(projectsDir, { text: block, name: "", origin: "web" }, now);
    expect(result.ok ? [] : result.errors).toEqual([
      { path: "name", message: "must not be empty" },
    ]);
  });

  it("returns the block's errors by line and column, making nothing", async () => {
    const result = await importExplain(projectsDir, { text: "A: actr", origin: "mcp" }, now);
    expect(result.ok ? [] : result.errors.map((e) => e.path)).toEqual(["line 1, column 4"]);
  });
});
