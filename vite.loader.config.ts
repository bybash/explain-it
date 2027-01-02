// Builds the loader (14.1, decision 141) into dist/player, beside the player it
// fetches: a classic script too, so it knows its own address.
import { defineConfig } from "vite";
import { LOADER_SCRIPT } from "./src/player/files.ts";
import { asciiOnly } from "./vite.ascii-only.ts";

export default defineConfig({
  plugins: [asciiOnly()],
  publicDir: false,
  build: {
    outDir: "dist/player",
    // The player's build, run before this one, is there.
    emptyOutDir: false,
    lib: {
      entry: "src/player/loader.ts",
      name: "ExplainItLoader",
      formats: ["iife"],
      fileName: () => LOADER_SCRIPT,
    },
  },
});
