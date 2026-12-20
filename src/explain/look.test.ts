import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import {
  ANGLES,
  CAPTION_PLACES,
  CAPTION_SIZES,
  type Config,
  ConfigSchema,
  DEFAULT_CONFIG,
  LOGO_ALIGNS,
  LOGO_CORNERS,
  LOGO_SHOWS,
  MUSIC_MOODS,
  PACES,
  parseConfig,
  THEME_MODES,
} from "../schema/config.ts";
import { merged } from "../schema/merge-patch.ts";
import { FORMATS, RESOLUTIONS } from "../schema/stage.ts";
import { VOICE_IDS } from "../schema/voices.ts";
import { exportExplain } from "./export.ts";
import { type Explained, parseExplain } from "./parse.ts";
import { wholeLook, writeExplain } from "./write.ts";

const STORY = "\nA -> B: calls\n\n# The gate\n- One.\n  show A\n- Two.\n- Three.\n";
const block = (header: string, story = STORY) => `title: T\n${header}\n${story}`;

const lookOf = (text: string) => {
  const result = parseExplain(text);
  if (!result.ok) throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
  return result.value.look;
};
const errorsOf = (text: string) => {
  const result = parseExplain(text);
  return result.ok ? [] : result.errors.map((e) => `${e.path}: ${e.message}`);
};
/** The config a block makes of a project whose settings were `before`. */
const configOver = (before: unknown, header: string) => {
  const config = parseConfig(merged(before, lookOf(block(header))));
  if (!config.ok) throw new Error(JSON.stringify(config.errors));
  return config.value;
};

