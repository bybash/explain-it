import { createHash } from "node:crypto";
import { isStory, storyHtml } from "../markdown/story.ts";
import { PLAYER_TAG } from "../player/files.ts";

type Token = { readonly info: string; readonly content: string };
type Rule = (tokens: Token[], index: number, ...rest: never[]) => string;
export type MarkdownIt = { readonly renderer: { readonly rules: { fence?: Rule | undefined } } };

/**
 * An id that changes when a story does. VS Code's Markdown preview patches its page in place, and keeps
 * an element whose id it knows; a player that is already drawn would show the old story.
 */
const idOf = (tokens: readonly Token[], index: number): string => {
  const story = tokens[index]?.content ?? "";
  const same = tokens.slice(0, index).filter((t) => isStory(t.info) && t.content === story).length;
  return `story-${createHash("sha256").update(story).digest("hex").slice(0, 12)}-${same}`;
};

/** An `explain-it` block plays in VS Code's own Markdown preview; the other blocks are its own. */
export const playsInPreview = <T extends MarkdownIt>(md: T): T => {
  const { rules } = md.renderer;
  const others = rules.fence;
  rules.fence = (tokens, index, ...rest) => {
    const token = tokens[index];
    if (!token || !isStory(token.info)) return others?.(tokens, index, ...rest) ?? "";
    return storyHtml(token.content).replace(
      `<${PLAYER_TAG}`,
      `<${PLAYER_TAG} id="${idOf(tokens, index)}"`,
    );
  };
  return md;
};
