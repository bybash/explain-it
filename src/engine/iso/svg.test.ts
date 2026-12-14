import { describe, expect, it } from "vitest";
import { labelLines } from "./svg.ts";

/** A width a character, as a monospace font would measure it. */
const measure = (text: string) => text.length;

describe("labelLines", () => {
  it("keeps a label that fits on one line", () => {
    expect(labelLines("Web app", 10, measure)).toEqual(["Web app"]);
  });

  it("splits a long label in two where the longer line is shortest", () => {
    expect(labelLines("Deployment controller", 12, measure)).toEqual(["Deployment", "controller"]);
    expect(labelLines("The old ReplicaSet here", 14, measure)).toEqual([
      "The old",
      "ReplicaSet here",
    ]);
  });

  it("leaves one word on its line, for the font to shrink", () => {
    expect(labelLines("Authentication", 8, measure)).toEqual(["Authentication"]);
  });
});
