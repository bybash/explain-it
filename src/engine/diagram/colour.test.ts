import { describe, expect, it } from "vitest";
import { plainColour } from "./colour.ts";

describe("plainColour", () => {
  it("writes an sRGB colour() as rgb(), with its alpha when it has one", () => {
    expect(plainColour("color(srgb 1 0.5 0)")).toBe("rgb(255, 128, 0)");
    expect(plainColour("color(srgb 0.2 0.4 0.6 / 0.08)")).toBe("rgba(51, 102, 153, 0.08)");
  });

  it("keeps out-of-range channels inside 0 to 255", () => {
    expect(plainColour("color(srgb 1.2 -0.1 0.5)")).toBe("rgb(255, 0, 128)");
  });

  it("leaves what any SVG viewer reads as it is", () => {
    for (const value of ["rgb(1, 2, 3)", "rgba(1, 2, 3, 0.5)", "none", "#fff"])
      expect(plainColour(value)).toBe(value);
  });
});
