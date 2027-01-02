import { readFile, stat } from "node:fs/promises";
import { parseExplain } from "../explain/parse.ts";
import type { Config } from "../schema/config.ts";
import type { Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import { type BlockProject, blockProject } from "../share/block.ts";
import { MAX_BLOCK_BYTES } from "../share/link.ts";

/** What a file on disk holds, read as the player reads it. */
export type StoryFile = { readonly text: string; readonly story: BlockProject };

const TOO_LARGE = { path: "file", message: `larger than ${MAX_BLOCK_BYTES / 1024} KB` };

/** A file's text, or why it cannot be taken: not there, or past the size a link may open to. */
export const readText = async (file: string): Promise<Validated<string>> => {
  try {
    if ((await stat(file)).size > MAX_BLOCK_BYTES) return fail([TOO_LARGE]);
    return ok(await readFile(file, "utf8"));
  } catch {
    return fail([{ path: "file", message: "cannot be read" }]);
  }
};

/** A file as a story to play, or its mistakes by line and column. */
export const readStory = async (file: string): Promise<Validated<StoryFile>> => {
  const text = await readText(file);
  if (!text.ok) return text;
  const story = await blockProject(text.value);
  return story.ok ? ok({ text: text.value, story: story.value }) : story;
};

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** What a file holds, in a few words: its parts, scenes and steps. */
export const summary = async (text: string): Promise<Validated<string>> => {
  const read = parseExplain(text);
  if (!read.ok) return read;
  const { graph, storyboard } = read.value;
  const parts = count(graph.nodes.length, "part");
  if (!storyboard) return ok(`${parts}; no scene yet, so nothing to play`);
  // Laid out too, as the player will: a file that passes here opens there.
  const story = await blockProject(text);
  if (!story.ok) return story;
  const { scenes } = storyboard;
  const steps = scenes.reduce((sum, scene) => sum + scene.beats.length, 0);
  return ok(`${parts}, ${count(scenes.length, "scene")}, ${count(steps, "step")}`);
};

/** A story given as text: its title and what it holds, or its mistakes; `toPlay` when one with no step is a mistake too. */
export const titledStory = async (
  text: string,
  { toPlay = false }: { readonly toPlay?: boolean } = {},
): Promise<Validated<{ readonly title: string; readonly holds: string }>> => {
  if (Buffer.byteLength(text) > MAX_BLOCK_BYTES) return fail([TOO_LARGE]);
  const holds = await summary(text);
  if (!holds.ok) return holds;
  const story = await blockProject(text);
  if (!story.ok) return toPlay ? story : ok({ title: "", holds: holds.value });
  return ok({ title: story.value.graph.title, holds: holds.value });
};

/** What of a look a page with only the player in it cannot show: another font's files, a logo's. */
export const lookNotes = (config: Config, defaultFont: string): string[] => [
  ...(config.font === defaultFont
    ? []
    : [`the font ${config.font} is not in the page, so it shows in ${defaultFont}`]),
  ...[...new Set([config.logo?.light, config.logo?.dark])]
    .filter((name) => name !== undefined)
    .map((name) => `the logo ${name} is not in the page`),
];
