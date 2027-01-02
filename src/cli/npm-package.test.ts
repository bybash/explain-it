import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import server from "../../server.json" with { type: "json" };
import { FONTS } from "../engine/theme/fonts.ts";
import { PLAYER_SCRIPT } from "../player/files.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { VERSION } from "../version.ts";
import {
  appManifest,
  launcherManifest,
  markdownManifest,
  playerFiles,
  playerManifest,
} from "./npm-package.ts";

const app = {
  name: "explain-it",
  version: "1.2.3",
  description: "Write a .explain file and play it as an animated walkthrough.",
  license: "MIT",
  engines: { node: ">=24" },
  dependencies: { hono: "4.0.0", zod: "4.0.0", react: "19.0.0", mermaid: "11.0.0" },
};

describe("the app's npm package", () => {
  const manifest = appManifest({
    app,
    imported: ["hono", "zod", "mermaid", "node:fs"],
    ffmpegPackages: ["@openexplain/ffmpeg-darwin-arm64", "@openexplain/ffmpeg-linux-x64"],
  });

  it("depends only on what its server and command line import", () => {
    expect(manifest.dependencies).toEqual({ hono: "4.0.0", mermaid: "11.0.0", zod: "4.0.0" });
  });

  it("takes ffmpeg for this machine, of its own version, when there is one", () => {
    expect(manifest.optionalDependencies).toEqual({
      "@openexplain/ffmpeg-darwin-arm64": "1.2.3",
      "@openexplain/ffmpeg-linux-x64": "1.2.3",
    });
  });

  it("is the app the launcher installs, public, of the app's version", () => {
    expect(manifest).toMatchObject({
      name: "@openexplain/app",
      version: "1.2.3",
      bin: { "openexplain-app": "src/cli/main.js" },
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

  it("is `openexplain`, and so is its command, of the app's version, with no dependencies", () => {
    expect(manifest).toMatchObject({
      name: "openexplain",
      version: "1.2.3",
      bin: { openexplain: "src/launcher/main.js" },
      type: "module",
      engines: { node: ">=20.12" },
    });
    expect(manifest).not.toHaveProperty("dependencies");
    expect(manifest).not.toHaveProperty("optionalDependencies");
  });

  it("is the package the MCP Registry's entry names, of the same version and name (20.8)", () => {
    const { mcpName } = manifest;
    expect(server).toMatchObject({ name: mcpName, version: VERSION });
    expect(server.packages).toMatchObject([
      { registryType: "npm", identifier: "openexplain", version: VERSION },
    ]);
    // The registry's own limit.
    expect(server.description.length).toBeLessThanOrEqual(100);
  });

  it("refuses any import that is not Node's own", () => {
    expect(() => launcherManifest({ app, imported: ["node:fs", "zod"] })).toThrow(/zod/);
  });
});

describe("the player's npm package (12.1)", () => {
  const manifest = playerManifest(app);

  it("is `@openexplain/player`, of the app's version, its one script what a CDN serves", () => {
    expect(manifest).toMatchObject({
      name: "@openexplain/player",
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

  it("carries every other font in a fonts folder beside the script, each with its licence (15.4)", () => {
    const files = playerFiles();
    for (const font of FONTS) {
      expect(files[`assets/fonts/${font.id}/OFL.txt`]).toBe(`fonts/${font.id}/OFL.txt`);
      // The default font is in the script already.
      for (const { file } of font.files)
        expect(files[`assets/fonts/${file}`]).toBe(
          font.id === DEFAULT_CONFIG.font ? undefined : `fonts/${file}`,
        );
    }
    const root = fileURLToPath(new URL("../../", import.meta.url));
    for (const from of Object.keys(files)) expect(existsSync(`${root}${from}`), from).toBe(true);
  });
});

describe("what the packages say of themselves", () => {
  const launcher = launcherManifest({ app, imported: [] });
  const installed = appManifest({ app, imported: [], ffmpegPackages: [] });
  const player = playerManifest(app);

  it("is the project's own line for the launcher, and for the others what each is", () => {
    expect(launcher.description).toBe(app.description);
    expect(installed.description).toContain("openexplain package");
    expect(player.description).toContain("web page");
  });

  it("has the words people search npm by", () => {
    for (const { keywords } of [launcher, installed, player])
      expect(keywords).toEqual(expect.arrayContaining(["diagram", "walkthrough", "coding-agent"]));
  });
});

describe("the Markdown plugins' npm package (14.1b)", () => {
  it("is `@openexplain/markdown`, of the app's version, with a way in for each kind of tool", () => {
    const manifest = markdownManifest({ app, imported: [] });
    expect(manifest).toMatchObject({ name: "@openexplain/markdown", version: "1.2.3" });
    expect(Object.keys(manifest.exports)).toEqual([".", "./remark", "./satteri", "./markdown-it"]);
    for (const { default: file } of Object.values(manifest.exports))
      expect(
        existsSync(fileURLToPath(new URL(`../${file.replace(/\.js$/, ".ts")}`, import.meta.url))),
      ).toBe(true);
  });

  it("brings no engine of its own: a site has one already", () => {
    expect(markdownManifest({ app, imported: [] })).not.toHaveProperty("dependencies");
    expect(() => markdownManifest({ app, imported: ["satteri"] })).toThrow("satteri");
  });
});
