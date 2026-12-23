import { colourOf } from "./colour.ts";
import { classed, round } from "./markup.ts";
import { atRest, type Pen } from "./pen.ts";
import type { Sample } from "./sample.ts";

/** How far a fade, a move and a glow may be off: less than an eye or a pixel notices. */
const TOLERANCE = {
  opacity: [0.02],
  move: [5e-4, 5e-4, 5e-4, 5e-4, 0.3, 0.3],
  glow: [0.8],
  colour: [4, 4, 4],
} as const;

type Point = { readonly x: number; readonly y: number };

/** Whether any of these transforms turns or slants, so that all of them must be written as matrices. */
const turns = (moves: readonly (readonly number[])[]): boolean =>
  moves.some(([, b = 0, c = 0]) => Math.abs(b) > 1e-4 || Math.abs(c) > 1e-4);

/** A transform in one form for the whole track: browsers only run straight between two of the same form. */
const transformOf = (move: readonly number[], turned: boolean, unit: "px" | ""): string => {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = move;
  const short = (v: number) => Number(v.toFixed(4));
  if (turned) return `matrix(${[a, b, c, d].map(short).join(",")},${round(e)},${round(f)})`;
  const place = [e, f].map((v) => (round(v) === "0" ? "0" : `${round(v)}${unit}`)).join(",");
  const scale = a === d ? short(a) : `${short(a)},${short(d)}`;
  return `translate(${place})${a === 1 && d === 1 ? "" : ` scale(${scale})`}`;
};

/** A sample's transform about `origin`, as one about the picture's corner, with the way its `top` moved. */
const moveOf = ({ matrix, top }: Sample, origin: Point, drawnTop: number): readonly number[] => {
  const [a, b, c, d, e, f] = matrix;
  const { x, y } = origin;
  return [a, b, c, d, e + x - a * x - c * y, f + y - b * x - d * y + top - drawnTop];
};

const same = (a: readonly number[], b: readonly number[]) =>
  a.every((v, k) => Math.abs(v - (b[k] ?? 0)) < (k < 4 ? 1e-4 : 0.05));

/**
 * How an element fades, moves and glows, as attributes for the thing that
 * stands for it: classes that play it, and how it looks at rest. `origin` is
 * what an HTML element's transform turns about. "" when it does none of them.
 */
export const motionOf = (
  el: Element,
  { sheet, samples, rest }: Pen,
  {
    origin = { x: 0, y: 0 },
    extra = "",
    also = [],
  }: {
    readonly origin?: Point;
    /** A class of its own, besides the one that plays it. */
    readonly extra?: string;
    /** Tracks to play with these: an element has one class for all of them, as the last `animation` wins. */
    readonly also?: readonly string[];
  } = {},
): string => {
  const list = samples.of(el);
  const now = atRest(list, { rest });
  const moves = list.map((sample) => moveOf(sample, origin, now.top));
  const turned = turns(moves);
  // Written with its scale all along when it ever has one, so every keyframe has the same form.
  const scaled = moves.some(([a, , , d]) => a !== 1 || d !== 1);
  const written = (move: readonly number[], unit: "px" | "") => {
    const text = transformOf(move, turned, unit);
    return scaled && !turned && !text.includes("scale") ? `${text} scale(1)` : text;
  };
  const glow = samples.glowOf(el);
  const shadow = (radius: number) => `drop-shadow(0 0 ${round(radius)}px ${glow})`;
  const tracks = [
    ...also,
    sheet.track(
      list.map((s) => [s.opacity]),
      { tolerance: TOLERANCE.opacity, css: ([o = 0]) => `opacity:${Number(o.toFixed(2))}` },
    ),
    sheet.track(moves, {
      tolerance: TOLERANCE.move,
      css: (move) => `transform:${written(move, "px")}`,
    }),
    sheet.track(
      list.map((s) => [s.glow]),
      { tolerance: TOLERANCE.glow, css: ([radius = 0]) => `filter:${shadow(radius)}` },
    ),
  ];
  const still = atRest(moves, { rest });
  return [
    classed(sheet.classes(tracks), extra),
    now.opacity < 1 ? ` opacity="${Number(now.opacity.toFixed(3))}"` : "",
    same(still, [1, 0, 0, 1, 0, 0]) ? "" : ` transform="${written(still, "")}"`,
    now.glow > 0 ? ` style="filter:${shadow(now.glow)}"` : "",
  ].join("");
};

/** The track of a name tag's paint, which turns to its node's colour while the node is the subject; "" when it stays. */
export const paintTrack = (el: Element, property: "fill" | "stroke", pen: Pen): string => {
  const paints = pen.samples.of(el).map((sample) => sample[property]);
  if (paints.some((paint) => paint === undefined || paint === "none")) return "";
  return pen.sheet.track(
    paints.map((paint) => colourOf(paint ?? "").rgb),
    {
      tolerance: TOLERANCE.colour,
      css: (rgb) => `${property}:rgb(${rgb.map(Math.round).join(",")})`,
    },
  );
};
