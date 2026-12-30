import {
  ARROW,
  DASHES,
  dashOffset,
  FIRST_ARROW,
  flatArrow,
  isShort,
  stillArrow,
  TIP,
} from "../edges/arrows.ts";
import type { EdgeGeometry } from "../edges/geometry.ts";
import { type PulseStroke, pulseStrokes, waveAt } from "../edges/pulse.ts";
import type { MotionSheet } from "./keyframes.ts";
import { classed, type Defs, round } from "./markup.ts";

/** Where an edge is at one moment: the parts of its timeline state that move its line. */
export type EdgeMoment = {
  readonly draw: number;
  readonly flow: number;
  readonly sent: number;
  readonly land: number;
};

/** The paint of an edge's parts, as SVG attributes read from the stage. */
export type EdgeLooks = {
  readonly line: string;
  readonly arrows: string;
  readonly glow: string;
  readonly core: string;
  /** The wave's, without its width, which changes as it grows. */
  readonly wave: string;
  readonly waveWidth: number;
};

/** What is drawn into: the picture's animation, and its shared definitions. */
export type PictureParts = { readonly sheet: MotionSheet; readonly defs: Defs };

type EdgeDrawing = {
  readonly geometry: EdgeGeometry;
  /** Its state at every sampled frame. */
  readonly moments: readonly EdgeMoment[];
  /** The frame the picture rests at: what its attributes show without the animation. */
  readonly rest: number;
  readonly looks: EdgeLooks;
  /** Whether its line is dashed: an edge that is only proposed (decision 132). */
  readonly dashed: boolean;
};

/** Wide enough to show all of an arrow through a mask or a clip, in pixels. */
const ARROW_ROOM = 12;
/** Wide enough to uncover all of a dashed line. */
const LINE_ROOM = 16;
/** An arrow's round tip, past the end of its shape. */
const CAP = 1;

/**
 * An edge without a script (decision 113). The engine draws its line, arrows
 * and pulse anew at every moment; here each is drawn once, whole, and moved
 * with what every browser animates inside an image. The line and each stroke
 * of the pulse are one long dash that slides along the route, and the arrows
 * are a row that slides through a window on each straight stretch. A dashed
 * line's dashes slide with them, so a mask uncovers it instead.
 */
export const edgePicture = (edge: EdgeDrawing, parts: PictureParts): string => {
  if (edge.moments.every(({ draw }) => draw <= 0)) return "";
  return linePicture(edge, parts) + arrowsPicture(edge, parts) + pulsePicture(edge, parts);
};

const routeOf = ({ points }: EdgeGeometry): string =>
  points.map((p) => `${round(p.x)},${round(p.y)}`).join(" ");

/** A dash `solid` pixels long, a whole number, along the route, as attributes: where it starts at each frame is `from`. */
const dash = (
  { geometry, rest }: EdgeDrawing,
  { sheet }: PictureParts,
  solid: number,
  from: readonly number[],
): string => {
  // A gap no route is long enough to show the next dash after; and offsets above
  // zero, as Safari has drawn negative ones wrong.
  const period = solid + Math.ceil(geometry.length + solid) + 1;
  const offsets = from.map((at) => [period - at]);
  const track = sheet.track(offsets, {
    // A few thousandths of a second of its travel.
    tolerance: [2.5],
    css: ([offset = 0]) => `stroke-dashoffset:${Math.round(offset)}`,
  });
  const still = round(offsets[rest]?.[0] ?? 0);
  return `${classed(sheet.classes([track]))} stroke-dasharray="${solid} ${period - solid}" stroke-dashoffset="${still}"`;
};

/** The route uncovered up to `reach` pixels at each frame, as attributes; none when all of it always is. */
const uncovered = (edge: EdgeDrawing, parts: PictureParts, reach: readonly number[]): string => {
  const { length } = edge.geometry;
  if (reach.every((r) => r >= length)) return "";
  const whole = Math.ceil(length);
  return dash(
    edge,
    parts,
    whole,
    reach.map((r) => (r >= length ? 0 : r - whole)),
  );
};

const linePicture = (edge: EdgeDrawing, parts: PictureParts): string => {
  const { geometry, moments, looks } = edge;
  const reach = moments.map(({ draw }) => draw * geometry.length);
  if (edge.dashed)
    return `<polyline data-part="line" points="${routeOf(geometry)}"${looks.line}${marching(edge, parts)}${uncovering(edge, parts, reach, LINE_ROOM)}/>`;
  return `<polyline data-part="line" points="${routeOf(geometry)}"${looks.line}${uncovered(edge, parts, reach)}/>`;
};

