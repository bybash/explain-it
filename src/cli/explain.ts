import { readFile, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { exportExplain } from "../explain/export.ts";
import { inFile, readJson } from "../render/load.ts";
import { formatErrors, type Validated } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import { type Notes, parseNotes } from "../schema/notes.ts";
import { fail } from "../schema/result.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import { type Imported, importExcalidraw, importExplain } from "../server/import.ts";

export const EXPLAIN_USAGE = `  explain-it import <file> [--name <name>]           a project from an explain block, or a .excalidraw drawing's graph, into the projects folder
  explain-it export <project> [--out <file>]         a project as an explain block, to the terminal or a file`;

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
 * `explain-it import`: an `explain` block, or an Excalidraw drawing's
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
    : await importExplain(io.projectsDir, { ...source, text }, io.now());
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
 * `explain-it export`: a project folder's graph and storyboard as an
 * `explain` block, and on the error stream, what the block cannot say as
 * it is. Returns the exit code: 0, 1 when the project cannot be read, 2
 * for bad usage.
 */
export const exportCommand = async (argv: readonly string[], io: Io): Promise<number> => {
  const args = parseArgs(argv, "--out");
  if ("problem" in args) {
    io.error(`${args.problem}; usage:\n${EXPLAIN_USAGE}`);
    return 2;
  }
  const dir = resolve(args.target);
  const [graphFile, storyboardFile] = await Promise.all([
    readJson(dir, "graph.json"),
    readJson(dir, "storyboard.json"),
  ]);
  if (!graphFile.ok || !storyboardFile.ok) {
    for (const f of [graphFile, storyboardFile])
      if (!f.ok)
        io.error(
          f.missing && f.error.path === "storyboard.json"
            ? `${dir}: storyboard.json: missing; a block holds the script too, so write it first`
            : `${dir}: ${f.error.path}: ${f.error.message}`,
        );
    return 1;
  }
  const graph = parseGraph(graphFile.data);
  const storyboard = graph.ok ? parseStoryboard(storyboardFile.data, graph.value) : undefined;
  if (!graph.ok || !storyboard?.ok) {
    const errors = !graph.ok
      ? inFile("graph.json", graph.errors)
      : storyboard && !storyboard.ok
        ? inFile("storyboard.json", storyboard.errors)
        : [];
    for (const line of formatErrors(errors)) io.error(`${dir}: ${line}`);
    return 1;
  }
  const partNotes = await readPartNotes(dir, graph.value, storyboard.value);
  const { text, notes } = exportExplain({
    graph: graph.value,
    storyboard: storyboard.value,
    ...(partNotes ? { notes: partNotes } : {}),
  });
  if (args.value === undefined) io.log(text.trimEnd());
  else {
    const out = resolve(args.value);
    const written = await writeFile(out, text).then(
      () => true,
      () => false,
    );
    if (!written) {
      io.error(`${out}: cannot be written`);
      return 1;
    }
    io.error(`wrote ${out}`);
  }
  for (const note of notes) io.error(`not kept: ${note}`);
  return 0;
};

/**
 * The project's notes on its parts, for the block's `about:` and `link:`
 * lines (decision 095); none when it has no notes.json, or one that does
 * not read, which is the render's to report, not the export's.
 */
const readPartNotes = async (
  dir: string,
  graph: Graph,
  storyboard: Storyboard,
): Promise<Notes | undefined> => {
  const file = await readJson(dir, "notes.json");
  if (!file.ok) return undefined;
  const notes = parseNotes(file.data, graph, storyboard, { stale: "drop" });
  return notes.ok ? notes.value : undefined;
};
