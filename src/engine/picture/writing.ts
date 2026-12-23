import { escapeHtml } from "../../share/html.ts";

/** Characters no XML file may hold, not even escaped: one would stop the whole picture from showing. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: these are what it removes.
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu;

const allowed = (text: string): string => text.replace(NOT_XML, "");

/** A text or an attribute's value, safe inside the picture: it can only ever be read as text. */
export const escaped = (text: string): string => escapeHtml(allowed(text));

/** Writes the picture's texts, and remembers their characters, to cut the font down to them. */
export type Writer = {
  readonly write: (text: string) => string;
  readonly characters: () => string;
};

export const newWriter = (): Writer => {
  const characters = new Set<string>();
  return {
    write: (text) => {
      for (const character of allowed(text)) characters.add(character);
      return escaped(text);
    },
    characters: () => [...characters].sort().join(""),
  };
};
