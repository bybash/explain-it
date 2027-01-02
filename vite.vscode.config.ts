// Builds the VS Code extension's code (14.6, decision 143) into dist/vscode:
// one script with everything but VS Code's own module inside.
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: {
    outDir: "dist/vscode",
    emptyOutDir: true,
    ssr: "src/vscode/extension.ts",
    // The Node inside the oldest VS Code it runs on (`engines` in vscode/package.json).
    target: "node20",
    minify: true,
    chunkSizeWarningLimit: 3000,
    license: { fileName: "LICENSES.md" },
    rollupOptions: {
      // The editor gives it.
      external: ["vscode"],
      output: { format: "cjs", entryFileNames: "extension.cjs", codeSplitting: false },
    },
  },
});
