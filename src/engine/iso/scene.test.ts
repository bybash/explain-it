import { describe, expect, it } from "vitest";
import { formatErrors } from "../../schema/errors.ts";
import { type Graph, type GraphNode, NODE_KINDS } from "../../schema/graph.ts";
import { project } from "./project.ts";
import { buildScene, type Positions, type Scene } from "./scene.ts";

const view = { scale: 40, originX: 960, originY: 200 };

const graphOf = (nodes: GraphNode[], zones: Graph["zones"] = []): Graph => ({
  version: 1,
  title: "Test",
  nodes,
  edges: [],
  zones,
});

const node = (id: string, kind: GraphNode["kind"] = "service", zone?: string): GraphNode =>
  zone === undefined ? { id, label: id, kind } : { id, label: id, kind, zone };

const sceneOf = (graph: Graph, positions: Positions): Scene => {
  const result = buildScene(graph, positions, view);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
};

const at = (x: number, y: number, z: number) => project({ x, y, z }, view);

describe("buildScene: nodes", () => {
  it("stands a node's object on the middle of its place, whose room is square", () => {
    const [app] = sceneOf(graphOf([node("app")]), { app: { x: 2, y: 3 } }).nodes;
    if (!app) throw new Error("no node");
    // A service's position is the corner of a 3 by 2.6 box.
    expect(app.footprint).toEqual({ x: 2, y: 2.8, w: 3, d: 3 });
    const middle = at(3.5, 4.3, 0);
    expect(app.object.x).toBeCloseTo(middle.x, 9);
    // The object stands on its platform, a little above the floor.
    expect(app.object.y).toBeLessThan(middle.y);
    expect(app.object.y).toBeGreaterThan(middle.y - 10);
  });

  it("lays bands from corner to corner on a proposed node's floor, at any angle, and on no other", () => {
    const graph = graphOf([node("app")]);
    const drawn = (status?: "new" | "proposed", elevation?: number) => {
      const seen = elevation === undefined ? view : { ...view, elevation };
      const scene = buildScene(graph, { app: { x: 0, y: 0 } }, seen, status ? { app: status } : {});
      if (!scene.ok) throw new Error("no scene");
      const [app] = scene.value.nodes;
      if (!app) throw new Error("no node");
      return app;
    };
    const plain = drawn();
    expect(drawn("new").object).toEqual(plain.object);
    expect(drawn("new").status).toBe("new");
    const proposed = drawn("proposed");
    // The checks and the names measure the same node.
    expect(proposed.outline).toEqual(plain.outline);
    expect(proposed.reach).toEqual(plain.reach);
    for (const elevation of [undefined, 25, 50]) {
      const more = drawn("proposed", elevation).object.base.length;
      const bands = drawn("proposed", elevation).object.base.filter(
        (m) => m.stroke === "none" && m.tag === "polygon",
      );
      expect(bands).toHaveLength(7);
      expect(more).toBeGreaterThan(drawn(undefined, elevation).object.base.length);
      const xs = bands.map(({ attributes }) =>
        String(attributes.points)
          .split(" ")
          .map((p) => Number(p.split(",")[0])),
      );
      // Upright on screen: each has two sides, 7 floor units apart, and they lie the same to the left and right.
      const sides = xs.map((x) => [Math.min(...x), Math.max(...x)] as const);
      for (const [left, right] of sides)
        expect(right - left).toBeCloseTo(7 * Math.SQRT1_2 * Math.sqrt(1.5), 1);
      expect(sides.reduce((sum, [l, r]) => sum + l + r, 0)).toBeCloseTo(0, 6);
    }
  });

  it("gives each node the outline of what it draws, within its own room at the sides", () => {
    const graph = graphOf(NODE_KINDS.map((kind, i) => node(`n${i}`, kind)));
    const positions = Object.fromEntries(NODE_KINDS.map((_, i) => [`n${i}`, { x: i * 5, y: 0 }]));
    for (const { outline, footprint } of sceneOf(graph, positions).nodes) {
      const { x, y, w, d } = footprint;
      const xs = outline.map((p) => p.x);
      expect(Math.min(...xs)).toBeGreaterThan(at(x, y + d, 0).x);
      expect(Math.max(...xs)).toBeLessThan(at(x + w, y, 0).x);
      expect(Math.max(...outline.map((p) => p.y))).toBeLessThan(at(x + w, y + d, 0).y);
    }
  });

  it("puts an icon the object cannot show on the node's tag, and no other", () => {
    const graph = graphOf([
      { ...node("registry", "database"), icon: "package" },
      { ...node("mail", "external"), icon: "mail" },
      node("db", "database"),
    ]);
    const positions = { registry: { x: 0, y: 0 }, mail: { x: 5, y: 0 }, db: { x: 10, y: 0 } };
    const icons = Object.fromEntries(sceneOf(graph, positions).nodes.map((n) => [n.id, n.tagIcon]));
    expect(icons).toEqual({ registry: "package", mail: undefined, db: undefined });
  });
});

