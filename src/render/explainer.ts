import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fontFor } from "../engine/theme/fonts.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { orThrow, parseWith } from "../schema/errors.ts";
import {
  EXPLAINER_DATA_ID,
  EXPLAINER_LIMITS,
  type ExplainerData,
  ExplainerDataSchema,
  VOICE_PREFIX,
} from "../schema/explainer.ts";
import type { ProjectFiles } from "./load.ts";
import { type ExplainerPage, FONTS, VITE_TAGS } from "./page.ts";

/** The variable that names the app "Make your own from this" opens (12.4): a hosted app, say. */
export const APP_URL_VARIABLE = "EXPLAIN_IT_APP_URL";

/**
 * The app address the environment names, checked; none means the page's own
 * default, the local app. A wrong one is a broken environment: read it before
 * the work starts, so a render stops at once rather than at its last file.
 */
export const appAddress = (
  env: Readonly<Record<string, string | undefined>>,
): string | undefined => {
  const named = env[APP_URL_VARIABLE];
  return named
    ? orThrow(parseWith(ExplainerDataSchema.shape.app, named), APP_URL_VARIABLE)
    : undefined;
};

/**
 * The data the page is written with: the project, the theme it opens in, its
 * font's files, the voice when there is one (decision 061), left out past
 * `EXPLAINER_LIMITS.voiceBytes`, and the app its "Make your own" opens.
 */
export const explainerData = async (
  project: ProjectFiles,
  mode: ThemeMode,
  voice?: Buffer,
  app?: string,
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
    ...(app ? { app } : {}),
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
  const inlined = (html: string) => inlinedPage({ ...page, html });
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
