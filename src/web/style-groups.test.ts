import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { changedGroups, groupValues } from "./style-groups.ts";

const config = (over: object) => {
  const parsed = parseConfig(over);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return parsed.value;
};

describe("groupValues", () => {
  it("says what each closed group is set to", () => {
    const values = groupValues(
      config({
        theme: { palette: "ocean", mode: "dark" },
        output: { format: "vertical", resolution: "720p" },
        cards: { title: { title: "How sign-in works" } },
        logo: { light: "logo-light.png", show: "all" },
        voice: { enabled: true, id: "bm_george", speed: 1.1 },
        pacing: "brisk",
        captions: { narration: true, step: false },
        music: { enabled: true, mood: "calm" },
        camera: { one: { zoom: 1.2, x: 0, y: 0 } },
        explainerUrl: "https://example.com/a.html",
      }),
      [{ id: "one" }, { id: "two" }],
    );
    expect(values).toMatchObject({
      theme: "Ocean, dark",
      output: "Vertical, 720p",
      title: "How sign-in works",
      end: "Off",
      logo: "On every frame",
      voice: "George, 1.10×",
      pacing: "Brisk",
      captions: "Narration",
      music: "Calm",
      camera: "1 scene set",
      link: "https://example.com/a.html",
    });
  });

  it("says what is off or not set", () => {
    expect(
      groupValues(
        config({
          voice: { enabled: false },
          music: { enabled: false },
          captions: { narration: false, step: false },
          mark: false,
          // For a scene the script no longer has: nothing in the form shows it.
          camera: { gone: { zoom: 1.2, x: 0, y: 0 } },
        }),
        [{ id: "one" }],
      ),
    ).toMatchObject({
      title: "Off",
      logo: "None",
      voice: "Off",
      captions: "Off",
      music: "Off",
      camera: "Fitted",
      mark: "Hidden",
      link: "None",
    });
  });
});

describe("changedGroups", () => {
  it("names only the groups whose settings differ", () => {
    expect([...changedGroups(DEFAULT_CONFIG, DEFAULT_CONFIG)]).toEqual([]);
    const draft = {
      ...DEFAULT_CONFIG,
      cards: { end: { headline: "Read more" } },
      music: { ...DEFAULT_CONFIG.music, seed: DEFAULT_CONFIG.music.seed + 1 },
    };
    expect([...changedGroups(DEFAULT_CONFIG, draft)]).toEqual(["end", "music"]);
  });

  it("does not take the order of the settings for a change", () => {
    const { mode, palette } = DEFAULT_CONFIG.theme;
    const draft = { ...DEFAULT_CONFIG, theme: { mode, palette } };
    const other = { ...DEFAULT_CONFIG, theme: { palette, mode } };
    expect([...changedGroups(draft, other)]).toEqual([]);
  });
});
