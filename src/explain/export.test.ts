import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseGraph } from "../schema/graph.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import { exportExplain } from "./export.ts";
import { type Explained, parseExplain } from "./parse.ts";

const example = (name: string): Explained => {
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
    const { notes } = exportExplain({ graph: project.graph, storyboard });
    expect(notes[0]).toContain('(""Two")');
  });
});
