import { describe, expect, it } from "vitest";
import { type GraphNode, NODE_KINDS } from "../../../schema/graph.ts";
import { project, type View } from "../project.ts";
import { buildScene, type NodeShape } from "../scene.ts";
import type { Mark } from "./marks.ts";
import { type NodeObject, nodeObject } from "./object.ts";
import { ICON_OBJECTS } from "./select.ts";

const ELEVATIONS = [undefined, 25, 30, 50];
const viewFrom = (elevation?: number): View => ({
  scale: 40,
  originX: 960,
  originY: 200,
  elevation,
});

const nodeFrom = (view: View, node: Partial<GraphNode> = {}): NodeShape => {
  const scene = buildScene(
    {
      version: 1,
      title: "Test",
      nodes: [{ id: "app", label: "App", kind: "service", ...node }],
      edges: [],
      zones: [],
    },
    { app: { x: 2, y: 3 } },
    view,
  );
  const shape = scene.ok ? scene.value.nodes[0] : undefined;
  if (!shape) throw new Error("no node");
  return shape;
};

/** Where the middle of a node's footprint is on the floor, in pixels. */
const floorCentre = ({ box }: NodeShape, view: View, dx = 0, dy = 0) =>
  project({ x: box.x + box.w / 2 + dx, y: box.y + box.d / 2 + dy, z: 0 }, view);

const all = (marks: readonly Mark[]): Mark[] =>
  marks.flatMap((mark) => [mark, ...all(mark.children ?? [])]);

/** The corners of a polygon mark, in the pixels the scene is drawn in. */
const corners = (object: NodeObject, mark: Mark) =>
  String(mark.attributes.points)
    .split(" ")
    .map((pair) => {
      const [x = Number.NaN, y = Number.NaN] = pair.split(",").map(Number);
      return { x: object.x + x * object.scale, y: object.y + y * object.scale };
    });

describe("nodeObject", () => {
  it("stands on the middle of the node's footprint, from every angle", () => {
    for (const elevation of ELEVATIONS) {
      const view = viewFrom(elevation);
      for (const kind of NODE_KINDS) {
        const node = nodeFrom(view, { kind });
        const object = nodeObject(node, { platform: false });
        const centre = floorCentre(node, view);
        expect(object.x).toBeCloseTo(centre.x, 6);
        expect(object.y).toBeCloseTo(centre.y, 6);
      }
    }
  });

  it("puts the same thin square platform under every kind, lying on the floor", () => {
    const half = 34 / 24;
    for (const elevation of ELEVATIONS) {
      const view = viewFrom(elevation);
      for (const kind of NODE_KINDS) {
        const node = nodeFrom(view, { kind });
        const object = nodeObject(node, { platform: true });
        const points = object.marks.slice(0, 3).flatMap((mark) => corners(object, mark));
        const near = floorCentre(node, view, half, half);
        const right = floorCentre(node, view, half, -half);
        // Within a pixel: the approved drawing lifts the tile slightly at steep angles.
        expect(Math.abs(Math.max(...points.map((p) => p.y)) - near.y)).toBeLessThan(1);
        expect(Math.max(...points.map((p) => p.x))).toBeCloseTo(right.x, 6);
      }
    }
  });

  it("draws a bare object larger, without the platform", () => {
    const node = nodeFrom(viewFrom());
    const on = nodeObject(node, { platform: true });
    const bare = nodeObject(node, { platform: false });
    expect(bare.scale).toBeGreaterThan(on.scale);
    expect(bare.marks).toEqual(on.marks.slice(3));
  });

  it("stacks three discs for a database and sets three separate blocks in a row for a queue", () => {
    const view = viewFrom();
    const database = nodeObject(nodeFrom(view, { kind: "database" }), { platform: false });
    expect(all(database.marks).filter((m) => m.fill === "gradient")).toHaveLength(3);

    const queue = nodeObject(nodeFrom(view, { kind: "queue" }), { platform: false });
    const tops = queue.marks.filter((m) => m.fill === 3).map((m) => corners(queue, m));
    const [first = [], second = [], third = []] = tops;
    expect(tops).toHaveLength(3);
    const reach = (points: typeof first) => points.map((p) => p.x);
    expect(Math.min(...reach(second))).toBeGreaterThan(Math.min(...reach(first)));
    expect(Math.min(...reach(third))).toBeGreaterThan(Math.min(...reach(second)));
  });

  it("stamps a service's own icon on its stack, and a server when Lucide has no such icon", () => {
    const view = viewFrom();
    const stamp = (icon: string) => {
      const node = { ...nodeFrom(view), icon };
      return nodeObject(node, { platform: true }).marks.at(-1);
    };
    expect(stamp("rocket")?.children?.length).toBeGreaterThan(0);
    expect(stamp("rocket")).not.toEqual(stamp("server"));
    expect(stamp("no-such-icon")).toEqual(stamp("server"));
  });

  it("leaves the colour to the node: the drawing is the same in every category", () => {
    const view = viewFrom();
    const drawn = (category: string) =>
      nodeObject(nodeFrom(view, { category }), { platform: true });
    expect(drawn("c1")).toEqual(drawn("c5"));
  });
});

