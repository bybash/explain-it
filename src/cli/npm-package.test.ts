import { describe, expect, it } from "vitest";
import { appManifest, launcherManifest, PLAYER_SCRIPT, playerManifest } from "./npm-package.ts";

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

  it("is the app the launcher installs, public, of the app's version", () => {
    expect(manifest).toMatchObject({
      name: "@bybash/explain-it-app",
      version: "1.2.3",
      bin: { "explain-it-app": "src/cli/main.js" },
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

describe("the launcher's npm package", () => {
  const manifest = launcherManifest({ app, imported: ["node:fs", "node:child_process"] });

  it("is `@bybash/explain-it`, whose command is `explain-it`, of the app's version, with no dependencies", () => {
    expect(manifest).toMatchObject({
      name: "@bybash/explain-it",
      version: "1.2.3",
      bin: { "explain-it": "src/launcher/main.js" },
      type: "module",
      engines: { node: ">=24" },
    });
    expect(manifest).not.toHaveProperty("dependencies");
    expect(manifest).not.toHaveProperty("optionalDependencies");
  });

  it("refuses any import that is not Node's own", () => {
    expect(() => launcherManifest({ app, imported: ["node:fs", "zod"] })).toThrow(/zod/);
  });
});

describe("the player's npm package (12.1)", () => {
  const manifest = playerManifest(app);

  it("is `@bybash/explain-it-player`, of the app's version, its one script what a CDN serves", () => {
    expect(manifest).toMatchObject({
      name: "@bybash/explain-it-player",
      version: "1.2.3",
      license: "MIT",
      browser: PLAYER_SCRIPT,
      jsdelivr: PLAYER_SCRIPT,
      unpkg: PLAYER_SCRIPT,
    });
    expect(PLAYER_SCRIPT).toBe("explain-player.js");
  });

  it("is for the browser: no dependencies, no command and no Node version", () => {
    for (const key of ["dependencies", "optionalDependencies", "bin", "engines", "type"])
      expect(manifest).not.toHaveProperty(key);
  });
});
