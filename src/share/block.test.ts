import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEEDS } from "../explain/look.ts";
import { parseExplain } from "../explain/parse.ts";
import { HEADER_KEYS, type HeaderKey } from "../explain/syntax.ts";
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

  it("carries every line a header can say into the look the player plays (15.4)", async () => {
    // One line for each key: a key added to the format and not here fails to typecheck.
    const LINES: Readonly<Record<HeaderKey, string>> = {
      palette: "palette: sunset, dark",
      colours:
        "colours: background #000000, surface #111111, text #ffffff, muted #aaaaaa, accent #ff0000, categories #00ff00 #0000ff",
      "dark colours":
        "dark colours: background #101010, surface #202020, text #fafafa, muted #999999, accent #00ffff, categories #ffff00",
      font: "font: manrope",
      view: "view: wide",
      camera: "camera: follow",
      format: "format: vertical 720p",
      pace: "pace: brisk",
      voice: "voice: am_adam 1.2",
      "voice model":
        "voice model: voice F1, language tr, someone/voices@0123456789abcdef0123456789abcdef01234567",
      captions: "captions: narration, list, steps, size L, bottom",
      music: "music: upbeat, take 7, -18 dB",
      logo: "logo: light.svg, dark.png, bottom-right, show all, align progress",
      mark: "mark: off",
      "page link": "page link: https://example.com/checkout.html",
      "start card": "start card: Checkout in our shop",
      "start text": "start text: Stock is held first.",
      "start time": "start time: 4 s",
      "end card": "end card: See how orders are handled",
      "end link": "end link: https://example.com/docs",
      "end where": "end where: Help centre",
      "end credit": "end credit: The shop team",
    };
    for (const key of HEADER_KEYS) {
      const needed = NEEDS[key];
      const base = needed ? LINES[needed] : "";
      const without = valueIn(await blockProject(withHeader(base)));
      const text = withHeader([base, LINES[key]].filter(Boolean).join("\n"));
      const project = valueIn(await blockProject(text));
      const look = valueIn(parseExplain(text)).look;
      expect(project.config, key).toEqual(valueIn(parseConfig(merged(DEFAULT_CONFIG, look))));
      expect(project.config, key).not.toEqual(without.config);
    }
  });
});
