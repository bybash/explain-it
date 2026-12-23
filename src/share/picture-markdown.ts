import { PICTURE_FILES } from "../schema/render.ts";
import type { Format } from "../schema/stage.ts";
import { escapeHtml } from "./html.ts";

/** How wide a vertical picture shows, in pixels: as wide as a page, it would be two screens tall. */
const VERTICAL_WIDTH = 400;

const DARK = "(prefers-color-scheme: dark)";
const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * The Markdown to paste on GitHub (decision 113), with the pictures beside
 * the file it goes in: the clip in the reader's theme, or a still when they
 * turned motion off. A rule for that inside the SVG does not reach it as an
 * image, so the page picks the file.
 */
export const pictureMarkdown = ({
  title,
  format,
  explainerUrl,
}: {
  readonly title: string;
  readonly format: Format;
  /** Where the interactive page is, which a click on the picture opens. */
  readonly explainerUrl?: string | undefined;
}): string => {
  const source = (media: string, file: string) => `  <source media="${media}" srcset="${file}">`;
  // A blank line would end the block, and what follows would be read as Markdown.
  const name = escapeHtml(title.replace(/\s+/g, " ").trim());
  const width = format === "vertical" ? ` width="${VERTICAL_WIDTH}"` : "";
  return [
    ...(explainerUrl ? [`<a href="${escapeHtml(explainerUrl)}">`] : []),
    "<picture>",
    source(`${REDUCED} and ${DARK}`, PICTURE_FILES.darkStill),
    source(REDUCED, PICTURE_FILES.lightStill),
    source(DARK, PICTURE_FILES.dark),
    `  <img alt="${name}, an animated explainer" src="${PICTURE_FILES.light}"${width}>`,
    "</picture>",
    ...(explainerUrl ? ["</a>"] : []),
    "",
  ].join("\n");
};
