import { isStory, storyNode } from "./story.ts";

type Code = { readonly lang?: string | null | undefined; readonly value: string };

/** The plugin for Sätteri, which Astro and Starlight read Markdown with since Astro 7: an `explain-it` block plays. */
export const satteriExplainIt = {
  name: "explain-it",
  code: (node: Code) => (isStory(node.lang) ? storyNode(node.value) : undefined),
};
