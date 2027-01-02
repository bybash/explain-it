/// <reference types="vite/client" />
// The player as a package (12.1, decision 103): any page loads one script
// and shows an `explain` block, or a project, in an element of its own. The
// element draws in a shadow root, so the page's styles and the player's never
// meet, and several players on one page keep their own look and keys.

import stageStyle from "../engine/stage.css?inline";
import { type FontFiles, loadFont } from "../engine/theme/apply.ts";
import { fontFor } from "../engine/theme/fonts.ts";
import { EXPLAIN_MEDIA_TYPE } from "../explain/syntax.ts";
import pageStyle from "../explainer/explainer.css?inline";
import pageHtml from "../explainer/explainer.html?raw";
import {
  type Mounted,
  type MountFiles,
  mountExplainer,
  type Place,
  showFailure,
} from "../explainer/mount.ts";
import { type Config, DEFAULT_CONFIG, type LogoImages, parseConfig } from "../schema/config.ts";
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
 * The `fonts/` folder beside the script (15.4), where the package keeps the
 * other fonts: read while the script runs, which is the only time the page
 * says where it came from. None when the script has no address, such as one
 * written into the page.
 */
const FONT_FOLDER: URL | undefined = (() => {
  const script = document.currentScript;
  return script instanceof HTMLScriptElement && script.src
    ? new URL("fonts/", script.src)
    : undefined;
})();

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
/** The players that are ready, by their element. */
const PLAYERS = new WeakMap<HTMLElement, Mounted>();

/**
 * Shows `source` in `host`: an element of the page, which the player fills
 * through a shadow root. Resolves once it is ready; a block or project that
 * does not open shows why in the player and rejects, and may be tried again
 * with another. `app` names where "Make your own from this" opens it
 * (12.4); the online editor when none is. Before the page takes `host` away it
 * calls `leave` on what this resolves to, and `comeBack` once it is back; an
 * `<explain-it-player>` does both itself.
 */
export const mount = async (host: HTMLElement, source: Source, app?: string): Promise<Mounted> => {
  if (HOSTS.has(host)) throw new Error("this element already shows an explainer");
  HOSTS.add(host);
  delete host.dataset.error;
  try {
    const place = placeIn(host);
    try {
      const { data, files } = await dataOf(source, app);
      const player = await mountExplainer(place, data, files);
      PLAYERS.set(host, player);
      // Taken off the page while it was opening.
      if (host instanceof ExplainItPlayer && !host.isConnected) player.leave();
      return player;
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
  return {
    scope: shadow,
    theme: root,
    marks: host,
    whole: host,
    page: false,
    opensAt: `#step=${host.getAttribute("step") ?? ""}`,
  };
};

/**
 * The config's font from the folder beside the script (15.4), loaded before
 * the player measures a label in it. One that cannot load, as with no folder
 * beside the script or a script with no address, shows in the default font,
 * which the script carries, with a note on the console.
 */
const fontFromFolder = async (config: Config): Promise<{ config: Config; fonts?: FontFiles }> => {
  if (config.font === DEFAULT_CONFIG.font) return { config };
  const fallBack = (why: string) => {
    console.warn(
      `explAIn-it: the font "${config.font}" did not load (${why}), so it shows in the default font`,
    );
    return { config: { ...config, font: DEFAULT_CONFIG.font } };
  };
  const font = fontFor(config.font);
  if (!font.ok) return fallBack(font.errors[0]?.message ?? "unknown font");
  if (!FONT_FOLDER) return fallBack("the script has no address to find its fonts folder by");
  try {
    await loadFont(font.value, FONT_FOLDER);
    return { config, fonts: FONT_FOLDER };
  } catch (error) {
    return fallBack(error instanceof Error ? error.message : String(error));
  }
};

/**
 * Whether an image at `url` loads, by its load event: `decode()` may refuse
 * an SVG with no size of its own, which an `<img>` still draws.
 */
const imageLoads = (url: string): Promise<boolean> =>
  new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(true), { once: true });
    image.addEventListener("error", () => resolve(false), { once: true });
    image.src = url;
  });

/**
 * The config's logo files from beside the page (15.4), as an `<img>` on it
 * would find them: a header names files, never a folder or a site. A file
 * that does not load is named on the console; with neither, no logo shows.
 */
