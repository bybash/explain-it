import { createHash } from "node:crypto";
import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { exportExplain } from "../explain/export.ts";
import { changedParts, fileText, type InFile, readFileText } from "../explain/file.ts";
import { HOW_TO_PLAY } from "../explain/how-to-play.ts";
import { wholeLook } from "../explain/write.ts";
import { inFile, readLogo } from "../render/load.ts";
import type { OpenedProject } from "../schema/api.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import type { Validated, ValidationError } from "../schema/errors.ts";
import type { Notes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import { saveColours, saveGraph } from "./graphs.ts";
import { readProject, writeProjectFile } from "./projects.ts";
import { readNotes } from "./stories.ts";
import { saveStoryboard } from "./storyboards.ts";

/** A project's own `explain` file (15.3): the source its other files are made from. */
export const EXPLAIN_FILE = "project.explain";

const hashOf = (text: string): string => createHash("sha256").update(text).digest("hex");

/** A project as its other files say it, with its notes, ready to compare with its file. */
type OnDisk = {
  readonly opened: OpenedProject;
  readonly notes: Notes | null;
  readonly state: InFile;
};

/**
 * The project as its JSON files say it; none before it has a graph, and
 * none while one of them does not read, as a project in that state is left
 * as it is and its problems are named.
 */
const onDisk = async (projectsDir: string, slug: string): Promise<OnDisk | undefined> => {
  const opened = await readProject(projectsDir, slug);
  if (!opened?.ok || opened.value.problems.length > 0) return undefined;
  const { graph, storyboard, layout, config } = opened.value;
  if (!graph) return undefined;
  const notes = await readNotes(projectsDir, opened.value);
  if (!notes.ok) return undefined;
  const placed = layout?.overrides ?? {};
  return {
    opened: opened.value,
    notes: notes.value,
    state: {
      graph,
      ...(storyboard ? { storyboard } : {}),
      ...(notes.value ? { notes: notes.value } : {}),
      ...(Object.keys(placed).length > 0 ? { placed } : {}),
      config: config ?? DEFAULT_CONFIG,
    },
  };
};

const readText = (dir: string): Promise<string | undefined> =>
  readFile(join(dir, EXPLAIN_FILE), "utf8").catch(() => undefined);

/** Errors that mean the folder cannot be written to: a read-only copy, which is rendered and checked as it is. */
const READ_ONLY = new Set(["EACCES", "EPERM", "EROFS"]);

/** Whether `write` wrote; false in a folder that cannot be written to. */
const wrote = (write: Promise<unknown>): Promise<boolean> =>
  write.then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (error.code && READ_ONLY.has(error.code)) return false;
      throw error;
    },
  );

const writeText = (dir: string, text: string): Promise<boolean> => {
  const target = join(dir, EXPLAIN_FILE);
  const temporary = `${target}.${process.pid}.tmp`;
  return wrote(writeFile(temporary, text).then(() => rename(temporary, target)));
};

/**
 * The SHA-256 of the file when the other files last said the same: kept
 * beside it, not in project.json, which the app, agents and the assistant
 * read, as it is only how a hand edit is told from the app's own.
 */
export const HASH_FILE = ".explain-hash";

const recordedHash = (dir: string): Promise<string | undefined> =>
  readFile(join(dir, HASH_FILE), "utf8").then(
    (hash) => hash.trim(),
    () => undefined,
  );

/** Records that the other files say what `text` says, so it is not read in again. */
const recordHash = async (dir: string, text: string): Promise<void> => {
  if ((await recordedHash(dir)) !== hashOf(text))
    await wrote(writeFile(join(dir, HASH_FILE), `${hashOf(text)}\n`));
};

/**
 * Reads a project's file into its other files when it was changed since
 * they last said the same (by hand, or by another program). A part that
 * changed is saved as a panel saves it, so the beats it touches go stale
 * and its boxes are laid out again. A file that does not read changes
 * nothing, and is its errors, by line. A project with a graph and no file
 * yet is moved over: its file is written from it, with a comment for
 * anything that reads back differently, which the file then says.
 */
export const syncFromFile = async (projectsDir: string, slug: string): Promise<Validated<void>> => {
  const dir = join(projectsDir, slug);
  const disk = await onDisk(projectsDir, slug);
  if (!disk) return ok(undefined);
  const typed = await readText(dir);
  const text = typed ?? (await moveOver(dir, disk));
  if (text === undefined || (await recordedHash(dir)) === hashOf(text)) return ok(undefined);
  const read = readFileText(text);
  if (!read.ok) return fail(inFile(EXPLAIN_FILE, read.errors));
  const when = typed === undefined ? disk.opened.project.updatedAt : await changedAt(dir);
  const saved = await saveParts(projectsDir, disk, read.value, new Date(when));
  if (!saved.ok) return fail(inFile(EXPLAIN_FILE, saved.errors));
  await recordHash(dir, text);
  return ok(undefined);
};

/** A project's file as it is, whether it reads or not; none before it has one. */
export const readFileOf = (projectsDir: string, slug: string): Promise<string | undefined> =>
  readText(join(projectsDir, slug));

/**
 * Puts `text` in place of a project's file, and reads it into its other
 * files: an edited copy come back (20.11), or a new project's first graph and
 * script. Text that does not read, or that the project cannot take, changes
 * nothing. A logo the project has no picture of is left out, with a note, as
 * text brings none and its video could not be made. Returns the notes;
 * undefined when there is no such project.
 */
