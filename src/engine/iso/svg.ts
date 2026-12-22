import { type IconNode, lucideIcon } from "../../schema/icons.ts";
import type { Rect } from "../overlays/regions.ts";
import { categoryStyle } from "../theme/kinds.ts";
import type { State } from "../timeline.ts";
import { inView, nameBox, rectangle, zoneBox } from "./names.ts";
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
    const icon = lucideIcon(node.icon);
    const size = Math.min(width, depth) * 0.54;
    if (icon) drawIcon(top, icon, (width - size) / 2, (depth - size) / 2, size);
    return poseNode(g, targets.node(node.id));
  });

  // Edge labels stand upright above everything, so a box never hides one.
  element("g", { class: "edge-labels" }, root);
  return (state) => {
    for (const pose of [...zonePosers, ...posers]) pose(state);
  };
};

/**
 * `shown` raises the node into place, `dim` fades it back, `pulse` lifts it
 * with a glow, and `subject` fills its name tag with its colour (16.3).
 */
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
    g.style.setProperty("--solid", `${((s.subject ?? 0) * 100).toFixed(1)}%`);
  };

/** Lucide draws on a 24 by 24 grid with 2-unit strokes. */
const LUCIDE_GRID = 24;
const LUCIDE_STROKE = 2;

/** Draws a Lucide icon of `size`, its top left at (x, y), lying flat on the top face of the node. */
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

/** Measure in the mounted SVG with the project's font, before any camera or timeline transform. */
const tagFor = (
  owner: Element,
  text: string,
  category: string,
  zone: boolean,
  maxWidth: number,
) => {
  const tag = element(
    "g",
    {
      class: zone ? "zone-name" : "node-name",
      style: zone
        ? undefined
        : `--name-bg:var(--name-bg-${category},var(--name-bg-accent));--name-text:var(--name-text-${category},var(--name-text-accent));--name-solid-text:var(--name-solid-text-${category},var(--name-solid-text-accent))`,
    },
    owner,
  );
  const bg = element("rect", { rx: zone ? 6 : 10 }, tag);
  const label = element(
    "text",
    { class: zone ? "zone-label" : "label", "text-anchor": "middle" },
    tag,
  ) as SVGTextElement;
  const measure = (line: string) => {
    label.textContent = line;
    return label.getComputedTextLength();
  };
  const fits = Math.min(zone ? 200 : 176, maxWidth - 24);
  const lines = labelLines(text, fits, measure);
  const widest = Math.max(...lines.map(measure));
  const font =
    parseFloat(getComputedStyle(label).fontSize) * Math.min(1, fits / Math.max(1, widest));
  label.style.fontSize = `${font}px`;
  const lineHeight = font * 1.25;
  const size = {
    width: Math.ceil(Math.min(fits, widest)) + 24,
    height: Math.ceil(lineHeight * lines.length) + 14,
  };
  const place = ({ x, y, width, height }: Rect) => {
    for (const [key, value] of Object.entries({ x, y, width, height }))
      bg.setAttribute(key, String(value));
    label.replaceChildren();
    lines.forEach((line, i) => {
      const el = lines.length === 1 ? label : element("tspan", {}, label);
      el.setAttribute("x", String(x + width / 2));
      el.setAttribute(
        "y",
        String(y + height / 2 + font * 0.35 + (i - (lines.length - 1) / 2) * lineHeight),
      );
      el.textContent = line;
    });
  };
  return { size, place };
};

/** Reserve positions for the entire scene. Seeking, fading and revealing an edge never move a name. */
export const renderNames = (
  stage: SVGSVGElement,
  scene: Scene,
  boxes: readonly Polygon[],
  bounds: Rect,
  reserved: readonly Polygon[] = [],
): Polygon[] => {
  const obstacles = [...boxes, ...reserved];
  const owners = stage.querySelectorAll(".node");
  scene.nodes.forEach((node, i) => {
    const owner = owners[i],
      outline = boxes[i];
    if (!owner || !outline || !inView(outline, bounds)) return;
    const tag = tagFor(owner, node.label, node.category, false, bounds.width);
    const box = nameBox(outline, tag.size, bounds, obstacles);
    tag.place(box);
    obstacles.push(rectangle(box));
  });
  const zones = stage.querySelectorAll(".zone");
  scene.zones.forEach((zone, i) => {
    const owner = zones[i];
    if (!owner || !inView(zone.polygon, bounds)) return;
    const heading = element("g", { class: "zone-heading" }, owner);
    const tag = tagFor(heading, zone.label, zone.category, true, bounds.width);
    const { box, anchor } = zoneBox(zone.polygon, tag.size, bounds, obstacles);
    const left = anchor.x > box.x + box.width / 2;
    const x = left ? box.x + box.width : box.x,
      y = box.y + box.height / 2;
    element(
      "path",
      { d: `M${anchor.x} ${anchor.y} L${x + (left ? 14 : -14)} ${y} H${x}` },
      heading,
    );
    element("circle", { cx: anchor.x, cy: anchor.y, r: 4 }, heading);
    tag.place(box);
    obstacles.push(rectangle(box));
  });
  return obstacles;
};
