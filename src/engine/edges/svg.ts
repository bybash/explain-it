import type { Rect } from "../../checks/geometry.ts";
import { element } from "../iso/element.ts";
import type { ScreenPoint } from "../iso/project.ts";
import { dimOpacity } from "../iso/tweens.ts";
import { categoryStyle } from "../theme/kinds.ts";
import type { State } from "../timeline.ts";
import { drawArrows } from "./arrows.ts";
import { edgeTarget } from "./flow.ts";
import { type EdgeGeometry, placeLabel, pointList, routeInView } from "./geometry.ts";
import { drawPulse } from "./pulse.ts";

export type EdgeDrawing = {
  readonly id: string;
  readonly geometry: EdgeGeometry;
  readonly label?: string;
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
 * the theme. A `dim` state fades it back with the nodes.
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
  const posers = edges.map(({ id, geometry, label, category }) => {
    const style = categoryStyle(category);
    const g = element("g", { class: "edge", "data-id": id, style }, layers.lines);
    const line = element("polyline", { class: "edge-line" }, g);
    const poseArrows = drawArrows(g, geometry);
    const posePulse = drawPulse(g, geometry);
    const pill =
      label && (!bounds || routeInView(geometry.points, bounds))
        ? labelPill(layers.labels, id, label, geometry, style, avoid, bounds)
        : undefined;

    return (state: State): void => {
      const s = state[edgeTarget(id)] ?? {};
      const { draw = 0, flow = 0, sent = 0, land = 0 } = s;
      const visibility = draw > 0 ? "visible" : "hidden";
      const faded = dimOpacity(s.dim);
      g.setAttribute("visibility", visibility);
      g.setAttribute("opacity", faded.toFixed(3));
      line.setAttribute("points", pointList(geometry.drawn(draw)));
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
 * already placed (see `placeLabel`), which it then joins in `avoid`. It
 * measures its text first, so it needs a live DOM.
 */
const labelPill = (
  parent: Element,
  id: string,
  text: string,
  geometry: EdgeGeometry,
  style: string,
  avoid: (readonly ScreenPoint[])[],
  bounds?: Rect,
): SVGElement => {
  const g = element("g", { class: "edge-label", "data-id": id, opacity: 0, style }, parent);
  const rect = element("rect", {}, g);
  const label = element(
    "text",
    { "text-anchor": "middle", "dominant-baseline": "central" },
    g,
  ) as SVGTextElement;
  label.textContent = text;
  const box = label.getBBox();
  const width = box.width + 2 * PILL_PADDING.x;
  const height = box.height + 2 * PILL_PADDING.y;
  const at = placeLabel(geometry.points, { width, height }, avoid, geometry.label, bounds);
  label.setAttribute("x", at.x.toFixed(2));
  label.setAttribute("y", at.y.toFixed(2));
  avoid.push([
    { x: at.x - width / 2, y: at.y - height / 2 },
    { x: at.x + width / 2, y: at.y - height / 2 },
    { x: at.x + width / 2, y: at.y + height / 2 },
    { x: at.x - width / 2, y: at.y + height / 2 },
  ]);
  rect.setAttribute("x", (at.x - width / 2).toFixed(2));
  rect.setAttribute("y", (at.y - height / 2).toFixed(2));
  rect.setAttribute("width", width.toFixed(2));
  rect.setAttribute("height", height.toFixed(2));
  rect.setAttribute("rx", (height / 2).toFixed(2));
  return g;
};
