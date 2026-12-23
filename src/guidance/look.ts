import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { ConfigSchema, MUSIC_MOODS, THEME_MODES } from "../schema/config.ts";
import { LOOK_KEYS, type LookKey } from "../schema/look.ts";
import { FOLLOWS, FORMATS } from "../schema/stage.ts";
import { VOICE_IDS } from "../schema/voices.ts";

/** One question about the look, with the choices to offer and the one suggested. */
export type LookQuestion = {
  readonly key: LookKey;
  readonly question: string;
  readonly choices: readonly string[];
  readonly suggestion: string;
};

type Raw = Readonly<Record<string, unknown>>;

/** The answers to whether the camera follows the beats in a landscape video (decision 087). */
export const ZOOM = { on: "zoom to each step", off: "each scene whole" } as const;

/** The answers that leave out the voice or the music. */
export const NO_VOICE = "no voice";
export const NO_MUSIC = "no music";

/** The value at a path in config.json as written, without the defaults its schema fills in. */
const at = (raw: Raw, ...path: readonly string[]): unknown =>
  path.reduce<unknown>(
    (value, key) => (value !== null && typeof value === "object" ? (value as Raw)[key] : undefined),
    raw,
  );

const defaults = ConfigSchema.parse({});

/**
 * What to ask, and where config.json holds the answer: a part is decided
 * once config.json has it, whoever wrote it (the user in the Style gate, the
 * agent's `set_style`, or the default look a new project starts from).
 */
const QUESTIONS: Readonly<
  Record<
    LookKey,
    {
      /** Where config.json holds the answer: decided once any of these is set. */
      readonly paths: readonly (readonly string[])[];
      readonly ask: (title: string) => Omit<LookQuestion, "key">;
      /** Whether config.json makes the question moot, so it is not asked. */
      readonly skip?: (raw: Raw) => boolean;
    }
  >
> = {
  format: {
    paths: [["output", "format"]],
    ask: () => ({
      question: "Landscape (16:9), or vertical (9:16) for YouTube Shorts and phone feeds?",
      choices: [...FORMATS],
      suggestion: defaults.output.format,
    }),
  },
  follow: {
    paths: [["follow"]],
    ask: () => ({
      question:
        "Zoom in on each step as it plays (a vertical video always does), or show each scene whole?",
      choices: [ZOOM.on, ZOOM.off],
      suggestion: ZOOM.on,
    }),
    // A vertical video always follows the beats, so there is nothing to ask (decision 087).
    skip: (raw) => {
      const format = FORMATS.find((f) => f === at(raw, "output", "format"));
      return format !== undefined && FOLLOWS[format];
    },
  },
  palette: {
    paths: [["theme", "palette"]],
    ask: () => ({
      question: "Which colour palette?",
      choices: Object.keys(PALETTES),
      suggestion: String(defaults.theme.palette),
    }),
  },
  mode: {
    paths: [["theme", "mode"]],
    ask: () => ({
      question: "Light, dark, or both (a video of each)?",
      choices: [...THEME_MODES],
      suggestion: defaults.theme.mode,
    }),
  },
  font: {
    paths: [["font"]],
    ask: () => ({
      question: "Which font?",
      choices: FONTS.map((f) => f.id),
      suggestion: defaults.font,
    }),
  },
  logo: {
    paths: [["logo"]],
    ask: () => ({
      question: "A logo in a corner of the video? Give the path of an image file, or none?",
      choices: ["none", "an image file (its path)"],
      suggestion: "none",
    }),
  },
  voice: {
    paths: [
      ["voice", "id"],
      ["voice", "enabled"],
      ["voice", "model"],
    ],
    ask: () => ({
      question:
        "Which voice reads the narration (a = American, b = British; f = female, m = male), or no voice?",
      choices: [...VOICE_IDS, NO_VOICE],
      suggestion: defaults.voice.id,
    }),
  },
  music: {
    paths: [
      ["music", "mood"],
      ["music", "enabled"],
    ],
    ask: () => ({
      question: "Which music under the voice, or none?",
      choices: [...MUSIC_MOODS, NO_MUSIC],
      suggestion: defaults.music.mood,
    }),
  },
  titleCard: {
    paths: [["cards", "title"]],
    ask: (title) => ({
      question: "Open with a title card naming the video?",
      choices: [`yes: "${title}"`, "yes, with another title", "no"],
      suggestion: `yes: "${title}"`,
    }),
  },
  endCard: {
    paths: [["cards", "end"]],
    ask: () => ({
      question: "Close with an end card: a headline and a link, also drawn as a QR code?",
      choices: ["yes, with a link", "yes, without a link", "no"],
      suggestion: "no",
    }),
  },
};

/**
 * The questions about the look still open, in the order to ask them: none
 * that config.json answers (as written, not the defaults its schema fills
 * in), none it makes moot (`skip`), nor any in `decided`, the parts the user settled without a setting
 * to show for it ("no logo") in the default look the project started from.
 */
export const lookQuestions = (
  raw: Raw,
  { title, decided = [] }: { readonly title: string; readonly decided?: readonly LookKey[] },
): readonly LookQuestion[] =>
  LOOK_KEYS.filter(
    (key) =>
      !decided.includes(key) &&
      QUESTIONS[key].paths.every((path) => at(raw, ...path) === undefined) &&
      !QUESTIONS[key].skip?.(raw),
  ).map((key) => ({ key, ...QUESTIONS[key].ask(title) }));

/** The parts of the look config.json answers, as written. */
export const lookAnswered = (raw: Raw): readonly LookKey[] =>
  LOOK_KEYS.filter((key) => QUESTIONS[key].paths.some((path) => at(raw, ...path) !== undefined));

/**
 * What of a project's config.json a default look keeps (decision 079): all
 * of it but what is that one video's own, its title card, its scenes'
 * cameras and its page's address, and the schema key a file in the projects
 * folder would misread.
 */
export const lookToKeep = (raw: Raw): Record<string, unknown> => {
  const { $schema: _schema, camera: _camera, explainerUrl: _page, cards, ...kept } = raw;
  const { title: _title, ...otherCards } = (cards ?? {}) as Raw;
  return Object.keys(otherCards).length > 0 ? { ...kept, cards: otherCards } : kept;
};
