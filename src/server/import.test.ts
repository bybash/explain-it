import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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

describe("importExplain, boxes placed by hand", () => {
  it("keeps a node's `at` as its place in the layout, where it wins over the computed one", async () => {
    const placed = block.replace(/^(Stock: database \[)/m, "$1at 9 4, ");
    expect(placed).not.toBe(block);
    const result = await importExplain(projectsDir, { text: placed, origin: "web" }, now);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const layout = read(result.value.slug, "layout.json");
    expect(layout.overrides).toEqual({ stock: { x: 9, y: 4 } });
    expect(layout.positions.stock).toEqual({ x: 9, y: 4 });
  });

  it("lays out a graph alone, a block with no scene, with no storyboard", async () => {
    const graphOnly =
      "title: Two parts\nShopper: actor\nShop: service [at 4 0]\nShopper -> Shop: Pays";
    const result = await importExplain(projectsDir, { text: graphOnly, origin: "web" }, now);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { slug } = result.value;
    expect(existsSync(join(projectsDir, slug, "storyboard.json"))).toBe(false);
    expect(read(slug, "layout.json").overrides).toEqual({ shop: { x: 4, y: 0 } });
  });
});

describe("importExplain, a block that says its look", () => {
  const svg = (id: string) => `<svg xmlns="http://www.w3.org/2000/svg" id="${id}"/>`;
  const withHeader = (...lines: string[]) =>
    block.replace(/^(title: .*)$/m, `$1\n${lines.join("\n")}`);
  const imported = async (text: string, folder?: string) => {
    const result = await importExplain(
      projectsDir,
      { text, origin: "mcp", ...(folder ? { folder } : {}) },
      now,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    return result.value;
  };
  const defaultLook = () => {
    const assets = join(projectsDir, ".default-look", "assets");
    mkdirSync(assets, { recursive: true });
    for (const mode of ["light", "dark"])
      writeFileSync(join(assets, `logo-${mode}.svg`), svg(`mine-${mode}`));
    writeFileSync(
      join(projectsDir, ".default-look", "look.json"),
      JSON.stringify({
        version: 1,
        config: {
          theme: { palette: "ocean", mode: "dark" },
          font: "barlow",
          logo: { light: "logo-light.svg", dark: "logo-dark.svg" },
          cards: { end: { headline: "Mine", link: "https://mine.example.com" } },
        },
        decided: ["palette", "logo"],
      }),
    );
  };

  it("lays the block's look over the default look", async () => {
    defaultLook();
    const { slug, notes } = await imported(withHeader("palette: forest", "end card: Theirs"));
    expect(notes).toEqual([]);
    expect(read(slug, "config.json")).toEqual({
      theme: { palette: "forest", mode: "dark" },
      font: "barlow",
      logo: { light: "logo-light.svg", dark: "logo-dark.svg" },
      cards: { end: { headline: "Theirs" } },
    });
  });

  it("writes no config for a block that says nothing of it", async () => {
    const { slug } = await imported(block);
    expect(existsSync(join(projectsDir, slug, "config.json"))).toBe(false);
  });

  it("copies the logo from beside the block, in place of the default look's", async () => {
    defaultLook();
    const folder = mkdtempSync(join(tmpdir(), "explain-it-block-"));
    writeFileSync(join(folder, "brand.svg"), svg("theirs"));
    const { slug, notes } = await imported(withHeader("logo: brand.svg, bottom-right"), folder);
    rmSync(folder, { recursive: true });
    expect(notes).toEqual([]);
    expect(read(slug, "config.json").logo).toEqual({
      light: "logo-light.svg",
      corner: "bottom-right",
    });
    expect(readFileSync(join(projectsDir, slug, "assets", "logo-light.svg"), "utf8")).toBe(
      svg("theirs"),
    );
  });

  it("makes the project without a logo that is missing or not an image, with a note for each", async () => {
    defaultLook();
    const folder = mkdtempSync(join(tmpdir(), "explain-it-block-"));
    writeFileSync(join(folder, "text.svg"), "not a drawing");
    const { slug, notes } = await imported(withHeader("logo: gone.svg, text.svg"), folder);
    rmSync(folder, { recursive: true });
    expect(read(slug, "config.json").logo).toBeUndefined();
    expect(notes).toEqual([
      expect.stringMatching(/^the logo gone\.svg is left out: .*missing/),
      expect.stringMatching(/^the logo text\.svg is left out: .*not an SVG/),
    ]);
    // Text alone, from a chat or a link, brings no files.
    const alone = await imported(withHeader("logo: brand.svg"));
    expect(alone.notes).toEqual([
      expect.stringMatching(/^the logo brand\.svg is left out: .*file/),
    ]);
  });

  it("counts what the block turns off as decided, so nobody is asked it again", async () => {
    const { slug } = await imported(withHeader("logo: none", "start card: none", "end card: none"));
    expect(read(slug, "project.json").lookDecided).toEqual(["logo", "titleCard", "endCard"]);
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
