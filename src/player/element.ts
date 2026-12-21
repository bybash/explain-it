/// <reference types="vite/client" />
// The player as a package (12.1, decision 103): any page loads one script
// and shows an `explain` block, or a project, in an element of its own. The
// element draws in a shadow root, so the page's styles and the player's never
// meet, and several players on one page keep their own look and keys.

import stageStyle from "../engine/stage.css?inline";
import pageStyle from "../explainer/explainer.css?inline";
import pageHtml from "../explainer/explainer.html?raw";
import { mountExplainer, type Place, showFailure } from "../explainer/mount.ts";
import { DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { formatErrors, orThrow, parseWith } from "../schema/errors.ts";
import { type ExplainerData, ExplainerDataSchema } from "../schema/explainer.ts";
import { blockProject } from "../share/block.ts";
import playerStyle from "./player.css?inline";

/**
 * The default font's files, in the script as data URLs, by their names under
 * `assets/fonts/`: a block with no `font:` line needs nothing beside it.
 */
const BUILT_IN_FONTS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../../assets/fonts/inter/*.woff2", {
      query: "?inline",
      import: "default",
      eager: true,
    }),
  ).map(([path, url]) => [path.replace("../../assets/fonts/", ""), url]),
);

/**
 * What the player plays: an `explain` block's text, or a project as the
 * interactive page carries it (its `fonts` may be left out for the default
 * font's, and its `mode` for light).
 */
export type Source = string | (Omit<ExplainerData, "fonts" | "mode"> & Partial<ExplainerData>);

/** The elements that show a player, or are opening one, so one is never drawn twice. */
const HOSTS = new WeakSet<HTMLElement>();
/** The shadow roots the player made, so a try after a failure draws in its own again. */
const SHADOWS = new WeakMap<HTMLElement, ShadowRoot>();

/**
 * Shows `source` in `host`: an element of the page, which the player fills
 * through a shadow root. Resolves once it is ready; a block or project that
 * does not open shows why in the player and rejects, and may be tried again
 * with another. `app` names where "Make your own from this" opens it
 * (12.4); the local app when none is.
 */
export const mount = async (host: HTMLElement, source: Source, app?: string): Promise<void> => {
  if (HOSTS.has(host)) throw new Error("this element already shows an explainer");
  HOSTS.add(host);
  delete host.dataset.error;
  try {
    const place = placeIn(host);
    try {
      await mountExplainer(place, await dataOf(source, app));
    } catch (error) {
      showFailure(place, error);
      throw error;
    }
  } catch (error) {
    HOSTS.delete(host);
    throw error;
  }
};

/** The player's markup and styles in `host`'s shadow root, and where each part of it goes. */
const placeIn = (host: HTMLElement): Place => {
  const shadow = SHADOWS.get(host) ?? host.attachShadow({ mode: "open" });
  SHADOWS.set(host, shadow);
  const style = document.createElement("style");
  style.textContent = [stageStyle, pageStyle, playerStyle].join("\n");
  const page = new DOMParser().parseFromString(pageHtml, "text/html");
  const main = page.querySelector("main.explainer");
  if (!main) throw new Error("the player's markup has no main.explainer");
  const root = document.createElement("div");
  // The page's own classes, which its stylesheets read as the player's: no narration band on the stage.
  root.className = `explain-it ${page.body.className}`;
  root.append(document.importNode(main, true));
  shadow.replaceChildren(style, root);
  return { scope: shadow, theme: root, marks: host, whole: host, page: false };
};

/**
 * A config in the one font the script carries: another, named in a header
 * or a project, shows in it until 15.4 brings the others. One that does not
 * read is left for the player to name.
 */
const inBuiltInFont = (config: unknown): unknown => {
  const read = parseConfig(config);
  if (!read.ok || read.value.font === DEFAULT_CONFIG.font) return config;
  console.warn(
    `explAIn-it: the player has only the default font, so "${read.value.font}" shows as it`,
  );
  return { ...read.value, font: DEFAULT_CONFIG.font };
};

/**
 * The page's data for a source: a block made into a project here, or a
 * project checked as the page checks it. The host's question button
 * (decision 095) is the interactive page's, so a project's `ask` is left out.
 */
const dataOf = async (source: Source, app: string | undefined): Promise<ExplainerData> => {
  const linked = app ? { app } : {};
  if (typeof source !== "string") {
    const { ask: _, fonts, mode, config, ...project } = source;
    return orThrow(
      parseWith(ExplainerDataSchema, {
        ...project,
        config: fonts ? config : inBuiltInFont(config),
        mode: mode ?? "light",
        fonts: fonts ?? BUILT_IN_FONTS,
        ...linked,
      }),
      "the project",
    );
  }
  const made = await blockProject(source);
  if (!made.ok) throw new Error(formatErrors(made.errors).join("; "));
  return orThrow(
    parseWith(ExplainerDataSchema, {
      ...made.value,
      config: inBuiltInFont(made.value.config),
      fonts: BUILT_IN_FONTS,
      ...linked,
    }),
    "the block",
  );
};

/**
 * `<explain-it-player>`: shows the `explain` block inside it, written in a
 * `<script type="text/explain">` so the page's HTML leaves its `<` and `>`
 * alone, or as the element's own text. Its `app` attribute names where
 * "Make your own from this" opens. One with no block and no text waits for
 * `mount`.
 */
export class ExplainItPlayer extends HTMLElement {
  connectedCallback(): void {
    // Its block is parsed after the element itself: read it once the page has been.
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", () => this.#start(), { once: true });
    else this.#start();
  }

  #start(): void {
    if (HOSTS.has(this)) return;
    const script = this.querySelector('script[type="text/explain"]');
    const block = (script ? script.textContent : this.textContent) ?? "";
    // With neither a block nor text it waits for `mount`; an empty block says it is empty.
    if (!script && !block.trim()) return;
    // The reason shows in the player, and on it as data-error, for the page that wants it.
    mount(this, block, this.getAttribute("app") ?? undefined).catch(() => {});
  }
}
