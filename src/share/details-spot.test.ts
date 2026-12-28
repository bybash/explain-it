import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Rect } from "../engine/overlays/regions.ts";
import { detailsSpot, type SpotRoom } from "./details-spot.ts";

const rect = (x: number, y: number, width: number, height: number): Rect => ({
  x,
  y,
  width,
  height,
});

const room = (over: Partial<SpotRoom> = {}): SpotRoom => ({
  area: rect(0, 0, 1200, 675),
  size: { width: 340, height: 200 },
  box: rect(300, 300, 120, 100),
  taken: [],
  kept: [],
  boxes: [],
  labels: [],
  ...over,
});

const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("detailsSpot (decision 119)", () => {
  it("is beside the box, level with it, and covers none of it", () => {
    const { size, box } = room();
    const spot = detailsSpot(room());
    if (!spot) throw new Error("no spot");
    expect(meets({ ...spot, ...size }, box)).toBe(false);
    expect(spot.x).toBeGreaterThanOrEqual(420);
    expect(spot.x).toBeLessThan(440);
    expect(Math.abs(spot.y + 100 - 350)).toBeLessThanOrEqual(6);
  });

  it("goes to the other side, above or below for a callout, rather than over it", () => {
    const callout = rect(430, 250, 260, 160);
    const spot = detailsSpot(room({ taken: [callout] }));
    if (!spot) throw new Error("no spot");
    expect(meets({ ...spot, ...room().size }, callout)).toBe(false);
  });

  it("covers a callout a step at rest keeps only where there is no spot off it (decision 126)", () => {
    const kept = rect(430, 250, 260, 160);
    const off = detailsSpot(room({ kept: [kept] }));
    if (!off) throw new Error("no spot");
    expect(meets({ ...off, ...room().size }, kept)).toBe(false);
    expect(detailsSpot(room({ kept: [room().area] }))).toBeDefined();
    expect(detailsSpot(room({ taken: [room().area] }))).toBeUndefined();
  });

  it("covers part of its own box before a callout, and gives up where words are all around", () => {
    const small = { area: rect(0, 0, 700, 400), box: rect(290, 150, 120, 100) };
    const words = rect(0, 0, 300, 400);
    const spot = detailsSpot(room({ ...small, taken: [words] }));
    if (!spot) throw new Error("no spot");
    expect(meets({ ...spot, ...room().size }, small.box)).toBe(true);
    expect(detailsSpot(room({ ...small, taken: [rect(0, 180, 700, 40)] }))).toBeUndefined();
  });

  it("has no spot for details taller than the stage", () => {
    expect(detailsSpot(room({ size: { width: 340, height: 700 } }))).toBeUndefined();
  });

  it("holds still while the scene pans a little, and moves once its spot is taken", () => {
    const first = detailsSpot(room());
    if (!first) throw new Error("no spot");
    expect(detailsSpot(room({ box: rect(290, 304, 120, 100) }), first)).toEqual(first);
    const taken = [rect(first.x + 20, first.y + 20, 100, 60)];
    const moved = detailsSpot(room({ taken }), first);
    expect(moved).toBeDefined();
    expect(moved).not.toEqual(first);
  });

  it("is always in the area and never over what is taken, wherever things are", () => {
    const some = (max: number) =>
      fc.array(
        fc.record({
          x: fc.integer({ min: 0, max: 1100 }),
          y: fc.integer({ min: 0, max: 600 }),
          width: fc.integer({ min: 10, max: 300 }),
          height: fc.integer({ min: 10, max: 200 }),
        }),
        { maxLength: max },
      );
    fc.assert(
      fc.property(some(5), some(4), some(1), (taken, boxes, before) => {
        const given = room({ taken, boxes });
        const spot = detailsSpot(given, before[0]);
        if (!spot) return;
        const at = { ...spot, ...given.size };
        expect(at.x).toBeGreaterThanOrEqual(0);
        expect(at.y).toBeGreaterThanOrEqual(0);
        expect(at.x + at.width).toBeLessThanOrEqual(1200);
        expect(at.y + at.height).toBeLessThanOrEqual(675);
        for (const r of taken) expect(meets(at, r)).toBe(false);
      }),
      { numRuns: 60 },
    );
  });
});
