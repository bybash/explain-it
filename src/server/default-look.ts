import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readJson } from "../render/load.ts";
import { LOGO_MODES } from "../schema/config.ts";
import { asObject } from "../schema/merge-patch.ts";
import { projectDir, writeProjectFile } from "./projects.ts";

/**
 * The default look (4.7, decision 079): a project's config.json and its logo,
 * kept beside the projects for every new project to start from. Its folder
 * starts with a dot, which no project's slug does, so it is never listed as
 * a project.
 */
export const DEFAULT_LOOK_DIR = ".default-look";

/** A look belongs to every project but these settings, which name one project's scenes. */
const PER_PROJECT = ["$schema", "camera"] as const;

type Raw = Record<string, unknown>;

const lookDir = (projectsDir: string) => join(projectsDir, DEFAULT_LOOK_DIR);

/** The logo files a config names, in a project's (or the default look's) assets/. */
const logoFiles = (config: Raw): string[] => {
  const logo = asObject(config.logo);
  return LOGO_MODES.flatMap((mode) => {
    const name = logo?.[mode];
    return typeof name === "string" ? [name] : [];
  });
};

/** The default look's settings as written, or null when there is none (or it is broken). */
export const readDefaultLook = async (projectsDir: string): Promise<Raw | null> => {
  const file = await readJson(lookDir(projectsDir), "config.json");
  return file.ok ? (asObject(file.data) ?? null) : null;
};

/**
 * Keeps a project's look as the default: its config.json, but for what
 * names its own scenes and cards, and the logo files it names. The project's
 * config was checked when it was saved. The caller holds the project's lock.
 */
export const saveDefaultLook = async (projectsDir: string, slug: string): Promise<void> => {
  const from = projectDir(projectsDir, slug);
  const file = await readJson(from, "config.json");
  const config = { ...((file.ok && asObject(file.data)) || {}) };
  for (const key of PER_PROJECT) delete config[key];
  // The title card names one video; the end card (a headline and a link) suits the next too.
  const { title: _title, ...cards } = asObject(config.cards) ?? {};
  if (Object.keys(cards).length > 0) config.cards = cards;
  else delete config.cards;
  const to = lookDir(projectsDir);
  await rm(to, { recursive: true, force: true });
  await mkdir(join(to, "assets"), { recursive: true });
  for (const name of logoFiles(config))
    await cp(join(from, "assets", name), join(to, "assets", name));
  await writeFile(join(to, "config.json"), `${JSON.stringify(config, null, 2)}\n`);
};

/** Forgets the default look; new projects start from the defaults again. */
export const clearDefaultLook = (projectsDir: string): Promise<void> =>
  rm(lookDir(projectsDir), { recursive: true, force: true });

/** Starts a new project from the default look, when there is one: its config.json and logo files. */
export const applyDefaultLook = async (projectsDir: string, slug: string): Promise<void> => {
  const look = await readDefaultLook(projectsDir);
  if (!look) return;
  const to = projectDir(projectsDir, slug);
  const names = logoFiles(look);
  if (names.length > 0) await mkdir(join(to, "assets"), { recursive: true });
  for (const name of names)
    await cp(join(lookDir(projectsDir), "assets", name), join(to, "assets", name));
  await writeProjectFile(projectsDir, slug, "config.json", look);
};
