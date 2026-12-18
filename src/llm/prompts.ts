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

/** The parts of a prompt's message (context files, the files to work on, what to do), each set apart. */
export const promptParts = (parts: readonly string[]): string => parts.join("\n\n---\n\n");
