import { resolve } from "node:path";

/**
 * The cache folder (the voice model, Chrome's headless shell): `CACHE_DIR`,
 * else `./cache`. Installed, the command line sets `CACHE_DIR` to the
 * system's cache folder first (`src/cli/user-dirs.ts`).
 */
export const cacheDir = (): string => resolve(process.env.CACHE_DIR || "cache");
