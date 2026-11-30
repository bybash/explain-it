import { project, type ScreenPoint, type View } from "./project.ts";
import type { NodeShape, Scene } from "./scene.ts";

/** A box's three visible faces, as the points of its outline on screen. */
export const nodePoints = (node: NodeShape): ScreenPoint[] => [
  ...node.faces.top,
  ...node.faces.left,
  ...node.faces.right,
];

/**
 * What a drawing is framed by: its boxes, its zones and its edges' routes on
 * the floor, from a scene drawn with `unitView` (scale 1, origin 0), for
 * `fitView`. A scene of the video and the whole-graph diagram frame the same way.
 */
export const framingPoints = (
  unit: Scene,
  routes: readonly (readonly { readonly x: number; readonly y: number }[])[],
  unitView: View,
): ScreenPoint[] => [
  ...unit.nodes.flatMap(nodePoints),
  ...unit.zones.flatMap((z) => z.polygon),
  ...routes.flatMap((route) => route.map((p) => project({ x: p.x, y: p.y, z: 0 }, unitView))),
];
