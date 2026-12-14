import type { Validated } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import { fail, ok } from "../schema/result.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import { buildGraph } from "./graph.ts";
import { byLine, locate, type Places } from "./places.ts";
import { readStatements } from "./statements.ts";
import { buildStoryboard } from "./story.ts";
import { meaningfulLines } from "./syntax.ts";

/** A graph and the story told over it: what one `explain` block holds. */
export type Explained = { readonly graph: Graph; readonly storyboard: Storyboard };

/**
 * An `explain` block as a graph and a storyboard (SPEC, The `explain`
 * format). Every problem is named by its line and column: the format's own
 * mistakes first; then, once it reads, what the schemas refuse.
 */
export const parseExplain = (text: string): Validated<Explained> => {
  const lines = meaningfulLines(text);
  const read = readStatements(lines);
  if (read.errors.length > 0) return fail(read.errors);
  const places: Places = new Map();
  const built = buildGraph(read.statements, places);
  if (!built.ok) return built;
  const graph = parseGraph(built.value.graph);
  const story = buildStoryboard(read.statements, built.value, places);
  if (!graph.ok || !story.ok)
    return fail(
      byLine([
        ...(graph.ok ? [] : locate(graph.errors, places, "graph", lines[0])),
        ...(story.ok ? [] : story.errors),
      ]),
    );
  const storyboard = parseStoryboard(story.value, graph.value);
  if (!storyboard.ok) return fail(locate(storyboard.errors, places, "storyboard", lines[0]));
  return ok({ graph: graph.value, storyboard: storyboard.value });
};
