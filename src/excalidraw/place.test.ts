import { describe, expect, it } from "vitest";
import { MAX_GRAPH_NODES } from "../schema/graph.ts";
import { excalidrawToGraph } from "./parse.ts";

type Part = Readonly<Record<string, unknown>>;
type At = readonly [x: number, y: number, width: number, height: number];

const box = (id: string, [x, y, width, height]: At, more: Part = {}): Part => ({
  id,
  type: "rectangle",
  x,
  y,
  width,
  height,
  ...more,
});
/** Text of its own, not attached to anything, 60 by 20. */
const text = (words: string, x: number, y: number, more: Part = {}): Part => ({
  id: `text ${words}`,
  type: "text",
  text: words,
  originalText: words,
  x,
  y,
  width: 60,
  height: 20,
  ...more,
});
/** An arrow by its two ends, attached to nothing. */
const arrow = (
  from: readonly [number, number],
  to: readonly [number, number],
  more: Part = {},
) => ({
  id: `arrow ${from} ${to}`,
  type: "arrow",
  x: from[0],
  y: from[1],
  points: [
    [0, 0],
    [to[0] - from[0], to[1] - from[1]],
  ],
  endArrowhead: "arrow",
  ...more,
});

const drawn = (...elements: readonly Part[]) =>
  excalidrawToGraph({ type: "excalidraw", elements }, { title: "Drawn" });
const read = (...elements: readonly Part[]) => {
  const result = drawn(...elements);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  const { graph, notes } = result.value;
  const label = (id: string | undefined) =>
    [...graph.nodes, ...graph.zones].find((thing) => thing.id === id)?.label;
  return {
    nodes: graph.nodes.map((n) => (n.zone ? `${n.label} in ${label(n.zone)}` : n.label)),
    edges: graph.edges.map((e) => `${label(e.from)} -> ${label(e.to)}`),
    zones: graph.zones.map((z) => z.label),
    notes,
  };
};

// Two boxes 100 apart, each with its name lying on it.
const API = [box("a", [0, 0, 100, 60]), text("API", 20, 20)];
const STORE = [box("b", [200, 0, 100, 60]), text("Store", 220, 20)];

