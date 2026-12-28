// Where a part's details open (decision 119): beside the box they are about,
// over what matters least there, and never over the words on the stage. The
// page measures; this file only chooses, so it is the same at any size.

import type { Rect } from "../engine/overlays/regions.ts";

export type Spot = { readonly x: number; readonly y: number };

export type SpotRoom = {
  /** Where the details may be. */
  readonly area: Rect;
  readonly size: { readonly width: number; readonly height: number };
  /** The part they are about. */
  readonly box: Rect;
  /** Never covered: callouts, badges, titles and the spoken line. */
  readonly taken: readonly Rect[];
  /** Callouts a step at rest keeps, whose time is over (decision 126): covered only where there is no spot off them. */
  readonly kept: readonly Rect[];
  /** Covered only where there is no better spot. */
  readonly boxes: readonly Rect[];
  readonly labels: readonly Rect[];
};

/** In the page's pixels: from the area's edge, around what is never covered, between the spots tried, and the furthest from the box. */
const EDGE = 12;
const GAP = 8;
const STEP = 12;
const REACH = 90;

/** What a spot costs: for each pixel it covers of a kept callout, of the part itself, of a label and of another box, and for each pixel away from the part. */
const COST = { kept: 1000, own: 5, label: 3, box: 2, distance: 140, aside: 12 };
/** How much better a new spot must be before the details move to it, so they hold still while a scene pans. */
const STAY = 6000;

const covered = (a: Rect, b: Rect, gap = 0): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width + gap) - Math.max(a.x, b.x - gap)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height + gap) - Math.max(a.y, b.y - gap));

/** How far apart two rectangles are: none where they touch. */
const apart = (a: Rect, b: Rect): number =>
  Math.hypot(
    Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), 0),
    Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height), 0),
  );

const middle = (r: Rect): number => r.y + r.height / 2;

/**
 * The best spot for the details, or none where every one near the box covers
 * something it must not. `last` is where they are now: they stay there while
 * it is about as good.
 */
export const detailsSpot = (room: SpotRoom, last?: Spot): Spot | undefined => {
  const { area, size, box } = room;
  const right = area.x + area.width - EDGE - size.width;
  const bottom = area.y + area.height - EDGE - size.height;
  const sum = (at: Rect, rects: readonly Rect[]) =>
    rects.reduce((total, r) => total + covered(at, r), 0);
  const tried = ({ x, y }: Spot) => {
    if (x < area.x + EDGE || y < area.y + EDGE || x > right || y > bottom) return undefined;
    const at = { x, y, ...size };
    const distance = apart(at, box);
    if (distance > REACH || room.taken.some((r) => covered(at, r, GAP) > 0)) return undefined;
    const own = covered(at, box);
    const cost =
      COST.kept * sum(at, room.kept) +
      COST.own * own +
      COST.label * sum(at, room.labels) +
      COST.box * sum(at, room.boxes) +
      COST.distance * distance +
      COST.aside * Math.abs(middle(at) - middle(box));
    return { x, y, own, cost };
  };
  let best: ReturnType<typeof tried>;
  for (let x = area.x + EDGE; x <= right; x += STEP)
    for (let y = area.y + EDGE; y <= bottom; y += STEP) {
      const spot = tried({ x, y });
      if (spot && (!best || spot.cost < best.cost)) best = spot;
    }
  const now = last && tried(last);
  if (now && (!best || (now.cost <= best.cost + STAY && now.own <= best.own)))
    return { x: now.x, y: now.y };
  return best && { x: best.x, y: best.y };
};
