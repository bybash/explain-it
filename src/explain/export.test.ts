import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseGraph } from "../schema/graph.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import { exportExplain } from "./export.ts";
import { type Explained, parseExplain } from "./parse.ts";

const example = (name: string): Explained & { readonly storyboard: Storyboard } => {
  const file = (f: string) =>
    JSON.parse(readFileSync(new URL(`../../examples/${name}/${f}.json`, import.meta.url), "utf8"));
  const graph = parseGraph(file("graph"));
  if (!graph.ok) throw new Error("bad example graph");
  const storyboard = parseStoryboard(file("storyboard"), graph.value);
  if (!storyboard.ok) throw new Error("bad example storyboard");
  return { graph: graph.value, storyboard: storyboard.value };
};

describe("exportExplain", () => {
  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "exports the %s example with nothing lost, and it imports to the same project",
    (name) => {
      const project = example(name);
      const { text, notes } = exportExplain(project);
      expect(notes).toEqual([]);
      const back = parseExplain(text);
      const { $schema: _g, ...graph } = project.graph;
      const { $schema: _s, ...storyboard } = project.storyboard;
      expect(back.ok ? back.value : back.errors).toEqual({ graph, storyboard });
    },
  );

  const relabelled = (label: string) => {
    const project = example("checkout");
    const graph = {
      ...project.graph,
      nodes: project.graph.nodes.map((n) => (n.id === "stock" ? { ...n, label } : n)),
    };
    return exportExplain({ graph, storyboard: project.storyboard });
  };

  it("carries a label with a comma, a colon or brackets, naming the node by its id", () => {
    for (const label of ["Stock, held", "Stock: held", "Stock [held]"]) {
      const { text, notes } = relabelled(label);
      expect(notes).toEqual([]);
      expect(text).toContain("show stock");
    }
  });

  it("names the line of a part the format cannot carry", () => {
    expect(relabelled("Stock -> held").notes).toEqual([
      expect.stringMatching(
        /^line 6, column \d+ \("Stock -> held: database .*"\) does not read back/,
      ),
    ]);
  });

  it("names a spoken line with a line break", () => {
    const project = example("oauth-login");
    const [scene, ...scenes] = project.storyboard.scenes;
    if (!scene) throw new Error("no scene");
    const [beat, ...beats] = scene.beats;
    if (!beat) throw new Error("no beat");
    const storyboard = {
      ...project.storyboard,
      scenes: [{ ...scene, beats: [{ ...beat, say: "Two\nlines." }, ...beats] }, ...scenes],
    };
    const { text, notes } = exportExplain({ graph: project.graph, storyboard });
    expect(text).toContain('"Two lines."');
    expect(notes).toEqual([
      expect.stringMatching(/reads back as .*Two lines\..*, not .*Two\\nlines\./),
    ]);
  });

  it("carries what the parts are, and names what of the notes the block cannot carry", () => {
    const project = example("checkout");
    const node = project.graph.nodes[0]?.id ?? "";
    const beat = project.storyboard.scenes[0]?.beats[0]?.id ?? "";
    const notes = {
      version: 1 as const,
      nodes: { [node]: "Who pays.\nOnline." },
      links: { nodes: { [node]: "https://example.com/shopper" } },
      beats: { [beat]: { nodes: { [node]: "Clicks pay." } } },
    };
    const { text, notes: lost } = exportExplain({ ...project, notes });
    expect(text).toContain("  about: Who pays. Online.\n  link: https://example.com/shopper\n");
    expect(lost).toEqual([
      `the about: of node "${node}" reads back as "Who pays. Online.", not "Who pays.\\nOnline."`,
      "the notes on parts in a step have no line in the format, so they are left out",
    ]);
  });
});

describe("exportExplain, places and a graph alone", () => {
  it("carries nodes placed by hand, and a graph with no script", () => {
    const { graph } = example("checkout");
    const [first, second] = graph.nodes;
    if (!first || !second) throw new Error("the example has two nodes");
    const placed = { [first.id]: { x: 6, y: 2 }, [second.id]: { x: -1.5, y: 0.5 } };
    const { text, notes } = exportExplain({ graph, placed });
    expect(notes).toEqual([]);
    expect(text).toContain("at 6 2]");
    expect(text).not.toContain("# ");
    const back = parseExplain(text);
    expect(back.ok && back.value.placed).toEqual(placed);
    expect(back.ok && back.value.storyboard).toBeUndefined();
  });
});
