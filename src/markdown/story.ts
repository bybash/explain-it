import { PLAYER_TAG } from "../player/files.ts";
import { VERSION } from "../version.ts";

/** The name after a fence that makes a block a story (decision 133). */
export const STORY_FENCE = "explain-it";

/** Whether a fence's first word names a story. What follows it on the line is for the site's own tools. */
export const isStory = (fence: string | null | undefined): boolean =>
  fence?.trim().split(/\s+/)[0] === STORY_FENCE;

/**
 * How a story reads until the player draws over it, and where it never does: as it was written.
 * On the text, not on the element, whose styles the player would inherit.
 */
const AS_WRITTEN = "white-space: pre-wrap; overflow-wrap: anywhere";

/** What a tree-based tool puts in a code block's place: both remark and Sätteri read `data.h…` (mdast's own way to name an element). */
export const storyNode = (story: string) => ({
  type: "paragraph" as const,
  children: [],
  data: {
    hName: PLAYER_TAG,
    hChildren: [
      {
        type: "element" as const,
        // Not a <pre>: Docusaurus and Starlight dress every one of those as code, which loses its line ends.
        tagName: "div",
        properties: { style: AS_WRITTEN },
        children: [{ type: "text" as const, value: story }],
      },
    ],
  },
});

const ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

/**
 * The same as HTML, for a tool that writes text. Here a <pre>, as Vue folds the lines of anything
 * else, and `v-pre`, so VitePress takes a story's `{{ }}` as words and the element as the page's own.
 */
export const storyHtml = (story: string): string =>
  `<${PLAYER_TAG} v-pre><pre style="${AS_WRITTEN}">${story.replace(/[&<>]/g, (c) => ESCAPES[c] ?? c)}</pre></${PLAYER_TAG}>\n`;

/**
 * The script a site puts on every page, as the attributes of its tag: the loader (decision 141),
 * from a CDN, of this package's version. To serve it yourself, name your own copy's address instead.
 */
export const loaderScript = {
  src: `https://cdn.jsdelivr.net/npm/@openexplain/player@${VERSION}/explain-loader.js`,
  defer: true,
} as const;