/** A dashed line's dashes, each moving on with the arrow it carries, as attributes. */
const marching = ({ geometry, moments, rest }: EdgeDrawing, { sheet }: PictureParts): string => {
  const offsets = moments.map(({ flow }) => dashOffset(geometry, flow));
  // Whole dashes on, so that none is below zero, which Safari has drawn wrong.
  const on = Math.ceil(Math.max(0, -Math.min(...offsets)) / ARROW.every) * ARROW.every;
  const track = sheet.track(
    offsets.map((offset) => [offset + on]),
    {
      // As the arrows' own, so the two never part.
      tolerance: [0.6],
      css: ([offset = 0]) => `stroke-dashoffset:${round(offset)}`,
      jump: ARROW.every / 4,
    },
  );
  return `${classed(sheet.classes([track]))} stroke-dasharray="${DASHES}" stroke-dashoffset="${round((offsets[rest] ?? 0) + on)}"`;
};

/** A part that shows at some frames only, as attributes; it comes and goes at once. */
const shownWhile = (
  shown: readonly boolean[],
  rest: number,
  { sheet }: PictureParts,
): { readonly track: string; readonly still: string } => ({
  track: sheet.track(
    shown.map((on) => [on ? 1 : 0]),
    { tolerance: [0.01], css: ([on = 0]) => `opacity:${on}`, jump: 0.5 },
  ),
  still: shown[rest] ? "" : ' opacity="0"',
});

const arrowsPicture = (edge: EdgeDrawing, parts: PictureParts): string => {
  const { geometry, moments, rest, looks } = edge;
  if (isShort(geometry)) {
    const whole = moments.map(({ draw }) => draw === 1);
    if (!whole.includes(true)) return "";
    const { track, still } = shownWhile(whole, rest, parts);
    return `<g data-part="arrows"${looks.arrows}${classed(parts.sheet.classes([track]))}${still}><path d="${stillArrow(geometry)}"/></g>`;
  }
  const flows = moments.map(({ flow }) => flow);
  const track = parts.sheet.track(
    flows.map((flow) => [flow]),
    {
      tolerance: [0.6],
      css: ([flow = 0]) => `transform:translate(${round(flow)}px)`,
      // A flow that starts again puts the arrows back where they began.
      jump: ARROW.every / 4,
    },
  );
  const moves = `${classed(parts.sheet.classes([track]))} transform="translate(${round(flows[rest] ?? 0)})"`;
  const rows = stretches(geometry).map(({ at, along, start, length }) => {
    const places = arrowPlaces(start, length, Math.min(...flows), Math.max(...flows));
    const row = places.map(flatArrow).join("");
    const turned = [along.x, along.y, -along.y, along.x].map((v) => Number(v.toFixed(4)));
    const window = `x="${-CAP}" y="${-ARROW_ROOM / 2}" width="${round(length + 2 * CAP)}" height="${ARROW_ROOM}"`;
    return `<g transform="matrix(${turned.join(" ")} ${round(at.x)} ${round(at.y)})"><svg ${window} viewBox="${-CAP} ${-ARROW_ROOM / 2} ${round(length + 2 * CAP)} ${ARROW_ROOM}"><path d="${row}"${moves}/></svg></g>`;
  });
  return `<g data-part="arrows"${looks.arrows}${growing(edge, parts)}>${rows.join("")}</g>`;
};

/** Where the arrows on a stretch wait at no flow, in pixels along it, so that every flow brings the engine's own there. */
const arrowPlaces = (start: number, length: number, least: number, most: number): number[] => {
  const { every } = ARROW;
  const first = Math.ceil((start - most - FIRST_ARROW) / every);
  const last = Math.floor((start + length - least - FIRST_ARROW) / every);
  return Array.from(
    { length: Math.max(0, last - first + 1) },
    (_, i) => (first + i) * every + FIRST_ARROW - start,
  );
};

/** The straight stretches of a route: where each starts, its direction, and how far along the route it is. */
const stretches = ({ points }: EdgeGeometry) => {
  let start = 0;
  return points.slice(1).flatMap((b, i) => {
    const at = points[i] ?? b;
    const length = Math.hypot(b.x - at.x, b.y - at.y);
    if (length === 0) return [];
    const along = { x: (b.x - at.x) / length, y: (b.y - at.y) / length };
    start += length;
    return [{ at, along, start: start - length, length }];
  });
};

