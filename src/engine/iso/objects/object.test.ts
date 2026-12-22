import { describe, expect, it } from "vitest";
import { NODE_KINDS, type NodeKind } from "../../../schema/graph.ts";
import { KIND_STYLES } from "../../theme/kinds.ts";
import { MAX_LIFT } from "../motion.ts";
import { project, type View } from "../project.ts";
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

const CENTRE = { x: 3.5, y: 4.5 };

const objectOn = (
  view: View,
  { kind = "service", icon }: { kind?: NodeKind; icon?: string } = {},
  platform = true,
): NodeObject =>
  nodeObject({ kind, icon: icon ?? KIND_STYLES[kind].icon, centre: CENTRE }, view, { platform });

/** Where a point of the floor beside the middle of the node is, in pixels. */
const floorAt = (view: View, dx = 0, dy = 0) =>
  project({ x: CENTRE.x + dx, y: CENTRE.y + dy, z: 0 }, view);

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
  it("stands on the middle of its place, from every angle", () => {
    for (const elevation of ELEVATIONS) {
      const view = viewFrom(elevation);
      for (const kind of NODE_KINDS) {
        const object = objectOn(view, { kind }, false);
        const centre = floorAt(view);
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
        const object = objectOn(view, { kind });
        const points = object.base.slice(0, 3).flatMap((mark) => corners(object, mark));
        expect(Math.max(...points.map((p) => p.y))).toBeCloseTo(floorAt(view, half, half).y, 6);
        expect(Math.max(...points.map((p) => p.x))).toBeCloseTo(floorAt(view, half, -half).x, 6);
      }
    }
  });

  it("draws a bare object larger, without the platform", () => {
    const on = objectOn(viewFrom());
    const bare = objectOn(viewFrom(), {}, false);
    expect(bare.scale).toBeGreaterThan(on.scale);
    expect(bare.marks).toEqual(on.marks);
    expect(bare.base).toEqual(on.base.slice(3));
  });

  it("stacks three discs for a database and sets three separate blocks in a row for a queue", () => {
    const view = viewFrom();
    const database = objectOn(view, { kind: "database" }, false);
    expect(all(database.marks).filter((m) => m.fill === "gradient")).toHaveLength(3);

    const queue = objectOn(view, { kind: "queue" }, false);
    const tops = queue.marks.filter((m) => m.fill === 3).map((m) => corners(queue, m));
    const [first = [], second = [], third = []] = tops;
    expect(tops).toHaveLength(3);
    const reach = (points: typeof first) => points.map((p) => p.x);
    expect(Math.min(...reach(second))).toBeGreaterThan(Math.min(...reach(first)));
    expect(Math.min(...reach(third))).toBeGreaterThan(Math.min(...reach(second)));
  });

  it("stamps a service's own icon on its stack, and a server when Lucide has no such icon", () => {
    const stamp = (icon: string) => objectOn(viewFrom(), { icon }).stamp;
    expect(stamp("rocket")?.children?.length).toBeGreaterThan(0);
    expect(stamp("rocket")).not.toEqual(stamp("server"));
    expect(stamp("no-such-icon")).toEqual(stamp("server"));
  });
});

describe("nodeObject: outline", () => {
  const extent = (points: readonly { x: number; y: number }[]) => ({
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
  });

  it("reaches as high as its object lifts, with the platform where it was", () => {
    const { outline, reach, scale } = objectOn(viewFrom(), { icon: "lock" });
    expect(extent(reach).top).toBeCloseTo(extent(outline).top - MAX_LIFT * scale, 6);
    for (const side of ["left", "right", "bottom"] as const)
      expect(extent(reach)[side]).toBeCloseTo(extent(outline)[side], 6);
  });

  it("holds the platform, and rises to the top of what stands on it", () => {
    const view = viewFrom();
    const half = 34 / 24;
    const box = extent(objectOn(view, { icon: "lock" }).outline);
    // The platform's corners, and half its outline's width.
    expect(box.left).toBeCloseTo(floorAt(view, -half, half).x, -1);
    expect(box.right).toBeCloseTo(floorAt(view, half, -half).x, -1);
    expect(box.bottom).toBeCloseTo(floorAt(view, half, half).y, -1);
    // The shackle is a half circle of 13 units, 9 wide, from 45 units up a face that leans back:
    // worked out by hand, its top is 62.65 units above the platform, which is 3.5 units thick.
    const { scale } = objectOn(view);
    const platformTop = floorAt(view).y - 3.5 * Math.sqrt(2 / 3) * scale;
    expect((platformTop - box.top) / scale).toBeCloseTo(62.65, 0);
  });

  it("is convex, and low for low things: a document's stays under a service's", () => {
    for (const elevation of ELEVATIONS) {
      const view = viewFrom(elevation);
      const top = (kind: NodeKind) => extent(objectOn(view, { kind }).outline).top;
      // From steep angles the platform's back corner is above both.
      expect(top("document")).toBeGreaterThanOrEqual(top("queue"));
      expect(top("queue")).toBeGreaterThan(top("service"));
      for (const kind of NODE_KINDS) {
        const { outline } = objectOn(view, { kind });
        const turns = outline.map((a, i) => {
          const b = outline[(i + 1) % outline.length] ?? a;
          const c = outline[(i + 2) % outline.length] ?? a;
          return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
        });
        // Points in line may turn either way by rounding.
        expect(Math.min(...turns) > -1e-6 || Math.max(...turns) < 1e-6).toBe(true);
      }
    }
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
          ...NODE_KINDS.map((kind) => objectOn(view, { kind })),
          ...icons.map((icon) => objectOn(view, { icon })),
        ].map((object) => JSON.stringify(object));
      expect(new Set(drawn()).size).toBe(16);
      expect(drawn()).toEqual(drawn());
      // JSON writes a number that is not finite as null; a path or matrix spells it out.
      expect(drawn().join()).not.toMatch(/null|NaN|Infinity|undefined/);
    }
  });

  it("draws the same thing for the app's own service and an outside provider", () => {
    const view = viewFrom();
    const marks = (kind: NodeKind) => objectOn(view, { kind, icon: "mail" }).marks;
    expect(marks("service")).toEqual(marks("external"));
  });

  it("sets both ends of the padlock's shackle in its sockets, halfway back on the lid", () => {
    for (const elevation of ELEVATIONS) {
      const lock = objectOn(viewFrom(elevation), { icon: "lock" });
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
      const bell = objectOn(viewFrom(elevation), { icon: "bell" });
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