describe("the look and sound in a block's header", () => {
  it("reads a line for each part of the config", () => {
    const config = configOver(
      {},
      [
        "palette: sunset, dark",
        "font: manrope",
        "view: wide",
        "camera: follow",
        "format: vertical 720p",
        "pace: brisk",
        "voice: am_adam 1.2",
        "captions: narration, list, steps, size L, bottom",
        "music: upbeat, take 7, -18 dB",
        "logo: light.svg, dark.png, bottom-right, show all, align progress",
        "mark: off",
        "start card: Checkout in our shop",
        "start text: Stock is held first: a paid order -> never runs out.",
        "start time: 4 s",
        "end card: See how orders are handled",
        "end link: https://example.com/docs",
        "end where: Help centre › Orders",
        "end credit: The shop team",
      ].join("\n"),
    );
    expect(config).toEqual({
      theme: { palette: "sunset", mode: "dark" },
      font: "manrope",
      angle: "wide",
      follow: true,
      output: { format: "vertical", resolution: "720p" },
      pacing: "brisk",
      voice: { enabled: true, id: "am_adam", speed: 1.2 },
      captions: { narration: true, step: true, list: true, size: "L", place: "bottom" },
      music: { enabled: true, mood: "upbeat", seed: 7, volumeDb: -18 },
      logo: {
        light: "light.svg",
        dark: "dark.png",
        corner: "bottom-right",
        show: "all",
        align: "progress",
      },
      mark: false,
      cards: {
        title: {
          title: "Checkout in our shop",
          description: "Stock is held first: a paid order -> never runs out.",
          seconds: 4,
        },
        end: {
          headline: "See how orders are handled",
          link: "https://example.com/docs",
          where: "Help centre › Orders",
          credit: "The shop team",
        },
      },
    });
  });

  it("says nothing of the look when the block has no such line", () => {
    const result = parseExplain(block(""));
    expect(result.ok && "look" in result.value).toBe(false);
  });

  it("leaves what it does not say as it was", () => {
    const before = {
      theme: { palette: "ocean", mode: "dark" },
      voice: { id: "bf_emma", speed: 1.5 },
      music: { mood: "technical", volumeDb: -20 },
      logo: { light: "logo-light.svg" },
      cards: { end: { headline: "Read more", link: "https://example.com" } },
    };
    const config = configOver(before, "palette: light\nvoice: af_heart\nmusic: take 4");
    expect(config.theme).toEqual({ palette: "ocean", mode: "light" });
    expect(config.voice).toEqual({ enabled: true, id: "af_heart", speed: 1.5 });
    expect(config.music).toEqual({ enabled: true, mood: "technical", seed: 4, volumeDb: -20 });
    expect(config.logo?.light).toBe("logo-light.svg");
    expect(config.cards?.end?.headline).toBe("Read more");
  });

  it("replaces a logo, a card, a custom palette and a voice model whole, never mixing two", () => {
    const colours = {
      background: "#ffffff",
      surface: "#eeeeee",
      text: "#111111",
      muted: "#555555",
      accent: "#aa0000",
      categories: ["#00aa00"],
    };
    const before = {
      theme: { palette: { ...colours, dark: colours } },
      voice: { model: { repo: "owner/name", revision: "a".repeat(40) } },
      logo: { light: "logo-light.svg", dark: "logo-dark.svg", show: "all" },
      cards: {
        title: { title: "Old", description: "Old text" },
        end: { headline: "Old", link: "https://old.example.com", credit: "Old team" },
      },
    };
    const config = configOver(
      before,
      [
        "colours: background #000000, surface #111111, text #ffffff, muted #aaaaaa, accent #ff0000, categories #00ff00 #0000ff",
        "voice: af_bella",
        "logo: dark mine.svg",
        "start card: New",
        "end card: New",
      ].join("\n"),
    );
    expect(config.theme.palette).toEqual({
      background: "#000000",
      surface: "#111111",
      text: "#ffffff",
      muted: "#aaaaaa",
      accent: "#ff0000",
      categories: ["#00ff00", "#0000ff"],
    });
    expect(config.voice.model).toBeUndefined();
    expect(config.logo).toEqual({
      dark: "mine.svg",
      corner: "top-right",
      show: "both",
      align: "corner",
    });
    expect(config.cards).toEqual({ title: { title: "New" }, end: { headline: "New" } });
  });

  it("turns parts off: the voice, the music, the captions, the logo and the cards", () => {
    const before = {
      logo: { light: "logo-light.svg" },
      cards: { title: { title: "Old" }, end: { headline: "Old" } },
    };
    const config = configOver(
      before,
      "voice: off\nmusic: off\ncaptions: none\nlogo: none\nstart card: none\nend card: none",
    );
    expect(config.voice.enabled).toBe(false);
    expect(config.music.enabled).toBe(false);
    expect(config.captions).toMatchObject({ narration: false, step: false, list: false });
    expect(config.logo).toBeUndefined();
    expect(config.cards).toEqual({});
  });

  it("changes a caption's size or place without hiding any", () => {
    expect(configOver({ captions: { list: true } }, "captions: size S").captions).toEqual({
      narration: true,
      step: true,
      list: true,
      size: "S",
      place: "top",
    });
  });

  it("reads a voice model, with its voice and language", () => {
    const revision = "0123456789abcdef0123456789abcdef01234567";
    const config = configOver({}, `voice model: owner/name@${revision}, voice F1, language tr`);
    expect(config.voice).toMatchObject({
      enabled: true,
      model: { repo: "owner/name", revision, voice: "F1", language: "tr" },
    });
    // With both lines, in either order, the model speaks and the voice line still counts.
    const both = configOver({}, `voice model: owner/name@${revision}\nvoice: off, af_bella 1.3`);
    expect(both.voice).toEqual({
      enabled: false,
      id: "af_bella",
      speed: 1.3,
      model: { repo: "owner/name", revision },
    });
  });

  it("reads a scene's camera from its title line, by the scene's id", () => {
    const story =
      "A -> B\n# The gate [zoom 1.15, move 0 -0.04]\n- One.\n  show A\n- Two.\n- Three.\n# Next [id after, move 0.1 0]\n- One more.\n  show A\n- Two more.\n- Three more.";
    expect(lookOf(block("", story))).toEqual({
      camera: { the_gate: { zoom: 1.15, x: 0, y: -0.04 }, after: { zoom: 1, x: 0.1, y: 0 } },
    });
  });

  it("takes a card's text in quotes, so any text can be a card's", () => {
    const config = configOver({}, 'start card: "Service"\nend card: "none"');
    expect(config.cards).toEqual({ title: { title: "Service" }, end: { headline: "none" } });
  });

  it("still declares a node whose name is a look line's word", () => {
    const result = parseExplain(
      "Voice: service\nMusic: queue\nEnd card: document\nVoice -> Music\n# S\n- One.\n  show Voice\n- Two.\n- Three.\n  Logo: document",
    );
    expect(result.ok ? result.value.graph.nodes.map((n) => [n.label, n.kind]) : result).toEqual([
      ["Voice", "service"],
      ["Music", "queue"],
      ["End card", "document"],
      ["Logo", "document"],
    ]);
    expect(result.ok && result.value.look).toBeUndefined();
  });
});

