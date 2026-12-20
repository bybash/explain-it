import { AsyncLocalStorage } from "node:async_hooks";
import { basename, dirname, join } from "node:path";
import { HTTPException } from "hono/http-exception";
import type { OpenedProject } from "../schema/api.ts";
import type { Validated, ValidationError } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import { fileRefusal, syncFromFile, syncToFile } from "./explain-file.ts";
import { projectExists, queueChange, readProject } from "./projects.ts";

/** The project folders whose lock the running code holds, so it can open them, and lock them again, without waiting on itself. */
const held = new AsyncLocalStorage<ReadonlySet<string>>();
const holds = (key: string): boolean => held.getStore()?.has(key) ?? false;
const holding = <T>(key: string, run: () => Promise<T>): Promise<T> =>
  held.run(new Set([...(held.getStore() ?? []), key]), run);

/**
 * Runs `sync` on a project, which comes to nothing when the project is
 * deleted while it runs (a render or a test ending): its folder is gone, so
 * there is nothing to keep in step.
 */
const whileThere = async <T>(
  projectsDir: string,
  slug: string,
  sync: () => Promise<T>,
): Promise<T | undefined> => {
  if (!(await projectExists(projectsDir, slug))) return undefined;
  try {
    return await sync();
  } catch (error) {
    if (await projectExists(projectsDir, slug)) throw error;
    return undefined;
  }
};

/**
 * A change to a project refused because its explain file does not read
 * (15.3): saved, it would be lost when the file is fixed and read in. The
 * API answers it with 409 and the file's errors; MCP tools with the errors.
 */
export class FileDoesNotRead extends HTTPException {
  readonly errors: readonly ValidationError[];
  constructor(errors: readonly ValidationError[]) {
    const refusal = fileRefusal(errors);
    super(409, {
      message: refusal[0]?.message ?? "the explain file does not read",
      res: Response.json({ errors: refusal }, { status: 409 }),
    });
    this.errors = refusal;
  }
}

/**
 * Runs `change` once every earlier change to the same project has finished,
 * so two edits at the same time each read what the other wrote. The server
 * is one process (SPEC), so a lock in memory covers the web app and MCP.
 * The project's explain file is read in first and written after (15.3), so
 * the change starts from what the file says and the file says what it did;
 * a file that does not read refuses the change (`FileDoesNotRead`). With
 * `sync: false` (the chat, its context files) neither happens. Code that
 * holds the lock may take it again, and runs at once.
 */
export const withProjectLock = <T>(
  projectsDir: string,
  slug: string,
  change: () => Promise<T>,
  { sync = true }: { readonly sync?: boolean } = {},
): Promise<T> => {
  const key = join(projectsDir, slug);
  if (holds(key)) return change();
  return queueChange(projectsDir, slug, () =>
    holding(key, async () => {
      if (sync) {
        const read = await whileThere(projectsDir, slug, () => syncFromFile(projectsDir, slug));
        if (read && !read.ok) throw new FileDoesNotRead(read.errors);
      }
      const result = await change();
      if (sync) await whileThere(projectsDir, slug, () => syncToFile(projectsDir, slug));
      return result;
    }),
  );
};

/**
 * A project's files, each through its schema, after its explain file is
 * read in (or written, for a project made before it): what an edit in the
 * file says shows wherever the project is opened. A file that does not
 * read is among the problems, and the project is as it last was. See
 * `readProject` for the rest.
 */
export const openProject = async (
  projectsDir: string,
  slug: string,
): Promise<Validated<OpenedProject> | undefined> => {
  const key = join(projectsDir, slug);
  if (holds(key) || !(await projectExists(projectsDir, slug)))
    return readProject(projectsDir, slug);
  return queueChange(projectsDir, slug, () =>
    holding(key, async () => {
      const read = await whileThere(projectsDir, slug, async () => {
        const fromFile = await syncFromFile(projectsDir, slug);
        if (fromFile.ok) await syncToFile(projectsDir, slug);
        return fromFile;
      });
      const opened = await readProject(projectsDir, slug);
      if (!read || read.ok || !opened?.ok) return opened;
      return ok({ ...opened.value, problems: [...opened.value.problems, ...read.errors] });
    }),
  );
};

/**
 * Reads a project folder's explain file in, or writes it, outside the app
 * (the CLI's render, check and export), as opening it in the app would. A
 * file that does not read is its errors. A folder whose name is not a
 * project's (a slug) is left as it is.
 */
export const syncFolder = async (dir: string): Promise<Validated<void>> => {
  try {
    await withProjectLock(dirname(dir), basename(dir), async () => {});
    return ok(undefined);
  } catch (error) {
    if (error instanceof FileDoesNotRead) return fail(error.errors);
    throw error;
  }
};
