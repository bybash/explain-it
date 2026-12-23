import { inSight } from "../../layout/routes.ts";
import type { Graph } from "../../schema/graph.ts";
import type { FloorPoint, Layout } from "../../schema/layout.ts";
import { standingOf } from "../iso/objects/standing.ts";
import { type Footprint, GRID, platformOf } from "../iso/sizes.ts";

/** How much of a side two platforms must share for a straight route, so it never grazes a corner. */
const MIN_SHARED = 0.5;

type Span = { readonly start: number; readonly end: number };

const spanX = (b: Footprint): Span => ({ start: b.x, end: b.x + b.w });
const spanY = (b: Footprint): Span => ({ start: b.y, end: b.y + b.d });
const centre = (s: Span): number => (s.start + s.end) / 2;
const shared = (a: Span, b: Span): Span => ({
  start: Math.max(a.start, b.start),
  end: Math.min(a.end, b.end),
});
/** Strictly apart: platforms that touch have no room for a route between them. */
const apart = (a: Span, b: Span): boolean => a.end < b.start || b.end < a.start;
/** The side of `a` that faces `b`, and the side of `b` that faces `a`, along one axis. */
const facing = (a: Span, b: Span): [number, number] =>
  a.end <= b.start ? [a.end, b.start] : [a.start, b.end];

/**
 * A simple orthogonal route for an edge the layout could not route, because
 * one of its ends was moved by hand: straight between platforms that share enough
 * of a side, otherwise out of the source along x and into the target along y.
 */
export const fallbackRoute = (from: Footprint, to: Footprint): FloorPoint[] => {
  const [fx, fy, tx, ty] = [spanX(from), spanY(from), spanX(to), spanY(to)];
  const sharedY = shared(fy, ty);
  const sharedX = shared(fx, tx);

  if (apart(fx, tx) && sharedY.end - sharedY.start >= MIN_SHARED) {
    const [x1, x2] = facing(fx, tx);
    const y = centre(sharedY);
    return [
      { x: x1, y },
      { x: x2, y },
    ];
  }
  if (apart(fy, ty) && sharedX.end - sharedX.start >= MIN_SHARED) {
    const [y1, y2] = facing(fy, ty);
    const x = centre(sharedX);
    return [
      { x, y: y1 },
      { x, y: y2 },
    ];
  }

  const y = centre(fy);
  const x = centre(tx);
  const outsideSource = x < fx.start || x > fx.end;
  const outsideTarget = y < ty.start || y > ty.end;
  if (outsideSource && outsideTarget) {
    const exitX = x > fx.end ? fx.end : fx.start;
    const entryY = y < ty.start ? ty.start : ty.end;
    return [
      { x: exitX, y },
      { x, y },
      { x, y: entryY },
    ];
  }
  // Touching or overlapping platforms (an override placed one on another): join the centres.
  const start = { x: centre(fx), y };
  const end = { x, y: centre(ty) };
  return end.y === y ? [start, end] : [start, { x, y }, end];
};

const covers = ({ x, y, w, d }: Footprint, p: FloorPoint): boolean =>
  p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + d;

/**
 * A route that starts at the edge of its source's platform: cut back to it
 * where the platform covers the start, and drawn on to it where the start
 * falls short. Layouts saved before the platforms ran to other boxes. A route
 * that never leaves the platform is left as it is.
 */
const fromEdge = (
  route: readonly FloorPoint[],
  platform: Footprint,
): readonly FloorPoint[] | null => {
  const out = route.findIndex((p, i) => i > 0 && !covers(platform, p));
  const [a, b] = [route[out - 1], route[out]];
  if (!a || !b) return route;
  const { x, y, w, d } = platform;
  const start =
    a.y === b.y ? { x: b.x > a.x ? x + w : x, y: a.y } : { x: a.x, y: b.y > a.y ? y + d : y };
  if (covers(platform, start)) return [start, ...route.slice(out)];

  // The old side was wider. Move the whole run to the middle of the new
  // side, keeping its bend orthogonal. A straight line needs both ends rerouted.
  const next = route[out + 1];
  const axis = a.y === b.y ? "y" : "x";
  if (!next || next[axis] === b[axis]) return null;
  const mid = axis === "y" ? centre(spanY(platform)) : centre(spanX(platform));
  return [{ ...start, [axis]: mid }, { ...b, [axis]: mid }, ...route.slice(out + 1)];
};

/**
 * A route for every edge, from platform to platform: the layout's where it
 * has one, otherwise the fallback. A saved route is kept in sight again, as
 * the layout does: objects hide more floor than the boxes older layouts were
 * made for, and more again from a lower `elevation`. The layout must have been validated against the graph.
 */
export const edgeRoutes = (
  graph: Graph,
  layout: Layout,
  elevation?: number,
): Record<string, FloorPoint[]> => {
  const placed = graph.nodes.map((node) => {
    const { id, kind } = node;
    const at = layout.positions[id];
    if (!at) throw new Error(`no position for node "${id}"`);
    return { id, platform: platformOf(kind, at), standing: standingOf(node, at, elevation) };
  });
  const standing = placed.map((node) => node.standing);
  const platform = (id: string): Footprint => {
    const node = placed.find((n) => n.id === id);
    if (!node) throw new Error(`no node "${id}"`);
    return node.platform;
  };
  return Object.fromEntries(
    graph.edges.map((edge) => {
      const [from, to] = [platform(edge.from), platform(edge.to)];
      const laidOut = layout.routes[edge.id];
      if (!laidOut) return [edge.id, fallbackRoute(from, to)];
      const left = fromEdge(inSight(laidOut, standing, GRID), from);
      const right = left && fromEdge(left.toReversed(), to);
      return [edge.id, right?.toReversed() ?? fallbackRoute(from, to)];
    }),
  );
};
