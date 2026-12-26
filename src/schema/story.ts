import { z } from "zod";
import { SchemaKeySchema } from "./common.ts";
import type { Format } from "./stage.ts";

/**
 * The shapes a story can take (SPEC, MCP: Guidance): the guide offers
 * them to an agent, and a project's brief names the one it follows.
 */
export const STORY_SHAPES = [
  {
    id: "problem",
    label: "Problem, how it works, outcome",
    beats:
      "the first beat names the problem the flow solves, the middle beats walk through the flow, and the last shows what the user has at the end",
    suits: "most flows",
  },
  {
    id: "before-after",
    label: "Before and after",
    beats:
      "the first beats show how it worked before and what was wrong with it, then what changed, and the last shows what is better now",
    suits: "a change, a pull request or a migration",
  },
  {
    id: "failure",
    label: "The happy path, then what goes wrong",
    beats:
      "the first beats show the flow working, then where it can fail and how it recovers, and the last shows that the user is safe either way",
    suits: "retries, errors and edge cases",
  },
  {
    id: "zoom",
    label: "The whole system, then one part",
    beats:
      "the first scene shows the whole system at a glance, then a second scene looks closely at the one part the video is about",
    suits: "a part that only makes sense in its place",
  },
] as const;

export type StoryShape = (typeof STORY_SHAPES)[number]["id"];
export const STORY_SHAPE_IDS = STORY_SHAPES.map((s) => s.id) as [StoryShape, ...StoryShape[]];

/**
 * How long the hook may take, by format: the first beat makes the viewer want
 * the rest within this. A vertical video is scrolled past sooner (decision 068).
 */
export const HOOK_SECONDS: Readonly<Record<Format, number>> = { landscape: 5, vertical: 4 };
/**
 * How long a video is best kept, in seconds, by format: long enough to
 * explain, short enough to be watched. A vertical video is shown as a
 * YouTube Short only up to `shortsLimit` (decision 068).
 */
export const TARGET_SECONDS: Readonly<
  Record<Format, { readonly min: number; readonly max: number; readonly shortsLimit?: number }>
> = {
  landscape: { min: 45, max: 90 },
  vertical: { min: 30, max: 60, shortsLimit: 180 },
};
/** No video is drafted shorter or longer than this, in any format or style (decision 123). */
export const LENGTH_LIMITS = { min: 30, max: 180 } as const;

/**
 * How the narration is told (decision 124): the voice, and the length that
 * suits it, in one choice. `hint` is for the person who picks one, `rules`
 * for whoever writes the lines, `line` the same step told in each style, and
 * `sentences` the most a line may have before it does more than one thing.
 */
export const NARRATION_STYLES = [
  {
    id: "simple",
    label: "Simple",
    hint: "Everyday words, for anyone",
    rules:
      'Words a twelve-year-old uses every day, so nobody needs a dictionary, and one short sentence a line. Where the picture shows a hard name, say it once and say in a few easy words what it is. No idioms, no formal words: "use", not "utilise"; "start", not "initiate".',
    line: "First, the app looks in the cache, a small store of answers it already has.",
    seconds: { min: 45, max: 90 },
    sentences: 2,
  },
  {
    id: "story",
    label: "Story",
    hint: "An analogy that carries a complex flow, told at length",
    rules:
      "Carry the flow with one analogy from everyday life, set up in the first lines and kept to the end, so a hard idea feels familiar. Each line tells its part of the analogy and says which real part and step it stands for; never the analogy alone. Take your time: more beats and fuller lines than usual, something at stake, and a last line that comes back to where the story began. Every fact about the flow stays true.",
    line: "A good waiter remembers the last order. In the same way, before the long walk to the database, the app asks its cache: have we served this already?",
    seconds: { min: 90, max: 180 },
    sentences: 3,
  },
  {
    id: "detailed",
    label: "Detailed",
    hint: "Every step and its reason, in a natural voice",
    rules:
      "Leave no step out, and give each its reason or its effect, in full, natural sentences, like a colleague walking someone through it. No analogy, no characters and no drama. Split a step in two beats where there is something to explain, rather than make a line longer. Give only reasons that follow from what you were given.",
    line: "The app looks in the cache first, because an answer kept there saves a slower trip to the database.",
    seconds: { min: 75, max: 150 },
    sentences: 2,
  },
  {
    id: "technical",
    label: "Technical",
    hint: "Direct and short, for people who know the terms",
    rules:
      "Direct and succinct: what happens, in what order, and what stops it, in as few words as say it, mostly 5 to 12 a line. Exact terms, not explained. No greetings and no filler: keep only the links that carry order or cause (then, if, so). Leave out reasons that are not part of the flow. Never make up a protocol, a status or a number.",
    line: "The app checks the cache: a hit returns, a miss queries the database.",
    seconds: { min: 30, max: 60 },
    sentences: 2,
  },
] as const;

export type NarrationStyle = (typeof NARRATION_STYLES)[number]["id"];
export const NARRATION_STYLE_IDS = NARRATION_STYLES.map((s) => s.id) as [
  NarrationStyle,
  ...NarrationStyle[],
];
/** The style an id names; nothing for Auto, or for text that names none. */
export const narrationStyle = (id: string | undefined) => NARRATION_STYLES.find((s) => s.id === id);
/** A style's length as it is said: "30 to 60 seconds". */
export const styleLength = ({ seconds }: (typeof NARRATION_STYLES)[number]) =>
  `${seconds.min} to ${seconds.max} seconds`;

export const MAX_AUDIENCE = 80;
export const MAX_TAKEAWAY = 140;
export const MAX_HOOK = 140;
export const MAX_NOTES = 2000;
export const MAX_HOUSE_RULES = 4000;

/** A line of the brief: words, not blank. */
const line = (max: number, what: string) =>
  z.string().trim().min(1).max(max).optional().describe(what);

/**
 * A project's story brief (`brief.json`), agreed before the beats are
 * written: every field is optional, so a brief can hold only notes.
 */
export const BriefSchema = z
  .strictObject({
    $schema: SchemaKeySchema,
    version: z.literal(1),
    audience: line(MAX_AUDIENCE, 'Who the video is for, such as "new backend developers".'),
    takeaway: line(MAX_TAKEAWAY, "The one thing the viewer should remember, in a sentence."),
    shape: z.enum(STORY_SHAPE_IDS).optional().describe("The shape the story takes."),
    narration: z
      .enum(NARRATION_STYLE_IDS)
      .optional()
      .describe("How the narration is told, and how long it runs; left out, as suits the viewers."),
    hook: line(MAX_HOOK, "What the first beat says to make the viewer want the rest."),
    notes: line(
      MAX_NOTES,
      "This project's own notes and rules for the story: what to stress, what to leave out.",
    ),
  })
  .describe("The story a project's script tells: who it is for, what to remember, its shape.");

export type Brief = z.output<typeof BriefSchema>;

/**
 * The house rules (`house-rules.md` in the projects folder): free text that
 * every project's story follows, such as "no jargon".
 */
export const HouseRulesSchema = z.string().max(MAX_HOUSE_RULES);
