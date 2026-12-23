import { rm } from "node:fs/promises";
import { join } from "node:path";
import { inFile, readJson } from "../render/load.ts";
import { writeWhole } from "../render/write-whole.ts";
import { type Defaults, DefaultsSchema } from "../schema/defaults.ts";
import { parseWith, type Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import { queueChange } from "./projects.ts";

/** The defaults' file, beside the projects; it starts with a dot, which no project's slug does. */
export const DEFAULTS_FILE = ".defaults.json";

const NONE: Defaults = { version: 1 };

/** What the user wants made without being asked; empty when they have said nothing. */
export const readDefaults = async (projectsDir: string): Promise<Validated<Defaults>> => {
  const file = await readJson(projectsDir, DEFAULTS_FILE);
  if (!file.ok) return file.missing ? ok(NONE) : fail([{ ...file.error, path: DEFAULTS_FILE }]);
  const defaults = parseWith(DefaultsSchema, file.data);
  return defaults.ok ? defaults : fail(inFile(DEFAULTS_FILE, defaults.errors));
};

const writeDefaults = (projectsDir: string, defaults: Defaults): Promise<void> =>
  writeWhole(join(projectsDir, DEFAULTS_FILE), `${JSON.stringify(defaults, null, 2)}\n`);

/** Changes the defaults named in `change` and keeps the rest; one named as undefined is forgotten. */
export const changeDefaults = (
  projectsDir: string,
  change: { readonly [K in Exclude<keyof Defaults, "version">]?: Defaults[K] | undefined },
): Promise<Validated<Defaults>> =>
  queueChange(projectsDir, DEFAULTS_FILE, async () => {
    const before = await readDefaults(projectsDir);
    if (!before.ok) return before;
    const next = { ...before.value, ...change } as Defaults;
    await writeDefaults(projectsDir, next);
    return ok(next);
  });

/**
 * Whether to offer the user to keep their choices: true for one caller only,
 * and never once they said what to make. A broken file is named by the tools
 * that need it, so here it only means no offer.
 */
export const claimOffer = (projectsDir: string): Promise<boolean> =>
  queueChange(projectsDir, DEFAULTS_FILE, async () => {
    const before = await readDefaults(projectsDir);
    if (!before.ok || before.value.make || before.value.offered) return false;
    await writeDefaults(projectsDir, { ...before.value, offered: true });
    return true;
  });

/** Forgets the defaults, a broken file among them. */
export const clearDefaults = (projectsDir: string): Promise<void> =>
  queueChange(projectsDir, DEFAULTS_FILE, () =>
    rm(join(projectsDir, DEFAULTS_FILE), { force: true }),
  );
