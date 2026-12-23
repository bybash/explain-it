import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import {
  ANGLES,
  CAPTION_PLACES,
  CAPTION_SIZES,
  type Config,
  HexColour,
  LOGO_ALIGNS,
  LOGO_CORNERS,
  LOGO_SHOWS,
  LOGO_TYPES,
  MUSIC_MOODS,
  PACES,
  PALETTE_ROLES,
  parseConfig,
  THEME_MODES,
} from "../schema/config.ts";
import type { Validated, ValidationError } from "../schema/errors.ts";
import { merged } from "../schema/merge-patch.ts";
import { fail, ok } from "../schema/result.ts";
import { FORMATS, RESOLUTIONS } from "../schema/stage.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { VOICE_IDS } from "../schema/voices.ts";
import { locate, type Places } from "./places.ts";
import {
  amount,
  fill,
  type Header,
  matching,
  oneOf,
  type Slot,
  type Values,
  wordsOf,
} from "./slots.ts";
import { option, type Statement } from "./statements.ts";
import { at, cameraOf, type HeaderKey, type Line } from "./syntax.ts";

type Patch<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { readonly [K in keyof T]?: Patch<T[K]> | null | undefined }
    : T;

/**
 * What a block says of the look and sound (decision 099), as a merge patch
 * over `config.json`: what it leaves out stays as it was, and `null` takes a
 * part away (`logo: none`). `merged` lays it over a project's settings.
 */
export type Look = Patch<Omit<Config, "$schema">>;

const STATE = oneOf("state", ["on", "off"]);
const LOGO_FILE = new RegExp(
  `(${Object.keys(LOGO_TYPES)
    .map((e) => e.replace(".", "\\."))
    .join("|")})$`,
);

/** A card's text: as written, or in quotes when it would read as something else (`"none"`). */
const cardText = (value: string): string => /^"(.*)"$/.exec(value)?.[1] ?? value;
const isNone = (value: string) => value.toLowerCase() === "none";

/** A palette's colours: each role and its colour, then the categories'. */
const readColours = (header: Header) => {
  const colours: Record<string, string> = {};
  const categories: string[] = [];
  const errors: ValidationError[] = [];
  let role: string | undefined;
  for (const word of wordsOf(header)) {
    const named = [...PALETTE_ROLES, "categories"].find((r) => r === word.text.toLowerCase());
    const known = role === "categories" ? undefined : role && colours[role];
    if (named) role = named;
    else if (role === undefined || known !== undefined || !HexColour.safeParse(word.text).success)
      errors.push({
        path: at(header.at.line, word.column),
        message: `"${word.text}" does not fit ${header.key}: use a hex colour like #1a2b3c after ${PALETTE_ROLES.join(", ")} or categories`,
      });
    else if (role === "categories") categories.push(word.text);
    else colours[role] = word.text;
  }
  return { colours: { ...colours, categories }, errors };
};

/** Config paths each header line writes, so a schema error is said at its line. */
const WRITES: Readonly<Record<HeaderKey, string>> = {
  palette: "theme",
  colours: "theme.palette",
  "dark colours": "theme.palette.dark",
  font: "font",
  view: "angle",
  camera: "follow",
  format: "output",
  pace: "pacing",
  "voice model": "voice.model",
  voice: "voice",
  captions: "captions",
  music: "music",
  logo: "logo",
  mark: "mark",
  "page link": "explainerUrl",
  "start card": "cards.title.title",
  "start text": "cards.title.description",
  "start time": "cards.title.seconds",
  "end card": "cards.end.headline",
  "end link": "cards.end.link",
  "end where": "cards.end.where",
  "end credit": "cards.end.credit",
};

/** The lines that say more of a line that must be there too. */
export const NEEDS: Partial<Readonly<Record<HeaderKey, HeaderKey>>> = {
  "dark colours": "colours",
  "start text": "start card",
  "start time": "start card",
  "end link": "end card",
  "end where": "end card",
  "end credit": "end card",
};

