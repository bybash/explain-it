import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  APP_MAIN,
  APP_NODE,
  APP_PACKAGE,
  appSpecs,
  ensureApp,
  installArgs,
  installEnv,
  installManifest,
  npmCommand,
  tooOldForApp,
} from "./launcher.ts";

describe("the Node the app needs", () => {
  it("is the one package.json asks for, and an older one is told what it can still do", () => {
    const { engines } = JSON.parse(
      readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
    );
    expect(engines.node).toBe(`>=${APP_NODE}`);
    expect(tooOldForApp(`${APP_NODE}.0.0`)).toBeUndefined();
    expect(tooOldForApp("22.22.0")).toMatch(/Node 24[\s\S]*22\.22\.0[\s\S]*--help/);
  });
});

describe("what the launcher installs", () => {
  it("is the app of its own version", () => {
    expect(appSpecs({ version: "1.2.3", env: {} })).toEqual(["@bybash/explain-it-app@1.2.3"]);
  });

  it("is what EXPLAIN_IT_APP lists instead, such as packed tarballs", () => {
    expect(
      appSpecs({ version: "1.2.3", env: { EXPLAIN_IT_APP: `/a/app.tgz${delimiter}/a/ff.tgz` } }),
    ).toEqual(["/a/app.tgz", "/a/ff.tgz"]);
  });

  it("installs only what the app needs to run, quietly, into the folder given", () => {
    expect(installArgs({ prefix: "/c/app/.1", specs: ["x@1"] })).toEqual([
      "install",
      "--prefix",
      "/c/app/.1",
      "--omit=dev",
      "--no-audit",
      "--no-fund",
      "x@1",
    ]);
  });

  it("turns off the voice engine's GPU download, unless the user set it", () => {
    expect(installEnv({ PATH: "/bin" })).toEqual({
      PATH: "/bin",
      ONNXRUNTIME_NODE_INSTALL_CUDA: "skip",
    });
    expect(installEnv({ ONNXRUNTIME_NODE_INSTALL_CUDA: "v12" }).ONNXRUNTIME_NODE_INSTALL_CUDA).toBe(
      "v12",
    );
  });
});

describe("installManifest", () => {
  it("approves the install scripts the app needs, as npm asks before it runs them (6.16)", () => {
    expect(installManifest()).toEqual({
      private: true,
      allowScripts: { "onnxruntime-node": true, sharp: true, protobufjs: true },
    });
  });
});

describe("ensureApp", () => {
  let root: string;
  let installs: string[];
  beforeEach(() => {
    root = join(mkdtempSync(join(tmpdir(), "launcher-")), "app");
    installs = [];
  });

  /** A stand-in for npm: writes the app's command where npm would. */
  const fakeNpm = async (prefix: string) => {
    installs.push(prefix);
    const main = join(prefix, "node_modules", APP_PACKAGE, APP_MAIN);
    mkdirSync(dirname(main), { recursive: true });
    writeFileSync(main, "");
  };

  it("installs the app on the first run and says where its command is", async () => {
    const main = await ensureApp({ root, version: "1.2.3", install: fakeNpm });
    expect(main).toBe(join(root, "1.2.3", "node_modules", APP_PACKAGE, APP_MAIN));
    expect(existsSync(main)).toBe(true);
    expect(installs).toHaveLength(1);
  });

  it("does not install it again", async () => {
    await ensureApp({ root, version: "1.2.3", install: fakeNpm });
    await ensureApp({ root, version: "1.2.3", install: fakeNpm });
    expect(installs).toHaveLength(1);
  });

  it("leaves nothing behind when the install fails, so the next run tries again", async () => {
    const failing = async (prefix: string) => {
      await fakeNpm(prefix);
      throw new Error("npm failed");
    };
    await expect(ensureApp({ root, version: "1.2.3", install: failing })).rejects.toThrow(
      "npm failed",
    );
    expect(readdirSync(root)).toEqual([]);
    await ensureApp({ root, version: "1.2.3", install: fakeNpm });
    expect(installs).toHaveLength(2);
  });

  it("fails when the install made no app", async () => {
    await expect(ensureApp({ root, version: "1.2.3", install: async () => {} })).rejects.toThrow(
      /did not install/,
    );
    expect(readdirSync(root)).toEqual([]);
  });

  it("replaces a version folder that has no app in it", async () => {
    mkdirSync(join(root, "1.2.3"), { recursive: true });
    writeFileSync(join(root, "1.2.3", "left"), "");
    await ensureApp({ root, version: "1.2.3", install: fakeNpm });
    expect(existsSync(join(root, "1.2.3", "left"))).toBe(false);
  });

  it("removes an install that was stopped, but not one still running", async () => {
    mkdirSync(join(root, ".1.2.3-111-1"), { recursive: true });
    mkdirSync(join(root, ".1.2.3-222-1"), { recursive: true });
    await ensureApp({ root, version: "1.2.3", install: fakeNpm, running: (pid) => pid === 222 });
    expect(readdirSync(root).sort()).toEqual([".1.2.3-222-1", "1.2.3"]);
  });

  it("removes older versions once a new one is installed", async () => {
    await ensureApp({ root, version: "1.2.3", install: fakeNpm });
    await ensureApp({ root, version: "1.3.0", install: fakeNpm });
    expect(readdirSync(root)).toEqual(["1.3.0"]);
  });
});

describe("the npm the launcher runs", () => {
  it("is the one that ran npx, by its own Node", () => {
    expect(
      npmCommand({
        env: { npm_execpath: "/n/lib/node_modules/npm/bin/npm-cli.js" },
        node: "/n/bin/node",
      }),
    ).toEqual({ file: "/n/bin/node", args: ["/n/lib/node_modules/npm/bin/npm-cli.js"] });
  });

  it("is npm on the PATH otherwise", () => {
    expect(npmCommand({ env: {}, node: "/n/bin/node" })).toEqual({ file: "npm", args: [] });
  });
});