const logoBesidePage = async (config: Config): Promise<{ config: Config; logo?: LogoImages }> => {
  const { logo } = config;
  if (!logo) return { config };
  const urlOf = async (name: string | undefined) => {
    if (name === undefined) return undefined;
    const url = new URL(name, document.baseURI).href;
    if (await imageLoads(url)) return url;
    console.warn(`explAIn-it: the logo "${name}" did not load from beside the page`);
    return undefined;
  };
  const [light, dark] = await Promise.all([urlOf(logo.light), urlOf(logo.dark)]);
  const either = light ?? dark;
  if (either === undefined) {
    const { logo: _, ...rest } = config;
    return { config: rest };
  }
  return { config, logo: { light: light ?? either, dark: dark ?? either } };
};

/** A config's font and logo, found beside the script and the page, or left out with a note. */
const lookFiles = async (
  config: unknown,
  given: { readonly fonts: boolean; readonly logo: boolean },
): Promise<{ config: unknown; files: MountFiles }> => {
  const read = parseConfig(config);
  // One that does not read is left for the player to name.
  if (!read.ok) return { config, files: {} };
  const font = given.fonts ? { config: read.value } : await fontFromFolder(read.value);
  const logo = given.logo ? { config: font.config } : await logoBesidePage(font.config);
  return {
    config: logo.config,
    files: {
      ...(font.fonts ? { fonts: font.fonts } : {}),
      ...(logo.logo ? { logo: logo.logo } : {}),
    },
  };
};

/**
 * The page's data for a source: a block made into a project here, or a
 * project checked as the page checks it, with the files its look names. The
 * host's question button (decision 095) is the interactive page's, so a
 * project's `ask` is left out.
 */
const dataOf = async (
  source: Source,
  app: string | undefined,
): Promise<{ data: ExplainerData; files: MountFiles }> => {
  const linked = app ? { app } : {};
  if (typeof source !== "string") {
    const { ask: _, fonts, mode, config, ...project } = source;
    const found = await lookFiles(config, {
      fonts: fonts !== undefined,
      logo: project.logo !== undefined,
    });
    return {
      data: orThrow(
        parseWith(ExplainerDataSchema, {
          ...project,
          config: found.config,
          mode: mode ?? "light",
          fonts: fonts ?? BUILT_IN_FONTS,
          ...linked,
        }),
        "the project",
      ),
      files: found.files,
    };
  }
  const made = await blockProject(source);
  if (!made.ok) throw new Error(formatErrors(made.errors).join("; "));
  const found = await lookFiles(made.value.config, { fonts: false, logo: false });
  return {
    data: orThrow(
      parseWith(ExplainerDataSchema, {
        ...made.value,
        config: found.config,
        fonts: BUILT_IN_FONTS,
        ...linked,
      }),
      "the block",
    ),
    files: found.files,
  };
};

/**
 * `<explain-it-player>`: shows the `explain` block inside it, written in a
 * `<script type="text/vnd.explain-it">` so the page's HTML leaves its `<` and `>`
 * alone, or as the element's own text. Its `app` attribute names where
 * "Make your own from this" opens, and `step` the step it opens on. One with no block and no text waits for
 * `mount`.
 */
export class ExplainItPlayer extends HTMLElement {
  connectedCallback(): void {
    PLAYERS.get(this)?.comeBack();
    // Its block is parsed after the element itself: read it once the page has been.
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", () => this.#start(), { once: true });
    else this.#start();
  }

  disconnectedCallback(): void {
    // Moved, not taken away, when it is back on the page at once.
    queueMicrotask(() => {
      if (!this.isConnected) PLAYERS.get(this)?.leave();
    });
  }

  #start(): void {
    if (HOSTS.has(this)) return;
    const script = this.querySelector(`script[type="${EXPLAIN_MEDIA_TYPE}"]`);
    const block = (script ? script.textContent : this.textContent) ?? "";
    // With neither a block nor text it waits for `mount`; an empty block says it is empty.
    if (!script && !block.trim()) return;
    // The reason shows in the player, and on it as data-error, for the page that wants it.
    mount(this, block, this.getAttribute("app") ?? undefined).catch(() => {});
  }
}
