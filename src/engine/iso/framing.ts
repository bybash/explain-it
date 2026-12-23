import { project, type ScreenPoint, type View } from "./project.ts";
import type { Scene } from "./scene.ts";

/**
 * What a drawing is framed by: its objects, its zones and its edges' routes on
 * the floor, from a scene drawn with `unitView` (scale 1, origin 0), for
 * `fitView`. A scene of the video and the whole-graph diagram frame the same way.
 */
export const framingPoints = (
  unit: Scene,
  routes: readonly (readonly { readonly x: number; readonly y: number }[])[],
  unitView: View,
): ScreenPoint[] => [
  ...unit.nodes.flatMap((n) => n.outline),
  ...unit.zones.flatMap((z) => z.polygon),
  ...routes.flatMap((route) => route.map((p) => project({ x: p.x, y: p.y, z: 0 }, unitView))),
];
