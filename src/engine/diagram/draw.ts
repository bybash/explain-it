import { DEFAULT_CATEGORY } from "../../schema/colours.ts";
import { ANGLE_ELEVATIONS, type Config } from "../../schema/config.ts";
import { orThrow } from "../../schema/errors.ts";
import type { Graph } from "../../schema/graph.ts";
import type { Layout } from "../../schema/layout.ts";
import type { Notes } from "../../schema/notes.ts";
import { type Size, stageOf } from "../../schema/stage.ts";
import { edgeRoutes } from "../edges/fallback.ts";
import { edgeTarget } from "../edges/flow.ts";
import { edgeGeometry } from "../edges/geometry.ts";
import { renderEdges } from "../edges/svg.ts";
import { fitView } from "../iso/frame.ts";
import { framingPoints } from "../iso/framing.ts";
import { nameRegion } from "../iso/names.ts";
import type { View } from "../iso/project.ts";
import { buildScene, statusOf } from "../iso/scene.ts";
import { renderNames, renderScene } from "../iso/svg.ts";
import { nodeTarget, zoneTarget } from "../iso/tweens.ts";
import type { State } from "../timeline.ts";
import { plainColour } from "./colour.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Space around the graph on the stage, and around the drawing once it is cut out, in pixels. */
const MARGIN = { stage: 60, cut: 32 } as const;

/**
 * What a drawn element's look is made of, copied from its computed style
 * onto it, with SVG's own defaults, which the file's root starts from.
 */
const SHAPE_STYLES: Readonly<Record<string, string>> = {
  fill: "rgb(0, 0, 0)",
  "fill-opacity": "1",
  stroke: "none",
  "stroke-opacity": "1",
  "stroke-width": "1px",
  "stroke-dasharray": "none",
  "stroke-linecap": "butt",
  "stroke-linejoin": "miter",
};
/** The look of a gradient's stop, which SVG never inherits. */
const STOP_STYLES: Readonly<Record<string, string>> = { "stop-color": "" };
/** Text's own look, written on every text element: few, and they need it. */
const TEXT_STYLES = ["font-size", "font-weight"] as const;
const COLOURS: ReadonlySet<string> = new Set(["fill", "stroke", "stop-color"]);
/** What only the page uses, and the file does without. */
const PAGE_ONLY = ".node-outline";

/** A part of the stage, in its pixels. */
export type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** The diagram as a file needs it: an SVG that stands alone, and where it is on the stage. */
export type Diagram = { readonly svg: string; readonly box: Box };

/**
 * Draws the whole graph into `frame` as one still (decision 057): every
 * node, zone and edge with its label, as the video draws them, framed
 * together and in the theme already on the page. Returns it as an SVG that
 * needs no page styles, cut to the drawing, and where that is on the stage
 * for a PNG of the same part.
 */
export const drawDiagram = (
  frame: HTMLElement,
  {
    graph,
    layout,
    config,
    notes,
  }: { graph: Graph; layout: Layout; config: Config; notes?: Pick<Notes, "status"> | undefined },
): Diagram => {
  frame.replaceChildren();
  const size = stageOf(config.output.format);
  const stage = document.createElementNS(SVG_NS, "svg");
  stage.setAttribute("class", "stage");
  stage.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
  frame.appendChild(stage);

  const elevation = ANGLE_ELEVATIONS[config.angle];
  const routes = edgeRoutes(graph, layout, elevation);
  const shapeAt = (view: View) =>
    orThrow(buildScene(graph, layout.positions, view, notes?.status), "diagram");
  const unitView: View = { scale: 1, originX: 0, originY: 0, elevation };
  const unit = shapeAt(unitView);
  const view = {
    ...fitView(
      framingPoints(unit, Object.values(routes), unitView),
      nameRegion({
        x: MARGIN.stage,
        y: MARGIN.stage,
        width: size.width - 2 * MARGIN.stage,
        height: size.height - 2 * MARGIN.stage,
      }),
    ),
    elevation,
  };
  const shape = shapeAt(view);
  const applyNodes = renderScene(stage, shape, { node: nodeTarget, zone: zoneTarget });
  const occluders = shape.nodes.map((n) => n.reach);
  const lines = stage.querySelector<SVGGElement>(".edges");
  const labels = stage.querySelector<SVGGElement>(".edge-labels");
  if (!lines || !labels) throw new Error("missing edge layers");
  const bounds = {
    x: MARGIN.cut,
    y: MARGIN.cut,
    width: size.width - 2 * MARGIN.cut,
    height: size.height - 2 * MARGIN.cut,
  };
  const obstacles = renderNames(stage, shape, occluders, bounds);
  const applyEdges = renderEdges(
    { lines, labels },
    graph.edges.map((edge) => ({
      id: edge.id,
      geometry: edgeGeometry(routes[edge.id] ?? [], view, occluders),
      ...(edge.label === undefined ? {} : { label: edge.label }),
      ...statusOf(notes?.status, edge.id),
      category: edge.category ?? DEFAULT_CATEGORY,
    })),
    obstacles,
    bounds,
  );
  // Nodes and zones missing from the state show in full; every edge is drawn, its label shown.
  const state: State = Object.fromEntries(
    graph.edges.map((edge) => [edgeTarget(edge.id), { draw: 1, label: 1 }]),
  );
  applyNodes(state);
  applyEdges(state);

  const box = drawnBox(stage, size);
  return { svg: standaloneSvg(stage, box, graph.title), box };
};

