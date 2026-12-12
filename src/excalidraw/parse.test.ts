import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import checkoutGraph from "../../examples/checkout/graph.json" with { type: "json" };
import type { Graph } from "../schema/graph.ts";
import { excalidrawToGraph } from "./parse.ts";

const drawing = JSON.parse(
  readFileSync(new URL("./fixtures/checkout.excalidraw", import.meta.url), "utf8"),
);

/** A graph by its labels: what a drawing can say, without ids, icons or colours. */
const byLabels = (graph: Pick<Graph, "nodes" | "edges" | "zones">) => {
  const label = (id: string) =>
    [...graph.nodes, ...graph.zones].find((thing) => thing.id === id)?.label;
  return {
    nodes: graph.nodes.map((n) => ({
      label: n.label,
      kind: n.kind,
      zone: n.zone && label(n.zone),
    })),
    edges: graph.edges.map((e) => ({ from: label(e.from), to: label(e.to), label: e.label })),
    zones: graph.zones.map((z) => z.label),
  };
};

const read = (data: unknown) => {
  const result = excalidrawToGraph(data, { title: "Drawn" });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
};

/** A small drawing: shapes with text, and arrows between them by their ids. */
const small = (
  shapes: readonly (readonly [string, string, string?])[],
  arrows: readonly Record<string, unknown>[] = [],
  others: readonly Record<string, unknown>[] = [],
) => ({
  type: "excalidraw",
  version: 2,
  elements: [
    ...shapes.flatMap(([id, type, text]) => [
      { id, type },
      ...(text === undefined ? [] : [{ id: `${id}-t`, type: "text", text, containerId: id }]),
    ]),
    ...arrows.map((a, i) => ({ id: `arrow${i}`, type: "arrow", endArrowhead: "arrow", ...a })),
    ...others,
  ],
});
const bound = (from: string, to: string) => ({
  startBinding: { elementId: from },
  endBinding: { elementId: to },
});

describe("excalidrawToGraph", () => {
  it("reads a drawing of the checkout example as its graph, with nothing to note", () => {
    const { graph, notes } = read(drawing);
    expect(notes).toEqual([]);
    expect(byLabels(graph)).toEqual(byLabels(checkoutGraph as Graph));
    expect(graph.nodes.map((n) => n.id)).toEqual([
      "shopper",
      "web_app",
      "order_service",
      "stock",
      "payment_provider",
      "email_service",
    ]);
  });

  it("makes a node's kind from its shape, unless its text names one", () => {
    const { graph } = read(
      small([
        ["a", "rectangle", "API"],
        ["b", "ellipse", "User"],
        ["c", "diamond", "Paid?"],
        ["d", "rectangle", "Jobs (Queue)"],
      ]),
    );
    expect(graph.nodes.map((n) => [n.label, n.kind])).toEqual([
      ["API", "service"],
      ["User", "actor"],
      ["Paid?", "decision"],
      ["Jobs", "queue"],
    ]);
  });

  it("points an arrow drawn with its head at the start the other way, and notes a two-headed one", () => {
    const { graph, notes } = read(
      small(
        [
          ["a", "rectangle", "A"],
          ["b", "rectangle", "B"],
        ],
        [
          { ...bound("a", "b"), startArrowhead: "arrow", endArrowhead: null },
          { ...bound("a", "b"), startArrowhead: "arrow" },
        ],
      ),
    );
    expect(graph.edges.map((e) => [e.from, e.to])).toEqual([
      ["b", "a"],
      ["a", "b"],
    ]);
    expect(notes).toEqual(['arrow "arrow1" points both ways; it is drawn from "A" to "B"']);
  });

  it("skips what is not a node, an edge or a zone, naming each", () => {
    const { graph, notes } = read(
      small(
        [
          ["a", "rectangle", "A"],
          ["b", "rectangle"],
        ],
        [{ startBinding: { elementId: "a" } }],
        [
          { id: "t", type: "text", text: "A note\non the side" },
          { id: "pen", type: "freedraw" },
          { id: "gone", type: "rectangle", isDeleted: true },
        ],
      ),
    );
    expect(graph.nodes.map((n) => n.label)).toEqual(["A", "rectangle 2"]);
    expect(notes).toEqual([
      'rectangle "b" has no name, so it is "rectangle 2"',
      'arrow "arrow0" is skipped: it is not joined to a shape at both ends',
      'text "A note on the side" is skipped: it is not on a shape or an arrow',
      'freedraw "pen" is skipped: only rectangles, ellipses, diamonds, arrows, lines, frames are read',
    ]);
  });

  it("names what an unnamed shape or frame becomes, and the text on what it skips", () => {
    const { graph, notes } = read(
      small(
        [["a", "rectangle", "(database)"]],
        [],
        [
          { id: "f", type: "frame", name: "" },
          { id: "img", type: "image" },
          { id: "cap", type: "text", text: "A caption", containerId: "img" },
          { id: "lost", type: "text", text: "Orphan", containerId: "gone" },
        ],
      ),
    );
    expect(graph.nodes).toEqual([{ id: "rectangle_1", label: "rectangle 1", kind: "database" }]);
    expect(graph.zones).toEqual([{ id: "frame_1", label: "Frame 1" }]);
    expect(notes).toEqual([
      'frame "f" has no name, so it is "Frame 1"',
      'rectangle "a" has no name, so it is "rectangle 1"',
      expect.stringMatching(/^image "img" is skipped/),
      'text "A caption" is skipped: it is not on a shape or an arrow',
      'text "Orphan" is skipped: it is not on a shape or an arrow',
    ]);
  });

  it("cuts a long label at a word, noting it", () => {
    const { graph, notes } = read(
      small([["a", "rectangle", "The service that sends every email"]]),
    );
    expect(graph.nodes[0]?.label).toBe("The service that sends");
    expect(notes).toEqual([
      'rectangle "The service that sends every email": its label is cut to "The service that sends"',
    ]);
  });

  it("refuses what is not an Excalidraw file, and a drawing the graph cannot hold, naming the element", () => {
    const notADrawing = excalidrawToGraph({ type: "tldraw", elements: [] }, { title: "T" });
    expect(notADrawing.ok ? [] : notADrawing.errors.map((e) => e.path)).toEqual(["type"]);
    const empty = excalidrawToGraph(small([]), { title: "T" });
    expect(empty.ok ? [] : empty.errors).toEqual([{ path: "nodes", message: expect.any(String) }]);
  });

  it("reads the clipboard's form too", () => {
    const { graph } = read({ ...small([["a", "rectangle", "A"]]), type: "excalidraw/clipboard" });
    expect(graph.nodes).toHaveLength(1);
  });
});
