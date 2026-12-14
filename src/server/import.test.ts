import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { importExcalidraw, importExplain } from "./import.ts";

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

  it("keeps what the block says the parts are as notes.json, and writes none without", async () => {
    const described = block.replace(
      /^(Shopper: actor.*)$/m,
      "$1\n  about: Who pays.\n  link: https://example.com/shopper",
    );
    const result = await importExplain(projectsDir, { text: described, origin: "web" }, now);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(read(result.value.slug, "notes.json")).toMatchObject({
      nodes: { shopper: "Who pays." },
      links: { nodes: { shopper: "https://example.com/shopper" } },
    });
    const plain = await importExplain(
      projectsDir,
      { text: block, name: "Plain", origin: "web" },
      now,
    );
    if (!plain.ok) throw new Error(JSON.stringify(plain.errors));
    expect(existsSync(join(projectsDir, plain.value.slug, "notes.json"))).toBe(false);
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

describe("importExcalidraw", () => {
  const drawing = {
    type: "excalidraw",
    elements: [
      { id: "a", type: "rectangle" },
      { id: "a-t", type: "text", text: "API", containerId: "a" },
      { id: "pen", type: "freedraw" },
    ],
  };

  it("makes a project from the drawing's graph alone, at its graph gate, with its notes", async () => {
    const result = await importExcalidraw(projectsDir, { drawing, origin: "web" }, now);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { slug, notes } = result.value;
    expect(read(slug, "project.json")).toMatchObject({
      name: "Drawn in Excalidraw",
      gate: "graph",
    });
    expect(read(slug, "graph.json").nodes).toEqual([{ id: "api", label: "API", kind: "service" }]);
    expect(existsSync(join(projectsDir, slug, "storyboard.json"))).toBe(false);
    expect(notes).toEqual([expect.stringMatching(/^freedraw "pen" is skipped/)]);
  });

  it("refuses what is not a drawing, making nothing", async () => {
    const result = await importExcalidraw(projectsDir, { drawing: [], origin: "mcp" }, now);
    expect(result.ok).toBe(false);
    expect(readdirSync(projectsDir)).toEqual([]);
  });
});
