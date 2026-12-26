import { PROMPT_TEXTS } from "./prompt-texts.ts";

/**
 * The prompts in `prompts/`, by name: Markdown, with `{{place}}` for what each
 * call fills in (SPEC, LLM). They are bundled into `prompt-texts.ts` by
 * `npm run prompts`, so the calls need no file system and run in a Worker.
 */
export type PromptName = keyof typeof PROMPT_TEXTS;

const read = (name: PromptName): string => PROMPT_TEXTS[name];

/**
 * A prompt with its places filled. A place with no value is a bug, not
 * something to send: it throws, naming the place.
 */
export const prompt = (name: PromptName, values: Readonly<Record<string, string>>): string =>
  read(name)
    .replace(/\{\{(\w+)\}\}/g, (_, place: string) => {
      const value = values[place];
      if (value === undefined)
        throw new Error(`the prompt "${name}" has no value for {{${place}}}`);
      return value;
    })
    .trim();

/** What reads as the start of a context file's tag, spaces and hidden characters in it aside. */
const CONTEXT_TAG = new RegExp(
  `<(?=${["/?", ..."context_file"].map((c) => `[\\s\\p{Default_Ignorable_Code_Point}]*${c}`).join("")})`,
  "giu",
);

/**
 * A context file as a prompt's message holds it: between tags its own text
 * cannot close, so nothing in it reads as another part of the message, such
 * as the user's request (decision 125).
 */
export const contextPart = ({ name, text }: { readonly name: string; readonly text: string }) =>
  `<context_file name=${JSON.stringify(name)}>\n${text.replace(CONTEXT_TAG, "&lt;")}\n</context_file>`;

/** The parts of a prompt's message (context files, the files to work on, what to do), each set apart. */
export const promptParts = (parts: readonly string[]): string => parts.join("\n\n---\n\n");
