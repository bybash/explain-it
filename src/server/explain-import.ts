import { parseExplain } from "../explain/parse.ts";
import { parseWith, under, type Validated } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import { type Origin, ProjectSchema } from "../schema/project.ts";
import { fail, ok } from "../schema/result.ts";
import { applyDefaultLook } from "./default-look.ts";
import { laidOut } from "./graphs.ts";
import { makeProject } from "./projects.ts";

/** What importing an `explain` block made. */
export type Imported = { readonly slug: string; readonly graph: Graph };

/**
 * Makes a project from an `explain` block (SPEC, The `explain` format): its
 * graph laid out and its storyboard, at the graph gate, so the user still
 * approves the graph and the script; from the default look, as a new
 * project is. A block that does not read is its errors, by line and column.
 */
export const importExplain = async (
  projectsDir: string,
  {
    text,
    name,
    origin,
  }: { readonly text: string; readonly name?: string | undefined; readonly origin: Origin },
  now: Date,
): Promise<Validated<Imported>> => {
  const named = name === undefined ? undefined : parseWith(ProjectSchema.shape.name, name);
  if (named && !named.ok) return fail(under("name", named.errors));
  const read = parseExplain(text);
  if (!read.ok) return read;
  const { graph, storyboard } = read.value;
  const layout = await laidOut(graph, null);
  if (!layout.ok) return layout;
  const { slug } = await makeProject(projectsDir, { name: name ?? graph.title, origin }, now, {
    "graph.json": graph,
    "layout.json": layout.value,
    "storyboard.json": storyboard,
  });
  await applyDefaultLook(projectsDir, slug);
  return ok({ slug, graph });
};
