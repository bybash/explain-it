import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { ConfigSchema, MUSIC_MOODS } from "../schema/config.ts";
import { FORMATS } from "../schema/stage.ts";
import { VOICE_IDS } from "../schema/voices.ts";

/** The parts of a video's look the user is asked about before its render (4.7). */
export const LOOK_KEYS = [
  "format",
  "palette",
  "font",
  "logo",
  "voice",
  "music",
  "titleCard",
  "endCard",
] as const;
export type LookKey = (typeof LOOK_KEYS)[number];

/** One question about the look, with the choices to offer and the one suggested. */
export type LookQuestion = {
  readonly key: LookKey;
  readonly question: string;
  readonly choices: readonly string[];
  readonly suggestion: string;
};

type Raw = Readonly<Record<string, unknown>>;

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
      readonly path: readonly string[];
      readonly ask: (title: string) => Omit<LookQuestion, "key">;
    }
  >
> = {
  format: {
    path: ["output", "format"],
    ask: () => ({
      question: "Landscape (16:9), or vertical (9:16) for YouTube Shorts and phone feeds?",
      choices: [...FORMATS],
      suggestion: defaults.output.format,
    }),
  },
  palette: {
    path: ["theme", "palette"],
    ask: () => ({
      question: "Which colour palette?",
      choices: Object.keys(PALETTES),
      suggestion: String(defaults.theme.palette),
    }),
  },
  font: {
    path: ["font"],
    ask: () => ({
      question: "Which font?",
      choices: FONTS.map((f) => f.id),
      suggestion: defaults.font,
    }),
  },
  logo: {
    path: ["logo"],
    ask: () => ({
      question: "A logo in a corner of the video? Give the path of an image file, or none?",
      choices: ["none", "an image file (its path)"],
      suggestion: "none",
    }),
  },
  voice: {
    path: ["voice"],
    ask: () => ({
      question:
        "Which voice reads the narration (a = American, b = British; f = female, m = male), or no voice?",
      choices: [...VOICE_IDS, "no voice"],
      suggestion: defaults.voice.id,
    }),
  },
  music: {
    path: ["music"],
    ask: () => ({
      question: "Which music under the voice, or none?",
      choices: [...MUSIC_MOODS, "no music"],
      suggestion: defaults.music.mood,
    }),
  },
  titleCard: {
    path: ["cards", "title"],
    ask: (title) => ({
      question: "Open with a title card naming the video?",
      choices: [`yes: "${title}"`, "yes, with another title", "no"],
      suggestion: `yes: "${title}"`,
    }),
  },
  endCard: {
    path: ["cards", "end"],
    ask: () => ({
      question: "Close with an end card: a headline and a link, also drawn as a QR code?",
      choices: ["yes, with a link", "yes, without a link", "no"],
      suggestion: "no",
    }),
  },
};

/** The questions about the look that config.json does not answer yet, in the order to ask them. */
export const lookQuestions = (
  raw: Raw,
  { title }: { readonly title: string },
): readonly LookQuestion[] =>
  LOOK_KEYS.filter((key) => at(raw, ...QUESTIONS[key].path) === undefined).map((key) => ({
    key,
    ...QUESTIONS[key].ask(title),
  }));
