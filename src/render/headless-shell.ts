import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { cacheDir } from "./cache-dir.ts";

/** The headless shell's file, as Playwright names it on each system. */
const SHELL_NAMES = ["chrome-headless-shell", "headless_shell"];

const require = createRequire(import.meta.url);
const playwright = dirname(require.resolve("playwright-core/package.json"));

/**
 * The folder Playwright installs the headless shell it pins into, under
 * `dir`: named by its revision, so a newer playwright-core fetches its own.
 */
const shellFolder = (dir: string): string => {
  const { browsers } = JSON.parse(readFileSync(join(playwright, "browsers.json"), "utf8")) as {
    browsers: { name: string; revision: string }[];
  };
  const shell = browsers.find((b) => b.name === "chromium-headless-shell");
  if (!shell) throw new Error("playwright-core names no headless shell");
  return join(dir, `chromium_headless_shell-${shell.revision}`);
};

/** The headless shell in `folder`, once Playwright has finished installing it. */
const findShell = (folder: string): string | undefined => {
  if (!existsSync(join(folder, "INSTALLATION_COMPLETE"))) return undefined;
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .map((entry) => join(folder, entry))
    .find((path) => SHELL_NAMES.includes(basename(path)) && statSync(path).isFile());
};

/** Runs Playwright's installer, its progress shown, into `dir`. */
const install = (dir: string): Promise<void> =>
  new Promise((done, failed) => {
    const installer = spawn(
      process.execPath,
      [join(playwright, "cli.js"), "install", "--only-shell", "chromium"],
      {
        env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: dir },
        stdio: ["ignore", "inherit", "inherit"],
      },
    );
    installer.on("error", failed);
    installer.on("close", (code) =>
      code === 0 ? done() : failed(new Error(`Playwright's installer exited with ${code}`)),
    );
  });

let fetching: Promise<string> | undefined;

/**
 * The path of Chrome's headless shell in the cache, the one `playwright-core`
 * pins (as the Docker image has it), fetched the first time it is asked for,
 * with Playwright's own installer (decision 065). One fetch at a time; after
 * a failure the next ask tries again.
 */
export const headlessShell = (): Promise<string> => {
  fetching ??= (async () => {
    const dir = join(cacheDir(), "browsers");
    const folder = shellFolder(dir);
    const found = findShell(folder);
    if (found) return found;
    console.log(
      `No Chrome here: fetching Chrome's headless shell into ${dir}, once (about 100 MB)`,
    );
    await install(dir);
    const shell = findShell(folder);
    if (!shell)
      throw new Error(`Playwright installed it, but there is no headless shell in ${folder}`);
    return shell;
  })();
  fetching.catch(() => {
    fetching = undefined;
  });
  return fetching;
};
