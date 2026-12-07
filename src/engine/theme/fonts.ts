import type { Validated } from "../../schema/errors.ts";
import { fail, ok } from "../../schema/result.ts";

/**
 * One font file, relative to `assets/fonts/`, the weights it covers ("100 900"
 * when variable), and the characters it draws, as a CSS `unicode-range`.
 */
export type FontFile = {
  readonly file: string;
  readonly weight: string;
  readonly unicodeRange: string;
};

/**
 * The subsets each font ships, with Fontsource's ranges for them: Latin, and
 * Latin Extended for languages such as Turkish (ğ, ş, İ) and Polish, which
 * 9.1's voices speak. The browser takes each character from the file whose
 * range has it.
 */
const SUBSETS = {
  latin:
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext":
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
} as const;

/** A font's file for each subset, as Fontsource names them: `<id>-<subset>-<weight>-normal.woff2`. */
const subsetFiles = (id: string, weight: string, named: string): FontFile[] =>
  Object.entries(SUBSETS).map(([subset, unicodeRange]) => ({
    file: `${id}/${id}-${subset}-${named}-normal.woff2`,
    weight,
    unicodeRange,
  }));

export type BundledFont = {
  readonly id: string;
  /** The CSS font family name. */
  readonly family: string;
  readonly files: readonly FontFile[];
};

const variable = (id: string, family: string): BundledFont => ({
  id,
  family,
  files: subsetFiles(id, "100 900", "wght"),
});

/**
 * The fonts that ship with explAIn-it: their Latin and Latin Extended subsets in woff2, each under the
 * SIL Open Font License, with its licence next to it in `assets/fonts/<id>/`.
 * Bundled rather than fetched, so a render never depends on the network.
 */
export const FONTS: readonly BundledFont[] = [
  variable("inter", "Inter"),
  {
    id: "barlow",
    family: "Barlow",
    files: [400, 500, 600, 700].flatMap((weight) =>
      subsetFiles("barlow", String(weight), String(weight)),
    ),
  },
  variable("dm-sans", "DM Sans"),
  variable("ibm-plex-sans", "IBM Plex Sans"),
  variable("manrope", "Manrope"),
  variable("nunito-sans", "Nunito Sans"),
  variable("plus-jakarta-sans", "Plus Jakarta Sans"),
  variable("space-grotesk", "Space Grotesk"),
];

/** Looks up a bundled font by the id in `config.font`. Uploaded fonts are on the ROADMAP's Later list. */
export const fontFor = (id: string): Validated<BundledFont> => {
  const font = FONTS.find((f) => f.id === id);
  if (font) return ok(font);
  return fail([
    {
      path: "font",
      message: `unknown font "${id}"; bundled fonts are ${FONTS.map((f) => f.id).join(", ")}`,
    },
  ]);
};
