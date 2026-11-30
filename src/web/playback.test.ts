import { describe, expect, it } from "vitest";
import { stopsPlaying } from "./playback.ts";

const named = (name: string) => Object.assign(new Error(name), { name });

describe("stopsPlaying", () => {
  it("stops when the browser will not play the sound, as when it blocks autoplay", () => {
    expect(stopsPlaying(named("NotAllowedError"))).toBe(true);
    expect(stopsPlaying(named("NotSupportedError"))).toBe(true);
    expect(stopsPlaying("not even an error")).toBe(true);
  });

  it("keeps playing when a play was only cut short by a pause, which the player follows with a new play", () => {
    expect(stopsPlaying(named("AbortError"))).toBe(false);
  });
});
