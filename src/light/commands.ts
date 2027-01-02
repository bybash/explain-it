// The commands for a `.explain` file (20.3, decision 135): check it, play it
// and link to it, with no app installed. The launcher carries them as one
// bundled script (vite.light.config.ts), so nothing here may import the
// app's server, renderer, voice or LLM.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { HOSTED_APP_URL, LAUNCHER_PACKAGE } from "../schema/address.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { formatErrors, type ValidationError } from "../schema/errors.ts";
import { blockProject } from "../share/block.ts";
import { editLink, hostedLink, linkPayload, makeOwnLink } from "../share/link.ts";
import { chatPage } from "./chat-page.ts";
import { AGENTS_FILE, init } from "./init.ts";
import { asksHelp } from "./is-light.ts";
import { createStoryServer } from "./mcp.ts";
import { forwardPage, PAGE_MARK, storyPage } from "./page.ts";
import { lookNotes, readStory, readText, summary } from "./story-file.ts";
import { servePage } from "./watch.ts";

export const LIGHT_USAGE = `  openexplain check <file.explain>...                 what is wrong with a file, by line and column
  openexplain play  <file.explain> [--watch] [--out <page.html>] [--no-open]   play it in the browser, from one page that works offline
  openexplain link  <file.explain>                    a link that carries the file and plays it for anyone who has it
  openexplain edit  <file.explain> [--no-open]        opens a copy in the online editor; Save as .explain there brings it back
  openexplain mcp                                     the same for a coding agent, as an MCP server it starts itself
  openexplain init  [--yes]                           offers one line for this folder's AGENTS.md, so coding agents know the format`;

const HELP = `usage, for a .explain file (the format: https://github.com/openexplain/explain-it/blob/main/docs/format.md):
${LIGHT_USAGE}

with the app, which is installed on first use (about 740 MB, Node 24):
  openexplain [start]                                 the app, for voice, video and the visual editor
  openexplain render | check | export <project>
  openexplain import <file>
  openexplain voice | service`;

export type LightIo = {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Where pages go when `--out` does not say. */
  readonly pagesDir: string;
  /** The player package's script. */
  readonly playerScript: string;
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
  /** The folder the command runs in. */
  readonly cwd: string;
  /** Asks a yes-or-no question; undefined where nobody can answer. */
  readonly ask: (question: string) => Promise<boolean | undefined>;
  /** Opens a page or an address in the browser. */
  readonly open: (target: string) => void;
  /** Ends `play --watch`. */
  readonly signal?: AbortSignal;
  /** Serves an agent on this process's input and output, until it leaves. */
  readonly serve: (server: McpServer) => Promise<void>;
};

/** Runs one of them. Returns the exit code: 0, 1 when a file does not read, 2 for bad usage. */
export const lightCommand = async (argv: readonly string[], io: LightIo): Promise<number> => {
  const [command, ...rest] = argv;
  const misused = (problem: string) => {
    io.error(`${problem}; usage:\n${LIGHT_USAGE}`);
    return 2;
  };
  if (command === "init") {
    if (rest.some((argument) => argument !== "--yes")) return misused("init takes only --yes");
    return init(join(io.cwd, AGENTS_FILE), { yes: rest.length > 0 }, io);
  }
  if (command === "mcp" && !asksHelp(rest))
    return rest.length > 0 ? misused("mcp takes nothing") : mcp(io);
  if (
    asksHelp(rest) ||
    (command !== "check" && command !== "play" && command !== "link" && command !== "edit")
  ) {
    io.log(HELP);
    return 0;
  }
  let parsed: ReturnType<typeof parsePlay>;
  try {
    parsed =
      command === "play"
        ? parsePlay(rest)
        : command === "edit"
          ? parseEdit(rest)
          : { ...parseFiles(rest), values: {} };
  } catch (error) {
    return misused(error instanceof Error ? error.message : String(error));
  }
  const { positionals: files, values } = parsed;
  const [file] = files;
  if (file === undefined) return misused("a .explain file first");
  if (command === "check") return check(files, io);
  if (files.length > 1) return misused(`${command} takes one file`);
  if (command === "edit") return edit(resolve(file), values, io);
  return command === "play" ? play(resolve(file), values, io, misused) : link(resolve(file), io);
};

const parseFiles = (args: string[]) => parseArgs({ args, allowPositionals: true, options: {} });
const parseEdit = (args: string[]) =>
  parseArgs({ args, allowPositionals: true, options: { "no-open": { type: "boolean" } } });
const parsePlay = (args: string[]) =>
  parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string" },
      watch: { type: "boolean" },
      "no-open": { type: "boolean" },
    },
  });

const report = (file: string, errors: readonly ValidationError[], io: LightIo) => {
  for (const line of formatErrors(errors)) io.error(`${file}: ${line}`);
};

const check = async (files: readonly string[], io: LightIo): Promise<number> => {
  let code = 0;
  for (const file of files) {
    const text = await readText(resolve(file));
    const held = text.ok ? await summary(text.value) : text;
    if (held.ok) io.log(`${file}: ok (${held.value})`);
    else {
      report(file, held.errors, io);
      code = 1;
    }
  }
  return code;
};

/** A file's own page in the cache: the same each time, and never another file's of the same name. */
const pageFor = (file: string, dir: string, ending = ".html") => {
  // Cut, as a disk refuses a name longer than 255 bytes.
  const name = [...basename(file, extname(file))].slice(0, 50).join("");
  return join(
    dir,
    `${name}-${createHash("sha256").update(file).digest("hex").slice(0, 8)}${ending}`,
  );
};

