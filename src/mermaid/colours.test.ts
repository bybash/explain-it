import { describe, expect, it } from "vitest";
import type { Graph } from "../schema/graph.ts";
import type { Diagram } from "./diagram.ts";
import { diagramToGraph } from "./parse.ts";

type Node = Diagram["nodes"][number];

const box = (id: string, more: Partial<Node> = {}): Node => ({
  id,
  label: id,
  shape: "square",
  ...more,
});
const group = (id: string, ...members: string[]) => ({ id, title: id, members });

const read = (part: Partial<Diagram>, previous?: Graph) => {
  const result = diagramToGraph(
    { type: "flowchart", nodes: [], edges: [], subgraphs: [], ...part },
    { previous },
  );
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
};
const colours = (
  things: readonly { readonly id: string; readonly category?: string | undefined }[],
) => Object.fromEntries(things.map((t) => [t.id, t.category]));

describe("the colours of a new diagram (decision 129)", () => {
  it("gives each group and its nodes a colour of their own, and leaves arrows alone", () => {
    const { graph, fillsKept } = read({
      nodes: [box("a", { fill: "#f00" }), box("b"), box("c", { shape: "cylinder" }), box("d")],
      edges: [{ from: "a", to: "c", arrow: "plain" }],
      subgraphs: [group("one", "a", "b"), group("two", "c")],
    });
    expect(colours(graph.zones)).toEqual({ one: "c1", two: "c2" });
    expect(colours(graph.nodes)).toEqual({ a: "c1", b: "c1", c: "c2", d: undefined });
    expect(graph.edges[0]).not.toHaveProperty("category");
    // Groups win over the author's own colours, so those are still named as left out.
    expect([...fillsKept]).toEqual([]);
  });

  it("starts with the colours no other node has by its kind", () => {
    const { graph } = read({
      nodes: [box("visitor", { shape: "stadium" }), box("a"), box("b")],
      subgraphs: [group("one", "a"), group("two", "b")],
    });
    // An actor is c1 unless told otherwise.
    expect(colours(graph.zones)).toEqual({ one: "c2", two: "c3" });
    expect(colours(graph.nodes).visitor).toBeUndefined();
  });

  it("uses the six colours again after the sixth group", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"];
    const { graph } = read({
      nodes: ids.map((id) => box(id)),
      subgraphs: ids.map((id) => group(`in_${id}`, id)),
    });
    expect(graph.nodes.map((n) => n.category)).toEqual(["c1", "c2", "c3", "c4", "c5", "c6", "c1"]);
  });

  it("does not count a group with no node of its own", () => {
    const { graph } = read({
      nodes: [box("a"), box("b")],
      subgraphs: [group("outer", "inner"), group("inner", "a")],
    });
    expect(colours(graph.nodes)).toEqual({ a: undefined, b: undefined });
    expect(colours(graph.zones)).toEqual({ outer: undefined, inner: undefined });
  });

  it("keeps apart the nodes the author coloured, when there are no groups to go by", () => {
    const { graph, fillsKept } = read({
      nodes: [
        box("a", { fill: "#f00" }),
        box("b"),
        box("c", { fill: "#0f0" }),
        box("d", { fill: "#f00" }),
      ],
      subgraphs: [group("only", "a", "b", "c", "d")],
    });
    expect(colours(graph.nodes)).toEqual({ a: "c1", b: undefined, c: "c2", d: "c1" });
    expect([...fillsKept]).toEqual(["a", "c", "d"]);
  });

  it("does nothing with one colour on every node", () => {
    const { graph, fillsKept } = read({
      nodes: [box("a", { fill: "#eee" }), box("b", { fill: "#eee" })],
    });
    expect(colours(graph.nodes)).toEqual({ a: undefined, b: undefined });
    expect([...fillsKept]).toEqual([]);
  });

  it("leaves a graph that exists as it is", () => {
    const previous: Graph = {
      version: 1,
      title: "T",
      nodes: [
        { id: "a", label: "a", kind: "service", category: "c5" },
        { id: "b", label: "Redis", kind: "service" },
      ],
      edges: [],
      zones: [],
    };
    const { graph, fillsKept } = read(
      {
        nodes: [
          box("a", { fill: "#f00" }),
          box("b", { label: "Redis" }),
          box("c", { label: "User" }),
        ],
        subgraphs: [group("one", "a"), group("two", "b")],
      },
      previous,
    );
    expect(colours(graph.nodes)).toEqual({ a: "c5", b: undefined, c: undefined });
    expect(colours(graph.zones)).toEqual({ one: undefined, two: undefined });
    expect(graph.nodes.map((n) => n.kind)).toEqual(["service", "service", "service"]);
    expect([...fillsKept]).toEqual([]);
  });
});

describe("the kind of a plain box that is named for one", () => {
  const kind = (label: string, shape: string | null = "square") =>
    read({ nodes: [box("x", { label, shape })] }).graph.nodes[0]?.kind;

  it("knows a database and a person by the whole of the name", () => {
    for (const name of [
      "Redis",
      "redis:7-alpine",
      "Redis 2",
      "🐘 PostgreSQL",
      "Postgres DB",
      "MongoDB",
      "MySQL\nDatabase",
      "database",
    ])
      expect(kind(name), name).toBe("database");
    for (const name of ["User", "users", "👤 Customer", "Admin"])
      expect(kind(name), name).toBe("actor");
  });

  it("does not go by a part of a name", () => {
    for (const name of [
      "Save to MongoDB",
      "Return to User",
      "User service",
      "Redis client",
      "Database migrations",
      "Users.email",
      "Token bucket",
      "/users",
      "/admin",
      ".db",
      "db:migrate",
      "user:password",
      "user:123",
      "👤",
    ])
      expect(kind(name), name).toBe("service");
  });

  it("goes by the shape when that says a kind", () => {
    expect(kind("Redis", "subroutine")).toBe("queue");
    expect(kind("User", "hexagon")).toBe("external");
    expect(kind("Redis", null)).toBe("database");
    const round = read({ nodes: [box("x", { label: "Redis", shape: "round" })] });
    expect(round.graph.nodes[0]?.kind).toBe("database");
    expect(round.notes).toEqual([]);
  });

  it("knows a plain box in Mermaid's newer way of writing one", () => {
    expect(kind("Redis", "rect")).toBe("database");
    expect(kind("User", "rounded")).toBe("actor");
  });

  it("does not go by the name of a group, for the node that stands for it", () => {
    const { graph } = read({
      nodes: [box("a"), box("b"), box("one", { shape: null }), box("two", { shape: null })],
      edges: [{ from: "one", to: "two", arrow: "plain" }],
      subgraphs: [
        { id: "one", title: "Database", members: ["a"] },
        { id: "two", title: "Users", members: ["b"] },
      ],
    });
    expect(graph.nodes.map((n) => n.kind)).toEqual(["service", "service", "service", "service"]);
    // It has its group's colour, as the others in it do.
    expect(graph.nodes.filter((n) => n.zone === "one").map((n) => n.category)).toEqual([
      "c1",
      "c1",
    ]);
  });
});
