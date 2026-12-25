import { CALLOUT_READING, READING_SPEED } from "../../schema/checks.ts";
import { type Config, DEFAULT_CONFIG, PACE_TIMINGS, type Pace } from "../../schema/config.ts";
import type { ACTION_TYPES, Action, Beat } from "../../schema/storyboard.ts";
import { EDGE_TIMING } from "../edges/flow.ts";
import { NODE_TIMING } from "../iso/tweens.ts";

/** How long each action takes at default speed, in seconds (SPEC, Timing). */
export const ACTION_DURATIONS: Readonly<Record<(typeof ACTION_TYPES)[number], number>> = {
  appear: NODE_TIMING.appear,
  // A flow draws its edge in, then sends the pulse along it.
  flow: EDGE_TIMING.draw + EDGE_TIMING.send,
  highlight: NODE_TIMING.highlight,
  callout: 0.8,
  dim: NODE_TIMING.dim,
  badge: 0.4,
};

/** Narration estimated before the voice exists (SPEC, Timing). */
export const WORDS_PER_SECOND = 2.5;
/** How fast a caption or an unspoken line can be read: the reading-speed check's limit for captions read alone. */
export const CAPTION_CHARS_PER_SECOND = READING_SPEED.step;
/** Seconds into a beat before its narration and actions start. */
export const LEAD_IN = 0.3;

/** Seconds to a tenth, as lengths are said to the user and the agent. */
export const tenth = (seconds: number): number => Math.round(seconds * 10) / 10;

/**
 * How a beat's narration line is timed: spoken (measured, or estimated
 * until the voice exists), read on screen when the voice is off, or unseen
 * when neither the voice nor the narration captions carry it.
 */
export type NarrationMode = "spoken" | "read" | "unseen";

export const narrationMode = (config: Pick<Config, "voice" | "captions">): NarrationMode =>
  config.voice.enabled ? "spoken" : config.captions.narration ? "read" : "unseen";

/** How many words a text has: runs of anything but space. */
const words = (text: string): number => text.split(/\s+/).filter((word) => word !== "").length;

/** Seconds a narration line takes to say, estimated from its words. */
export const estimateNarration = (say: string): number => words(say) / WORDS_PER_SECOND;

/** Seconds it takes to read a line on screen. */
export const readingTime = (text: string): number => text.length / CAPTION_CHARS_PER_SECOND;

/** What a callout card says: what its reading time is counted from. */
export type CalloutWords = { readonly title?: string | undefined; readonly text: string };

/** Seconds a callout card needs on screen to be read: its title and text in words, plus a moment to find it (decision 086). */
export const calloutReadingTime = (callout: CalloutWords): number =>
  words(`${callout.title ?? ""} ${callout.text}`) / (CALLOUT_READING.wordsPerMinute / 60) +
  CALLOUT_READING.extra;

/** When things happen within one beat, in seconds from its start. */
export type BeatTiming = {
  readonly duration: number;
  /** Missing for a beat without narration. */
  readonly narration?: { readonly at: number; readonly length: number };
  /** One per action, in the beat's order. */
  readonly actions: readonly { readonly at: number; readonly duration: number }[];
};

/**
 * A beat's actions in groups that start at the same moment (decision 121):
 * an action marked `together` joins the one before it, and any other starts
 * a group of its own, as a beat's first does, marked or not.
 */
export const startingTogether = (
  actions: readonly Action[],
): readonly (readonly [Action, ...Action[]])[] => {
  const groups: [Action, ...Action[]][] = [];
  for (const action of actions) {
    const group = groups.at(-1);
    if (group && "together" in action && action.together) group.push(action);
    else groups.push([action]);
  }
  return groups;
};

export type BeatTimingOptions = {
  /** The config's default when not given. */
  readonly pace?: Pace;
  /** How the narration is timed; the config's default when not given. */
  readonly mode?: NarrationMode;
  /** The measured length of the beat's spoken line, when it has been generated. */
  readonly narration?: number;
};

/**
 * Times one beat. Its narration and actions start after a lead-in; it lasts
 * until the longer of them ends, plus the pace's pause, and at least the
 * pace's shortest beat, and its step caption's reading time. Actions run
 * in order at their default length, those that start together as long as the
 * longest of them, with any spare time shared out after each. Then a callout
 * that has not been read by the end holds the beat until it has (decision
 * 086). A spoken line uses its measured length, else an estimate from its
 * words; an unspoken one its reading time.
 */
export const beatTiming = (
  beat: Beat,
  {
    pace = DEFAULT_CONFIG.pacing,
    mode = narrationMode(DEFAULT_CONFIG),
    narration,
  }: BeatTimingOptions = {},
): BeatTiming => {
  const { pauseAfter, minBeat } = PACE_TIMINGS[pace];
  const groups = startingTogether(beat.actions).map((group) => {
    const durations = group.map((action) => ACTION_DURATIONS[action.type]);
    return { durations, longest: Math.max(...durations) };
  });
  const busy = groups.reduce((sum, { longest }) => sum + longest, 0);
  const padded = (seconds: number) => LEAD_IN + seconds + pauseAfter;
  const narrationLength =
    beat.say === undefined || mode === "unseen"
      ? undefined
      : mode === "spoken"
        ? (narration ?? estimateNarration(beat.say))
        : readingTime(beat.say);
  // Every beat leaves time to read its step caption, spoken or not (decision 017).
  const duration = Math.max(
    minBeat,
    padded(busy),
    readingTime(beat.caption),
    narrationLength === undefined ? 0 : padded(narrationLength),
  );

  const spare = groups.length === 0 ? 0 : (duration - padded(busy)) / groups.length;
  let start = LEAD_IN;
  const actions = groups.flatMap(({ durations, longest }) => {
    const at = start;
    start += longest + spare;
    return durations.map((d) => ({ at, duration: d }));
  });
  // A callout that needs longer than the beat leaves it holds the beat at its end, the actions where they were.
  const held = Math.max(
    duration,
    ...beat.actions.map((action, i) =>
      action.type === "callout" ? (actions[i]?.at ?? 0) + calloutReadingTime(action) : 0,
    ),
  );
  return {
    duration: held,
    ...(narrationLength === undefined
      ? {}
      : { narration: { at: LEAD_IN, length: narrationLength } }),
    actions,
  };
};
