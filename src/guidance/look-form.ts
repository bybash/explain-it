import type { Validated, ValidationError } from "../schema/errors.ts";
import type { LookKey } from "../schema/look.ts";
import { fail, ok } from "../schema/result.ts";
import { type LookQuestion, NO_MUSIC, NO_VOICE, ZOOM } from "./look.ts";

/** The cards' yes or no, beside the fields that take their words; and keeping the look. */
const YES_NO = ["yes", "no"] as const;

/** The picker's fields beyond one per question: the words of the cards, and keeping the look. */
const FIELDS = {
  titleCardText: "titleCardText",
  endCardHeadline: "endCardHeadline",
  endCardLink: "endCardLink",
  saveAsDefault: "saveAsDefault",
} as const;

/** The settings and the logo the picker's answers come to, for `set_style`. */
export type LookStyle = {
  readonly config: Record<string, unknown>;
  readonly logo?: { readonly light: { readonly path: string } };
  /** Keep this look as the default for new projects. */
  readonly saveAsDefault?: true;
};

type Answers = Readonly<Record<string, unknown>>;

const text = (answers: Answers, key: string): string => {
  const value = answers[key];
  return typeof value === "string" ? value.trim() : "";
};

/**
 * The picker's answers as a style change: each answer checked against its
 * question's choices, what the user said no to left out ("no voice" turns
 * the voice off). The settings are checked again when they are saved.
 */
export const lookAnswers = (
  questions: readonly LookQuestion[],
  answers: Answers,
): Validated<LookStyle> => {
  const asked = new Map(questions.map((q) => [q.key, q]));
  const errors: ValidationError[] = [];
  const config: Record<string, unknown> = {};
  const parts: Record<string, Record<string, unknown>> = {};
  const merge = (key: string, value: Record<string, unknown>) => {
    parts[key] = { ...parts[key], ...value };
    config[key] = parts[key];
  };
  const picked = (key: LookKey, choices?: readonly string[]): string | undefined => {
    const value = text(answers, key);
    if (!value) return undefined;
    if (!(choices ?? asked.get(key)?.choices ?? []).includes(value)) {
      errors.push({ path: key, message: `"${value}" is not one of the choices` });
      return undefined;
    }
    return value;
  };

  const format = picked("format");
  if (format) merge("output", { format });
  const follow = picked("follow");
  if (follow) config.follow = follow === ZOOM.on;
  const palette = picked("palette");
  if (palette) merge("theme", { palette });
  const mode = picked("mode");
  if (mode) merge("theme", { mode });
  const font = picked("font");
  if (font) config.font = font;
  const voice = picked("voice");
  if (voice) config.voice = voice === NO_VOICE ? { enabled: false } : { enabled: true, id: voice };
  const music = picked("music");
  if (music)
    config.music = music === NO_MUSIC ? { enabled: false } : { enabled: true, mood: music };
  if (asked.has("titleCard") && picked("titleCard", YES_NO) === "yes") {
    const title = text(answers, FIELDS.titleCardText);
    if (title) merge("cards", { title: { title } });
    else errors.push({ path: FIELDS.titleCardText, message: "a title card needs its title" });
  }
  if (asked.has("endCard") && picked("endCard", YES_NO) === "yes") {
    const headline = text(answers, FIELDS.endCardHeadline);
    const link = text(answers, FIELDS.endCardLink);
    if (headline) merge("cards", { end: { headline, ...(link ? { link } : {}) } });
    else errors.push({ path: FIELDS.endCardHeadline, message: "an end card needs its headline" });
  }
  const logo = asked.has("logo") ? text(answers, "logo") : "";
  const keep = text(answers, FIELDS.saveAsDefault) === "yes";
  if (errors.length > 0) return fail(errors);
  return ok({
    config,
    ...(logo ? { logo: { light: { path: logo } } } : {}),
    ...(keep ? { saveAsDefault: true as const } : {}),
  });
};
