import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, drawnCaptions, parseConfig } from "./config.ts";
import { formatErrors } from "./errors.ts";
import { VOICE_IDS } from "./voices.ts";

const errorsFor = (data: unknown) => {
  const result = parseConfig(data);
  if (result.ok) throw new Error("expected errors");
  return formatErrors(result.errors);
};

describe("parseConfig: the angle", () => {
  it("is isometric unless set, and takes only the angles there are", () => {
    const fresh = parseConfig({});
    expect(fresh.ok && fresh.value.angle).toBe("isometric");
    const wide = parseConfig({ angle: "wide" });
    expect(wide.ok && wide.value.angle).toBe("wide");
    const odd = parseConfig({ angle: "fisheye" });
    expect(odd.ok ? [] : formatErrors(odd.errors)[0]).toMatch(/^angle: /);
  });
});

describe("parseConfig: the output format (decision 067)", () => {
  it("is landscape unless set, and takes only the formats there are", () => {
    expect(DEFAULT_CONFIG.output).toEqual({ resolution: "1080p", format: "landscape" });
    const tall = parseConfig({ output: { format: "vertical" } });
    expect(tall.ok && tall.value.output).toEqual({ resolution: "1080p", format: "vertical" });
    expect(errorsFor({ output: { format: "square" } })[0]).toMatch(/^output\.format: /);
  });

  it("draws the titles at the top when vertical, and keeps the settings as set (decision 070)", () => {
    const set = { ...DEFAULT_CONFIG.captions, list: true, place: "bottom" as const };
    expect(drawnCaptions(set, "vertical")).toEqual({ ...set, list: false, place: "top" });
    expect(drawnCaptions(set, "landscape")).toEqual(set);
  });

  it("keeps the angle's default, isometric, in a vertical project too", () => {
    const tall = parseConfig({ output: { format: "vertical" } });
    expect(tall.ok && tall.value.angle).toBe("isometric");
  });
});

describe("parseConfig: the made-with mark (12.2, decision 090)", () => {
  it("shows the mark unless it is turned off, and takes only true or false", () => {
    expect(DEFAULT_CONFIG.mark).toBe(true);
    const off = parseConfig({ mark: false });
    expect(off.ok && off.value.mark).toBe(false);
    expect(errorsFor({ mark: "no" })[0]).toMatch(/^mark: /);
  });
});

describe("parseConfig: the interactive page's address (14.3c)", () => {
  const PLACE = "explainerUrl: must be the https address where readers can open the page";

  it("takes an https address, and has none unless set", () => {
    const explainerUrl = "https://docs.example.com/checkout.html?lang=en#step=2";
    const set = parseConfig({ explainerUrl });
    expect(set.ok && set.value.explainerUrl).toBe(explainerUrl);
    expect(DEFAULT_CONFIG).not.toHaveProperty("explainerUrl");
  });

  it.each([
    ["an http address", "http://example.com/page.html"],
    ["no address", "example.com/page.html"],
    ["an address without its slashes", "https:example.com/page.html"],
    ["a script", "javascript:alert(1)"],
    ["an address with a space", "https://example.com/my page.html"],
    ["an address with a blank line", "https://example.com/a\n\n# b"],
    ["this machine", "https://localhost:3975/page.html"],
  ])("refuses %s", (_, explainerUrl) => {
    expect(errorsFor({ explainerUrl })).toEqual([PLACE]);
  });

  it("limits its length", () => {
    expect(errorsFor({ explainerUrl: `https://example.com/${"p".repeat(490)}` })).toEqual([
      "explainerUrl: 510 characters, max 500",
    ]);
  });
});

