import { describe, expect, it } from "vitest";
import { NODE_KINDS } from "../../schema/graph.ts";
import { centreOf, footprintOf, platformOf, positionOf } from "./sizes.ts";

const at = { x: 4, y: 7 };

describe("where a node stands", () => {
  it("keeps the middle a saved position has always meant for its kind", () => {
    expect(centreOf("service", at)).toEqual({ x: 5.5, y: 8.3 });
    const queue = centreOf("queue", at);
    expect(queue.x).toBeCloseTo(5.7, 9);
    expect(queue.y).toBeCloseTo(7.8, 9);
  });

  it("finds the position that puts a kind's middle at a point", () => {
    for (const kind of NODE_KINDS) {
      const back = positionOf(kind, centreOf(kind, at));
      expect(back.x).toBeCloseTo(at.x, 9);
      expect(back.y).toBeCloseTo(at.y, 9);
    }
  });

  it("reserves the same square for every kind, with room for its platform", () => {
    for (const kind of NODE_KINDS) {
      const centre = centreOf(kind, at);
      const room = footprintOf(kind, at);
      const platform = platformOf(kind, at);
      expect([room.w, room.d]).toEqual([3, 3]);
      expect(platform.w).toBeLessThan(room.w);
      for (const square of [room, platform]) {
        expect(square.w).toBe(square.d);
        expect(square.x + square.w / 2).toBeCloseTo(centre.x, 9);
        expect(square.y + square.d / 2).toBeCloseTo(centre.y, 9);
      }
    }
  });
});
