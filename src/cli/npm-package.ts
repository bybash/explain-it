import { FONTS } from "../engine/theme/fonts.ts";
import { APP_MAIN, APP_PACKAGE } from "../launcher/launcher.ts";
import { PROJECT_URL } from "../schema/address.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";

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

/** What both packages say of themselves: the app's description, licence and home. */
const about = (app: AppPackage) => ({
  description: app.description,
  license: app.license,
  repository: { type: "git", url: `git+${PROJECT_URL}.git` },
  homepage: `${PROJECT_URL}#readme`,
  type: "module",
  engines: app.engines,
});

/**
 * The `package.json` of the app as the launcher installs it
 * (`@bybash/explain-it-app`, decisions 065 and 066): its command, the dependencies its server and command line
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
    // Not `explain-it`, which is the launcher's: the two can be installed side by side.
    bin: { "explain-it-app": APP_MAIN },
    dependencies: Object.fromEntries(needed.map((name) => [name, app.dependencies[name]])),
    optionalDependencies: Object.fromEntries(ffmpegPackages.map((name) => [name, app.version])),
  };
};

/**
 * The launcher's npm name (decision 074). npm refuses the plain
 * `explain-it` as too like another package's; its command is still `explain-it`.
 */
export const LAUNCHER_PACKAGE = "@bybash/explain-it";

/**
 * The oldest Node the commands for a `.explain` file run on (20.3): the
 * first 20 whose streams make the links' `deflate-raw`. The launcher checks the app's own itself.
 */
export const LIGHT_NODE = ">=20.12";

/**
 * The `package.json` of the launcher `npx -y @bybash/explain-it` runs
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
    description: "Write a .explain file and play it as an animated walkthrough.",
    engines: { node: LIGHT_NODE },
    bin: { "explain-it": "src/launcher/main.js" },
  };
};

export const PLAYER_PACKAGE = "@bybash/explain-it-player";
/** The player's one script (12.1), as `vite.player.config.ts` names it. */
export const PLAYER_SCRIPT = "explain-player.js";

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
      "Play an explAIn-it explainer, or an explain block, on any page: one script, no server.",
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
