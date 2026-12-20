import type { ValidationError } from "../schema/errors.ts";
import type { Statement } from "./statements.ts";
import { at, isNumber, NUMBER } from "./syntax.ts";

/** A line of a block's header, such as `music: calm, take 3`. */
export type Header = Extract<Statement, { readonly type: "look" }>;
type Word = { readonly text: string; readonly column: number };

const WORD = new RegExp(`${NUMBER}\\s+(?:dB|s)\\b|[^\\s,]+`, "gi");
/** The words of a line's value, parted by commas or spaces; a number keeps its unit. */
export const wordsOf = ({ at: line, value }: Header): Word[] => {
  const start = line.column + line.text.length - value.length;
  return [...value.matchAll(WORD)].map((m) => ({
    text: m[0],
    column: start + m.index,
  }));
};

/** One thing a line's words can say: by itself (`vertical`), or after its name (`take 3`). */
export type Slot = {
  readonly name: string;
  readonly after?: string;
  readonly hint: string;
  readonly read: (word: string) => string | number | undefined;
};

export const oneOf = (name: string, values: readonly string[], after?: string): Slot => ({
  name,
  ...(after ? { after } : {}),
  hint: `${after ? `${after} ` : ""}${values.join(", ")}`,
  read: (word) => values.find((v) => v.toLowerCase() === word.toLowerCase()),
});
export const matching = (name: string, pattern: RegExp, hint: string, after?: string): Slot => ({
  name,
  ...(after ? { after } : {}),
  hint,
  read: (word) => (pattern.test(word) ? word : undefined),
});
export const amount = (name: string, unit: string, hint: string, after?: string): Slot => ({
  name,
  ...(after ? { after } : {}),
  hint,
  read: (word) => {
    const number = unit && word.toLowerCase().endsWith(unit) ? word.slice(0, -unit.length) : word;
    return isNumber(number.trim()) && (unit === "" || number !== word) ? Number(number) : undefined;
  },
});
export type Values = Readonly<Record<string, string | number | undefined>>;

/** Puts each word of a line in its slot; a word no slot takes, or a slot's second word, is an error naming them all. */
export const fill = (
  header: Header,
  slots: readonly Slot[],
): { readonly values: Values; readonly errors: readonly ValidationError[] } => {
  const values: Record<string, string | number | undefined> = {};
  const errors: ValidationError[] = [];
  const words = wordsOf(header);
  const problem = (word: Word, message: string) =>
    errors.push({ path: at(header.at.line, word.column), message });
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as Word;
    const named = slots.find((s) => s.after === word.text.toLowerCase());
    if (named) {
      const next = words[++i];
      const value = next && named.read(next.text);
      if (next === undefined || value === undefined)
        problem(next ?? word, `"${(next ?? word).text}": use ${named.hint}`);
      else if (values[named.name] !== undefined) problem(word, `"${word.text}" is given twice`);
      else values[named.name] = value;
      continue;
    }
    const slot = slots.find(
      (s) => !s.after && values[s.name] === undefined && s.read(word.text) !== undefined,
    );
    if (slot) values[slot.name] = slot.read(word.text);
    else
      problem(
        word,
        `"${word.text}" does not fit ${header.key}: use ${slots.map((s) => s.hint).join("; or ")}`,
      );
  }
  return { values, errors };
};
