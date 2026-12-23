import { describe, expect, it } from "vitest";
import type { Graph } from "../../schema/graph.ts";
import { edgeRoutes, fallbackRoute } from "./fallback.ts";

const box = (x: number, y: number, w = 2, d = 2) => ({ x, y, w, d });

describe("fallbackRoute", () => {
  it("runs straight along x between boxes side by side, in the middle of their shared depth", () => {
    expect(fallbackRoute(box(0, 0), box(5, 1))).toEqual([
      { x: 2, y: 1.5 },
      { x: 5, y: 1.5 },
    ]);
    expect(fallbackRoute(box(5, 1), box(0, 0))).toEqual([
      { x: 5, y: 1.5 },
      { x: 2, y: 1.5 },
    ]);
  });

  it("runs straight along y between boxes one behind the other", () => {
    expect(fallbackRoute(box(0, 0), box(1, 5))).toEqual([
      { x: 1.5, y: 2 },
      { x: 1.5, y: 5 },
    ]);
  });

  it("bends once between boxes apart on both axes: out along x, then into the target along y", () => {
    expect(fallbackRoute(box(0, 0), box(5, 5))).toEqual([
      { x: 2, y: 1 },
      { x: 6, y: 1 },
      { x: 6, y: 5 },
    ]);
    expect(fallbackRoute(box(5, 5), box(0, 0))).toEqual([
      { x: 5, y: 6 },
      { x: 1, y: 6 },
      { x: 1, y: 2 },
    ]);
  });

  it("bends rather than graze a corner when boxes share less than half a unit", () => {
    expect(fallbackRoute(box(0, 0), box(5, 1.8, 2, 3))).toEqual([
      { x: 2, y: 1 },
      { x: 6, y: 1 },
      { x: 6, y: 1.8 },
    ]);
  });

  it("never gives an empty route between boxes that touch", () => {
    expect(fallbackRoute(box(0, 0), box(2, 0))).toEqual([
      { x: 1, y: 1 },
      { x: 3, y: 1 },
    ]);
  });

  it("joins the centres with one bend when the boxes overlap, which the checks report", () => {
    expect(fallbackRoute(box(0, 0, 4, 4), box(2, 2, 4, 4))).toEqual([
      { x: 2, y: 2 },
      { x: 4, y: 2 },
      { x: 4, y: 4 },
    ]);
  });
});

