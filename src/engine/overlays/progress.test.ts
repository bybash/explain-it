import { describe, expect, it } from "vitest";
import { timeline } from "../timeline.ts";
import { PROGRESS_TARGET, progressTweens, segmentFill } from "./progress.ts";

describe("the vertical video's progress bar (decision 070)", () => {
  const beats = [{ start: 1 }, { start: 3 }, { start: 6 }];
  const filled = (t: number) => {
    const tl = progressTweens(beats)
      .reduce((b, tween) => b.add(tween), timeline())
      .build();
    return tl.seek(t)[PROGRESS_TARGET]?.filled ?? 0;
  };

  it("fills nothing before the first beat, then one segment more as each beat starts", () => {
    expect(filled(0.5)).toBe(0);
    expect(filled(2)).toBe(1);
    expect(filled(5)).toBe(2);
    expect(filled(10)).toBe(3);
  });

  it("fills each segment from 0 to 1 in turn", () => {
    expect([0, 1, 2].map((i) => segmentFill(1.5, i))).toEqual([1, 0.5, 0]);
  });
});
