import { describe, expect, it } from "vitest";
import { appManifest } from "./npm-package.ts";

const app = {
  name: "explain-it",
  version: "1.2.3",
  description: "Turn any flow into an isometric explainer video.",
  license: "MIT",
  engines: { node: ">=24" },
  dependencies: { hono: "4.0.0", zod: "4.0.0", react: "19.0.0", mermaid: "11.0.0" },
};

describe("the app's npm package", () => {
  const manifest = appManifest({
    app,
    imported: ["hono", "zod", "mermaid", "node:fs"],
    ffmpegPackages: [
      "@bybash/explain-it-ffmpeg-darwin-arm64",
      "@bybash/explain-it-ffmpeg-linux-x64",
    ],
  });

  it("depends only on what its server and command line import", () => {
    expect(manifest.dependencies).toEqual({ hono: "4.0.0", mermaid: "11.0.0", zod: "4.0.0" });
  });

  it("takes ffmpeg for this machine, of its own version, when there is one", () => {
    expect(manifest.optionalDependencies).toEqual({
      "@bybash/explain-it-ffmpeg-darwin-arm64": "1.2.3",
      "@bybash/explain-it-ffmpeg-linux-x64": "1.2.3",
    });
  });

  it("runs as `explain-it`, is public, and keeps the app's name and version", () => {
    expect(manifest).toMatchObject({
      name: "explain-it",
      version: "1.2.3",
      bin: { "explain-it": "src/cli/main.js" },
      type: "module",
      engines: { node: ">=24" },
    });
    expect(manifest).not.toHaveProperty("private");
    expect(manifest).not.toHaveProperty("scripts");
  });

  it("refuses an import the app does not depend on", () => {
    expect(() => appManifest({ app, imported: ["left-pad"], ffmpegPackages: [] })).toThrow(
      /left-pad/,
    );
  });
});
