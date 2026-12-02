import { CAPTION_LINE_CHARS, type Format } from "../../schema/stage.ts";
import { NARRATION_LINES } from "../overlays/regions.ts";

/** The most characters one narration cue may show in a format: as many lines as the band holds. */
export const maxCueChars = (format: Format): number => CAPTION_LINE_CHARS[format] * NARRATION_LINES;

/** Where a line may break, from the best place to the worst: sentences, clauses, words. */
const BREAKS = [/(?<=[.!?])\s+/, /(?<=[,;:])\s+/, /\s+/] as const;

/**
 * Splits a narration line into cues that each fit the format's narration
 * band: between sentences where it can, else between clauses, else between
 * words. Pieces are packed into a cue while they fit. Only a single word
 * longer than a cue can make one too long.
 */
export const splitCues = (say: string, format: Format): string[] =>
  split(say.trim().replace(/\s+/g, " "), 0, maxCueChars(format));

const split = (text: string, level: number, max: number): string[] => {
  const pattern = BREAKS[level];
  if (text.length <= max || pattern === undefined) return [text];
  const pieces = text.split(pattern).flatMap((piece) => split(piece, level + 1, max));
  return pack(pieces, max);
};

const pack = (pieces: readonly string[], max: number): string[] => {
  const cues: string[] = [];
  for (const piece of pieces) {
    const last = cues.at(-1);
    if (last !== undefined && last.length + 1 + piece.length <= max)
      cues[cues.length - 1] = `${last} ${piece}`;
    else cues.push(piece);
  }
  return cues;
};
