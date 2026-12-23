import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import {
  makingWords,
  openChoices,
  soundConfig,
  soundFrom,
  soundOf,
  voiceSettled,
} from "./choices.ts";

const asks = (...args: Parameters<typeof openChoices>) => openChoices(...args).map((c) => c.ask);

describe("openChoices", () => {
  it("asks all three of a user who said nothing, and none of one who said it all", () => {
    expect(asks({})).toEqual(["make", "sound", "voice"]);
    expect(asks({ make: "video", sound: "voice", voice: "British man" })).toEqual([]);
  });

  it("takes a voice as a yes to sound, and a silent one as no voice to choose", () => {
    expect(asks({ make: "page", voice: "British man" })).toEqual([]);
    expect(asks({ make: "page", sound: "silent" })).toEqual([]);
  });

  it("offers no music for a page", () => {
    const sounds = (make: "page" | "video") =>
      openChoices({ make })[0]?.choices.map((c) => c.value);
    expect(sounds("page")).toEqual(["voice", "silent"]);
    expect(sounds("video")).toEqual(["voice and music", "voice", "silent"]);
  });

  it("leaves out what the config answers as written, an installed voice among it", () => {
    expect(asks({}, { raw: { voice: { id: "am_puck" } } })).toEqual(["make"]);
    expect(asks({}, { raw: { voice: { model: "mine" } } })).toEqual(["make"]);
    expect(asks({}, { raw: { voice: { enabled: true } } })).toEqual(["make", "voice"]);
    expect(asks({}, { decided: true })).toEqual(["make"]);
  });

  it("asks who speaks when the sound comes back on", () => {
    const raw = { voice: { enabled: false } };
    expect(asks({ make: "page", sound: "voice" }, { raw, decided: true })).toEqual(["voice"]);
  });
});

describe("soundConfig", () => {
  it("changes nothing when nothing was said", () => {
    expect(soundConfig({ make: "page" })).toBeUndefined();
  });

  it("turns music off for a voice alone, but not for a page, which never offered it", () => {
    expect(soundConfig({ make: "video", sound: "voice" })).toMatchObject({
      music: { enabled: false },
    });
    expect(soundConfig({ make: "page", sound: "voice" })).toEqual({ voice: { enabled: true } });
  });

  it("puts a named voice in place of an installed one", () => {
    expect(soundConfig({ voice: "British woman" })).toEqual({
      voice: { enabled: true, id: "bf_emma", model: null },
    });
  });
});

describe("soundFrom and soundOf", () => {
  const look = { voice: { id: "bm_george" }, music: { enabled: false } };

  it("gives a project the default sound only when it says nothing of a voice itself", () => {
    expect(soundFrom(look, {})).toEqual(look);
    // The project keeps its mood; whether the music plays comes from the look.
    expect(soundFrom(look, { music: { mood: "calm" } })).toEqual({
      voice: look.voice,
      music: { enabled: false, mood: "calm" },
    });
    expect(soundFrom(look, { voice: { id: "af_heart" } })).toBeUndefined();
    expect(soundFrom({}, {})).toBeUndefined();
  });

  it("says a look's sound in the words of the questions", () => {
    expect(soundOf(look)).toEqual({ sound: "voice", voice: "British man" });
    expect(soundOf({ voice: { id: "am_puck" } })).toEqual({
      sound: "voice and music",
      voice: "am_puck",
    });
    expect(soundOf({ voice: { enabled: false } })).toEqual({ sound: "silent", voice: null });
    expect(soundOf({ voice: { model: "mine" } })).toEqual({
      sound: "voice and music",
      voice: "installed",
    });
    expect(soundOf({ voice: { enabled: true } }, true)).toEqual({
      sound: "voice and music",
      voice: null,
    });
    expect(soundOf({})).toEqual({ sound: null, voice: null });
    expect(soundOf({}, true)).toEqual({ sound: "voice and music", voice: "American woman" });
  });
});

describe("voiceSettled", () => {
  it("is not settled by a yes to a voice that names nobody", () => {
    expect(voiceSettled(["voice"], {})).toBe(true);
    expect(voiceSettled(["voice"], { voice: { enabled: false } })).toBe(true);
    expect(voiceSettled(["voice"], { voice: { enabled: true, id: "af_heart" } })).toBe(true);
    expect(voiceSettled(["voice"], { voice: { enabled: true } })).toBe(false);
    expect(voiceSettled(["palette"], {})).toBe(false);
    expect(voiceSettled(undefined, {})).toBe(false);
  });
});

describe("makingWords", () => {
  it("names the voice, and the music only of a video", () => {
    expect(makingWords("page", DEFAULT_CONFIG)).toBe("an interactive page, voice: American woman");
    expect(makingWords("video", DEFAULT_CONFIG)).toMatch(/^a video, voice: American woman, /);
  });
});
