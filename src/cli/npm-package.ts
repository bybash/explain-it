import { FONTS } from "../engine/theme/fonts.ts";
import { APP_MAIN, APP_PACKAGE } from "../launcher/launcher.ts";
import { PLAYER_SCRIPT } from "../player/files.ts";
import { LAUNCHER_PACKAGE, PROJECT_URL } from "../schema/address.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { STORY_REGISTRY_NAME } from "../schema/story-mcp.ts";

/** What the app's npm package needs from the repository's package.json. */
export type AppPackage = {
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly license: string;
  readonly engines: Readonly<Record<string, string>>;
  readonly dependencies: Readonly<Record<string, string>>;
};

/** The package a bare import names: `@scope/name` or `name`, without its path. */
const packageOf = (specifier: string) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

/** What someone searching npm types for what this does. */
const KEYWORDS = [
  "explain-it",
  "explainer",
  "walkthrough",
  "diagram",
  "diagram-as-code",
  "animation",
  "architecture",
  "flowchart",
  "documentation",
  "code-review",
  "coding-agent",
  "mermaid",
  "mcp",
];

/** What each package says of itself, unless it has its own: the project's description, keywords, licence and home. */
const about = (app: AppPackage) => ({
  description: app.description,
  keywords: KEYWORDS,
  license: app.license,
  repository: { type: "git", url: `git+${PROJECT_URL}.git` },
  homepage: `${PROJECT_URL}#readme`,
  type: "module",
  engines: app.engines,
});

/**
 * The `package.json` of the app as the launcher installs it
 * (`@openexplain/app`, decisions 065 and 066): its command, the dependencies its server and command line
 * import (the web app's are built into `dist/web` already), and ffmpeg for
 * each machine as an optional dependency of the same version, so npm
 * installs the one that fits. An import the app does not depend on is a
 * mistake, so it throws.
 */
export const appManifest = ({
  app,
  imported,
  ffmpegPackages,
}: {
  readonly app: AppPackage;
  readonly imported: readonly string[];
  readonly ffmpegPackages: readonly string[];
}) => {
  const needed = [...new Set(imported.filter((s) => !s.startsWith("node:")).map(packageOf))].sort();
  const missing = needed.filter((name) => !(name in app.dependencies));
  if (missing.length > 0)
    throw new Error(`imported but not in dependencies: ${missing.join(", ")}`);
  return {
    name: APP_PACKAGE,
    version: app.version,
    ...about(app),
    description:
      "The Explain It app, for voice, video and the visual editor. Start with the openexplain package.",
    // Not `openexplain`, which is the launcher's: the two can be installed side by side.
    bin: { "openexplain-app": APP_MAIN },
    dependencies: Object.fromEntries(needed.map((name) => [name, app.dependencies[name]])),
    optionalDependencies: Object.fromEntries(ffmpegPackages.map((name) => [name, app.version])),
  };
};

/**
 * The oldest Node the commands for a `.explain` file run on (20.3): the
 * first 20 whose streams make the links' `deflate-raw`. The launcher checks the app's own itself.
 */
export const LIGHT_NODE = ">=20.12";

/**
 * The `package.json` of the launcher `npx -y openexplain` runs
 * (decision 066): the app's version, and no dependencies, so that
 * npx installs it at once and no install script runs before the launcher
 * can set the voice engine's. Any import of a package is a mistake, so it
 * throws.
 */
export const launcherManifest = ({
  app,
  imported,
}: {
  readonly app: AppPackage;
  readonly imported: readonly string[];
}) => {
  const packages = imported.filter((s) => !s.startsWith("node:"));
  if (packages.length > 0)
    throw new Error(`the launcher may import only Node's modules: ${packages.join(", ")}`);
  return {
    name: LAUNCHER_PACKAGE,
    version: app.version,
    ...about(app),
    engines: { node: LIGHT_NODE },
    bin: { [LAUNCHER_PACKAGE]: "src/launcher/main.js" },
    // Shows the MCP Registry that the server it lists, in server.json, is this package's.
    mcpName: STORY_REGISTRY_NAME,
  };
};

export const PLAYER_PACKAGE = "@openexplain/player";

/**
 * The `package.json` of the player (12.1, decision 103): a script for the
 * browser, of the app's version, that a CDN serves by the package's name
 * alone. It runs no Node, so it has no dependencies, command or engines.
 */
export const playerManifest = (app: AppPackage) => {
  const { type: _, engines: __, ...shared } = about(app);
  return {
    name: PLAYER_PACKAGE,
    version: app.version,
    ...shared,
    description:
      "Play a .explain story on any web page: an animated walkthrough readers step through, from one script.",
    browser: PLAYER_SCRIPT,
    jsdelivr: PLAYER_SCRIPT,
    unpkg: PLAYER_SCRIPT,
  };
};

/**
 * The player package's files from the repository, by where each goes in it:
 * its README and licence, and a `fonts/` folder beside the script (15.4)
 * with every font but the default one, which the script carries, and each
 * font's licence.
 */
export const playerFiles = (): Readonly<Record<string, string>> => {
  const fonts = FONTS.flatMap((font) => [
    `${font.id}/OFL.txt`,
    ...(font.id === DEFAULT_CONFIG.font ? [] : font.files.map(({ file }) => file)),
  ]);
  return {
    "src/player/README.md": "README.md",
    LICENSE: "LICENSE",
    ...Object.fromEntries(fonts.map((file) => [`assets/fonts/${file}`, `fonts/${file}`])),
  };
};

export const MARKDOWN_PACKAGE = "@openexplain/markdown";
/** Each kind of Markdown tool's own way in (14.1b, decision 142), and the script they all need on the page. */
const MARKDOWN_ENTRIES = {
  ".": "story",
  "./remark": "remark",
  "./satteri": "satteri",
  "./markdown-it": "markdown-it",
} as const;

/**
 * The `package.json` of the Markdown plugins (14.1b, decision 142): of the
 * app's version, as they name the player's. They import no package, so a
 * site's own remark, Sätteri or markdown-it is the only one it has.
 */
export const markdownManifest = ({
  app,
  imported,
}: {
  readonly app: AppPackage;
  readonly imported: readonly string[];
}) => {
  if (imported.length > 0)
    throw new Error(`the Markdown plugins may import no package: ${imported.join(", ")}`);
  return {
    name: MARKDOWN_PACKAGE,
    version: app.version,
    ...about(app),
    description:
      "Play .explain stories in your docs: a Markdown plugin for Docusaurus, Astro Starlight, VitePress and other tools that take remark, Sätteri or markdown-it plugins.",
    keywords: [
      ...KEYWORDS,
      "remark-plugin",
      "markdown-it-plugin",
      "satteri-plugin",
      "docusaurus",
      "astro",
      "starlight",
      "vitepress",
    ],
    // The oldest Node the docs tools themselves still run on.
    engines: { node: ">=20" },
    exports: Object.fromEntries(
      Object.entries(MARKDOWN_ENTRIES).map(([path, file]) => [
        path,
        { types: `./markdown/${file}.d.ts`, default: `./markdown/${file}.js` },
      ]),
    ),
    sideEffects: false,
  };
};
