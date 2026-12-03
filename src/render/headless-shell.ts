import { execFile } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

/** The headless shell's file, as Playwright names it on each system. */
const SHELL_NAMES = ["chrome-headless-shell", "headless_shell"];

/** The headless shell somewhere under `dir`, or undefined. */
const findShell = (dir: string): string | undefined => {
  if (!existsSync(dir)) return undefined;
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((entry) => join(dir, entry))
    .find((path) => SHELL_NAMES.includes(basename(path)) && statSync(path).isFile());
};

const require = createRequire(import.meta.url);
let fetching: Promise<string> | undefined;

/**
 * The path of Chrome's headless shell in the cache, the one `playwright-core`
 * pins (as the Docker image has it), fetched the first time it is asked for
 * with Playwright's own installer (decision 065). One fetch at a time; after
 * a failure the next ask tries again.
 */
export const headlessShell = (): Promise<string> => {
  fetching ??= (async () => {
    const dir = join(resolve(process.env.CACHE_DIR ?? "cache"), "browsers");
    const found = findShell(dir);
    if (found) return found;
    console.log(
      `No Chrome here: fetching Chrome's headless shell into ${dir}, once (about 100 MB)`,
    );
    const cli = join(dirname(require.resolve("playwright-core/package.json")), "cli.js");
    await promisify(execFile)(process.execPath, [cli, "install", "--only-shell", "chromium"], {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: dir },
      maxBuffer: 64 * 1024 * 1024,
    });
    const shell = findShell(dir);
    if (!shell)
      throw new Error(`Playwright installed it, but there is no headless shell in ${dir}`);
    return shell;
  })();
  fetching.catch(() => {
    fetching = undefined;
  });
  return fetching;
};
