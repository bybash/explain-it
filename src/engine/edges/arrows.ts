import { element } from "../iso/element.ts";
import type { EdgeGeometry } from "./geometry.ts";

/** The small arrows inside a line, in pixels: how far apart, how long, and half as wide as this. */
export const ARROW = { every: 28, length: 4, half: 2.9 } as const;
/** Where a line's first arrow is when nothing flows, in pixels along it. */
export const FIRST_ARROW = ARROW.every / 2;
/** How far an arrow stays from the end of a line that is still being drawn: inside its round tip. */
export const TIP = 6;
/** Whether a line is so short that it could be between two arrows, or lose its only one at a corner. */
export const isShort = ({ length }: EdgeGeometry): boolean => length < 2 * ARROW.every;

/** Poses a line's arrows: on the share of it `draw`n, moved on by `flow` pixels. */
export type PoseArrows = (state: { readonly draw: number; readonly flow: number }) => void;

/**
 * Small arrows inside a line, moving along it (decision 110): they tell its
 * direction all along it, also in a still picture, so its ends can meet the
 * platforms with nothing on them.
 */
export const drawArrows = (parent: Element, geometry: EdgeGeometry): PoseArrows => {
  const arrows = element("path", { class: "edge-arrows" }, parent);
  return ({ draw, flow }) => {
    const until = Math.min(draw * geometry.length - TIP, geometry.length - ARROW.length / 2);
    const drawn: string[] = [];
    if (isShort(geometry)) {
      if (draw === 1) drawn.push(stillArrow(geometry));
    } else
      for (let at = (flow + FIRST_ARROW) % ARROW.every; at <= until; at += ARROW.every)
        drawn.push(arrowAt(geometry, at));
    arrows.setAttribute("d", drawn.join(""));
  };
};

const point = (x: number, y: number): string => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** One arrow with its middle `at` pixels along; none across a corner, where its arms would point two ways. */
const arrowAt = ({ pointAt }: EdgeGeometry, at: number): string => {
  const [back, tip] = [pointAt(at - ARROW.length / 2), pointAt(at + ARROW.length / 2)];
  const u = tip.direction;
  if (Math.hypot(u.x - back.direction.x, u.y - back.direction.y) > 1e-6) return "";
  const side = { x: -u.y * ARROW.half, y: u.x * ARROW.half };
  return [
    `M${point(back.at.x + side.x, back.at.y + side.y)}`,
    `L${point(tip.at.x, tip.at.y)}`,
    `L${point(back.at.x - side.x, back.at.y - side.y)}`,
  ].join("");
};

/** An arrow that points right with its middle at `x`, as steps from its back corner: the shape `arrowAt` gives in place. */
export const flatArrow = (x: number): string => {
  const { length, half } = ARROW;
  return `M${Number((x - length / 2).toFixed(1))} ${-half}l${length} ${half}l${-length} ${half}`;
};

/** Where the one arrow of a short line keeps its place, in pixels along it: in its middle, or off the corner there. */
const stillPlace = (geometry: EdgeGeometry): number | undefined =>
  [1 / 2, 3 / 4].map((share) => share * geometry.length).find((at) => arrowAt(geometry, at));

/** The one arrow of a short line, in its place; none where a corner is in both. */
export const stillArrow = (geometry: EdgeGeometry): string => {
  const at = stillPlace(geometry);
  return at === undefined ? "" : arrowAt(geometry, at);
};

/** The dashes of a line that is only proposed (decision 132): one for each arrow, longer than it, and a gap. */
const DASH = 18;
export const DASHES = `${DASH} ${ARROW.every - DASH}`;

/**
 * The `stroke-dashoffset` that has an arrow in the middle of every dash once
 * they have moved on by `flow`: one less for each pixel, so the caller brings
 * it back above 0. A short line's one arrow keeps its place, and so do its
 * dashes.
 */
export const dashOffset = (geometry: EdgeGeometry, flow: number): number => {
  const at = isShort(geometry) ? (stillPlace(geometry) ?? 0) : FIRST_ARROW + flow;
  return DASH / 2 - at;
};

/** The same offset between 0 and a dash and its gap, where Safari draws it right. */
export const wrapped = (offset: number): number =>
  ((offset % ARROW.every) + ARROW.every) % ARROW.every;
