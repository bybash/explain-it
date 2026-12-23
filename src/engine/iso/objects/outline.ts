import { convexHull, type Point } from "../../../checks/geometry.ts";
import type { Mark } from "./marks.ts";

/** An SVG matrix: `x' = a·x + c·y + e`, `y' = b·x + d·y + f`. */
type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const numbers = (text: string): number[] =>
  (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? []).map(Number);

const through = ([a, b, c, d, e, f]: Matrix, { x, y }: Point): Point => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f,
});

const times = (m: Matrix, [a, b, c, d, e, f]: Matrix): Matrix => {
  const origin = through(m, { x: e, y: f });
  return [
    m[0] * a + m[2] * b,
    m[1] * a + m[3] * b,
    m[0] * c + m[2] * d,
    m[1] * c + m[3] * d,
    origin.x,
    origin.y,
  ];
};

const stepOf = (name: string, args: readonly number[]): Matrix => {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = args;
  switch (name) {
    case "matrix":
      return [a, b, c, d, e, f];
    case "translate":
      return [1, 0, 0, 1, a, b];
    case "scale":
      return [a, 0, 0, args[1] ?? a, 0, 0];
    case "rotate": {
      const turn = (a * Math.PI) / 180;
      return [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0];
    }
    default:
      throw new Error(`no outline for the transform "${name}"`);
  }
};

const matrixOf = (transform: unknown): Matrix =>
  [...String(transform ?? "").matchAll(/(\w+)\(([^)]*)\)/g)].reduce<Matrix>(
    (matrix, [, name = "", args = ""]) => times(matrix, stepOf(name, numbers(args))),
    IDENTITY,
  );

/** Points taken along a curve: enough to stay within a fifth of a unit of it. */
const SAMPLES = 24;
const steps = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);

const ellipse = (cx: number, cy: number, rx: number, ry: number): Point[] =>
  steps.map((t) => ({
    x: cx + rx * Math.cos(2 * Math.PI * t),
    y: cy + ry * Math.sin(2 * Math.PI * t),
  }));

const cubic = (p: Point, q: Point, r: Point, s: Point): Point[] =>
  steps.map((t) => {
    const u = 1 - t;
    const mix = (k: "x" | "y") =>
      u ** 3 * p[k] + 3 * u * u * t * q[k] + 3 * u * t * t * r[k] + t ** 3 * s[k];
    return { x: mix("x"), y: mix("y") };
  });

const quadratic = (p: Point, q: Point, r: Point): Point[] =>
  steps.map((t) => {
    const u = 1 - t;
    const mix = (k: "x" | "y") => u * u * p[k] + 2 * u * t * q[k] + t * t * r[k];
    return { x: mix("x"), y: mix("y") };
  });

/** An unturned elliptical arc, by SVG's rules for finding its centre (SVG 2, B.2.4). */
const arc = (
  from: Point,
  to: Point,
  radius: { readonly rx: number; readonly ry: number },
  large: boolean,
  sweep: boolean,
): Point[] => {
  // Half the chord, with the ellipse scaled to a unit circle.
  const half = {
    x: (from.x - to.x) / 2 / radius.rx,
    y: (from.y - to.y) / 2 / radius.ry,
  };
  const reach = Math.hypot(half.x, half.y);
  if (reach === 0) return [from];
  const grow = Math.max(1, reach);
  const [rx, ry] = [radius.rx * grow, radius.ry * grow];
  const chord = { x: half.x / grow, y: half.y / grow };
  const away = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / Math.min(1, reach) ** 2 - 1));
  const centre = { x: away * chord.y, y: -away * chord.x };
  const start = Math.atan2(chord.y - centre.y, chord.x - centre.x);
  let turn = Math.atan2(-chord.y - centre.y, -chord.x - centre.x) - start;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  return steps.map((t) => ({
    x: (from.x + to.x) / 2 + rx * (centre.x + Math.cos(start + t * turn)),
    y: (from.y + to.y) / 2 + ry * (centre.y + Math.sin(start + t * turn)),
  }));
};

