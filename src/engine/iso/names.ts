import { clampInto, overlapArea, TOUCHING } from "../overlays/place.ts";
import type { Rect } from "../overlays/regions.ts";
import type { ScreenPoint } from "./project.ts";
import type { Polygon } from "./scene.ts";

type Size = Pick<Rect, "width" | "height">;
type Placement = { readonly box: Rect; readonly anchor: ScreenPoint };

export const rectangle = ({ x, y, width, height }: Rect): Polygon => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
];

/** A manual camera can pan a whole owner away. Its tag leaves with it. */
export const inView = (outline: Polygon, bounds: Rect) => overlapArea(outline, bounds) >= TOUCHING;

// Keep a small gutter, including room for the lift of a highlighted node.
const choose = (
  candidates: readonly Placement[],
  bounds: Rect,
  obstacles: readonly Polygon[],
): Placement => {
  let best: Placement | undefined;
  let least = Infinity;
  for (const { box, anchor } of candidates) {
    const fit = clampInto(box, bounds);
    const padded = { x: fit.x - 5, y: fit.y - 5, width: fit.width + 10, height: fit.height + 10 };
    let area = 0;
    for (const obstacle of obstacles) {
      area += overlapArea(obstacle, padded);
      if (area >= least) break;
    }
    if (area < least) {
      best = { box: fit, anchor };
      least = area;
    }
    if (area < TOUCHING) break;
  }
  if (!best) throw new Error("No name placement");
  return best;
};

/** Prefer a close, centred name. Keep it within half a tag of its owner when sliding. */
export const nameBox = (
  outline: Polygon,
  size: Size,
  bounds: Rect,
  obstacles: readonly Polygon[],
): Rect => {
  const xs = outline.map((p) => p.x),
    ys = outline.map((p) => p.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  const candidates = [true, false].flatMap((above) =>
    [0, -0.2, 0.2, -0.4, 0.4, -0.5, 0.5].flatMap((slide) =>
      [10, 26, 44].map((gap) => ({
        anchor: { x, y: above ? top : bottom },
        box: {
          ...size,
          x: x + (slide - 0.5) * size.width,
          y: above ? top - gap - size.height : bottom + gap,
        },
      })),
    ),
  );
  return choose(candidates, bounds, obstacles).box;
};

/** The first of a tag's arrangements that has a free place, with that place; the one that covers least when none has. */
export const roomFor = <T extends { readonly size: Size }>(
  arrangements: readonly [T, ...T[]],
  outline: Polygon,
  bounds: Rect,
  obstacles: readonly Polygon[],
): { readonly arrangement: T; readonly box: Rect } => {
  const placed = (arrangement: T) => {
    const box = nameBox(outline, arrangement.size, bounds, obstacles);
    return { arrangement, box, covers: obstacles.reduce((sum, o) => sum + overlapArea(o, box), 0) };
  };
  const [first, ...others] = arrangements;
  let best = placed(first);
  for (const arrangement of others) {
    if (best.covers < TOUCHING) break;
    const next = placed(arrangement);
    if (next.covers < best.covers) best = next;
  }
  return best;
};

/** Try the two near edges first. Keep the heading outside its own platform. */
export const zoneBox = (
  platform: Polygon,
  size: Size,
  bounds: Rect,
  obstacles: readonly Polygon[],
): Placement => {
  const candidates: Placement[] = [];
  for (const [i, j] of [
    [3, 2],
    [1, 2],
    [3, 0],
    [1, 0],
  ] as const) {
    const a = platform[i],
      b = platform[j];
    if (!a || !b) continue;
    const left = i === 3,
      down = j === 2;
    for (const t of [0.22, 0.42, 0.62, 0.82]) {
      const anchor = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      for (const gap of [32, 56, 80]) {
        candidates.push({
          anchor,
          box: {
            ...size,
            x: anchor.x + (left ? -size.width - gap : gap),
            y: anchor.y + (down ? gap * 0.6 : -size.height - gap * 0.6),
          },
        });
      }
    }
  }
  const outside = candidates.filter(({ box }) => !inView(platform, clampInto(box, bounds)));
  return choose(outside.length ? outside : candidates, bounds, [platform, ...obstacles]);
};

/** Leave room above the highest box for a one-line name and its highlight lift. */
export const nameRegion = (bounds: Rect): Rect => {
  const inset = Math.min(60, bounds.height / 4);
  return { ...bounds, y: bounds.y + inset, height: bounds.height - inset };
};