describe("buildScene: depth order", () => {
  const order = (graph: Graph, positions: Positions) =>
    sceneOf(graph, positions).nodes.map((n) => n.id);

  it("draws a box behind along x first, whatever the graph order", () => {
    const graph = graphOf([node("front"), node("back")]);
    expect(order(graph, { front: { x: 5, y: 0 }, back: { x: 0, y: 0 } })).toEqual([
      "back",
      "front",
    ]);
  });

  it("draws a box behind along y first", () => {
    const graph = graphOf([node("front"), node("back")]);
    expect(order(graph, { front: { x: 0, y: 4 }, back: { x: 1, y: 0 } })).toEqual([
      "back",
      "front",
    ]);
  });

  it("orders boxes that overlap along x by their y separation", () => {
    // The footprints overlap along x, so only y decides: the actor is in front.
    const graph = graphOf([node("actor", "actor"), node("queue", "queue")]);
    expect(order(graph, { actor: { x: 0, y: 3.5 }, queue: { x: -1, y: 0 } })).toEqual([
      "queue",
      "actor",
    ]);
  });

  it("orders a chain listed backwards", () => {
    const graph = graphOf([node("c"), node("b"), node("a")]);
    const positions = { a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, c: { x: 4, y: 4 } };
    expect(order(graph, positions)).toEqual(["a", "b", "c"]);
  });
});

describe("buildScene: errors", () => {
  it("names nodes without a position and positions without a node", () => {
    const result = buildScene(
      graphOf([node("app"), node("db", "database")]),
      {
        app: { x: 0, y: 0 },
        cache: { x: 4, y: 0 },
      },
      view,
    );
    expect(result.ok ? [] : formatErrors(result.errors)).toEqual([
      'positions.db: missing position for node "db"',
      'positions.cache: unknown node "cache"',
    ]);
  });
});

describe("buildScene: zones", () => {
  const graph = graphOf(
    [node("app", "service", "backend"), node("db", "database", "backend"), node("user", "actor")],
    [
      { id: "backend", label: "Backend" },
      { id: "empty", label: "Empty" },
    ],
  );
  const scene = sceneOf(graph, { app: { x: 0, y: 0 }, db: { x: 5, y: 1 }, user: { x: 0, y: 8 } });

  it("draws a flat platform enclosing its members' room with an even margin", () => {
    const [backend] = scene.zones;
    if (!backend) throw new Error("no zone");
    const members = scene.nodes
      .filter((n) => n.id === "app" || n.id === "db")
      .map((n) => n.footprint);
    const { x, y, w, d } = backend.rect;
    const margins = [
      Math.min(...members.map((b) => b.x)) - x,
      Math.min(...members.map((b) => b.y)) - y,
      x + w - Math.max(...members.map((b) => b.x + b.w)),
      y + d - Math.max(...members.map((b) => b.y + b.d)),
    ];
    expect(margins[0]).toBeGreaterThan(0);
    for (const margin of margins) expect(margin).toBeCloseTo(margins[0] ?? 0, 10);
    expect(backend.polygon).toEqual([
      at(x, y, 0),
      at(x + w, y, 0),
      at(x + w, y + d, 0),
      at(x, y + d, 0),
    ]);
    expect(backend.label).toBe("Backend");
  });

  it("leaves out zones with no members", () => {
    expect(scene.zones.map((zone) => zone.id)).toEqual(["backend"]);
  });
});

