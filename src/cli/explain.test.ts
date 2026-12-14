import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exportCommand, importCommand } from "./explain.ts";

let dir: string;
let projectsDir: string;
let out: string[];
let errors: string[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "explain-it-explain-cli-"));
  projectsDir = join(dir, "projects");
  out = [];
  errors = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const io = () => ({
  projectsDir,
  now: () => new Date("2026-12-12T12:00:00Z"),
  log: (line: string) => out.push(line),
  error: (line: string) => errors.push(line),
});
const example = (name: string) => join(import.meta.dirname, "../../examples", name);
const json = (file: string) => {
  const { $schema: _, ...rest } = JSON.parse(readFileSync(file, "utf8"));
  return rest;
};

describe("explain-it export and import", () => {
  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "exports the %s example, and imports it again to the same graph and storyboard",
    async (name) => {
      const block = join(dir, `${name}.explain`);
      expect(await exportCommand([example(name), "--out", block], io())).toBe(0);
      expect(errors).toEqual([`wrote ${block}`]);
      expect(await importCommand([block, "--name", name], io())).toBe(0);
      const [slug] = readdirSync(projectsDir);
      if (!slug) throw new Error("no project made");
      expect(out).toEqual([`made ${join(projectsDir, slug)}`, expect.any(String)]);
      for (const file of ["graph.json", "storyboard.json"])
        expect(json(join(projectsDir, slug, file))).toEqual(json(join(example(name), file)));
      expect(json(join(projectsDir, slug, "project.json"))).toMatchObject({ name, gate: "graph" });
    },
  );

  it("imports an Excalidraw drawing's graph, named after the file, with no script", async () => {
    const drawing = join(import.meta.dirname, "../excalidraw/fixtures/checkout.excalidraw");
    expect(await importCommand([drawing], io())).toBe(0);
    const [slug] = readdirSync(projectsDir);
    if (!slug) throw new Error("no project made");
    expect(json(join(projectsDir, slug, "project.json"))).toMatchObject({
      name: "checkout",
      gate: "graph",
    });
    expect(json(join(projectsDir, slug, "graph.json")).zones).toEqual([
      { id: "our_shop", label: "Our shop" },
    ]);
    expect(errors).toEqual([]);
  });

  it("prints a drawing's notes, reads the extension in any case, and refuses a file that is not JSON", async () => {
    const drawing = join(dir, "Sketch.EXCALIDRAW");
    writeFileSync(
      drawing,
      JSON.stringify({ type: "excalidraw", elements: [{ id: "a", type: "rectangle" }] }),
    );
    expect(await importCommand([drawing], io())).toBe(0);
    expect(errors).toEqual(['note: rectangle "a" has no name, so it is "rectangle 1"']);
    const empty = join(dir, "empty.excalidraw");
    writeFileSync(empty, "");
    expect(await importCommand([empty], io())).toBe(1);
    expect(errors.at(-1)).toBe(`${empty}: file: not valid JSON`);
  });

  it("prints the block when no file is given", async () => {
    expect(await exportCommand([example("checkout")], io())).toBe(0);
    expect(out.join("\n")).toContain("title: Checkout in our shop");
  });

  it("names the line and column of a block that does not read, with exit code 1", async () => {
    const block = join(dir, "broken.explain");
    writeFileSync(block, "title: T\nStock: databse\n");
    expect(await importCommand([block], io())).toBe(1);
    expect(errors).toEqual([expect.stringContaining(`${block}: line 2, column 8:`)]);
  });

  it("says when the block cannot be written or the project has no script, with exit code 1", async () => {
    expect(
      await exportCommand([example("checkout"), "--out", join(dir, "no", "x.explain")], io()),
    ).toBe(1);
    expect(errors).toEqual([`${join(dir, "no", "x.explain")}: cannot be written`]);
    expect(await exportCommand([dir], io())).toBe(1);
    expect(errors.slice(1).join("\n")).toContain("storyboard.json: missing");
  });

  it("shows its usage for anything else, with exit code 2", async () => {
    for (const argv of [
      [],
      ["a", "b"],
      ["a", "--name"],
      ["--name", "x"],
      ["a", "--out", "x", "y"],
    ]) {
      expect(await importCommand(argv, io())).toBe(2);
      expect(await exportCommand(argv, io())).toBe(2);
    }
  });
});