export const putFile = async (
  projectsDir: string,
  slug: string,
  text: string,
  now: Date,
): Promise<Validated<readonly string[]> | undefined> => {
  const opened = await readProject(projectsDir, slug);
  if (!opened?.ok) return opened;
  if (opened.value.problems.length > 0) return fail(opened.value.problems);
  const kept = await readNotes(projectsDir, opened.value);
  if (!kept.ok) return kept;
  const read = readFileText(text);
  if (!read.ok) return read;
  const dir = join(projectsDir, slug);
  const { logo, ...config } = read.value.config;
  const picture = logo && (await readLogo(dir, logo));
  const left = picture && !picture.ok ? picture.errors : [];
  const taken = left.length > 0 ? fileText(text, { ...read.value, config }) : text;
  if (!opened.value.graph) {
    const { graph, placed } = read.value;
    const first = await saveGraph(projectsDir, slug, opened.value, graph, now, placed ?? {});
    if (!first.ok) return first;
  }
  const before = await readText(dir);
  if (!(await writeText(dir, taken)))
    return fail([{ path: EXPLAIN_FILE, message: "the project's folder cannot be written to" }]);
  const synced = await syncFromFile(projectsDir, slug);
  if (!synced.ok) {
    if (before !== undefined) await writeText(dir, before);
    return synced;
  }
  return ok(
    left.map(({ message }) => `The logo is left out: ${message}. Add it at the Style gate.`),
  );
};

const changedAt = async (dir: string): Promise<string> =>
  (await stat(join(dir, EXPLAIN_FILE))).mtime.toISOString();

/** The first file of a project made before 15.3; none when its text would not read at all. */
const moveOver = async (dir: string, { state }: OnDisk): Promise<string | undefined> => {
  const written = fileText(undefined, state);
  if (!readFileText(written).ok) return undefined;
  const { notes } = exportExplain({
    ...state,
    look: wholeLook(state.config),
  });
  const said = notes.map((note) => `// - ${note}`);
  const text =
    said.length > 0
      ? written.replace(
          HOW_TO_PLAY,
          () =>
            `${HOW_TO_PLAY}// Moved over from the project's other files; this file says these differently now:\n${said.join("\n")}\n`,
        )
      : written;
  return (await writeText(dir, text)) ? text : undefined;
};

/** Saves each part the file says differently, as the app's own edits save it. */
const saveParts = async (
  projectsDir: string,
  { opened, notes, state }: OnDisk,
  file: InFile,
  now: Date,
): Promise<Validated<void>> => {
  const { slug } = opened;
  const parts = changedParts(state, file);
  let current = opened;
  const reopen = async (): Promise<Validated<OpenedProject>> => {
    const again = await readProject(projectsDir, slug);
    return again ?? fail([{ path: "slug", message: `no project "${slug}"` }]);
  };
  if (parts.has("graph") || parts.has("placed")) {
    const saved = await saveGraph(projectsDir, slug, current, file.graph, now, file.placed ?? {});
    if (!saved.ok) return saved;
  } else if (parts.has("colours")) await saveColours(projectsDir, slug, current, file.graph, now);
  if (parts.has("storyboard")) {
    const again = await reopen();
    if (!again.ok) return again;
    current = again.value;
    if (file.storyboard) {
      const saved = await saveStoryboard(projectsDir, current, file.storyboard, now);
      if (!saved.ok) return saved;
    } else await rm(join(projectsDir, slug, "storyboard.json"), { force: true });
  }
  if (parts.has("notes")) await saveFileNotes(projectsDir, slug, notes, file.notes);
  if (parts.has("look")) await writeProjectFile(projectsDir, slug, "config.json", file.config);
  return ok(undefined);
};

/** The parts' notes the file says, with the notes on parts in a step, which have no line in it, kept. */
const saveFileNotes = async (
  projectsDir: string,
  slug: string,
  before: Notes | null,
  said: Notes | undefined,
): Promise<void> => {
  const beats = before?.beats;
  const { $schema: _, ...next } = { version: 1 as const, ...said, ...(beats ? { beats } : {}) };
  const empty = Object.keys(next).length === 1;
  if (empty) await rm(join(projectsDir, slug, "notes.json"), { force: true });
  else await writeProjectFile(projectsDir, slug, "notes.json", next);
};

/**
 * Writes what a project's other files say into its file, after a change:
 * only the lines that changed when its look changed, the graph and story
 * again when they did, and nothing when they say what the file says. A
 * file that does not read is the user's to fix, and is never written over.
 */
export const syncToFile = async (projectsDir: string, slug: string): Promise<void> => {
  const dir = join(projectsDir, slug);
  const disk = await onDisk(projectsDir, slug);
  if (!disk) return;
  const text = await readText(dir);
  if (text !== undefined && !readFileText(text).ok) return;
  const next = fileText(text, disk.state);
  if (next !== text) await writeText(dir, next);
  await recordHash(dir, next);
};

/** Why a change to a project was refused: its file does not read, and the change would be lost when it does. */
export const fileRefusal = (errors: readonly ValidationError[]): ValidationError[] =>
  errors.map((e) => ({
    path: e.path,
    message: `${e.message}; fix ${EXPLAIN_FILE} before changing the project another way`,
  }));
