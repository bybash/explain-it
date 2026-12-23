import type { GraphNode } from "../../../schema/graph.ts";
import { KIND_STYLES } from "../../theme/kinds.ts";
import { project } from "../project.ts";
import { centreOf, type FloorSpot, type Footprint, footprintOf } from "../sizes.ts";
import { nodeObject } from "./object.ts";

/** The floor kept for a node, with how high its object stands on it. */
export type Standing = Footprint & { readonly h: number };

/**
 * The floor kept for a node placed at `at`, and how far behind it, in grid
 * units, its object hides the floor: lines go round that (decision 108). It
 * is measured on the drawing, so the two cannot disagree. From a lower
 * `elevation` an object hides more; without one the view is isometric.
 */
export const standingOf = (
  { kind, icon = KIND_STYLES[kind].icon }: Pick<GraphNode, "kind" | "icon">,
  at: FloorSpot,
  elevation?: number,
): Standing => {
  const view = { scale: 1, originX: 0, originY: 0, elevation };
  const room = footprintOf(kind, at);
  const { outline } = nodeObject({ kind, icon, centre: centreOf(kind, at) }, view, {
    platform: true,
  });
  const across = project({ x: 1, y: 0, z: 0 }, view);
  // The floor point drawn where each point of the outline is.
  const behind = outline.map((p) => {
    const [sum, difference] = [p.y / across.y, p.x / across.x];
    return Math.max(room.x - (sum + difference) / 2, room.y - (sum - difference) / 2);
  });
  return { ...room, h: Math.max(0, ...behind) };
};
