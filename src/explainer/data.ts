import type { InjectedProject } from "../engine/page/render.ts";

/**
 * What the interactive page is written with (decision 060): the project's
 * files as the render page gets them, the theme it opens in, and the font's
 * files as data URLs, so the page needs nothing else.
 */
export type ExplainerData = InjectedProject & {
  readonly fonts: Readonly<Record<string, string>>;
};

/** The id of the script element that carries the data, as JSON. */
export const EXPLAINER_DATA_ID = "explainer-project";
