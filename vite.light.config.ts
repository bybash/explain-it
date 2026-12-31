// Builds the commands for a `.explain` file (20.3, decision 135) into
// dist/light: one script for Node with everything it needs inside, so the
// launcher that carries it still has no dependencies.
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: {
    outDir: "dist/light",
    emptyOutDir: true,
    ssr: "src/light/run.ts",
    // The oldest Node these commands run on (LIGHT_NODE in src/cli/npm-package.ts).
    target: "node20",
    minify: true,
    chunkSizeWarningLimit: 3000,
    license: { fileName: "LICENSES.md" },
    rollupOptions: { output: { entryFileNames: "run.js", codeSplitting: false } },
  },
});