/** Points along a path. It knows the commands the drawings use, and says so when one is new. */
const pathPoints = (d: string): Point[] => {
  const points: Point[] = [];
  let at: Point = { x: 0, y: 0 };
  let start = at;
  /** The last control point of a cubic, which an `S` after it mirrors. */
  let control: Point | undefined;
  for (const [, command = "", args = ""] of d.matchAll(
    /([A-DF-Za-df-z])((?:[^A-Za-z]|e[-+]?\d)*)/g,
  )) {
    const [a = 0, b = 0, c = 0, e = 0, f = 0, g = 0, h = 0] = numbers(args);
    const from = at;
    let drawn: Point[] = [];
    let mirrored: Point | undefined;
    switch (command) {
      case "M":
        at = { x: a, y: b };
        start = at;
        break;
      case "L":
        at = { x: a, y: b };
        break;
      case "H":
        at = { x: a, y: at.y };
        break;
      case "V":
        at = { x: at.x, y: a };
        break;
      case "v":
        at = { x: at.x, y: at.y + a };
        break;
      case "Z":
        at = start;
        break;
      case "Q":
        at = { x: c, y: e };
        drawn = quadratic(from, { x: a, y: b }, at);
        break;
      case "C":
        at = { x: f, y: g };
        mirrored = { x: c, y: e };
        drawn = cubic(from, { x: a, y: b }, mirrored, at);
        break;
      case "S": {
        const first = control ? { x: 2 * from.x - control.x, y: 2 * from.y - control.y } : from;
        at = { x: c, y: e };
        mirrored = { x: a, y: b };
        drawn = cubic(from, first, mirrored, at);
        break;
      }
      case "A":
      case "a":
        at = command === "A" ? { x: g, y: h } : { x: from.x + g, y: from.y + h };
        drawn = arc(from, at, { rx: a, ry: b }, e === 1, f === 1);
        break;
      default:
        throw new Error(`no outline for the path command "${command}"`);
    }
    control = mirrored;
    points.push(...drawn, at);
  }
  return points;
};

const shapePoints = ({ tag, attributes }: Mark): Point[] => {
  const n = (name: string) => Number(attributes[name] ?? 0);
  switch (tag) {
    case "g":
      return [];
    case "polygon": {
      const flat = numbers(String(attributes.points));
      return flat.flatMap((x, i) => (i % 2 === 0 ? [{ x, y: flat[i + 1] ?? 0 }] : []));
    }
    case "line":
      return [
        { x: n("x1"), y: n("y1") },
        { x: n("x2"), y: n("y2") },
      ];
    case "rect":
      return [0, 1].flatMap((right) =>
        [0, 1].map((low) => ({
          x: n("x") + right * n("width"),
          y: n("y") + low * n("height"),
        })),
      );
    case "circle":
      return ellipse(n("cx"), n("cy"), n("r"), n("r"));
    case "ellipse":
      return ellipse(n("cx"), n("cy"), n("rx"), n("ry"));
    case "path":
      return pathPoints(String(attributes.d));
    default:
      throw new Error(`no outline for a "${tag}"`);
  }
};

/** Eight points around each point, as far as half a stroke reaches. */
const widened = (points: readonly Point[], stroke: number, matrix: Matrix): Point[] =>
  points.flatMap((p) =>
    steps
      .filter((t, i) => t < 1 && i % 3 === 0)
      .map((t) => {
        const turn = 2 * Math.PI * t;
        return through(matrix, {
          x: p.x + (stroke / 2) * Math.cos(turn),
          y: p.y + (stroke / 2) * Math.sin(turn),
        });
      }),
  );

/** The convex outline of everything the marks paint, strokes included, in the marks' own units. */
export const outlineOf = (
  marks: readonly Mark[],
  defaultStroke: number,
  matrix: Matrix = IDENTITY,
): Point[] =>
  convexHull(
    marks.flatMap((mark) => {
      const own = times(matrix, matrixOf(mark.attributes.transform));
      const stroke =
        mark.stroke === "none" ? 0 : Number(mark.attributes["stroke-width"] ?? defaultStroke);
      return [
        ...widened(convexHull(shapePoints(mark)), stroke, own),
        ...outlineOf(mark.children ?? [], defaultStroke, own),
      ];
    }),
  );
