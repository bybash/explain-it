import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HOW_TO_PLAY } from "../explain/how-to-play.ts";
import { parseConfig } from "../schema/config.ts";
import { parseGraph } from "../schema/graph.ts";
import { laidOut, saveGraph } from "../server/graphs.ts";
import { readProject } from "../server/projects.ts";
import { withProjectLock } from "../server/projects-sync.ts";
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

describe("openexplain export and import", () => {
  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "exports the %s example, and imports it again to the same graph, storyboard and look",
    async (name) => {
      const block = join(dir, `${name}.explain`);
      expect(await exportCommand([example(name), "--out", block], io())).toBe(0);
      expect(errors).toEqual([
        `wrote ${block}`,
        `wrote ${join(dir, "logo-light.svg")}`,
        `wrote ${join(dir, "logo-dark.svg")}`,
      ]);
      expect(await importCommand([block, "--name", name], io())).toBe(0);
      const [slug] = readdirSync(projectsDir);
      if (!slug) throw new Error("no project made");
      expect(out).toEqual([`made ${join(projectsDir, slug)}`, expect.any(String)]);
      for (const file of ["graph.json", "storyboard.json"])
        expect(json(join(projectsDir, slug, file))).toEqual(json(join(example(name), file)));
      expect(json(join(projectsDir, slug, "project.json"))).toMatchObject({ name, gate: "graph" });
      const config = (folder: string) => {
        const parsed = parseConfig(json(join(folder, "config.json")));
        return parsed.ok ? { follow: true, ...parsed.value } : parsed.errors;
      };
      expect(config(join(projectsDir, slug))).toEqual(config(example(name)));
      for (const file of ["logo-light.svg", "logo-dark.svg"])
        expect(readFileSync(join(projectsDir, slug, "assets", file))).toEqual(
          readFileSync(join(example(name), "assets", file)),
        );
    },
  );

  it("keeps how to play the file at its top through import, an edit and export, once (20.4)", async () => {
    const block = join(dir, "pay.explain");
    const lines = "# Paying\n- One.\n  Shopper -> Shop: pays\n- Two.\n- Three.\n";
    writeFileSync(block, `${HOW_TO_PLAY}title: Paying\n${lines}`);
    expect(await importCommand([block, "--name", "pay"], io())).toBe(0);
    const project = join(projectsDir, "pay");
    const own = join(project, "project.explain");
    const exported = async () => {
      expect(await exportCommand([project, "--out", block], io())).toBe(0);
      return readFileSync(block, "utf8");
    };
    await exported();
    expect(readFileSync(own, "utf8").startsWith(HOW_TO_PLAY)).toBe(true);
    // An edit as the app makes one: it saves the graph, and the project's file then says it.
    await withProjectLock(projectsDir, "pay", async () => {
      const opened = await readProject(projectsDir, "pay");
      if (!opened?.ok || !opened.value.graph) throw new Error("the project does not open");
      const graph = { ...opened.value.graph, title: "Paid" };
      await saveGraph(projectsDir, "pay", opened.value, graph, io().now());
    });
    const after = await exported();
    expect(after.startsWith(`${HOW_TO_PLAY}title: Paid\n`)).toBe(true);
    expect(after.split(HOW_TO_PLAY)).toHaveLength(2);
    // Taken out of the project's file, it stays out of what is exported.
    writeFileSync(own, readFileSync(own, "utf8").replace(HOW_TO_PLAY, ""));
    expect(await exported()).not.toContain(HOW_TO_PLAY);
  });

  it("carries a box placed by hand: the block says `at`, and importing it gives the same layout", async () => {
    const project = join(dir, "placed");
    cpSync(example("checkout"), project, { recursive: true });
    const graph = parseGraph(json(join(project, "graph.json")));
    if (!graph.ok) throw new Error("bad example graph");
    const placed = await laidOut(graph.value, { overrides: { stock: { x: 12, y: 5.5 } } });
    if (!placed.ok) throw new Error(JSON.stringify(placed.errors));
    writeFileSync(join(project, "layout.json"), JSON.stringify({ ...placed.value }));
    const block = join(dir, "placed.explain");
    expect(await exportCommand([project, "--out", block], io())).toBe(0);
    expect(readFileSync(block, "utf8")).toMatch(/^Stock: database \[.*at 12 5\.5\]$/m);
    expect(await importCommand([block], io())).toBe(0);
    const [slug] = readdirSync(projectsDir);
    if (!slug) throw new Error("no project made");
    expect(json(join(projectsDir, slug, "layout.json"))).toEqual(placed.value);
  });

  it("exports a project with no script yet as its graph alone", async () => {
    const project = join(dir, "graph-only");
    cpSync(example("checkout"), project, { recursive: true });
    rmSync(join(project, "storyboard.json"));
    rmSync(join(project, "notes.json"), { force: true });
    expect(await exportCommand([project], io())).toBe(0);
    expect(out.join("\n")).toContain("Stock: database");
    expect(out.join("\n")).not.toMatch(/^# /m);
  });

  it("keeps another project's logo beside the block, and names its own apart", async () => {
    writeFileSync(join(dir, "logo-light.svg"), "<svg>another project's</svg>");
    const block = join(dir, "checkout.explain");
    for (let twice = 0; twice < 2; twice++)
      expect(await exportCommand([example("checkout"), "--out", block], io())).toBe(0);
    expect(readFileSync(join(dir, "logo-light.svg"), "utf8")).toContain("another project's");
    expect(readFileSync(block, "utf8")).toContain("logo: logo-light-2.svg, logo-dark.svg,");
    // The second export finds its own files there already.
    expect(existsSync(join(dir, "logo-light-3.svg"))).toBe(false);
    expect(await importCommand([block], io())).toBe(0);
    const [slug = ""] = readdirSync(projectsDir);
    expect(readFileSync(join(projectsDir, slug, "assets", "logo-light.svg"))).toEqual(
      readFileSync(join(example("checkout"), "assets", "logo-light.svg")),
    );
  });

  it("says when a logo, or the look of a broken config.json, cannot come along", async () => {
    const project = join(dir, "mine");
    cpSync(example("checkout"), project, { recursive: true });
    rmSync(join(project, "assets", "logo-dark.svg"));
    expect(await exportCommand([project, "--out", join(dir, "mine.explain")], io())).toBe(0);
    expect(errors.join("\n")).toMatch(/not kept: the logo logo-dark\.svg: .*missing/);
    errors = [];
    expect(await exportCommand([project], io())).toBe(0);
    expect(errors).toEqual([expect.stringMatching(/^note: the logo's files .*--out/)]);
    errors = [];
    writeFileSync(join(project, "config.json"), '{"font": 3}');
    expect(await exportCommand([project], io())).toBe(0);
    expect(out.at(-1)).toMatch(/^title: .*\n\n/);
    expect(errors).toEqual([
      "not kept: the look and sound: config.json: font: expected string, got number",
    ]);
  });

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
      JSON.stringify({
        type: "excalidraw",
        elements: [
          { id: "a", type: "rectangle" },
          { id: "t", type: "text", text: "API", containerId: "a" },
          { id: "b", type: "rectangle" },
        ],
      }),
    );
    expect(await importCommand([drawing], io())).toBe(0);
    expect(errors).toEqual(["note: 1 shape is left out, as it has no name and no arrow"]);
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

  it("says when the block cannot be written or the project has no graph, with exit code 1", async () => {
    expect(
      await exportCommand([example("checkout"), "--out", join(dir, "no", "x.explain")], io()),
    ).toBe(1);
    expect(errors).toEqual([`${join(dir, "no", "x.explain")}: cannot be written`]);
    expect(await exportCommand([dir], io())).toBe(1);
    expect(errors.slice(1).join("\n")).toContain("graph.json: missing");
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
