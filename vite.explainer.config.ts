// Builds the interactive page (decision 060) into dist/explainer: one script
// and one stylesheet, which each render inlines with the project into a
// single explainer.html.
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  base: "./",
  build: {
    outDir: "dist/explainer",
    emptyOutDir: true,
    assetsDir: "bundle",
    // The file carries every Lucide icon, since any node may use any of them.
    chunkSizeWarningLimit: 1000,
    // One script, nothing to preload: the page is written into one file.
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { input: "src/explainer/explainer.html" },
  },
});
