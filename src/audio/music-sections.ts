import type { MoodSpec } from "./music-moods.ts";

/** How full a section is: what plays in it over the pad or the drone (decision 058). */
export const FULLNESSES = ["intro", "light", "full", "break"] as const;
export type Fullness = (typeof FULLNESSES)[number];

/** A stretch of the music that plays one progression and one pattern, at one fullness. */
export type MusicSection = {
  /** The bar it starts on, and the same in seconds. */
  readonly bar: number;
  readonly start: number;
  /** Which of the mood's progressions, and which of its patterns. */
  readonly progression: number;
  readonly pattern: number;
  readonly fullness: Fullness;
};

/** Which of the pattern's steps each fullness plays, and on which beats the pulse plays (none: no pulse). */
export const FULLNESS_STEPS: Readonly<
  Record<Fullness, { readonly every: number; readonly pulseEvery?: number }>
> = {
  intro: { every: 2 },
  light: { every: 1, pulseEvery: 2 },
  full: { every: 1, pulseEvery: 1 },
  break: { every: 4 },
};

/**
 * Where the sections start, in bars, among the `bars` heard: on the bar
 * nearest each time in `near` (the scenes' starts; seconds), or from the
 * start without them. A stretch longer than `longest` bars is cut into
 * even parts, none longer, so a long scene moves on too and no part is a
 * leftover bar.
 */
export const sectionStarts = (
  near: readonly number[] | undefined,
  { bar, longest, bars }: { readonly bar: number; readonly longest: number; readonly bars: number },
): number[] => {
  const marks = [...new Set([0, ...(near ?? []).map((t) => Math.round(t / bar))])]
    .filter((b) => b >= 0 && b < bars)
    .sort((a, b) => a - b);
  return marks.flatMap((mark, i) => {
    const span = (marks[i + 1] ?? bars) - mark;
    const parts = Math.ceil(span / longest);
    return Array.from({ length: parts }, (_, k) => mark + Math.round((k * span) / parts));
  });
};

/** A choice among `count` that is not `not`, when there is another to choose. */
const another = (random: () => number, count: number, not: number | undefined): number => {
  if (not === undefined || count < 2) return Math.floor(random() * count);
  return (not + 1 + Math.floor(random() * (count - 1))) % count;
};

/** Between the intro and the end: full twice as often as light or a break. */
const MIDDLE: readonly Fullness[] = ["light", "full", "full", "break"];

/**
 * How full section `i` of `count` is: one alone is full; with more, the
 * first is the intro and the last full. Between them light, full or a
 * break, but no break right after the intro, where the story starts, nor
 * two running.
 */
const fullnessAt = (
  random: () => number,
  i: number,
  count: number,
  before: Fullness | undefined,
): Fullness => {
  if (count === 1 || i === count - 1) return "full";
  if (i === 0) return "intro";
  const choices = i === 1 || before === "break" ? MIDDLE.filter((f) => f !== "break") : MIDDLE;
  return choices[Math.floor(random() * choices.length)] ?? "full";
};

/** The sections from their starting bars: each with a progression and a pattern unlike the section before's. */
export const arrange = (
  random: () => number,
  bars: readonly number[],
  spec: MoodSpec,
): MusicSection[] => {
  const sections: MusicSection[] = [];
  for (const [i, bar] of bars.entries()) {
    const before = sections.at(-1);
    sections.push({
      bar,
      start: bar * spec.bar,
      progression: another(random, spec.progressions.length, before?.progression),
      pattern: another(random, spec.arpeggio.patterns.length, before?.pattern),
      fullness: fullnessAt(random, i, bars.length, before?.fullness),
    });
  }
  return sections;
};
