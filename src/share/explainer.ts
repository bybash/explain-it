import type { BeatPlan, Cue } from "../engine/beats/build.ts";
import type { Config } from "../schema/config.ts";
import type { Storyboard } from "../schema/storyboard.ts";

/**
 * The interactive page's steps and how a reader moves through them
 * (decision 060): pure, so the page only keeps the clock and draws.
 */

/** One stop on the way: a card or a beat, with when it plays. */
export type Step = {
  readonly id: string;
  readonly kind: "card" | "beat";
  /** The scene a beat is in; a card is in none. */
  readonly scene?: string;
  readonly start: number;
  readonly end: number;
};

/** The cards and the beats, in the order they play. */
export const explainerSteps = (plan: Pick<BeatPlan, "cards" | "beats">): Step[] =>
  [
    ...plan.cards.map(({ id, start, end }): Step => ({ id, kind: "card", start, end })),
    ...plan.beats.map(
      ({ id, scene, start, end }): Step => ({
        id,
        kind: "beat",
        scene,
        start,
        end,
      }),
    ),
  ].sort((a, b) => a.start - b.start);

/**
 * The step at `t`: the one playing, or the last one played. A step resting
 * at its end, where the next one starts, is still that step.
 */
export const stepIndex = (steps: readonly Step[], t: number): number => {
  const after = steps.findIndex((step) => step.start >= t);
  if (after === -1) return Math.max(0, steps.length - 1);
  return Math.max(0, after - 1);
};

/**
 * How much of a step has played at `t`, from 0 to 1: its segment in the
 * progress row fills by it as the step plays, as a story's bar does (12.9).
 * A step resting at its end, or past it in a crossfade, is full.
 */
export const stepShare = (step: Step, t: number): number =>
  step.end <= step.start ? 1 : Math.min(1, Math.max(0, (t - step.start) / (step.end - step.start)));

/** Where the clock is, whether it runs, and where it stops. */
export type Playback = { readonly t: number; readonly playing: boolean; readonly until: number };

/** What the reader does, and the clock's tick while the page plays. */
export type Move =
  | { readonly type: "next" }
  | { readonly type: "prev" }
  | { readonly type: "jump"; readonly to: number }
  | { readonly type: "play" }
  | { readonly type: "pause" }
  | { readonly type: "tick"; readonly seconds: number };

type Playing = {
  readonly steps: readonly Step[];
  readonly duration: number;
  /** The reader asked for less motion: each step is shown drawn, not played. */
  readonly reducedMotion: boolean;
};

const rest = (t: number): Playback => ({ t, playing: false, until: t });

/** The page opens on the first step, drawn. */
export const startOf = (steps: readonly Step[]): Playback => rest(steps[0]?.end ?? 0);

/** Plays from `from` to the end of step `to`, or shows it drawn when motion is reduced. */
const playStep = (steps: readonly Step[], from: number, to: number, reduced: boolean) => {
  const end = steps[to]?.end ?? from;
  return reduced ? rest(end) : { t: from, playing: true, until: end };
};

/** Where a move takes the clock. */
export const moved = (state: Playback, move: Move, playing: Playing): Playback => {
  const { steps, duration, reducedMotion } = playing;
  const last = steps.length - 1;
  const endOf = (i: number) => steps[i]?.end ?? 0;
  // A step played on its own counts as played: Next and Prev go on from its end. Playing
  // the whole video, they go on from the step on screen.
  const one = state.playing && state.until < duration;
  const here = stepIndex(steps, one ? state.until : state.t);
  const next = () =>
    here < last ? playStep(steps, endOf(here), here + 1, reducedMotion) : rest(endOf(here));
  switch (move.type) {
    case "next":
      return next();
    case "prev":
      return rest(endOf(Math.max(0, here - 1)));
    case "jump":
      return playStep(steps, move.to > 0 ? endOf(move.to - 1) : 0, move.to, reducedMotion);
    case "play": {
      // With less motion, Play shows one step at a time, as Next does.
      if (reducedMotion) return next();
      // Once the last step has played, Play starts over: what follows it is only the fade out.
      const over = state.t >= Math.min(duration, endOf(last));
      return { t: over ? 0 : state.t, playing: true, until: duration };
    }
    case "pause":
      return { ...state, playing: false };
    case "tick": {
      if (!state.playing) return state;
      // With no card to close it, the video fades to an empty stage; the page rests on the last step, drawn.
      const stop = Math.min(state.until, endOf(last));
      const t = Math.min(state.t + move.seconds, stop);
      return t >= stop ? rest(stop) : { ...state, t };
    }
  }
};

/** A stretch of the video the voice says, in seconds. */
export type VoiceSpan = { readonly from: number; readonly to: number };

