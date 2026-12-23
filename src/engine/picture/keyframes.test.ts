import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { motionSheet } from "./keyframes.ts";

const FPS = 30;

/** The keyframes of the only track in a sheet's CSS, as [seconds, value]. */
const framesOf = (css: string, seconds: number): [number, number][] => {
  const body = /@keyframes \w+\{(.*)\}/.exec(css)?.[1] ?? "";
  return [...body.matchAll(/([\d.]+)%(?:,to)?\{x:(-?[\d.]+)\}/g)].map(([, percent, x]) => [
    (Number(percent) / 100) * seconds,
    Number(x),
  ]);
};

/** What a browser shows at `t`: a straight line between the keyframes around it. */
const shownAt = (frames: readonly [number, number][], t: number): number => {
  const after = frames.findIndex(([at]) => at >= t - 1e-9);
  const [t1, v1] = frames[after] ?? frames.at(-1) ?? [0, 0];
  const [t0, v0] = frames[after - 1] ?? [t1, v1];
  return t1 === t0 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
};

const x = ([v = 0]: readonly number[]) => `x:${Number(v.toFixed(3))}`;

describe("motionSheet", () => {
  it("keeps every sample within the tolerance, however it moves", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: -500, max: 500, noNaN: true }), { minLength: 2, maxLength: 90 }),
        (values) => {
          const seconds = values.length / FPS + 1.5;
          const sheet = motionSheet({ fps: FPS, seconds });
          const id = sheet.track(
            values.map((v) => [v]),
            { tolerance: [2], css: x },
          );
          if (!id) {
            const first = values[0] ?? 0;
            return values.every((v) => Math.abs(v - first) <= 2);
          }
          sheet.classes([id]);
          const frames = framesOf(sheet.css(), seconds);
          // A little over the tolerance: keyframes are rounded.
          return values.every((v, i) => Math.abs(shownAt(frames, i / FPS) - v) <= 2.05);
        },
      ),
    );
  });

  it("needs two keyframes for a straight move, and none for what stands still", () => {
    const sheet = motionSheet({ fps: FPS, seconds: 4 });
    const straight = Array.from({ length: 91 }, (_, i) => [i * 1.2]);
    expect(sheet.track([[3], [3], [3]], { tolerance: [1], css: x })).toBe("");
    expect(sheet.css()).not.toContain("@keyframes");
    sheet.classes([sheet.track(straight, { tolerance: [0.5], css: x })]);
    expect(framesOf(sheet.css(), 4)).toEqual([
      [0, 0],
      [3, 108],
    ]);
  });

  it("holds the last value to the end of the loop", () => {
    const sheet = motionSheet({ fps: FPS, seconds: 3 });
    sheet.track([[0], [30]], { tolerance: [1], css: x });
    expect(sheet.css()).toMatch(/[\d.]+%,to\{x:30\}\}/);
  });

  it("jumps at once where a value starts again, instead of running back", () => {
    const sheet = motionSheet({ fps: FPS, seconds: 1 });
    const values = [0, 10, 20, 30, 0, 10, 20].map((v) => [v]);
    sheet.track(values, { tolerance: [0.5], css: x, jump: 15 });
    const frames = framesOf(sheet.css(), 1);
    expect(shownAt(frames, 3 / FPS)).toBeCloseTo(30, 1);
    // Right up to the frame that starts again, it stays where it was.
    expect(shownAt(frames, 3.9 / FPS)).toBeCloseTo(30, 1);
    expect(shownAt(frames, 4 / FPS + 1e-4)).toBeLessThan(0.5);
  });

  it("shares a track and a class between the things that move alike", () => {
    const sheet = motionSheet({ fps: FPS, seconds: 2 });
    const move = [[0], [40], [10]];
    const how = { tolerance: [1], css: x };
    const [one, two] = [sheet.track(move, how), sheet.track(move, how)];
    expect(one).toBe(two);
    expect(sheet.classes([one, ""])).toBe(sheet.classes([two]));
    expect(sheet.classes(["", ""])).toBe("");
    expect(sheet.css().match(/@keyframes/g)).toHaveLength(1);
  });
});
