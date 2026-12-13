import { excalidrawToGraph } from "../excalidraw/parse.ts";
import { parseExplain } from "../explain/parse.ts";
import { parseWith, under, type Validated } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import type { Notes } from "../schema/notes.ts";
import { type Origin, ProjectSchema } from "../schema/project.ts";
import { fail, ok } from "../schema/result.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { applyDefaultLook } from "./default-look.ts";
import { laidOut } from "./graphs.ts";
import { makeProject } from "./projects.ts";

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
 * there is one, at the graph gate (the user still approves it), from the
 * default look, as a new project is.
 */
const saveImported = async (
  projectsDir: string,
  { name, origin }: Source,
  graph: Graph,
  storyboard: Storyboard | undefined,
  now: Date,
  notes?: Notes,
): Promise<Validated<Imported>> => {
  const layout = await laidOut(graph, null);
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
 * line and column.
 */
export const importExplain = async (
  projectsDir: string,
  { text, ...source }: Source & { readonly text: string },
  now: Date,
): Promise<Validated<Imported>> => {
  const name = checkedName(source.name);
  if (!name.ok) return name;
  const read = parseExplain(text);
  if (!read.ok) return read;
  return saveImported(
    projectsDir,
    source,
    read.value.graph,
    read.value.storyboard,
    now,
    read.value.notes,
  );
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