describe("mistakes in a block's header", () => {
  it("names the line and column, and what is allowed", () => {
    const errors = errorsOf(
      block(
        "palette: sunsett, dark\nfont: comic\nview: side\nformat: square\nvoice: af_hart\nmusic: calm, loud",
      ),
    );
    expect(errors).toEqual([
      expect.stringMatching(/^line 2, column 10: "sunsett" .*sunset/),
      expect.stringMatching(/^line 3, column 7: "comic" .*manrope/),
      expect.stringMatching(/^line 4, column 7: "side" .*isometric, wide, high/),
      expect.stringMatching(/^line 5, column 9: "square" .*landscape, vertical.*1080p, 720p/),
      expect.stringMatching(/^line 6, column 8: "af_hart" .*af_heart/),
      expect.stringMatching(/^line 7, column 14: "loud" .*calm, upbeat, technical/),
    ]);
  });

  it("gives the config's own limits, at the line", () => {
    expect(
      errorsOf(
        block(
          `voice: af_heart 3\nmusic: 5 dB\nstart card: ${"x".repeat(101)}\nend card: See\nend link: example.com`,
        ),
      ),
    ).toEqual([
      expect.stringMatching(/^line 2, column 1: voice: speed: .*2/),
      expect.stringMatching(/^line 3, column 1: music: volumeDb: .*0/),
      expect.stringMatching(/^line 4, column 1: start card: .*101 characters, max 100/),
      expect.stringMatching(/^line 6, column 1: end link: .*http or https URL/),
    ]);
  });

  it("refuses captions that are none and some at once", () => {
    expect(errorsOf(block("captions: none, steps"))).toEqual([
      expect.stringMatching(/^line 2, column 1: captions: .*none .*alone/),
    ]);
    expect(errorsOf(block("captions: none, size S"))).toEqual([]);
  });

  it("refuses a line given twice, a part given twice, and one with nothing after it", () => {
    expect(errorsOf(block("font: inter\nfont: barlow\nvoice: 1 1.2\nmusic:"))).toEqual([
      expect.stringMatching(/^line 3, column 1: .*font: .*twice/),
      expect.stringMatching(/^line 4, column 10: .*"1.2"/),
      expect.stringMatching(/^line 5, column 1: .*music: needs/),
    ]);
  });

  it("refuses a card's detail without the card, and colours beside a named palette", () => {
    const colours =
      "background #000000, surface #111111, text #ffffff, muted #aaaaaa, accent #ff0000, categories #00ff00";
    expect(
      errorsOf(block(`end link: https://example.com\npalette: ocean\ncolours: ${colours}`)),
    ).toEqual([
      expect.stringMatching(/^line 2, column 1: .*end card:/),
      expect.stringMatching(/^line 4, column 1: .*palette:/),
    ]);
    expect(errorsOf(block(`dark colours: ${colours}`))).toEqual([
      expect.stringMatching(/^line 2, column 1: .*colours:/),
    ]);
    expect(errorsOf(block("colours: background #000000, text red"))).toEqual([
      expect.stringMatching(/^line 2, column 35: "red"/),
    ]);
  });

  it("keeps look lines at the top, and a scene's camera to numbers", () => {
    expect(errorsOf("A -> B\n# S\nfont: inter\n- One.\n  voice: off\n- Two.\n- Three.")).toEqual([
      expect.stringMatching(/^line 3, column 1: .*before the first scene/),
      expect.stringMatching(/^line 5, column 3: .*before the first scene/),
    ]);
    expect(errorsOf(block("", "A -> B\n# S [zoom big, move 1]\n- One.\n- Two.\n- Three."))).toEqual(
      [
        expect.stringMatching(/^line 4, column 6: zoom .*number/),
        expect.stringMatching(/^line 4, column 16: move .*two numbers/),
      ],
    );
    expect(errorsOf(block("", "A -> B\n# S [zoom 9]\n- One.\n  show A\n- Two.\n- Three."))).toEqual(
      [expect.stringMatching(/^line 4, column 1: zoom: .*3/)],
    );
  });
});

