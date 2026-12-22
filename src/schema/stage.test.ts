import { describe, expect, it } from "vitest";
import { follows, outputSize, stageOf } from "./stage.ts";

describe("the stage by format (decision 067)", () => {
  it("is 1920 × 1080 for landscape and 1080 × 1920 for vertical", () => {
    expect(stageOf("landscape")).toEqual({ width: 1920, height: 1080 });
    expect(stageOf("vertical")).toEqual({ width: 1080, height: 1920 });
  });

  it("is scaled so the resolution names the frame's shorter side", () => {
    expect(outputSize("1080p", "landscape")).toEqual({ width: 1920, height: 1080 });
    expect(outputSize("720p", "landscape")).toEqual({ width: 1280, height: 720 });
    expect(outputSize("1080p", "vertical")).toEqual({ width: 1080, height: 1920 });
    expect(outputSize("720p", "vertical")).toEqual({ width: 720, height: 1280 });
  });
});

it("follows each beat by default and honours a landscape opt-out", () => {
  expect(follows("landscape", undefined)).toBe(true);
  expect(follows("landscape", false)).toBe(false);
  expect(follows("vertical", false)).toBe(true);
});
