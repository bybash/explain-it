import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { inFile, readJson } from "../render/load.ts";
import { writeWhole } from "../render/write-whole.ts";
import type { OpenedProject } from "../schema/api.ts";
import { type Card, parseCard } from "../schema/card.ts";
import { parseWith, type Validated } from "../schema/errors.ts";
import { NewNotesSchema, type Notes, parseNotes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import { type Brief, BriefSchema, HouseRulesSchema } from "../schema/story.ts";
import { writeProjectFile } from "./projects.ts";

/** The house rules' file, in the projects folder beside the projects. */
export const HOUSE_RULES_FILE = "house-rules.md";

/** Marks the project updated, after one of its files has changed. */
const touch = (projectsDir: string, opened: OpenedProject, now: Date) =>
  writeProjectFile(projectsDir, opened.slug, "project.json", {
    ...opened.project,
    updatedAt: now.toISOString(),
  });

/**
 * Replaces a project's story brief with `data`, once it is valid, and marks
 * the project updated. Shared by the Script gate and MCP's `set_brief`.
 */
export const saveBrief = async (
  projectsDir: string,
  opened: OpenedProject,
  data: unknown,
  now: Date,
): Promise<Validated<Brief>> => {
  const brief = parseWith(BriefSchema, data);
  if (!brief.ok) return brief;
  await writeProjectFile(projectsDir, opened.slug, "brief.json", brief.value);
  await touch(projectsDir, opened, now);
  return brief;
};

/**
 * Replaces a project's TL;DR card with `data`, once it is valid, and marks the
 * project updated (decision 053). Its next render draws it.
 */
export const saveCard = async (
  projectsDir: string,
  opened: OpenedProject,
  data: unknown,
  now: Date,
): Promise<Validated<Card>> => {
  const card = parseCard(data);
  if (!card.ok) return card;
  await writeProjectFile(projectsDir, opened.slug, "card.json", card.value);
  await touch(projectsDir, opened, now);
  return card;
};

/**
 * Replaces a project's notes on its parts with `data`, once they are valid
 * against its graph and script, and marks the project updated (decision
 * 088). The interactive page of its next render carries them.
 */
export const saveNotes = async (
  projectsDir: string,
  opened: OpenedProject,
  data: unknown,
  now: Date,
): Promise<Validated<Notes>> => {
  if (!opened.graph)
    return fail([{ path: "graph.json", message: "missing or broken: notes name its parts" }]);
  if (!opened.storyboard)
    return fail([{ path: "storyboard.json", message: "missing or broken: notes name its beats" }]);
  const written = parseWith(NewNotesSchema, data);
  if (!written.ok) return written;
  const notes = parseNotes(written.value, opened.graph, opened.storyboard);
  if (!notes.ok) return notes;
  await writeProjectFile(projectsDir, opened.slug, "notes.json", notes.value);
  await touch(projectsDir, opened, now);
  return notes;
};

/**
 * A project's notes on its parts, without those on parts and beats that are
 * gone since; null when it has none, or no graph for them to name.
 */
export const readNotes = async (
  projectsDir: string,
  { slug, graph, storyboard }: Pick<OpenedProject, "slug" | "graph" | "storyboard">,
): Promise<Validated<Notes | null>> => {
  if (!graph) return ok(null);
  const file = await readJson(join(projectsDir, slug), "notes.json");
  if (!file.ok) return file.missing ? ok(null) : fail([file.error]);
  const notes = parseNotes(file.data, graph, storyboard ?? { scenes: [] }, { stale: "drop" });
  return notes.ok ? notes : fail(inFile("notes.json", notes.errors));
};

/**
 * The house rules every project follows, checked as any file read from disk
 * is, since they can be edited by hand; null when none are written.
 */
export const readHouseRules = async (projectsDir: string): Promise<Validated<string | null>> => {
  let text: string;
  try {
    text = await readFile(join(projectsDir, HOUSE_RULES_FILE), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return ok(null);
    throw error;
  }
  const rules = parseWith(HouseRulesSchema, text);
  if (!rules.ok) return fail(inFile(HOUSE_RULES_FILE, rules.errors));
  return ok(rules.value.trim() === "" ? null : rules.value);
};

/** Writes the house rules, already checked against their schema. */
export const writeHouseRules = (projectsDir: string, text: string): Promise<void> =>
  writeWhole(join(projectsDir, HOUSE_RULES_FILE), text);
