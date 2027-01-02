// Builds the player package (12.1, decision 103) into dist/player: one
// script any page loads with a plain <script src>, from a file too, so not a
// module. It carries the layout engine, the default font and its own styles.
import { defineConfig } from "vite";
import { PLAYER_SCRIPT } from "./src/player/files.ts";
import { asciiOnly } from "./vite.ascii-only.ts";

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