describe("edgeRoutes", () => {
  const graph: Graph = {
    version: 1,
    title: "Two hops",
    nodes: [
      { id: "a", label: "A", kind: "service" },
      { id: "b", label: "B", kind: "service" },
      { id: "c", label: "C", kind: "service" },
    ],
    edges: [
      { id: "ab", from: "a", to: "b" },
      { id: "bc", from: "b", to: "c" },
    ],
    zones: [],
  };

  const routesFor = (
    positions: Record<string, { x: number; y: number }>,
    ab: { x: number; y: number }[] | null,
  ) => edgeRoutes(graph, { version: 1, positions, overrides: {}, routes: { ab, bc: null } });
  const near = (route: readonly { x: number; y: number }[] | undefined, expected: number[][]) => {
    expect(route).toHaveLength(expected.length);
    route?.forEach((p, i) => {
      expect(p.x).toBeCloseTo(expected[i]?.[0] ?? Number.NaN, 9);
      expect(p.y).toBeCloseTo(expected[i]?.[1] ?? Number.NaN, 9);
    });
  };
  // A service's middle is 1.5 and 1.3 from its position, and a platform reaches 17/12 from it.
  const reach = 17 / 12;

  it("keeps the layout's routes, ending on the platforms, and fills the dropped ones", () => {
    const routes = routesFor({ a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, c: { x: 5, y: 10 } }, [
      { x: 3, y: 1 },
      { x: 5, y: 1 },
    ]);
    near(routes.ab, [
      [1.5 + reach, 1],
      [6.5 - reach, 1],
    ]);
    near(routes.bc, [
      [6.5, 1.3 + reach],
      [6.5, 11.3 - reach],
    ]);
  });

  it("trims a saved route that ran to an older, smaller side, and keeps its bends", () => {
    const routes = routesFor({ a: { x: 0, y: 0 }, b: { x: 8, y: 8 }, c: { x: 20, y: 20 } }, [
      { x: 1.5, y: 2.6 },
      { x: 1.5, y: 9.3 },
      { x: 8, y: 9.3 },
    ]);
    near(routes.ab, [
      [1.5, 1.3 + reach],
      [1.5, 9.3],
      [9.5 - reach, 9.3],
    ]);
  });

  it("reattaches a saved line outside the narrower queue platforms", () => {
    const queues: Graph = {
      ...graph,
      nodes: graph.nodes.map((n) => ({ ...n, kind: "queue" as const })),
    };
    const routes = edgeRoutes(queues, {
      version: 1,
      positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 8 }, c: { x: 20, y: 20 } },
      overrides: {},
      routes: {
        ab: [
          { x: 3.3, y: 1.6 },
          { x: 3.3, y: 8 },
        ],
        bc: null,
      },
    });
    near(routes.ab, [
      [1.7, 0.8 + reach],
      [1.7, 8.8 - reach],
    ]);
  });

  it("moves a missed endpoint with its bend, keeping the next run horizontal", () => {
    const routes = routesFor({ a: { x: 0, y: 0 }, b: { x: 8, y: 8 }, c: { x: 20, y: 20 } }, [
      { x: 2.98, y: 2.6 },
      { x: 2.98, y: 9.3 },
      { x: 8, y: 9.3 },
    ]);
    near(routes.ab, [
      [1.5, 1.3 + reach],
      [1.5, 9.3],
      [9.5 - reach, 9.3],
    ]);
  });

  it("drops a bend the platform covers", () => {
    const routes = routesFor({ a: { x: 0, y: 0 }, b: { x: 8, y: 0 }, c: { x: 20, y: 20 } }, [
      { x: 1.5, y: 2.6 },
      { x: 1.5, y: 2.7 },
      { x: 8, y: 2.7 },
    ]);
    near(routes.ab, [
      [1.5 + reach, 2.7],
      [9.5 - reach, 2.7],
    ]);
  });

  it("moves a saved run out from behind an object taller than the box it was laid out for", () => {
    // c, a database at y 6, hides the floor behind it, where the long run passes at y 5.
    const hidden: Graph = {
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === "c" ? { ...n, kind: "database" as const } : n)),
    };
    const positions = { a: { x: 0, y: 0 }, b: { x: 20, y: 12 }, c: { x: 10, y: 6 } };
    const ab = [
      { x: 1.5, y: 2.7 },
      { x: 1.5, y: 5 },
      { x: 21.5, y: 5 },
      { x: 21.5, y: 12 },
    ];
    const routes = edgeRoutes(hidden, {
      version: 1,
      positions,
      overrides: {},
      routes: { ab, bc: null },
    });
    const [start, left, right, end] = routes.ab ?? [];
    expect([start?.x, left?.x, right?.x, end?.x]).toEqual([1.5, 1.5, 21.5, 21.5]);
    expect(left?.y).toBe(right?.y);
    // The database's room is y 5.8 to 8.8 and hides 0.9 behind it: 0.3 past that, on either side.
    expect(left?.y).toBeCloseTo(4.6, 1);
  });

  it("leaves a route alone between platforms that overlap, which the checks report", () => {
    const inside = [
      { x: 1.5, y: 1 },
      { x: 2, y: 1 },
    ];
    const routes = routesFor({ a: { x: 0, y: 0 }, b: { x: 0.5, y: 0 }, c: { x: 9, y: 9 } }, inside);
    expect(routes.ab).toEqual(inside);
  });
});
