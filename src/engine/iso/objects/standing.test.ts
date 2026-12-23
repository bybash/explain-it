import { describe, expect, it } from "vitest";
import { insideLength } from "../../../checks/geometry.ts";
import { ANGLE_ELEVATIONS, ANGLES } from "../../../schema/config.ts";
import { type GraphNode, NODE_KINDS } from "../../../schema/graph.ts";
import { project } from "../project.ts";
import { centreOf } from "../sizes.ts";
import { nodeObject } from "./object.ts";
import { ICON_OBJECTS } from "./select.ts";
import { standingOf } from "./standing.ts";

const at = { x: 4, y: 7 };
const nodes: Pick<GraphNode, "kind" | "icon">[] = [
  ...NODE_KINDS.map((kind) => ({ kind })),
  ...[...ICON_OBJECTS.keys()].map((icon) => ({ kind: "service" as const, icon })),
];

describe("standingOf", () => {
  it.each(ANGLES)("stands as high as the drawing hides the floor, seen from %s", (angle) => {
    const elevation = ANGLE_ELEVATIONS[angle];
    const view = { scale: 40, originX: 0, originY: 0, elevation };
    for (const node of nodes) {
      const { x, y, w, d, h } = standingOf(node, at, elevation);
      const { outline } = nodeObject(
        { kind: node.kind, icon: node.icon ?? "box", centre: centreOf(node.kind, at) },
        view,
        { platform: true },
      );
      /** How much of two lines, `back` behind the node's room along each axis, the drawing hides. */
      const hidden = (back: number) =>
        [
          [
            { x: x - 5, y: y - back, z: 0 },
            { x: x + w + 5, y: y - back, z: 0 },
          ],
          [
            { x: x - back, y: y - 5, z: 0 },
            { x: x - back, y: y + d + 5, z: 0 },
          ],
        ].reduce(
          (sum, line) =>
            sum +
            insideLength(
              line.map((p) => project(p, view)),
              outline,
            ),
          0,
        );
      const name = `${node.kind} ${node.icon ?? ""}`;
      expect(hidden(h + 0.01), `${name}: hidden behind its height`).toBe(0);
      if (h > 0) expect(hidden(h - 0.1), `${name}: higher than it is drawn`).toBeGreaterThan(0);
    }
  });
});
