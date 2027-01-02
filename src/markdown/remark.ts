import { isStory, storyNode } from "./story.ts";

type Node = {
  readonly type: string;
  readonly lang?: string | null | undefined;
  readonly value?: string;
};
type Parent = { readonly children: unknown[] };

const hasChildren = (node: unknown): node is Parent =>
  typeof node === "object" && node !== null && Array.isArray((node as Partial<Parent>).children);

/** Every `explain-it` block under `parent`, in a list or a quote too, made into a player. */
const replaceStories = (parent: Parent): void => {
  for (const [i, child] of parent.children.entries()) {
    const { type, lang, value } = child as Node;
    if (type === "code" && isStory(lang)) parent.children[i] = storyNode(value ?? "");
    else if (hasChildren(child)) replaceStories(child);
  }
};

/** The remark plugin, for Docusaurus and any other tool that takes one: an `explain-it` block plays. */
export const remarkExplainIt = () => (tree: unknown) => {
  if (hasChildren(tree)) replaceStories(tree);
};
