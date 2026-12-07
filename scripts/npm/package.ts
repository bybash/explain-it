// Makes explAIn-it's two npm packages in package-build/.
// package-build/app, the app (@bybash/explain-it-app, decision 065): src/ as
// JavaScript in the same layout (Node strips no types under node_modules), the
// pages built into dist/, and the files the app reads (assets, examples,
// prompts), each as git has it, so nothing made locally goes in. Its
// package.json depends on what the JavaScript imports, and on the ffmpeg
// packages (decision 064).
// package-build/launcher, `@bybash/explain-it` (decisions 066, 074): the launcher's
// JavaScript alone, with no dependencies.
// Usage: npm run build && npm run build:engine && npm run package
// Then: npm pack ./package-build/app ./package-build/launcher, or npm publish each.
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
import { type AppPackage, appManifest, launcherManifest } from "../../src/cli/npm-package.ts";
import { FFMPEG_TARGETS, ffmpegPackage } from "../../src/render/ffmpeg-path.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const build = join(root, "package-build");
const out = join(build, "app");
const launcher = join(build, "launcher");
// The launcher's own files, as tsc writes them into the app's folder. A relative
// import missing here breaks only the launcher: CI's npx run of it catches that.
const LAUNCHER = ["src/launcher/main.js", "src/launcher/launcher.js", "src/cli/user-dirs.js"];
const BUILT = ["dist/web", "dist/render", "dist/explainer", "dist/look-picker"];
// What the app reads from disk besides its code: fonts, music, the examples, the LLM's prompts.
const TRACKED = ["assets", "examples", "src/llm/prompts", "LICENSE", "NOTICE.md", "README.md"];

const missing = BUILT.filter((dir) => !existsSync(join(root, dir)));
if (missing.length > 0) {
  console.error(`not built: ${missing.join(", ")}; run npm run build and npm run build:engine`);
  process.exit(2);
}

rmSync(build, { recursive: true, force: true });
execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", "tsconfig.package.json"], {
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
const launcherJson = launcherManifest({ app, imported: importsIn(join(launcher, "src")) });
writeFileSync(join(launcher, "package.json"), `${JSON.stringify(launcherJson, null, 2)}\n`);
console.log(`${launcherJson.name}@${launcherJson.version}: ${launcher}`);
