import { describe, expect, it } from "vitest";
import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { MUSIC_MOODS } from "../schema/config.ts";
import { FORMATS } from "../schema/stage.ts";
import { lookQuestions } from "./look.ts";

const keys = (raw: Record<string, unknown>) =>
  lookQuestions(raw, { title: "OAuth login" }).map((q) => q.key);

describe("lookQuestions", () => {
  it("asks about the whole look of a project that has set none of it, in this order", () => {
    expect(keys({})).toEqual([
      "format",
      "palette",
      "font",
      "logo",
      "voice",
      "music",
      "titleCard",
      "endCard",
    ]);
  });

  it("does not ask again what config.json already has, as from the default look", () => {
    expect(
      keys({
        output: { format: "vertical" },
        theme: { palette: "ocean" },
        music: { mood: "upbeat" },
        logo: { light: "logo-light.png" },
        cards: { end: { headline: "Try it" } },
      }),
    ).toEqual(["font", "voice", "titleCard"]);
  });

  it("asks about a part that only has another of its settings, as a theme with only its mode", () => {
    expect(keys({ theme: { mode: "dark" }, output: { resolution: "720p" } })).toContain("palette");
    expect(keys({ theme: { mode: "dark" }, output: { resolution: "720p" } })).toContain("format");
  });

  it("offers every choice there is, with a suggestion among them", () => {
    const byKey = new Map(lookQuestions({}, { title: "OAuth login" }).map((q) => [q.key, q]));
    expect(byKey.get("palette")?.choices).toEqual(Object.keys(PALETTES));
    expect(byKey.get("font")?.choices).toEqual(FONTS.map((f) => f.id));
    expect(byKey.get("format")?.choices).toEqual([...FORMATS]);
    expect(byKey.get("music")?.choices).toEqual([...MUSIC_MOODS, "no music"]);
    for (const question of byKey.values()) {
      expect(question.question).toMatch(/\?$/);
      expect(question.choices).toContain(question.suggestion);
    }
  });

  it("suggests a title card named for the video", () => {
    const title = lookQuestions({}, { title: "OAuth login" }).find((q) => q.key === "titleCard");
    expect(title?.suggestion).toContain("OAuth login");
  });
});
