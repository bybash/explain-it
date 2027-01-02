import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { lightCommand } from "./commands.ts";
import { opener } from "./opener.ts";

/** A yes-or-no question in the terminal; nobody is there to answer when it is not one. */
const ask = async (question: string): Promise<boolean | undefined> => {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return undefined;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // Ctrl-C or Ctrl-D closes the terminal with the question unanswered, which is a no.
  const closed = new Promise<string>((done) => terminal.once("close", () => done("")));
  const answered = terminal.question(question).catch(() => "");
  const answer = await Promise.race([answered, closed]);
  terminal.close();
  return /^y(es)?$/i.test(answer.trim());
};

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
    cwd: process.cwd(),
    ask,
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
    // The agent ends it by closing its input, and then nothing keeps this process.
    serve: (server) => server.connect(new StdioServerTransport()),
  });
};
