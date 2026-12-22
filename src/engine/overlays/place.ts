import { clipPolygon } from "../../checks/geometry.ts";
import type { ScreenPoint } from "../iso/project.ts";
import type { NodeShape, Polygon } from "../iso/scene.ts";
import type { Rect } from "./regions.ts";

/** Pixels between a callout card and the corner of the node it points at. */
export const CALLOUT_GAP = 28;

export type CalloutSide = "right" | "left" | "above" | "below";

export type CalloutPlacement = {
  readonly side: CalloutSide;
  /** The point on the node the card refers to. */
  readonly anchor: ScreenPoint;
  readonly box: Rect;
  /** Where the line to the anchor leaves the card: the card's point nearest the anchor. */
  readonly pointer: ScreenPoint;
};

type Size = { readonly width: number; readonly height: number };

/** Overlap below this many square pixels counts as none: shared edges and rounding. */
export const TOUCHING = 1;

const coveredArea = (obstacles: readonly Polygon[], box: Rect) =>
  obstacles.reduce((sum, shape) => sum + overlapArea(shape, box), 0);

const SIDES: readonly CalloutSide[] = ["right", "left", "above", "below"];
/**
 * How far a card may slide along its side, as shares of its own length on
 * that axis: centred first, then further off-centre. The anchor stays within
 * the card's span, so the pointer still leaves from its facing edge.
 */
const SLIDES = [0, -0.25, 0.25, -0.5, 0.5] as const;

/**
 * Where a callout card of `size` goes next to a node: to the right if it fits
 * inside `bounds` without covering any of `obstacles` (screen polygons, such as
 * every node's faces), else the left, above or below; then each side again
 * with the card slid along it. When nothing is free, it takes the place that
 * covers least, moved inside `bounds`.
 */
export const placeCallout = (
  node: NodeShape["faces"],
  size: Size,
  bounds: Rect,
  obstacles: readonly Polygon[],
): CalloutPlacement => {
  const candidates = SLIDES.flatMap((slide) =>
    SIDES.map((side) => {
      const anchor = anchorOn(node, side);
      const wanted = slid(boxBeside(anchor, side, size), side, slide);
      const box = clampInto(wanted, bounds);
      const covered = coveredArea(obstacles, box);
      const free = covered < TOUCHING && box.x === wanted.x && box.y === wanted.y;
      return { side, anchor, box, covered, free };
    }),
  );
  const best =
    candidates.find((c) => c.free) ?? candidates.reduce((a, b) => (b.covered < a.covered ? b : a));
  return {
    side: best.side,
    anchor: best.anchor,
    box: best.box,
    pointer: nearestIn(best.box, best.anchor),
  };
};

/** Pixels between a badge and the top corner of its node. */
export const BADGE_LIFT = 10;

/** Where a node's badge sits: the back corner of its top face, the highest point of the box. */
export const badgeAnchor = (node: NodeShape["faces"]): ScreenPoint =>
  node.top.reduce((highest, p) => (p.y < highest.y ? p : highest));

/** How far a badge may slide sideways off something in its way, in badge widths. */
const BADGE_SLIDES = [0, -0.6, 0.6, -1.2, 1.2] as const;

/**
 * A badge over its node: centred above the top face's back corner, or slid
 * sideways when something is already there (an edge's label, another
 * overlay), whichever covers least.
 */
export const placeBadge = (
  node: NodeShape["faces"],
  size: Size,
  bounds: Rect,
  obstacles: readonly Polygon[] = [],
): Rect => {
  const anchor = badgeAnchor(node);
  const bottom = anchorOn(node, "below");
  // Step past a name, including its padding, before trying the opposite side.
  const row = size.height + 2 * BADGE_LIFT;
  const candidates = [
    anchor.y - BADGE_LIFT - size.height,
    anchor.y - BADGE_LIFT - size.height - row,
    bottom.y + BADGE_LIFT,
    bottom.y + BADGE_LIFT + row,
    anchor.y - BADGE_LIFT - size.height - 2 * row,
    bottom.y + BADGE_LIFT + 2 * row,
  ].flatMap((y) =>
    BADGE_SLIDES.map((slide) => {
      const box = clampInto(
        {
          x: anchor.x - size.width / 2 + slide * size.width,
          y,
          ...size,
        },
        bounds,
      );
      return {
        box,
        covered: coveredArea(obstacles, box),
      };
    }),
  );
  const best =
    candidates.find((c) => c.covered < TOUCHING) ??
    candidates.reduce((a, b) => (b.covered < a.covered ? b : a));
  if (best.covered >= TOUCHING) {
    const alternate = placeCallout(node, size, bounds, obstacles).box;
    if (coveredArea(obstacles, alternate) < best.covered) return alternate;
  }
  return best.box;
};

const allPoints = (node: NodeShape["faces"]): ScreenPoint[] => [
  ...node.top,
  ...node.left,
  ...node.right,
];

/** The node's outermost point towards `side`: a top-face corner, or the bottom of the box. */
const anchorOn = (node: NodeShape["faces"], side: CalloutSide): ScreenPoint => {
  const points = side === "below" ? allPoints(node) : node.top;
  const pick = {
    right: (a: ScreenPoint, b: ScreenPoint) => b.x > a.x,
    left: (a: ScreenPoint, b: ScreenPoint) => b.x < a.x,
    above: (a: ScreenPoint, b: ScreenPoint) => b.y < a.y,
    below: (a: ScreenPoint, b: ScreenPoint) => b.y > a.y,
  }[side];
  return points.reduce((best, p) => (pick(best, p) ? p : best));
};

const boxBeside = (anchor: ScreenPoint, side: CalloutSide, { width, height }: Size): Rect => {
  switch (side) {
    case "right":
      return { x: anchor.x + CALLOUT_GAP, y: anchor.y - height / 2, width, height };
    case "left":
      return { x: anchor.x - CALLOUT_GAP - width, y: anchor.y - height / 2, width, height };
    case "above":
      return { x: anchor.x - width / 2, y: anchor.y - CALLOUT_GAP - height, width, height };
    case "below":
      return { x: anchor.x - width / 2, y: anchor.y + CALLOUT_GAP, width, height };
  }
};

const slid = (box: Rect, side: CalloutSide, share: number): Rect =>
  side === "right" || side === "left"
    ? { ...box, y: box.y + share * box.height }
    : { ...box, x: box.x + share * box.width };

/** Moves `box` inside `bounds`; a box larger than the bounds keeps its top left inside. */
export const clampInto = (box: Rect, bounds: Rect): Rect => {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));
  return {
    ...box,
    x: clamp(box.x, bounds.x, bounds.x + bounds.width - box.width),
    y: clamp(box.y, bounds.y, bounds.y + bounds.height - box.height),
  };
};

const nearestIn = (box: Rect, p: ScreenPoint): ScreenPoint => ({
  x: Math.min(Math.max(p.x, box.x), box.x + box.width),
  y: Math.min(Math.max(p.y, box.y), box.y + box.height),
});

/** The area of a convex polygon inside a rectangle: the polygon clipped to it. */
export const overlapArea = (polygon: Polygon, rect: Rect): number => {
  const clipped = clipPolygon(polygon, rect);
  const twice = clipped.reduce((sum, a, i) => {
    const b = clipped[(i + 1) % clipped.length] ?? a;
    return sum + a.x * b.y - b.x * a.y;
  }, 0);
  return Math.abs(twice) / 2;
};
