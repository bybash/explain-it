import { join } from "node:path";
import { excalidrawToGraph } from "../excalidraw/parse.ts";
import type { Look } from "../explain/look.ts";
import { parseExplain } from "../explain/parse.ts";
import { readJson } from "../render/load.ts";
import { LOGO_MODES } from "../schema/config.ts";
import { parseWith, under, type Validated } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import type { Layout } from "../schema/layout.ts";
import { LOOK_KEYS, type LookKey } from "../schema/look.ts";
import { merged } from "../schema/merge-patch.ts";
import type { Notes } from "../schema/notes.ts";
import { type Origin, ProjectSchema } from "../schema/project.ts";
import { fail, ok } from "../schema/result.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { applyDefaultLook } from "./default-look.ts";
import { laidOut } from "./graphs.ts";
import { checkLogo, saveLogo } from "./logo.ts";
import { makeProject, projectDir, writeProjectFile } from "./projects.ts";
import { openProject, withProjectLock } from "./projects-sync.ts";

/** What importing made: the project's slug, its graph to show, and notes on what it could not keep. */
export type Imported = {
  readonly slug: string;
  readonly graph: Graph;
  readonly notes: readonly string[];
};

/** A drawing's title when the user gives no name. */
const DRAWING_TITLE = "Drawn in Excalidraw";

type Source = { readonly name?: string | undefined; readonly origin: Origin };

/** The name the user gave, checked; undefined when none was given. */
const checkedName = (name: string | undefined): Validated<string | undefined> => {
  if (name === undefined) return ok(undefined);
  const named = parseWith(ProjectSchema.shape.name, name);
  return named.ok ? named : fail(under("name", named.errors));
};

/**
 * A new project from an imported graph, laid out, with the storyboard when
 * there is one, at the graph gate (which the user approves in the app), from the
 * default look, as a new project is.
 */
const saveImported = async (
  projectsDir: string,
  { name, origin }: Source,
  graph: Graph,
  storyboard: Storyboard | undefined,
  now: Date,
  notes?: Notes,
  placed?: Layout["overrides"],
): Promise<Validated<Imported>> => {
  const layout = await laidOut(graph, placed ? { overrides: placed } : null);
  if (!layout.ok) return layout;
  const { slug } = await makeProject(projectsDir, { name: name ?? graph.title, origin }, now, {
    "graph.json": graph,
    "layout.json": layout.value,
    ...(storyboard ? { "storyboard.json": storyboard } : {}),
    ...(notes ? { "notes.json": notes } : {}),
  });
  await applyDefaultLook(projectsDir, slug);
  return ok({ slug, graph, notes: [] });
};

/**
 * Makes a project from an `explain` block (SPEC, The `explain` format): its
 * graph and its storyboard. A block that does not read is its errors, by
 * line and column. Its look is laid over the default look; a logo it names
 * is read from `folder`, where the block is, and one that cannot be is left
 * out with a note.
 */
export const importExplain = async (
  projectsDir: string,
  { text, folder, ...source }: Source & { readonly text: string; readonly folder?: string },
  now: Date,
): Promise<Validated<Imported>> => {
  const name = checkedName(source.name);
  if (!name.ok) return name;
  const read = parseExplain(text);
  if (!read.ok) return read;
  const { graph, storyboard, notes, look, placed } = read.value;
  const saved = await saveImported(projectsDir, source, graph, storyboard, now, notes, placed);
  if (!saved.ok || !look) return saved;
  return ok({
    ...saved.value,
    notes: await applyLook(projectsDir, saved.value.slug, look, folder),
  });
};

/**
 * Lays a block's look over a new project's config, which starts from the
 * default look, and copies in the logo it names. What the block turns off
 * (`logo: none`) has no setting to show for it, so it is kept as decided.
 * Returns what had to be left out.
 */
const applyLook = (
  projectsDir: string,
  slug: string,
  look: Look,
  folder: string | undefined,
): Promise<string[]> =>
  withProjectLock(projectsDir, slug, async () => {
    const dir = projectDir(projectsDir, slug);
    const { logo, notes } = await takeLogo(dir, look.logo, folder);
    const file = await readJson(dir, "config.json");
    const config = merged(file.ok ? file.data : {}, { ...look, ...logo });
    await writeProjectFile(projectsDir, slug, "config.json", config);
    const off: LookKey[] = [
      ...(look.logo === null ? (["logo"] as const) : []),
      ...(look.cards?.title === null ? (["titleCard"] as const) : []),
      ...(look.cards?.end === null ? (["endCard"] as const) : []),
    ];
    const opened = off.length > 0 ? await openProject(projectsDir, slug) : undefined;
    if (opened?.ok) {
      const { project } = opened.value;
      const decided = LOOK_KEYS.filter(
        (key) => off.includes(key) || project.lookDecided?.includes(key),
      );
      await writeProjectFile(projectsDir, slug, "project.json", {
        ...project,
        lookDecided: decided,
      });
    }
    return notes;
  });

/** Copies a look's logo files into a project, and says the logo it has then: none when neither file came. */
const takeLogo = async (dir: string, logo: Look["logo"], folder: string | undefined) => {
  if (!logo) return { logo: {}, notes: [] };
  const taken: Record<string, string | null> = {};
  const notes: string[] = [];
  for (const mode of LOGO_MODES) {
    const name = logo[mode];
    if (!name) continue;
    const checked = folder
      ? await checkLogo(mode, { path: join(folder, name) })
      : fail([{ path: "logo", message: "it is a file, which text alone does not bring" }]);
    if (checked.ok) {
      await saveLogo(dir, checked.value);
      taken[mode] = checked.value.name;
    } else {
      taken[mode] = null;
      const why = checked.errors.map((e) => e.message).join("; ");
      notes.push(`the logo ${name} is left out: ${why}; add it in the project's style`);
    }
  }
  const some = Object.values(taken).some((name) => name !== null);
  return { logo: { logo: some ? { ...logo, ...taken } : null }, notes };
};

/**
 * Makes a project from an Excalidraw drawing (SPEC, Excalidraw): its graph
 * alone, with the notes on what was skipped or changed.
 */
export const importExcalidraw = async (
  projectsDir: string,
  { drawing, ...source }: Source & { readonly drawing: unknown },
  now: Date,
): Promise<Validated<Imported>> => {
  const name = checkedName(source.name);
  if (!name.ok) return name;
  const read = excalidrawToGraph(drawing, { title: source.name ?? DRAWING_TITLE });
  if (!read.ok) return read;
  const saved = await saveImported(projectsDir, source, read.value.graph, undefined, now);
  return saved.ok ? ok({ ...saved.value, notes: read.value.notes }) : saved;
};
