import type { Rect } from "../overlays/regions.ts";
import { categoryStyle } from "../theme/kinds.ts";
import type { State } from "../timeline.ts";
import { element } from "./element.ts";
import { objectPose } from "./motion.ts";
import { inView, rectangle, roomFor, zoneBox } from "./names.ts";
import { drawObject } from "./object-svg.ts";
import type { Polygon, Scene } from "./scene.ts";
import { tagFor } from "./tag.ts";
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
  // Those with a status are wider and can put it under the name: the others choose their places first.
  const order = [...scene.nodes.entries()];
  for (const [i, node] of [
    ...order.filter(([, { status }]) => !status),
    ...order.filter(([, { status }]) => status),
  ]) {
    const owner = owners[i],
      outline = outlines[i];
    if (!owner || !outline || !inView(outline, bounds)) continue;
    const tag = tagFor(owner, node.label, node.category, false, bounds.width, {
      ...(node.tagIcon ? { icon: node.tagIcon } : {}),
      ...(node.status ? { status: node.status } : {}),
    });
    const { arrangement, box } = roomFor(
      tag.under ? [tag.beside, tag.under] : [tag.beside],
      outline,
      bounds,
      obstacles,
    );
    arrangement.place(box);
    obstacles.push(rectangle(box));
  }
  const zones = stage.querySelectorAll(".zone");
  scene.zones.forEach((zone, i) => {
    const owner = zones[i];
    if (!owner || !inView(zone.polygon, bounds)) return;
    const heading = element("g", { class: "zone-heading" }, owner);
    const { beside: tag } = tagFor(heading, zone.label, zone.category, true, bounds.width);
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
