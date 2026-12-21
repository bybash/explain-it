import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FOLLOW, SHOT_LIMITS } from "../../schema/stage.ts";
import type { Beat } from "../../schema/storyboard.ts";
import { timeline } from "../timeline.ts";
import {
  beatSubjects,
  boxAround,
  followTweens,
  nameOpacity,
  shotOf,
  WHOLE_SCENE,
} from "./follow.ts";

const { fill } = SHOT_LIMITS.vertical;

const content = { x: 65, y: 400, width: 885, height: 900 };
const edgeEnds = new Map([["pay", ["shopper", "app"] as const]]);
const beat = (actions: Beat["actions"]): Beat => ({ id: "b", caption: "A step.", actions });

describe("beatSubjects", () => {
  it("is what the beat is about: both ends of a flow, and every node it names, once each", () => {
    expect(
      beatSubjects(
        beat([
          { type: "flow", edge: "pay" },
          { type: "highlight", node: "app" },
          { type: "callout", node: "db", text: "Kept." },
          { type: "dim", except: ["app", "cache"] },
        ]),
        edgeEnds,
      ),
    ).toEqual(["shopper", "app", "db", "cache"]);
  });

  it("is nothing for a beat that only speaks", () => {
    expect(beatSubjects(beat([]), edgeEnds)).toEqual([]);
  });
});

describe("shotOf", () => {
  it("sees the scene whole when there is nothing to look at", () => {
    expect(shotOf(undefined, content, 3, fill)).toEqual(WHOLE_SCENE);
  });

  it("moves in on a small subject, centred in the content area, no closer than allowed", () => {
    const subject = { x: 100, y: 500, width: 200, height: 100 };
    const shot = shotOf(subject, content, 3, fill);
    expect(shot.zoom).toBe(3);
    const centre = (n: number, zoomed: number) => n + zoomed;
    expect(centre(shot.x, 3 * 200)).toBeCloseTo(content.x + content.width / 2, 1);
    expect(centre(shot.y, 3 * 550)).toBeCloseTo(content.y + content.height / 2, 1);
  });

  it("leaves more room round a beat in landscape, so two nodes do not fill the frame (decision 087)", () => {
    const wide = { x: 96, y: 160, width: 1728, height: 760 };
    const pair = { x: 800, y: 500, width: 300, height: 160 };
    const { maxZoom, fill: landscape } = SHOT_LIMITS.landscape;
    const shot = shotOf(pair, wide, maxZoom, landscape);
    expect(shot.zoom).toBeLessThanOrEqual(maxZoom);
    expect(shot.zoom * pair.width).toBeLessThanOrEqual(wide.width * landscape.width + 0.5);
    expect(shot.zoom * pair.height).toBeLessThanOrEqual(wide.height * landscape.height + 0.5);
    expect(shotOf(pair, wide, SHOT_LIMITS.vertical.maxZoom, fill).zoom).toBeGreaterThan(shot.zoom);
  });

  it("never pulls back past the scene fitted whole", () => {
    expect(shotOf({ x: 0, y: 0, width: 2000, height: 300 }, content, 3, fill)).toEqual(WHOLE_SCENE);
  });

  it("keeps any subject that fits inside the content area once zoomed", () => {
    const box = fc.record({
      x: fc.integer({ min: 0, max: 900 }),
      y: fc.integer({ min: 300, max: 1300 }),
      width: fc.integer({ min: 20, max: 900 }),
      height: fc.integer({ min: 20, max: 900 }),
    });
    fc.assert(
      fc.property(box, (subject) => {
        const { zoom, x, y } = shotOf(subject, content, SHOT_LIMITS.vertical.maxZoom, fill);
        if (zoom === 1) return;
        const left = x + zoom * subject.x;
        const top = y + zoom * subject.y;
        expect(left).toBeGreaterThanOrEqual(content.x - 0.5);
        expect(top).toBeGreaterThanOrEqual(content.y - 0.5);
        expect(left + zoom * subject.width).toBeLessThanOrEqual(content.x + content.width + 0.5);
        expect(top + zoom * subject.height).toBeLessThanOrEqual(content.y + content.height + 0.5);
      }),
    );
  });
});

describe("boxAround", () => {
  it("is the smallest box round the points, or none", () => {
    expect(boxAround([])).toBeUndefined();
    expect(
      boxAround([
        { x: 3, y: 9 },
        { x: -1, y: 4 },
      ]),
    ).toEqual({ x: -1, y: 4, width: 4, height: 5 });
  });
});

describe("followTweens", () => {
  const near = { zoom: 2, x: -100, y: -50 };
  const shots = [
    { at: 1, until: 5, shot: near },
    { at: 5, until: 6, shot: near },
    { at: 6, until: 12, shot: WHOLE_SCENE },
  ];

  it("holds the first shot from the scene's start, and moves only when the shot changes", () => {
    const tl = followTweens("shot:s", shots)
      .reduce((b, t) => b.add(t), timeline())
      .build();
    expect(tl.seek(0)["shot:s"]).toEqual(near);
    expect(tl.seek(5.5)["shot:s"]).toEqual(near);
    expect(tl.seek(6 + FOLLOW.move)["shot:s"]).toEqual(WHOLE_SCENE);
    expect(followTweens("shot:s", shots)).toHaveLength(2);
  });

  it("moves within half a short beat", () => {
    const [, move] = followTweens("shot:s", [
      { at: 0, until: 2, shot: near },
      { at: 2, until: 2.6, shot: WHOLE_SCENE },
    ]);
    expect(move?.duration).toBeCloseTo(0.3);
  });
});

it("fades the whole name as a following shot reaches its edge", () => {
  const label = { x: 80, y: 440, width: 100, height: 42 };
  expect(nameOpacity(label, WHOLE_SCENE, content)).toBe(1);
  expect(nameOpacity(label, { zoom: 2, x: -100, y: -300 }, content)).toBe(0);
  const mid = nameOpacity(label, { zoom: 2, x: -89, y: -300 }, content);
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(1);
});

it("fades a name while its owner rises past the bottom of a shot", () => {
  const tag = { x: 80, y: 1244, width: 100, height: 42 };
  expect(nameOpacity(tag, WHOLE_SCENE, content, 21)).toBe(0);
  expect(nameOpacity(tag, WHOLE_SCENE, content, 0)).toBe(1);
});
