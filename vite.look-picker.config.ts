// Builds the look picker (4.8, decision 084) into dist/look-picker: one script
// and one stylesheet, which the MCP server inlines into one page for the chat.
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  base: "./",
  build: {
    outDir: "dist/look-picker",
    emptyOutDir: true,
    assetsDir: "bundle",
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { input: "src/look-picker/look-picker.html" },
  },
});
