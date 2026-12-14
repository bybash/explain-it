import { type IconNode, lucideIcon } from "../../schema/icons.ts";
import { categoryStyle } from "../theme/kinds.ts";
import type { State } from "../timeline.ts";
import type { ScreenPoint } from "./project.ts";
import type { Polygon, Scene } from "./scene.ts";
import { dimOpacity, NODE_TIMING } from "./tweens.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

type Attributes = Readonly<Record<string, string | number | undefined>>;

const element = (tag: string, attributes: Attributes, parent?: Element): SVGElement => {
  const el = document.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [name, value] of Object.entries(attributes))
    if (value !== undefined) el.setAttribute(name, String(value));
  parent?.appendChild(el);
  return el;
};

const points = (polygon: Polygon): string =>
  polygon.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/** Sets every node and zone from the timeline's state; one missing from it shows in full. */
export type ApplyNodes = (state: State) => void;

/** How far a highlighted node lifts, in pixels, and how wide its glow spreads at the peak. */
const PULSE = { lift: 8, glow: 22 };

/**
 * Draws a scene into `root` as SVG: floor, then zones, an empty `.edges`
 * layer, nodes in depth order, and an empty `.edge-labels` layer. The empty
 * layers are filled by `renderEdges`. Colours come from the theme's CSS
 * custom properties (see `stage.css`); each element names its category. This is the thin browser edge of the
 * engine; the geometry is all in `buildScene`, which is unit-tested.
 * Returns the function that poses nodes and zones for a moment of the
 * timeline, reading their state from the `targets` named for each id, such as
 * `nodeTarget` and `zoneTarget` (see `iso/tweens.ts`).
 */
export const renderScene = (
  root: SVGSVGElement,
  scene: Scene,
  targets: { readonly node: (id: string) => string; readonly zone: (id: string) => string },
): ApplyNodes => {
  root.replaceChildren();

  const floor = element("g", { class: "floor" }, root);
  for (const dot of scene.floor) {
    element(
      "circle",
      {
        cx: dot.at.x.toFixed(1),
        cy: dot.at.y.toFixed(1),
        r: dot.major ? 2.2 : 1.2,
        opacity: dot.opacity.toFixed(2),
      },
      floor,
    );
  }

  const zones = element("g", { class: "zones" }, root);
  const zonePosers = scene.zones.map((zone) => {
    const g = element(
      "g",
      { class: "zone", "data-id": zone.id, style: categoryStyle(zone.category) },
      zones,
    );
    element("polygon", { points: points(zone.polygon) }, g);
    const [, right, front, left] = zone.polygon;
    if (right && front && left) {
      // Flat on the floor along the front-left edge, just outside the platform: the
      // zone's own boxes stand on the platform, so they can never cover it there.
      const along = unit(left, front);
      const out = unit(right, front);
      const label = element(
        "text",
        {
          class: "zone-label",
          x: ZONE_LABEL.inset,
          y: ZONE_LABEL.gap,
          "dominant-baseline": "hanging",
          transform: `matrix(${[along.x, along.y, out.x, out.y, left.x, left.y].map((n) => n.toFixed(4)).join(" ")})`,
        },
        g,
      );
      label.textContent = zone.label;
    }
    const target = targets.zone(zone.id);
    // `shown` raises the platform with its first node; `dim` fades it, label and all.
    return (state: State): void => {
      const s = state[target] ?? {};
      const opacity = (s.shown ?? 1) * dimOpacity(s.dim);
      g.setAttribute("visibility", opacity > 0 ? "visible" : "hidden");
      g.setAttribute("opacity", opacity.toFixed(3));
    };
  });

  // Edges lie on the floor, so they go over the zones and under the nodes.
  element("g", { class: "edges" }, root);

  const nodes = element("g", { class: "nodes" }, root);
  const posers = scene.nodes.map((node) => {
    const g = element(
      "g",
      { class: `node kind-${node.kind}`, "data-id": node.id, style: categoryStyle(node.category) },
      nodes,
    );
    element("polygon", { class: "face-left", points: points(node.faces.left) }, g);
    element("polygon", { class: "face-right", points: points(node.faces.right) }, g);
    element("polygon", { class: "face-top", points: points(node.faces.top) }, g);
    const { width, depth, transform } = node.topContent;
    const top = element("g", { transform: `matrix(${transform.join(",")})` }, g);
    const label = element("text", { class: "label", "text-anchor": "middle" }, top);
    const icon = lucideIcon(node.icon);
    placeTop(top, label as SVGTextElement, node.label, icon, width, depth);
    return poseNode(g, targets.node(node.id));
  });

  // Edge labels stand upright above everything, so a box never hides one.
  element("g", { class: "edge-labels" }, root);
  return (state) => {
    for (const pose of [...zonePosers, ...posers]) pose(state);
  };
};

