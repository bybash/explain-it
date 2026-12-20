import type { Validated } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import type { FloorPoint } from "../schema/layout.ts";
import { type Notes, parseNotes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import { buildGraph } from "./graph.ts";
import { type Look, readLook } from "./look.ts";
import { byLine, locate, type Places } from "./places.ts";
import { readStatements } from "./statements.ts";
import { buildStoryboard } from "./story.ts";
import { meaningfulLines } from "./syntax.ts";

/** A graph and the story told over it, and what its parts are (decision 095): what one `explain` block holds. */
export type Explained = {
  readonly graph: Graph;
  /** None for a block with no scene: a graph alone, as a project is before its script. */
  readonly storyboard?: Storyboard;
  /** What `about:` and `link:` lines say of the parts; none when the block has neither. */
  readonly notes?: Notes;
  /** What its header says of the look and sound, as a patch over the config (decision 099); none when it says nothing. */
  readonly look?: Look;
  /** Where nodes were placed by hand (`[at x y]`), by id: what layout.json keeps as overrides. */
  readonly placed?: Readonly<Record<string, FloorPoint>>;
};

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
  if (!built.ok) {
    const header = readLook(read.statements, undefined);
    return header.ok ? built : fail(byLine([...built.errors, ...header.errors]));
  }
  const graph = parseGraph(built.value.graph);
  // A block without a scene or a step is a graph alone, as a project has before its script.
  const told = read.statements.some((s) => s.type === "scene" || s.type === "beat");
  const story = told ? buildStoryboard(read.statements, built.value, places) : undefined;
  const storyboard = graph.ok && story?.ok ? parseStoryboard(story.value, graph.value) : undefined;
  const look = readLook(read.statements, storyboard?.ok ? storyboard.value : undefined);
  if (!graph.ok || (story && !story.ok) || (storyboard && !storyboard.ok) || !look.ok)
    return fail(
      byLine([
        ...(graph.ok ? [] : locate(graph.errors, places, "graph", lines[0])),
        ...(!story || story.ok ? [] : story.errors),
        ...(!storyboard || storyboard.ok
          ? []
          : locate(storyboard.errors, places, "storyboard", lines[0])),
        ...(look.ok ? [] : look.errors),
      ]),
    );
  const { placed } = built.value;
  const explained = {
    graph: graph.value,
    ...(storyboard ? { storyboard: storyboard.value } : {}),
    ...(look.value ? { look: look.value } : {}),
    ...(placed ? { placed } : {}),
  };
  const described = built.value.notes;
  if (!described) return ok(explained);
  const notes = parseNotes(
    { version: 1, ...described },
    graph.value,
    storyboard?.value ?? { scenes: [] },
  );
  if (!notes.ok) {
    const inNotes = notes.errors.map((e) => ({ ...e, path: `notes.${e.path}` }));
    return fail(locate(inNotes, places, "notes", lines[0]));
  }
  return ok({ ...explained, notes: notes.value });
};
