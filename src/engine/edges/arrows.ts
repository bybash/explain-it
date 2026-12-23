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

/** The one arrow of a short line, which keeps its place: in its middle, or off the corner there. */
export const stillArrow = (geometry: EdgeGeometry): string =>
  [1 / 2, 3 / 4].map((share) => arrowAt(geometry, share * geometry.length)).find((d) => d) ?? "";
