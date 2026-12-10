import { describe, expect, it } from "vitest";
import { lookQuestions } from "./look.ts";
import { lookAnswers, lookForm } from "./look-form.ts";

const all = lookQuestions({}, { title: "OAuth login" });

describe("lookForm", () => {
  it("asks every open question as a field of choices, each with its suggestion as the default", () => {
    const { requestedSchema } = lookForm(all, { title: "OAuth login" });
    expect(requestedSchema.type).toBe("object");
    const palette = requestedSchema.properties.palette;
    expect(palette).toMatchObject({ type: "string", default: "default" });
    expect(palette && "enum" in palette ? palette.enum : []).toContain("ocean");
    expect(requestedSchema.required).toEqual(
      expect.arrayContaining(["format", "palette", "mode", "font", "voice", "music"]),
    );
  });

  it("asks for a logo as a path, and for the cards' words as text, none of them required", () => {
    const { requestedSchema } = lookForm(all, { title: "OAuth login" });
    expect(requestedSchema.properties.logo).toMatchObject({ type: "string" });
    expect(requestedSchema.properties.titleCardText).toMatchObject({
      type: "string",
      default: "OAuth login",
    });
    expect(requestedSchema.properties.endCardLink).toMatchObject({ type: "string" });
    for (const free of ["logo", "titleCardText", "endCardHeadline", "endCardLink"])
      expect(requestedSchema.required).not.toContain(free);
  });

  it("asks only the open questions", () => {
    const some = lookQuestions({ output: { format: "vertical" } }, { title: "T" });
    const { requestedSchema } = lookForm(some, { title: "T" });
    expect(requestedSchema.properties.format).toBeUndefined();
  });
});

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

  it("keeps the look for new projects when the user says so in the form", () => {
    const { requestedSchema } = lookForm(all, { title: "T" });
    expect(requestedSchema.properties.saveAsDefault).toMatchObject({
      enum: ["yes", "no"],
      default: "no",
    });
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