/** Reads a block's look lines into a patch over the config, each line's words checked against what it can say. */
const readHeader = (headers: ReadonlyMap<HeaderKey, Header>) => {
  const errors: ValidationError[] = [];
  const valuesOf = (key: HeaderKey, slots: readonly Slot[]): Values | undefined => {
    const header = headers.get(key);
    if (!header) return undefined;
    const filled = fill(header, slots);
    errors.push(...filled.errors);
    return filled.values;
  };
  const text = (key: HeaderKey): string | null => {
    const value = headers.get(key)?.value;
    return value === undefined ? null : cardText(value);
  };
  const coloursOf = (key: "colours" | "dark colours") => {
    const header = headers.get(key);
    if (!header) return undefined;
    const read = readColours(header);
    errors.push(...read.errors);
    return read.colours;
  };
  // Checked by the schema after; until then, the patch is only as good as its lines.
  const look: Record<string, unknown> = {};

  const palette = valuesOf("palette", [
    oneOf("mode", THEME_MODES),
    oneOf("palette", Object.keys(PALETTES)),
  ]);
  const colours = coloursOf("colours");
  const dark = coloursOf("dark colours");
  if (palette || colours)
    look.theme = {
      ...(palette?.palette !== undefined ? { palette: palette.palette } : {}),
      ...(colours ? { palette: { ...colours, dark: dark ?? null } } : {}),
      ...(palette?.mode !== undefined ? { mode: palette.mode } : {}),
    };
  const coloursLine = headers.get("colours");
  if (coloursLine && palette?.palette !== undefined)
    errors.push({
      path: at(coloursLine.at.line, coloursLine.at.column),
      message: `colours: are a palette of their own, so palette: says only ${THEME_MODES.join(", ")}`,
    });

  const font = valuesOf("font", [
    oneOf(
      "font",
      FONTS.map((f) => f.id),
    ),
  ]);
  if (font) look.font = font.font;
  const view = valuesOf("view", [oneOf("angle", ANGLES)]);
  if (view) look.angle = view.angle;
  const camera = valuesOf("camera", [oneOf("camera", ["follow", "still"])]);
  if (camera) look.follow = camera.camera === "follow";
  const format = valuesOf("format", [oneOf("format", FORMATS), oneOf("resolution", RESOLUTIONS)]);
  if (format) look.output = format;
  const pace = valuesOf("pace", [oneOf("pacing", PACES)]);
  if (pace) look.pacing = pace.pacing;

  const voice = valuesOf("voice", [
    STATE,
    oneOf("id", VOICE_IDS),
    amount("speed", "", "a speed such as 1.1"),
  ]);
  const model = valuesOf("voice model", [
    matching("voice", /./, "voice F1 (its name)", "voice"),
    matching("language", /./, "language tr (its code)", "language"),
    matching("model", /^[^@]+@[^@]+$/, "owner/name@commit"),
  ]);
  if (voice || model) {
    const { state, ...spoken } = voice ?? {};
    const [repo, revision] = String(model?.model ?? "").split("@");
    look.voice = {
      // A voice someone names is one they want to hear.
      enabled: state !== "off",
      ...spoken,
      ...(model
        ? {
            model: { repo, revision, voice: model.voice ?? null, language: model.language ?? null },
          }
        : spoken.id !== undefined
          ? { model: null }
          : {}),
    };
  }

  const captions = valuesOf("captions", [
    oneOf("none", ["none"]),
    oneOf("narration", ["narration"]),
    oneOf("step", ["steps"]),
    oneOf("list", ["list"]),
    oneOf("size", CAPTION_SIZES, "size"),
    oneOf("place", CAPTION_PLACES),
  ]);
  if (captions) {
    const { none, narration, step, list, ...placed } = captions;
    const shown = { narration, step, list };
    // A line that names only a size or a place hides nothing.
    const some = Object.values(shown).some((s) => s !== undefined);
    const says = none !== undefined || some;
    const captionsLine = headers.get("captions");
    if (captionsLine && none !== undefined && some)
      errors.push({
        path: at(captionsLine.at.line, captionsLine.at.column),
        message: "captions: none hides them all, so it stands alone (a size or a place may follow)",
      });
    look.captions = {
      ...(says
        ? Object.fromEntries(Object.entries(shown).map(([k, v]) => [k, v !== undefined]))
        : {}),
      ...placed,
    };
  }

  const music = valuesOf("music", [
    STATE,
    oneOf("mood", MUSIC_MOODS),
    amount("seed", "", "take 3 (any whole number)", "take"),
    amount("volumeDb", "db", "a level such as -12 dB"),
  ]);
  if (music) {
    const { state, ...played } = music;
    look.music = { enabled: state !== "off", ...played };
  }

  const logo = headers.get("logo");
  if (logo && isNone(logo.value)) look.logo = null;
  else if (logo) {
    const file = "a file such as logo.svg";
    const values = valuesOf("logo", [
      matching("light", LOGO_FILE, `light and ${file}`, "light"),
      matching("dark", LOGO_FILE, `dark and ${file}`, "dark"),
      matching("light", LOGO_FILE, file),
      matching("dark", LOGO_FILE, "a second file for the dark mode"),
      oneOf("corner", LOGO_CORNERS),
      oneOf("show", LOGO_SHOWS, "show"),
      oneOf("align", LOGO_ALIGNS, "align"),
    ]);
    // A logo is replaced whole: one project's dark file never shows beside another's light one.
    look.logo = { light: null, dark: null, corner: null, show: null, align: null, ...values };
  }
  const mark = valuesOf("mark", [STATE]);
  if (mark) look.mark = mark.state === "on";
  if (headers.has("page link")) look.explainerUrl = text("page link");

  const start = headers.get("start card");
  const end = headers.get("end card");
  const time = valuesOf("start time", [amount("seconds", "s", "seconds such as 4 s")]);
  if (start || end)
    look.cards = {
      ...(start && {
        title: isNone(start.value)
          ? null
          : {
              title: text("start card"),
              description: text("start text"),
              seconds: time?.seconds ?? null,
            },
      }),
      ...(end && {
        end: isNone(end.value)
          ? null
          : {
              headline: text("end card"),
              link: text("end link"),
              where: text("end where"),
              credit: text("end credit"),
            },
      }),
    };

  return { look, errors };
};

