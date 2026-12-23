import { access, cp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { lookAnswered, lookToKeep } from "../guidance/look.ts";
import { inFile, readJson } from "../render/load.ts";
import { LOGO_MODES, parseConfig } from "../schema/config.ts";
import { parseWith, type Validated, type ValidationError } from "../schema/errors.ts";
import { type DefaultLook, DefaultLookSchema, LOOK_KEYS } from "../schema/look.ts";
import { asObject, merged } from "../schema/merge-patch.ts";
import { fail, ok } from "../schema/result.ts";
import { projectDir, writeProjectFile } from "./projects.ts";
import { openProject, withProjectLock } from "./projects-sync.ts";

/**
 * The default look (4.7, decision 079): a project's look and its logo, kept
 * beside the projects for every new project to start from. Its folder starts
 * with a dot, which no project's slug does, so it is never listed as a
 * project, and its changes take turns under a lock of their own.
 */
export const DEFAULT_LOOK_DIR = ".default-look";
const LOOK_FILE = "look.json";
const WHERE = `${DEFAULT_LOOK_DIR}/${LOOK_FILE}`;

const lookDir = (projectsDir: string) => join(projectsDir, DEFAULT_LOOK_DIR);
const withLookLock = <T>(projectsDir: string, change: () => Promise<T>) =>
  withProjectLock(projectsDir, DEFAULT_LOOK_DIR, change);

/**
 * The logo files a look names, checked by the config's schema: names in
 * assets/, never a path, so nothing outside it is read or written.
 */
const logoNames = (config: Record<string, unknown>): Validated<readonly string[]> => {
  const parsed = parseConfig(config);
  if (!parsed.ok) return parsed;
  const logo = parsed.value.logo;
  return ok(LOGO_MODES.flatMap((mode) => (logo?.[mode] ? [logo[mode]] : [])));
};

const missing = async (dir: string, names: readonly string[]): Promise<ValidationError[]> => {
  const errors: ValidationError[] = [];
  for (const name of names)
    await access(join(dir, "assets", name)).catch(() =>
      errors.push({
        path: `assets/${name}`,
        message: "missing: the logo the look names is not there",
      }),
    );
  return errors;
};

const readLook = async (projectsDir: string): Promise<Validated<DefaultLook | null>> => {
  const file = await readJson(lookDir(projectsDir), LOOK_FILE);
  if (!file.ok) return file.missing ? ok(null) : fail([{ ...file.error, path: WHERE }]);
  const look = parseWith(DefaultLookSchema, file.data);
  if (!look.ok) return fail(inFile(WHERE, look.errors));
  const names = logoNames(look.value.config);
  if (!names.ok) return fail(inFile(`${WHERE}: config`, names.errors));
  const gone = await missing(lookDir(projectsDir), names.value);
  return gone.length > 0 ? fail(inFile(DEFAULT_LOOK_DIR, gone)) : ok(look.value);
};

/** The default look, checked, or null when there is none. */
export const readDefaultLook = (projectsDir: string): Promise<Validated<DefaultLook | null>> =>
  withLookLock(projectsDir, () => readLook(projectsDir));

/** Writes the look and the logo files it names, taken from `assets`, beside the old one and then over it. */
const writeLook = async (
  projectsDir: string,
  look: DefaultLook,
  assets: string,
  logos: readonly string[],
): Promise<void> => {
  const next = `${lookDir(projectsDir)}.${process.pid}.tmp`;
  await rm(next, { recursive: true, force: true });
  await mkdir(join(next, "assets"), { recursive: true });
  for (const name of logos) await cp(join(assets, name), join(next, "assets", name));
  await writeFile(join(next, LOOK_FILE), `${JSON.stringify(look, null, 2)}\n`);
  await rm(lookDir(projectsDir), { recursive: true, force: true });
  await rename(next, lookDir(projectsDir));
};

/**
 * Lays settings over the default look, starting one when there is none, and
 * keeps the rest of it: how the user's defaults set the sound and the voice
 * without a project to take them from. A null takes a setting out, and its
 * part is asked about again.
 */
export const changeDefaultLook = (
  projectsDir: string,
  change: Readonly<Record<string, unknown>>,
): Promise<Validated<DefaultLook>> =>
  withLookLock(projectsDir, async (): Promise<Validated<DefaultLook>> => {
    const before = await readLook(projectsDir);
    if (!before.ok) return before;
    const config = asObject(merged(before.value?.config ?? {}, change)) ?? {};
    const names = logoNames(config);
    if (!names.ok) return names;
    const answered = lookAnswered(config);
    const look: DefaultLook = {
      version: 1,
      config,
      decided: LOOK_KEYS.filter(
        (key) =>
          answered.includes(key) ||
          (change[key] !== null && before.value?.decided.includes(key) === true),
      ),
    };
    if (Object.keys(config).length === 0 && look.decided.length === 0)
      await rm(lookDir(projectsDir), { recursive: true, force: true });
    else await writeLook(projectsDir, look, join(lookDir(projectsDir), "assets"), names.value);
    return ok(look);
  });

/**
 * Keeps a project's look as the default: its config.json but for what names
 * that one video (`lookToKeep`), the logo files it names, and the parts the
 * user decided. Written beside the old one and moved over it, so a broken
 * save leaves the old look as it was.
 */
export const saveDefaultLook = (
  projectsDir: string,
  slug: string,
): Promise<Validated<DefaultLook>> =>
  withLookLock(projectsDir, () =>
    withProjectLock(projectsDir, slug, async (): Promise<Validated<DefaultLook>> => {
      const opened = await openProject(projectsDir, slug);
      if (!opened) return fail([{ path: "slug", message: `no project "${slug}"` }]);
      if (!opened.ok) return opened;
      const from = projectDir(projectsDir, slug);
      const file = await readJson(from, "config.json");
      const config = lookToKeep((file.ok && asObject(file.data)) || {});
      const names = logoNames(config);
      if (!names.ok) return fail(inFile("config.json", names.errors));
      const gone = await missing(from, names.value);
      if (gone.length > 0) return fail(gone);
      const { project } = opened.value;
      const look: DefaultLook = {
        version: 1,
        config,
        decided: project.lookChosen
          ? [...LOOK_KEYS]
          : LOOK_KEYS.filter(
              (key) => lookAnswered(config).includes(key) || project.lookDecided?.includes(key),
            ),
      };
      await writeLook(projectsDir, look, join(from, "assets"), names.value);
      return ok(look);
    }),
  );

/** Forgets the default look; new projects start from explAIn-it's own again. */
export const clearDefaultLook = (projectsDir: string): Promise<void> =>
  withLookLock(projectsDir, () => rm(lookDir(projectsDir), { recursive: true, force: true }));

/**
 * Starts a new project from the default look: its config.json, its logo
 * files and the parts decided. A broken look is left out, not passed on:
 * the project is made either way, and Settings names what is wrong.
 */
export const applyDefaultLook = (projectsDir: string, slug: string): Promise<void> =>
  withLookLock(projectsDir, async () => {
    const look = await readLook(projectsDir);
    if (!look.ok || !look.value) return;
    const { config, decided } = look.value;
    const names = logoNames(config);
    await withProjectLock(projectsDir, slug, async () => {
      const opened = await openProject(projectsDir, slug);
      if (!opened?.ok) return;
      const to = projectDir(projectsDir, slug);
      if (names.ok && names.value.length > 0) await mkdir(join(to, "assets"), { recursive: true });
      for (const name of names.ok ? names.value : [])
        await cp(join(lookDir(projectsDir), "assets", name), join(to, "assets", name));
      if (Object.keys(config).length > 0)
        await writeProjectFile(projectsDir, slug, "config.json", config);
      if (decided.length > 0)
        await writeProjectFile(projectsDir, slug, "project.json", {
          ...opened.value.project,
          lookDecided: decided,
        });
    });
  });
