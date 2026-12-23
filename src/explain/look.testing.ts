import fc from "fast-check";
import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import {
  ANGLES,
  CAPTION_PLACES,
  CAPTION_SIZES,
  ConfigSchema,
  LOGO_ALIGNS,
  LOGO_CORNERS,
  LOGO_SHOWS,
  MUSIC_MOODS,
  PACES,
  THEME_MODES,
} from "../schema/config.ts";
import { FORMATS, RESOLUTIONS } from "../schema/stage.ts";
import { VOICE_IDS } from "../schema/voices.ts";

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

/** Any valid config, whose one scene with a camera is `the_gate`. */
export const configs = fc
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
    explainerUrl: optional(fc.constantFrom("https://example.com/a?b=c#d", "https://x.io/[y]")),
  })
  // As JSON holds it: without the keys that are undefined.
  .map((config) => ConfigSchema.parse(JSON.parse(JSON.stringify(config))));