/** What the graph covers on the stage, with a margin, inside the stage; the floor's dots do not count. */
const drawnBox = (stage: SVGSVGElement, size: Size): Box => {
  const parts = [".zones", ".edges", ".nodes", ".edge-labels"]
    .map((layer) => stage.querySelector<SVGGraphicsElement>(layer)?.getBBox())
    .filter((b): b is DOMRect => b !== undefined && b.width > 0 && b.height > 0);
  const left = Math.max(0, Math.floor(Math.min(...parts.map((b) => b.x)) - MARGIN.cut));
  const top = Math.max(0, Math.floor(Math.min(...parts.map((b) => b.y)) - MARGIN.cut));
  const right = Math.min(
    size.width,
    Math.ceil(Math.max(...parts.map((b) => b.x + b.width)) + MARGIN.cut),
  );
  const bottom = Math.min(
    size.height,
    Math.ceil(Math.max(...parts.map((b) => b.y + b.height)) + MARGIN.cut),
  );
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/**
 * The stage as an SVG file that looks the same with no page around it: each
 * shown element's computed look written on it, unseen ones (an edge's
 * pulse, at rest) and the floor's dots outside `box` left out, the
 * page's background behind, cut to `box`, and named `title`.
 */
const standaloneSvg = (stage: SVGSVGElement, box: Box, title: string): string => {
  const copy = stage.cloneNode(true) as SVGSVGElement;
  const live = [...stage.querySelectorAll("*")];
  const copies = [...copy.querySelectorAll("*")];
  const outside = (el: Element) => {
    if (el.tagName !== "circle" || !el.parentElement?.classList.contains("floor")) return false;
    const x = Number(el.getAttribute("cx"));
    const y = Number(el.getAttribute("cy"));
    return x < box.x || y < box.y || x > box.x + box.width || y > box.y + box.height;
  };
  live.forEach((el, i) => {
    const copied = copies[i];
    if (!copied) return;
    const style = getComputedStyle(el);
    // An unseen element goes with all it holds: nothing the engine draws shows inside a hidden group.
    const unseen =
      style.visibility === "hidden" || style.display === "none" || style.opacity === "0";
    if (unseen || outside(el) || el.matches(PAGE_ONLY)) {
      copied.remove();
      return;
    }
    // Each look is written only where it differs from what the element inherits in the file:
    // its parent's, which is written the same way, or SVG's own default under the root.
    const up = el.parentNode;
    const parent = up === stage || !(up instanceof Element) ? undefined : up;
    const inherited = parent ? getComputedStyle(parent) : undefined;
    const looks = el.tagName === "stop" ? STOP_STYLES : SHAPE_STYLES;
    for (const [property, initial] of Object.entries(looks)) {
      const value = style.getPropertyValue(property);
      if (value && value !== (inherited?.getPropertyValue(property) || initial))
        copied.setAttribute(property, COLOURS.has(property) ? plainColour(value) : value);
      // Written on the element as the page's own colours, and the same as what it inherits.
      else copied.removeAttribute(property);
    }
    if (el.tagName === "text")
      for (const property of TEXT_STYLES)
        copied.setAttribute(property, style.getPropertyValue(property));
    for (const attribute of ["class", "style", "data-id", "visibility"])
      copied.removeAttribute(attribute);
  });
  const font = getComputedStyle(stage).fontFamily;
  for (const attribute of ["class", "style"]) copy.removeAttribute(attribute);
  copy.setAttribute("xmlns", SVG_NS);
  copy.setAttribute("viewBox", `${box.x} ${box.y} ${box.width} ${box.height}`);
  copy.setAttribute("width", String(box.width));
  copy.setAttribute("height", String(box.height));
  copy.setAttribute("font-family", font);
  copy.setAttribute("role", "img");
  const background = document.createElementNS(SVG_NS, "rect");
  for (const [attribute, value] of Object.entries({ ...box, fill: pageBackground() }))
    background.setAttribute(attribute, String(value));
  // Named by the graph's title, for screen readers and for viewers that show a name.
  const named = document.createElementNS(SVG_NS, "title");
  named.textContent = title;
  copy.prepend(named, background);
  return new XMLSerializer().serializeToString(copy);
};

const pageBackground = (): string => plainColour(getComputedStyle(document.body).backgroundColor);