describe("parseConfig", () => {
  it("fills every default from an empty object", () => {
    expect(parseConfig({})).toEqual({ ok: true, value: DEFAULT_CONFIG });
  });

  it("fills defaults inside a partial section", () => {
    const result = parseConfig({ voice: { id: "bm_george" } });
    expect(result.ok && result.value.voice).toEqual({ ...DEFAULT_CONFIG.voice, id: "bm_george" });
  });

  it("takes only a Kokoro voice, and names the ones there are", () => {
    expect(errorsFor({ voice: { id: "af_nobody" } })).toEqual([
      `voice.id: must be one of ${VOICE_IDS.map((id) => JSON.stringify(id)).join(", ")}`,
    ]);
    expect(VOICE_IDS).toContain("af_heart");
    expect(VOICE_IDS).toHaveLength(28);
  });

  it("names no voice model unless one is set", () => {
    expect(DEFAULT_CONFIG.voice).toEqual({ enabled: true, id: "af_heart", speed: 1 });
  });

  it("takes a voice model by id and commit, and names what is wrong with one", () => {
    const model = { repo: "owner/voice", revision: "0".repeat(40), voice: "F1", language: "tr" };
    const parsed = parseConfig({ voice: { model } });
    expect(parsed.ok && parsed.value.voice.model).toEqual(model);
    expect(
      errorsFor({ voice: { model: { repo: "../etc", revision: "main", voice: "a b" } } }),
    ).toEqual([
      "voice.model.repo: must be a Hugging Face model id such as owner/name",
      "voice.model.revision: must be a commit: 40 hexadecimal characters",
      "voice.model.voice: must be a voice name such as F1",
    ]);
  });

  it("accepts a custom palette", () => {
    const palette = {
      background: "#ffffff",
      surface: "#f4f4f5",
      text: "#18181b",
      muted: "#71717a",
      accent: "#6d28d9",
      categories: ["#2563eb", "#16a34a"],
    };
    const result = parseConfig({ theme: { palette } });
    expect(result.ok && result.value.theme.palette).toEqual(palette);
  });

  it("requires hex colours", () => {
    expect(
      errorsFor({
        theme: {
          palette: {
            background: "white",
            surface: "#f4f4f5",
            text: "#18181b",
            muted: "#71717a",
            accent: "#6d28d9",
            categories: [],
          },
        },
      }),
    ).toEqual(["theme.palette.background: must be a hex colour like #1a2b3c"]);
  });

  it("allows at most 6 category colours", () => {
    const palette = {
      background: "#ffffff",
      surface: "#f4f4f5",
      text: "#18181b",
      muted: "#71717a",
      accent: "#6d28d9",
      categories: Array.from({ length: 7 }, () => "#000000"),
    };
    expect(errorsFor({ theme: { palette } })).toEqual(["theme.palette.categories: 7 items, max 6"]);
  });

  it("takes a title card with an optional description, and no cards by default", () => {
    expect(DEFAULT_CONFIG.cards).toBeUndefined();
    const result = parseConfig({ cards: { title: { title: "Signing in with OAuth" } } });
    expect(result.ok && result.value.cards).toEqual({ title: { title: "Signing in with OAuth" } });
  });

  it("limits a title card to 100 characters of title and 160 of description", () => {
    expect(
      errorsFor({
        cards: { title: { title: "t".repeat(101), description: "d".repeat(161) } },
      }),
    ).toEqual([
      "cards.title.title: 101 characters, max 100",
      "cards.title.description: 161 characters, max 160",
    ]);
    expect(errorsFor({ cards: { title: { title: "" } } })).toEqual([
      "cards.title.title: must not be empty",
    ]);
  });

  it("takes an end card with a headline and optional link, where and credit", () => {
    const end = {
      headline: "Try it in your own app",
      link: "https://example.com/docs/oauth",
      where: "Settings › Sign-in",
      credit: "Made by the Identity team",
    };
    const result = parseConfig({ cards: { end } });
    expect(result.ok && result.value.cards).toEqual({ end });
  });

  it("limits the end card's lines and takes only an http(s) link", () => {
    expect(
      errorsFor({
        cards: {
          end: {
            headline: "h".repeat(101),
            link: `https://example.com/${"p".repeat(190)}`,
            where: "w".repeat(81),
            credit: "c".repeat(81),
          },
        },
      }),
    ).toEqual([
      "cards.end.headline: 101 characters, max 100",
      "cards.end.link: 210 characters, max 200",
      "cards.end.where: 81 characters, max 80",
      "cards.end.credit: 81 characters, max 80",
    ]);
    expect(errorsFor({ cards: { end: { headline: "Hi", link: "ftp://example.com" } } })).toEqual([
      "cards.end.link: must be an http or https URL",
    ]);
    expect(
      errorsFor({ cards: { end: { headline: "Hi", link: "https://exa\u0000mple.com" } } }),
    ).toEqual(["cards.end.link: must be an http or https URL"]);
    expect(errorsFor({ cards: { end: { link: "https://example.com" } } })).toEqual([
      "cards.end.headline: required",
    ]);
  });

  it("takes a logo in the top-right corner of both cards by default, and none by default", () => {
    expect(DEFAULT_CONFIG.logo).toBeUndefined();
    const result = parseConfig({ logo: { light: "logo.svg" } });
    expect(result.ok && result.value.logo).toEqual({
      light: "logo.svg",
      corner: "top-right",
      show: "both",
      align: "corner",
    });
  });

  it("needs at least one logo file, named in assets/ as a PNG, JPG or SVG", () => {
    expect(errorsFor({ logo: { corner: "bottom-right" } })).toEqual([
      "logo: needs a light or a dark file",
    ]);
    expect(
      errorsFor({ logo: { light: "../secret.svg", dark: "logo.gif", show: "never" } }),
    ).toEqual([
      "logo.light: must be a file name in assets/ ending in .png, .jpg, .jpeg or .svg",
      "logo.dark: must be a file name in assets/ ending in .png, .jpg, .jpeg or .svg",
      'logo.show: must be one of "start", "end", "both", "all"',
    ]);
  });

  it("bounds voice speed and music volume", () => {
    expect(errorsFor({ voice: { speed: 3 }, music: { volumeDb: 6 } })).toEqual([
      "voice.speed: must be at most 2",
      "music.volumeDb: must be at most 0",
    ]);
  });
});
