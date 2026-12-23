import { describe, expect, it } from "vitest";
import { colourOf } from "./colour.ts";

describe("colourOf", () => {
  it("reads the colours a browser computes", () => {
    expect(colourOf("rgb(20, 40, 255)")).toEqual({ hex: "#1428ff", rgb: [20, 40, 255], alpha: 1 });
    expect(colourOf("rgba(0, 0, 0, 0.25)")).toMatchObject({ hex: "#000000", alpha: 0.25 });
    expect(colourOf("color(srgb 1 0.5 0 / 0.08)")).toMatchObject({ hex: "#ff8000", alpha: 0.08 });
  });

  it("stops at one it does not know, rather than drawing it wrong", () => {
    expect(() => colourOf("lab(50 20 30)")).toThrow('cannot read the colour "lab(50 20 30)"');
  });
});
