// Makes the VS Code extension's folder in package-build/vscode (14.6,
// decision 143): its manifest, its code and the player, as vsce packs them.
// Usage: npm run build:engine && npm run vscode
// Then: (cd package-build/vscode && npx -y @vscode/vsce@4.1.1 package --no-dependencies)
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { playerFiles } from "../src/cli/npm-package.ts";
import { LOADER_SCRIPT, PLAYER_SCRIPT } from "../src/player/files.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, "package-build/vscode");
const files: Readonly<Record<string, string>> = {
  vscode: ".",
  LICENSE: "LICENSE",
  "dist/vscode": "dist",
  [`dist/player/${PLAYER_SCRIPT}`]: `dist/${PLAYER_SCRIPT}`,
  [`dist/player/${LOADER_SCRIPT}`]: `dist/${LOADER_SCRIPT}`,
  "dist/player/LICENSES.md": "dist/PLAYER-LICENSES.md",
  // The fonts a story may name, beside the player as it looks for them.
  ...Object.fromEntries(
    Object.entries(playerFiles())
      .filter(([, to]) => to.startsWith("fonts/"))
      .map(([from, to]) => [from, `dist/${to}`]),
  ),
};

const missing = Object.keys(files).filter((from) => !existsSync(join(root, from)));
if (missing.length > 0) {
  console.error(`not built: ${missing.join(", ")}; run npm run build:engine`);
  process.exit(2);
}
rmSync(out, { recursive: true, force: true });
for (const [from, to] of Object.entries(files))
  cpSync(join(root, from), join(out, to), { recursive: true });
console.log(out);
