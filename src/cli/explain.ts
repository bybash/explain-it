import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { exportExplain } from "../explain/export.ts";
import { saysHowToPlay, withHowToPlay } from "../explain/how-to-play.ts";
import { wholeLook } from "../explain/write.ts";
import { inFile, readJson } from "../render/load.ts";
import { type Config, DEFAULT_CONFIG, LOGO_MODES, parseConfig } from "../schema/config.ts";
import { formatErrors, type Validated } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import { parseLayout } from "../schema/layout.ts";
import { type Notes, parseNotes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import { EXPLAIN_FILE } from "../server/explain-file.ts";
import { type Imported, importExcalidraw, importExplain } from "../server/import.ts";
import { checkLogo } from "../server/logo.ts";
import { syncFolder } from "../server/projects-sync.ts";

export const EXPLAIN_USAGE = `  openexplain import <file> [--name <name>]           a project from an explain block, or a .excalidraw drawing's graph, into the projects folder
  openexplain export <project> [--out <file>]         a project as an explain block, to the terminal or a file`;

type Io = {
  readonly projectsDir: string;
  readonly now: () => Date;
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
};

/** `<positional> [--flag value]`, the one flag a command takes; else what is wrong with the arguments. */
const parseArgs = (
  argv: readonly string[],
  flag: string,
): { readonly target: string; readonly value?: string } | { readonly problem: string } => {
  const [target, ...rest] = argv;
  if (target === undefined || target.startsWith("--")) return { problem: "a file or folder first" };
  if (rest.length === 0) return { target };
  if (rest[0] !== flag) return { problem: `unexpected argument "${rest[0]}"` };
  if (rest.length !== 2 || rest[1] === undefined) return { problem: `${flag} takes one value` };
  return { target, value: rest[1] };
};

/**
 * `openexplain import`: an `explain` block, or an Excalidraw drawing's
 * graph (a `.excalidraw` file), as a new project at its graph gate; what the
 * drawing could not say goes to the error stream. Returns the exit code: 0, 1 when the file does not read,
 * 2 for bad usage.
 */
export const importCommand = async (argv: readonly string[], io: Io): Promise<number> => {
  const args = parseArgs(argv, "--name");
  if ("problem" in args) {
    io.error(`${args.problem}; usage:\n${EXPLAIN_USAGE}`);
    return 2;
  }
  const file = resolve(args.target);
  const text = await readFile(file, "utf8").catch(() => undefined);
  if (text === undefined) {
    io.error(`${file}: cannot be read`);
    return 1;
  }
  // The command line makes projects for the app, as the app does.
  const source = { name: args.value, origin: "web" } as const;
  const drawn = extname(file).toLowerCase() === ".excalidraw";
  const imported: Validated<Imported> = drawn
    ? await importDrawing(io.projectsDir, file, text, source, io.now())
    : await importExplain(io.projectsDir, { ...source, text, folder: dirname(file) }, io.now());
  if (!imported.ok) {
    for (const line of formatErrors(imported.errors)) io.error(`${file}: ${line}`);
    return 1;
  }
  for (const note of imported.value.notes) io.error(`note: ${note}`);
  io.log(`made ${resolve(io.projectsDir, imported.value.slug)}`);
  io.log(
    `Open it in the app to approve its graph${drawn ? ", then write its script" : " and script"}.`,
  );
  return 0;
};

/** An Excalidraw file's drawing, named after the file unless a name is given. */
const importDrawing = async (
  projectsDir: string,
  file: string,
  text: string,
  source: { readonly name?: string | undefined; readonly origin: "web" },
  now: Date,
): Promise<Validated<Imported>> => {
  const drawing = readJsonText(text);
  if (drawing === undefined) return fail([{ path: "file", message: "not valid JSON" }]);
  const name = source.name ?? basename(file, extname(file));
  return importExcalidraw(projectsDir, { ...source, name, drawing }, now);
};

const readJsonText = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * `openexplain export`: a project folder's graph, storyboard and look as an
 * `explain` block, with its logo's files beside it, and on the error
 * stream, what the block cannot say as it is. A config.json that does not
 * read costs the look, not the export. Returns the exit code: 0, 1 when
 * the project cannot be read, 2 for bad usage.
 */
export const exportCommand = async (argv: readonly string[], io: Io): Promise<number> => {
  const args = parseArgs(argv, "--out");
  if ("problem" in args) {
    io.error(`${args.problem}; usage:\n${EXPLAIN_USAGE}`);
    return 2;
  }
  const dir = resolve(args.target);
  const synced = await syncFolder(dir);
  if (!synced.ok) {
    for (const line of formatErrors(synced.errors)) io.error(`${dir}: ${line}`);
    return 1;
  }
  const [graphFile, storyboardFile, configFile, layoutFile] = await Promise.all([
    readJson(dir, "graph.json"),
    readJson(dir, "storyboard.json"),
    readJson(dir, "config.json"),
    readJson(dir, "layout.json"),
  ]);
  // A project with no script yet is a graph alone, which a block can hold.
  const broken = [graphFile, storyboardFile].filter(
    (f) => !f.ok && !(f.missing && f !== graphFile),
  );
  if (!graphFile.ok || broken.length > 0) {
    for (const f of broken) if (!f.ok) io.error(`${dir}: ${f.error.path}: ${f.error.message}`);
    return 1;
  }
  const graph = parseGraph(graphFile.data);
  const storyboard =
    graph.ok && storyboardFile.ok ? parseStoryboard(storyboardFile.data, graph.value) : undefined;
  if (!graph.ok || (storyboard && !storyboard.ok)) {
    const errors = !graph.ok
      ? inFile("graph.json", graph.errors)
      : storyboard && !storyboard.ok
        ? inFile("storyboard.json", storyboard.errors)
        : [];
    for (const line of formatErrors(errors)) io.error(`${dir}: ${line}`);
    return 1;
  }
  const config: Validated<Config> = configFile.ok
    ? parseConfig(configFile.data)
    : configFile.missing
      ? ok(DEFAULT_CONFIG)
      : fail([configFile.error]);
  const lookLost = config.ok
    ? []
    : formatErrors(configFile.ok ? inFile("config.json", config.errors) : config.errors).map(
        (line) => `the look and sound: ${line}`,
      );
  const settings = config.ok ? config.value : undefined;
  const out = args.value === undefined ? undefined : resolve(args.value);
  const logo = await placeLogo(dir, settings?.logo, out && dirname(out));
  const partNotes = await readPartNotes(dir, graph.value, storyboard?.value);
  // Places by hand come along; a layout that does not read is laid out again on import, so it is only named.
  const layout = layoutFile.ok ? parseLayout(layoutFile.data, graph.value) : undefined;
  const placed = layout?.ok ? layout.value.overrides : {};
  const layoutLost =
    layout && !layout.ok
      ? ["the places of boxes put by hand: layout.json does not read, so none come along"]
      : [];
  // A project whose own file had the comment taken out exports without it.
  const own = await readFile(join(dir, EXPLAIN_FILE), "utf8").catch(() => undefined);
  const { text: written, notes } = exportExplain({
    graph: graph.value,
    ...(storyboard ? { storyboard: storyboard.value } : {}),
    ...(Object.keys(placed).length > 0 ? { placed } : {}),
    ...(partNotes ? { notes: partNotes } : {}),
    ...(settings ? { look: wholeLook({ ...settings, logo: logo.logo }) } : {}),
  });
  const text = own === undefined || saysHowToPlay(own) ? withHowToPlay(written) : written;
  if (out === undefined) {
    io.log(text.trimEnd());
    if (settings?.logo)
      io.error("note: the logo's files are not copied: --out <file> puts them beside the block");
  } else
    for (const { file, data, flag } of [
      { file: out, data: text, flag: "w" },
      // Never over a file that was not there, or could not be read, a moment ago.
      ...logo.files.map((f) => ({ ...f, flag: "wx" })),
    ]) {
      const written = await writeFile(file, data, { flag }).then(
        () => true,
        () => false,
      );
      if (!written) {
        io.error(`${file}: cannot be written`);
        return 1;
      }
      io.error(`wrote ${file}`);
    }
  for (const note of [...lookLost, ...layoutLost, ...notes, ...logo.notes])
    io.error(`not kept: ${note}`);
  return 0;
};

/**
 * Where a project's logo files go beside its block: under their own names,
 * or numbered when another file has that name, so exporting two projects to
 * one folder never mixes their logos. Says the logo the block then names,
 * the files not there yet, and those that cannot come along.
 */
const placeLogo = async (dir: string, logo: Config["logo"], folder: string | undefined) => {
  const files: { readonly file: string; readonly data: Buffer }[] = [];
  const notes: string[] = [];
  if (!logo || folder === undefined) return { logo, files, notes };
  const placed = { ...logo };
  for (const mode of LOGO_MODES) {
    const name = logo[mode];
    if (name === undefined) continue;
    const checked = await checkLogo(mode, { path: join(dir, "assets", name) });
    if (!checked.ok) {
      notes.push(`the logo ${name}: ${checked.errors.map((e) => e.message).join("; ")}`);
      delete placed[mode];
      continue;
    }
    const { data } = checked.value;
    const extension = extname(name);
    for (let n = 1; ; n++) {
      const free = n === 1 ? name : `${basename(name, extension)}-${n}${extension}`;
      const file = join(folder, free);
      const taken =
        files.find((f) => f.file === file)?.data ?? (await readFile(file).catch(noFile));
      if (taken && !taken.equals(data)) continue;
      placed[mode] = free;
      if (!taken) files.push({ file, data });
      break;
    }
  }
  return { logo: placed.light || placed.dark ? placed : undefined, files, notes };
};

/** A folder has the name; anything else that cannot be read counts as free, and writing it says what is wrong. */
const noFile = (error: NodeJS.ErrnoException): Buffer | undefined =>
  error.code === "EISDIR" ? Buffer.alloc(0) : undefined;

/**
 * The project's notes on its parts, for the block's `about:` and `link:`
 * lines (decision 095); none when it has no notes.json, or one that does
 * not read, which is the render's to report, not the export's.
 */
const readPartNotes = async (
  dir: string,
  graph: Graph,
  storyboard: Storyboard | undefined,
): Promise<Notes | undefined> => {
  const file = await readJson(dir, "notes.json");
  if (!file.ok) return undefined;
  const notes = parseNotes(file.data, graph, storyboard ?? { scenes: [] }, { stale: "drop" });
  return notes.ok ? notes.value : undefined;
};
