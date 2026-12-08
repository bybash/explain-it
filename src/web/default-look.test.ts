import { describe, expect, it } from "vitest";
import { lookSummary } from "./default-look.ts";

describe("lookSummary", () => {
  it("names each part of the look a default keeps, in words", () => {
    expect(
      lookSummary({
        output: { format: "vertical" },
        theme: { palette: "ocean", mode: "dark" },
        font: "barlow",
        logo: { light: "logo-light.png" },
        voice: { id: "bm_george" },
        music: { enabled: false },
        cards: { end: { headline: "Try it", link: "https://example.com" } },
      }),
    ).toEqual([
      "Vertical",
      "Palette: ocean, dark",
      "Font: barlow",
      "A logo",
      "Voice: bm_george",
      "No music",
      "End card: Try it",
    ]);
  });

  it("says nothing of what the default leaves to each project", () => {
    expect(lookSummary({})).toEqual([]);
    expect(lookSummary({ voice: { enabled: false }, music: { mood: "calm" } })).toEqual([
      "No voice",
      "Music: calm",
    ]);
  });
});
