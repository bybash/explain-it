import { describe, expect, it } from "vitest";
import { lookQuestions } from "./look.ts";
import { lookAnswers } from "./look-form.ts";

const all = lookQuestions({}, { title: "OAuth login" });

describe("lookAnswers", () => {
  it("turns the answers into the settings and the logo to save", () => {
    const style = lookAnswers(all, {
      format: "vertical",
      palette: "ocean",
      mode: "dark",
      font: "barlow",
      logo: "/Users/me/logo.svg",
      voice: "bm_george",
      music: "no music",
      titleCard: "yes",
      titleCardText: "Signing in",
      endCard: "yes",
      endCardHeadline: "Try it",
      endCardLink: "https://example.com",
    });
    expect(style).toEqual({
      ok: true,
      value: {
        config: {
          output: { format: "vertical" },
          theme: { palette: "ocean", mode: "dark" },
          font: "barlow",
          voice: { enabled: true, id: "bm_george" },
          music: { enabled: false },
          cards: {
            title: { title: "Signing in" },
            end: { headline: "Try it", link: "https://example.com" },
          },
        },
        logo: { light: { path: "/Users/me/logo.svg" } },
      },
    });
  });

  it("zooms to each step when asked, and shows each scene whole when not (decision 087)", () => {
    const zoom = (follow: string) => lookAnswers(all, { format: "landscape", follow });
    expect(zoom("zoom to each step")).toMatchObject({
      ok: true,
      value: { config: { follow: true } },
    });
    expect(zoom("each scene whole")).toMatchObject({
      ok: true,
      value: { config: { follow: false } },
    });
    expect(zoom("sometimes")).toMatchObject({ ok: false });
  });

  it("leaves out what the user said no to, and keeps no logo for an empty path", () => {
    const style = lookAnswers(all, {
      voice: "no voice",
      music: "calm",
      titleCard: "no",
      endCard: "no",
      logo: "",
    });
    expect(style).toEqual({
      ok: true,
      value: { config: { voice: { enabled: false }, music: { enabled: true, mood: "calm" } } },
    });
  });

  it("names an end card without its headline, and a choice that is not one", () => {
    const style = lookAnswers(all, { endCard: "yes", palette: "sepia" });
    expect(style.ok).toBe(false);
    if (!style.ok)
      expect(style.errors.map((e) => e.path).sort()).toEqual(["endCardHeadline", "palette"]);
  });

  it("keeps the look for new projects when the user says so", () => {
    const kept = lookAnswers(all, { saveAsDefault: "yes" });
    expect(kept.ok && kept.value.saveAsDefault).toBe(true);
    const not = lookAnswers(all, { saveAsDefault: "no" });
    expect(not.ok && not.value.saveAsDefault).toBeUndefined();
  });

  it("takes no card the form did not ask about, so a card already set stays", () => {
    const some = lookQuestions({ cards: { end: { headline: "Mine" } } }, { title: "T" });
    const style = lookAnswers(some, { endCard: "yes", endCardHeadline: "Theirs" });
    expect(style.ok && style.value.config.cards).toBeUndefined();
  });
});
