import { describe, expect, it } from "vitest";
import { drawnBy, pictureFont } from "./picture-font.ts";

const file = (unicodeRange: string) => ({ file: "", weight: "400", unicodeRange });

describe("a picture's font", () => {
  it("takes from a file the characters in its ranges", () => {
    expect(drawnBy(file("U+0041-0043,U+20AC"), "ABCD€é")).toBe("ABC€");
    expect(drawnBy(file("U+0100-024F"), "Login")).toBe("");
  });

  it("carries only the files its characters need, cut down to them", async () => {
    const latin = await pictureFont("manrope", "Login");
    expect(latin.match(/@font-face/g)).toHaveLength(1);
    expect(latin.length).toBeLessThan(6_000);
    // Turkish needs the second file too.
    expect((await pictureFont("manrope", "Giriş")).match(/@font-face/g)).toHaveLength(2);
    // Nothing to draw, or nothing any file has: the reader's own fonts.
    expect(await pictureFont("manrope", "日本")).toBe("");
  });
});
