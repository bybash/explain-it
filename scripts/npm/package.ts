// Makes explAIn-it's npm packages in package-build/.
// package-build/app, the app (@openexplain/app, decision 065): src/ as
// JavaScript in the same layout (Node strips no types under node_modules), the
// pages built into dist/, and the files the app reads (assets, examples,
// prompts), each as git has it, so nothing made locally goes in. Its
// package.json depends on what the JavaScript imports, and on the ffmpeg
// packages (decision 064).
// package-build/launcher, `openexplain` (decisions 066, 137): the launcher's
// JavaScript, with no dependencies: the commands for a `.explain` file as one
// script, and the player they put in a page (decision 135).
// package-build/player, `@openexplain/player` (12.1, decision 103): the
// player's one script for any page, with the licences of what it bundles.
// package-build/markdown, `@openexplain/markdown` (14.1b, decision 142): the
// plugins that make a docs site's `explain-it` blocks play, with no dependencies.
// Usage: npm run build && npm run build:engine && npm run package
// Then: npm pack ./package-build/app ./package-build/launcher ./package-build/player ./package-build/markdown, or npm publish each.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type AppPackage,
  appManifest,
  launcherManifest,
  markdownManifest,
  playerFiles,
  playerManifest,
} from "../../src/cli/npm-package.ts";
import { LOADER_SCRIPT, PLAYER_SCRIPT } from "../../src/player/files.ts";
import { FFMPEG_TARGETS, ffmpegPackage } from "../../src/render/ffmpeg-path.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const build = join(root, "package-build");
const out = join(build, "app");
const launcher = join(build, "launcher");
const player = join(build, "player");
const markdown = join(build, "markdown");
// The launcher's own files, as tsc writes them into the app's folder. A relative
// import missing here breaks only the launcher: CI's npx run of it catches that.
const LAUNCHER = [
  "src/launcher/main.js",
  "src/launcher/launcher.js",
  "src/cli/user-dirs.js",
  "src/light/is-light.js",
];
const BUILT = ["dist/web", "dist/render", "dist/explainer", "dist/look-picker"];
/** The player's build (12.1): its script, and what it bundles under which licences. */
const PLAYER_BUILT = "dist/player";
/** The commands for a `.explain` file (20.3) as one script, with the licences of what it bundles. */
const LIGHT_BUILT = "dist/light";
// What the app reads from disk besides its code: fonts, music, the examples, the LLM's prompts.
const TRACKED = ["assets", "examples", "src/llm/prompts", "LICENSE", "NOTICE.md", "README.md"];

const missing = [...BUILT, PLAYER_BUILT, LIGHT_BUILT].filter((dir) => !existsSync(join(root, dir)));
if (missing.length > 0) {
  console.error(`not built: ${missing.join(", ")}; run npm run build and npm run build:engine`);
  process.exit(2);
}

rmSync(build, { recursive: true, force: true });
for (const config of ["tsconfig.package.json", "tsconfig.markdown.json"])
  execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", config], {
    cwd: root,
    stdio: "inherit",
  });
for (const dir of BUILT) cpSync(join(root, dir), join(out, dir), { recursive: true });
const tracked = execFileSync("git", ["ls-files", "-z", "--", ...TRACKED], { cwd: root })
  .toString()
  .split("\0")
  .filter(Boolean);
for (const file of tracked) {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  cpSync(join(root, file), join(out, file));
}

/** A module named by an import or export statement, or by `import("…")`; not a relative one. */
const IMPORTS = [
  /^\s*(?:import|export)\s[^"'`;]*?\bfrom\s*["']([^"'./][^"']*)["']/gm,
  /^\s*import\s*["']([^"'./][^"']*)["']/gm,
  /\bimport\(\s*["']([^"'./][^"']*)["']\s*\)/g,
];

/** Every module the JavaScript under `dir` names that is not one of its own files. */
const importsIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".js"))
    .flatMap((file) => {
      const code = readFileSync(join(dir, file), "utf8");
      return IMPORTS.flatMap((pattern) => [...code.matchAll(pattern)].map((m) => m[1] ?? ""));
    });

const app: AppPackage = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const manifest = appManifest({
  app,
  imported: importsIn(join(out, "src")),
  ffmpegPackages: FFMPEG_TARGETS.map(ffmpegPackage),
});
writeFileSync(join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `${manifest.name}@${manifest.version}: ${out}, with ${Object.keys(manifest.dependencies).length} dependencies`,
);

for (const file of [...LAUNCHER, "LICENSE", "README.md"]) {
  mkdirSync(dirname(join(launcher, file)), { recursive: true });
  cpSync(join(out, file), join(launcher, file));
}
// The one script in place of the module it is made from, and the player that `play` puts in a page.
cpSync(join(root, LIGHT_BUILT, "run.js"), join(launcher, "src/light/run.js"));
cpSync(join(root, PLAYER_BUILT, PLAYER_SCRIPT), join(launcher, PLAYER_BUILT, PLAYER_SCRIPT));
const licences = [LIGHT_BUILT, PLAYER_BUILT].map((dir) =>
  readFileSync(join(root, dir, "LICENSES.md"), "utf8"),
);
writeFileSync(join(launcher, "LICENSES.md"), licences.join("\n"));
const launcherJson = launcherManifest({ app, imported: importsIn(join(launcher, "src")) });
writeFileSync(join(launcher, "package.json"), `${JSON.stringify(launcherJson, null, 2)}\n`);
console.log(`${launcherJson.name}@${launcherJson.version}: ${launcher}`);

for (const file of [PLAYER_SCRIPT, LOADER_SCRIPT, "LICENSES.md"])
  cpSync(join(root, PLAYER_BUILT, file), join(player, file));
for (const [from, to] of Object.entries(playerFiles())) {
  mkdirSync(dirname(join(player, to)), { recursive: true });
  cpSync(join(root, from), join(player, to));
}
const playerJson = playerManifest(app);
writeFileSync(join(player, "package.json"), `${JSON.stringify(playerJson, null, 2)}\n`);
console.log(`${playerJson.name}@${playerJson.version}: ${player}`);

cpSync(join(root, "src/markdown/README.md"), join(markdown, "README.md"));
cpSync(join(root, "LICENSE"), join(markdown, "LICENSE"));
const markdownJson = markdownManifest({ app, imported: importsIn(markdown) });
writeFileSync(join(markdown, "package.json"), `${JSON.stringify(markdownJson, null, 2)}\n`);
console.log(`${markdownJson.name}@${markdownJson.version}: ${markdown}`);
