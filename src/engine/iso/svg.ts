import { type IconNode, LUCIDE_GRID, LUCIDE_STROKE, lucideIcon } from "../../schema/icons.ts";
import type { Rect } from "../overlays/regions.ts";
import { categoryStyle } from "../theme/kinds.ts";
import type { State } from "../timeline.ts";
import { element } from "./element.ts";
import { objectPose } from "./motion.ts";
import { inView, nameBox, rectangle, zoneBox } from "./names.ts";
import { drawObject } from "./object-svg.ts";
import type { Polygon, Scene } from "./scene.ts";
import { dimOpacity } from "./tweens.ts";

const points = (polygon: Polygon): string =>
  polygon.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/** Sets every node and zone from the timeline's state; one missing from it shows in full. */
export type ApplyNodes = (state: State) => void;

/** How wide a highlighted node's glow spreads, in pixels. */
const GLOW = 22;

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
    const target = targets.node(node.id);
    // An id on the page, from a target such as `scene/node`.
    const object = drawObject(g, node.object, `ink-${target.replace(/[^\w-]/g, ".")}`);
    // Unseen: the checks measure it, and it rings the node the keyboard is on.
    element("polygon", { class: "node-outline", points: points(node.outline) }, g);
    return poseNode(g, object, target);
  });

  // Edge labels stand upright above everything, so an object never hides one.
  element("g", { class: "edge-labels" }, root);
  return (state) => {
    for (const pose of [...zonePosers, ...posers]) pose(state);
  };
};

/**
 * Poses a node for one moment: `objectPose` says where its object is, `dim`
 * fades all of it back, `pulse` gives it a glow, and `subject` fills its name
 * tag with its colour (16.3). The name shows with the platform.
 */
const poseNode =
  (g: SVGElement, object: SVGElement, target: string) =>
  (state: State): void => {
    const s = state[target] ?? {};
    const pose = objectPose(s);
    const pulse = s.pulse ?? 0;
    const opacity = pose.platform * dimOpacity(s.dim);
    g.setAttribute("visibility", opacity > 0 ? "visible" : "hidden");
    g.setAttribute("opacity", opacity.toFixed(3));
    object.setAttribute("opacity", pose.object.toFixed(3));
    object.setAttribute(
      "transform",
      `translate(0 ${(-pose.lift).toFixed(3)}) scale(${pose.scale.toFixed(4)})`,
    );
    g.style.filter = pulse > 0 ? `drop-shadow(0 0 ${(pulse * GLOW).toFixed(1)}px var(--cat))` : "";
    g.style.setProperty("--solid", `${((s.subject ?? 0) * 100).toFixed(1)}%`);
  };

/** Draws a Lucide icon of `size`, its top left at (x, y). */
const drawIcon = (parent: Element, icon: IconNode, x: number, y: number, size: number): void => {
  const g = element(
    "g",
    {
      class: "tag-icon",
      "stroke-width": LUCIDE_STROKE,
      transform: `translate(${x},${y}) scale(${size / LUCIDE_GRID})`,
    },
    parent,
  );
  for (const [tag, attributes] of icon) element(tag, attributes, g);
};

/** The space inside a tag, before and after what it holds, in pixels. */
const TAG_PADDING = 12;

/** The icon before a name on its tag, and the space between them, in pixels. */
const TAG_ICON = { size: 22, gap: 8 };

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
  iconName?: string,
) => {
  const icon = iconName === undefined ? undefined : lucideIcon(iconName);
  /** What the icon takes of the tag, before the name. */
  const lead = icon ? TAG_ICON.size + TAG_ICON.gap : 0;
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
  const fits = Math.min(zone ? 200 : 176, maxWidth - 2 * TAG_PADDING - lead);
  const lines = labelLines(text, fits, measure);
  const widest = Math.max(...lines.map(measure));
  const font =
    parseFloat(getComputedStyle(label).fontSize) * Math.min(1, fits / Math.max(1, widest));
  label.style.fontSize = `${font}px`;
  const lineHeight = font * 1.25;
  const size = {
    width: Math.ceil(Math.min(fits, widest)) + 2 * TAG_PADDING + lead,
    height: Math.ceil(lineHeight * lines.length) + 14,
  };
  const place = ({ x, y, width, height }: Rect) => {
    for (const [key, value] of Object.entries({ x, y, width, height }))
      bg.setAttribute(key, String(value));
    if (icon) drawIcon(tag, icon, x + TAG_PADDING, y + (height - TAG_ICON.size) / 2, TAG_ICON.size);
    label.replaceChildren();
    lines.forEach((line, i) => {
      const el = lines.length === 1 ? label : element("tspan", {}, label);
      el.setAttribute("x", String(x + (width + lead) / 2));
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
  outlines: readonly Polygon[],
  bounds: Rect,
  reserved: readonly Polygon[] = [],
): Polygon[] => {
  const obstacles = [...outlines, ...reserved];
  const owners = stage.querySelectorAll(".node");
  scene.nodes.forEach((node, i) => {
    const owner = owners[i],
      outline = outlines[i];
    if (!owner || !outline || !inView(outline, bounds)) return;
    const tag = tagFor(owner, node.label, node.category, false, bounds.width, node.tagIcon);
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