describe("nodeObject: what an icon shows", () => {
  /** One icon for each of the nine objects. */
  const icons = [...new Map([...ICON_OBJECTS].map(([icon, name]) => [name, icon])).values()];

  it("draws sixteen different objects, the same each time, from every angle", () => {
    for (const elevation of ELEVATIONS) {
      const view = viewFrom(elevation);
      const drawn = () =>
        [
          ...NODE_KINDS.map((kind) => nodeFrom(view, { kind })),
          ...icons.map((icon) => nodeFrom(view, { icon })),
        ].map((node) => JSON.stringify(nodeObject(node, { platform: true })));
      expect(new Set(drawn()).size).toBe(16);
      expect(drawn()).toEqual(drawn());
      // JSON writes a number that is not finite as null; a path or matrix spells it out.
      expect(drawn().join()).not.toMatch(/null|NaN|Infinity|undefined/);
    }
  });

  it("draws the same thing for the app's own service and an outside provider", () => {
    const view = viewFrom();
    const marks = (kind: GraphNode["kind"]) =>
      nodeObject(nodeFrom(view, { kind, icon: "mail" }), { platform: true }).marks;
    expect(marks("service")).toEqual(marks("external"));
  });

  it("sets both ends of the padlock's shackle in its sockets, halfway back on the lid", () => {
    for (const elevation of ELEVATIONS) {
      const lock = nodeObject(nodeFrom(viewFrom(elevation), { icon: "lock" }), { platform: true });
      const body = lock.marks.find((m) => m.children?.some((c) => c.tag === "ellipse"));
      const sockets = (body?.children ?? []).filter((c) => c.tag === "ellipse");
      const arches = (body?.children ?? []).filter((c) => /A/.test(String(c.attributes.d)));
      expect(sockets.map((s) => [s.attributes.cx, s.attributes.cy])).toEqual([
        [-13, -32],
        [13, -32],
      ]);
      expect(arches).toHaveLength(2);
      for (const arch of arches) expect(arch.attributes.d).toMatch(/^M-13 -32V.* 13 -45V-32$/);

      // The lid's corners, in the same space as the sockets: its middle is between them.
      const lid = String(body?.children?.[0]?.attributes.d)
        .slice(1, -1)
        .split("L")
        .map((corner) => corner.split(",").map(Number));
      const middle = [0, 1].map((axis) => lid.reduce((sum, c) => sum + (c[axis] ?? 0), 0) / 4);
      expect(middle[0]).toBeCloseTo(0, 6);
      expect(middle[1]).toBeCloseTo(-32, 6);
    }
  });

  it("hangs the bell's clapper behind its rim, showing below it", () => {
    for (const elevation of ELEVATIONS) {
      const bell = nodeObject(nodeFrom(viewFrom(elevation), { icon: "bell" }), { platform: true });
      const clapper = bell.marks.findLastIndex((m) => m.tag === "circle");
      const [dome, rim] = bell.marks.slice(clapper + 1);
      expect(dome?.fill).toBe("gradient");
      const { cy, r } = bell.marks[clapper]?.attributes ?? {};
      // The rim is an ellipse around y = -5, with a 4-unit lip below.
      const flat = Number(String(rim?.attributes.d).match(/a24 ([\d.]+)/)?.[1]);
      const lip = -5 + 4 + flat;
      expect(Number(cy) - Number(r)).toBeLessThan(lip);
      expect(Number(cy) + Number(r)).toBeGreaterThan(lip + 3);
    }
  });
});
