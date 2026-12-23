import { MADE_WITH } from "../../schema/config.ts";
import { drawLogo } from "../brand/logo.ts";
import { logoPicture } from "./logo.ts";
import { round } from "./markup.ts";
import type { Writer } from "./writing.ts";

/** The strip under the clip, in the stage's pixels: how high it is, and its words' and logo's size and place. */
export const STRIP = { height: 104, left: 48, words: 32, weight: 500, logo: 58, gap: 14 } as const;
/** The button at the strip's other end: its height, the room at its ends, its words, and its play sign. */
const BUTTON = { height: 64, pad: 28, words: 30, weight: 600, sign: 22, gap: 14 } as const;
/** Where the logo's letters stand, as a share of its height: the words stand on the same line. */
const LOGO_BASELINE = 116 / 154;
/** How high a capital stands, as a share of the type's size: about the same in every bundled font. */
const CAPITALS = 0.72;

/** The theme's colours the strip is drawn in. */
export type StripColours = {
  readonly surface: string;
  readonly text: string;
  readonly muted: string;
};

/**
 * The strip under the clip with the made-with mark (decision 113). It is
 * always there: the `mark` setting is about the video and the interactive
 * page. Under the clip and not over it, it never covers a caption.
 */
export const stripPicture = (
  stage: { readonly width: number; readonly height: number },
  colours: StripColours,
  writer: Writer,
  widthOf: (words: string, size: number, weight: number) => number,
  button?: string,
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
    button === undefined ? "" : buttonPicture(button, stage, colours, writer, widthOf),
  ].join("");
};

/**
 * The button that says what a click opens. It is only drawn: an image is one
 * link as a whole, which the Markdown around it makes.
 */
const buttonPicture = (
  label: string,
  stage: { readonly width: number; readonly height: number },
  colours: StripColours,
  writer: Writer,
  widthOf: (words: string, size: number, weight: number) => number,
): string => {
  const { height, pad, words, weight, sign, gap } = BUTTON;
  const width = pad + sign + gap + widthOf(label, words, weight) + pad;
  const x = stage.width - STRIP.left - width;
  const middle = stage.height + STRIP.height / 2;
  const left = x + pad;
  return [
    `<rect x="${round(x)}" y="${middle - height / 2}" width="${round(width)}" height="${height}" rx="${height / 2}" fill="${colours.text}"/>`,
    `<path d="M${round(left)} ${middle - sign / 2}l${sign} ${sign / 2}l${-sign} ${sign / 2}z" fill="${colours.surface}"/>`,
    `<text x="${round(left + sign + gap)}" y="${round(middle + (words * CAPITALS) / 2)}" font-size="${words}" font-weight="${weight}" fill="${colours.surface}">${writer.write(label)}</text>`,
  ].join("");
};
