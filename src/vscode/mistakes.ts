import { titledStory } from "../light/story-file.ts";

/** A mistake where an editor underlines it, counted from zero: from its column to its line's end. */
export type Mistake = {
  readonly line: number;
  readonly from: number;
  readonly to: number;
  readonly message: string;
};

/** What is wrong with a story's text; nothing when it reads, one with no step yet too. */
export const mistakesIn = async (text: string): Promise<Mistake[]> => {
  const read = await titledStory(text);
  if (read.ok) return [];
  const lines = text.split(/\r?\n/);
  return read.errors.map(({ path, message }) => {
    const [, line = "1", column = "1"] = /^line (\d+), column (\d+)$/.exec(path) ?? [];
    const n = Math.min(Number(line), lines.length) - 1;
    const end = (lines[n] ?? "").trimEnd().length;
    const from = Math.min(Number(column) - 1, end);
    // One with no place of its own says what it is about.
    return {
      line: n,
      from,
      to: end,
      message: path.startsWith("line ") ? message : `${path}: ${message}`,
    };
  });
};
