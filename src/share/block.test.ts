import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseExplain } from "../explain/parse.ts";
import { layoutGraph } from "../layout/layout.ts";
import { DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { merged } from "../schema/merge-patch.ts";
import { blockProject } from "./block.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`../explain/fixtures/${name}.explain`, import.meta.url), "utf8");

/** The checkout block with header lines under its title, where a header goes. */
const withHeader = (lines: string) => fixture("checkout").replace("\n", `\n${lines}\n`);

const valueIn = <T>(result: { ok: true; value: T } | { ok: false; errors: unknown }): T => {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
};

describe("blockProject (12.1)", () => {
  it("makes a block the project the player plays: its graph and story, laid out, in the default look", async () => {
    const text = fixture("checkout");
    const read = valueIn(parseExplain(text));
    const project = valueIn(await blockProject(text));
    expect(project.graph).toEqual(read.graph);
    expect(project.storyboard).toEqual(read.storyboard);
    expect(project.layout).toEqual(valueIn(await layoutGraph(read.graph, {})));
    expect(project.config).toEqual(DEFAULT_CONFIG);
    expect(project.mode).toBe("light");
    expect(project.notes).toEqual(read.notes);
  });

  it("keeps the boxes placed by hand where the block puts them", async () => {
    const text = `${fixture("checkout")}\n`.replace(
      "Stock: database [in Our shop]",
      "Stock: database [in Our shop, at 4 6]",
    );
    const project = valueIn(await blockProject(text));
    expect(project.layout.overrides).toEqual({ stock: { x: 4, y: 6 } });
    expect(project.layout.positions.stock).toEqual({ x: 4, y: 6 });
  });

  it("lays the header's look over the default look, and opens in its mode", async () => {
    const text = withHeader("palette: ocean, dark\nformat: vertical");
    const project = valueIn(await blockProject(text));
    const look = valueIn(parseExplain(text)).look;
    expect(look).toBeDefined();
    expect(project.config).toEqual(valueIn(parseConfig(merged(DEFAULT_CONFIG, look))));
    expect(project.config.theme).toMatchObject({ palette: "ocean", mode: "dark" });
    expect(project.config.output.format).toBe("vertical");
    expect(project.mode).toBe("dark");
  });

  it("opens a block for both modes in light", async () => {
    const project = valueIn(await blockProject(withHeader("palette: both")));
    expect(project.mode).toBe("light");
  });

  it("names a mistake by its line and column, as the format does", async () => {
    const text = "title: Broken\n\nA: service\nA -> B: missing\n# Scene\n- One step.\n  show A\n";
    const result = await blockProject(text);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const read = parseExplain(text);
    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(result.errors).toEqual(read.errors);
    expect(result.errors[0]?.path).toMatch(/^line \d+, column \d+/);
  });

  it("says an empty block is empty", async () => {
    for (const text of ["", "  \n\t\n", "// only a comment\n"])
      expect(await blockProject(text)).toEqual({
        ok: false,
        errors: [
          { path: "line 1, column 1", message: expect.stringMatching(/^the block is empty/) },
        ],
      });
  });

  it("says a block with no scene has nothing to play", async () => {
    const result = await blockProject(
      "title: A graph alone\n\nA: service\nB: database\nA -> B: reads\n",
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      {
        path: "line 1, column 1",
        message: expect.stringMatching(/no scene/),
      },
    ]);
  });
});
