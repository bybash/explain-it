import { readFile } from "node:fs/promises";
import { join } from "node:path";
import subsetFont from "subset-font";
import { PICTURE_FONT } from "../engine/picture/draw.ts";
import { type FontFile, fontFor } from "../engine/theme/fonts.ts";
import { orThrow } from "../schema/errors.ts";
import { FONTS } from "./page.ts";

/** The characters a font file draws of these, by its CSS `unicode-range`. */
export const drawnBy = ({ unicodeRange }: FontFile, characters: string): string => {
  const ranges = unicodeRange.split(",").map((range) => {
    const [from = "", to = from] = range.trim().replace(/^U\+/i, "").split("-");
    return [Number.parseInt(from, 16), Number.parseInt(to, 16)] as const;
  });
  return [...characters]
    .filter((character) => {
      const point = character.codePointAt(0) ?? 0;
      return ranges.some(([from, to]) => point >= from && point <= to);
    })
    .join("");
};

/**
 * The `@font-face` rules of a picture (decision 112): an image loads nothing
 * from outside, so it carries its font, cut down to the characters it writes.
 * A character no bundled file has is left to the reader's own fonts.
 */
export const pictureFont = async (font: string, characters: string): Promise<string> => {
  const { files } = orThrow(fontFor(font), "font");
  const rules = await Promise.all(
    files.map(async (file) => {
      const wanted = drawnBy(file, characters);
      if (!wanted) return "";
      const cut = await subsetFont(await readFile(join(FONTS, file.file)), wanted, {
        targetFormat: "woff2",
        // The box for a missing letter: without it, a letter the reader's computer lacks shows as nothing.
        notdefOutline: true,
      });
      return `@font-face{font-family:${PICTURE_FONT};font-weight:${file.weight};unicode-range:${file.unicodeRange};src:url(data:font/woff2;base64,${cut.toString("base64")}) format("woff2")}`;
    }),
  );
  return rules.join("");
};