/** The app that links and pages lead to. */
const appIn = (io: LightIo) => io.env.EXPLAIN_IT_APP_URL || HOSTED_APP_URL;

/** The player's script; undefined, and said, when it is not there. */
const playerIn = async (io: LightIo): Promise<string | undefined> => {
  const player = await readFile(io.playerScript, "utf8").catch(() => undefined);
  if (player === undefined)
    io.error(
      `${io.playerScript}: the player is not built; in a checkout, run npm run build:engine`,
    );
  return player;
};

/** Serves one agent. Its output is the agent's, so what a person should know goes to the error output. */
const mcp = async (io: LightIo): Promise<number> => {
  const player = await playerIn(io);
  if (player === undefined) return 1;
  io.error(
    `An MCP server for a coding agent, which starts it itself. In Claude Code: claude mcp add ${LAUNCHER_PACKAGE} -- npx -y ${LAUNCHER_PACKAGE} mcp`,
  );
  await io.serve(createStoryServer({ page: chatPage({ player, app: appIn(io) }) }));
  return 0;
};

const play = async (
  file: string,
  values: { readonly out?: string; readonly watch?: boolean; readonly "no-open"?: boolean },
  io: LightIo,
  misused: (problem: string) => number,
): Promise<number> => {
  if (values.watch && values.out !== undefined) return misused("--watch writes no page for --out");
  const player = await playerIn(io);
  if (player === undefined) return 1;
  const app = appIn(io);
  const show = (target: string) => {
    io.log(target);
    if (!values["no-open"]) io.open(target);
  };
  if (values.watch) return watch(file, { player, app }, show, io);

  const read = await readStory(file);
  if (!read.ok) {
    report(file, read.errors, io);
    return 1;
  }
  const { text, story } = read.value;
  if (values.out === "") return misused("--out needs a file");
  const out = values.out === undefined ? pageFor(file, io.pagesDir) : resolve(values.out);
  const there = await readFile(out, "utf8").catch(() => undefined);
  if (there !== undefined && !there.includes(PAGE_MARK))
    return misused(`${out} is there already, and not a page this made`);
  const page = storyPage({ title: story.graph.title, text, player, app });
  try {
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, page);
  } catch {
    io.error(`${out}: cannot be written`);
    return 1;
  }
  for (const note of lookNotes(story.config, DEFAULT_CONFIG.font)) io.error(`note: ${note}`);
  show(out);
  return 0;
};

/** Plays the file from this machine, and again on each change, until stopped. */
const watch = async (
  file: string,
  { player, app }: { readonly player: string; readonly app: string },
  show: (target: string) => void,
  io: LightIo,
): Promise<number> => {
  const text = await readText(file);
  if (!text.ok) {
    report(file, text.errors, io);
    return 1;
  }
  const say = async () => {
    const read = await readStory(file);
    if (read.ok) io.error(`${basename(file)}: ok`);
    else report(basename(file), read.errors, io);
  };
  const page = async (listenAt: string) => {
    const now = await readText(file);
    const read = now.ok ? await blockProject(now.value) : now;
    // One that does not read is shown all the same: the player says where it is wrong.
    return storyPage({
      title: read.ok ? read.value.graph.title : basename(file),
      text: now.ok ? now.value : "",
      player,
      app,
      listenAt,
    });
  };
  const served = await servePage({ file, page, onChange: () => void say() });
  await say();
  show(served.url);
  io.error("Playing each change. Press Ctrl-C to stop.");
  await new Promise<void>((done) => {
    if (io.signal?.aborted) done();
    else io.signal?.addEventListener("abort", () => done(), { once: true });
  });
  await served.close();
  return 0;
};

const link = async (file: string, io: LightIo): Promise<number> => {
  const read = await readStory(file);
  if (!read.ok) {
    report(file, read.errors, io);
    return 1;
  }
  const payload = await linkPayload(read.value.text);
  const own = io.env.EXPLAIN_IT_APP_URL;
  io.log(own ? makeOwnLink(own, payload) : hostedLink(payload));
  const logo = read.value.story.config.logo ? " The logo is not in it." : "";
  io.error(
    `Nothing was uploaded: the link itself holds the whole file, comments too, and anyone who has it can read it.${logo}`,
  );
  return 0;
};

/** Opens a copy of a file in the online editor: one with a mistake in it too, as the editor is where it is put right. */
const edit = async (
  file: string,
  values: { readonly "no-open"?: boolean },
  io: LightIo,
): Promise<number> => {
  const text = await readText(file);
  if (!text.ok) {
    report(file, text.errors, io);
    return 1;
  }
  const address = editLink(appIn(io), await linkPayload(text.value), basename(file));
  const read = await blockProject(text.value);
  if (!read.ok) report(file, read.errors, io);
  io.log(address);
  if (!values["no-open"]) {
    const page = pageFor(file, io.pagesDir, ".edit.html");
    try {
      await mkdir(dirname(page), { recursive: true });
      await writeFile(page, forwardPage(address));
    } catch {
      io.error(`${page}: cannot be written`);
      return 1;
    }
    io.open(page);
  }
  const logo =
    read.ok && read.value.config.logo ? " The logo's picture is not in it: add it there." : "";
  const copy = values["no-open"]
    ? "Opened, the address puts a copy in the editor"
    : "The editor has a copy";
  io.error(
    `${copy}, kept in your browser; nothing was uploaded, and ${basename(file)} stays as it is. To bring your changes back: Publish, Save as .explain, and put that file in its place.${logo}`,
  );
  return 0;
};
