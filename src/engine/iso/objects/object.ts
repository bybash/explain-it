import type { NodeShape } from "../scene.ts";
import { KIND_OBJECTS } from "./kinds.ts";
import { block, type Drawing, frameOf, type Mark } from "./marks.ts";
import { objectOf } from "./select.ts";
import { SEMANTIC_OBJECTS } from "./semantic.ts";

/** A node's object: its marks in its own units, `scale` pixels each, with its middle at (x, y). */
export type NodeObject = Drawing & {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
};

const OBJECTS = { ...KIND_OBJECTS, ...SEMANTIC_OBJECTS };

/** An object's own units in one grid unit. Without the platform to fit on, it is drawn larger. */
const UNITS = { onPlatform: 24, bare: 21 };

const PLATFORM = { half: 34, height: 3.5 };

/**
 * The drawing of a node as a recognisable object, on a thin platform or
 * straight on the floor. Pure geometry: `drawObject` puts it on the page.
 */
export const nodeObject = (
  node: NodeShape,
  { platform }: { readonly platform: boolean },
): NodeObject => {
  const { width, depth, transform } = node.topContent;
  const [a, b, c, d, e, f] = transform;
  const frame = frameOf(node.topContent);
  const [topLeft, , , bottomLeft] = node.faces.left;
  const boxHeight = topLeft && bottomLeft ? bottomLeft.y - topLeft.y : 0;
  const floor = f + (b * width + d * depth) / 2 + boxHeight;
  const scale = width / node.box.w / (platform ? UNITS.onPlatform : UNITS.bare);
  // The approved thickness on screen: it rises a little above the floor at steep angles.
  const raised = platform ? PLATFORM.height * Math.sqrt(1 - b * b) * scale : 0;
  const shadow: Mark = {
    tag: "ellipse",
    attributes: { cx: 3, cy: 2, rx: 31, ry: 21 * b, opacity: 0.16 },
    fill: 100,
    stroke: "none",
  };
  const drawing = OBJECTS[objectOf(node.kind, node.icon)](frame, node.icon);
  return {
    ...drawing,
    x: e + (a * width + c * depth) / 2,
    y: floor - raised,
    scale,
    marks: [
      ...(platform
        ? block(frame, {
            halfWidth: PLATFORM.half,
            halfDepth: PLATFORM.half,
            bottom: -PLATFORM.height,
            top: 0,
          })
        : []),
      shadow,
      ...drawing.marks,
    ],
  };
};
