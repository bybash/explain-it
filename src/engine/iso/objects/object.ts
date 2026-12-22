import type { Point } from "../../../checks/geometry.ts";
import type { NodeKind } from "../../../schema/graph.ts";
import { project, type View } from "../project.ts";
import { PLATFORM, UNITS_PER_GRID } from "../sizes.ts";
import { KIND_OBJECTS } from "./kinds.ts";
import { block, type Drawing, frameOf, LINE_WIDTH, type Mark } from "./marks.ts";
import { outlineOf } from "./outline.ts";
import { objectOf } from "./select.ts";
import { SEMANTIC_OBJECTS } from "./semantic.ts";

/** What an object is drawn from: the node's kind and icon, and the middle of its place on the floor. */
type ObjectNode = {
  readonly kind: NodeKind;
  readonly icon: string;
  readonly centre: { readonly x: number; readonly y: number };
};

/** A node's object: its marks in its own units, `scale` pixels each, with its middle at (x, y). */
export type NodeObject = Drawing & {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** The convex outline of all it paints, on screen. */
  readonly outline: readonly Point[];
};

const OBJECTS = { ...KIND_OBJECTS, ...SEMANTIC_OBJECTS };

/** Without the platform to fit on, an object is drawn larger. */
const BARE_UNITS_PER_GRID = 21;

/**
 * The drawing of a node as a recognisable object, on a thin platform or
 * straight on the floor. Pure geometry: `drawObject` puts it on the page.
 */
export const nodeObject = (
  { kind, icon, centre }: ObjectNode,
  view: View,
  { platform }: { readonly platform: boolean },
): NodeObject => {
  const frame = frameOf(view);
  const floor = project({ ...centre, z: 0 }, view);
  const scale = view.scale / (platform ? UNITS_PER_GRID : BARE_UNITS_PER_GRID);
  const shadow: Mark = {
    tag: "ellipse",
    attributes: { cx: 3, cy: 2, rx: 31, ry: 21 * frame.down, opacity: 0.16 },
    fill: 100,
    stroke: "none",
  };
  const drawing = OBJECTS[objectOf(kind, icon)](frame, icon);
  const marks = [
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
  ];
  const x = floor.x;
  const y = floor.y - (platform ? PLATFORM.height * frame.up * scale : 0);
  return {
    ...drawing,
    x,
    y,
    scale,
    marks,
    outline: outlineOf(marks, LINE_WIDTH).map((p) => ({ x: x + p.x * scale, y: y + p.y * scale })),
  };
};