describe("buildScene: floor", () => {
  const scene = sceneOf(graphOf([node("a"), node("b")]), { a: { x: 0, y: 0 }, b: { x: 6, y: 3 } });

  it("places dots on a half-unit grid on the floor, major on whole units", () => {
    expect(scene.floor.length).toBeGreaterThan(0);
    for (const dot of scene.floor) {
      expect(Number.isInteger(dot.grid.x * 2) && Number.isInteger(dot.grid.y * 2)).toBe(true);
      expect(dot.major).toBe(Number.isInteger(dot.grid.x) && Number.isInteger(dot.grid.y));
      expect(dot.at).toEqual(at(dot.grid.x, dot.grid.y, 0));
    }
  });

  it("reaches beyond every node", () => {
    const xs = scene.floor.map((dot) => dot.grid.x);
    const ys = scene.floor.map((dot) => dot.grid.y);
    for (const { footprint: box } of scene.nodes) {
      expect(Math.min(...xs)).toBeLessThan(box.x);
      expect(Math.min(...ys)).toBeLessThan(box.y);
      expect(Math.max(...xs)).toBeGreaterThan(box.x + box.w);
      expect(Math.max(...ys)).toBeGreaterThan(box.y + box.d);
    }
  });

  it("fades from the middle to nothing at the corners", () => {
    const opacities = scene.floor.map((dot) => dot.opacity);
    expect(Math.min(...opacities)).toBe(0);
    expect(Math.max(...opacities)).toBeGreaterThan(0.8);
    expect(Math.max(...opacities)).toBeLessThanOrEqual(1);
  });
});

describe("buildScene: style", () => {
  const styleOf = (graph: Graph, positions: Positions) =>
    sceneOf(graph, positions).nodes.map(({ id, category, icon }) => ({ id, category, icon }));

  it("gives a node without a category or icon its kind's", () => {
    const graph = graphOf([node("user", "actor"), node("db", "database")]);
    expect(styleOf(graph, { user: { x: 0, y: 0 }, db: { x: 5, y: 0 } })).toEqual([
      { id: "user", category: "c1", icon: "user" },
      { id: "db", category: "c2", icon: "database" },
    ]);
  });

  it("gives every kind a category and an icon", () => {
    const graph = graphOf(NODE_KINDS.map((kind, i) => node(`n${i}`, kind)));
    const positions = Object.fromEntries(NODE_KINDS.map((_, i) => [`n${i}`, { x: i * 5, y: 0 }]));
    for (const style of styleOf(graph, positions)) {
      expect(style.category).toMatch(/^[a-z]/);
      expect(style.icon).toMatch(/^[a-z]/);
    }
  });

  it("keeps a node's own category and icon", () => {
    const graph = graphOf([{ ...node("app"), category: "c4", icon: "rocket" }]);
    expect(styleOf(graph, { app: { x: 0, y: 0 } })).toEqual([
      { id: "app", category: "c4", icon: "rocket" },
    ]);
  });

  it("colours a zone with the accent unless it names a category", () => {
    const graph = graphOf(
      [node("a", "service", "plain"), node("b", "service", "named")],
      [
        { id: "plain", label: "Plain" },
        { id: "named", label: "Named", category: "c3" },
      ],
    );
    const zones = sceneOf(graph, { a: { x: 0, y: 0 }, b: { x: 8, y: 0 } }).zones;
    expect(zones.map(({ id, category }) => ({ id, category }))).toEqual([
      { id: "plain", category: "accent" },
      { id: "named", category: "c3" },
    ]);
  });
});