const project = (): Explained => {
  const result = parseExplain(block(""));
  if (!result.ok) throw new Error("the plain block does not read");
  return result.value;
};
const withLook = (config: Config): Explained => ({ ...project(), look: wholeLook(config) });
const resolved = (look: unknown) => {
  const config = parseConfig(merged({}, look));
  if (!config.ok) throw new Error(JSON.stringify(config.errors));
  return config.value;
};

/** Card text of every awkward kind a single line can hold. */
const cardText = (max: number) =>
  fc
    .array(
      fc.constantFrom("none", "Service", "A -> B", '"', "[id x]", "a: b", "|", "›", "//", "#", " "),
      { minLength: 1, maxLength: 6 },
    )
    .chain((parts) => fc.constantFrom(parts.join(" "), parts.join("")))
    .map((text) => text.slice(0, max))
    .filter((text) => text !== "");
const hex = fc.stringMatching(/^#[0-9a-fA-F]{6}$/);
const colours = {
  background: hex,
  surface: hex,
  text: hex,
  muted: hex,
  accent: hex,
  categories: fc.array(hex, { maxLength: 6 }),
};
const optional = <T>(value: fc.Arbitrary<T>) => fc.option(value, { nil: undefined });
/** Numbers as JSON holds them, which has no minus zero. */
const number = (min: number, max: number) =>
  fc.double({ min, max, noNaN: true }).map((n) => (Object.is(n, -0) ? 0 : n));
const name = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_-]{0,8}$/);

const configs = fc
  .record({
    theme: fc.record({
      palette: fc.oneof(
        fc.constantFrom(...Object.keys(PALETTES)),
        fc.record({ ...colours, dark: optional(fc.record(colours)) }),
      ),
      mode: fc.constantFrom(...THEME_MODES),
    }),
    font: fc.constantFrom(...FONTS.map((f) => f.id)),
    pacing: fc.constantFrom(...PACES),
    voice: fc.record({
      enabled: fc.boolean(),
      id: fc.constantFrom(...VOICE_IDS),
      speed: number(0.5, 2),
      model: optional(
        fc.record({
          repo: fc.tuple(name, name).map((parts) => parts.join("/")),
          revision: fc.stringMatching(/^[0-9a-f]{40}$/),
          voice: optional(name),
          language: optional(fc.stringMatching(/^[a-z]{2,3}$/)),
        }),
      ),
    }),
    captions: fc.record({
      narration: fc.boolean(),
      step: fc.boolean(),
      list: fc.boolean(),
      size: fc.constantFrom(...CAPTION_SIZES),
      place: fc.constantFrom(...CAPTION_PLACES),
    }),
    music: fc.record({
      enabled: fc.boolean(),
      mood: fc.constantFrom(...MUSIC_MOODS),
      seed: fc.maxSafeNat(),
      volumeDb: number(-60, 0),
    }),
    output: fc.record({
      resolution: fc.constantFrom(...RESOLUTIONS),
      format: fc.constantFrom(...FORMATS),
    }),
    cards: optional(
      fc.record({
        title: optional(
          fc.record({
            title: cardText(100),
            description: optional(cardText(160)),
            seconds: optional(fc.integer({ min: 2, max: 10 })),
          }),
        ),
        end: optional(
          fc.record({
            headline: cardText(100),
            link: optional(fc.constantFrom("https://example.com/a?b=c#d", "http://x.io/[y]")),
            where: optional(cardText(80)),
            credit: optional(cardText(80)),
          }),
        ),
      }),
    ),
    logo: optional(
      fc
        .record({
          light: optional(name.map((n) => `${n}.svg`)),
          dark: optional(name.map((n) => `${n}.png`)),
          corner: fc.constantFrom(...LOGO_CORNERS),
          show: fc.constantFrom(...LOGO_SHOWS),
          align: fc.constantFrom(...LOGO_ALIGNS),
        })
        .filter((logo) => logo.light !== undefined || logo.dark !== undefined),
    ),
    angle: fc.constantFrom(...ANGLES),
    camera: fc.constantFrom(undefined, "the_gate").chain((scene) =>
      scene === undefined
        ? fc.constant(undefined)
        : fc
            .record({ zoom: number(1, 3), x: number(-0.5, 0.5), y: number(-0.5, 0.5) })
            .filter((c) => c.zoom !== 1 || c.x !== 0 || c.y !== 0)
            .map((camera) => ({ [scene]: camera })),
    ),
    follow: fc.boolean(),
    mark: fc.boolean(),
  })
  // As JSON holds it: without the keys that are undefined.
  .map((config) => ConfigSchema.parse(JSON.parse(JSON.stringify(config))));

