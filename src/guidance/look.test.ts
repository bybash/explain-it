import { describe, expect, it } from "vitest";
import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { MUSIC_MOODS } from "../schema/config.ts";
import { FORMATS } from "../schema/stage.ts";
import { lookAnswered, lookQuestions, lookToKeep } from "./look.ts";

const keys = (raw: Record<string, unknown>) =>
  lookQuestions(raw, { title: "OAuth login" }).map((q) => q.key);

describe("lookQuestions", () => {
  it("asks about the whole look of a project that has set none of it, in this order", () => {
    expect(keys({})).toEqual([
      "format",
      "follow",
      "palette",
      "mode",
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
    ).toEqual(["mode", "font", "voice", "titleCard"]);
  });

  it("asks whether to zoom in on each step only of a landscape video, and saves the answer (decision 087)", () => {
    expect(keys({ output: { format: "landscape" } })).toContain("follow");
    expect(keys({ output: { format: "vertical" } })).not.toContain("follow");
    expect(keys({ follow: false })).not.toContain("follow");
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

  it("asks about the voice and the music unless their choice is made, not just their level", () => {
    expect(keys({ voice: { speed: 1.1 }, music: { volume: -18 } })).toEqual(
      expect.arrayContaining(["voice", "music"]),
    );
    expect(keys({ voice: { enabled: false }, music: { mood: "calm" } })).not.toEqual(
      expect.arrayContaining(["voice"]),
    );
    expect(keys({ voice: { enabled: false }, music: { mood: "calm" } })).not.toContain("music");
  });

  it("does not ask what the user decided without a setting to show for it, as no logo", () => {
    const asked = lookQuestions({}, { title: "T", decided: ["logo", "endCard"] }).map((q) => q.key);
    expect(asked).not.toContain("logo");
    expect(asked).not.toContain("endCard");
  });
});

describe("lookAnswered", () => {
  it("names the parts config.json answers", () => {
    expect(
      lookAnswered({ theme: { palette: "ocean" }, cards: { end: { headline: "Hi" } } }),
    ).toEqual(["palette", "endCard"]);
  });
});

describe("lookToKeep", () => {
  it("keeps all of a look but what names one video: its title card, its scenes' cameras and its page's address", () => {
    expect(
      lookToKeep({
        $schema: "../../schemas/config.schema.json",
        theme: { palette: "ocean" },
        camera: { s1: { zoom: 1.2 } },
        explainerUrl: "https://example.com/oauth.html",
        cards: { title: { title: "OAuth" }, end: { headline: "Try it" } },
      }),
    ).toEqual({ theme: { palette: "ocean" }, cards: { end: { headline: "Try it" } } });
    expect(lookToKeep({ cards: { title: { title: "OAuth" } } })).toEqual({});
  });
});
