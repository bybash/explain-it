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
  const nested = Array.from({ length: TAIL.strokes }, (_, i) => 1 - i / TAIL.strokes);
  // The whole glow under the whole core.
  const strokes = [
    ...nested.map((share) => ({
      share,
      name: "edge-pulse-glow",
      width: GLOW.head - (GLOW.head - GLOW.tail) * share,
    })),
    ...nested.map((share) => ({ share, name: "edge-pulse-core", width: undefined })),
  ].map(({ share, name, width }) => ({
    share,
    el: element("polyline", { class: name, "stroke-width": width?.toFixed(2) }, group),
  }));
  const tail = Math.min(TAIL.length, length * TAIL.share);
  return ({ sent, land }) => {
    const travelling = sent > 0 && land < 1;
    group.setAttribute("visibility", travelling ? "visible" : "hidden");
    const head = sent * length;
    for (const { share, el } of strokes) {
      if (travelling)
        el.setAttribute(
          "points",
          pointList(geometry.between(head - tail * share * (1 - land), head)),
        );
      else el.removeAttribute("points");
    }
    const landing = land > 0 && land < 1;
    const radius = landing ? WAVE.from + (WAVE.to - WAVE.from) * land : 0;
    wave.setAttribute("visibility", landing ? "visible" : "hidden");
    wave.setAttribute("rx", radius.toFixed(2));
    wave.setAttribute("ry", (radius * flatness).toFixed(2));
    wave.setAttribute("opacity", landing ? (1 - land).toFixed(3) : "0");
  };
};
