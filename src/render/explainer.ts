import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fontFor } from "../engine/theme/fonts.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { orThrow } from "../schema/errors.ts";
import {
  EXPLAINER_DATA_ID,
  EXPLAINER_LIMITS,
  type ExplainerData,
  VOICE_PREFIX,
} from "../schema/explainer.ts";
import type { ProjectFiles } from "./load.ts";
import { type ExplainerPage, FONTS, VITE_TAGS } from "./page.ts";

/**
 * The data the page is written with: the project, the theme it opens in, its
 * font's files, and the voice when there is one (decision 061), left out past
 * `EXPLAINER_LIMITS.voiceBytes`.
 */
export const explainerData = async (
  project: ProjectFiles,
  mode: ThemeMode,
  voice?: Buffer,
): Promise<ExplainerData> => {
  const font = orThrow(fontFor(project.config.font), "font");
  const files = await Promise.all(
    font.files.map(async ({ file }) => {
      const bytes = await readFile(join(FONTS, file));
      return [file, `data:font/woff2;base64,${bytes.toString("base64")}`] as const;
    }),
  );
  const carried = voice && voice.length <= EXPLAINER_LIMITS.voiceBytes;
  return {
    ...project,
    mode,
    fonts: Object.fromEntries(files),
    ...(carried ? { voice: `${VOICE_PREFIX}${voice.toString("base64")}` } : {}),
  };
};

/**
 * The interactive page as one HTML file (decision 060): the built page with
 * its script and stylesheet inlined and the project in it as JSON, so it
 * opens from a file, offline, and fetches nothing. Without `data`, the page
 * waits for its project from the host that shows it (decision 062).
 */
export const explainerHtml = (page: ExplainerPage, data?: ExplainerData): string => {
  const slot = `<script type="application/json" id="${EXPLAINER_DATA_ID}"></script>`;
  const parts = page.html.split(slot);
  if (parts.length !== 2) throw new Error("the interactive page has no place for the project");
  const [head = "", tail = ""] = parts;
  // Functions as replacements: a `$` in the script or the data must stay as it is.
  const inlined = (html: string) =>
    html
      .replace(VITE_TAGS.script, () => `<script type="module">${inScript(page.script)}</script>`)
      .replace(VITE_TAGS.stylesheet, () => `<style>${inStyle(page.style)}</style>`);
  return `${inlined(head)}<script type="application/json" id="${EXPLAINER_DATA_ID}">${data ? inJson(data) : ""}</script>${inlined(tail)}`;
};

/** A built page as one HTML file, its script and stylesheet inlined: the look picker (4.8). */
export const inlinedPage = (page: ExplainerPage): string =>
  page.html
    .replace(VITE_TAGS.script, () => `<script type="module">${inScript(page.script)}</script>`)
    .replace(VITE_TAGS.stylesheet, () => `<style>${inStyle(page.style)}</style>`);

/** The project a written interactive page carries, as its JSON; undefined when it has none. */
export const dataInPage = (html: string): unknown => {
  const open = `<script type="application/json" id="${EXPLAINER_DATA_ID}">`;
  const start = html.indexOf(open);
  if (start < 0) return undefined;
  const end = html.indexOf("</script>", start);
  const text = html.slice(start + open.length, end).trim();
  return text ? JSON.parse(text) : undefined;
};

/**
 * JSON that can sit inside a script element: no `<` can end it early, and
 * the JSON reads the same, since `<` is `<`.
 */
const inJson = (data: unknown): string => JSON.stringify(data).replaceAll("<", "\\u003c");

/** Script text that cannot end its element early: `<\/script` reads as `</script` in JavaScript. */
const inScript = (script: string): string => script.replace(/<\/(script)/gi, "<\\/$1");

/** A stylesheet that cannot end its element early: `<\/style` is the same in CSS. */
const inStyle = (style: string): string => style.replace(/<\/(style)/gi, "<\\/$1");
