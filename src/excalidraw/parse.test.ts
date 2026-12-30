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

  it("knows a database and a person by the whole of the name, but for a diamond or a kind in brackets", () => {
    const { graph } = read(
      small([
        ["a", "rectangle", "PostgreSQL"],
        ["b", "ellipse", "Redis"],
        ["c", "rectangle", "Users"],
        ["d", "rectangle", "Users (service)"],
        ["e", "diamond", "Admin"],
        ["f", "rectangle", "User service"],
        ["g", "ellipse", "Orders"],
      ]),
    );
    expect(graph.nodes.map((n) => n.kind)).toEqual([
      "database",
      "database",
      "actor",
      "service",
      "decision",
      "service",
      "actor",
    ]);
  });

  it("reads a kind in brackets on text that is a node too", () => {
    const { graph } = read(
      small(
        [["a", "rectangle", "API"]],
        [bound("a", "t")],
        [{ id: "t", type: "text", text: "Jobs (queue)" }],
      ),
    );
    expect(graph.nodes.map((n) => [n.label, n.kind])).toEqual([
      ["API", "service"],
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
    expect(notes).toEqual(['1 arrow points both ways, so it is drawn one way: "A → B"']);
  });

  it("leaves out what is not a node, an edge or a zone, and says so", () => {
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
    expect(graph.nodes.map((n) => n.label)).toEqual(["A"]);
    expect(notes).toEqual([
      "1 shape is left out, as it has no name and no arrow",
      "1 arrow is left out, as it is not joined to a shape at both ends",
      '1 text is left out, as it is not on a shape or an arrow: "A note on the side"',
      "1 freedraw is left out, as only rectangles, ellipses, diamonds, arrows, lines and frames are read",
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
      '1 frame has no name, so it is "Frame 1"',
      '1 shape has no name, so it is "rectangle 1"',
      expect.stringMatching(/^1 image is left out/),
      '2 texts are left out, as they are not on a shape or an arrow: "A caption", "Orphan"',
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

  it("reads a drawing with nothing attached: text on shapes, arrows beside them, boxes round boxes", () => {
    const { graph, notes } = read(
      JSON.parse(
        readFileSync(new URL("./fixtures/by-position.excalidraw", import.meta.url), "utf8"),
      ),
    );
    expect(byLabels(graph)).toEqual({
      nodes: [
        { label: "Shopper", kind: "actor", zone: undefined },
        { label: "Web app", kind: "service", zone: "Shop" },
        { label: "Orders", kind: "service", zone: "Shop" },
        { label: "Redis", kind: "database", zone: "Data" },
        { label: "Archive", kind: "database", zone: "Data" },
      ],
      edges: [
        { from: "Shopper", to: "Web app", label: undefined },
        { from: "Web app", to: "Orders", label: undefined },
        { from: "Orders", to: "Redis", label: undefined },
        { from: "Orders", to: "Archive", label: undefined },
      ],
      zones: ["Shop", "Data"],
    });
    // The shopper is an actor, c1, so the groups take the next two.
    expect(graph.zones.map((z) => z.category)).toEqual(["c2", "c3"]);
    expect(graph.nodes.map((n) => n.category)).toEqual([undefined, "c2", "c2", "c3", "c3"]);
    expect(notes).toEqual([
      "2 shapes are left out, as they have no name and no arrow",
      "1 step number is left out",
      "4 arrows are joined to the nearest shape, as they are not attached to one",
      '1 text is left out, as it is not on a shape or an arrow: "How an order is kept"',
    ]);
  });

  it("reads the clipboard's form too", () => {
    const { graph } = read({ ...small([["a", "rectangle", "A"]]), type: "excalidraw/clipboard" });
    expect(graph.nodes).toHaveLength(1);
  });
});
