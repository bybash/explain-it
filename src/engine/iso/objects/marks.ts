import { project, type View } from "../project.ts";

/** A point on an object: x and y along the floor's axes from its middle, z up. */
export type LocalPoint = readonly [x: number, y: number, z: number];

/**
 * How an object's own units map to the screen, before its scale: a unit along
 * the floor goes `across` and `down`, and a unit up goes `up`.
 */
export type Frame = { readonly across: number; readonly down: number; readonly up: number };

/**
 * How a mark is painted: a tint, as the percentage of the node's colour mixed
 * into the surface, or the object's gradient. The theme decides both colours.
 */
export type Paint = "none" | "gradient" | number;

/** One thing to draw. Its tag and attributes are SVG's; children are drawn over it, in its space. */
export type Mark = {
  readonly tag: string;
  readonly attributes: Readonly<Record<string, string | number | undefined>>;
  readonly fill?: Paint;
  readonly stroke?: Paint;
  readonly children?: readonly Mark[];
};

/** Tints along a line across the marks it fills, or out from a light at the top left. */
export type Gradient = {
  readonly type: "linear" | "radial";
  readonly stops: readonly (readonly [offset: number, tint: number])[];
};

/** How wide a line is when its mark does not say, in the object's units. */
export const LINE_WIDTH = 1.5;

/** An object's marks from back to front, and the one gradient they may use. */
export type Drawing = {
  readonly marks: readonly Mark[];
  readonly gradient?: Gradient;
  /** The node's own icon, lying on top of the marks and within their outline. */
  readonly stamp?: Mark;
};

/** The scene's own projection for one unit, so objects follow the angle. */
export const frameOf = (view: View): Frame => {
  const origin = project({ x: 0, y: 0, z: 0 }, view);
  const alongX = project({ x: 1, y: 0, z: 0 }, view);
  const across = (alongX.x - origin.x) / view.scale;
  const down = (alongX.y - origin.y) / view.scale;
  return { across, down, up: Math.sqrt(1 - (down / across) ** 2) };
};

export const projectLocal = (
  { across, down, up }: Frame,
  [x, y, z]: LocalPoint,
): readonly [number, number] => [(x - y) * across, (x + y) * down - z * up];

export const polygon = (frame: Frame, points: readonly LocalPoint[], tint: number): Mark => ({
  tag: "polygon",
  attributes: {
    points: points.map((point) => projectLocal(frame, point).join(",")).join(" "),
    "stroke-width": 1.45,
  },
  fill: tint,
  stroke: 100,
});

export const line = (
  frame: Frame,
  from: LocalPoint,
  to: LocalPoint,
  width = LINE_WIDTH,
  tint = 100,
): Mark => {
  const [x1, y1] = projectLocal(frame, from);
  const [x2, y2] = projectLocal(frame, to);
  return { tag: "line", attributes: { x1, y1, x2, y2, "stroke-width": width }, stroke: tint };
};

/** Tints of a block's visible faces. Light comes from the top left. */
const BLOCK_TINTS = { left: 23, right: 58, top: 5 };

/** A block's three visible faces, centred on the floor's y axis and, unless `x` moves it, on x. */
export const block = (
  frame: Frame,
  size: {
    readonly halfWidth: number;
    readonly halfDepth: number;
    readonly bottom: number;
    readonly top: number;
    readonly x?: number;
  },
  tints = BLOCK_TINTS,
): readonly Mark[] => {
  const { halfWidth, halfDepth: d, bottom, top, x = 0 } = size;
  const [west, east] = [x - halfWidth, x + halfWidth];
  const left: LocalPoint[] = [
    [west, d, bottom],
    [east, d, bottom],
    [east, d, top],
    [west, d, top],
  ];
  const right: LocalPoint[] = [
    [east, d, bottom],
    [east, -d, bottom],
    [east, -d, top],
    [east, d, top],
  ];
  const lid: LocalPoint[] = [
    [west, -d, top],
    [east, -d, top],
    [east, d, top],
    [west, d, top],
  ];
  return [
    polygon(frame, left, tints.left),
    polygon(frame, right, tints.right),
    polygon(frame, lid, tints.top),
  ];
};

/** A proposed node's floor (decision 131): how wide its bands are, from one to the next, and their tint. */
const BANDS = { width: 7, step: 17, tint: 38 };

/**
 * Bands over a square floor of `half` a side, parallel to the line between its
 * near and far corners, so they stand upright on screen from every angle; the
 * floor's edge is drawn again over their ends.
 */
export const bands = (frame: Frame, half: number, top: number): readonly Mark[] => {
  /** Where the line along which x - y is `u` meets the floor's edge, near and far. */
  const near = (u: number): LocalPoint => (u < 0 ? [half + u, half, top] : [half, half - u, top]);
  const far = (u: number): LocalPoint => (u < 0 ? [-half, -half - u, top] : [u - half, -half, top]);
  const each = Math.floor((2 * half - BANDS.width / 2) / BANDS.step);
  const marks = Array.from({ length: 2 * each + 1 }, (_, i): Mark => {
    const middle = (i - each) * BANDS.step;
    const [from, to] = [middle - BANDS.width / 2, middle + BANDS.width / 2];
    // The middle band takes in both corners.
    const corners = from < 0 && to > 0;
    const points: LocalPoint[] = [
      near(from),
      ...(corners ? [[half, half, top] as const] : []),
      near(to),
      far(to),
      ...(corners ? [[-half, -half, top] as const] : []),
      far(from),
    ];
    return { ...polygon(frame, points, BANDS.tint), stroke: "none" };
  });
  const edge: LocalPoint[] = [
    [-half, -half, top],
    [half, -half, top],
    [half, half, top],
    [-half, half, top],
  ];
  return [...marks, { ...polygon(frame, edge, 0), fill: "none" }];
};
