import type { Rect } from "../../checks/geometry.ts";
import type { PartStatus } from "../../schema/notes.ts";
import { element } from "../iso/element.ts";
import { rectangle } from "../iso/names.ts";
import type { ScreenPoint } from "../iso/project.ts";
import { statusChip, TAG_STATUS } from "../iso/tag.ts";
import { dimOpacity } from "../iso/tweens.ts";
import { categoryStyle } from "../theme/kinds.ts";
import type { State } from "../timeline.ts";
import { DASHES, dashOffset, drawArrows, wrapped } from "./arrows.ts";
import { edgeTarget } from "./flow.ts";
import { type EdgeGeometry, placeLabel, pointList, routeInView } from "./geometry.ts";
import { drawPulse } from "./pulse.ts";

export type EdgeDrawing = {
  readonly id: string;
  readonly geometry: EdgeGeometry;
  readonly label?: string;
  /** What its label says after its words, for an edge that is not as it always was (decision 132). */
  readonly status?: PartStatus;
  /** The palette category it is coloured with. */
  readonly category: string;
};

/** Sets every edge from the timeline's state; edges missing from it stay hidden. */
export type ApplyEdges = (state: State) => void;

/** Space around a label inside its pill, in pixels. */
const PILL_PADDING = { x: 12, y: 7 };

/** Where edges are drawn: lines on the floor under the nodes, labels above them. */
export type EdgeLayers = { readonly lines: SVGGElement; readonly labels: SVGGElement };

/**
 * Draws edges and returns the function that poses them for a moment of the
 * timeline. Each edge is a solid line with small arrows moving inside it, a
 * travelling pulse and a label pill, all in the edge's category colour from
 * the theme. The line of one that is only proposed is dashed, each dash
 * moving with the arrow on it. A `dim` state fades it back with the nodes.
 */
export const renderEdges = (
  layers: EdgeLayers,
  edges: readonly EdgeDrawing[],
  /** The boxes' outlines, which labels keep clear of. */
  boxes: readonly (readonly ScreenPoint[])[] = [],
  bounds?: Rect,
): ApplyEdges => {
  layers.lines.replaceChildren();
  layers.labels.replaceChildren();
  // Each label keeps clear of the boxes and of the labels placed before it.
  const avoid = [...boxes];
  const posers = edges.map(({ id, geometry, label, status, category }) => {
    const style = categoryStyle(category);
    const g = element("g", { class: "edge", "data-id": id, style }, layers.lines);
    const dashed = status === "proposed";
    const line = element(
      "polyline",
      dashed
        ? { class: "edge-line edge-dashed", "stroke-dasharray": DASHES }
        : { class: "edge-line" },
      g,
    );
    const poseArrows = drawArrows(g, geometry);
    const posePulse = drawPulse(g, geometry);
    const pill =
      (label || status) && (!bounds || routeInView(geometry.points, bounds))
        ? labelPill(layers.labels, { id, label, status }, geometry, style, avoid, bounds)
        : undefined;

    return (state: State): void => {
      const s = state[edgeTarget(id)] ?? {};
      const { draw = 0, flow = 0, sent = 0, land = 0 } = s;
      const visibility = draw > 0 ? "visible" : "hidden";
      const faded = dimOpacity(s.dim);
      g.setAttribute("visibility", visibility);
      g.setAttribute("opacity", faded.toFixed(3));
      line.setAttribute("points", pointList(geometry.drawn(draw)));
      if (dashed)
        line.setAttribute("stroke-dashoffset", wrapped(dashOffset(geometry, flow)).toFixed(2));
      poseArrows({ draw, flow });
      posePulse({ sent, land });
      pill?.setAttribute("visibility", visibility);
      pill?.setAttribute("opacity", ((s.label ?? 0) * faded).toFixed(3));
    };
  });
  return (state) => {
    for (const pose of posers) pose(state);
  };
};

/**
 * An upright pill on its edge's line, where it covers no box and no label
 * already placed (see `placeLabel`), which it then joins in `avoid`. A
 * status is on a chip after the words, as on a node's name tag; an edge with
 * no words has the chip alone. It measures its text first, so it needs a
 * live DOM.
 */
const labelPill = (
  parent: Element,
  {
    id,
    label: text,
    status,
  }: {
    readonly id: string;
    readonly label: string | undefined;
    readonly status: PartStatus | undefined;
  },
  geometry: EdgeGeometry,
  style: string,
  avoid: (readonly ScreenPoint[])[],
  bounds?: Rect,
): SVGElement => {
  const g = element("g", { class: "edge-label", "data-id": id, opacity: 0, style }, parent);
  const words = text ? pillWords(g, text) : undefined;
  const chip = status ? statusChip(g, status) : undefined;
  /** What the status takes of the pill after the words: its end stands nearer the pill's than theirs does. */
  const trail = words && chip ? TAG_STATUS.gap + chip.width + TAG_STATUS.end - PILL_PADDING.x : 0;
  const width = words ? words.width + trail : (chip?.width ?? 0);
  const height = words?.height ?? chip?.height ?? 0;
  const at = placeLabel(geometry.points, { width, height }, avoid, geometry.label, bounds);
  const [left, top] = [at.x - width / 2, at.y - height / 2];
  avoid.push(rectangle({ x: left, y: top, width, height }));
  words?.place({ x: left, y: top, width, height }, at.x - trail / 2);
  chip?.place(words ? left + width - TAG_STATUS.end - chip.width : left, at.y);
  return g;
};

/** A label's words in their pill: the size it needs for them alone, and `place`, which puts it in `box` with them around `middle`. */
const pillWords = (parent: Element, text: string) => {
  const rect = element("rect", {}, parent);
  const label = element(
    "text",
    { "text-anchor": "middle", "dominant-baseline": "central" },
    parent,
  ) as SVGTextElement;
  label.textContent = text;
  const box = label.getBBox();
  return {
    width: box.width + 2 * PILL_PADDING.x,
    height: box.height + 2 * PILL_PADDING.y,
    place: ({ x, y, width, height }: Rect, middle: number): void => {
      label.setAttribute("x", middle.toFixed(2));
      label.setAttribute("y", (y + height / 2).toFixed(2));
      for (const [name, value] of Object.entries({ x, y, width, height, rx: height / 2 }))
        rect.setAttribute(name, value.toFixed(2));
    },
  };
};
