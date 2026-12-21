import { describe, expect, it } from "vitest";
import { overlapDepth } from "../../checks/geometry.ts";
import { inView, nameBox, rectangle, zoneBox } from "./names.ts";

const frame = { x: 0, y: 0, width: 500, height: 400 };
const size = { width: 100, height: 36 };
const box = rectangle({ x: 180, y: 150, width: 140, height: 90 });
describe("upright names", () => {
  it("omits names when a manual pan takes the owner out of view", () => {
    const outside = rectangle({ ...frame, x: 510 });
    expect(inView(outside, frame)).toBe(false);
    expect(inView(box, frame)).toBe(true);
  });
  it("centres above a box and moves down only when the upper space is occupied", () => {
    const above = nameBox(box, size, frame, [box]);
    expect(above.x).toBe(200);
    expect(above.y + above.height).toBeLessThan(150);
    const ceiling = rectangle({ ...frame, height: 150 });
    expect(nameBox(box, size, frame, [box, ceiling]).y).toBeGreaterThan(240);
  });
  it("slides away from a neighbouring tag, consistently", () => {
    const neighbour = rectangle({ x: 265, y: 0, width: 90, height: 150 });
    const a = nameBox(box, size, frame, [box, neighbour]);
    expect(a.x).toBeLessThan(200);
    expect(overlapDepth(rectangle(a), neighbour)).toBe(0);
    expect(nameBox(box, size, frame, [neighbour, box])).toEqual(a);
  });
  it("places the zone heading outside its platform with a leader starting at its border", () => {
    const platform = [
      { x: 250, y: 40 },
      { x: 450, y: 160 },
      { x: 250, y: 280 },
      { x: 50, y: 160 },
    ];
    const heading = zoneBox(platform, size, frame, [box]);
    expect(overlapDepth(rectangle(heading.box), platform)).toBe(0);
    expect(heading.anchor.y).toBeCloseTo(160 + (heading.anchor.x - 50) * 0.6);
  });
});