describe("writing the look and sound", () => {
  it("writes every line of a project's look, so it looks the same on any machine", () => {
    expect(writeExplain(withLook(DEFAULT_CONFIG))).toBe(
      [
        "title: T",
        "palette: default, light",
        "font: inter",
        "view: isometric",
        "camera: still",
        "format: landscape 1080p",
        "pace: relaxed",
        "voice: af_heart 1",
        "captions: narration, steps, size M, top",
        "music: calm, take 1, -12 dB",
        "logo: none",
        "mark: on",
        "start card: none",
        "end card: none",
        "",
        "A: service",
        "B: service",
        "",
        "A -> B: calls",
        "",
        "# The gate",
        "- One.",
        "  show A",
        "- Two.",
        "- Three.",
        "",
      ].join("\n"),
    );
  });

  it("writes only the lines a block had, when it had a few", () => {
    const text = writeExplain({
      ...project(),
      look: lookOf(block("font: barlow\nvoice: off")) ?? {},
    });
    expect(text.split("\n").slice(0, 4)).toEqual(["title: T", "font: barlow", "voice: off", ""]);
  });

  it("round-trips any config, over any other project's settings", () => {
    fc.assert(
      fc.property(configs, configs, (config, other) => {
        const { text, notes } = exportExplain(withLook(config));
        expect(notes).toEqual([]);
        const back = parseExplain(text);
        if (!back.ok) throw new Error(JSON.stringify(back.errors));
        const { camera: _, ...before } = other;
        const over = parseConfig(merged(before, back.value.look));
        // No cards at all and neither card are the same thing.
        const cards = (c: Config) => ({ ...c, cards: c.cards ?? {} });
        expect(over.ok ? cards(over.value) : over.errors).toEqual(cards(config));
        expect(writeExplain(back.value)).toBe(text);
      }),
    );
  });

  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "carries the %s example's look",
    (example) => {
      const file = (f: string) =>
        JSON.parse(
          readFileSync(new URL(`../../examples/${example}/${f}`, import.meta.url), "utf8"),
        );
      const config = ConfigSchema.parse(file("config.json"));
      const { graph, storyboard } = {
        graph: file("graph.json"),
        storyboard: file("storyboard.json"),
      };
      const { text, notes } = exportExplain({ graph, storyboard, look: wholeLook(config) });
      expect(notes).toEqual([]);
      const { $schema: _, ...settings } = config;
      expect(resolved(lookOf(text))).toEqual({ ...settings, follow: false });
    },
  );

  it("names what of the look a block cannot carry, and drops a camera for no scene", () => {
    const config = ConfigSchema.parse({
      cards: { end: { headline: "Two\nlines" } },
      camera: { gone: { zoom: 2, x: 0, y: 0 }, the_gate: { zoom: 1, x: 0, y: 0 } },
    });
    const { text, notes } = exportExplain(withLook(config));
    expect(text).toContain("end card: Two lines\n");
    expect(notes).toEqual([expect.stringMatching(/^the cards .*Two lines.*Two\\nlines/)]);
    expect(exportExplain(withLook(ConfigSchema.parse({ font: "mine" }))).notes).toEqual([
      expect.stringMatching(/^line 3, column 7 \("font: mine"\) does not read back/),
    ]);
  });
});