/** `shown` raises the node into place, `dim` fades it back, `pulse` lifts it with a glow. */
const poseNode =
  (g: SVGElement, target: string) =>
  (state: State): void => {
    const s = state[target] ?? {};
    const shown = s.shown ?? 1;
    const pulse = s.pulse ?? 0;
    const opacity = shown * dimOpacity(s.dim);
    g.setAttribute("visibility", opacity > 0 ? "visible" : "hidden");
    g.setAttribute("opacity", opacity.toFixed(3));
    const y = (1 - shown) * NODE_TIMING.rise - pulse * PULSE.lift;
    g.setAttribute("transform", `translate(0 ${y.toFixed(2)})`);
    g.style.filter =
      pulse > 0 ? `drop-shadow(0 0 ${(pulse * PULSE.glow).toFixed(1)}px var(--cat))` : "";
  };

/** A zone's label: how far along the front-left edge it starts, and how far outside it. */
const ZONE_LABEL = { inset: 14, gap: 8 } as const;

/** The unit vector from `a` towards `b`. */
const unit = (a: ScreenPoint, b: ScreenPoint): ScreenPoint => {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
};

/** The icon's largest size, as shares of the top face's width and depth. */
const ICON = { ofWidth: 0.34, ofDepth: 0.4 };

/** Lucide draws on a 24 by 24 grid with 2-unit strokes. */
const LUCIDE_GRID = 24;
const LUCIDE_STROKE = 2;

/** Draws a Lucide icon of `size`, its top left at (x, y), lying flat on the top face like the label. */
const drawIcon = (parent: Element, icon: IconNode, x: number, y: number, size: number): void => {
  const g = element(
    "g",
    {
      class: "icon",
      "stroke-width": LUCIDE_STROKE,
      transform: `translate(${x},${y}) scale(${size / LUCIDE_GRID})`,
    },
    parent,
  );
  for (const [tag, attributes] of icon) {
    element(tag, attributes, g);
  }
};

/** Share of the top face's width a label may use, and of its depth the icon and label may fill together. */
const LABEL_WIDTH = 0.82;
const CONTENT_DEPTH = 0.84;
/** A label's line height, and the gap between the icon and the label, as shares of its font size. */
const LINE_HEIGHT = 1.12;
const ICON_GAP = 0.35;
/** Where a line's baseline sits below its top, as a share of the font size. */
const ASCENT = 0.8;
/** How far the last line reaches below its baseline, as a share of the font size. */
const DESCENT = 0.25;

/**
 * The label in one line, or two split at the space that keeps the longer
 * line shortest; `measure` gives a text's width at the current size.
 */
export const labelLines = (
  label: string,
  fits: number,
  measure: (text: string) => number,
): readonly string[] => {
  if (measure(label) <= fits) return [label];
  const words = label.split(" ");
  let best: readonly string[] = [label];
  let longest = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const wider = Math.max(...lines.map(measure));
    if (wider < longest) [best, longest] = [lines, wider];
  }
  return best;
};

/**
 * Lays the icon and the label out on the top face: the label in one line,
 * or two when one is too long, and only then a smaller font; the icon above
 * it; the two centred together, so a wide, shallow box has the same space
 * above as below. It measures, so it needs a live DOM.
 */
const placeTop = (
  top: Element,
  label: SVGTextElement,
  text: string,
  icon: IconNode | undefined,
  width: number,
  depth: number,
): void => {
  const fits = width * LABEL_WIDTH;
  let size = Number.parseFloat(getComputedStyle(label).fontSize);
  const measure = (t: string) => {
    label.textContent = t;
    return label.getComputedTextLength();
  };
  const lines = labelLines(text, fits, measure);
  const wider = Math.max(...lines.map(measure));
  if (wider > fits) size *= fits / wider;
  let iconSize = icon ? Math.min(width * ICON.ofWidth, depth * ICON.ofDepth) : 0;
  const textHeight = () => size * (ASCENT + LINE_HEIGHT * (lines.length - 1) + DESCENT);
  const total = () => iconSize + (icon ? size * ICON_GAP : 0) + textHeight();
  const room = depth * CONTENT_DEPTH;
  // A shallow box: the icon gives way first, then the label.
  if (total() > room && icon) iconSize = Math.max(0, iconSize - (total() - room));
  if (total() > room) size *= room / total();
  const start = (depth - total()) / 2;
  if (icon && iconSize > 0) drawIcon(top, icon, (width - iconSize) / 2, start, iconSize);
  const first = start + (icon ? iconSize + size * ICON_GAP : 0) + size * ASCENT;
  label.style.fontSize = `${size}px`;
  label.setAttribute("x", String(width / 2));
  label.setAttribute("y", String(first));
  // One line stays plain text, as posters and checks read it; two are a tspan each.
  label.textContent = lines.length === 1 ? (lines[0] ?? "") : "";
  if (lines.length > 1)
    lines.forEach((line, i) => {
      const span = document.createElementNS(SVG_NS, "tspan");
      span.setAttribute("x", String(width / 2));
      span.setAttribute("y", String(first + i * size * LINE_HEIGHT));
      span.textContent = line;
      label.appendChild(span);
    });
};