describe("a drawing read by where things are (decision 130)", () => {
  it("names a shape by the text that lies on it", () => {
    expect(read(...API, ...STORE)).toEqual({
      nodes: ["API", "Store"],
      edges: [],
      zones: [],
      notes: [],
    });
  });

  it("takes the top one of several texts, and the attached one before any", () => {
    const { nodes, notes } = read(
      box("a", [0, 0, 100, 100]),
      text("keeps orders", 20, 60),
      text("Orders", 20, 10),
      box("b", [200, 0, 100, 100]),
      text("above", 220, 10),
      text("Attached", 220, 60, { containerId: "b" }),
    );
    expect(nodes).toEqual(["Orders", "Attached"]);
    expect(notes).toEqual([
      '2 texts are left out, as they are not on a shape or an arrow: "keeps orders", "above"',
    ]);
  });

  it("joins an arrow to the shape it ends on or just short of", () => {
    const { edges, notes } = read(...API, ...STORE, arrow([110, 30], [190, 30]));
    expect(edges).toEqual(["API -> Store"]);
    expect(notes).toEqual(["1 arrow is joined to the nearest shape, as it is not attached to one"]);
  });

  it("leaves out an arrow that ends too far away, or starts and ends at one shape", () => {
    const { edges, notes } = read(
      ...API,
      ...STORE,
      arrow([110, 30], [150, 30]),
      arrow([50, -5], [95, 30]),
    );
    expect(edges).toEqual([]);
    expect(notes).toEqual([
      "2 arrows are left out, as they are not joined to a shape at both ends",
    ]);
  });

  it("joins the nearest of two shapes, and the inner one of two that hold the end", () => {
    const { edges } = read(
      ...API,
      box("near", [115, 0, 40, 60]),
      text("Near", 105, 20),
      box("outer", [300, 0, 200, 200]),
      box("inner", [320, 20, 100, 60]),
      text("Inner", 340, 40),
      arrow([112, 50], [330, 50]),
    );
    expect(edges).toEqual(["Near -> Inner"]);
  });

  it("keeps what the author attached, wherever the arrow ends", () => {
    const { edges, notes } = read(
      ...API,
      ...STORE,
      arrow([210, 30], [90, 30], {
        startBinding: { elementId: "a" },
        endBinding: { elementId: "b" },
      }),
    );
    expect(edges).toEqual(["API -> Store"]);
    expect(notes).toEqual([]);
  });

  it("does not join a line by where it ends: it is mostly decoration", () => {
    const { edges, notes } = read(...API, ...STORE, arrow([100, 30], [200, 30], { type: "line" }));
    expect(edges).toEqual([]);
    expect(notes).toEqual(["1 line is left out, as it is not joined to a shape at both ends"]);
  });

  it("makes a node of text that stands alone when an arrow joins it", () => {
    const { nodes, edges } = read(
      ...API,
      text("Browser", 200, 20),
      text("Phone", 200, 200, { id: "phone" }),
      text("Just a remark", 500, 500),
      arrow([190, 30], [100, 30]),
      arrow([0, 0], [1, 1], {
        startBinding: { elementId: "phone" },
        endBinding: { elementId: "text API" },
      }),
    );
    expect(nodes).toEqual(["API", "Browser", "Phone"]);
    // An arrow attached to a shape's name is attached to the shape.
    expect(edges).toEqual(["Browser -> API", "Phone -> API"]);
  });

  it("makes a group of a shape around others, with its own text as its name", () => {
    expect(read(box("g", [-20, -60, 400, 200]), text("Backend", 0, -50), ...API, ...STORE)).toEqual(
      {
        nodes: ["API in Backend", "Store in Backend"],
        edges: [],
        zones: ["Backend"],
        notes: [],
      },
    );
  });

  it("puts a node in the innermost group, and leaves out a group with only groups in it", () => {
    const { nodes, zones, notes } = read(
      box("cloud", [-100, -200, 900, 600]),
      text("Cloud", -90, -190),
      box("g", [-20, -60, 400, 200]),
      text("Backend", 0, -50),
      ...API,
      ...STORE,
    );
    expect(nodes).toEqual(["API in Backend", "Store in Backend"]);
    expect(zones).toEqual(["Backend"]);
    expect(notes).toEqual(['1 group is left out, as it holds only other groups: "Cloud"']);
  });

  it("names a group without a name, and takes a nameless box round one shape as that shape", () => {
    const { nodes, edges, zones, notes } = read(
      box("g", [-20, -20, 400, 100]),
      ...API,
      ...STORE,
      box("frame", [580, -20, 140, 100]),
      box("c", [600, 0, 100, 60]),
      text("Mail", 620, 20),
      arrow([300, 30], [580, 30]),
    );
    expect(zones).toEqual(["Group 1"]);
    expect(nodes).toEqual(["API in Group 1", "Store in Group 1", "Mail"]);
    expect(edges).toEqual(["Store -> Mail"]);
    expect(notes).toEqual([
      '1 group has no name, so it is "Group 1"',
      "1 arrow is joined to the nearest shape, as it is not attached to one",
    ]);
  });

  it("stands a node in for a group that an arrow joins", () => {
    const { nodes, edges, notes } = read(
      box("g", [-20, -60, 140, 200]),
      text("Backend", 0, -50),
      ...API,
      ...STORE,
      arrow([200, 30], [120, 30], { endBinding: { elementId: "g" } }),
    );
    expect(nodes).toEqual(["Backend in Backend", "API in Backend", "Store"]);
    expect(edges).toEqual(["Store -> Backend"]);
    expect(notes).toContain(
      '1 group is joined by an arrow, so a node in it stands for it: "Backend"',
    );
  });

  it("keeps the frame a shape is in, unless a group in it holds the shape", () => {
    const { nodes, zones } = read(
      { id: "f", type: "frame", name: "Shop", x: -100, y: -100, width: 900, height: 400 },
      box("a", [0, 0, 100, 60], { frameId: "f" }),
      text("API", 20, 20, { frameId: "f" }),
      box("g", [180, -40, 200, 140], { frameId: "f" }),
      text("Data", 190, -35, { frameId: "f" }),
      box("b", [200, 0, 100, 60], { frameId: "f" }),
      text("Store", 220, 20, { frameId: "f" }),
    );
    expect(zones).toEqual(["Shop", "Data"]);
    expect(nodes).toEqual(["API in Shop", "Store in Data"]);
  });

  it("leaves out a shape with neither a name nor an arrow, and names one that has an arrow", () => {
    const { nodes, notes } = read(
      ...API,
      box("dot", [50, 200, 5, 5]),
      box("dash", [80, 200, 5, 5]),
      box("nameless", [200, 0, 100, 60]),
      arrow([100, 30], [200, 30]),
    );
    expect(nodes).toEqual(["API", "rectangle 2"]);
    expect(notes).toEqual([
      '1 shape has no name, so it is "rectangle 2"',
      "2 shapes are left out, as they have no name and no arrow",
      "1 arrow is joined to the nearest shape, as it is not attached to one",
    ]);
  });

  it("says why when no shape has a name or an arrow", () => {
    const result = drawn(box("a", [0, 0, 10, 10]), box("b", [50, 0, 10, 10]), text("Far", 500, 0));
    expect(result.ok ? [] : result.errors).toEqual([
      {
        path: "nodes",
        message: "no shape has a name or an arrow: write each shape's name on it",
      },
    ]);
  });

  it("puts what is alike in one note, naming the first three", () => {
    const { notes } = read(
      ...API,
      ...["One", "Two", "Three", "Four", "Five"].map((words, i) => text(words, 500, 100 * i)),
      ...["p", "q"].map((id) => ({ id, type: "freedraw" })),
    );
    expect(notes).toEqual([
      '5 texts are left out, as they are not on a shape or an arrow: "One", "Two", "Three" and 2 more',
      "2 freedraws are left out, as only rectangles, ellipses, diamonds, arrows, lines and frames are read",
    ]);
  });

  it("gives only the start of a long text in a note", () => {
    const { notes } = read(...API, text(`Requirements: ${"many more words ".repeat(20)}`, 500, 0));
    expect(notes).toEqual([
      '1 text is left out, as it is not on a shape or an arrow: "Requirements: many more words many more…"',
    ]);
  });

  it("takes for a group's name only text above or below all that is in it", () => {
    const inner = (y: number, name: string) => [
      box(name, [20, y, 100, 60]),
      text(name, 40, y + 20),
    ];
    const between = read(
      box("g", [0, 0, 300, 400]),
      ...inner(20, "API"),
      text("in between", 40, 150),
      ...inner(200, "Store"),
    );
    expect(between.zones).toEqual(["Group 1"]);
    expect(between.notes).toContain(
      '1 text is left out, as it is not on a shape or an arrow: "in between"',
    );
    const below = read(
      box("g", [0, 0, 300, 400]),
      ...inner(20, "API"),
      ...inner(200, "Store"),
      text("Backend", 40, 370),
    );
    expect(below.zones).toEqual(["Backend"]);
  });

  it("takes a named shape round one nameless one, such as an icon, as one shape", () => {
    const { nodes, edges, zones } = read(
      ...API,
      box("b", [200, 0, 100, 100]),
      box("icon", [230, 10, 30, 30]),
      text("Store", 220, 70),
      arrow([100, 30], [230, 25], { endBinding: { elementId: "icon" } }),
    );
    expect(nodes).toEqual(["API", "Store"]);
    expect(zones).toEqual([]);
    expect(edges).toEqual(["API -> Store"]);
  });

  it("leaves out the numbers of steps, unless an arrow is attached to one", () => {
    const badge = (id: string, x: number, y: number) => [
      box(id, [x, y, 30, 30], { type: "ellipse" }),
      text(id, x - 15, y + 5),
    ];
    const { nodes, edges, notes } = read(
      ...API,
      ...STORE,
      // On the arrow's way, and in a corner of a shape.
      ...badge("1", 105, 0),
      ...badge("2", 0, 0),
      ...badge("3", 0, 300),
      arrow([110, 30], [190, 30]),
      arrow([0, 200], [15, 299], {
        startBinding: { elementId: "a" },
        endBinding: { elementId: "3" },
      }),
    );
    expect(nodes).toEqual(["API", "Store", "3"]);
    expect(edges).toEqual(["API -> Store", "API -> 3"]);
    expect(notes).toEqual([
      "2 step numbers are left out",
      "1 arrow is joined to the nearest shape, as it is not attached to one",
    ]);
  });

  it("makes no node of text alone when that is what makes too many", () => {
    const many = Array.from({ length: MAX_GRAPH_NODES }, (_, i) => [
      box(`${i}`, [200 * i, 0, 100, 60]),
      text(`Part ${"abcdefghijklmnopqrstuvwxyz"[i % 26]}${i}`, 200 * i + 20, 20),
    ]).flat();
    const { nodes, notes } = read(...many, text("Browser", 0, 200), arrow([30, 195], [50, 60]));
    expect(nodes).toHaveLength(MAX_GRAPH_NODES);
    expect(notes).toEqual([
      "1 arrow is left out, as it is not joined to a shape at both ends",
      '1 text is left out, as it is not on a shape or an arrow: "Browser"',
    ]);
  });

  it("takes numbers for names when no shape has words", () => {
    const { nodes, edges } = read(
      box("a", [0, 0, 100, 60]),
      text("10", 20, 20),
      box("b", [200, 0, 100, 60]),
      text("20", 220, 20, { containerId: "b" }),
      arrow([105, 30], [195, 30]),
    );
    expect(nodes).toEqual(["10", "20"]);
    expect(edges).toEqual(["10 -> 20"]);
  });

  it("does not move an arrow from the picture it is attached to, but to the shape that is under it", () => {
    const image = (id: string, x: number) => ({ ...box(id, [x, 10, 30, 30]), type: "image" });
    const to = (id: string) => ({ endBinding: { elementId: id } });
    const { edges } = read(
      ...API,
      ...STORE,
      image("beside", 165),
      image("on", 260),
      arrow([100, 30], [165, 30], to("beside")),
      arrow([100, 40], [260, 30], to("on")),
    );
    expect(edges).toEqual(["API -> Store"]);
  });

  it("finds an arrow's end by its place when what it was attached to is deleted, and skips one point", () => {
    const { edges } = read(
      ...API,
      ...STORE,
      box("gone", [150, 0, 40, 60], { isDeleted: true }),
      arrow([100, 30], [195, 30], { endBinding: { elementId: "gone" } }),
      { id: "dot", type: "arrow", x: 100, y: 30, points: [[0, 0]] },
      { id: "none", type: "arrow", x: 100, y: 30 },
    );
    expect(edges).toEqual(["API -> Store"]);
  });
});
