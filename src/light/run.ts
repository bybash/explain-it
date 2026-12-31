import { spawn } from "node:child_process";
import { join } from "node:path";
import { lightCommand } from "./commands.ts";
import { opener } from "./opener.ts";

/** Runs a light command (20.3) in this terminal, with this machine's browser. Returns its exit code. */
export const runLight = (
  argv: readonly string[],
  { cacheDir, playerScript }: { readonly cacheDir: string; readonly playerScript: string },
): Promise<number> => {
  const stop = new AbortController();
  // Only `play --watch` waits to be stopped; the others end by themselves.
  if (argv.includes("--watch"))
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => stop.abort());
  return lightCommand(argv, {
    env: process.env,
    pagesDir: join(cacheDir, "pages"),
    playerScript,
    log: (line) => console.log(line),
    error: (line) => console.error(line),
    open: (target) => {
      const { file, args } = opener(process.platform, target);
      // No browser to open, as over ssh: the address is printed already.
      spawn(file, args, { detached: true, stdio: "ignore" })
        .on("error", () => console.error("Open it in a browser yourself."))
        .unref();
    },
    signal: stop.signal,
  });
};
