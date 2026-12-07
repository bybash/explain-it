import { describe, expect, it } from "vitest";
import exampleGraph from "../../examples/oauth-login/graph.json" with { type: "json" };
import exampleStoryboard from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { PALETTES } from "../engine/theme/palettes.ts";
import type { BeatSpan } from "../schema/checks.ts";
import { orThrow } from "../schema/errors.ts";
import { parseGraph } from "../schema/graph.ts";
import { STRIP_LIMITS } from "../schema/render.ts";
import { STAGES } from "../schema/stage.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import { stripHtml, stripLayout, stripTiles } from "./strip.ts";

const graph = orThrow(parseGraph(exampleGraph), "graph");
const storyboard = orThrow(parseStoryboard(exampleStoryboard, graph), "storyboard");
/** The example's beats, as the render page reports them: one second each. */
const exampleBeats: BeatSpan[] = storyboard.scenes.flatMap((scene) =>
  scene.beats.map((beat) => ({ id: beat.id, scene: scene.id, start: 0, end: 1 })),
);
const beats = (n: number): BeatSpan[] =>
  Array.from({ length: n }, (_, i) => ({ id: `b${i}`, scene: "s", start: i, end: i + 1 }));
const captioned = (n: number) => ({
  version: 1 as const,
  scenes: [
    {
      id: "s",
      title: "S",
      nodes: [],
      beats: beats(n).map((b) => ({ id: b.id, caption: `Caption ${b.id}`, actions: [] })),
    },
  ],
});

describe("stripTiles", () => {
  it("shows every beat of a short video, each with its caption, in order", () => {
    const tiles = stripTiles(exampleBeats.slice(0, 5), storyboard);
    expect(tiles.map((t) => t.beat)).toEqual(exampleBeats.slice(0, 5).map((b) => b.id));
    expect(tiles[0]?.caption).toBe(storyboard.scenes[0]?.beats[0]?.caption);
  });

  it(`picks ${STRIP_LIMITS.stills.max} beats spread over a longer one, from the first to the last`, () => {
    const tiles = stripTiles(beats(15), captioned(15) as never);
    expect(tiles.map((t) => t.beat)).toEqual(["b0", "b2", "b4", "b6", "b8", "b10", "b12", "b14"]);
  });

  it("takes each beat's still at its midpoint, where the contact sheet looks", () => {
    expect(stripTiles(beats(4), captioned(4) as never).map((t) => t.at)).toEqual([
      0.5, 1.5, 2.5, 3.5,
    ]);
  });
});

describe("stripLayout", () => {
  it("lays out up to four tiles in a row, and more in two rows", () => {
    const at = (n: number) => stripLayout({ count: n, side: 480, stage: STAGES.landscape });
    expect([at(4).columns, at(4).rows]).toEqual([4, 1]);
    expect([at(6).columns, at(6).rows]).toEqual([3, 2]);
    expect([at(8).columns, at(8).rows]).toEqual([4, 2]);
  });

  it("keeps the frame's shape, with `side` as a tile's longer side", () => {
    expect(stripLayout({ count: 8, side: 480, stage: STAGES.landscape }).tile).toEqual({
      width: 480,
      height: 270,
    });
    expect(stripLayout({ count: 8, side: 480, stage: STAGES.vertical }).tile).toEqual({
      width: 270,
      height: 480,
    });
  });
});

describe("stripHtml", () => {
  const preset = PALETTES.default;
  if (!preset) throw new Error("no default palette");
  const colours = preset.light;
  const tiles = stripTiles(exampleBeats.slice(0, 4), storyboard);
  const html = stripHtml({
    title: graph.title,
    tiles,
    stills: tiles.map(() => "data:image/png;base64,AAAA"),
    layout: stripLayout({ count: 4, side: 480, stage: STAGES.landscape }),
    colours,
  });

  it("names the video and numbers each still above its caption, so it reads without sound", () => {
    expect(html).toContain(graph.title);
    for (const [i, tile] of tiles.entries()) {
      expect(html).toContain(`<b>${i + 1}</b>`);
      expect(html).toContain(tile.caption.replaceAll("'", "&#39;"));
    }
  });

  it("escapes the text it is given", () => {
    const page = stripHtml({
      title: "<script>",
      tiles: [{ beat: "b", scene: "s", at: 0, caption: "a & b" }],
      stills: ["data:,"],
      layout: stripLayout({ count: 1, side: 480, stage: STAGES.landscape }),
      colours,
    });
    expect(page).not.toContain("<script>");
    expect(page).toContain("a &#38; b");
  });
});