type SceneLine = Extract<Statement, { readonly type: "scene" }>;

/** Each scene's title line, by the id the storyboard gave it. Steps before the first title make a scene that has none. */
export const titleLines = (
  statements: readonly Statement[],
  storyboard: Pick<Storyboard, "scenes">,
): ReadonlyMap<string, SceneLine> => {
  const titled = statements.filter((s) => s.type === "scene");
  const untitled = storyboard.scenes.length - titled.length;
  return new Map(
    titled.flatMap((line, i) => {
      const id = storyboard.scenes[i + untitled]?.id;
      return id === undefined ? [] : [[id, line] as const];
    }),
  );
};

/** The scenes' cameras, from the options on their title lines, by the ids the storyboard gave them. */
const readCameras = (
  statements: readonly Statement[],
  storyboard: Storyboard,
  places: Places,
): Record<string, unknown> | undefined => {
  const cameras = [...titleLines(statements, storyboard)].flatMap(([id, s]) => {
    const camera = cameraOf(option(s.options, "zoom"), option(s.options, "move"));
    if (!camera) return [];
    places.set(`camera.${id}`, s.at);
    return [[id, camera] as const];
  });
  return cameras.length > 0 ? Object.fromEntries(cameras) : undefined;
};

/**
 * What a block's header and its scenes' title lines say of the look and
 * sound; undefined when they say nothing. The config's own schema checks
 * it, so its limits are the config's.
 */
export const readLook = (
  statements: readonly Statement[],
  storyboard: Storyboard | undefined,
): Validated<Look | undefined> => {
  const errors: ValidationError[] = [];
  const headers = new Map<HeaderKey, Header>();
  const places: Places = new Map();
  const lineError = (line: Line, message: string) =>
    errors.push({ path: at(line.line, line.column), message });
  for (const s of statements) {
    if (s.type !== "look") continue;
    if (headers.has(s.key)) lineError(s.at, `${s.key}: is given twice`);
    else if (s.value === "") lineError(s.at, `${s.key}: needs something after it`);
    else {
      headers.set(s.key, s);
      places.set(WRITES[s.key], s.at);
    }
  }
  for (const [key, header] of headers) {
    const needed = NEEDS[key];
    if (needed && !headers.has(needed)) lineError(header.at, `${key}: needs a ${needed}: line too`);
  }
  const read = readHeader(headers);
  errors.push(...read.errors);
  const camera = storyboard && readCameras(statements, storyboard, places);
  if (errors.length > 0) return fail(errors);
  if (headers.size === 0 && !camera) return ok(undefined);
  const look = { ...read.look, ...(camera ? { camera } : {}) };
  const config = parseConfig(merged({}, look));
  if (config.ok) return ok(look as Look);
  const located = locate(config.errors, places, "look", headers.values().next().value?.at);
  // The config's names are not the header's, so the line's own word goes first.
  const keys = new Map([...headers.values()].map((h) => [at(h.at.line, h.at.column), h.key]));
  return fail(
    located.map((e) => {
      const key = keys.get(e.path);
      return key ? { ...e, message: `${key}: ${e.message}` } : e;
    }),
  );
};
