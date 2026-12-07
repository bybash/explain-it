import type { BundledFont } from "./fonts.ts";
import type { Theme } from "./theme.ts";

/** Sets a theme's tokens and the font family on `root`, usually `document.documentElement`. */
export const applyTheme = (root: HTMLElement, theme: Theme, font: BundledFont): void => {
  for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(name, value);
  root.style.setProperty("--font", JSON.stringify(font.family));
  root.dataset.mode = theme.mode;
};

/** Where a font's files are: the URL of `assets/fonts/`, or each file as a data URL (decision 060). */
export type FontFiles = URL | Readonly<Record<string, string>>;

/**
 * Loads every file of a bundled font from `files` and waits for them. Text
 * is measured when the scene is drawn, so this must finish first, or labels
 * are fitted to the fallback font.
 */
export const loadFont = async (font: BundledFont, files: FontFiles): Promise<void> => {
  const faces = font.files.map(({ file, weight, unicodeRange }) => {
    const src = files instanceof URL ? new URL(file, files).href : files[file];
    if (src === undefined) throw new Error(`no file for the font ${font.family}: ${file}`);
    return faceOf(font.family, src, weight, unicodeRange);
  });
  await Promise.all(faces.map((face) => face.load()));
};

/** The bytes of a base64 data URL. */
const bytesOf = (url: string): Uint8Array<ArrayBuffer> => {
  const text = atob(url.slice(url.indexOf(",") + 1));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
};

/** Each font face made, by family, weight and file: a page that draws again loads it once. */
const FACES = new Map<string, FontFace>();

const faceOf = (family: string, src: string, weight: string, unicodeRange: string): FontFace => {
  const key = `${family}|${weight}|${unicodeRange}|${src}`;
  const made = FACES.get(key);
  if (made) return made;
  // A data URL's bytes are read here, not fetched, so a page whose policy allows no font source
  // (an MCP App, decision 062) still has its font.
  const face = new FontFace(
    family,
    src.startsWith("data:") ? bytesOf(src) : `url(${src}) format("woff2")`,
    { weight, unicodeRange },
  );
  document.fonts.add(face);
  FACES.set(key, face);
  return face;
};