/** The arrows are uncovered a little behind the end of a line being drawn, inside its round tip. */
const growing = (edge: EdgeDrawing, parts: PictureParts): string => {
  const { length } = edge.geometry;
  const reach = edge.moments.map(({ draw }) => (draw >= 1 ? length : draw * length - TIP));
  return uncovering(edge, parts, reach, ARROW_ROOM);
};

/** A mask that uncovers what is on the route up to `reach` pixels at each frame, `room` wide; nothing when all of it always is. */
const uncovering = (
  edge: EdgeDrawing,
  parts: PictureParts,
  reach: readonly number[],
  room: number,
): string => {
  const { geometry } = edge;
  const window = uncovered(edge, parts, reach);
  if (!window) return "";
  const [xs, ys] = [geometry.points.map((p) => p.x), geometry.points.map((p) => p.y)];
  const [x, y] = [Math.min(...xs) - room, Math.min(...ys) - room].map(Math.floor);
  const [right, bottom] = [Math.max(...xs) + room, Math.max(...ys) + room];
  const box = `x="${x}" y="${y}" width="${Math.ceil(right - (x ?? 0))}" height="${Math.ceil(bottom - (y ?? 0))}"`;
  const id = parts.defs.add(
    (name) =>
      `<mask id="${name}" maskUnits="userSpaceOnUse" ${box}><polyline points="${routeOf(geometry)}" fill="none" stroke="#fff" stroke-width="${room}"${window}/></mask>`,
  );
  return ` mask="url(#${id})"`;
};

const pulsePicture = (edge: EdgeDrawing, parts: PictureParts): string => {
  const { geometry, moments, rest, looks } = edge;
  const travelling = moments.map(({ sent, land }) => sent > 0 && land < 1);
  if (!travelling.includes(true)) return "";
  const strokes = (name: PulseStroke["name"]) =>
    pulseStrokes(geometry.length)
      .filter((stroke) => stroke.name === name)
      .map(({ tail, width }) => {
        // Past the line's end the dash is cut off, which runs the tail in as the pulse lands.
        const solid = Math.round(tail);
        const from = moments.map(({ sent, land }) => sent * geometry.length - solid * (1 - land));
        return `<polyline points="${routeOf(geometry)}"${width ? ` stroke-width="${round(width)}"` : ""}${dash(edge, parts, solid, from)}/>`;
      })
      .join("");
  const { track, still } = shownWhile(travelling, rest, parts);
  return `${wavePicture(edge, parts)}<g data-part="pulse"${classed(parts.sheet.classes([track]))}${still}><g${looks.glow}>${strokes("edge-pulse-glow")}</g><g${looks.core}>${strokes("edge-pulse-core")}</g></g>`;
};

/** The wave a landing pulse sends out: one ellipse that grows, its line made thinner by as much as it is scaled up. */
const wavePicture = (edge: EdgeDrawing, { sheet }: PictureParts): string => {
  const { geometry, moments, rest, looks } = edge;
  const landing = moments.map(({ land }) => land > 0 && land < 1);
  if (!landing.includes(true)) return "";
  const largest = waveAt(1).radius;
  const { at } = geometry.pointAt(geometry.length);
  const waves = moments.map(({ land }) => waveAt(Math.min(1, Math.max(0, land))));
  const scales = waves.map(({ radius }) => radius / largest);
  const place = (scale: number, unit: string) =>
    `translate(${round(at.x)}${unit},${round(at.y)}${unit}) scale(${Number(scale.toFixed(3))})`;
  const width = (scale: number) => Number((looks.waveWidth / scale).toFixed(2));
  const opacities = waves.map(({ opacity }, i) => (landing[i] ? opacity : 0));
  const tracks = [
    sheet.track(
      opacities.map((o) => [o]),
      {
        tolerance: [0.02],
        css: ([o = 0]) => `opacity:${Number(o.toFixed(2))}`,
        jump: 0.5,
      },
    ),
    sheet.track(
      scales.map((s) => [s]),
      {
        tolerance: [0.01],
        css: ([s = 1]) => `transform:${place(s, "px")};stroke-width:${width(s)}`,
        jump: 0.4,
      },
    ),
  ];
  const still = scales[rest] ?? 1;
  return `<ellipse rx="${largest}" ry="${round(largest * geometry.flatness)}"${looks.wave}${classed(sheet.classes(tracks))} transform="${place(still, "")}" stroke-width="${width(still)}" opacity="${Number((opacities[rest] ?? 0).toFixed(2))}"/>`;
};
