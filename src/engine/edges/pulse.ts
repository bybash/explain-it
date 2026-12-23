import { element } from "../iso/element.ts";
import { type EdgeGeometry, pointList } from "./geometry.ts";

/**
 * The pulse's tail, in pixels, and at most this share of a short line; and
 * the strokes it is built from. Each stroke runs from the head a little less
 * far back than the one before, so together they fade towards the tail. A
 * gradient could not follow a line round its corners.
 */
const TAIL = { length: 130, share: 0.6, strokes: 8 } as const;
/** How wide the glow is, in pixels: at the tail, and at the head. */
const GLOW = { tail: 12, head: 30 } as const;

/** The wave a landing pulse sends over the floor: its half-width as it leaves and as it goes, in pixels. */
const WAVE = { from: 15, to: 36 } as const;

/** The wave's half-width, in pixels, and its opacity, once a pulse has `land`ed this far. */
export const waveAt = (land: number): { readonly radius: number; readonly opacity: number } => ({
  radius: WAVE.from + (WAVE.to - WAVE.from) * land,
  opacity: 1 - land,
});

/** One stroke of a pulse: its class, how far it reaches back from the head, and its own width when it has one. */
export type PulseStroke = {
  readonly name: "edge-pulse-glow" | "edge-pulse-core";
  readonly tail: number;
  readonly width?: number;
};

/** The strokes of the pulse on a line of `length`, from back to front: the whole glow under the whole core. */
export const pulseStrokes = (length: number): readonly PulseStroke[] => {
  const longest = Math.min(TAIL.length, length * TAIL.share);
  const shares = Array.from({ length: TAIL.strokes }, (_, i) => 1 - i / TAIL.strokes);
  return [
    ...shares.map((share) => ({
      name: "edge-pulse-glow" as const,
      tail: longest * share,
      width: GLOW.head - (GLOW.head - GLOW.tail) * share,
    })),
    ...shares.map((share) => ({ name: "edge-pulse-core" as const, tail: longest * share })),
  ];
};

/** Poses a line's pulse: its head `sent` of the way along, and how far it has `land`ed. */
export type PosePulse = (state: { readonly sent: number; readonly land: number }) => void;

/**
 * A pulse that travels along a line (decision 110): a bright core inside the
 * line, in a glow of the line's own colour that is widest at the head. As it
 * lands, its tail runs in after it and a wave spreads over the floor.
 */
export const drawPulse = (parent: Element, geometry: EdgeGeometry): PosePulse => {
  const { length, flatness } = geometry;
  const { at } = geometry.pointAt(length);
  const place = { cx: at.x.toFixed(2), cy: at.y.toFixed(2), visibility: "hidden" };
  const wave = element("ellipse", { class: "edge-wave", ...place }, parent);
  const group = element("g", { class: "edge-pulse", visibility: "hidden" }, parent);
  const strokes = pulseStrokes(length).map(({ name, tail, width }) => ({
    tail,
    el: element("polyline", { class: name, "stroke-width": width?.toFixed(2) }, group),
  }));
  return ({ sent, land }) => {
    const travelling = sent > 0 && land < 1;
    group.setAttribute("visibility", travelling ? "visible" : "hidden");
    const head = sent * length;
    for (const { tail, el } of strokes) {
      if (travelling)
        el.setAttribute("points", pointList(geometry.between(head - tail * (1 - land), head)));
      else el.removeAttribute("points");
    }
    const landing = land > 0 && land < 1;
    const { radius, opacity } = landing ? waveAt(land) : { radius: 0, opacity: 0 };
    wave.setAttribute("visibility", landing ? "visible" : "hidden");
    wave.setAttribute("rx", radius.toFixed(2));
    wave.setAttribute("ry", (radius * flatness).toFixed(2));
    wave.setAttribute("opacity", landing ? opacity.toFixed(3) : "0");
  };
};