/**
 * What the voice says after `move` (decision 061): what the clock plays, or,
 * with less motion, the step a move shows drawn, from where the step before
 * rests. Selecting a step again replays its voice. Back is silent, as are
 * Next and Play once the last reduced-motion step has finished.
 */
export const voiceSpan = (
  before: Playback,
  after: Playback,
  move: Move,
  playing: Playing,
): VoiceSpan | undefined => {
  if (after.playing) return { from: after.t, to: after.until };
  const shown = move.type === "next" || move.type === "jump" || move.type === "play";
  if (!playing.reducedMotion || !shown || (after.t === before.t && move.type !== "jump")) {
    return undefined;
  }
  const here = stepIndex(playing.steps, after.t);
  return { from: playing.steps[here - 1]?.end ?? 0, to: after.t };
};

/**
 * The subtitle at `t`: the line being said, or, between lines and at rest,
 * every line the step has said so far, so a step read without sound reads
 * whole; none for a step with nothing said yet.
 */
export const subtitleAt = (
  cues: readonly Pick<Cue, "beat" | "text" | "start" | "end">[],
  steps: readonly Step[],
  t: number,
): string | undefined => {
  const step = steps[stepIndex(steps, t)];
  if (step?.kind !== "beat") return undefined;
  const said = cues.filter((cue) => cue.beat === step.id && cue.start <= t);
  const saying = said.find((cue) => t < cue.end);
  if (saying) return saying.text;
  return said.length > 0 ? said.map((cue) => cue.text).join(" ") : undefined;
};

/** How long the last subtitle takes to go once its step is over, in seconds: before the card fading in can be read. */
const SUBTITLE_FADE = 0.2;

/**
 * How much of the subtitle shows at `t`, from 1 to 0. It is drawn over the
 * stage, so it makes way for a closing card, which fades in after the last
 * beat and is a step of its own only once it is drawn.
 */
export const subtitleOpacity = (steps: readonly Step[], t: number): number => {
  const here = stepIndex(steps, t);
  const step = steps[here];
  if (step?.kind !== "beat" || steps[here + 1]?.kind !== "card") return 1;
  return Math.min(1, Math.max(0, 1 - (t - step.end) / SUBTITLE_FADE));
};

/** The step a link names, as `#step=3` (counted from 1), when there is one. */
export const stepFromHash = (hash: string, steps: readonly Step[]): number | undefined => {
  const match = /^#step=(\d+)$/.exec(hash);
  if (!match) return undefined;
  const n = Number(match[1]);
  return n >= 1 && n <= steps.length ? n - 1 : undefined;
};

/** A line of the transcript: a step's caption, what is said in it, and its scene's title where one starts. */
export type TranscriptLine = {
  readonly scene?: string;
  readonly caption: string;
  readonly say?: string;
};

/** What a presenter reads beside the step on show (12.3): where it is, what to say, and what comes next. */
export type SpeakerNote = {
  readonly count: string;
  readonly scene?: string;
  readonly caption: string;
  readonly say?: string;
  readonly next?: string;
};

/** The speaker note for step `here`, from the transcript's lines. */
export const speakerNote = (lines: readonly TranscriptLine[], here: number): SpeakerNote => {
  const line = lines[here];
  const scene = lines.slice(0, here + 1).findLast((l) => l.scene !== undefined)?.scene;
  const next = lines[here + 1]?.caption;
  return {
    count: `${here + 1} / ${lines.length}`,
    ...(scene !== undefined ? { scene } : {}),
    caption: line?.caption ?? "",
    ...(line?.say ? { say: line.say } : {}),
    ...(next !== undefined ? { next } : {}),
  };
};

/** What each card says, from the config that draws it. */
const cardCaption = (id: string, cards: Config["cards"]): string => {
  switch (id) {
    case "title":
    case "title-again":
      return cards?.title?.title ?? "Title";
    case "end":
      return cards?.end?.headline ?? "The end";
    default:
      return "Logo";
  }
};

/** The transcript, a line a step, in the steps' order. */
export const transcriptOf = (
  steps: readonly Step[],
  storyboard: Pick<Storyboard, "scenes">,
  cards: Config["cards"],
): TranscriptLine[] => {
  const beats = new Map(
    storyboard.scenes.flatMap((scene) => scene.beats.map((beat) => [beat.id, { scene, beat }])),
  );
  let scene: string | undefined;
  return steps.map((step): TranscriptLine => {
    const found = step.kind === "beat" ? beats.get(step.id) : undefined;
    if (!found) return { caption: cardCaption(step.id, cards) };
    const starts = found.scene.id !== scene;
    scene = found.scene.id;
    return {
      ...(starts ? { scene: found.scene.title } : {}),
      caption: found.beat.caption,
      ...(found.beat.say ? { say: found.beat.say } : {}),
    };
  });
};
