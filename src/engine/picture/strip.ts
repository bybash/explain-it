import { MADE_WITH } from "../../schema/config.ts";
import { drawLogo } from "../brand/logo.ts";
import { logoPicture } from "./logo.ts";
import { round } from "./markup.ts";
import type { Writer } from "./writing.ts";

/** The strip under the clip, in the stage's pixels: how high it is, and its words' and logo's size and place. */
export const STRIP = { height: 104, left: 48, words: 32, weight: 500, logo: 58, gap: 14 } as const;
/** Where the logo's letters stand, as a share of its height: the words stand on the same line. */
const LOGO_BASELINE = 116 / 154;

/** The theme's colours the strip is drawn in. */
export type StripColours = {
  readonly surface: string;
  readonly text: string;
  readonly muted: string;
};

/**
 * The strip under the clip with the made-with mark (decision 112). It is
 * always there: the `mark` setting is about the video and the interactive
 * page. Under the clip and not over it, it never covers a caption.
 */
export const stripPicture = (
  stage: { readonly width: number; readonly height: number },
  colours: StripColours,
  writer: Writer,
  widthOf: (words: string, size: number, weight: number) => number,
): string => {
  const { height, left, words, weight, logo, gap } = STRIP;
  const top = stage.height + (height - logo) / 2;
  const drawn = drawLogo();
  const [, , across = 1, up = 1] = (drawn.getAttribute("viewBox") ?? "").split(" ").map(Number);
  const x = left + widthOf(MADE_WITH.words, words, weight) + gap;
  const box = { x, y: top, width: (logo * across) / up, height: logo };
  return [
    `<rect y="${stage.height}" width="${stage.width}" height="${height}" fill="${colours.surface}"/>`,
    `<path d="M0 ${stage.height + 1}H${stage.width}" stroke="${colours.text}" stroke-opacity=".14" stroke-width="2"/>`,
    `<text x="${left}" y="${round(top + logo * LOGO_BASELINE)}" font-size="${words}" font-weight="${weight}" fill="${colours.muted}">${writer.write(MADE_WITH.words)}</text>`,
    logoPicture(drawn, box, colours.text),
  ].join("");
};
