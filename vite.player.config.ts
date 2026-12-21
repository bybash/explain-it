// Builds the player package (12.1, decision 103) into dist/player: one
// script any page loads with a plain <script src>, from a file too, so not a
// module. It carries the layout engine, the default font and its own styles.
import { defineConfig, type Plugin } from "vite";
import { PLAYER_SCRIPT } from "./src/cli/npm-package.ts";

/**
 * The script in ASCII alone: a page that names no charset reads it as
 * Windows-1252, where a library's `/[\u0300-\u036f]/`, written as the
 * characters themselves, is no longer a regular expression. Each other
 * character is written as its `\uXXXX` escape, which means the same in a string,
 * a template, a regular expression and a name.
 */
const asciiOnly = (): Plugin => ({
  name: "ascii-only",
  // Once minified: the minifier writes escaped characters back as themselves.
  generateBundle: (_, bundle) => {
    for (const file of Object.values(bundle))
      if (file.type === "chunk")
        file.code = file.code.replace(
          /[^\0-\x7f]/g,
          (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
        );
  },
});

export default defineConfig({
  plugins: [asciiOnly()],
  publicDir: false,
  // A library build leaves these to the page that bundles it; this script is the page's.
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "dist/player",
    emptyOutDir: true,
    // Layout (elkjs) and every Lucide icon: a big script, read once.
    chunkSizeWarningLimit: 3000,
    // What the script bundles, and under which licences, beside it.
    license: { fileName: "LICENSES.md" },
    lib: {
      entry: "src/player/player.ts",
      name: "ExplainIt",
      formats: ["iife"],
      fileName: () => PLAYER_SCRIPT,
    },
  },
});
