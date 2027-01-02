import { isStory, storyHtml } from "./story.ts";

type Token = { readonly info: string; readonly content: string };
type Rule = (tokens: Token[], index: number, ...rest: never[]) => string;
type MarkdownIt = { readonly renderer: { readonly rules: { fence?: Rule | undefined } } };

/**
 * The markdown-it plugin, for VitePress, the VS Code preview and any other tool that takes one: an
 * `explain-it` block plays. Add it after a tool's own plugins, so it is asked before them.
 */
export const markdownItExplainIt = (md: MarkdownIt): void => {
  const { rules } = md.renderer;
  const others = rules.fence;
  rules.fence = (tokens, index, ...rest) => {
    const token = tokens[index];
    if (token && isStory(token.info)) return storyHtml(token.content);
    return others?.(tokens, index, ...rest) ?? "";
  };
};
