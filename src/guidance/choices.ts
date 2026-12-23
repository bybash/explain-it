import { DEFAULT_CONFIG } from "../schema/config.ts";
import type { Sound, Speaker } from "../schema/defaults.ts";
import { SOUNDS, SPEAKER_NAMES, SPEAKERS } from "../schema/defaults.ts";
import { asObject, merged } from "../schema/merge-patch.ts";
import { MAKES, type Make } from "../schema/render.ts";
import { VOICE_IDS, type VoiceId } from "../schema/voices.ts";

type Raw = Readonly<Record<string, unknown>>;

/** What the user has said of an explainer, in their request or their defaults. */
export type Said = {
  readonly make?: Make | undefined;
  readonly sound?: Sound | undefined;
  readonly voice?: Speaker | undefined;
};

/** One question to put to the user, with its choices, the suggestion first. */
export type Choice = {
  readonly ask: keyof Said;
  readonly question: string;
  /** Each choice: the value to pass on, and how to say it. */
  readonly choices: readonly { readonly value: string; readonly label: string }[];
};

/** How each thing to make is said, in the questions and in Settings. */
export const MAKE_LABELS: Readonly<Record<Make, string>> = {
  page: "An interactive page, the quickest",
  video: "A video, with the interactive page and a GIF",
};

const MAKE: Choice = {
  ask: "make",
  question: "What should I make?",
  choices: MAKES.map((value) => ({ value, label: MAKE_LABELS[value] })),
};

/** How each sound is said, in the questions and in Settings. */
export const SOUND_LABELS: Readonly<Record<Sound, string>> = {
  "voice and music": "A voice, with music under it",
  voice: "A voice alone",
  silent: "Silent, with captions",
};

const VOICE: Choice = {
  ask: "voice",
  question: "Which voice?",
  choices: SPEAKER_NAMES.map((name) => ({ value: name, label: name })),
};

/** The page carries no music, so only a video is asked about it. */
const soundChoice = (make: Make | undefined): Choice => ({
  ask: "sound",
  question: "With sound?",
  choices: SOUNDS.filter((sound) => make !== "page" || sound !== "voice and music").map(
    (value) => ({ value, label: SOUND_LABELS[value] }),
  ),
});

/** The voice settings of a config as written, without the schema's defaults. */
const voiceIn = (raw: Raw) => asObject(raw.voice) ?? {};

/**
 * The sound and voice of the user's default look, for a project whose own
 * config says nothing of a voice: one made before they set their defaults.
 */
export const soundFrom = (look: Raw, raw: Raw): Record<string, unknown> | undefined => {
  if (raw.voice !== undefined || look.voice === undefined) return undefined;
  // What the project says of its own music stays, such as a mood; whether it plays comes from the look.
  return {
    voice: look.voice,
    ...(look.music !== undefined ? { music: merged(look.music, raw.music ?? {}) } : {}),
  };
};

/** Whether a config turns the voice on without saying who speaks. */
const speakerOpen = (raw: Raw): boolean => {
  const { enabled, id, model } = voiceIn(raw);
  return enabled === true && id === undefined && model === undefined;
};

/** Whether the parts `decided` in a look settle its voice: not when it only says that there is one. */
export const voiceSettled = (decided: readonly string[] | undefined, raw: Raw): boolean =>
  decided?.includes("voice") === true && !speakerOpen(raw);

/**
 * The questions still open, three at most: none the user answered in their
 * request or their defaults (`said`), nor any the config answers as written
 * (`raw`), or that `decided` says was settled before.
 */
export const openChoices = (
  said: Said,
  { raw = {}, decided = false }: { readonly raw?: Raw; readonly decided?: boolean } = {},
): readonly Choice[] => {
  const written = voiceIn(raw);
  const named = written.id !== undefined || written.model !== undefined;
  const off = written.enabled === false;
  const soundKnown =
    said.sound !== undefined ||
    said.voice !== undefined ||
    decided ||
    named ||
    written.enabled !== undefined;
  const silent = said.sound === "silent" || (said.sound === undefined && !said.voice && off);
  // Turning the sound back on where it was off leaves nobody to speak yet.
  const voiceKnown = said.voice !== undefined || silent || named || (decided && !off);
  return [
    ...(said.make ? [] : [MAKE]),
    ...(soundKnown ? [] : [soundChoice(said.make)]),
    ...(voiceKnown ? [] : [VOICE]),
  ];
};

/** The Kokoro voice a name in words or an id means. */
const voiceId = (speaker: Speaker): VoiceId =>
  speaker in SPEAKERS ? SPEAKERS[speaker as keyof typeof SPEAKERS] : (speaker as VoiceId);

/**
 * The sound and voice said, as a change to config.json; undefined when
 * nothing was said. Naming a voice turns the sound on, and takes the place
 * of an installed voice model. "A voice" for a page says nothing of music,
 * which the page never offered, so a later video still has it.
 */
export const soundConfig = ({ make, sound, voice }: Said): Record<string, unknown> | undefined => {
  if (sound === "silent") return { voice: { enabled: false }, music: { enabled: false } };
  if (sound === undefined && voice === undefined) return undefined;
  return {
    voice: { enabled: true, ...(voice ? { id: voiceId(voice), model: null } : {}) },
    ...(sound && !(make === "page" && sound === "voice")
      ? { music: { enabled: sound === "voice and music" } }
      : {}),
  };
};

/** A voice as people say it, or its id when it is none of the four. */
const speakerWords = (id: VoiceId): Speaker =>
  SPEAKER_NAMES.find((name) => SPEAKERS[name] === id) ?? id;

/** What is being made, in a few words, for the agent to say in passing. */
export const makingWords = (
  make: Make,
  config: {
    readonly voice: { readonly enabled: boolean; readonly id: VoiceId; readonly model?: unknown };
    readonly music: { readonly enabled: boolean };
  },
): string => {
  const voice = config.voice.enabled
    ? `voice: ${config.voice.model ? "a voice you installed" : speakerWords(config.voice.id)}`
    : "no voice";
  const music = make === "video" ? [config.music.enabled ? "music" : "no music"] : [];
  return [make === "page" ? "an interactive page" : "a video", voice, ...music].join(", ");
};

/**
 * The sound and the voice a look settles, in the words of the questions:
 * null where it leaves them open, `decided` saying the voice was settled
 * without a word of it in the config. A voice the user installed is "installed".
 */
export const soundOf = (
  look: Raw,
  decided = false,
): { readonly sound: Sound | null; readonly voice: Speaker | "installed" | null } => {
  const { enabled, id, model } = voiceIn(look);
  if (enabled === false) return { sound: "silent", voice: null };
  if (look.voice === undefined && !decided) return { sound: null, voice: null };
  const sound = asObject(look.music)?.enabled === false ? "voice" : "voice and music";
  if (model) return { sound, voice: "installed" };
  if (speakerOpen(look)) return { sound, voice: null };
  const known = VOICE_IDS.find((voice) => voice === (id ?? DEFAULT_CONFIG.voice.id));
  return { sound, voice: known ? speakerWords(known) : null };
};

/** The questions as a numbered list, for an agent whose client has no question tool. */
export const choicesInWords = (choices: readonly Choice[]): string =>
  choices
    .map(
      ({ ask, question, choices: offered }, i) =>
        `${i + 1}. ${question} (\`${ask}\`) ${offered.map(({ value, label }) => (value === label ? `"${value}"` : `${label}: "${value}"`)).join("; ")}.`,
    )
    .join("\n");
