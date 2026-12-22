import { element } from "./element.ts";
import type { Gradient, Mark, Paint } from "./objects/marks.ts";
import type { NodeObject } from "./objects/object.ts";

/** Where the light falls on a round shape, as fractions of its box. */
const LIGHT = { cx: 0.3, cy: 0.23, r: 0.76 };

const tinted = (tint: number): string =>
  tint === 100 ? "var(--cat)" : `color-mix(in srgb,var(--cat) ${tint}%,var(--surface))`;

/**
 * Draws an object into `parent`, a node's group, in the colour of the node's
 * category. `gradientId` must be unique on the page: SVG finds a gradient by
 * its id, in any scene. This is the thin browser edge; `nodeObject` has the
 * geometry.
 */
export const drawObject = (parent: Element, object: NodeObject, gradientId: string): SVGElement => {
  const paint = (value: Paint): string => {
    if (value === "gradient") return `url("#${gradientId}")`;
    return value === "none" ? value : tinted(value);
  };
  const draw = ({ tag, attributes, fill, stroke, children = [] }: Mark, into: Element): void => {
    const el = element(tag, attributes, into);
    if (fill !== undefined) el.setAttribute("fill", paint(fill));
    if (stroke !== undefined) el.setAttribute("stroke", paint(stroke));
    // The page's stylesheet outlines every polygon of a node as a box's face; a style wins over it.
    if (tag === "polygon") {
      const line = stroke === undefined ? "inherit" : paint(stroke);
      const width = attributes["stroke-width"] ?? "inherit";
      el.setAttribute("style", `stroke:${line};stroke-width:${width}`);
    }
    for (const child of children) draw(child, el);
  };

  const root = element(
    "g",
    {
      transform: `translate(${object.x} ${object.y}) scale(${object.scale})`,
      stroke: tinted(100),
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      "stroke-width": 1.5,
    },
    parent,
  );
  if (object.gradient) drawGradient(root, object.gradient, gradientId);
  for (const mark of object.marks) draw(mark, root);
  return root;
};

const drawGradient = (parent: Element, { type, stops }: Gradient, id: string): void => {
  const gradient = element(`${type}Gradient`, { id, ...(type === "radial" ? LIGHT : {}) }, parent);
  for (const [offset, tint] of stops)
    element("stop", { offset, "stop-color": tinted(tint) }, gradient);
};
